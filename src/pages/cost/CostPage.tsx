import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { unwrap } from '../../api/client'
import { pathsCostGetParametersQueryGroup_byValues } from '../../api/schema'
import { useApi } from '../../app/session'
import { MetricChart, SimpleBarChart } from '../../components/charts'
import { Card, Empty, Field, Input, Loaded, PageHeader, Select, Stat, Table } from '../../components/ui'
import { formatMoney, formatNumber, localDay } from '../../lib/format'

type GroupBy = (typeof pathsCostGetParametersQueryGroup_byValues)[number]

/**
 * 由预设或自定义日期算出查询区间, 结束时间是当前时刻或所选日期次日零点。
 */
function resolveRange(preset: string, fromDay: string, toDay: string): { from: Date; to: Date } {
  const now = new Date()
  if (preset === 'month') {
    return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: now }
  }
  if (preset === 'custom' && fromDay !== '' && toDay !== '') {
    const to = new Date(`${toDay}T00:00:00`)
    to.setDate(to.getDate() + 1)
    return { from: new Date(`${fromDay}T00:00:00`), to }
  }

  const days = preset === '30d' ? 30 : 7
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1)
  return { from, to: now }
}

/**
 * 花费页: 按天、地域、机型或 workload 汇总, 附月底预估和每小时花费曲线。
 */
export function CostPage() {
  const { t } = useTranslation()
  const api = useApi()
  const [params, setParams] = useSearchParams()

  const preset = params.get('range') ?? '7d'
  const groupBy = (pathsCostGetParametersQueryGroup_byValues as readonly string[]).includes(params.get('group_by') ?? '') ? params.get('group_by') as GroupBy : 'day'
  const fromDay = params.get('from') ?? localDay(Date.now() - 6 * 86400 * 1000)
  const toDay = params.get('to') ?? localDay(Date.now())

  const { from, to } = resolveRange(preset, fromDay, toDay)
  // 结束时间取到分钟, 避免每次渲染都换查询 key
  to.setSeconds(0, 0)
  const range = { from: from.toISOString(), to: to.toISOString() }

  const cost = useQuery({
    queryKey: ['cost', range, groupBy],
    queryFn: () => unwrap(api.GET('/cost', { params: { query: { ...range, group_by: groupBy } } })),
  })

  // 曲线大约 200 个点, 步长按区间算, 最小 60 秒
  const step = Math.max(60, Math.round((to.getTime() - from.getTime()) / 1000 / 200 / 60) * 60)
  const spendCurve = useQuery({
    queryKey: ['cost', 'spend_per_hour', range, step],
    queryFn: () => unwrap(api.GET('/metrics', { params: { query: { name: 'spend_per_hour', ...range, step } } })),
  })

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    next.set(key, value)
    setParams(next, { replace: true })
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('nav.cost')} />

      <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end">
        <Field label={t('cost.range')}>
          <Select value={preset} onChange={(e) => setParam('range', e.target.value)}>
            <option value="7d">{t('common.lastDays', { count: 7 })}</option>
            <option value="30d">{t('common.lastDays', { count: 30 })}</option>
            <option value="month">{t('cost.monthToDate')}</option>
            <option value="custom">{t('cost.custom')}</option>
          </Select>
        </Field>
        <Field label={t('cost.groupBy')}>
          <Select value={groupBy} onChange={(e) => setParam('group_by', e.target.value)}>
            {pathsCostGetParametersQueryGroup_byValues.map((value) => <option key={value} value={value}>{t(`cost.group.${value}`)}</option>)}
          </Select>
        </Field>
        {preset === 'custom' && (
          <>
            <Field label={t('cost.from')}>
              <Input type="date" value={fromDay} max={toDay} onChange={(e) => setParam('from', e.target.value)} />
            </Field>
            <Field label={t('cost.to')}>
              <Input type="date" value={toDay} min={fromDay} onChange={(e) => setParam('to', e.target.value)} />
            </Field>
          </>
        )}
      </div>

      <Loaded query={cost}>
        {(report) => {
          const rows = [...report.rows].sort((a, b) => (groupBy === 'day' ? a.key.localeCompare(b.key) : b.amount - a.amount))
          const max = Math.max(0, ...rows.map((row) => row.amount))

          return (
            <>
              <div className="grid grid-cols-2 gap-4">
                <Card><Stat label={t('cost.total')} value={formatMoney(report.total, report.currency)} /></Card>
                <Card><Stat label={t('overview.projection')} value={formatMoney(report.month_end_projection, report.currency)} /></Card>
              </div>

              <Card title={t(`cost.group.${groupBy}`)}>
                {rows.length === 0 && <Empty>{t('common.noData')}</Empty>}
                {rows.length > 0 && groupBy === 'day' && (
                  <div className="mb-4">
                    <SimpleBarChart
                      rows={rows.map((row) => ({ label: row.key.slice(5), value: row.amount }))}
                      name={t('cost.amount')}
                      format={(value) => formatMoney(value, report.currency)}
                    />
                  </div>
                )}
                {rows.length > 0 && (
                  <Table>
                    <thead>
                      <tr>
                        <th>{t(`cost.group.${groupBy}`)}</th>
                        <th>{t('cost.amount')}</th>
                        <th>{t('cost.instanceHours')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr key={row.key}>
                          <td className="whitespace-nowrap">{row.key}</td>
                          <td className="w-1/2">
                            <div className="flex items-center gap-2">
                              <span className="w-24 shrink-0">{formatMoney(row.amount, report.currency)}</span>
                              {groupBy !== 'day' && (
                                <div className="h-2 flex-1 overflow-hidden rounded-full bg-plane">
                                  <div className="grow-x h-full rounded-full bg-series-1" style={{ width: `${max > 0 ? (row.amount / max) * 100 : 0}%` }} />
                                </div>
                              )}
                            </div>
                          </td>
                          <td>{formatNumber(row.instance_hours, 1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
              </Card>

              <Card title={t('cost.spendPerHour')}>
                <Loaded query={spendCurve}>
                  {(metric) => <MetricChart metric={metric} format={(value) => formatMoney(value, report.currency, 3)} />}
                </Loaded>
              </Card>
            </>
          )
        }}
      </Loaded>
    </div>
  )
}
