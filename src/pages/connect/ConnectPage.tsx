import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { createApiClient, unwrap } from '../../api/client'
import { useSessionControl } from '../../app/session'
import { Button, ErrorNote, Field, Input, Mark } from '../../components/ui'
import { setLanguage } from '../../i18n'

/**
 * 首次打开时填 brain 地址和管理员 token, 先试连再保存。
 */
export function ConnectPage() {
  const { t, i18n } = useTranslation()
  const { connect, disconnectReason } = useSessionControl()
  // 地址栏带 ?brain= 时预填, 方便把控制台链接直接发给别人
  const [brain, setBrain] = useState(() => new URLSearchParams(window.location.search).get('brain') ?? window.location.origin)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)

    const connection = { brain: brain.trim(), token: token.trim() }
    const api = createApiClient(connection, () => {})

    try {
      await unwrap(api.GET('/control'))
      connect(connection)
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-full flex-col items-center justify-center p-4">
      <div className="mb-8 flex flex-col items-center text-center">
        <Mark className="h-12 w-12" />
        <h1 className="mt-5 font-serif text-[34px] font-medium tracking-[0.18em]">GLEANER</h1>
        <p className="mt-1 max-w-sm text-sm text-ink-muted">{t('connect.subtitle')}</p>
      </div>

      <form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-[0_1px_3px_rgba(20,20,19,0.05)]">
        {disconnectReason === 'unauthorized' && (
          <div className="mb-4 text-sm text-status-critical">{t('connect.unauthorized')}</div>
        )}

        <div className="flex flex-col gap-4">
          <Field label={t('connect.brain')} hint={t('connect.brainHint')}>
            <Input value={brain} onChange={(e) => setBrain(e.target.value)} required />
          </Field>
          <Field label={t('connect.token')}>
            <Input type="password" value={token} onChange={(e) => setToken(e.target.value)} required />
          </Field>
          {error != null && <ErrorNote error={error} />}
          {/* 网络层失败 fetch 抛 TypeError, 浏览器不给原因, 最常见是没接受 brain 的自签证书 */}
          {error instanceof TypeError && (
            <p className="text-xs leading-relaxed text-ink-secondary">
              {t('connect.unreachable')}{' '}
              <a className="break-all text-accent-strong underline" href={`${brain.trim().replace(/\/+$/, '')}/api/v1/control`} target="_blank" rel="noreferrer">{brain.trim().replace(/\/+$/, '')}/api/v1/control</a>
            </p>
          )}
          <Button type="submit" variant="primary" className="mt-1 py-2" disabled={busy}>{busy ? t('connect.checking') : t('connect.submit')}</Button>
        </div>
      </form>

      <Button variant="ghost" className="mt-4" onClick={() => setLanguage(i18n.language === 'zh' ? 'en' : 'zh')}>
        {i18n.language === 'zh' ? 'English' : '简体中文'}
      </Button>
    </div>
  )
}
