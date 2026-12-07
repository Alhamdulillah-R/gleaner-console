import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { unwrap } from '../api/client'
import { Button, Dialog, ErrorNote, Field, Input, TypeToConfirm } from '../components/ui'
import { formatTime } from '../lib/format'
import { useApi } from './session'

type ControlAction = 'pause' | 'drain-all' | 'terminate-all'

export function useControlState() {
  const api = useApi()
  return useQuery({
    queryKey: ['control'],
    queryFn: () => unwrap(api.GET('/control')),
  })
}

/**
 * 暂停时在每个页面顶部显示的横幅, 带恢复按钮。
 */
export function PauseBanner() {
  const { t } = useTranslation()
  const api = useApi()
  const queryClient = useQueryClient()
  const control = useControlState()

  const resume = useMutation({
    mutationFn: () => unwrap(api.POST('/control/resume')),
    onSuccess: (state) => {
      queryClient.setQueryData(['control'], state)
      queryClient.invalidateQueries({ queryKey: ['overview'] })
    },
  })

  if (!control.data?.paused) {
    return null
  }

  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-status-warning/50 bg-status-warning/12 px-4 py-2.5 text-sm md:px-8">
      <span className="font-semibold">{t('control.pausedBanner')}</span>
      <span className="text-ink-secondary">
        {formatTime(control.data.paused_at)}
        {control.data.paused_reason && ` · ${control.data.paused_reason}`}
      </span>
      <Button className="ml-auto" variant="primary" disabled={resume.isPending} onClick={() => resume.mutate()}>{t('control.resume')}</Button>
      {resume.error && <ErrorNote error={resume.error} />}
    </div>
  )
}

/**
 * 紧急操作集中在这里, 每个都要输入操作名确认。
 */
export function ControlPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const api = useApi()
  const queryClient = useQueryClient()
  const control = useControlState()
  const [action, setAction] = useState<ControlAction | null>(null)
  const [reason, setReason] = useState('')

  const run = useMutation({
    mutationFn: (which: ControlAction) => {
      if (which === 'pause') {
        return unwrap(api.POST('/control/pause', { body: reason === '' ? {} : { reason } }))
      }
      if (which === 'drain-all') {
        return unwrap(api.POST('/control/drain-all', { body: { confirm: 'drain-all' } }))
      }
      return unwrap(api.POST('/control/terminate-all', { body: { confirm: 'terminate-all' } }))
    },
    onSuccess: (state) => {
      queryClient.setQueryData(['control'], state)
      queryClient.invalidateQueries({ queryKey: ['overview'] })
      queryClient.invalidateQueries({ queryKey: ['instances'] })
      setAction(null)
      setReason('')
      onClose()
    },
  })

  const actions: { key: ControlAction; danger: boolean }[] = [
    { key: 'pause', danger: false },
    { key: 'drain-all', danger: true },
    { key: 'terminate-all', danger: true },
  ]

  return (
    <>
      <Dialog open={open && action === null} title={t('control.title')} onClose={onClose}>
        <p className="mb-4 text-sm text-ink-secondary">
          {control.data?.paused ? t('control.statePaused') : t('control.stateRunning')}
        </p>
        <div className="flex flex-col gap-3">
          {actions.map((item) => (
            <div key={item.key} className="flex items-center justify-between gap-3 rounded-md border border-line p-3">
              <div>
                <div className="font-mono text-sm font-semibold">{item.key}</div>
                <div className="text-xs text-ink-secondary">{t(`control.describe.${item.key}`)}</div>
              </div>
              <Button
                variant={item.danger ? 'danger' : 'default'}
                disabled={item.key === 'pause' && control.data?.paused}
                onClick={() => { run.reset(); setAction(item.key) }}
              >
                {t('control.run')}
              </Button>
            </div>
          ))}
        </div>
        <div className="mt-4 flex justify-end">
          <Button onClick={onClose}>{t('common.close')}</Button>
        </div>
      </Dialog>

      <TypeToConfirm
        open={open && action !== null}
        title={action ?? ''}
        action={action ?? ''}
        description={action ? t(`control.describe.${action}`) : ''}
        busy={run.isPending}
        error={run.error}
        onConfirm={() => action && run.mutate(action)}
        onClose={() => setAction(null)}
      >
        {action === 'pause' && (
          <div className="mb-3">
            <Field label={t('control.reason')}>
              <Input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
            </Field>
          </div>
        )}
      </TypeToConfirm>
    </>
  )
}
