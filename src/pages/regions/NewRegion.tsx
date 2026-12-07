import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { unwrap } from '../../api/client'
import { useApi } from '../../app/session'
import { Button, Dialog, ErrorNote, Field, NumberInput, Select } from '../../components/ui'
import { regionGatewayPeriod_monthsValues } from '../../api/schema'
import { formatMoney, formatNumber, formatTime } from '../../lib/format'
import { SaveReview, useSettingsDraft } from '../settings/draft'

type GatewayMode = 'managed' | 'external'
type PeriodMonths = (typeof regionGatewayPeriod_monthsValues)[number]

/**
 * 新建地域: 选地域和 gateway 方式, 加进设置草稿后走保存确认。
 */
export function NewRegion() {
  const { t } = useTranslation()
  const api = useApi()
  const draft = useSettingsDraft()

  // 比价页跳过来时带 ?new=driver/region, 直接打开并选好地域
  const [params, setParams] = useSearchParams()
  const preset = params.get('new')
  const [open, setOpen] = useState(preset !== null)
  const [reviewing, setReviewing] = useState(false)
  // 原生 dialog 关闭时总会触发 onClose, 进入确认时用它跳过一次重置
  const proceeding = useRef(false)
  const [target, setTarget] = useState(preset ?? '')
  const [mode, setMode] = useState<GatewayMode>('managed')
  const [gatewayType, setGatewayType] = useState('')
  const [bandwidth, setBandwidth] = useState<number | null>(5)
  const [period, setPeriod] = useState<PeriodMonths | null>(null)
  const [maxInstances, setMaxInstances] = useState<number | null>(2)

  const drivers = useQuery({
    queryKey: ['drivers'],
    queryFn: () => unwrap(api.GET('/drivers')),
    enabled: open,
  })

  const [driverName, regionName] = target === '' ? ['', ''] : target.split('/')
  const driver = (drivers.data?.items ?? []).find((item) => item.name === driverName)
  const managedAllowed = driver?.managed_regions === true
  const effectiveMode: GatewayMode = managedAllowed ? mode : 'external'

  const offerings = useQuery({
    queryKey: ['offerings', driverName, regionName],
    queryFn: () => unwrap(api.GET('/drivers/{driver}/regions/{region}/offerings', { params: { path: { driver: driverName, region: regionName } } })),
    enabled: open && target !== '' && effectiveMode === 'managed',
  })

  // 同一机型多个可用区各一行, 按机型去重, 按核数和内存排; offerings 的价格是 spot 价, 不是 gateway 的费用, 不显示
  const byType = new Map<string, NonNullable<typeof offerings.data>['items'][number]>()
  for (const offering of offerings.data?.items ?? []) {
    byType.set(offering.instance_type, offering)
  }
  const types = [...byType.values()].sort((a, b) => a.cpu - b.cpu || a.memory_gib - b.memory_gib)

  const configured = new Set((draft.base?.regions ?? []).map((region) => `${region.driver}/${region.region}`))
  const choices = (drivers.data?.items ?? [])
    .flatMap((item) => item.regions.map((region) => `${item.name}/${region}`))
    .filter((key) => !configured.has(key))
    .sort()


  const quoteReady = target !== '' && effectiveMode === 'managed' && gatewayType !== '' && period !== null && (bandwidth ?? 0) >= 1
  const quote = useQuery({
    queryKey: ['gateway-price', driverName, regionName, gatewayType, period, bandwidth],
    queryFn: () => unwrap(api.GET('/drivers/{driver}/regions/{region}/gateway-price', {
      params: {
        path: { driver: driverName, region: regionName },
        query: { instance_type: gatewayType, period_months: period!, public_bandwidth_mbps: bandwidth! },
      },
    })),
    enabled: quoteReady,
  })

  const ready = target !== '' && (maxInstances ?? 0) > 0 && (effectiveMode === 'external' || (quoteReady && quote.data !== undefined))

  const quoteNote = quote.data && (
    <div className="rounded-lg border border-status-warning/50 bg-status-warning/10 px-3 py-2 text-sm text-ink">
      <div>{t('regions.quote', { first: formatMoney(quote.data.first_payment, quote.data.currency), term: t('regions.months', { count: quote.data.period_months }), monthly: formatMoney(quote.data.monthly_renewal, quote.data.currency) })}</div>
      <div className="mt-0.5 text-xs text-ink-muted">{t('regions.quoteNote', { time: formatTime(quote.data.as_of) })}</div>
    </div>
  )

  // 进入保存确认时保留选择, 确认框里还要显示报价
  const close = (keep: boolean) => {
    if (params.has('new')) {
      const next = new URLSearchParams(params)
      next.delete('new')
      setParams(next, { replace: true })
    }
    setOpen(false)
    if (!keep) {
      setTarget('')
      setGatewayType('')
      setPeriod(null)
    }
  }

  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>{t('regions.new')}</Button>

      <Dialog open={open} title={t('regions.new')} onClose={() => { if (proceeding.current) { proceeding.current = false } else { close(false) } }}>
        <div className="flex flex-col gap-4">
          <Field label={t('common.region')}>
            <Select value={target} onChange={(e) => { setTarget(e.target.value); setGatewayType('') }}>
              <option value="" disabled>{t('regions.pickRegion')}</option>
              {choices.map((key) => <option key={key} value={key}>{key}</option>)}
            </Select>
          </Field>

          {target !== '' && (
            <div className="fresh-in flex flex-col gap-2">
              <span className="text-[13px] font-medium text-ink-secondary">{t('settings.gatewayMode')}</span>
              {(['managed', 'external'] as const).map((item) => {
                const disabled = item === 'managed' && !managedAllowed
                return (
                  <label
                    key={item}
                    className={`flex cursor-pointer gap-3 rounded-lg border p-3 transition-colors ${effectiveMode === item ? 'border-accent bg-accent-soft/40' : 'border-line hover:bg-canvas'} ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
                  >
                    <input type="radio" name="gateway-mode" className="mt-1" checked={effectiveMode === item} disabled={disabled} onChange={() => setMode(item)} />
                    <span>
                      <span className="block text-sm font-medium">{item === 'managed' ? t('settings.gatewayManaged') : t('settings.gatewayExternal')}</span>
                      <span className="block text-xs text-ink-muted">{item === 'managed' ? t('regions.managedDescribe') : t('regions.externalDescribe')}</span>
                    </span>
                  </label>
                )
              })}
            </div>
          )}

          {target !== '' && effectiveMode === 'managed' && (
            <div className="fresh-in grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
              <Field label={t('settings.gatewayType')}>
                <Select className="w-full min-w-0" value={gatewayType} onChange={(e) => setGatewayType(e.target.value)} disabled={offerings.isPending || offerings.isError}>
                  <option value="" disabled>{offerings.isPending ? t('common.loading') : t('regions.pickType')}</option>
                  {types.map((offering) => (
                    <option key={offering.instance_type} value={offering.instance_type}>
                      {offering.instance_type} · {offering.cpu}C {formatNumber(offering.memory_gib)}G · {t(`enum.familyLevel.${offering.family_level ?? 'unknown'}`)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('regions.bandwidth')}>
                <NumberInput className="w-24" value={bandwidth} min={1} nullable onChange={setBandwidth} />
              </Field>
              <Field label={t('regions.period')} hint={t('regions.periodHint')}>
                <Select value={period ?? ''} onChange={(e) => setPeriod(Number(e.target.value) as PeriodMonths)}>
                  <option value="" disabled>{t('regions.pickPeriod')}</option>
                  {regionGatewayPeriod_monthsValues.map((months) => <option key={months} value={months}>{t('regions.months', { count: months })}</option>)}
                </Select>
              </Field>
              {offerings.error && <div className="sm:col-span-2"><ErrorNote error={offerings.error} /></div>}
              {quote.error && <div className="sm:col-span-2"><ErrorNote error={quote.error} /></div>}
              {quoteReady && quote.isPending && <div className="text-sm text-ink-muted sm:col-span-2">{t('regions.quoting')}</div>}
              {quoteNote && <div className="fresh-in sm:col-span-2">{quoteNote}</div>}
              <div className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-ink-secondary sm:col-span-2">{t('regions.chargeWarning')}</div>
            </div>
          )}

          {target !== '' && (
            <Field label={t('settings.maxInstances')} hint={t('regions.maxInstancesHint')}>
              <NumberInput className="w-24" value={maxInstances} min={1} nullable onChange={setMaxInstances} />
            </Field>
          )}
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <Button onClick={() => close(false)}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            disabled={!ready || draft.draft === undefined}
            onClick={() => {
              draft.update((next) => {
                next.regions.push({
                  driver: driverName,
                  region: regionName,
                  enabled: true,
                  preference_weight: 1,
                  max_instances: maxInstances ?? 1,
                  instance_types: [],
                  max_spot_price: null,
                  gateway: effectiveMode === 'managed'
                    ? { mode: 'managed', instance_type: gatewayType, public_bandwidth_mbps: bandwidth ?? 1, period_months: period ?? undefined }
                    : { mode: 'external' },
                })
              })
              proceeding.current = true
              close(true)
              setReviewing(true)
            }}
          >
            {t('settings.review')}
          </Button>
        </div>
      </Dialog>

      <SaveReview draft={draft} open={reviewing} onClose={() => { setReviewing(false); draft.reset(); close(false) }} extra={effectiveMode === 'managed' ? quoteNote : undefined} />
    </>
  )
}
