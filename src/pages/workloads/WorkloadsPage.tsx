import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { unwrap } from '../../api/client'
import { useApi } from '../../app/session'
import { Badge, Card, Empty, Loaded, PageHeader, Stat, Table } from '../../components/ui'
import { formatNumber, formatPercent } from '../../lib/format'

/**
 * workload 实时状态: 并发对目标、SLA 对实测 p95、A/B 副本分布和流量占比。
 */
export function WorkloadsPage() {
  const { t } = useTranslation()
  const api = useApi()

  const workloads = useQuery({
    queryKey: ['workloads'],
    queryFn: () => unwrap(api.GET('/workloads')),
  })

  return (
    <div>
      <PageHeader title={t('nav.workloads')} />
      <Loaded query={workloads}>
        {(data) => data.items.length === 0 ? <Card><Empty>{t('overview.noWorkloads')}</Empty></Card> : (
          <div className="flex flex-col gap-4">
            {data.items.map((workload) => {
              const overSla = workload.p95_ms !== null && workload.p95_ms !== undefined && workload.p95_ms > workload.sla_p95_ms
              return (
                <Card key={workload.name} title={<span>{workload.name} <span className="font-normal text-ink-muted">{workload.version}</span></span>}>
                  <div className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-4">
                    <Stat label={t('workloads.concurrency')} value={`${formatNumber(workload.current_concurrency)} / ${formatNumber(workload.target_concurrency)}`} />
                    <Stat
                      label={t('workloads.p95')}
                      value={workload.p95_ms == null ? '—' : `${formatNumber(workload.p95_ms)} ms`}
                      hint={<>{t('workloads.sla', { value: workload.sla_p95_ms })} {overSla && <Badge tone="critical">{t('workloads.overSla')}</Badge>}</>}
                    />
                    <Stat label={t('workloads.throughput')} value={workload.throughput_per_s == null ? '—' : `${formatNumber(workload.throughput_per_s, 1)}/s`} />
                  </div>
                  <Table>
                    <thead>
                      <tr>
                        <th>{t('workloads.replica')}</th>
                        <th>{t('common.region')}</th>
                        <th>{t('instances.type')}</th>
                        <th>{t('workloads.instances')}</th>
                        <th>{t('workloads.replicaConcurrency')}</th>
                        <th>{t('workloads.trafficShare')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {workload.replicas.map((replica) => (
                        <tr key={replica.replica}>
                          <td className="font-semibold">{replica.replica}</td>
                          <td>{replica.region ?? '—'}</td>
                          <td>
                            {replica.machines.length === 0 ? '—' : replica.machines.map((machine) => (
                              <div key={machine.instance_type} className="whitespace-nowrap">
                                {machine.count} × <span className="font-mono text-xs">{machine.instance_type}</span>
                                <span className="ml-1 text-xs text-ink-muted">{t('workloads.slotsEach', { count: machine.slots })}</span>
                              </div>
                            ))}
                          </td>
                          <td>{formatNumber(replica.instances)}</td>
                          <td>{formatNumber(replica.concurrency)}</td>
                          <td>
                            <div className="flex items-center gap-2">
                              <div className="h-2 w-24 overflow-hidden rounded-full bg-plane">
                                <div className="grow-x h-full rounded-full bg-series-1" style={{ width: `${replica.traffic_share * 100}%` }} />
                              </div>
                              {formatPercent(replica.traffic_share)}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </Card>
              )
            })}
          </div>
        )}
      </Loaded>
    </div>
  )
}
