import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Send, X } from 'lucide-react'
import { unwrap, type Schemas } from '../../api/client'
import { eventTypeValues } from '../../api/schema'
import { useApi } from '../../app/session'
import { Badge, Button, Empty, ErrorNote, Field, Input } from '../../components/ui'
import type { SettingsDraft } from './draft'

type Webhook = Schemas['Webhook']

// 事件按前缀分组, 每组可以整组订阅
const eventGroups = [...new Set(eventTypeValues.map((value) => value.split('.')[0]))]

/**
 * 通知: 匹配的事件以 JSON POST 到每个 webhook, 名称、地址、事件和签名密钥。
 */
export function NotificationsSection({ draft }: { draft: SettingsDraft }) {
  const { t } = useTranslation()
  const webhooks = draft.draft!.notifications?.webhooks ?? []
  const saved = draft.base?.notifications?.webhooks ?? []

  const update = (edit: (webhooks: Webhook[]) => void) => draft.update((next) => {
    next.notifications ??= { webhooks: [] }
    edit(next.notifications.webhooks)
  })

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-secondary">{t('notifications.describe')}</p>
      {webhooks.length === 0 && <Empty>{t('notifications.empty')}</Empty>}
      {webhooks.map((webhook, index) => {
        // 测试只测已保存的设置, 改过还没保存的不能测
        const unchanged = saved.some((item) => JSON.stringify(item) === JSON.stringify(webhook))
        return (
          <WebhookEditor
            key={index}
            webhook={webhook}
            testable={unchanged}
            onChange={(edit) => update((list) => edit(list[index]))}
            onRemove={() => update((list) => { list.splice(index, 1) })}
          />
        )
      })}
      <div>
        <Button onClick={() => update((list) => { list.push({ name: '', url: '', events: [] }) })}>{t('notifications.add')}</Button>
      </div>
    </div>
  )
}

function WebhookEditor({ webhook, testable, onChange, onRemove }: { webhook: Webhook; testable: boolean; onChange: (edit: (webhook: Webhook) => void) => void; onRemove: () => void }) {
  const { t } = useTranslation()
  const api = useApi()
  const [custom, setCustom] = useState('')

  const test = useMutation({
    mutationFn: () => unwrap(api.POST('/notifications/webhooks/{name}/test', { params: { path: { name: webhook.name } } })),
  })

  const toggle = (pattern: string) => onChange((target) => {
    target.events = target.events.includes(pattern) ? target.events.filter((item) => item !== pattern) : [...target.events, pattern]
  })
  const known = new Set<string>(['*', ...eventGroups.map((group) => `${group}.*`), ...eventTypeValues])
  const extra = webhook.events.filter((pattern) => !known.has(pattern))

  return (
    <div className="rounded-xl border border-line p-4">
      <div className="grid gap-3 md:grid-cols-[12rem_1fr_14rem_auto] md:items-end">
        <Field label={t('settings.name')}>
          <Input value={webhook.name} onChange={(e) => onChange((target) => { target.name = e.target.value })} />
        </Field>
        <Field label="URL">
          <Input className="font-mono text-xs" value={webhook.url} placeholder="https://" onChange={(e) => onChange((target) => { target.url = e.target.value })} />
        </Field>
        <Field label={t('notifications.secret')} hint={t('notifications.secretHint')}>
          <Input
            className="font-mono text-xs"
            value={webhook.secret ?? ''}
            spellCheck={false}
            onChange={(e) => onChange((target) => {
              if (e.target.value === '') {
                delete target.secret
              } else {
                target.secret = e.target.value
              }
            })}
          />
        </Field>
        <div className="flex gap-1 pb-0.5">
          <Button className="gap-1.5" disabled={!testable || webhook.name === '' || test.isPending} title={testable ? undefined : t('notifications.saveFirst')} onClick={() => test.mutate()}>
            <Send size={14} />
            {t('notifications.test')}
          </Button>
          <Button variant="ghost" className="text-status-critical" onClick={onRemove}>{t('common.remove')}</Button>
        </div>
      </div>
      {!testable && webhook.name !== '' && <p className="mt-1 text-right text-xs text-ink-muted">{t('notifications.saveFirst')}</p>}
      {test.data && (
        <div className="fresh-in mt-2 text-sm">
          {test.data.delivered ? <Badge tone="good">{t('notifications.delivered')}</Badge> : <><Badge tone="critical">{t('notifications.notDelivered')}</Badge> <span className="font-mono text-xs text-status-critical">{test.data.error}</span></>}
        </div>
      )}
      {test.error != null && <div className="mt-2"><ErrorNote error={test.error} /></div>}

      <div className="mt-4">
        <span className="mb-1.5 block text-[13px] font-medium text-ink-secondary">{t('notifications.events')}</span>
        <div className="mb-2 flex flex-wrap gap-1.5">
          <Chip on={webhook.events.includes('*')} onClick={() => toggle('*')}>{t('notifications.all')}</Chip>
          {eventGroups.map((group) => <Chip key={group} on={webhook.events.includes(`${group}.*`)} onClick={() => toggle(`${group}.*`)}>{`${group}.*`}</Chip>)}
        </div>
        <div className="flex flex-col gap-1.5">
          {eventGroups.map((group) => (
            <div key={group} className="flex flex-wrap gap-1.5">
              {eventTypeValues.filter((value) => value.startsWith(`${group}.`)).map((value) => {
                const covered = webhook.events.includes('*') || webhook.events.includes(`${group}.*`)
                return <Chip key={value} on={webhook.events.includes(value)} covered={covered} onClick={() => toggle(value)}>{value}</Chip>
              })}
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {extra.map((pattern) => (
            <span key={pattern} className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 font-mono text-xs text-white">
              {pattern}
              <button type="button" onClick={() => toggle(pattern)}><X size={12} /></button>
            </span>
          ))}
          <Input
            className="w-56 font-mono text-xs"
            value={custom}
            placeholder={t('notifications.custom')}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && custom.trim() !== '' && !webhook.events.includes(custom.trim())) {
                toggle(custom.trim())
                setCustom('')
              }
            }}
          />
        </div>
      </div>
    </div>
  )
}

/**
 * 可点选的事件标签; covered 表示已被通配订阅。
 */
function Chip({ on, covered = false, onClick, children }: { on: boolean; covered?: boolean; onClick: () => void; children: string }) {
  let style = 'bg-canvas text-ink-secondary ring-1 ring-line ring-inset hover:bg-plane'
  if (on) {
    style = 'bg-accent text-white'
  } else if (covered) {
    style = 'bg-accent-soft text-accent-strong'
  }
  return <button type="button" onClick={onClick} className={`rounded-full px-2.5 py-1 font-mono text-xs transition-colors ${style}`}>{children}</button>
}
