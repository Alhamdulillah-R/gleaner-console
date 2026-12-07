import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ApiError, unwrap, type Schemas } from '../../api/client'
import { useApi } from '../../app/session'
import { Button, Dialog, ErrorNote, Loaded } from '../../components/ui'
import { formatTime } from '../../lib/format'
import { PlanTable } from '../placement/PlanTable'

export type Settings = Schemas['Settings']
export type SettingsBody = Schemas['SettingsBody']
export type Change = { path: string; old: unknown; new: unknown }

/**
 * 逐字段比较两份 JSON, 返回 JSON Pointer 形式的改动列表。
 */
export function diffJson(before: unknown, after: unknown, path = ''): Change[] {
  if (Object.is(before, after)) {
    return []
  }

  const bothObjects = typeof before === 'object' && before !== null && typeof after === 'object' && after !== null
  if (!bothObjects || Array.isArray(before) !== Array.isArray(after)) {
    return [{ path: path === '' ? '/' : path, old: before, new: after }]
  }

  const keys = new Set([...Object.keys(before), ...Object.keys(after)])
  const changes: Change[] = []
  for (const key of keys) {
    const child = `${path}/${key.replace(/~/g, '~0').replace(/\//g, '~1')}`
    changes.push(...diffJson((before as Record<string, unknown>)[key], (after as Record<string, unknown>)[key], child))
  }
  return changes
}

/**
 * 去掉 version, 得到 preview 接口要的 SettingsBody。
 */
export function settingsBody(settings: Settings): SettingsBody {
  const { version: _version, ...body } = settings
  return body
}

function isPlacementChange(change: Change): boolean {
  return ['/regions', '/budget', '/placement', '/workloads'].some((prefix) => change.path.startsWith(prefix))
}

type DraftState = {
  // 草稿基于的服务端版本
  base: Settings
  draft: Settings
}

type Conflict = {
  mine: Change[]
  theirs: Schemas['SettingsRevision'][]
}

/**
 * 设置草稿: 编辑副本、比较改动、带 version 保存, 409 时重新加载并记录双方改动。
 */
export function useSettingsDraft() {
  const api = useApi()
  const queryClient = useQueryClient()
  const [state, setState] = useState<DraftState | null>(null)
  const [conflict, setConflict] = useState<Conflict | null>(null)

  const settings = useQuery({
    queryKey: ['settings'],
    queryFn: () => unwrap(api.GET('/settings')),
  })

  const server = settings.data
  const changes = state === null ? [] : diffJson(state.base, state.draft)

  // 服务端有新版本时, 没改过的草稿直接跟上, 改过的保留, 保存时由 409 处理
  if (server !== undefined && (state === null || (changes.length === 0 && server.version !== state.base.version))) {
    setState({ base: server, draft: structuredClone(server) })
  }

  const save = useMutation({
    mutationFn: (draft: Settings) => unwrap(api.PUT('/settings', { body: draft })),
    onSuccess: (saved) => {
      queryClient.setQueryData(['settings'], saved)
      queryClient.invalidateQueries({ queryKey: ['settings', 'history'] })
      queryClient.invalidateQueries({ queryKey: ['placement'] })
      setState({ base: saved, draft: structuredClone(saved) })
      setConflict(null)
    },
    onError: async (err) => {
      if (!(err instanceof ApiError) || err.code !== 'version_conflict' || state === null) {
        return
      }

      const mine = diffJson(state.base, state.draft)
      const [latest, history] = await Promise.all([
        unwrap(api.GET('/settings')),
        unwrap(api.GET('/settings/history', { params: { query: { limit: 200 } } })),
      ])
      queryClient.setQueryData(['settings'], latest)
      setState({ base: latest, draft: structuredClone(latest) })
      setConflict({ mine, theirs: history.items.filter((revision) => revision.version > state.base.version) })
    },
  })

  return {
    query: settings,
    draft: state?.draft,
    base: state?.base,
    changes,
    placementChanged: changes.some(isPlacementChange),
    conflict,
    dismissConflict: () => setConflict(null),
    update: (edit: (draft: Settings) => void) => {
      if (state === null) {
        return
      }
      const next = structuredClone(state.draft)
      edit(next)
      setState({ base: state.base, draft: next })
    },
    reset: () => {
      if (state !== null) {
        setState({ base: state.base, draft: structuredClone(state.base) })
      }
    },
    save,
  }
}

