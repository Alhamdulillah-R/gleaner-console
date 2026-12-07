import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ChevronRight } from 'lucide-react'
import { unwrap } from '../../api/client'
import { useApi } from '../../app/session'
import { Badge, Empty, Loaded, Table } from '../../components/ui'
import { formatBytes, formatSeconds, formatTime } from '../../lib/format'
import { DeployOutputDialog } from './DeployOutput'

/**
 * 服务的部署记录, 每台 worker 每跑一次部署脚本一条, 点开看全文。
 */
export function DeployList({ workload }: { workload: string }) {
  const { t } = useTranslation()
  const api = useApi()
  const [open, setOpen] = useState(false)
  const [viewing, setViewing] = useState<string | null>(null)

  const deploys = useQuery({
    queryKey: ['deploys', workload],
    queryFn: () => unwrap(api.GET('/workloads/{name}/deploys', { params: { path: { name: workload }, query: { limit: 50 } } })),
    enabled: open,
  })

  return (
    <div className="mt-4 border-t border-line pt-3">
      <button type="button" className="flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-ink" onClick={() => setOpen(!open)}>
        <ChevronRight size={16} className={`transition-transform ${open ? 'rotate-90' : ''}`} />
        {t('deploys.title')}
      </button>
      {open && (
        <div className="fresh-in mt-3">
          <Loaded query={deploys}>
            {(data) => data.items.length === 0 ? <Empty>{t('deploys.empty')}</Empty> : (
              <Table>
                <thead>
                  <tr>
                    <th>{t('deploys.startedAt')}</th>
                    <th>{t('instances.id')}</th>
                    <th>{t('deploys.revision')}</th>
                    <th>{t('deploys.duration')}</th>
                    <th>{t('deploys.result')}</th>
                    <th>{t('deploys.size')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((deploy) => (
                    <tr key={deploy.id}>
                      <td className="whitespace-nowrap">{formatTime(deploy.started_at)}</td>
                      <td className="font-mono text-xs">{deploy.instance_id}</td>
                      <td className="font-mono text-xs" title={deploy.revision}>{deploy.revision.slice(0, 12)}</td>
                      <td className="whitespace-nowrap">{formatSeconds((Date.parse(deploy.finished_at) - Date.parse(deploy.started_at)) / 1000)}</td>
                      <td>
                        {deploy.exit_code === 0 && <Badge tone="good">{t('deploys.ok')}</Badge>}
                        {deploy.exit_code !== 0 && deploy.timed_out && <Badge tone="critical">{t('deploys.timedOut')}</Badge>}
                        {deploy.exit_code === -1 && !deploy.timed_out && <Badge tone="critical">{t('deploys.notStarted')}</Badge>}
                        {deploy.exit_code > 0 && !deploy.timed_out && <Badge tone="critical">{t('deploys.exit', { code: deploy.exit_code })}</Badge>}
                      </td>
                      <td className="whitespace-nowrap">{formatBytes(deploy.size)}</td>
                      <td className="text-right">
                        <button type="button" className="text-sm text-accent-strong hover:underline" onClick={() => setViewing(deploy.id)}>{t('deploys.view')}</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Loaded>
        </div>
      )}
      <DeployOutputDialog deployId={viewing} onClose={() => setViewing(null)} />
    </div>
  )
}
