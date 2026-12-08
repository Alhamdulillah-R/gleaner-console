import { lazy, Suspense, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { X } from 'lucide-react'
import { unwrap, type Schemas } from '../../api/client'
import { useApi } from '../../app/session'
import { Badge, Button, Empty, Field, Input, NumberInput, Select, Slider, Textarea } from '../../components/ui'
import { formatBytes } from '../../lib/format'
import { RedeployButton } from '../workloads/Redeploy'
import type { SettingsDraft } from './draft'

const CodeEditor = lazy(() => import('../../components/CodeEditor'))

type SectionProps = { draft: SettingsDraft }
type Workload = Schemas['WorkloadSettings']

const scriptTemplate = '#!/bin/bash\nset -e\n\n'

/**
 * 编辑器分包加载, 加载前占一块同高的空白。
 */
function Script({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <Suspense fallback={<div className="h-[240px] rounded-lg border border-line-strong bg-surface" />}>
      <CodeEditor value={value} onChange={onChange} />
    </Suspense>
  )
}

/**
 * 脚本约定: 第一行 #! 选解释器, 退出码 0 算成功, 以及 brain 注入的环境变量。
 */
function ScriptContract() {
  const { t } = useTranslation()
  return (
    <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
      {t('workloadForm.contract')}{' '}
      {['PORT', 'GLEANER_CORES', 'GLEANER_SLOTS', 'GLEANER_WORKLOAD', 'GLEANER_REVISION', 'GLEANER_DIR', 'GLEANER_ARTIFACTS'].map((name) => (
        <code key={name} className="mr-1 rounded bg-plane px-1 py-0.5 font-mono text-[11px] text-ink-secondary">{name}</code>
      ))}
    </p>
  )
}

/**
 * 共用脚本: 多个服务共用一段 deploy 脚本, 只靠环境变量区分。改名会一并改掉引用它的服务。
 */
export function ScriptsSection({ draft }: SectionProps) {
  const { t } = useTranslation()
  const scripts = draft.draft!.scripts
  const workloads = draft.draft!.workloads

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-secondary">{t('scripts.describe')}</p>
      {scripts.length === 0 && <Empty>{t('scripts.empty')}</Empty>}
      {scripts.map((script, index) => {
        const users = workloads.filter((workload) => workload.script_name === script.name && script.name !== '').map((workload) => workload.name)
        return (
          <div key={index} className="rounded-xl border border-line p-4">
            <div className="mb-3 flex flex-wrap items-end gap-4">
              <Field label={t('settings.name')} hint={t('settings.nameHint')}>
                <Input
                  value={script.name}
                  onChange={(e) => draft.update((next) => {
                    const previous = next.scripts[index].name
                    next.scripts[index].name = e.target.value
                    for (const workload of next.workloads) {
                      if (previous !== '' && workload.script_name === previous) {
                        workload.script_name = e.target.value
                      }
                    }
                  })}
                />
              </Field>
              <div className="flex flex-1 flex-wrap items-center gap-1.5 pb-2 text-xs text-ink-muted">
                {users.length === 0 ? t('scripts.unused') : (
                  <>
                    {t('scripts.usedBy')}
                    {users.map((user) => <Badge key={user} tone="neutral">{user}</Badge>)}
                  </>
                )}
              </div>
              <Button
                variant="ghost"
                className="text-status-critical"
                disabled={users.length > 0}
                title={users.length > 0 ? t('scripts.inUse') : undefined}
                onClick={() => draft.update((next) => { next.scripts.splice(index, 1) })}
              >
                {t('common.remove')}
              </Button>
            </div>
            <Script value={script.script} onChange={(value) => draft.update((next) => { next.scripts[index].script = value })} />
            <ScriptContract />
          </div>
        )
      })}
      <div>
        <Button onClick={() => draft.update((next) => { next.scripts.push({ name: '', script: scriptTemplate }) })}>{t('scripts.add')}</Button>
      </div>
    </div>
  )
}

/**
 * 环境变量表, key 不能是 PORT 也不能以 GLEANER_ 开头。
 */
