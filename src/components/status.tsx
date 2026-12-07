import { useTranslation } from 'react-i18next'
import type { Schemas } from '../api/client'
import { formatPercent } from '../lib/format'
import { Badge, type Tone } from './ui'

const stateTone: Record<string, Tone> = {
  launching: 'neutral',
  registering: 'neutral',
  ready: 'good',
  updating: 'neutral',
  draining: 'warning',
  terminated: 'muted',
  online: 'good',
  lost: 'critical',
  provisioning: 'neutral',
  pending: 'neutral',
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

type MachineClass = Schemas['MachineClass']

// 和契约 MachineClass.family_level 的取值一致
export const familyLevels: NonNullable<MachineClass['family_level']>[] = ['enterprise', 'entry', 'credit_entry']

/**
 * 机型级别徽标: 规格族加级别, 突发型带基准 CPU。
 */
export function FamilyBadge({ machine }: { machine: MachineClass }) {
  const { t } = useTranslation()
  const tone: Record<string, Tone> = { enterprise: 'good', entry: 'muted', credit_entry: 'warning' }

  let label = t('enum.familyLevel.unknown')
  if (machine.family_level !== null) {
    label = t(`enum.familyLevel.${machine.family_level}`)
  }
  if (machine.baseline_cpu_percent !== null) {
    label += ` · ${t('prices.baseline', { percent: machine.baseline_cpu_percent })}`
  }

  return (
    <span className="inline-flex items-center gap-1.5">
      <Badge tone={machine.family_level === null ? 'muted' : tone[machine.family_level]}>{label}</Badge>
      <span className="font-mono text-xs text-ink-muted">{machine.family}</span>
    </span>
  )
}
