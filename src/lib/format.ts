import i18n from '../i18n'

// 未知值统一显示成破折号, 不显示 0
export const dash = '—'

function locale(): string {
  return i18n.language === 'zh' ? 'zh-CN' : 'en-US'
}

/**
 * 把 RFC 3339 时间按浏览器时区显示到秒。
 */
export function formatTime(value: string | null | undefined): string {
  if (!value) {
    return dash
  }

  return new Date(value).toLocaleString(locale(), {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

export function formatClock(value: string | null | undefined): string {
  if (!value) {
    return dash
  }
  return new Date(value).toLocaleTimeString(locale(), { hour12: false })
}

export function formatNumber(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined) {
    return dash
  }

  return value.toLocaleString(locale(), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

/**
 * 金额按 currency 字段显示, 小额单价保留 4 位。
 */
export function formatMoney(value: number | null | undefined, currency: string, digits = 2): string {
  if (value === null || value === undefined) {
    return dash
  }

  return value.toLocaleString(locale(), {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

export function formatPercent(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined) {
    return dash
  }
  return (value * 100).toFixed(digits) + '%'
}

/**
 * 秒数显示成 1h 2m / 3m 4s / 5.2s。
 */
export function formatSeconds(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return dash
  }

  if (value < 60) {
    return `${value.toFixed(1)}s`
  }

  const total = Math.round(value)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  if (hours > 0) {
    return `${hours}h ${minutes}m`
  }
  return `${minutes}m ${seconds}s`
}

/**
 * 从某个时间点到现在过了多久。
 */
export function formatSince(value: string | null | undefined, now: number): string {
  if (!value) {
    return dash
  }
  return formatSeconds(Math.max(0, (now - Date.parse(value)) / 1000))
}

/**
 * 本地日期 YYYY-MM-DD, 用于按天分组和日期输入框。
 */
export function localDay(time: number | string): string {
  const date = new Date(time)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/**
 * 字节数按 KiB / MiB / GiB 显示。
 */
export function formatBytes(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return dash
  }

  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
  let size = value
  let unit = 0
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024
    unit += 1
  }
  return `${formatNumber(size, unit === 0 ? 0 : 1)} ${units[unit]}`
}