function EnvEditor({ env, onChange }: { env: Record<string, string>; onChange: (env: Record<string, string>) => void }) {
  const { t } = useTranslation()
  const entries = Object.entries(env)

  // 改 key 时按原顺序重建, 输入过程中行不会跳
  const write = (next: [string, string][]) => onChange(Object.fromEntries(next))

  return (
    <div className="flex flex-col gap-1.5">
      {entries.map(([key, value], index) => {
        const reserved = key === 'PORT' || key.startsWith('GLEANER_')
        return (
          <div key={index} className="flex items-center gap-2">
            <Input
              className={`w-56 font-mono text-xs ${reserved ? 'border-status-critical' : ''}`}
              value={key}
              placeholder="KEY"
              spellCheck={false}
              onChange={(e) => {
                const next = [...entries]
                next[index] = [e.target.value, value]
                write(next)
              }}
            />
            <span className="text-ink-muted">=</span>
            <Input
              className="flex-1 font-mono text-xs"
              value={value}
              spellCheck={false}
              onChange={(e) => {
                const next = [...entries]
                next[index] = [key, e.target.value]
                write(next)
              }}
            />
            <button type="button" className="rounded p-1 text-ink-muted hover:bg-plane hover:text-ink" onClick={() => write(entries.filter((_, item) => item !== index))}>
              <X size={14} />
            </button>
            {reserved && <span className="text-xs text-status-critical">{t('workloadForm.reservedKey')}</span>}
          </div>
        )
      })}
      <div>
        <Button variant="ghost" className="px-2 py-1 text-xs text-accent-strong" disabled={'' in env} onClick={() => write([...entries, ['', '']])}>
          {t('workloadForm.addEnv')}
        </Button>
      </div>
    </div>
  )
}

/**
 * 服务要下载的文件, 选项来自已上传的文件; 引用了但已经不在的也列出来。
 */
function ArtifactPicker({ value, onChange }: { value: string[]; onChange: (value: string[]) => void }) {
  const { t } = useTranslation()
  const api = useApi()

  const artifacts = useQuery({
    queryKey: ['artifacts'],
    queryFn: () => unwrap(api.GET('/artifacts')),
  })

  const uploaded = artifacts.data?.items ?? []
  const missing = value.filter((name) => !uploaded.some((artifact) => artifact.name === name))

  return (
    <div className="flex flex-col gap-1.5">
      {uploaded.length === 0 && missing.length === 0 && (
        <span className="text-xs text-ink-muted">
          {t('workloadForm.noArtifacts')} <Link to="/settings?tab=artifacts" className="text-accent-strong hover:underline">{t('workloadForm.goUpload')}</Link>
        </span>
      )}
      {uploaded.map((artifact) => (
        <label key={artifact.name} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={value.includes(artifact.name)}
            onChange={(e) => onChange(e.target.checked ? [...value, artifact.name] : value.filter((name) => name !== artifact.name))}
          />
          <span className="font-mono text-xs">{artifact.name}</span>
          <span className="text-xs text-ink-muted">{formatBytes(artifact.size)}</span>
        </label>
      ))}
      {missing.map((name) => (
        <label key={name} className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked onChange={() => onChange(value.filter((item) => item !== name))} />
          <span className="font-mono text-xs">{name}</span>
          <Badge tone="critical">{t('workloadForm.missingArtifact')}</Badge>
        </label>
      ))}
    </div>
  )
}

/**
 * 服务表单: 选共用脚本加环境变量, 或者写专用脚本; 外加端口、健康检查和容量。
 */
