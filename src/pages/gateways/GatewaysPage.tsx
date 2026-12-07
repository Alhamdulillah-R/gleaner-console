import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Check, Copy } from 'lucide-react'
import { unwrap, type Schemas } from '../../api/client'
import { useApi } from '../../app/session'
import { MetricChart } from '../../components/charts'
import { EnumBadge } from '../../components/status'
import { Badge, Button, Card, Dialog, Empty, ErrorNote, Loaded, PageHeader, Stat, Table, Tabs, useNow } from '../../components/ui'
import { copyText } from '../../lib/clipboard'
import { formatNumber, formatPercent, formatSince, formatTime } from '../../lib/format'
import { InstanceTable } from '../instances/InstanceTable'
import { ImportGateway } from './ImportGateway'

type Gateway = Schemas['Gateway']

/**
 * 网关列表; 路由带 id 时下方显示该网关详情、监控和它后面的实例。
 */
export function GatewaysPage() {
  const { t } = useTranslation()
  const api = useApi()
  const { id } = useParams()
  const now = useNow(5000)

  // 有待导入的网关时每 5 秒查一次, 等它报到
  const gateways = useQuery({
    queryKey: ['gateways'],
    queryFn: () => unwrap(api.GET('/gateways')),
    refetchInterval: (query) => (query.state.data?.items.some((gateway) => gateway.status === 'pending' || gateway.draining) ? 5000 : false),
  })

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('nav.gateways')} description={t('gateways.describe')} actions={<ImportGateway />} />
      <Card>
        <Loaded query={gateways}>
          {(data) => data.items.length === 0 ? <Empty>{t('gateways.empty')}</Empty> : (
            <Table>
              <thead>
                <tr>
                  <th>{t('gateways.id')}</th>
                  <th>{t('common.status')}</th>
                  <th>{t('gateways.heartbeat')}</th>
                  <th>{t('gateways.load')}</th>
                  <th>{t('gateways.bandwidth')}</th>
                  <th>{t('gateways.capacity')}</th>
                  <th>{t('gateways.workers')}</th>
                  <th>{t('common.version')}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((gateway) => (
                  <tr key={gateway.id} className={gateway.id === id ? 'bg-plane' : ''}>
                    <td>
                      <Link className="font-mono text-accent-strong hover:underline" to={`/gateways/${encodeURIComponent(gateway.id)}`}>{gateway.id}</Link>
                      <div className="text-xs text-ink-muted">{gateway.region} · {gateway.public_addr || '—'}</div>
                    </td>
                    <td><GatewayBadges gateway={gateway} /></td>
                    <td className="whitespace-nowrap" title={formatTime(gateway.last_heartbeat_at)}>{gateway.last_heartbeat_at ? t('common.ago', { duration: formatSince(gateway.last_heartbeat_at, now) }) : '—'}</td>
                    <td className="whitespace-nowrap text-xs">
                      {gateway.load === null ? '—' : (
                        <>
                          <div>CPU {formatNumber(gateway.load.cpu_percent)}%</div>
                          <div className="text-ink-muted">{t('gateways.memory')} {formatNumber(gateway.load.memory_used_gib, 1)} / {formatNumber(gateway.load.memory_total_gib, 1)} G</div>
                        </>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-xs"><BandwidthCell gateway={gateway} /></td>
                    <td>{formatNumber(gateway.in_flight)} / {formatNumber(gateway.capacity)}</td>
                    <td className="whitespace-nowrap text-xs">
                      {gateway.workers.ready} {t('enum.instanceState.ready')} · {gateway.workers.registering} {t('enum.instanceState.registering')} · {gateway.workers.updating} {t('enum.instanceState.updating')} · {gateway.workers.draining} {t('enum.instanceState.draining')}
                    </td>
                    <td className="font-mono text-xs">{gateway.version || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Loaded>
      </Card>

      {id && <GatewayDetail id={id} />}
    </div>
  )
}

/**
 * 状态加上来源、换网关中、等待升级这几个标记。
 */
function GatewayBadges({ gateway }: { gateway: Gateway }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-wrap gap-1">
      <EnumBadge group="gatewayStatus" value={gateway.status} />
      {gateway.draining && <Badge tone="warning" live>{t('gateways.draining')}</Badge>}
      {gateway.up_to_date === false && <Badge tone="warning">{t('regions.updating')}</Badge>}
      {gateway.source === 'config' && <Badge tone="muted">{t('gateways.fromConfig')}</Badge>}
    </div>
  )
}

/**
 * 出网带宽: 当前发送速率对公网带宽上限, 超过 80% 标红。
 */
function BandwidthCell({ gateway }: { gateway: Gateway }) {
  if (gateway.load === null) {
    return <>—</>
  }
  const usage = gateway.bandwidth_usage
  return (
    <div className="flex flex-col gap-1">
      <span>↑ {formatNumber(gateway.load.net_tx_mbps, 1)} / {gateway.public_bandwidth_mbps === null ? '?' : formatNumber(gateway.public_bandwidth_mbps)} Mbps</span>
      {usage !== null && (
        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-plane">
          <div className={`h-full rounded-full ${usage > 0.8 ? 'bg-status-critical' : 'bg-accent'}`} style={{ width: `${Math.min(1, usage) * 100}%` }} />
        </div>
      )}
      <span className="text-ink-muted">↓ {formatNumber(gateway.load.net_rx_mbps, 1)} Mbps</span>
    </div>
  )
}

function GatewayDetail({ id }: { id: string }) {
  const { t } = useTranslation()
  const api = useApi()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [removing, setRemoving] = useState(false)
  const [copied, setCopied] = useState(false)

  const gateway = useQuery({
    queryKey: ['gateways', id],
    queryFn: () => unwrap(api.GET('/gateways/{id}', { params: { path: { id } } })),
  })
  const instances = useQuery({
    queryKey: ['instances', { gateway_id: id }],
    queryFn: () => unwrap(api.GET('/instances', { params: { query: { gateway_id: id } } })),
  })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['gateways'] })
    queryClient.invalidateQueries({ queryKey: ['regions'] })
  }
  const drain = useMutation({
    mutationFn: (resume: boolean) => resume
      ? unwrap(api.POST('/gateways/{id}/resume', { params: { path: { id } } }))
      : unwrap(api.POST('/gateways/{id}/drain', { params: { path: { id } } })),
    onSuccess: refresh,
  })
  const remove = useMutation({
    mutationFn: () => unwrap(api.DELETE('/gateways/{id}', { params: { path: { id } } })),
    onSuccess: () => {
      refresh()
      setRemoving(false)
      void navigate('/gateways')
    },
  })

  return (
    <>
      <Card
        title={t('gateways.detail', { id })}
        actions={gateway.data && (
          <div className="flex gap-2">
            {gateway.data.status !== 'pending' && (
              gateway.data.draining
                ? <Button disabled={drain.isPending} onClick={() => drain.mutate(true)}>{t('gateways.resume')}</Button>
                : <Button disabled={drain.isPending} onClick={() => drain.mutate(false)}>{t('gateways.drain')}</Button>
            )}
            <Button variant="ghost" className="text-status-critical" onClick={() => { remove.reset(); setRemoving(true) }}>{t('common.remove')}</Button>
          </div>
        )}
      >
        <Loaded query={gateway}>
          {(data) => (
            <>
              {drain.error != null && <div className="mb-4"><ErrorNote error={drain.error} /></div>}
              {data.draining && <p className="mb-4 rounded-lg bg-status-warning/10 px-3 py-2 text-sm text-ink-secondary">{t('gateways.drainingHint')}</p>}
              <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                <Stat label={t('common.status')} value={<GatewayBadges gateway={data} />} />
                <Stat label={t('gateways.capacity')} value={`${formatNumber(data.in_flight)} / ${formatNumber(data.capacity)}`} />
                <Stat label="CPU" value={data.load === null ? '—' : `${formatNumber(data.load.cpu_percent)}%`} />
                <Stat label={t('gateways.bandwidth')} value={data.bandwidth_usage === null ? '—' : formatPercent(data.bandwidth_usage)} hint={data.public_bandwidth_mbps === null ? undefined : t('gateways.bandwidthCap', { value: data.public_bandwidth_mbps })} />
              </div>
              <dl className="mt-5 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
                <dt className="text-ink-muted">{t('gateways.publicAddr')}</dt>
                <dd className="font-mono">{data.public_addr || '—'}</dd>
                <dt className="text-ink-muted">{t('gateways.cert')}</dt>
                <dd className="flex items-center gap-2 font-mono text-xs break-all">
                  {data.cert_sha256 || '—'}
                  {data.cert_sha256 && (
                    <button type="button" className="shrink-0 text-ink-muted hover:text-ink" onClick={() => setCopied(copyText(data.cert_sha256))}>
                      {copied ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                  )}
                </dd>
                <dt className="text-ink-muted">{t('gateways.privateAddr')}</dt>
                <dd className="font-mono">{data.private_addr || '—'}</dd>
                <dt className="text-ink-muted">{t('common.region')}</dt>
                <dd>{data.driver}/{data.region}{data.instance_id && <span className="ml-2 font-mono text-xs text-ink-muted">{data.instance_id}</span>}</dd>
                <dt className="text-ink-muted">{t('gateways.enrolled')}</dt>
                <dd>{formatTime(data.enrolled_at)}{data.created_at && <span className="ml-2 text-xs text-ink-muted">{t('gateways.created', { time: formatTime(data.created_at) })}</span>}</dd>
                <dt className="text-ink-muted">{t('common.version')}</dt>
                <dd className="font-mono">{data.version || '—'}</dd>
              </dl>
            </>
          )}
        </Loaded>
      </Card>

      <GatewayCharts id={id} />

      <Card title={t('gateways.replaceTitle')}>
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm text-ink-secondary">
          {[1, 2, 3, 4, 5].map((step) => <li key={step}>{t(`gateways.replaceStep${step}`)}</li>)}
        </ol>
      </Card>

      <Card title={t('gateways.instances')}>
        <Loaded query={instances}>
          {(data) => <InstanceTable items={data.items} />}
        </Loaded>
      </Card>

      <Dialog open={removing} title={t('gateways.removeTitle', { id })} onClose={() => setRemoving(false)}>
        <p className="text-sm text-ink-secondary">{t('gateways.removeDescribe')}</p>
        {remove.error != null && <div className="mt-3"><ErrorNote error={remove.error} /></div>}
        <div className="mt-5 flex justify-end gap-2">
          <Button onClick={() => setRemoving(false)}>{t('common.cancel')}</Button>
          <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate()}>{t('common.remove')}</Button>
        </div>
      </Dialog>
    </>
  )
}

const chartMetrics = [
  { key: 'cpu', names: ['gateway_cpu_percent'], format: (value: number) => `${formatNumber(value)}%` },
  { key: 'memory', names: ['gateway_memory_used_gib'], format: (value: number) => `${formatNumber(value, 2)} G` },
  { key: 'network', names: ['gateway_net_tx_mbps', 'gateway_net_rx_mbps'], format: (value: number) => `${formatNumber(value, 1)} Mbps` },
  { key: 'bandwidthUsage', names: ['gateway_bandwidth_usage'], format: (value: number) => formatPercent(value) },
  { key: 'traffic', names: ['traffic_out_mbps', 'traffic_in_mbps'], format: (value: number) => `${formatNumber(value, 2)} Mbps` },
] as const

/**
 * 网关监控曲线, 时间窗可选。
 */
function GatewayCharts({ id }: { id: string }) {
  const { t } = useTranslation()
  const api = useApi()
  const [hours, setHours] = useState<'1' | '6' | '24'>('6')

  const series = useQuery({
    queryKey: ['metrics', 'gateway', id, hours],
    queryFn: async () => {
      const to = new Date()
      const from = new Date(to.getTime() - Number(hours) * 3600 * 1000)
      const step = Math.max(60, Math.round((Number(hours) * 3600) / 240 / 60) * 60)
      const names = chartMetrics.flatMap((metric) => metric.names)
      const results = await Promise.all(names.map((name) => unwrap(api.GET('/metrics', {
        params: { query: { name, from: from.toISOString(), to: to.toISOString(), step, gateway: id } },
      }))))
      return Object.fromEntries(names.map((name, index) => [name, results[index]]))
    },
    refetchInterval: 60_000,
  })

  return (
    <Card
      title={t('gateways.monitor')}
      actions={<Tabs items={(['1', '6', '24'] as const).map((key) => ({ key, label: t('gateways.lastHours', { count: Number(key) }) }))} value={hours} onChange={setHours} />}
    >
      <Loaded query={series}>
        {(data) => (
          <div className="grid gap-5 lg:grid-cols-2">
            {chartMetrics.map((metric) => {
              // 两条曲线的合成一张图, 序列名换成指标名
              const merged = {
                ...data[metric.names[0]],
                series: metric.names.flatMap((name) => data[name].series.map((item) => ({ ...item, labels: { metric: t(`gateways.metric.${name}`) } }))),
              }
              return (
                <div key={metric.key}>
                  <div className="mb-2 text-[13px] font-medium text-ink-secondary">{t(`gateways.chart.${metric.key}`)}</div>
                  <MetricChart metric={merged} height={180} format={metric.format} />
                </div>
              )
            })}
          </div>
        )}
      </Loaded>
    </Card>
  )
}
