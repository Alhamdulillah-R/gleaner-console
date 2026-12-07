import { useTranslation } from 'react-i18next'
import type { Schemas } from '../../api/client'
import { Badge, Empty, Table } from '../../components/ui'
import { formatMoney, formatTime } from '../../lib/format'

/**
 * 放置方案表: 每行一个 (workload, 副本, 地域, 机型), 当前数对期望数。
 */
export function PlanTable({ plan }: { plan: Schemas['Plan'] }) {
  const { t } = useTranslation()

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <span className="font-semibold">{formatMoney(plan.cost_per_hour, plan.currency, 4)}/h</span>
        {plan.feasible === false && <Badge tone="critical">{t('placement.infeasible')}</Badge>}
        {plan.infeasible_reason && <span className="text-ink-secondary">{plan.infeasible_reason}</span>}
        <span className="ml-auto text-xs text-ink-muted">
          {t('placement.generatedAt', { time: formatTime(plan.generated_at), version: plan.settings_version })}
        </span>
      </div>
      {plan.items.length === 0 ? <Empty>{t('placement.emptyPlan')}</Empty> : (
        <Table>
          <thead>
            <tr>
              <th>{t('instances.workload')}</th>
              <th>{t('workloads.replica')}</th>
              <th>{t('common.region')}</th>
              <th>{t('instances.type')}</th>
              <th>{t('placement.slotsEach')}</th>
              <th>{t('placement.current')}</th>
              <th>{t('placement.desired')}</th>
              <th>{t('placement.costPerHour')}</th>
            </tr>
          </thead>
          <tbody>
            {plan.items.map((item) => {
              const delta = item.desired_count - item.current_count
              return (
                <tr key={`${item.workload}-${item.replica}-${item.driver}-${item.region}-${item.instance_type}`}>
                  <td>{item.workload}</td>
                  <td className="font-semibold">{item.replica}</td>
                  <td>{item.driver}/{item.region}</td>
                  <td>{item.instance_type}</td>
                  <td>{item.slots}</td>
                  <td>{item.current_count}</td>
                  <td>
                    {item.desired_count}
                    {delta !== 0 && <span className="ml-1 text-xs text-ink-secondary">({delta > 0 ? '+' : ''}{delta})</span>}
                  </td>
                  <td>{formatMoney(item.cost_per_hour, plan.currency, 4)}</td>
                </tr>
              )
            })}
          </tbody>
        </Table>
      )}
    </div>
  )
}
