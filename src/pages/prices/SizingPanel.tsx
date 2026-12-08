import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ChevronRight, LoaderCircle } from 'lucide-react'
import { unwrap, type Schemas } from '../../api/client'
import { useApi } from '../../app/session'
import { FamilyBadge, InterruptionBadge } from '../../components/status'
import { Badge, Button, Card, Empty, Field, Loaded, NumberInput, Select, Slider, Table } from '../../components/ui'
import { formatMoney, formatNumber } from '../../lib/format'
import { balanceHint } from '../settings/workloads'

type SizingRequest = Schemas['SizingRequest']

const hoursPerMonth = 730

/**
 * 配机器: 给出每槽 CPU、内存和槽位数, 在选定地域各算一组最便宜的机型组合。
 */
export function SizingPanel({ driver, regions, workloads }: { driver: string; regions: string[]; workloads: Schemas['WorkloadSettings'][] }) {
  const { t } = useTranslation()
  const api = useApi()

  const [cpu, setCpu] = useState<number | null>(1)
  const [memory, setMemory] = useState<number | null>(0.5)
  const [slots, setSlots] = useState<number | null>(8)
  const [maxInstances, setMaxInstances] = useState<number | null>(20)
  const [spread, setSpread] = useState(false)
  const [balance, setBalance] = useState(0)
  const [request, setRequest] = useState<SizingRequest | null>(null)
  const [picked, setPicked] = useState('')
  const [open, setOpen] = useState(false)

  const ready = driver !== '' && (cpu ?? 0) > 0 && (memory ?? 0) > 0 && (slots ?? 0) > 0 && (maxInstances ?? 0) > 0

  // 价格没查完时结果可能偏贵, 每 3 秒重算
  const sizing = useQuery({
    queryKey: ['sizing', request],
    queryFn: () => unwrap(api.POST('/placement/sizing', { body: request! })),
    enabled: request !== null,
    refetchInterval: (query) => (query.state.data?.refreshing ? 3000 : false),
  })

  const fillFrom = (name: string) => {
    const workload = workloads.find((item) => item.name === name)
    if (workload === undefined) {
      return
    }
    setPicked(name)
    setSpread(workload.spread_regions ?? false)
    setBalance(workload.region_balance ?? 0)
    setCpu(workload.cpu_per_slot)
    setMemory(workload.memory_gib_per_slot)
    setSlots(workload.target_concurrency)
  }

  return (
    <Card className="mt-5">
      <button type="button" className="flex w-full items-start gap-2 text-left" onClick={() => setOpen(!open)}>
        <ChevronRight size={18} className={`mt-0.5 shrink-0 text-ink-muted transition-transform ${open ? 'rotate-90' : ''}`} />
        <span>
          <span className="block font-serif text-lg font-medium">{t('sizing.title')}</span>
          <span className="block text-sm text-ink-secondary">{t('sizing.describe')}</span>
        </span>
      </button>
      {open && (
        <div className="fresh-in mt-5">
          <div className="grid grid-cols-2 gap-4 md:flex md:flex-wrap md:items-end">
            {workloads.length > 0 && (
              <Field label={t('sizing.fromWorkload')}>
                <Select value={picked} onChange={(e) => fillFrom(e.target.value)}>
                  <option value="" disabled>{t('sizing.pickWorkload')}</option>
                  {workloads.map((workload) => <option key={workload.name} value={workload.name}>{workload.name}</option>)}
                </Select>
              </Field>
            )}
            <Field label={t('settings.cpuPerSlot')}>
              <NumberInput className="w-24" value={cpu} nullable min={0.1} step={0.1} onChange={setCpu} />
            </Field>
            <Field label={t('settings.memoryPerSlot')}>
              <NumberInput className="w-24" value={memory} nullable min={0.1} step={0.1} onChange={setMemory} />
            </Field>
            <Field label={t('sizing.slots')}>
              <NumberInput className="w-24" value={slots} nullable min={1} onChange={setSlots} />
            </Field>
            <Field label={t('sizing.maxInstances')}>
              <NumberInput className="w-24" value={maxInstances} nullable min={1} onChange={setMaxInstances} />
            </Field>
            <label className="flex items-center gap-2 pb-2 text-sm">
              <input type="checkbox" checked={spread} onChange={(e) => setSpread(e.target.checked)} />
              {t('workloadForm.spread')}
            </label>
            <div className="w-64">
              <Field label={t('workloadForm.balance')} hint={balanceHint(t, slots ?? 0, balance)}>
                <Slider value={balance} min={0} max={1} step={0.1} onChange={setBalance} />
              </Field>
            </div>
            <Button
              variant="primary"
              disabled={!ready}
              onClick={() => setRequest({
                driver,
                regions,
                cpu_per_slot: cpu!,
                memory_gib_per_slot: memory!,
                slots: slots!,
                max_instances: maxInstances!,
                machines: null,
                spread_regions: spread,
                region_balance: balance,
              })}
            >
              {t('sizing.run')}
            </Button>
          </div>
          <p className="mt-2 text-xs text-ink-muted">{regions.length === 0 ? t('sizing.regionsDefault') : t('sizing.regionsPicked', { count: regions.length })}</p>

          {request !== null && (
            <div className="mt-5">
              <Loaded query={sizing}>
                {(data) => (
                  <>
                    {data.refreshing && (
                      <div className="mb-3 flex items-center gap-2 text-xs text-ink-muted">
                        <LoaderCircle size={14} className="animate-spin text-accent" />
                        {t('sizing.refreshing', { count: data.pending_prices })}
                      </div>
                    )}
                    <div className="mb-5 rounded-xl border border-line bg-canvas p-4">
                      <div className="mb-3 text-[13px] font-medium text-ink-secondary">{t('sizing.combined', { count: request.slots })}</div>
                      {!data.combined.feasible ? (
                        <div className="text-sm text-ink-secondary"><Badge tone="muted">{t('sizing.infeasible')}</Badge> {data.combined.reason}</div>
                      ) : (
                        <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
                          <div className="flex flex-col gap-1.5">
                            {data.combined.machines.map((machine) => (
                              <MachineLine key={`${machine.instance_type}-${machine.zone}`} machine={machine} currency={data.combined.currency} />
                            ))}
                          </div>
                          <div className="ml-auto flex gap-8 text-right">
                            <div>
                              <div className="text-xs text-ink-muted">{t('sizing.totalSlots')}</div>
                              <div className="font-serif text-xl">{formatNumber(data.combined.slots)}</div>
                            </div>
                            <div>
                              <div className="text-xs text-ink-muted">{t('placement.costPerHour')}</div>
                              <div className="font-serif text-xl">{formatMoney(data.combined.cost_per_hour, data.combined.currency, 3)}</div>
                            </div>
                            <div>
                              <div className="text-xs text-ink-muted">{t('prices.perMonth')}</div>
                              <div className="font-serif text-xl font-medium">{formatMoney(data.combined.cost_per_hour * hoursPerMonth, data.combined.currency)}</div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="mb-2 text-[13px] font-medium text-ink-secondary">{t('sizing.perRegion')}</div>
                    {data.regions.length === 0 ? <Empty>{t('common.noData')}</Empty> : (
                      <Table>
                        <thead>
                          <tr>
                            <th>{t('common.region')}</th>
                            <th>{t('sizing.machines')}</th>
                            <th>{t('sizing.totalSlots')}</th>
                            <th>{t('placement.costPerHour')}</th>
                            <th>{t('sizing.perSlot')}</th>
                            <th>{t('prices.perMonth')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.regions.map((region) => (
                            <tr key={region.region}>
                              <td className="whitespace-nowrap align-top font-medium">{region.region}</td>
                              {!region.feasible ? (
                                <td colSpan={5} className="max-w-0 text-xs text-ink-muted">
                                  <div className="truncate" title={region.error || region.reason}>
                                    <Badge tone="muted">{t('sizing.infeasible')}</Badge>{' '}
                                    {region.error === '' ? region.reason : <span className="text-status-critical">{region.error}</span>}
                                  </div>
                                </td>
                              ) : (
                                <>
                                  <td>
                                    <div className="flex flex-col gap-1.5">
                                      {region.machines.map((machine) => (
                                        <MachineLine key={`${machine.instance_type}-${machine.zone}`} machine={machine} currency={region.currency} />
                                      ))}
                                    </div>
                                  </td>
                                  <td>{formatNumber(region.slots)}</td>
                                  <td className="whitespace-nowrap">{formatMoney(region.cost_per_hour, region.currency, 4)}</td>
                                  <td className="whitespace-nowrap">{formatMoney(region.cost_per_slot_hour, region.currency, 4)}</td>
                                  <td className="whitespace-nowrap font-serif text-base font-medium">{formatMoney(region.cost_per_hour * hoursPerMonth, region.currency)}</td>
                                </>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </Table>
                    )}
                  </>
                )}
              </Loaded>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}

/**
 * 一行机器组合: 台数、机型、规格、可用区、每台槽位、单价、级别和中断率。
 */
function MachineLine({ machine, currency }: { machine: Schemas['SizedMachine']; currency: string }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="font-serif text-base font-medium">{machine.count} ×</span>
      <span className="font-mono text-xs">{machine.instance_type}</span>
      <span className="text-xs text-ink-muted">
        {machine.cpu}C {formatNumber(machine.memory_gib)}G · {machine.zone} · {t('workloads.slotsEach', { count: machine.slots })} · {formatMoney(machine.price_per_hour, currency, 4)}/h
      </span>
      <FamilyBadge machine={machine} />
      <InterruptionBadge rate={machine.interruption_rate} />
    </div>
  )
}
