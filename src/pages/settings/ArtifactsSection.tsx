import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Upload } from 'lucide-react'
import { unwrap } from '../../api/client'
import { useApi, useSession } from '../../app/session'
import { Badge, Button, Dialog, Empty, ErrorNote, Field, Input, Loaded, Table } from '../../components/ui'
import { uploadArtifact } from '../../lib/artifacts'
import { formatBytes, formatPercent, formatTime } from '../../lib/format'
import { ImportPanel, type ImportPrefill } from './ImportPanel'

type UploadState = {
  file: File
  name: string
  loaded: number
  total: number
  controller: AbortController
}

/**
 * 上传给 worker 用的文件: 镜像、tar.gz 等。同名替换会让用到它的服务逐台重新部署。
 */
export function ArtifactsSection() {
  const { t } = useTranslation()
  const api = useApi()
  const { connection } = useSession()
  const queryClient = useQueryClient()
  const picker = useRef<HTMLInputElement>(null)

  const [picked, setPicked] = useState<File | null>(null)
  const [name, setName] = useState('')
  const [upload, setUpload] = useState<UploadState | null>(null)
  const [uploadError, setUploadError] = useState<unknown>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [mode, setMode] = useState<'upload' | 'import'>('upload')
  // 重新导入: 换一个 key 让导入面板重建, 填好镜像和文件名
  const [prefill, setPrefill] = useState<{ key: number; value: ImportPrefill } | null>(null)

  const artifacts = useQuery({
    queryKey: ['artifacts'],
    queryFn: () => unwrap(api.GET('/artifacts')),
  })
  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: () => unwrap(api.GET('/settings')),
  })

  const usedBy = (artifact: string) => (settings.data?.workloads ?? []).filter((workload) => workload.artifacts.includes(artifact)).map((workload) => workload.name)

  const remove = useMutation({
    mutationFn: (artifact: string) => unwrap(api.DELETE('/artifacts/{name}', { params: { path: { name: artifact } } })),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['artifacts'] })
      setDeleting(null)
    },
  })

  const start = async () => {
    if (picked === null || name === '') {
      return
    }

    const next: UploadState = { file: picked, name, loaded: 0, total: picked.size, controller: new AbortController() }
    setUpload(next)
    setUploadError(null)
    try {
      await uploadArtifact(connection, name, picked, (loaded, total) => setUpload((current) => current && { ...current, loaded, total }), next.controller.signal)
      queryClient.invalidateQueries({ queryKey: ['artifacts'] })
      setPicked(null)
      setName('')
      if (picker.current) {
        picker.current.value = ''
      }
    } catch (err) {
      setUploadError(err)
    } finally {
      setUpload(null)
    }
  }

  const replacing = (artifacts.data?.items ?? []).some((artifact) => artifact.name === name)
  const replacingUsers = replacing ? usedBy(name) : []

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-ink-secondary">{t('artifacts.describe')}</p>

      <div id="artifact-source" className="rounded-xl border border-dashed border-line-strong bg-canvas p-4">
        <div className="mb-4 inline-flex rounded-lg bg-plane p-0.5">
          {(['upload', 'import'] as const).map((item) => (
            <button
              key={item}
              type="button"
              className={`rounded-md px-3 py-1.5 text-sm transition-colors ${item === mode ? 'bg-surface font-medium text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'}`}
              onClick={() => setMode(item)}
            >
              {t(`artifacts.mode.${item}`)}
            </button>
          ))}
        </div>
        {mode === 'import' ? <ImportPanel key={prefill?.key ?? 0} prefill={prefill?.value ?? null} /> : (
          <>
          <div className="grid gap-4 sm:grid-cols-[auto_1fr_auto] sm:items-end">
            <Field label={t('artifacts.file')}>
              <input
                ref={picker}
                type="file"
                disabled={upload !== null}
                className="text-sm file:mr-3 file:rounded-lg file:border file:border-line-strong file:bg-surface file:px-3 file:py-1.5 file:text-sm file:text-ink hover:file:bg-plane"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null
                  setPicked(file)
                  setName(file?.name ?? '')
                }}
              />
            </Field>
            <Field label={t('artifacts.name')} hint={picked ? formatBytes(picked.size) : undefined}>
              <Input value={name} disabled={upload !== null} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Button variant="primary" className="gap-1.5" disabled={picked === null || name === '' || upload !== null} onClick={start}>
              <Upload size={14} />
              {replacing ? t('artifacts.replace') : t('artifacts.upload')}
            </Button>
          </div>
          {replacing && upload === null && (
            <p className="mt-3 text-xs text-status-serious">
              {replacingUsers.length > 0 ? t('artifacts.replaceUsed', { names: replacingUsers.join(', ') }) : t('artifacts.replaceUnused')}
            </p>
          )}
          {upload !== null && (
            <div className="mt-4 flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-plane">
                <div className="h-full rounded-full bg-accent transition-[width] duration-200" style={{ width: `${upload.total > 0 ? (upload.loaded / upload.total) * 100 : 0}%` }} />
              </div>
              <span className="w-56 shrink-0 text-right text-xs tabular-nums text-ink-secondary">
                {formatBytes(upload.loaded)} / {formatBytes(upload.total)} · {formatPercent(upload.total > 0 ? upload.loaded / upload.total : 0)}
              </span>
              <Button variant="ghost" onClick={() => upload.controller.abort()}>{t('common.cancel')}</Button>
            </div>
          )}
          {uploadError != null && <div className="mt-3"><ErrorNote error={uploadError} /></div>}
          </>
        )}
      </div>

      <Loaded query={artifacts}>
        {(data) => data.items.length === 0 ? <Empty>{t('artifacts.empty')}</Empty> : (
          <Table>
            <thead>
              <tr>
                <th>{t('artifacts.name')}</th>
                <th>{t('artifacts.size')}</th>
                <th>SHA-256</th>
                <th>{t('artifacts.uploadedAt')}</th>
                <th>{t('artifacts.usedBy')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.items.map((artifact) => {
                const users = usedBy(artifact.name)
                return (
                  <tr key={artifact.name}>
                    <td>
                      <div className="font-mono text-xs">{artifact.name}</div>
                      {artifact.source && (
                        <div className="mt-0.5 font-mono text-[11px] text-ink-muted" title={artifact.source_digest}>
                          ← {artifact.source_image ?? artifact.source}
                          {artifact.source_digest && <span className="ml-1">{artifact.source_digest.replace('sha256:', '').slice(0, 12)}</span>}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap">{formatBytes(artifact.size)}</td>
                    <td className="font-mono text-xs text-ink-muted" title={artifact.sha256}>{artifact.sha256.slice(0, 12)}</td>
                    <td className="whitespace-nowrap">{formatTime(artifact.uploaded_at)}</td>
                    <td>{users.length === 0 ? <span className="text-ink-muted">—</span> : users.map((user) => <span key={user} className="mr-1.5"><Badge tone="neutral">{user}</Badge></span>)}</td>
                    <td className="whitespace-nowrap text-right">
                      {artifact.source && (
                        <Button
                          variant="ghost"
                          onClick={() => {
                            setMode('import')
                            setPrefill({ key: Date.now(), value: { name: artifact.name, image: artifact.source_image ?? artifact.source! } })
                            document.getElementById('artifact-source')?.scrollIntoView({ behavior: 'smooth' })
                          }}
                        >
                          {t('imports.again')}
                        </Button>
                      )}
                      <Button variant="ghost" className="text-status-critical" disabled={users.length > 0} title={users.length > 0 ? t('artifacts.inUse') : undefined} onClick={() => { remove.reset(); setDeleting(artifact.name) }}>
                        {t('common.remove')}
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </Table>
        )}
      </Loaded>

      <Dialog open={deleting !== null} title={t('artifacts.deleteTitle', { name: deleting ?? '' })} onClose={() => setDeleting(null)}>
        <p className="text-sm text-ink-secondary">{t('artifacts.deleteDescribe')}</p>
        {remove.error != null && <div className="mt-3"><ErrorNote error={remove.error} /></div>}
        <div className="mt-5 flex justify-end gap-2">
          <Button onClick={() => setDeleting(null)}>{t('common.cancel')}</Button>
          <Button variant="danger" disabled={remove.isPending} onClick={() => deleting && remove.mutate(deleting)}>{t('common.remove')}</Button>
        </div>
      </Dialog>
    </div>
  )
}
