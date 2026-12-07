import { useTranslation } from 'react-i18next'
import { formatPercent } from '../lib/format'
import { Badge, type Tone } from './ui'

const stateTone: Record<string, Tone> = {
  launching: 'neutral',
  registering: 'neutral',
  ready: 'good',
  draining: 'warning',
  terminated: 'muted',
  online: 'good',
  lost: 'critical',
  provisioning: 'neutral',
  info: 'neutral',
  warning: 'warning',
  critical: 'critical',
  measured: 'good',
  benchmarking: 'neutral',
  unmeasured: 'muted',
  excluded: 'serious',
}

/**
 * 枚举值的徽标, 契约以后新增的值按原文显示。
 */
export function EnumBadge({ group, value }: { group: 'instanceState' | 'gatewayStatus' | 'severity' | 'candidateStatus'; value: string }) {
  const { t } = useTranslation()
  return <Badge tone={stateTone[value] ?? 'muted'}>{t(`enum.${group}.${value}`, { defaultValue: value })}</Badge>
}

/**
 * spot 中断率徽标; 云厂商给 1.0 表示 10% 以上, 不是 100%。
 */
export function InterruptionBadge({ rate }: { rate: number | null }) {
  if (rate === null) {
    return <span className="text-ink-muted">—</span>
  }
  if (rate >= 1) {
    return <Badge tone="critical">≥10%</Badge>
  }

  let tone: Tone = 'good'
  if (rate >= 0.1) {
    tone = 'critical'
  } else if (rate >= 0.05) {
    tone = 'warning'
  }
  return <Badge tone={tone}>{formatPercent(rate, 1)}</Badge>
}
