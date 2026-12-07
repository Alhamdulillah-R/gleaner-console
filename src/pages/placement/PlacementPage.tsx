import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { unwrap } from '../../api/client'
import { useApi } from '../../app/session'
import { EnumBadge } from '../../components/status'
import { Button, Card, Empty, Field, Loaded, NumberInput, PageHeader, Select, Table } from '../../components/ui'
import { formatMoney, formatNumber } from '../../lib/format'
import { ConflictNote, SaveReview, settingsBody, useSettingsDraft } from '../settings/draft'
import { RegionsEditor } from '../settings/sections'
import { PlanTable } from './PlanTable'

/**
 * 放置页: 候选表、当前方案, 以及改权重和上限后预览再保存的 what-if 面板。
 */
export function PlacementPage() {
  const { t } = useTranslation()
  const api = useApi()
  const [workload, setWorkload] = useState('')
  const [previewing, setPreviewing] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)
  const draft = useSettingsDraft()

  const candidates = useQuery({
    queryKey: ['placement', 'candidates', workload],
    queryFn: () => unwrap(api.GET('/placement/candidates', { params: { query: { workload: workload === '' ? undefined : workload } } })),
  })
  const plan = useQuery({
    queryKey: ['placement', 'plan'],
    queryFn: () => unwrap(api.GET('/placement/plan')),
  })
  const workloads = useQuery({
    queryKey: ['workloads'],
    queryFn: () => unwrap(api.GET('/workloads')),
  })

  const body = draft.draft === undefined ? null : settingsBody(draft.draft)
  const preview = useQuery({
    queryKey: ['placement', 'preview', body],
    queryFn: () => unwrap(api.POST('/placement/preview', { body: body! })),
    enabled: previewing && body !== null && draft.changes.length > 0,
    staleTime: Infinity,
  })

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('nav.placement')} />

      <Card
        title={t('placement.candidates')}
        actions={(
          <Select value={workload} onChange={(e) => setWorkload(e.target.value)}>
            <option value="">{t('placement.allWorkloads')}</option>
            {(workloads.data?.items ?? []).map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
          </Select>
        )}
      >
        <Loaded query={candidates}>
          {(data) => data.items.length === 0 ? <Empty>{t('placement.noCandidates')}</Empty> : (
            <Table>
              <thead>
                <tr>
                  <th>{t('common.region')}</th>
                  <th>{t('instances.type')}</th>
                  <th>{t('placement.spotPrice')}</th>
                  <th>{t('placement.stock')}</th>
                  <th>{t('placement.throughput')}</th>
                  <th>{t('instances.p95')}</th>
                  <th>{t('placement.reclaimsPerDay')}</th>
                  <th>{t('placement.regionWeight')}</th>
                  <th>{t('placement.effectiveCost')}</th>
                  <th>{t('common.status')}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => (
                  <tr key={`${item.driver}-${item.region}-${item.instance_type}`}>
                    <td>{item.driver}/{item.region}</td>
                    <td className="whitespace-nowrap">
                      {item.instance_type}
                      <div className="text-xs text-ink-muted">{item.cpu}C {formatNumber(item.memory_gib)}G {item.arch}</div>
                    </td>
                    <td>{formatMoney(item.spot_price, data.currency, 4)}</td>
                    <td>{item.stock ? t(`enum.stock.${item.stock}`, { defaultValue: item.stock }) : '—'}</td>
                    <td>{formatNumber(item.throughput_per_instance, 1)}</td>
                    <td>{formatNumber(item.p95_ms)}</td>
                    <td>{formatNumber(item.reclaims_per_day, 1)}</td>
                    <td>{formatNumber(item.region_weight, 2)}</td>
                    <td>{formatNumber(item.effective_cost, 4)}</td>
                    <td>
                      <EnumBadge group="candidateStatus" value={item.status} />
                      {item.excluded_reason && <div className="mt-1 text-xs text-ink-muted">{item.excluded_reason}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Loaded>
      </Card>

      <Card title={t('placement.currentPlan')}>
        <Loaded query={plan}>
          {(data) => <PlanTable plan={data} />}
        </Loaded>
      </Card>

      <Card title={t('placement.whatIf')}>
        <ConflictNote draft={draft} />
        <Loaded query={draft.query}>
          {() => draft.draft === undefined ? null : (
            <div className="flex flex-col gap-4">
              <RegionsEditor draft={draft} withTypes={false} />
              <div className="flex flex-wrap gap-4">
                <Field label={t('settings.stabilityWeight')} hint={t('settings.stabilityWeightHint')}>
                  <NumberInput
                    value={draft.draft.placement.stability_weight}
                    min={0}
                    step={0.1}
                    onChange={(value) => draft.update((next) => { next.placement.stability_weight = value ?? 0 })}
                  />
                </Field>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button disabled={draft.changes.length === 0} onClick={() => setPreviewing(true)}>{t('placement.preview')}</Button>
                <Button variant="primary" disabled={draft.changes.length === 0} onClick={() => setReviewOpen(true)}>{t('settings.reviewAndSave')}</Button>
                <Button variant="ghost" disabled={draft.changes.length === 0} onClick={() => { draft.reset(); setPreviewing(false) }}>{t('settings.discard')}</Button>
              </div>

              {previewing && draft.changes.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold">{t('placement.previewTitle')}</h3>
                  <Loaded query={preview}>
                    {(data) => <PlanTable plan={data} />}
                  </Loaded>
                </div>
              )}
            </div>
          )}
        </Loaded>
      </Card>

      <SaveReview draft={draft} open={reviewOpen} onClose={() => setReviewOpen(false)} />
    </div>
  )
}
