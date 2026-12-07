import { useTranslation } from 'react-i18next'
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
