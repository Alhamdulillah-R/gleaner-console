import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { unwrap } from '../../api/client'
import { regionGatewayPeriod_monthsValues } from '../../api/schema'
import { useApi } from '../../app/session'
import { machinePolicyArchValues, machinePolicyFamily_levelsValues } from '../../api/schema'
import { Button, Empty, ErrorNote, Field, Input, NumberInput, Select, Table, Textarea } from '../../components/ui'
import { useGatewayTypes } from '../regions/gatewayTypes'
import type { SettingsDraft } from './draft'

type SectionProps = { draft: SettingsDraft }

/**
 * 地域设置表; full 为 true 时带 gateway 设置和增删地域。
 */
export function RegionsEditor({ draft, full }: SectionProps & { full: boolean }) {
  const { t } = useTranslation()
  const api = useApi()
  const [adding, setAdding] = useState('')

  const drivers = useQuery({
    queryKey: ['drivers'],
    queryFn: () => unwrap(api.GET('/drivers')),
    enabled: full,
  })

  const regions = draft.draft?.regions ?? []
  const configured = new Set(regions.map((region) => `${region.driver}/${region.region}`))
  const addable = (drivers.data?.items ?? [])
    .flatMap((driver) => driver.regions.map((region) => `${driver.name}/${region}`))
    .filter((key) => !configured.has(key))

  return (
    <div>
      {regions.length === 0 ? <Empty>{t('settings.noRegions')}</Empty> : (
        <Table>
          <thead>
            <tr>
              <th>{t('common.region')}</th>
              <th>{t('settings.enabled')}</th>
              <th>{t('settings.preferenceWeight')}</th>
              <th>{t('settings.maxInstances')}</th>
              <th>{t('settings.maxSpotPrice')}</th>
              {full && <th>{t('settings.gatewayMode')}</th>}
              {full && <th />}
            </tr>
          </thead>
          <tbody>
            {regions.map((region, index) => {
              const key = `${region.driver}/${region.region}`
              return (
                <RegionRow
                  key={key}
                  draft={draft}
                  index={index}
                  full={full}
                  managedAllowed={(drivers.data?.items ?? []).some((driver) => driver.name === region.driver && driver.managed_regions)}
                />
              )
            })}
          </tbody>
        </Table>
      )}

      {full && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field label={t('settings.addRegion')}>
            <Select value={adding} onChange={(e) => setAdding(e.target.value)}>
              <option value="" disabled>{t('regions.pickRegion')}</option>
              {addable.map((key) => <option key={key} value={key}>{key}</option>)}
            </Select>
          </Field>
          <Button
            disabled={adding === ''}
            onClick={() => {
              const [driver, region] = adding.split('/')
              draft.update((next) => {
                next.regions.push({
                  driver,
                  region,
                  gateway: { mode: 'external' },
                  enabled: true,
                  preference_weight: 1,
                  max_instances: 0,
                  max_spot_price: null,
                })
              })
              setAdding('')
            }}
          >
            {t('common.add')}
          </Button>
        </div>
      )}
    </div>
  )
}

function RegionRow({ draft, index, full, managedAllowed }: SectionProps & { index: number; full: boolean; managedAllowed: boolean }) {
  const { t } = useTranslation()
  const region = draft.draft!.regions[index]

  return (
    <tr>
      <td className="whitespace-nowrap">{region.driver}/{region.region}</td>
      <td>
        <input
          type="checkbox"
          checked={region.enabled}
          onChange={(e) => draft.update((next) => { next.regions[index].enabled = e.target.checked })}
        />
      </td>
      <td>
        <NumberInput
          className="w-24"
          value={region.preference_weight}
          step={0.1}
          min={0}
          onChange={(value) => draft.update((next) => { next.regions[index].preference_weight = value ?? 0 })}
        />
      </td>
      <td>
        <NumberInput
          className="w-24"
          value={region.max_instances}
          min={0}
          onChange={(value) => draft.update((next) => { next.regions[index].max_instances = value ?? 0 })}
        />
      </td>
      <td>
        <NumberInput
          className="w-28"
          value={region.max_spot_price ?? null}
          nullable
          step={0.001}
          min={0}
          onChange={(value) => draft.update((next) => { next.regions[index].max_spot_price = value })}
        />
      </td>
      {full && (
        <td>
          <GatewayEditor draft={draft} index={index} managedAllowed={managedAllowed} />
        </td>
      )}
      {full && (
        <td className="whitespace-nowrap text-right">
          <Button variant="ghost" className="text-status-critical" onClick={() => draft.update((next) => { next.regions.splice(index, 1) })}>{t('common.remove')}</Button>
        </td>
      )}
    </tr>
  )
}

/**
 * 地域的 gateway 方式; managed 时由 brain 开一台按量 gateway, 要选机型和带宽。
 */
