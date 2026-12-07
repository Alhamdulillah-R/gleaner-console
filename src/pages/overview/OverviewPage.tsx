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

  const subtitle = overview.data
    ? t('overview.subtitle', { ready: formatNumber(overview.data.instances.by_state.ready ?? 0), total: formatNumber(overview.data.instances.total) })
    : undefined

  return (
    <div>
      <PageHeader title={t('nav.overview')} description={subtitle} />
      <Loaded query={overview}>
        {(data) => {
          const { spend } = data
          const states = Object.keys(data.instances.by_state)
          const knownStates = instanceStateValues.filter((state) => state !== 'terminated')
          const extraStates = states.filter((state) => !(knownStates as string[]).includes(state))

          const spendItems = [
            { label: t('overview.spendNow'), value: `${formatMoney(spend.per_hour_now, spend.currency)}/h`, used: spend.per_hour_now, cap: spend.cap_per_hour },
            { label: t('overview.spendToday'), value: formatMoney(spend.today, spend.currency), used: spend.today, cap: spend.cap_per_day },
            { label: t('overview.spendMonth'), value: formatMoney(spend.this_month, spend.currency), used: null, cap: null },
            { label: t('overview.projection'), value: formatMoney(spend.month_end_projection, spend.currency), used: null, cap: null },
          ]

          return (
            <div className="flex flex-col gap-5">
              {data.alerts.length > 0 && (
                <section className="rounded-xl border border-status-warning/40 bg-status-warning/8 p-5">
                  <h2 className="mb-3 font-serif text-[17px] font-medium">{t('overview.alerts')}</h2>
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
                </section>
              )}

              <section className="grid grid-cols-2 overflow-hidden rounded-xl border border-line bg-surface lg:grid-cols-4">
                {spendItems.map((item, index) => {
                  const ratio = item.cap != null && item.cap > 0 && item.used !== null ? Math.min(item.used / item.cap, 1) : null
                  return (
                    <div key={item.label} className={`p-5 ${index % 2 === 1 ? 'border-l border-line' : ''} ${index >= 2 ? 'border-t border-line lg:border-t-0' : ''} ${index === 2 ? 'lg:border-l' : ''}`}>
                      <Stat
                        label={item.label}
                        value={item.value}
                        hint={item.used === null ? undefined : item.cap == null ? t('overview.noCap') : t('overview.cap', { value: formatMoney(item.cap, spend.currency) })}
                      />
                      {ratio !== null && (
                        <div className="mt-2 h-1 overflow-hidden rounded-full bg-plane">
                          <div className={`grow-x h-full rounded-full ${ratio >= 0.9 ? 'bg-status-critical' : 'bg-accent'}`} style={{ width: `${Math.max(ratio * 100, 2)}%` }} />
                        </div>
                      )}
                    </div>
                  )
                })}
              </section>

              <div className="grid gap-5 lg:grid-cols-3">
                <Card title={t('overview.workloads')} className="lg:col-span-2">
                  {data.workloads.length === 0 && <Empty>{t('overview.noWorkloads')}</Empty>}
                  <div className="flex flex-col gap-4">
                    {data.workloads.map((workload) => {
                      const ratio = workload.target_concurrency > 0 ? workload.current_concurrency / workload.target_concurrency : 1
                      return (
                        <div key={workload.name}>
                          <div className="mb-1.5 flex items-baseline justify-between gap-2">
                            <span className="font-medium">{workload.name}</span>
                            <span className="text-sm tabular-nums text-ink-secondary">
                              {ratio < 1 && <span className="mr-2"><Badge tone="warning">{t('overview.belowTarget')}</Badge></span>}
                              <span className="font-serif text-lg font-medium text-ink">{formatNumber(workload.current_concurrency)}</span>
                              <span className="text-ink-muted"> / {formatNumber(workload.target_concurrency)}</span>
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-plane">
                            <div className="grow-x h-full rounded-full bg-accent" style={{ width: `${Math.min(ratio, 1) * 100}%` }} />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </Card>

                <Card title={t('overview.instances', { count: data.instances.total })}>
                  <div className="grid grid-cols-2 gap-3">
                    {[...knownStates, ...extraStates].map((state) => (
                      <div key={state} className="rounded-lg bg-canvas px-3 py-2.5">
                        <div className="font-serif text-2xl font-medium tabular-nums">{formatNumber(data.instances.by_state[state] ?? 0)}</div>
                        <div className="mt-1"><EnumBadge group="instanceState" value={state} /></div>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            </div>
          )
        }}
      </Loaded>

      <Card title={t('overview.capacityChart')} className="mt-5">
        <Loaded query={capacity}>
          {(metric) => <MetricChart metric={metric} integer format={(value) => formatNumber(value)} />}
        </Loaded>
      </Card>
    </div>
  )
}
