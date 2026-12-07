import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { unwrap, type Schemas } from '../../api/client'
import { useApi } from '../../app/session'
import { Button, Card, Dialog, Empty, ErrorNote, Field, Input, Loaded, PageHeader, Table, Tabs } from '../../components/ui'
import { copyText } from '../../lib/clipboard'
import { formatTime } from '../../lib/format'
import { ChangeList, ConflictNote, SaveReview, useSettingsDraft } from './draft'
import { ArtifactsSection } from './ArtifactsSection'
import { BudgetSection, GatewaySection, ImagesSection, MachinesSection, PlacementSection, RegionsEditor } from './sections'
import { NotificationsSection } from './notifications'
import { ScriptsSection, WorkloadsSection } from './workloads'

const tabs = ['regions', 'machines', 'workloads', 'scripts', 'artifacts', 'budget', 'placement', 'notifications', 'images', 'gateway', 'history', 'tokens'] as const
type Tab = (typeof tabs)[number]

/**
 * 设置页: 各分区表单共用一份草稿, 另有变更历史和客户端 token 管理。
 */
export function SettingsPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const [reviewOpen, setReviewOpen] = useState(false)
  const draft = useSettingsDraft()

  const tab: Tab = (tabs as readonly string[]).includes(params.get('tab') ?? '') ? params.get('tab') as Tab : 'regions'
  const editing = tab !== 'history' && tab !== 'tokens' && tab !== 'artifacts'

  return (
    <div>
      <PageHeader
        title={t('nav.settings')}
        actions={editing && (
          <>
            {draft.base && <span className="text-xs text-ink-muted">v{draft.base.version}</span>}
            <Button variant="ghost" disabled={draft.changes.length === 0} onClick={draft.reset}>{t('settings.discard')}</Button>
            <Button variant="primary" disabled={draft.changes.length === 0} onClick={() => setReviewOpen(true)}>
              {t('settings.reviewAndSave')}{draft.changes.length > 0 && ` (${draft.changes.length})`}
            </Button>
          </>
        )}
      />

      <Tabs
        items={tabs.map((item) => ({ key: item, label: t(`settings.tab.${item}`) }))}
        value={tab}
        onChange={(item) => setParams({ tab: item }, { replace: true })}
      />

      <ConflictNote draft={draft} />

      {editing && (
        <Card>
          <Loaded query={draft.query}>
            {() => draft.draft === undefined ? null : (
              <>
                {tab === 'regions' && <RegionsEditor draft={draft} full />}
                {tab === 'machines' && <MachinesSection draft={draft} />}
                {tab === 'budget' && <BudgetSection draft={draft} />}
                {tab === 'placement' && <PlacementSection draft={draft} />}
                {tab === 'workloads' && <WorkloadsSection draft={draft} />}
                {tab === 'scripts' && <ScriptsSection draft={draft} />}
                {tab === 'notifications' && <NotificationsSection draft={draft} />}
                {tab === 'images' && <ImagesSection draft={draft} />}
                {tab === 'gateway' && <GatewaySection draft={draft} />}
              </>
            )}
          </Loaded>
        </Card>
      )}
      {tab === 'history' && <HistoryPanel />}
      {tab === 'tokens' && <TokensPanel />}
      {tab === 'artifacts' && <Card><ArtifactsSection /></Card>}

      <SaveReview draft={draft} open={reviewOpen} onClose={() => setReviewOpen(false)} />
    </div>
  )
}

function HistoryPanel() {
  const { t } = useTranslation()
  const api = useApi()

  const history = useQuery({
    queryKey: ['settings', 'history'],
    queryFn: () => unwrap(api.GET('/settings/history', { params: { query: { limit: 200 } } })),
  })

  return (
    <Card>
      <Loaded query={history}>
        {(data) => data.items.length === 0 ? <Empty>{t('settings.noHistory')}</Empty> : (
          <div className="flex flex-col divide-y divide-line">
            {data.items.map((revision) => (
              <div key={revision.version} className="py-3">
                <div className="mb-1 text-sm">
                  <span className="font-semibold">v{revision.version}</span>
                  <span className="ml-2 text-ink-secondary">{revision.changed_by}</span>
                  <span className="ml-2 text-xs text-ink-muted">{formatTime(revision.at)}</span>
                </div>
                <ChangeList changes={revision.changes} />
              </div>
            ))}
          </div>
        )}
      </Loaded>
    </Card>
  )
}