function GatewayEditor({ draft, index, managedAllowed }: SectionProps & { index: number; managedAllowed: boolean }) {
  const { t } = useTranslation()
  const region = draft.draft!.regions[index]
  const managed = region.gateway.mode === 'managed'
  const wasManaged = (draft.base?.regions ?? []).some((item) => item.driver === region.driver && item.region === region.region && item.gateway.mode === 'managed')

  const { offerings, types } = useGatewayTypes(region.driver, region.region, managed)

  return (
    <div className="flex min-w-48 flex-col gap-1.5">
      <Select
        value={region.gateway.mode}
        onChange={(e) => draft.update((next) => {
          if (e.target.value === 'managed') {
            next.regions[index].gateway = { mode: 'managed', instance_type: '', public_bandwidth_mbps: 5 }
          } else {
            next.regions[index].gateway = { mode: 'external' }
          }
        })}
      >
        <option value="external">{t('settings.gatewayExternal')}</option>
        {(managedAllowed || managed) && <option value="managed">{t('settings.gatewayManaged')}</option>}
      </Select>
      {managed && (
        <>
          <Select
            value={region.gateway.instance_type ?? ''}
            onChange={(e) => draft.update((next) => { next.regions[index].gateway.instance_type = e.target.value })}
          >
            <option value="" disabled>{t('settings.gatewayType')}</option>
            {[...new Set([...types.map((offering) => offering.instance_type), region.gateway.instance_type ?? ''])].filter((type) => type !== '').map((type) => <option key={type} value={type}>{type}</option>)}
          </Select>
          <div className="flex items-center gap-1.5 text-xs text-ink-muted">
            <NumberInput
              className="w-20"
              value={region.gateway.public_bandwidth_mbps ?? null}
              min={1}
              onChange={(value) => draft.update((next) => { next.regions[index].gateway.public_bandwidth_mbps = value ?? 1 })}
            />
            Mbps
          </div>
          <Select
            value={region.gateway.period_months ?? ''}
            onChange={(e) => draft.update((next) => { next.regions[index].gateway.period_months = Number(e.target.value) as (typeof regionGatewayPeriod_monthsValues)[number] })}
          >
            <option value="" disabled>{t('regions.pickPeriod')}</option>
            {regionGatewayPeriod_monthsValues.map((months) => <option key={months} value={months}>{t('regions.months', { count: months })}</option>)}
          </Select>
          {offerings.error && <ErrorNote error={offerings.error} />}
          {!wasManaged && <span className="max-w-56 text-xs text-ink-secondary">{t('regions.chargeWarning')}</span>}
        </>
      )}
    </div>
  )
}

export function BudgetSection({ draft }: SectionProps) {
  const { t } = useTranslation()
  const budget = draft.draft!.budget

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Field label={t('settings.currency')}>
        <Input value={budget.currency} onChange={(e) => draft.update((next) => { next.budget.currency = e.target.value })} />
      </Field>
      <Field label={t('settings.maxPerHour')}>
        <NumberInput value={budget.max_per_hour} min={0} step={0.01} onChange={(value) => draft.update((next) => { next.budget.max_per_hour = value ?? 0 })} />
      </Field>
      <Field label={t('settings.maxPerDay')}>
        <NumberInput value={budget.max_per_day} min={0} step={0.1} onChange={(value) => draft.update((next) => { next.budget.max_per_day = value ?? 0 })} />
      </Field>
      <Field label={t('settings.registerTimeout')} hint={t('settings.registerTimeoutHint')}>
        <NumberInput value={budget.register_timeout_minutes} min={1} onChange={(value) => draft.update((next) => { next.budget.register_timeout_minutes = value ?? 1 })} />
      </Field>
    </div>
  )
}

export function PlacementSection({ draft }: SectionProps) {
  const { t } = useTranslation()
  const placement = draft.draft!.placement

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Field label={t('settings.optimizer')}>
        <Input value={placement.optimizer} onChange={(e) => draft.update((next) => { next.placement.optimizer = e.target.value })} />
      </Field>
      <Field label={t('settings.stabilityWeight')} hint={t('settings.stabilityWeightHint')}>
        <NumberInput value={placement.stability_weight} min={0} step={0.1} onChange={(value) => draft.update((next) => { next.placement.stability_weight = value ?? 0 })} />
      </Field>
      <Field label={t('settings.benchmarkMinutes')} hint={t('settings.benchmarkMinutesHint')}>
        <NumberInput value={placement.benchmark_minutes} min={1} onChange={(value) => draft.update((next) => { next.placement.benchmark_minutes = value ?? 1 })} />
      </Field>
      <Field label={t('settings.reservedMemory')} hint={t('settings.reservedMemoryHint')}>
        <NumberInput value={placement.reserved_memory_gib} min={0} step={0.1} onChange={(value) => draft.update((next) => { next.placement.reserved_memory_gib = value ?? 0 })} />
      </Field>
    </div>
  )
}

