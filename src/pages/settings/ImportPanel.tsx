import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Download } from 'lucide-react'
import { unwrap } from '../../api/client'
import { useApi } from '../../app/session'
import { Badge, Button, ErrorNote, Field, Input } from '../../components/ui'
import { formatBytes, formatPercent, formatTime } from '../../lib/format'

export type ImportPrefill = { name: string; image: string }

/**
 * 默认文件名: 仓库路径最后一段加 .tar, 去掉 tag 和 digest。
 */
function defaultName(image: string): string {
  const path = image.split('@')[0]
  const last = path.split('/').pop() ?? ''
  const repo = last.split(':')[0]
  return repo === '' ? '' : `${repo}.tar`
}

/**
 * 从镜像仓库导入: brain 趁临时 key 有效时拉一次存成 docker save 文件, key 不保存。
 */
export function ImportPanel({ prefill }: { prefill: ImportPrefill | null }) {
  const { t } = useTranslation()
  const api = useApi()
  const queryClient = useQueryClient()

  const [image, setImage] = useState(prefill?.image ?? '')
  const [name, setName] = useState(prefill?.name ?? '')
  const [nameEdited, setNameEdited] = useState(prefill !== null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')

  // 导入期间每 2 秒查一次进度
  const imports = useQuery({
    queryKey: ['artifacts', 'imports'],
    queryFn: () => unwrap(api.GET('/artifacts/imports')),
    refetchInterval: (query) => (query.state.data?.items.some((job) => job.state === 'importing') ? 2000 : false),
  })

  const start = useMutation({
    mutationFn: () => unwrap(api.POST('/artifacts/{name}/import', {
      params: { path: { name } },
      body: {
        image: image.trim(),
        username: username === '' ? undefined : username,
        password: password === '' ? undefined : password,
      },
    })),
    onSuccess: () => {
      setPassword('')
      queryClient.invalidateQueries({ queryKey: ['artifacts', 'imports'] })
    },
  })

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label={t('imports.image')} hint={t('imports.imageHint')}>
          <Input
            className="font-mono text-xs"
            value={image}
            spellCheck={false}
            placeholder="registry.cn-hangzhou.aliyuncs.com/team/turnstile:v3"
            onChange={(e) => {
              setImage(e.target.value)
              if (!nameEdited) {
                setName(defaultName(e.target.value))
              }
            }}
          />
        </Field>
        <Field label={t('artifacts.name')}>
          <Input className="font-mono text-xs" value={name} onChange={(e) => { setName(e.target.value); setNameEdited(true) }} />
        </Field>
        <Field label={t('imports.username')}>
          <Input value={username} autoComplete="off" onChange={(e) => setUsername(e.target.value)} />
        </Field>
        <Field label={t('imports.password')} hint={t('imports.passwordHint')}>
          <Input type="password" value={password} autoComplete="new-password" onChange={(e) => setPassword(e.target.value)} />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" className="gap-1.5" disabled={image.trim() === '' || name === '' || start.isPending} onClick={() => start.mutate()}>
          <Download size={14} />
          {t('imports.start')}
        </Button>
        <span className="text-xs text-ink-muted">{t('imports.note')}</span>
      </div>
      {start.error != null && <ErrorNote error={start.error} />}

      {(imports.data?.items.length ?? 0) > 0 && (
        <div className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface">
          {imports.data!.items.map((job) => {
            const share = job.total > 0 ? Math.min(1, job.bytes / job.total) : 0
            return (
              <div key={job.name} className="fresh-in flex flex-col gap-1.5 px-3 py-2.5 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs">{job.name}</span>
                  <span className="font-mono text-xs text-ink-muted">← {job.image}</span>
                  <span className="ml-auto">
                    {job.state === 'importing' && <Badge tone="neutral" live>{t('imports.state.importing')}</Badge>}
                    {job.state === 'done' && <Badge tone="good">{t('imports.state.done')}</Badge>}
                    {job.state === 'failed' && <Badge tone="critical">{t('imports.state.failed')}</Badge>}
                  </span>
                </div>
                {job.state === 'importing' && (
                  <div className="flex items-center gap-3">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-plane">
                      <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${share * 100}%` }} />
                    </div>
                    <span className="w-48 shrink-0 text-right text-xs tabular-nums text-ink-secondary">
                      {job.total > 0 ? `${formatBytes(Math.min(job.bytes, job.total))} / ${formatBytes(job.total)} · ${formatPercent(share)}` : t('imports.resolving')}
                    </span>
                  </div>
                )}
                {job.state === 'failed' && job.error && <div className="break-all font-mono text-xs text-status-critical">{job.error}</div>}
                <div className="text-xs text-ink-muted">
                  {formatTime(job.started_at)}
                  {job.finished_at && ` → ${formatTime(job.finished_at)}`}
                  {job.state === 'done' && ` · ${formatBytes(job.bytes)}`}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
