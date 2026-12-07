import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { unwrap } from '../../api/client'
import { useApi } from '../../app/session'
import { Button, Dialog, Field, NumberInput, Select } from '../../components/ui'
import { SaveReview, useSettingsDraft } from '../settings/draft'

/**
 * 新建地域: 选地域和实例上限, 加进设置草稿后走保存确认; gateway 之后在网关页导入。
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
  const [maxInstances, setMaxInstances] = useState<number | null>(2)

  const drivers = useQuery({
    queryKey: ['drivers'],
    queryFn: () => unwrap(api.GET('/drivers')),
    enabled: open,
  })

  const [driverName, regionName] = target === '' ? ['', ''] : target.split('/')
  const configured = new Set((draft.base?.regions ?? []).map((region) => `${region.driver}/${region.region}`))
  const choices = (drivers.data?.items ?? [])
    .flatMap((item) => item.regions.map((region) => `${item.name}/${region}`))
    .filter((key) => !configured.has(key))
    .sort()

  const close = (keep: boolean) => {
    if (params.has('new')) {
      const next = new URLSearchParams(params)
      next.delete('new')
      setParams(next, { replace: true })
    }
    setOpen(false)
    if (!keep) {
      setTarget('')
    }
  }

  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>{t('regions.new')}</Button>

      <Dialog open={open} title={t('regions.new')} onClose={() => { if (proceeding.current) { proceeding.current = false } else { close(false) } }}>
        <div className="flex flex-col gap-4">
          <Field label={t('common.region')}>
            <Select value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="" disabled>{t('regions.pickRegion')}</option>
              {choices.map((key) => <option key={key} value={key}>{key}</option>)}
            </Select>
          </Field>

          {target !== '' && (
            <Field label={t('settings.maxInstances')} hint={t('regions.maxInstancesHint')}>
              <NumberInput className="w-24" value={maxInstances} min={1} nullable onChange={setMaxInstances} />
            </Field>
          )}

          <p className="rounded-lg border border-line bg-canvas px-3 py-2 text-xs leading-relaxed text-ink-secondary">{t('regions.gatewayNext')}</p>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <Button onClick={() => close(false)}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            disabled={target === '' || (maxInstances ?? 0) < 1 || draft.draft === undefined}
            onClick={() => {
              draft.update((next) => {
                next.regions.push({
                  driver: driverName,
                  region: regionName,
                  enabled: true,
                  preference_weight: 1,
                  max_instances: maxInstances ?? 1,
                  max_spot_price: null,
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

      <SaveReview draft={draft} open={reviewing} onClose={() => { setReviewing(false); draft.reset(); close(false) }} />
    </>
  )
}