export type SettingsDraft = ReturnType<typeof useSettingsDraft>

function showValue(value: unknown): string {
  if (value === undefined) {
    return '—'
  }
  return JSON.stringify(value)
}

export function ChangeList({ changes }: { changes: { path: string; old?: unknown; new?: unknown }[] }) {
  return (
    <ul className="flex flex-col gap-1 font-mono text-xs">
      {changes.map((change, index) => (
        <li key={`${change.path}-${index}`} className="break-all">
          <span className="text-ink">{change.path}</span>
          <span className="text-ink-muted"> {showValue(change.old)} → </span>
          <span className="text-ink">{showValue(change.new)}</span>
        </li>
      ))}
    </ul>
  )
}

/**
 * 保存前的确认框: 列出改动, 涉及调度时先预览方案和每小时花费。
 */
export function SaveReview({ draft, open, onClose, extra }: { draft: SettingsDraft; open: boolean; onClose: () => void; extra?: ReactNode }) {
  const { t } = useTranslation()
  const api = useApi()
  const body = draft.draft === undefined ? null : settingsBody(draft.draft)

  const preview = useQuery({
    queryKey: ['placement', 'preview', body],
    queryFn: () => unwrap(api.POST('/placement/preview', { body: body! })),
    enabled: open && draft.placementChanged && body !== null,
    staleTime: Infinity,
  })

  const close = () => {
    draft.save.reset()
    onClose()
  }

  return (
    <Dialog open={open} title={t('settings.review')} onClose={close} wide>
      <div className="flex max-h-[70vh] flex-col gap-4 overflow-y-auto">
        {extra}
        <div>
          <h3 className="mb-2 text-sm font-semibold">{t('settings.yourChanges', { count: draft.changes.length })}</h3>
          <ChangeList changes={draft.changes} />
        </div>

        {draft.placementChanged && (
          <div>
            <h3 className="mb-2 text-sm font-semibold">{t('placement.previewTitle')}</h3>
            <Loaded query={preview}>
              {(plan) => <PlanTable plan={plan} />}
            </Loaded>
          </div>
        )}

        {draft.save.error && !(draft.save.error instanceof ApiError && draft.save.error.code === 'version_conflict') && (
          <ErrorNote error={draft.save.error} />
        )}
      </div>

      <div className="mt-4 flex justify-end gap-2">
        <Button onClick={close}>{t('common.cancel')}</Button>
        <Button
          variant="primary"
          disabled={draft.save.isPending || draft.draft === undefined || (draft.placementChanged && !preview.data)}
          onClick={() => {
            if (draft.draft === undefined || draft.base === undefined) {
              return
            }
            draft.save.mutate({ ...draft.draft, version: draft.base.version }, {
              onSuccess: close,
              onError: (err) => {
                // 冲突说明在页面顶部显示, 关掉确认框
                if (err instanceof ApiError && err.code === 'version_conflict') {
                  onClose()
                }
              },
            })
          }}
        >
          {t('settings.save')}
        </Button>
      </div>
    </Dialog>
  )
}

/**
 * 409 之后显示: 别人改了什么、自己被丢掉的改动是什么。
 */
export function ConflictNote({ draft }: { draft: SettingsDraft }) {
  const { t } = useTranslation()
  if (draft.conflict === null) {
    return null
  }

  return (
    <div className="mb-4 rounded-lg border border-status-warning bg-status-warning/10 p-4 text-sm">
      <div className="mb-2 font-semibold">{t('settings.conflictTitle')}</div>
      <p className="mb-3 text-ink-secondary">{t('settings.conflictDescribe')}</p>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <h4 className="mb-1 text-xs font-semibold text-ink-secondary">{t('settings.theirChanges')}</h4>
          {draft.conflict.theirs.map((revision) => (
            <div key={revision.version} className="mb-2">
              <div className="text-xs text-ink-muted">v{revision.version} · {revision.changed_by} · {formatTime(revision.at)}</div>
              <ChangeList changes={revision.changes} />
            </div>
          ))}
        </div>
        <div>
          <h4 className="mb-1 text-xs font-semibold text-ink-secondary">{t('settings.lostChanges')}</h4>
          <ChangeList changes={draft.conflict.mine} />
        </div>
      </div>
      <Button className="mt-3" onClick={draft.dismissConflict}>{t('common.dismiss')}</Button>
    </div>
  )
}
