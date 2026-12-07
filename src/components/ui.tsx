import { useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../api/client'

export type Tone = 'good' | 'warning' | 'serious' | 'critical' | 'neutral' | 'muted'

const toneDot: Record<Tone, string> = {
  good: 'bg-status-good',
  warning: 'bg-status-warning',
  serious: 'bg-status-serious',
  critical: 'bg-status-critical',
  neutral: 'bg-series-2',
  muted: 'bg-ink-muted',
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="font-serif text-[28px] font-medium leading-tight tracking-[-0.01em] text-ink">{title}</h1>
        {description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Card({ title, actions, children, className = '' }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-line bg-surface p-5 ${className}`}>
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="font-serif text-[17px] font-medium text-ink">{title}</h2>}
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
export function Badge({ tone, live = false, children }: { tone: Tone; live?: boolean; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-canvas px-2 py-0.5 text-xs font-medium text-ink-secondary ring-1 ring-line ring-inset">
      <span className="relative flex h-1.5 w-1.5">
        {live && <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${toneDot[tone]}`} />}
        <span className={`relative h-1.5 w-1.5 rounded-full ${toneDot[tone]}`} />
      </span>
      {children}
    </span>
  )
}

/**
 * 值每变一次计数加一, 首次渲染为 0。
 */
export function useChangeCount(value: string): number {
  const [state, setState] = useState({ value, count: 0 })
  if (state.value !== value) {
    setState({ value, count: state.count + 1 })
  }
  return state.count
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  const changes = useChangeCount(typeof value === 'string' ? value : '')

  return (
    <div className="min-w-0">
      <div className="text-[13px] text-ink-muted">{label}</div>
      {/* 数值变化时底色闪一下 */}
      <div key={changes} className={`-mx-1 mt-1 rounded-md px-1 py-0.5 ${changes > 0 ? 'flash' : ''} truncate font-serif text-[32px] font-medium leading-none tracking-[-0.01em] text-ink tabular-nums`}>{value}</div>
      {hint && <div className="mt-2 text-xs text-ink-muted">{hint}</div>}
    </div>
  )
}

export function Button({ variant = 'default', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'default' | 'primary' | 'danger' | 'ghost' }) {
  const styles = {
    default: 'border border-line-strong bg-surface text-ink hover:bg-canvas',
    primary: 'bg-accent text-white hover:bg-accent-strong',
    danger: 'bg-status-critical text-white hover:brightness-95',
    ghost: 'text-ink-secondary hover:bg-plane hover:text-ink',
  }
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]} ${className}`}
      {...props}
    />
  )
}

const fieldStyle = 'rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-sm text-ink outline-none transition-shadow focus:border-accent focus:ring-3 focus:ring-accent/15'

export function Input({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${fieldStyle} ${className}`} {...props} />
}

export function Select({ className = '', ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`${fieldStyle} ${className}`} {...props} />
}

export function Textarea({ className = '', ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${fieldStyle} ${className}`} {...props} />
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[13px] font-medium text-ink-secondary">{label}</span>
      {children}
      {hint && <span className="text-xs text-ink-muted">{hint}</span>}
    </label>
  )
}

/**
 * 分段切换, 页面内的视图和设置分区都用它。
 */
export function Tabs<T extends string>({ items, value, onChange }: { items: { key: T; label: string }[]; value: T; onChange: (key: T) => void }) {
  return (
    <div className="mb-5 overflow-x-auto">
      <div className="inline-flex gap-0.5 rounded-xl bg-plane p-1">
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => onChange(item.key)}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm transition-colors ${item.key === value ? 'bg-surface font-medium text-ink shadow-[0_1px_2px_rgba(20,20,19,0.08)]' : 'text-ink-secondary hover:text-ink'}`}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  )
}

/**
 * Gleaner 的标: 一株麦穗。
 */
export function Mark({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#c96442" />
      <path d="M16 26V9" stroke="#faf9f5" strokeWidth="1.8" strokeLinecap="round" />
      <g fill="#faf9f5">
        <ellipse cx="16" cy="7.5" rx="1.9" ry="3" />
        <ellipse cx="12.6" cy="12" rx="1.7" ry="3" transform="rotate(-35 12.6 12)" />
        <ellipse cx="19.4" cy="12" rx="1.7" ry="3" transform="rotate(35 19.4 12)" />
        <ellipse cx="12.6" cy="17" rx="1.7" ry="3" transform="rotate(-35 12.6 17)" />
        <ellipse cx="19.4" cy="17" rx="1.7" ry="3" transform="rotate(35 19.4 17)" />
      </g>
    </svg>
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

/**
 * 滑条, 右边显示当前值。
 */
export function Slider({ value, min, max, step, onChange }: { value: number; min: number; max: number; step: number; onChange: (value: number) => void }) {
  return (
    <div className="flex items-center gap-3 py-1.5">
      <input type="range" className="flex-1" value={value} min={min} max={max} step={step} onChange={(e) => onChange(Number(e.target.value))} />
      <span className="w-10 text-right text-sm tabular-nums text-ink">{value}</span>
    </div>
  )
}

export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm tabular-nums [&_td]:border-t [&_td]:border-line [&_td]:px-3 [&_td]:py-2.5 [&_th]:px-3 [&_th]:pb-2 [&_th]:text-left [&_th]:text-xs [&_th]:font-medium [&_th]:whitespace-nowrap [&_th]:text-ink-muted [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-canvas/60">
        {children}
      </table>
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="py-10 text-center text-sm text-ink-muted">{children}</div>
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
    <div className="rounded-lg border border-status-critical/30 bg-status-critical/5 px-3 py-2 text-sm text-ink">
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
    return <div className="py-10 text-center text-sm text-ink-muted">{t('common.loading')}</div>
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
      className={`m-auto w-[calc(100%-2rem)] rounded-2xl border border-line bg-surface p-0 text-ink shadow-[0_24px_48px_-12px_rgba(20,20,19,0.25)] backdrop:bg-ink/30 backdrop:backdrop-blur-[2px] ${wide ? 'max-w-4xl' : 'max-w-md'}`}
    >
      {open && (
        <div className="p-6">
          <h2 className="mb-4 font-serif text-xl font-medium">{title}</h2>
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
