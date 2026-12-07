import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { unwrap, type Schemas } from '../../api/client'
import { useApi } from '../../app/session'
import { EnumBadge } from '../../components/status'
import { Button, Dialog, Empty, ErrorNote, Table, useNow } from '../../components/ui'
import { formatMoney, formatNumber, formatSince, formatTime } from '../../lib/format'
import { LogsDialog } from './LogsDialog'

type Instance = Schemas['Instance']

/**
 * 实例表格, 带排空和释放两个操作, 实例页和网关详情共用。
 */
export function InstanceTable({ items }: { items: Instance[] }) {
  const { t } = useTranslation()
  const api = useApi()
  const queryClient = useQueryClient()
  const now = useNow(10_000)
  const [pending, setPending] = useState<{ instance: Instance; action: 'drain' | 'terminate' } | null>(null)
  const [logs, setLogs] = useState<string | null>(null)

  const act = useMutation({
    mutationFn: ({ instance, action }: { instance: Instance; action: 'drain' | 'terminate' }) => {
      const params = { params: { path: { id: instance.id } } }
      if (action === 'drain') {
        return unwrap(api.POST('/instances/{id}/drain', params))
      }
      return unwrap(api.POST('/instances/{id}/terminate', params))
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['instances'] })
      queryClient.invalidateQueries({ queryKey: ['overview'] })
      setPending(null)
    },
  })

  if (items.length === 0) {
    return <Empty>{t('instances.empty')}</Empty>
  }

  return (
    <>
      <Table>
        <thead>
          <tr>
            <th>{t('instances.id')}</th>
            <th>{t('instances.zone')}</th>
            <th>{t('instances.type')}</th>
            <th>{t('instances.price')}</th>
            <th>{t('common.status')}</th>
            <th>{t('instances.workload')}</th>
            <th>{t('common.version')}</th>
            <th>{t('instances.uptime')}</th>
            <th>{t('instances.throughput')}</th>
            <th>{t('instances.p95')}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {items.map((instance) => {
            const active = instance.state !== 'terminated'
            return (
              <tr key={instance.id}>
                <td className="whitespace-nowrap font-mono text-xs">
                  {instance.id}
                  {instance.private_ip && <div className="text-ink-muted">{instance.private_ip}</div>}
                </td>
                <td className="whitespace-nowrap">{instance.zone}</td>
                <td className="whitespace-nowrap">
                  {instance.instance_type}
                  <div className="text-xs text-ink-muted">{instance.cpu}C {formatNumber(instance.memory_gib, 0)}G {instance.arch}</div>
                </td>
                <td className="whitespace-nowrap">{formatMoney(instance.price_per_hour, instance.currency, 4)}/h</td>
                <td>
                  <EnumBadge group="instanceState" value={instance.state} />
                  {instance.reclaim_notice_at && <div className="mt-1 text-xs text-status-critical">{t('instances.reclaimNotice')}</div>}
                  {instance.termination_reason && <div className="mt-1 text-xs text-ink-muted">{t(`enum.terminationReason.${instance.termination_reason}`, { defaultValue: instance.termination_reason })}</div>}
                </td>
                <td className="whitespace-nowrap">{instance.workload ?? '—'}{instance.replica && <span className="text-ink-muted"> · {instance.replica}</span>}</td>
                <td>
                  <span className="font-mono text-xs" title={instance.revision ?? undefined}>{instance.revision ? instance.revision.slice(0, 12) : '—'}</span>
                  {instance.image_version && <div className="text-xs text-ink-muted">{t('instances.image', { version: instance.image_version })}</div>}
                  {instance.gleaner && <div className="font-mono text-[11px] text-ink-muted" title={instance.gleaner}>gleaner {instance.gleaner.slice(0, 7)}</div>}
                </td>
                <td className="whitespace-nowrap" title={formatTime(instance.launched_at)}>{active ? formatSince(instance.launched_at, now) : formatTime(instance.terminated_at)}</td>
                <td>{formatNumber(instance.throughput_per_s, 1)}</td>
                <td>{formatNumber(instance.p95_ms)}</td>
                <td className="whitespace-nowrap text-right">
                  {active && (
                    <>
                      {instance.workload && <Button variant="ghost" onClick={() => setLogs(instance.id)}>{t('logs.button')}</Button>}
                      <Button variant="ghost" disabled={instance.state === 'draining'} onClick={() => { act.reset(); setPending({ instance, action: 'drain' }) }}>{t('instances.drain')}</Button>
                      <Button variant="ghost" className="text-status-critical" onClick={() => { act.reset(); setPending({ instance, action: 'terminate' }) }}>{t('instances.terminate')}</Button>
                    </>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </Table>

      <Dialog open={pending !== null} title={pending ? t(`instances.${pending.action}Title`, { id: pending.instance.id }) : ''} onClose={() => setPending(null)}>
        {pending && (
          <>
            <p className="text-sm text-ink-secondary">{t(`instances.${pending.action}Describe`)}</p>
            {act.error && <div className="mt-3"><ErrorNote error={act.error} /></div>}
            <div className="mt-4 flex justify-end gap-2">
              <Button onClick={() => setPending(null)}>{t('common.cancel')}</Button>
              <Button variant={pending.action === 'terminate' ? 'danger' : 'primary'} disabled={act.isPending} onClick={() => act.mutate(pending)}>
                {t(`instances.${pending.action}`)}
              </Button>
            </div>
          </>
        )}
      </Dialog>

      <LogsDialog instanceId={logs} onClose={() => setLogs(null)} />
    </>
  )
}
