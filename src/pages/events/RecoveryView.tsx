import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { unwrap, type Schemas } from '../../api/client'
import type { FleetEvent } from '../../api/events'
import { useApi } from '../../app/session'
import { SimpleBarChart } from '../../components/charts'
import { Card, Empty, Loaded, Select, Stat, Table } from '../../components/ui'
import { formatClock, formatNumber, formatSeconds, formatTime, localDay } from '../../lib/format'
import { seriesColors } from '../../lib/palette'

type RecoveryRow = { event: FleetEvent; recovery: Schemas['Recovery'] }

function isRecovery(data: FleetEvent['data']): data is Schemas['Recovery'] {
  return typeof data === 'object' && data !== null && 'recovery_seconds' in data && 'notice_at' in data
}

/**
 * 取 n 分位, 最近秩法, values 已排序。
 */
function percentile(values: number[], p: number): number | null {
  if (values.length === 0) {
    return null
  }
  const rank = Math.ceil((p / 100) * values.length)
  return values[Math.min(values.length, Math.max(rank, 1)) - 1]
}

function secondsBetween(from: string, to: string | null | undefined): number | null {
  if (!to) {
    return null
  }
  return (Date.parse(to) - Date.parse(from)) / 1000
}

/**
 * 回收恢复视图: 每天回收次数、恢复耗时分布、每次失败请求数, 这是 spot 稳定性的主要证据。
 */
