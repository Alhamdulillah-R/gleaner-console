import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { unwrap } from '../../api/client'
import { useApi } from '../../app/session'
import { Badge, Card, Empty, Loaded, PageHeader, Stat, Table } from '../../components/ui'
import { formatNumber, formatPercent, formatTime } from '../../lib/format'
import { DeployList } from './DeployList'
import { DeployOutputDialog } from './DeployOutput'
import { RedeployButton } from './Redeploy'

/**
 * workload 实时状态: 并发对目标、SLA 对实测 p95、A/B 副本分布和流量占比。
 */
export function WorkloadsPage() {
  const { t } = useTranslation()
  const api = useApi()
  const [viewing, setViewing] = useState<string | null>(null)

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
                <Card
                  key={workload.name}
                  title={<span>{workload.name} <span className="ml-1 font-mono text-xs font-normal text-ink-muted" title={workload.revision}>{workload.revision.slice(0, 12)}</span></span>}
                  actions={<RedeployButton workload={workload.name} />}
                >
                  {workload.deploy_failure && (
                    <div className="mb-4 rounded-lg border border-status-critical/40 bg-status-critical/5 p-3">
                      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                        <Badge tone="critical">{t('workloads.deployFailed')}</Badge>
                        <span className="text-ink-secondary">{t('workloads.deployFailedAt', { time: formatTime(workload.deploy_failure.at) })}</span>
                        <span className="font-mono text-xs text-ink-muted">{workload.deploy_failure.instance_id} · {workload.deploy_failure.revision.slice(0, 12)}</span>
                      </div>
                      <p className="mb-2 text-xs text-ink-secondary">
                        {t('workloads.deployFailedHint')}
                        {workload.deploy_failure.deploy_id && (
                          <button type="button" className="ml-2 text-accent-strong hover:underline" onClick={() => setViewing(workload.deploy_failure!.deploy_id!)}>{t('deploys.fullOutput')}</button>
                        )}
                      </p>
                      <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-all rounded-md bg-ink px-3 py-2 font-mono text-xs leading-relaxed text-canvas">{workload.deploy_failure.error}</pre>
                    </div>
                  )}
                  <div className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-4">
                    <Stat label={t('workloads.concurrency')} value={`${formatNumber(workload.current_concurrency)} / ${formatNumber(workload.target_concurrency)}`} />
                    <Stat
                      label={t('workloads.p95')}
                      value={workload.p95_ms == null ? '—' : `${formatNumber(workload.p95_ms)} ms`}
                      hint={<>{t('workloads.sla', { value: workload.sla_p95_ms })} {overSla && <Badge tone="critical">{t('workloads.overSla')}</Badge>}</>}
                    />
                    <Stat
                      label={t('workloads.updated')}
                      value={`${formatNumber(workload.up_to_date_instances)} / ${formatNumber(workload.instances)}`}
                      hint={workload.up_to_date_instances < workload.instances && workload.deploy_failure === null ? <Badge tone="neutral" live>{t('workloads.rolling')}</Badge> : undefined}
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
                  <DeployList workload={workload.name} />
                </Card>
              )
            })}
          </div>
        )}
      </Loaded>
      <DeployOutputDialog deployId={viewing} onClose={() => setViewing(null)} />
    </div>
  )
}
