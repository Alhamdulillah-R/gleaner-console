import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { unwrap } from '../../api/client'
import { instanceStateValues } from '../../api/schema'
import { useApi } from '../../app/session'
import { MetricChart } from '../../components/charts'
import { EnumBadge } from '../../components/status'
import { Badge, Card, Empty, Loaded, PageHeader, Stat, useNow } from '../../components/ui'
import { formatMoney, formatNumber, formatSince } from '../../lib/format'

/**
 * 总览: 各 workload 容量对目标、实例数、花费对上限、告警。
 */
export function OverviewPage() {
  const { t } = useTranslation()
  const api = useApi()
  const now = useNow(30_000)

  const overview = useQuery({
    queryKey: ['overview'],
    queryFn: () => unwrap(api.GET('/overview')),
  })

  // 最近 6 小时的 ready 容量, 按 workload 分组
  const capacity = useQuery({
    queryKey: ['overview', 'capacity'],
    queryFn: () => {
      const to = new Date()
      const from = new Date(to.getTime() - 6 * 3600 * 1000)
      return unwrap(api.GET('/metrics', {
        params: {
          query: {
            name: 'capacity',
            from: from.toISOString(),
            to: to.toISOString(),
            step: 300,
            group_by: 'workload',
          },
        },
      }))
    },
  })

  return (
    <div>
      <PageHeader title={t('nav.overview')} />
      <Loaded query={overview}>
        {(data) => {
          const { spend } = data
          const states = Object.keys(data.instances.by_state)
          const knownStates = instanceStateValues.filter((state) => state !== 'terminated')
          const extraStates = states.filter((state) => !(knownStates as string[]).includes(state))

          return (
            <div className="flex flex-col gap-4">
              {data.alerts.length > 0 && (
                <Card title={t('overview.alerts')}>
                  <ul className="flex flex-col gap-2">
                    {data.alerts.map((alert) => (
                      <li key={alert.id} className="flex flex-wrap items-center gap-2 text-sm">
                        <EnumBadge group="severity" value={alert.severity} />
                        <span className="font-medium">{t(`enum.alertKind.${alert.kind}`, { defaultValue: alert.kind })}</span>
                        <span className="text-ink-secondary">{alert.message}</span>
                        <span className="ml-auto text-xs text-ink-muted">{t('overview.since', { duration: formatSince(alert.since, now) })}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}

              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <Card>
                  <Stat
                    label={t('overview.spendNow')}
                    value={`${formatMoney(spend.per_hour_now, spend.currency)}/h`}
                    hint={spend.cap_per_hour == null ? t('overview.noCap') : t('overview.cap', { value: formatMoney(spend.cap_per_hour, spend.currency) })}
                  />
                </Card>
                <Card>
                  <Stat
                    label={t('overview.spendToday')}
                    value={formatMoney(spend.today, spend.currency)}
                    hint={spend.cap_per_day == null ? t('overview.noCap') : t('overview.cap', { value: formatMoney(spend.cap_per_day, spend.currency) })}
                  />
                </Card>
                <Card>
                  <Stat label={t('overview.spendMonth')} value={formatMoney(spend.this_month, spend.currency)} />
                </Card>
                <Card>
                  <Stat label={t('overview.projection')} value={formatMoney(spend.month_end_projection, spend.currency)} />
                </Card>
              </div>

              <Card title={t('overview.instances', { count: data.instances.total })}>
                <div className="flex flex-wrap gap-x-6 gap-y-3">
                  {[...knownStates, ...extraStates].map((state) => (
                    <div key={state} className="flex items-center gap-2">
                      <EnumBadge group="instanceState" value={state} />
                      <span className="text-lg font-semibold tabular-nums">{formatNumber(data.instances.by_state[state] ?? 0)}</span>
                    </div>
                  ))}
                </div>
              </Card>

              <Card title={t('overview.workloads')}>
                {data.workloads.length === 0 && <Empty>{t('overview.noWorkloads')}</Empty>}
                <div className="flex flex-col gap-3">
                  {data.workloads.map((workload) => {
                    const ratio = workload.target_concurrency > 0 ? workload.current_concurrency / workload.target_concurrency : 1
                    return (
                      <div key={workload.name}>
                        <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                          <span className="font-medium">{workload.name}</span>
                          <span className="tabular-nums text-ink-secondary">
                            {formatNumber(workload.current_concurrency)} / {formatNumber(workload.target_concurrency)}
                            {ratio < 1 && <span className="ml-2"><Badge tone="warning">{t('overview.belowTarget')}</Badge></span>}
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-plane">
                          <div className="h-full rounded-full bg-series-1" style={{ width: `${Math.min(ratio, 1) * 100}%` }} />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </Card>
            </div>
          )
        }}
      </Loaded>

      <Card title={t('overview.capacityChart')} className="mt-4">
        <Loaded query={capacity}>
          {(metric) => <MetricChart metric={metric} integer format={(value) => formatNumber(value)} />}
        </Loaded>
      </Card>
    </div>
  )
}
