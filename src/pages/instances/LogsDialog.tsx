import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { apiBase, unwrap } from '../../api/client'
import { useApi, useSession } from '../../app/session'
import { Button, Dialog, ErrorNote, Field, NumberInput } from '../../components/ui'

// 跟踪时最多留这么多行, 再多浏览器会卡
const keepLines = 20000

/**
 * 实例的运行日志: 先取最后 N 行, 可以切到实时跟踪。
 */
export function LogsDialog({ instanceId, onClose }: { instanceId: string | null; onClose: () => void }) {
  const { t } = useTranslation()

  return (
    <Dialog open={instanceId !== null} title={t('logs.title', { id: instanceId ?? '' })} onClose={onClose} wide>
      {instanceId !== null && <LogsView instanceId={instanceId} />}
    </Dialog>
  )
}

function LogsView({ instanceId }: { instanceId: string }) {
  const { t } = useTranslation()
  const api = useApi()
  const { connection } = useSession()
  const box = useRef<HTMLPreElement>(null)

  const [tail, setTail] = useState<number | null>(200)
  const [follow, setFollow] = useState(false)
  const [lines, setLines] = useState<string[]>([])
  const [error, setError] = useState<unknown>(null)
  const [state, setState] = useState<'loading' | 'live' | 'ended' | 'idle'>('loading')
  const [reload, setReload] = useState(0)
  const stick = useRef(true)

  const count = Math.min(5000, Math.max(0, tail ?? 200))

  // 不跟踪: 取一次最后 N 行
  useEffect(() => {
    if (follow) {
      return
    }

    let cancelled = false
    setState('loading')
    setError(null)
    unwrap(api.GET('/instances/{id}/logs', { params: { path: { id: instanceId }, query: { tail: count } }, parseAs: 'text' }))
      .then((text: string | undefined) => {
        // 日志为空时 brain 回空 body, openapi-fetch 给的是 undefined
        if (!cancelled) {
          setLines(!text ? [] : text.replace(/\n$/, '').split('\n'))
          setState('idle')
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err)
          setState('idle')
        }
      })
    return () => { cancelled = true }
  }, [api, instanceId, count, follow, reload])

  // 跟踪: SSE 第一条是最后 N 行, 之后每段追加; 收到 end 或断开时, 实例还在就重连
  useEffect(() => {
    if (!follow) {
      return
    }

    let source: EventSource | null = null
    let retry: number | null = null
    let closed = false

    const open = (first: boolean) => {
      setState('loading')
      const url = `${apiBase(connection)}/instances/${encodeURIComponent(instanceId)}/logs/stream?tail=${count}&token=${encodeURIComponent(connection.token)}`
      source = new EventSource(url)
      let initial = true

      source.addEventListener('message', (message) => {
        const chunk = JSON.parse(message.data) as { at: string; lines: string[] }
        setState('live')
        setError(null)
        setLines((current) => {
          const next = initial && first ? chunk.lines : [...current, ...chunk.lines]
          initial = false
          return next.length > keepLines ? next.slice(next.length - keepLines) : next
        })
      })

      const stop = () => {
        source?.close()
        source = null
        if (closed) {
          return
        }

        // 取一次最后几行: 实例已释放会拿到 404 和原因, 否则 3 秒后重连
        unwrap(api.GET('/instances/{id}/logs', { params: { path: { id: instanceId }, query: { tail: 0 } }, parseAs: 'text' }))
          .then(() => {
            if (!closed) {
              retry = window.setTimeout(() => open(false), 3000)
            }
          })
          .catch((err) => {
            if (!closed) {
              setError(err)
              setState('ended')
            }
          })
      }

      source.addEventListener('end', stop)
      source.addEventListener('error', () => {
        if (source?.readyState === EventSource.CLOSED) {
          stop()
        }
      })
    }

    open(true)
    return () => {
      closed = true
      source?.close()
      if (retry !== null) {
        window.clearTimeout(retry)
      }
    }
  }, [api, connection, instanceId, count, follow, reload])

  // 停在底部时新内容自动滚到底
  useEffect(() => {
    const element = box.current
    if (element !== null && stick.current) {
      element.scrollTop = element.scrollHeight
    }
  }, [lines])

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-end gap-4">
        <Field label={t('logs.tail')} hint={t('logs.tailHint')}>
          <NumberInput className="w-28" value={tail} nullable min={0} onChange={setTail} />
        </Field>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} />
          {t('logs.follow')}
        </label>
        <Button className="mb-0.5" onClick={() => { setLines([]); setReload(reload + 1) }}>{t('logs.reload')}</Button>
        <span className="mb-2 ml-auto text-xs text-ink-muted">
          {state === 'live' && t('logs.live')}
          {state === 'loading' && t('common.loading')}
          {state === 'ended' && t('logs.ended')}
          {' · '}{t('logs.lines', { count: lines.length })}
        </span>
      </div>
      {error != null && <div className="mb-3"><ErrorNote error={error} /></div>}
      <pre
        ref={box}
        onScroll={(e) => {
          const element = e.currentTarget
          stick.current = element.scrollHeight - element.scrollTop - element.clientHeight < 40
        }}
        className="h-[60vh] overflow-auto whitespace-pre-wrap break-all rounded-md bg-ink px-3 py-2 font-mono text-xs leading-relaxed text-canvas"
      >
        {lines.length === 0 && state !== 'loading' ? <span className="text-ink-muted">{t('logs.empty')}</span> : lines.join('\n')}
      </pre>
      <p className="mt-2 text-xs text-ink-muted">{t('logs.note')}</p>
    </div>
  )
}