export function WorkloadsSection({ draft }: SectionProps) {
  const { t } = useTranslation()
  const workloads = draft.draft!.workloads

  return (
    <div className="flex flex-col gap-4">
      {workloads.length === 0 && <Empty>{t('overview.noWorkloads')}</Empty>}
      {workloads.map((workload, index) => {
        const set = (edit: (target: typeof workload) => void) => draft.update((next) => edit(next.workloads[index]))
        return (
          <div key={index} className="rounded-xl border border-line p-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label={t('settings.name')} hint={t('settings.nameHint')}>
                <Input value={workload.name} pattern="[a-z0-9][a-z0-9\-]{0,62}" onChange={(e) => set((target) => { target.name = e.target.value })} />
              </Field>
              <Field label={t('settings.kind')} hint={t('settings.kindHint')}>
                <Select value={workload.kind} onChange={(e) => set((target) => { target.kind = e.target.value })}>
                  {[...new Set(['container', 'process', workload.kind])].map((kind) => <option key={kind} value={kind}>{kind}</option>)}
                </Select>
              </Field>
              {workload.kind === 'container' && (
                <Field label={t('settings.image')}>
                  <Input value={workload.image ?? ''} onChange={(e) => set((target) => { target.image = e.target.value })} />
                </Field>
              )}
              {workload.kind === 'process' && (
                <Field label={t('settings.command')} hint={t('settings.commandHint')}>
                  <LinesInput value={workload.command ?? []} onChange={(lines) => set((target) => { target.command = lines })} rows={2} />
                </Field>
              )}
              <Field label={t('common.version')}>
                <Input value={workload.version} onChange={(e) => set((target) => { target.version = e.target.value })} />
              </Field>
              <Field label={t('settings.port')} hint={workload.kind === 'process' ? t('settings.portProcessHint') : undefined}>
                <NumberInput value={workload.port} min={0} onChange={(value) => set((target) => { target.port = value ?? 0 })} />
              </Field>
              <Field label={t('settings.healthPath')}>
                <Input value={workload.health_check.path} onChange={(e) => set((target) => { target.health_check.path = e.target.value })} />
              </Field>
              <Field label={t('settings.healthInterval')}>
                <NumberInput value={workload.health_check.interval_seconds} min={1} onChange={(value) => set((target) => { target.health_check.interval_seconds = value ?? 1 })} />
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
              <Field label={t('settings.replicaBShare')} hint={t('settings.replicaBShareHint')}>
                <NumberInput value={workload.replica_b_peak_share} min={0} step={0.05} onChange={(value) => set((target) => { target.replica_b_peak_share = value ?? 0 })} />
              </Field>
            </div>
            <div className="mt-3">
              <Field label={t('settings.setup')} hint={t('settings.setupHint')}>
                <Textarea
                  rows={5}
                  className="font-mono"
                  spellCheck={false}
                  value={workload.setup ?? ''}
                  onChange={(e) => set((target) => {
                    if (e.target.value === '') {
                      delete target.setup
                    } else {
                      target.setup = e.target.value
                    }
                  })}
                />
              </Field>
            </div>
            <div className="mt-3 text-right">
              <Button variant="ghost" className="text-status-critical" onClick={() => draft.update((next) => { next.workloads.splice(index, 1) })}>{t('common.remove')}</Button>
            </div>
          </div>
        )
      })}
      <div>
        <Button
          onClick={() => draft.update((next) => {
            next.workloads.push({
              name: '',
              kind: 'container',
              image: '',
              version: '',
              port: 8080,
              health_check: { path: '/healthz', interval_seconds: 5 },
              cpu_per_slot: 1,
              memory_gib_per_slot: 0.5,
              target_concurrency: 0,
              sla_p95_ms: 1000,
              replica_b_peak_share: 0.5,
            })
          })}
        >
          {t('settings.addWorkload')}
        </Button>
      </div>
    </div>
  )
}