export function RecoveryView() {
  const { t } = useTranslation()
  const api = useApi()
  const [days, setDays] = useState(30)

  const recoveries = useQuery({
    queryKey: ['events', 'recoveries', days],
    queryFn: async () => {
      const from = Date.now() - days * 86400 * 1000
      const since = new Date(from).toISOString()
      const rows: RecoveryRow[] = []
      let before: string | undefined

      // 新的在前, 翻到没有下一页为止
      while (true) {
        const page = await unwrap(api.GET('/events', { params: { query: { type: 'recovery.completed', since, limit: 500, before } } }))
        for (const event of page.items) {
          if (isRecovery(event.data)) {
            rows.push({ event, recovery: event.data })
          }
        }
        if (!page.next_before) {
          break
        }
        before = page.next_before
      }
      return { from, rows }
    },
  })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Select value={days} onChange={(e) => setDays(Number(e.target.value))}>
          {[7, 30, 90].map((value) => <option key={value} value={value}>{t('common.lastDays', { count: value })}</option>)}
        </Select>
      </div>

      <Loaded query={recoveries}>
        {({ from, rows }) => {
          const seconds = rows.map((row) => row.recovery.recovery_seconds).sort((a, b) => a - b)

          // failed_requests 为 null 表示不知道, 合计时跳过, 不当 0
          const failed = rows.flatMap((row) => (row.recovery.failed_requests === null ? [] : [row.recovery.failed_requests]))
          const totalFailed = failed.length === 0 ? null : failed.reduce((sum, value) => sum + value, 0)

          const perDay = new Map<string, { count: number; failed: number }>()
          for (let time = from; time <= Date.now(); time += 86400 * 1000) {
            perDay.set(localDay(time), { count: 0, failed: 0 })
          }
          for (const row of rows) {
            const day = localDay(row.recovery.notice_at)
            const bucket = perDay.get(day) ?? { count: 0, failed: 0 }
            bucket.count += 1
            if (row.recovery.failed_requests !== null) {
              bucket.failed += row.recovery.failed_requests
            }
            perDay.set(day, bucket)
          }
          const dayRows = [...perDay.entries()].sort(([a], [b]) => a.localeCompare(b))

          const buckets = [
            { label: '<30s', max: 30 },
            { label: '30s–1m', max: 60 },
            { label: '1–2m', max: 120 },
            { label: '2–5m', max: 300 },
            { label: '5–10m', max: 600 },
            { label: '≥10m', max: Infinity },
          ]
          const histogram = buckets.map((bucket, index) => {
            const min = index === 0 ? -Infinity : buckets[index - 1].max
            return { label: bucket.label, value: seconds.filter((value) => value >= min && value < bucket.max).length }
          })

          return (
            <>
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
                <Card><Stat label={t('recovery.count')} value={formatNumber(rows.length)} /></Card>
                <Card><Stat label={t('recovery.p50')} value={formatSeconds(percentile(seconds, 50))} /></Card>
                <Card><Stat label={t('recovery.p95')} value={formatSeconds(percentile(seconds, 95))} /></Card>
                <Card><Stat label={t('recovery.max')} value={formatSeconds(seconds.length === 0 ? null : seconds[seconds.length - 1])} /></Card>
                <Card>
                  <Stat
                    label={t('recovery.failedTotal')}
                    value={formatNumber(totalFailed)}
                    hint={totalFailed === null ? t('recovery.failedUnknown') : t('recovery.failedAvg', { value: formatNumber(totalFailed / failed.length, 1), known: failed.length, count: rows.length })}
                  />
                </Card>
              </div>

              <div className="grid gap-4 lg:grid-cols-3">
                <Card title={t('recovery.perDay')}>
                  <SimpleBarChart
                    rows={dayRows.map(([day, bucket]) => ({ label: day.slice(5), value: bucket.count }))}
                    name={t('recovery.count')}
                    integer
                    format={(value) => formatNumber(value)}
                  />
                </Card>
                <Card title={t('recovery.distribution')}>
                  <SimpleBarChart rows={histogram} name={t('recovery.count')} integer format={(value) => formatNumber(value)} />
                </Card>
                <Card title={t('recovery.failedPerDay')}>
                  {totalFailed === null ? <Empty>{t('recovery.failedUnknown')}</Empty> : <SimpleBarChart
                    rows={dayRows.map(([day, bucket]) => ({ label: day.slice(5), value: bucket.failed }))}
                    name={t('recovery.failed')}
                    integer
                    color={seriesColors[1]}
                    format={(value) => formatNumber(value)}
                  />}
                </Card>
              </div>

              <Card title={t('recovery.list')}>
                {rows.length === 0 ? <Empty>{t('recovery.empty')}</Empty> : (
                  <Table>
                    <thead>
                      <tr>
                        <th>{t('recovery.notice')}</th>
                        <th>{t('recovery.drained')}</th>
                        <th>{t('recovery.ready')}</th>
                        <th>{t('recovery.total')}</th>
                        <th>{t('recovery.failed')}</th>
                        <th>{t('recovery.instances')}</th>
                        <th>{t('common.region')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map(({ event, recovery }) => {
                        const drained = secondsBetween(recovery.notice_at, recovery.drained_at)
                        const ready = secondsBetween(recovery.notice_at, recovery.replacement_ready_at)
                        return (
                          <tr key={event.id}>
                            <td className="whitespace-nowrap">{formatTime(recovery.notice_at)}</td>
                            <td className="whitespace-nowrap">
                              {formatClock(recovery.drained_at)}
                              {drained !== null && <span className="ml-1 text-xs text-ink-muted">+{formatSeconds(drained)}</span>}
                            </td>
                            <td className="whitespace-nowrap">
                              {formatClock(recovery.replacement_ready_at)}
                              {ready !== null && <span className="ml-1 text-xs text-ink-muted">+{formatSeconds(ready)}</span>}
                            </td>
                            <td className="font-semibold">{formatSeconds(recovery.recovery_seconds)}</td>
                            <td>{formatNumber(recovery.failed_requests)}</td>
                            <td className="font-mono text-xs">
                              {recovery.reclaimed_instance_id}
                              <span className="text-ink-muted"> → </span>
                              {recovery.replacement_instance_id ?? '—'}
                            </td>
                            <td>{event.region ?? '—'}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </Table>
                )}
              </Card>
            </>
          )
        }}
      </Loaded>
    </div>
  )
}
