import { useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'

export type Tone = 'good' | 'warning' | 'serious' | 'critical' | 'neutral' | 'muted'

const toneDot: Record<Tone, string> = {
  good: 'bg-status-good',
  warning: 'bg-status-warning',
  serious: 'bg-status-serious',
  critical: 'bg-status-critical',
  neutral: 'bg-series-1',
  muted: 'bg-ink-muted',
}

export function PageHeader({ title, actions }: { title: string; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-xl font-semibold text-ink">{title}</h1>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Card({ title, actions, children, className = '' }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-line bg-surface p-4 ${className}`}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-sm font-semibold text-ink">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}

/**
 * 状态徽标: 色点加文字, 颜色不单独表达含义。
 */
export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line px-2 py-0.5 text-xs text-ink-secondary">
      <span className={`h-2 w-2 rounded-full ${toneDot[tone]}`} />
      {children}
    </span>
  )
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-ink-muted">{label}</div>
      <div className="mt-1 truncate text-2xl font-semibold text-ink">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-ink-secondary">{hint}</div>}
    </div>
  )
}

export function Button({ variant = 'default', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'default' | 'primary' | 'danger' | 'ghost' }) {
  const styles = {
    default: 'border border-line bg-surface text-ink hover:bg-plane',
    primary: 'bg-series-1 text-white hover:brightness-110',
    danger: 'bg-status-critical text-white hover:brightness-110',
    ghost: 'text-ink-secondary hover:bg-plane',
  }
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-1 rounded-md px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]} ${className}`}
      {...props}
    />
  )
}

export function Input({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`rounded-md border border-line bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:border-series-1 ${className}`} {...props} />
}

export function Select({ className = '', ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`rounded-md border border-line bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:border-series-1 ${className}`} {...props} />
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-medium text-ink-secondary">{label}</span>
      {children}
      {hint && <span className="text-xs text-ink-muted">{hint}</span>}
    </label>
  )
}

/**
 * 数字输入框, nullable 时清空即为 null。
 */
export function NumberInput({ value, onChange, nullable = false, step, min, className = '' }: {
  value: number | null
  onChange: (value: number | null) => void
  nullable?: boolean
  step?: number
  min?: number
  className?: string
}) {
  return (
    <Input
      type="number"
      className={className}
      step={step}
      min={min}
      value={value === null ? '' : value}
      onChange={(e) => {
        if (e.target.value === '') {
          onChange(nullable ? null : 0)
          return
        }
        onChange(Number(e.target.value))
      }}
    />
  )
}

export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm tabular-nums [&_td]:border-t [&_td]:border-line [&_td]:px-2 [&_td]:py-2 [&_th]:px-2 [&_th]:py-2 [&_th]:text-left [&_th]:text-xs [&_th]:font-medium [&_th]:whitespace-nowrap [&_th]:text-ink-muted">
        {children}
      </table>
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="py-6 text-center text-sm text-ink-muted">{children}</div>
}

export function ErrorNote({ error }: { error: unknown }) {
  const { t } = useTranslation()
  let text = String(error)
  if (error instanceof ApiError) {
    text = `${error.code}: ${error.message}`
  } else if (error instanceof Error) {
    text = error.message
  }
  return (
    <div className="rounded-md border border-status-critical/40 bg-status-critical/5 px-3 py-2 text-sm text-ink">
      <Badge tone="critical">{t('common.error')}</Badge> <span className="ml-1 break-all">{text}</span>
    </div>
  )
}

/**
 * 统一处理查询的加载和出错, 有数据才渲染 children。
 */
export function Loaded<T>({ query, children }: { query: { data: T | undefined; error: unknown; isPending: boolean }; children: (data: T) => ReactNode }) {
  const { t } = useTranslation()
  if (query.error) {
    return <ErrorNote error={query.error} />
  }
  if (query.isPending || query.data === undefined) {
    return <div className="py-6 text-center text-sm text-ink-muted">{t('common.loading')}</div>
  }
  return <>{children(query.data)}</>
}

export function Dialog({ open, title, onClose, children, wide = false }: { open: boolean; title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (dialog === null) {
      return
    }
    if (open && !dialog.open) {
      dialog.showModal()
    }
    if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      className={`m-auto w-[calc(100%-2rem)] rounded-lg border border-line bg-surface p-0 text-ink backdrop:bg-black/40 ${wide ? 'max-w-4xl' : 'max-w-md'}`}
    >
      {open && (
        <div className="p-5">
          <h2 className="mb-4 text-base font-semibold">{title}</h2>
          {children}
        </div>
      )}
    </dialog>
  )
}

/**
 * 危险操作确认框: 必须输入操作名才能执行。
 */
export function TypeToConfirm({ open, title, action, description, children, busy, error, onConfirm, onClose }: {
  open: boolean
  title: string
  action: string
  description: string
  children?: ReactNode
  busy: boolean
  error: unknown
  onConfirm: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [typed, setTyped] = useState('')

  return (
    <Dialog open={open} title={title} onClose={() => { setTyped(''); onClose() }}>
      <p className="mb-3 text-sm text-ink-secondary">{description}</p>
      {children}
      <Field label={t('common.typeToConfirm', { action })}>
        <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus />
      </Field>
      {error != null && <div className="mt-3"><ErrorNote error={error} /></div>}
      <div className="mt-4 flex justify-end gap-2">
        <Button onClick={() => { setTyped(''); onClose() }}>{t('common.cancel')}</Button>
        <Button variant="danger" disabled={typed !== action || busy} onClick={onConfirm}>{action}</Button>
      </div>
    </Dialog>
  )
}

/**
 * 每秒刷新一次的当前时间, 给运行时长这类相对时间用。
 */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(timer)
  }, [intervalMs])
  return now
}