function TokensPanel() {
  const { t } = useTranslation()
  const api = useApi()
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [created, setCreated] = useState<Schemas['TokenCreated'] | null>(null)
  const [revoking, setRevoking] = useState<Schemas['Token'] | null>(null)

  const tokens = useQuery({
    queryKey: ['tokens'],
    queryFn: () => unwrap(api.GET('/tokens')),
  })

  const create = useMutation({
    mutationFn: (tokenName: string) => unwrap(api.POST('/tokens', { body: { name: tokenName } })),
    onSuccess: (token) => {
      setCreated(token)
      setName('')
      queryClient.invalidateQueries({ queryKey: ['tokens'] })
    },
  })
  const revoke = useMutation({
    mutationFn: (id: string) => unwrap(api.DELETE('/tokens/{id}', { params: { path: { id } } })),
    onSuccess: () => {
      setRevoking(null)
      queryClient.invalidateQueries({ queryKey: ['tokens'] })
    },
  })

  return (
    <Card>
      <p className="mb-4 text-xs text-ink-muted">{t('tokens.describe')}</p>
      <form
        className="mb-4 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          create.mutate(name.trim())
        }}
      >
        <Field label={t('tokens.name')}>
          <Input value={name} maxLength={64} onChange={(e) => setName(e.target.value)} required />
        </Field>
        <Button type="submit" variant="primary" disabled={create.isPending || name.trim() === ''}>{t('tokens.create')}</Button>
      </form>
      {create.error && <div className="mb-4"><ErrorNote error={create.error} /></div>}

      {created && (
        <div className="mb-4 rounded-md border border-status-good bg-status-good/10 p-3 text-sm">
          <div className="mb-1 font-semibold">{t('tokens.createdOnce', { name: created.name })}</div>
          <div className="flex flex-wrap items-center gap-2">
            <code className="break-all rounded bg-surface px-2 py-1 font-mono">{created.secret}</code>
            <Button onClick={() => copyText(created.secret)}>{t('common.copy')}</Button>
            <Button variant="ghost" onClick={() => setCreated(null)}>{t('common.dismiss')}</Button>
          </div>
        </div>
      )}

      <Loaded query={tokens}>
        {(data) => data.items.length === 0 ? <Empty>{t('tokens.empty')}</Empty> : (
          <Table>
            <thead>
              <tr>
                <th>{t('tokens.name')}</th>
                <th>{t('tokens.prefix')}</th>
                <th>{t('tokens.createdAt')}</th>
                <th>{t('tokens.lastUsed')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.items.map((token) => (
                <tr key={token.id}>
                  <td>{token.name}</td>
                  <td className="font-mono">{token.prefix}…</td>
                  <td>{formatTime(token.created_at)}</td>
                  <td>{formatTime(token.last_used_at)}</td>
                  <td className="text-right">
                    <Button variant="ghost" className="text-status-critical" onClick={() => { revoke.reset(); setRevoking(token) }}>{t('tokens.revoke')}</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Loaded>

      <Dialog open={revoking !== null} title={t('tokens.revokeTitle', { name: revoking?.name ?? '' })} onClose={() => setRevoking(null)}>
        <p className="text-sm text-ink-secondary">{t('tokens.revokeDescribe')}</p>
        {revoke.error && <div className="mt-3"><ErrorNote error={revoke.error} /></div>}
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={() => setRevoking(null)}>{t('common.cancel')}</Button>
          <Button variant="danger" disabled={revoke.isPending} onClick={() => revoking && revoke.mutate(revoking.id)}>{t('tokens.revoke')}</Button>
        </div>
      </Dialog>
    </Card>
  )
}