export function WorkloadsSection({ draft }: SectionProps) {
  const { t } = useTranslation()
  const workloads = draft.draft!.workloads
  const scripts = draft.draft!.scripts
  const saved = new Set((draft.base?.workloads ?? []).map((workload) => workload.name))
  const enabledRegions = draft.draft!.regions.filter((region) => region.enabled).length

  // 切到共用脚本时先把专用脚本存起来, 切回来还在
  const [stash, setStash] = useState<Record<number, string>>({})
  const [noScripts, setNoScripts] = useState<number | null>(null)

  return (
    <div className="flex flex-col gap-5">
      {workloads.length === 0 && <Empty>{t('overview.noWorkloads')}</Empty>}
      {workloads.map((workload, index) => {
        const set = (edit: (target: Workload) => void) => draft.update((next) => edit(next.workloads[index]))
        const shared = workload.script_name !== ''
        const sharedScript = scripts.find((script) => script.name === workload.script_name)

        return (
          <div key={index} className="rounded-xl border border-line p-4">
            <div className="mb-4 flex flex-wrap items-start gap-4">
              <Field label={t('settings.name')} hint={t('settings.nameHint')}>
                <Input value={workload.name} pattern="[a-z0-9][a-z0-9\-]{0,62}" onChange={(e) => set((target) => { target.name = e.target.value })} />
              </Field>
              <div className="ml-auto flex gap-2 pt-6">
                {saved.has(workload.name) && <RedeployButton workload={workload.name} />}
                <Button variant="ghost" className="text-status-critical" onClick={() => draft.update((next) => { next.workloads.splice(index, 1) })}>{t('common.remove')}</Button>
              </div>
            </div>

            <div className="mb-3 inline-flex rounded-lg bg-plane p-0.5">
              {(['shared', 'dedicated'] as const).map((mode) => {
                const on = (mode === 'shared') === shared
                return (
                  <button
                    key={mode}
                    type="button"
                    className={`rounded-md px-3 py-1.5 text-sm transition-colors ${on ? 'bg-surface font-medium text-ink shadow-sm' : 'text-ink-secondary hover:text-ink'}`}
                    onClick={() => {
                      if (on) {
                        return
                      }
                      if (mode === 'shared' && scripts.length === 0) {
                        setNoScripts(index)
                        return
                      }
                      if (mode === 'shared') {
                        setStash((current) => ({ ...current, [index]: workload.script }))
                        set((target) => {
                          target.script = ''
                          target.script_name = scripts[0]?.name ?? ''
                        })
                        return
                      }
                      // 专用脚本从之前写的开始, 没写过就从当前共用脚本复制一份
                      set((target) => {
                        target.script = stash[index] ?? sharedScript?.script ?? scriptTemplate
                        target.script_name = ''
                      })
                    }}
                  >
                    {t(`workloadForm.mode.${mode}`)}
                  </button>
                )
              })}
            </div>
            <p className="mb-3 text-xs text-ink-muted">{t(`workloadForm.modeHint.${shared ? 'shared' : 'dedicated'}`)}</p>
            {noScripts === index && scripts.length === 0 && (
              <p className="fresh-in mb-3 rounded-lg bg-accent-soft px-3 py-2 text-sm text-ink-secondary">
                {t('workloadForm.noScripts')}{' '}
                <Link to="/settings?tab=scripts" className="font-medium text-accent-strong hover:underline">{t('workloadForm.goScripts')}</Link>
              </p>
            )}

            {shared ? (
              <div className="flex flex-col gap-4">
                <Field label={t('workloadForm.sharedScript')}>
                  <Select className="max-w-xs" value={workload.script_name} onChange={(e) => set((target) => { target.script_name = e.target.value })}>
                    {scripts.map((script) => <option key={script.name} value={script.name}>{script.name || t('workloadForm.unnamed')}</option>)}
                  </Select>
                </Field>
                <div>
                  <span className="mb-1.5 block text-[13px] font-medium text-ink-secondary">{t('workloadForm.env')}</span>
                  <EnvEditor env={workload.env} onChange={(env) => set((target) => { target.env = env })} />
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div>
                  <span className="mb-1.5 block text-[13px] font-medium text-ink-secondary">{t('workloadForm.script')}</span>
                  <Script value={workload.script} onChange={(value) => set((target) => { target.script = value })} />
                  <ScriptContract />
                </div>
                <div>
                  <span className="mb-1.5 block text-[13px] font-medium text-ink-secondary">{t('workloadForm.env')}</span>
                  <EnvEditor env={workload.env} onChange={(env) => set((target) => { target.env = env })} />
                </div>
              </div>
            )}

            <div className="mt-4">
              <span className="mb-1.5 block text-[13px] font-medium text-ink-secondary">{t('workloadForm.logCommand')}</span>
              <Textarea
                rows={2}
                className="w-full font-mono text-xs"
                spellCheck={false}
                value={workload.log_command}
                placeholder={t('workloadForm.logCommandEmpty')}
                onChange={(e) => set((target) => { target.log_command = e.target.value })}
              />
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                {t('workloadForm.logExamples')}
                {['docker logs -f --tail 0 "$SERVICE"', 'journalctl -fu myservice -o cat', 'tail -F /var/log/myservice.log'].map((example) => (
                  <button
                    key={example}
                    type="button"
                    className="rounded bg-plane px-1.5 py-0.5 font-mono text-[11px] text-ink-secondary hover:bg-line"
                    onClick={() => set((target) => { target.log_command = example })}
                  >
                    {example}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-xs text-ink-muted">{t('workloadForm.logCommandHint')}</p>
            </div>

            <div className="mt-4">
              <span className="mb-1.5 block text-[13px] font-medium text-ink-secondary">{t('workloadForm.artifacts')}</span>
              <ArtifactPicker value={workload.artifacts} onChange={(artifacts) => set((target) => { target.artifacts = artifacts })} />
            </div>

            <div className="mt-5 grid gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label={t('settings.port')} hint={t('workloadForm.portHint')}>
                <NumberInput value={workload.port} min={0} onChange={(value) => set((target) => { target.port = value ?? 0 })} />
              </Field>
              <Field label={t('settings.healthPath')}>
                <Input value={workload.health_check.path} onChange={(e) => set((target) => { target.health_check.path = e.target.value })} />
              </Field>
              <Field label={t('settings.healthInterval')}>
                <NumberInput value={workload.health_check.interval_seconds} min={1} onChange={(value) => set((target) => { target.health_check.interval_seconds = value ?? 1 })} />
              </Field>
              <Field label={t('workloadForm.deployTimeout')} hint={t('workloadForm.deployTimeoutHint')}>
                <NumberInput value={workload.deploy_timeout_seconds} min={10} onChange={(value) => set((target) => { target.deploy_timeout_seconds = value ?? 600 })} />
              </Field>
              <Field label={t('settings.cpuPerSlot')} hint={t('settings.cpuPerSlotHint')}>
                <NumberInput value={workload.cpu_per_slot} min={0.1} step={0.1} onChange={(value) => set((target) => { target.cpu_per_slot = value ?? 1 })} />
              </Field>
              <Field label={t('settings.memoryPerSlot')}>
                <NumberInput value={workload.memory_gib_per_slot} min={0.1} step={0.1} onChange={(value) => set((target) => { target.memory_gib_per_slot = value ?? 0.5 })} />
              </Field>
              <Field label={t('settings.targetConcurrency')}>
                <NumberInput value={workload.target_concurrency} min={0} onChange={(value) => set((target) => { target.target_concurrency = value ?? 0 })} />
              </Field>
              <Field label={t('settings.slaP95')}>
                <NumberInput value={workload.sla_p95_ms} min={1} onChange={(value) => set((target) => { target.sla_p95_ms = value ?? 1 })} />
              </Field>
            </div>
            <label className={`mt-4 flex items-start gap-2 text-sm ${enabledRegions < 2 ? 'text-ink-muted' : ''}`}>
              <input
                type="checkbox"
                className="mt-0.5"
                checked={workload.spread_regions ?? false}
                disabled={enabledRegions < 2 && !(workload.spread_regions ?? false)}
                onChange={(e) => set((target) => { target.spread_regions = e.target.checked })}
              />
              <span>
                <span className="font-medium">{t('workloadForm.spread')}</span>
                <span className="block text-xs text-ink-muted">{enabledRegions < 2 ? t('workloadForm.spreadNeedsRegions', { count: enabledRegions }) : t('workloadForm.spreadHint')}</span>
              </span>
            </label>
            <div className={`mt-3 max-w-md ${enabledRegions < 2 && (workload.region_balance ?? 0) === 0 ? 'pointer-events-none opacity-50' : ''}`}>
              <Field label={t('workloadForm.balance')} hint={balanceHint(t, workload.target_concurrency, workload.region_balance ?? 0)}>
                <Slider value={workload.region_balance ?? 0} min={0} max={1} step={0.1} onChange={(value) => set((target) => { target.region_balance = value })} />
              </Field>
            </div>
          </div>
        )
      })}
      <div>
        <Button
          onClick={() => draft.update((next) => {
            next.workloads.push({
              name: '',
              script: next.scripts.length === 0 ? scriptTemplate : '',
              script_name: next.scripts[0]?.name ?? '',
              env: {},
              artifacts: [],
              deploy_timeout_seconds: 600,
              log_command: '',
              generation: 0,
              port: 8080,
              health_check: { path: '/healthz', interval_seconds: 5 },
              cpu_per_slot: 1,
              memory_gib_per_slot: 0.5,
              target_concurrency: 0,
              sla_p95_ms: 1000,
            })
          })}
        >
          {t('settings.addWorkload')}
        </Button>
      </div>
    </div>
  )
}

/**
 * 均衡滑条的说明: 单地域最多放多少槽。
 */
export function balanceHint(t: TFunction, target: number, balance: number): string {
  if (balance === 0) {
    return t('workloadForm.balanceNone')
  }
  return t('workloadForm.balanceCap', { count: Math.ceil(target * (1 - balance / 2)) })
}
