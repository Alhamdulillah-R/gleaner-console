import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { unwrap } from '../../api/client'
import { useApi } from '../../app/session'
import { EnumBadge } from '../../components/status'
import { Card, Empty, Loaded, PageHeader, Stat, Table, useNow } from '../../components/ui'
import { formatNumber, formatSince, formatTime } from '../../lib/format'
import { InstanceTable } from '../instances/InstanceTable'

/**
 * 网关列表; 路由带 id 时下方显示该网关详情和它后面的实例。
 */
export function GatewaysPage() {
  const { t } = useTranslation()
  const api = useApi()
  const { id } = useParams()
  const now = useNow(5000)

  const gateways = useQuery({
    queryKey: ['gateways'],
    queryFn: () => unwrap(api.GET('/gateways')),
  })

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t('nav.gateways')} />
      <Card>
        <Loaded query={gateways}>
          {(data) => data.items.length === 0 ? <Empty>{t('gateways.empty')}</Empty> : (
            <Table>
              <thead>
                <tr>
                  <th>{t('gateways.id')}</th>
                  <th>{t('common.region')}</th>
                  <th>{t('common.status')}</th>
                  <th>{t('gateways.heartbeat')}</th>
                  <th>{t('gateways.publicAddr')}</th>
                  <th>{t('gateways.capacity')}</th>
                  <th>{t('gateways.inFlight')}</th>
                  <th>{t('gateways.workers')}</th>
                  <th>{t('common.version')}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((gateway) => (
                  <tr key={gateway.id} className={gateway.id === id ? 'bg-plane' : ''}>
                    <td><Link className="font-mono text-accent-strong hover:underline" to={`/gateways/${encodeURIComponent(gateway.id)}`}>{gateway.id}</Link></td>
                    <td>{gateway.driver}/{gateway.region}</td>
                    <td><EnumBadge group="gatewayStatus" value={gateway.status} /></td>
                    <td title={formatTime(gateway.last_heartbeat_at)}>{t('common.ago', { duration: formatSince(gateway.last_heartbeat_at, now) })}</td>
                    <td className="font-mono">{gateway.public_addr || '—'}</td>
                    <td>{formatNumber(gateway.capacity)}</td>
                    <td>{formatNumber(gateway.in_flight)}</td>
                    <td className="whitespace-nowrap">
                      {gateway.workers.ready} {t('enum.instanceState.ready')} · {gateway.workers.registering} {t('enum.instanceState.registering')} · {gateway.workers.updating} {t('enum.instanceState.updating')} · {gateway.workers.draining} {t('enum.instanceState.draining')}
                    </td>
                    <td>{gateway.version || '—'}</td>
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

function GatewayDetail({ id }: { id: string }) {
  const { t } = useTranslation()
  const api = useApi()

  const gateway = useQuery({
    queryKey: ['gateways', id],
    queryFn: () => unwrap(api.GET('/gateways/{id}', { params: { path: { id } } })),
  })
  const instances = useQuery({
    queryKey: ['instances', { gateway_id: id }],
    queryFn: () => unwrap(api.GET('/instances', { params: { query: { gateway_id: id } } })),
  })

  return (
    <>
      <Card title={t('gateways.detail', { id })}>
        <Loaded query={gateway}>
          {(data) => (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <Stat label={t('common.status')} value={<EnumBadge group="gatewayStatus" value={data.status} />} />
              <Stat label={t('gateways.capacity')} value={formatNumber(data.capacity)} />
              <Stat label={t('gateways.inFlight')} value={formatNumber(data.in_flight)} />
              <Stat label={t('gateways.heartbeat')} value={<span className="text-base">{formatTime(data.last_heartbeat_at)}</span>} />
              <Stat label={t('gateways.publicAddr')} value={<span className="font-mono text-base">{data.public_addr}</span>} />
              <Stat label={t('gateways.privateAddr')} value={<span className="font-mono text-base">{data.private_addr}</span>} />
              <Stat label={t('common.version')} value={<span className="text-base">{data.version}</span>} />
              <Stat label={t('common.driver')} value={<span className="text-base">{data.driver}/{data.region}</span>} />
            </div>
          )}
        </Loaded>
      </Card>
      <Card title={t('gateways.instances')}>
        <Loaded query={instances}>
          {(data) => <InstanceTable items={data.items} />}
        </Loaded>
      </Card>
    </>
  )
}