export function ImagesSection({ draft }: SectionProps) {
  const { t } = useTranslation()
  const images = draft.draft!.images

  return (
    <div>
      <p className="mb-3 text-xs text-ink-muted">{t('settings.imagesHint')}</p>
      {images.length === 0 ? <Empty>{t('settings.noImages')}</Empty> : (
        <Table>
          <thead>
            <tr>
              <th>{t('common.driver')}</th>
              <th>{t('common.region')}</th>
              <th>{t('settings.imageId')}</th>
              <th>{t('common.version')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {images.map((image, index) => (
              <tr key={index}>
                <td><Input className="w-32" value={image.driver} onChange={(e) => draft.update((next) => { next.images[index].driver = e.target.value })} /></td>
                <td><Input className="w-36" value={image.region} onChange={(e) => draft.update((next) => { next.images[index].region = e.target.value })} /></td>
                <td><Input className="w-56" value={image.image_id} onChange={(e) => draft.update((next) => { next.images[index].image_id = e.target.value })} /></td>
                <td><Input className="w-28" value={image.version} onChange={(e) => draft.update((next) => { next.images[index].version = e.target.value })} /></td>
                <td className="text-right">
                  <Button variant="ghost" className="text-status-critical" onClick={() => draft.update((next) => { next.images.splice(index, 1) })}>{t('common.remove')}</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Button className="mt-3" onClick={() => draft.update((next) => { next.images.push({ driver: '', region: '', image_id: '', version: '' }) })}>
        {t('common.add')}
      </Button>
    </div>
  )
}

function splitLines(text: string): string[] {
  return text.split('\n').map((line) => line.trim()).filter((line) => line !== '')
}

/**
 * 每行一项的列表输入框, 空行不计入。
 */
function LinesInput({ value, onChange, rows = 6 }: { value: string[]; onChange: (lines: string[]) => void; rows?: number }) {
  const [text, setText] = useState(() => value.join('\n'))

  // 草稿被外部重置时同步文本框, 自己打字产生的空行不算变化
  if (JSON.stringify(splitLines(text)) !== JSON.stringify(value)) {
    setText(value.join('\n'))
  }

  return (
    <Textarea
      rows={rows}
      className="font-mono"
      value={text}
      onChange={(e) => {
        setText(e.target.value)
        onChange(splitLines(e.target.value))
      }}
    />
  )
}

export function GatewaySection({ draft }: SectionProps) {
  const { t } = useTranslation()

  return (
    <Field label={t('settings.relayCache')} hint={t('settings.relayCacheHint')}>
      <LinesInput
        value={draft.draft!.gateway.relay_cache_allowlist}
        onChange={(lines) => draft.update((next) => { next.gateway.relay_cache_allowlist = lines })}
      />
    </Field>
  )
}

/**
 * 选机规则: brain 开 worker 时能用哪些机型, 按（可用区, 机型）逐条判定。
 */
export function MachinesSection({ draft }: SectionProps) {
  const { t } = useTranslation()
  const machines = draft.draft!.machines
  const set = (edit: (target: typeof machines) => void) => draft.update((next) => edit(next.machines))

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-ink-secondary">{t('machines.describe')}</p>

      <Field label={t('machines.levels')} hint={t('machines.levelsHint')}>
        <div className="flex flex-wrap gap-4">
          {machinePolicyFamily_levelsValues.map((level) => (
            <label key={level} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={machines.family_levels.includes(level)}
                onChange={(e) => set((target) => {
                  if (e.target.checked) {
                    target.family_levels.push(level)
                  } else {
                    target.family_levels.splice(target.family_levels.indexOf(level), 1)
                  }
                })}
              />
              {t(`enum.familyLevel.${level}`)}
            </label>
          ))}
        </div>
      </Field>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={t('prices.arch')}>
          <Select value={machines.arch} onChange={(e) => set((target) => { target.arch = e.target.value as typeof machines.arch })}>
            {machinePolicyArchValues.map((arch) => <option key={arch} value={arch}>{arch === '' ? t('machines.any') : arch}</option>)}
          </Select>
        </Field>
        <Field label={t('prices.minCpu')}>
          <NumberInput value={machines.min_cpu} min={0} onChange={(value) => set((target) => { target.min_cpu = value ?? 0 })} />
        </Field>
        <Field label={t('prices.maxCpu')} hint={t('machines.maxCpuHint')}>
          <NumberInput value={machines.max_cpu} min={0} onChange={(value) => set((target) => { target.max_cpu = value ?? 0 })} />
        </Field>
        <Field label={t('machines.maxRate')} hint={t('machines.maxRateHint')}>
          <NumberInput
            value={machines.max_interruption_rate === null ? null : Math.round(machines.max_interruption_rate * 1000) / 10}
            nullable
            min={0}
            step={0.5}
            onChange={(value) => set((target) => { target.max_interruption_rate = value === null ? null : value / 100 })}
          />
        </Field>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-[13px] font-medium text-ink-secondary">{t('machines.list')}</span>
        <div className="flex flex-wrap gap-4">
          {(['deny', 'allow'] as const).map((mode) => (
            <label key={mode} className="flex items-center gap-2 text-sm">
              <input type="radio" name="list-mode" checked={machines.list_mode === mode} onChange={() => set((target) => { target.list_mode = mode })} />
              {t(`machines.mode.${mode}`)}
            </label>
          ))}
        </div>
        <LinesInput value={machines.list} onChange={(lines) => set((target) => { target.list = lines })} rows={5} />
        <span className="text-xs text-ink-muted">{t(`machines.listHint.${machines.list_mode}`)}</span>
      </div>
    </div>
  )
}
