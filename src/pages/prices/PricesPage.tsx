import { Fragment, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { LoaderCircle } from 'lucide-react'
import { unwrap, type Schemas } from '../../api/client'
import { pathsDriversDriverPriceComparisonGetParametersQueryGateway_period_monthsValues as periodValues } from '../../api/schema'
import { useApi } from '../../app/session'
import { FamilyBadge, familyLevels, InterruptionBadge } from '../../components/status'
import { Badge, Card, Empty, Field, Loaded, NumberInput, PageHeader, Select, Stat, Table } from '../../components/ui'
import { formatMoney, formatNumber, formatTime } from '../../lib/format'

type PeriodMonths = (typeof periodValues)[number]
type RegionPrice = Schemas['RegionPrice']

const hoursPerMonth = 730

/**
 * 比价页: 所有地域的 spot 价按每 vCPU 小时排, 可附 gateway 月费, 估算每月总花费。
 */
export function PricesPage() {
  const { t } = useTranslation()
  const api = useApi()
  const [params, setParams] = useSearchParams()

  const [workers, setWorkers] = useState<number | null>(2)
  const [gatewayType, setGatewayType] = useState('')
  const [gatewayPeriod, setGatewayPeriod] = useState<PeriodMonths>(1)
  const [gatewayBandwidth, setGatewayBandwidth] = useState<number | null>(5)
  const [expanded, setExpanded] = useState<string | null>(null)

  const drivers = useQuery({
    queryKey: ['drivers'],
    queryFn: () => unwrap(api.GET('/drivers')),
  })

  const driver = params.get('driver') ?? drivers.data?.items[0]?.name ?? ''
  const arch = params.get('arch') ?? ''
  const minCpu = params.get('min_cpu') ?? ''
  // 默认只比企业级, all 表示不按级别筛
  const levels = params.get('levels') ?? 'enterprise'

  const withGateway = gatewayType !== '' && (gatewayBandwidth ?? 0) >= 1
  const query = {
    arch: arch === '' ? undefined : arch as 'amd64' | 'arm64',
    min_cpu: minCpu === '' ? undefined : Number(minCpu),
    family_levels: levels === 'all' ? undefined : levels,
    gateway_instance_type: withGateway ? gatewayType : undefined,
    gateway_period_months: withGateway ? gatewayPeriod : undefined,
    gateway_bandwidth_mbps: withGateway ? gatewayBandwidth ?? undefined : undefined,
  }

  // 后台查价期间 refreshing 为 true, 每 3 秒再拉一次
  const comparison = useQuery({
    queryKey: ['prices', driver, query],
    queryFn: () => unwrap(api.GET('/drivers/{driver}/price-comparison', { params: { path: { driver }, query } })),
    enabled: driver !== '',
    refetchInterval: (state) => (state.state.data?.refreshing ? 3000 : false),
    placeholderData: (previous) => previous,
  })

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value === '') {
      next.delete(key)
    } else {
      next.set(key, value)
    }
    setParams(next, { replace: true })
  }

  const gatewayTypes = [...new Map((comparison.data?.regions ?? []).flatMap((region) => region.offerings).map((offering) => [offering.instance_type, offering])).values()]
    .sort((a, b) => a.cpu - b.cpu || a.memory_gib - b.memory_gib)

  return (
    <div>
      <PageHeader
        title={t('nav.prices')}
        description={t('prices.describe')}
        actions={comparison.data && (
          <span className="flex items-center gap-2 text-xs text-ink-muted">
            {comparison.data.refreshing && <LoaderCircle size={14} className="animate-spin text-accent" />}
            {comparison.data.refreshing ? t('prices.refreshing') : t('prices.asOf', { time: formatTime(comparison.data.as_of) })}
          </span>
        )}
      />

      <Card className="mb-5">
        <div className="grid grid-cols-2 gap-4 md:flex md:flex-wrap md:items-end">
          {(drivers.data?.items.length ?? 0) > 1 && (
            <Field label={t('common.driver')}>
              <Select value={driver} onChange={(e) => setParam('driver', e.target.value)}>
                {drivers.data!.items.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
              </Select>
            </Field>
          )}
          <Field label={t('prices.level')}>
            <Select value={levels} onChange={(e) => setParam('levels', e.target.value === 'enterprise' ? '' : e.target.value)}>
              {familyLevels.map((level) => <option key={level} value={level}>{t(`enum.familyLevel.${level}`)}</option>)}
              <option value="all">{t('prices.allLevels')}</option>
            </Select>
          </Field>
          <Field label={t('prices.arch')}>
            <Select value={arch} onChange={(e) => setParam('arch', e.target.value)}>
              <option value="">{t('common.all')}</option>
              <option value="amd64">amd64</option>
              <option value="arm64">arm64</option>
            </Select>
          </Field>
          <Field label={t('prices.minCpu')}>
            <NumberInput className="w-24" value={minCpu === '' ? null : Number(minCpu)} nullable min={1} onChange={(value) => setParam('min_cpu', value === null ? '' : String(value))} />
          </Field>
          <Field label={t('prices.workers')}>
            <NumberInput className="w-24" value={workers} nullable min={0} onChange={setWorkers} />
          </Field>
          <div className="col-span-2 hidden h-9 w-px bg-line md:block" />
          <Field label={t('prices.gatewayType')}>
            <Select value={gatewayType} onChange={(e) => setGatewayType(e.target.value)}>
              <option value="">{t('prices.noGateway')}</option>
              {gatewayTypes.map((offering) => (
                <option key={offering.instance_type} value={offering.instance_type}>{offering.instance_type} · {offering.cpu}C {formatNumber(offering.memory_gib)}G · {t(`enum.familyLevel.${offering.family_level ?? 'unknown'}`)}</option>
              ))}
            </Select>
          </Field>
          {gatewayType !== '' && (
            <>
              <Field label={t('regions.period')}>
                <Select value={gatewayPeriod} onChange={(e) => setGatewayPeriod(Number(e.target.value) as PeriodMonths)}>
                  {periodValues.map((months) => <option key={months} value={months}>{t('regions.months', { count: months })}</option>)}
                </Select>
              </Field>
              <Field label={t('regions.bandwidth')}>
                <NumberInput className="w-24" value={gatewayBandwidth} nullable min={1} onChange={setGatewayBandwidth} />
              </Field>
            </>
          )}
        </div>
      </Card>

      <Loaded query={comparison}>
        {(data) => {
          const priced = data.regions.filter((region) => region.cheapest !== null)
          const best = priced[0]
          const bestEnabled = priced.find((region) => region.enabled)
          const maxVcpu = Math.max(0, ...priced.map((region) => region.cheapest!.price_per_vcpu_hour))

          const monthly = (region: RegionPrice) => {
            if (region.cheapest === null || workers === null) {
              return null
            }
            return region.cheapest.price_per_hour * hoursPerMonth * workers + (region.gateway?.monthly_renewal ?? 0)
          }

          if (data.regions.length === 0) {
            return <Card><Empty>{data.refreshing ? t('prices.refreshing') : t('common.noData')}</Empty></Card>
          }

          return (
            <div className="flex flex-col gap-5">
              <section className="grid grid-cols-1 overflow-hidden rounded-xl border border-line bg-surface sm:grid-cols-3">
                <div className="p-5">
                  <Stat
                    label={t('prices.cheapest')}
                    value={best ? best.region : '—'}
                    hint={best && `${formatMoney(best.cheapest!.price_per_vcpu_hour, best.cheapest!.currency, 4)} / vCPU·h · ${best.cheapest!.instance_type}`}
                  />
                </div>
                <div className="border-t border-line p-5 sm:border-t-0 sm:border-l">
                  <Stat
                    label={t('prices.cheapestEnabled')}
                    value={bestEnabled ? bestEnabled.region : '—'}
                    hint={bestEnabled && `${formatMoney(bestEnabled.cheapest!.price_per_vcpu_hour, bestEnabled.cheapest!.currency, 4)} / vCPU·h · ${bestEnabled.cheapest!.instance_type}`}
                  />
                </div>
                <div className="border-t border-line p-5 sm:border-t-0 sm:border-l">
                  <Stat
                    label={t('prices.saving', { count: workers ?? 0 })}
                    value={best && bestEnabled && best !== bestEnabled && workers !== null
                      ? formatMoney((bestEnabled.cheapest!.price_per_vcpu_hour - best.cheapest!.price_per_vcpu_hour) * best.cheapest!.cpu * hoursPerMonth * workers, best.cheapest!.currency)
                      : '—'}
                    hint={best ? t('prices.savingHint', { count: workers ?? 0, type: best.cheapest!.instance_type }) : undefined}
                  />
                </div>
              </section>

              <Card>
                <Table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>{t('common.region')}</th>
                      <th>{t('prices.instanceType')}</th>
                      <th>{t('prices.perVcpu')}</th>
                      <th>{t('prices.interruption')}</th>
                      {withGateway && <th>{t('prices.gatewayMonthly')}</th>}
                      <th>
                        {t('prices.perMonth')}
                        <div className="font-normal">{withGateway ? t('prices.monthlyWithGateway', { count: workers ?? 0 }) : t('prices.monthly', { count: workers ?? 0 })}</div>
                      </th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {data.regions.map((region, index) => {
                      const cheapest = region.cheapest
                      const open = expanded === region.region
                      return (
                        <Fragment key={region.region}>
                          <tr>
                            <td className="text-ink-muted">{cheapest ? index + 1 : ''}</td>
                            <td className="whitespace-nowrap">
                              <span className="font-medium">{region.region}</span>
                              {region.enabled && <span className="ml-2"><Badge tone="good">{t('prices.enabled')}</Badge></span>}
                              {region.offerings.length > 1 && (
                                <button type="button" className="block text-xs text-accent-strong hover:underline" onClick={() => setExpanded(open ? null : region.region)}>
                                  {open ? t('prices.hideTypes') : t('prices.allTypes', { count: region.offerings.length })}
                                </button>
                              )}
                            </td>
                            {cheapest === null ? (
                              <td colSpan={withGateway ? 5 : 4} className="max-w-0 text-xs text-ink-muted">
                                <div className="truncate" title={region.error}>{region.error === '' ? t('prices.noOffer') : <span className="text-status-critical">{region.error}</span>}</div>
                              </td>
                            ) : (
                              <>
                                <td className="whitespace-nowrap">
                                  <span className="font-mono text-xs">{cheapest.instance_type}</span>
                                  <div className="text-xs text-ink-muted">{cheapest.cpu}C {formatNumber(cheapest.memory_gib)}G · {cheapest.zone}</div>
                                  <div className="mt-1"><FamilyBadge machine={cheapest} /></div>
                                </td>
                                <td>
                                  <div className="flex items-center gap-2">
                                    <span className="w-20 shrink-0 font-medium">{formatMoney(cheapest.price_per_vcpu_hour, cheapest.currency, 4)}</span>
                                    <div className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-plane">
                                      <div className="grow-x h-full rounded-full bg-accent" style={{ width: `${maxVcpu > 0 ? (cheapest.price_per_vcpu_hour / maxVcpu) * 100 : 0}%` }} />
                                    </div>
                                  </div>
                                  <div className="text-xs text-ink-muted">{t('prices.spotHour', { price: formatMoney(cheapest.price_per_hour, cheapest.currency, 4) })}</div>
                                </td>
                                <td><InterruptionBadge rate={cheapest.interruption_rate} /></td>
                                {withGateway && (
                                  <td className="whitespace-nowrap">
                                    {region.gateway ? formatMoney(region.gateway.monthly_renewal, region.gateway.currency) : <span className="text-xs text-status-critical" title={region.gateway_error}>{t('prices.quoteFailed')}</span>}
                                  </td>
                                )}
                                <td className="whitespace-nowrap font-serif text-base font-medium">{formatMoney(monthly(region), cheapest.currency)}</td>
                              </>
                            )}
                            <td className="whitespace-nowrap text-right">
                              {!region.enabled && cheapest !== null && (
                                <Link to={`/regions?new=${encodeURIComponent(`${driver}/${region.region}`)}`} className="inline-flex rounded-lg px-2 py-1 text-sm font-medium text-accent-strong hover:bg-accent-soft">
                                  {t('prices.create')}
                                </Link>
                              )}
                            </td>
                          </tr>
                          {open && (
                            <tr>
                              <td />
                              <td colSpan={withGateway ? 7 : 6} className="bg-canvas">
                                <div className="flex flex-col gap-1 py-1">
                                  {region.offerings.map((offering) => (
                                    <div key={offering.instance_type} className="fresh-in flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                                      <span className="w-40 font-mono">{offering.instance_type}</span>
                                      <span className="w-24 text-ink-muted">{offering.cpu}C {formatNumber(offering.memory_gib)}G {offering.arch}</span>
                                      <span className="w-28 text-ink-muted">{offering.zone}</span>
                                      <span className="w-40"><FamilyBadge machine={offering} /></span>
                                      <span className="w-28">{formatMoney(offering.price_per_vcpu_hour, offering.currency, 4)} / vCPU·h</span>
                                      <span className="w-28">{formatMoney(offering.price_per_gib_hour, offering.currency, 4)} / GiB·h</span>
                                      <span className="w-24">{formatMoney(offering.price_per_hour, offering.currency, 4)}/h</span>
                                      <InterruptionBadge rate={offering.interruption_rate} />
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </Table>
                {withGateway && <p className="mt-3 text-xs text-ink-muted">{t('prices.trafficNote')}</p>}
              </Card>
            </div>
          )
        }}
      </Loaded>
    </div>
  )
}
