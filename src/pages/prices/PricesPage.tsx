import { Fragment, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { LoaderCircle } from 'lucide-react'
import { unwrap, type Schemas } from '../../api/client'
import { machinePolicyFamily_levelsValues, pathsDriversDriverPriceComparisonGetParametersQueryGateway_period_monthsValues as periodValues } from '../../api/schema'
import { useApi } from '../../app/session'
import { FamilyBadge, InterruptionBadge } from '../../components/status'
import { Badge, Button, Card, Empty, Field, Loaded, NumberInput, PageHeader, Select, Stat, Table } from '../../components/ui'
import { formatMoney, formatNumber, formatPercent, formatTime } from '../../lib/format'
import { SaveReview, useSettingsDraft } from '../settings/draft'
import { SizingPanel } from './SizingPanel'

type PeriodMonths = (typeof periodValues)[number]
type RegionPrice = Schemas['RegionPrice']
type OfferingPrice = Schemas['OfferingPrice']
type MachinePolicy = Schemas['MachinePolicy']

const hoursPerMonth = 730

/**
 * 筛选条件留空时 brain 按选机规则筛, 这里把规则写成一句话给人看。
 */
function describePolicy(policy: MachinePolicy, t: TFunction): string {
  const parts: string[] = []
  parts.push(policy.family_levels.length === 0 ? t('prices.allLevels') : policy.family_levels.map((level) => t(`enum.familyLevel.${level}`)).join(' / '))
  if (policy.arch !== '') {
    parts.push(policy.arch)
  }
  if (policy.max_cpu > 0) {
    parts.push(t('machines.cpuRange', { min: policy.min_cpu, max: policy.max_cpu }))
  } else if (policy.min_cpu > 0) {
    parts.push(t('machines.cpuAtLeast', { min: policy.min_cpu }))
  }
  if (policy.max_interruption_rate !== null) {
    parts.push(t('machines.rateAtMost', { rate: formatPercent(policy.max_interruption_rate, 1) }))
  }
  return parts.join(' · ')
}

/**
 * 比价页: 选定地域的全部在售 spot 机型, 按每可用核小时价排, 可附 gateway 月费, 并能直接改选机名单。
 */
export function PricesPage() {
  const { t } = useTranslation()
  const api = useApi()
  const [params, setParams] = useSearchParams()
  const draft = useSettingsDraft()

  const [workers, setWorkers] = useState<number | null>(2)
  const [gatewayType, setGatewayType] = useState('')
  const [gatewayPeriod, setGatewayPeriod] = useState<PeriodMonths>(1)
  const [gatewayBandwidth, setGatewayBandwidth] = useState<number | null>(5)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [reviewing, setReviewing] = useState(false)

  const drivers = useQuery({
    queryKey: ['drivers'],
    queryFn: () => unwrap(api.GET('/drivers')),
  })

  const driver = params.get('driver') ?? drivers.data?.items[0]?.name ?? ''
  const driverRegions = [...(drivers.data?.items.find((item) => item.name === driver)?.regions ?? [])].sort()
  const policy = draft.base?.machines

  // 筛选参数不在地址栏里就不传, 由 brain 按选机规则取默认值; any 表示不限
  const regions = params.get('regions') ?? ''
  const levels = params.get('levels')
  const arch = params.get('arch')
  const minCpu = params.get('min_cpu')
  const maxCpu = params.get('max_cpu')
  const maxRate = params.get('max_rate')
  const limit = Number(params.get('limit') ?? '10')

  const withGateway = gatewayType !== '' && (gatewayBandwidth ?? 0) >= 1
  const query = {
    regions: regions === '' ? undefined : regions,
    limit,
    family_levels: levels === null ? undefined : levels === 'any' ? '' : levels,
    arch: arch === null ? undefined : arch === 'any' ? '' as const : arch as 'amd64' | 'arm64',
    min_cpu: minCpu === null ? undefined : Number(minCpu),
    max_cpu: maxCpu === null ? undefined : Number(maxCpu),
    max_interruption_rate: maxRate === null ? undefined : maxRate === 'any' ? '' : String(Number(maxRate) / 100),
    gateway_instance_type: withGateway ? gatewayType : undefined,
    gateway_period_months: withGateway ? gatewayPeriod : undefined,
    gateway_bandwidth_mbps: withGateway ? gatewayBandwidth ?? undefined : undefined,
  }

  // 后台查价期间 refreshing 为 true, 每 3 秒再拉一次
  const comparison = useQuery({
    queryKey: ['prices', driver, query],
    queryFn: () => unwrap(api.GET('/drivers/{driver}/price-comparison', { params: { path: { driver }, query } })),
    enabled: driver !== '',
    refetchInterval: (state) => (state.state.data?.refreshing ? 3000 : false),
    placeholderData: (previous) => previous,
  })

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params)
    if (value === null) {
      next.delete(key)
    } else {
      next.set(key, value)
    }
    setParams(next, { replace: true })
  }

  const selectedRegions = regions === '' ? [] : regions.split(',')
  const toggleRegion = (region: string) => {
    const next = selectedRegions.includes(region) ? selectedRegions.filter((item) => item !== region) : [...selectedRegions, region]
    setParam('regions', next.length === 0 ? null : next.sort().join(','))
  }

  // 改选机名单: 改草稿后走保存确认
  const changeList = (edit: (policy: MachinePolicy) => void) => {
    draft.update((next) => edit(next.machines))
    setReviewing(true)
  }

  const gatewayTypes = [...new Map((comparison.data?.regions ?? []).flatMap((region) => region.offerings).map((offering) => [offering.instance_type, offering])).values()]
    .sort((a, b) => a.cpu - b.cpu || a.memory_gib - b.memory_gib)

  return (
    <div>
      <PageHeader
        title={t('nav.prices')}
        description={t('prices.describe')}
        actions={comparison.data && (
          <span className="flex items-center gap-2 text-xs text-ink-muted">
            {comparison.data.refreshing && <LoaderCircle size={14} className="animate-spin text-accent" />}
            {comparison.data.refreshing
              ? t('prices.pending', { count: comparison.data.pending_prices })
              : t('prices.asOf', { time: formatTime(comparison.data.as_of) })}
          </span>
        )}
      />

      <Card className="mb-5">
        <div className="flex flex-col gap-4">
          <div>
            <div className="mb-1.5 flex items-baseline gap-2">
              <span className="text-[13px] font-medium text-ink-secondary">{t('common.region')}</span>
              <span className="text-xs text-ink-muted">{selectedRegions.length === 0 ? t('prices.settingsRegions') : t('prices.pickedRegions', { count: selectedRegions.length })}</span>
              {selectedRegions.length > 0 && <button type="button" className="text-xs text-accent-strong hover:underline" onClick={() => setParam('regions', null)}>{t('prices.resetRegions')}</button>}
              {selectedRegions.length < driverRegions.length && <button type="button" className="text-xs text-accent-strong hover:underline" onClick={() => setParam('regions', driverRegions.join(','))}>{t('prices.allRegions')}</button>}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {driverRegions.map((region) => {
                const on = selectedRegions.includes(region)
                return (
                  <button
                    key={region}
                    type="button"
                    onClick={() => toggleRegion(region)}
                    className={`rounded-full px-2.5 py-1 text-xs transition-colors ${on ? 'bg-accent text-white' : 'bg-canvas text-ink-secondary ring-1 ring-line ring-inset hover:bg-plane'}`}
                  >
                    {region}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 md:flex md:flex-wrap md:items-end">
            <Field label={t('prices.level')}>
              <Select value={levels ?? ''} onChange={(e) => setParam('levels', e.target.value === '' ? null : e.target.value)}>
                <option value="">{t('prices.byPolicy')}</option>
                {machinePolicyFamily_levelsValues.map((level) => <option key={level} value={level}>{t(`enum.familyLevel.${level}`)}</option>)}
                <option value="any">{t('prices.allLevels')}</option>
              </Select>
            </Field>
            <Field label={t('prices.arch')}>
              <Select value={arch ?? ''} onChange={(e) => setParam('arch', e.target.value === '' ? null : e.target.value)}>
                <option value="">{t('prices.byPolicy')}</option>
                <option value="amd64">amd64</option>
                <option value="arm64">arm64</option>
                <option value="any">{t('machines.any')}</option>
              </Select>
            </Field>
            <Field label={t('prices.minCpu')}>
              <NumberInput className="w-24" value={minCpu === null ? null : Number(minCpu)} nullable min={0} onChange={(value) => setParam('min_cpu', value === null ? null : String(value))} />
            </Field>
            <Field label={t('prices.maxCpu')}>
              <NumberInput className="w-24" value={maxCpu === null ? null : Number(maxCpu)} nullable min={0} onChange={(value) => setParam('max_cpu', value === null ? null : String(value))} />
            </Field>
            <Field label={t('machines.maxRate')}>
              <Select value={maxRate ?? ''} onChange={(e) => setParam('max_rate', e.target.value === '' ? null : e.target.value)}>
                <option value="">{t('prices.byPolicy')}</option>
                {[3, 5, 10].map((rate) => <option key={rate} value={rate}>≤ {rate}%</option>)}
                <option value="any">{t('machines.any')}</option>
              </Select>
            </Field>
            <Field label={t('prices.limit')}>
              <Select value={limit} onChange={(e) => setParam('limit', e.target.value === '10' ? null : e.target.value)}>
                {[5, 10, 20, 50].map((value) => <option key={value} value={value}>{value}</option>)}
              </Select>
            </Field>
          </div>
          {policy && (
            <p className="text-xs text-ink-muted">
              {t('prices.policyNote', { policy: describePolicy(policy, t) })}{' '}
              <Link to="/settings?tab=machines" className="text-accent-strong hover:underline">{t('prices.editPolicy')}</Link>
            </p>
          )}

          <div className="grid grid-cols-2 gap-4 border-t border-line pt-4 md:flex md:flex-wrap md:items-end">
            <Field label={t('prices.workers')}>
              <NumberInput className="w-24" value={workers} nullable min={0} onChange={setWorkers} />
            </Field>
            <Field label={t('prices.gatewayType')}>
              <Select value={gatewayType} onChange={(e) => setGatewayType(e.target.value)}>
                <option value="">{t('prices.noGateway')}</option>
                {gatewayTypes.map((offering) => (
                  <option key={offering.instance_type} value={offering.instance_type}>{offering.instance_type} · {offering.cpu}C {formatNumber(offering.memory_gib)}G</option>
                ))}
              </Select>
            </Field>
            {gatewayType !== '' && (
              <>
                <Field label={t('regions.period')}>
                  <Select value={gatewayPeriod} onChange={(e) => setGatewayPeriod(Number(e.target.value) as PeriodMonths)}>
                    {periodValues.map((months) => <option key={months} value={months}>{t('regions.months', { count: months })}</option>)}
                  </Select>
                </Field>
                <Field label={t('regions.bandwidth')}>
                  <NumberInput className="w-24" value={gatewayBandwidth} nullable min={1} onChange={setGatewayBandwidth} />
                </Field>
              </>
            )}
          </div>
        </div>
      </Card>

      <Loaded query={comparison}>
        {(data) => {
          const priced = data.regions.filter((region) => region.cheapest !== null)
          const best = priced[0]
          const bestEnabled = priced.find((region) => region.enabled)
          const maxPrice = Math.max(0, ...priced.map((region) => region.cheapest!.price_per_usable_vcpu_hour))

          const monthly = (region: RegionPrice) => {
            if (region.cheapest === null || workers === null) {
              return null
            }
            return region.cheapest.price_per_hour * hoursPerMonth * workers + (region.gateway?.monthly_renewal ?? 0)
          }

          if (data.regions.length === 0) {
            return <Card><Empty>{data.refreshing ? t('prices.refreshing') : t('common.noData')}</Empty></Card>
          }

          return (
            <div className="flex flex-col gap-5">
              <section className="grid grid-cols-1 overflow-hidden rounded-xl border border-line bg-surface sm:grid-cols-3">
                <div className="p-5">
                  <Stat
                    label={t('prices.cheapest')}
                    value={best ? best.region : '—'}
                    hint={best && `${formatMoney(best.cheapest!.price_per_usable_vcpu_hour, best.cheapest!.currency, 4)} ${t('prices.perUsableShort')} · ${best.cheapest!.instance_type}`}
                  />
                </div>
                <div className="border-t border-line p-5 sm:border-t-0 sm:border-l">
                  <Stat
                    label={t('prices.cheapestEnabled')}
                    value={bestEnabled ? bestEnabled.region : '—'}
                    hint={bestEnabled && `${formatMoney(bestEnabled.cheapest!.price_per_usable_vcpu_hour, bestEnabled.cheapest!.currency, 4)} ${t('prices.perUsableShort')} · ${bestEnabled.cheapest!.instance_type}`}
                  />
                </div>
                <div className="border-t border-line p-5 sm:border-t-0 sm:border-l">
                  <Stat
                    label={t('prices.saving', { count: workers ?? 0 })}
                    value={best && bestEnabled && best !== bestEnabled && workers !== null
                      ? formatMoney((bestEnabled.cheapest!.price_per_usable_vcpu_hour - best.cheapest!.price_per_usable_vcpu_hour) * (best.cheapest!.cpu - 1) * hoursPerMonth * workers, best.cheapest!.currency)
                      : '—'}
                    hint={best ? t('prices.savingHint', { count: workers ?? 0, type: best.cheapest!.instance_type }) : undefined}
                  />
                </div>
              </section>

              <Card>
                <Table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>{t('common.region')}</th>
                      <th>{t('prices.instanceType')}</th>
                      <th>{t('prices.perUsable')}</th>
                      <th>{t('prices.interruption')}</th>
                      {withGateway && <th>{t('prices.gatewayMonthly')}</th>}
                      <th>
                        {t('prices.perMonth')}
                        <div className="font-normal">{withGateway ? t('prices.monthlyWithGateway', { count: workers ?? 0 }) : t('prices.monthly', { count: workers ?? 0 })}</div>
                      </th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {data.regions.map((region, index) => {
                      const cheapest = region.cheapest
                      const open = expanded === region.region
                      return (
                        <Fragment key={region.region}>
                          <tr>
                            <td className="text-ink-muted">{cheapest ? index + 1 : ''}</td>
                            <td className="whitespace-nowrap">
                              <span className="font-medium">{region.region}</span>
                              {region.enabled && <span className="ml-2"><Badge tone="good">{t('prices.enabled')}</Badge></span>}
                              {region.offerings.length > 1 && (
                                <button type="button" className="block text-xs text-accent-strong hover:underline" onClick={() => setExpanded(open ? null : region.region)}>
                                  {open ? t('prices.hideTypes') : t('prices.allTypes', { count: region.offerings.length })}
                                </button>
                              )}
                            </td>
                            {cheapest === null ? (
                              <td colSpan={withGateway ? 5 : 4} className="max-w-0 text-xs text-ink-muted">
                                <div className="truncate" title={region.error}>{region.error === '' ? t('prices.noOffer') : <span className="text-status-critical">{region.error}</span>}</div>
                              </td>
                            ) : (
                              <>
                                <td className="whitespace-nowrap">
                                  <OfferingName offering={cheapest} />
                                </td>
                                <td>
                                  <div className="flex items-center gap-2">
                                    <span className="w-20 shrink-0 font-medium">{formatMoney(cheapest.price_per_usable_vcpu_hour, cheapest.currency, 4)}</span>
                                    <div className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-plane">
                                      <div className="grow-x h-full rounded-full bg-accent" style={{ width: `${maxPrice > 0 ? (cheapest.price_per_usable_vcpu_hour / maxPrice) * 100 : 0}%` }} />
                                    </div>
                                  </div>
                                  <div className="text-xs text-ink-muted">{t('prices.spotHour', { price: formatMoney(cheapest.price_per_hour, cheapest.currency, 4) })}</div>
                                </td>
                                <td><InterruptionBadge rate={cheapest.interruption_rate} /></td>
                                {withGateway && (
                                  <td className="whitespace-nowrap">
                                    {region.gateway ? formatMoney(region.gateway.monthly_renewal, region.gateway.currency) : <span className="text-xs text-status-critical" title={region.gateway_error}>{t('prices.quoteFailed')}</span>}
                                  </td>
                                )}
                                <td className="whitespace-nowrap font-serif text-base font-medium">{formatMoney(monthly(region), cheapest.currency)}</td>
                              </>
                            )}
                            <td className="whitespace-nowrap text-right">
                              {!region.enabled && cheapest !== null && (
                                <Link to={`/regions?new=${encodeURIComponent(`${driver}/${region.region}`)}`} className="inline-flex rounded-lg px-2 py-1 text-sm font-medium text-accent-strong hover:bg-accent-soft">
                                  {t('prices.create')}
                                </Link>
                              )}
                            </td>
                          </tr>
                          {open && (
                            <tr>
                              <td />
                              <td colSpan={withGateway ? 7 : 6} className="bg-canvas">
                                <div className="flex flex-col divide-y divide-line">
                                  {region.offerings.map((offering) => (
                                    <div key={offering.instance_type} className="fresh-in flex flex-wrap items-center gap-x-4 gap-y-1 py-1.5 text-xs">
                                      <span className="w-72"><OfferingName offering={offering} /></span>
                                      <span className="w-32">{formatMoney(offering.price_per_usable_vcpu_hour, offering.currency, 4)} {t('prices.perUsableShort')}</span>
                                      <span className="w-24">{formatMoney(offering.price_per_hour, offering.currency, 4)}/h</span>
                                      <InterruptionBadge rate={offering.interruption_rate} />
                                      {policy && <ListAction offering={offering} policy={policy} onChange={changeList} />}
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </Table>
                {withGateway && <p className="mt-3 text-xs text-ink-muted">{t('prices.trafficNote')}</p>}
              </Card>
            </div>
          )
        }}
      </Loaded>

      <SizingPanel driver={driver} regions={selectedRegions} workloads={draft.base?.workloads ?? []} />

      <SaveReview draft={draft} open={reviewing} onClose={() => { setReviewing(false); draft.reset() }} />
    </div>
  )
}

/**
 * 机型名、规格、级别和能不能开。
 */
function OfferingName({ offering }: { offering: OfferingPrice }) {
  const { t } = useTranslation()
  return (
    <div className="min-w-0">
      <span className="font-mono text-xs">{offering.instance_type}</span>
      <div className="text-xs text-ink-muted">{offering.cpu}C {formatNumber(offering.memory_gib)}G · {offering.zone}</div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        <FamilyBadge machine={offering} />
        {!offering.launchable && (
          <span title={offering.not_launchable_reason}>
            <Badge tone="serious">{t('prices.notLaunchable')}</Badge>
          </span>
        )}
      </div>
      {!offering.launchable && <div className="mt-0.5 max-w-72 truncate text-xs text-ink-muted" title={offering.not_launchable_reason}>{offering.not_launchable_reason}</div>}
    </div>
  )
}

/**
 * 白名单模式下可加入名单, 黑名单模式下可拉黑或移出; 名单里可能写的是规格族。
 */
function ListAction({ offering, policy, onChange }: { offering: OfferingPrice; policy: MachinePolicy; onChange: (edit: (policy: MachinePolicy) => void) => void }) {
  const { t } = useTranslation()
  const listed = policy.list.filter((item) => item === offering.instance_type || item === offering.family)

  if (policy.list_mode === 'allow') {
    if (listed.length > 0) {
      return <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => onChange((next) => { next.list = next.list.filter((item) => !listed.includes(item)) })}>{t('machines.removeAllow')}</Button>
    }
    return <Button variant="ghost" className="px-2 py-1 text-xs text-accent-strong" onClick={() => onChange((next) => { next.list.push(offering.instance_type) })}>{t('machines.addAllow')}</Button>
  }

  if (listed.length > 0) {
    return <Button variant="ghost" className="px-2 py-1 text-xs text-accent-strong" onClick={() => onChange((next) => { next.list = next.list.filter((item) => !listed.includes(item)) })}>{t('machines.removeDeny')}</Button>
  }
  return <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => onChange((next) => { next.list.push(offering.instance_type) })}>{t('machines.addDeny')}</Button>
}
