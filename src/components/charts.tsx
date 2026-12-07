import { useTranslation } from 'react-i18next'
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Schemas } from '../api/client'
import { baseLine, gridLine, inkMuted, seriesColors, surface } from '../lib/palette'
import { Empty } from './ui'

// openapi-fetch 把 points 的二元组推成了普通数组, 这里按它的形状收
type MetricData = Pick<Schemas['MetricSeries'], 'name'> & {
  series: { labels: Record<string, string>; points: (number | null)[][] }[]
}

const axisTick = { fill: inkMuted, fontSize: 11 }

const tooltipStyle = {
  contentStyle: {
    background: surface,
    border: `1px solid ${gridLine}`,
    borderRadius: 10,
    boxShadow: '0 8px 24px -8px rgba(20, 20, 19, 0.18)',
    fontSize: 12,
  },
  labelStyle: { color: inkMuted, marginBottom: 4 },
}

function seriesName(labels: Record<string, string>, fallbackName: string): string {
  const values = Object.values(labels)
  if (values.length === 0) {
    return fallbackName
  }
  return values.join(' / ')
}

/**
 * 画 /metrics 返回的时间序列, 每组一条线。
 */
export function MetricChart({ metric, height = 220, format, integer = false }: { metric: MetricData; height?: number; format: (value: number) => string; integer?: boolean }) {
  const { t } = useTranslation()

  // 分类色只有 8 个, 超出的组不画, 在图下注明
  const shown = metric.series.slice(0, seriesColors.length)
  const hidden = metric.series.length - shown.length
  const names = shown.map((series) => seriesName(series.labels, t(`enum.metric.${metric.name}`, { defaultValue: metric.name })))

  const byTime = new Map<number, Record<string, number | null>>()
  shown.forEach((series, index) => {
    for (const point of series.points) {
      const time = point[0] as number
      const value = point[1]
      let row = byTime.get(time)
      if (row === undefined) {
        row = { time }
        byTime.set(time, row)
      }
      row[`s${index}`] = value
    }
  })
  const rows = [...byTime.values()].sort((a, b) => (a.time as number) - (b.time as number))

  if (rows.length === 0) {
    return <Empty>{t('common.noData')}</Empty>
  }

  const spanSeconds = (rows[rows.length - 1].time as number) - (rows[0].time as number)
  const tickTime = (time: number) => {
    const date = new Date(time * 1000)
    if (spanSeconds > 2 * 86400) {
      return date.toLocaleDateString(undefined, { month: '2-digit', day: '2-digit' })
    }
    return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false })
  }

  return (
    <div>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={gridLine} vertical={false} />
          <XAxis dataKey="time" type="number" domain={['dataMin', 'dataMax']} scale="time" tickFormatter={tickTime} tick={axisTick} stroke={baseLine} />
          <YAxis tick={axisTick} stroke={baseLine} width={56} tickFormatter={(value: number) => format(value)} allowDecimals={!integer} />
          <Tooltip
            {...tooltipStyle}
            cursor={{ stroke: baseLine }}
            labelFormatter={(time) => new Date(Number(time) * 1000).toLocaleString(undefined, { hour12: false })}
            formatter={(value) => (typeof value === 'number' ? format(value) : '—')}
          />
          {shown.length > 1 && <Legend iconType="plainline" wrapperStyle={{ fontSize: 12 }} />}
          {shown.map((_, index) => (
            <Line
              key={index}
              dataKey={`s${index}`}
              name={names[index]}
              stroke={seriesColors[index]}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, stroke: surface, strokeWidth: 2 }}
              connectNulls={false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
      {hidden > 0 && <div className="mt-1 text-xs text-ink-muted">{t('common.seriesHidden', { count: hidden })}</div>}
    </div>
  )
}

/**
 * 单系列柱状图, rows 里的 label 作横轴。
 */
export function SimpleBarChart({ rows, name, height = 220, format, integer = false, color = seriesColors[0] }: {
  rows: { label: string; value: number }[]
  name: string
  height?: number
  integer?: boolean
  format: (value: number) => string
  color?: string
}) {
  const { t } = useTranslation()
  if (rows.length === 0) {
    return <Empty>{t('common.noData')}</Empty>
  }

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={gridLine} vertical={false} />
        <XAxis dataKey="label" tick={axisTick} stroke={baseLine} interval="preserveStartEnd" />
        <YAxis tick={axisTick} stroke={baseLine} width={56} tickFormatter={(value: number) => format(value)} allowDecimals={!integer} />
        <Tooltip {...tooltipStyle} formatter={(value) => (typeof value === 'number' ? format(value) : '—')} cursor={{ fill: gridLine, opacity: 0.5 }} />
        <Bar dataKey="value" name={name} fill={color} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  )
}
