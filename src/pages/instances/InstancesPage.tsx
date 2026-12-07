import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { unwrap, type Schemas } from '../../api/client'
import { instanceStateValues } from '../../api/schema'
import { useApi } from '../../app/session'
import { Card, Field, Loaded, PageHeader, Select } from '../../components/ui'
import { InstanceTable } from './InstanceTable'

/**
 * 实例页: 按地域、workload、状态筛选, 筛选条件放在 URL 里。
 */
export function InstancesPage() {
  const { t } = useTranslation()
  const api = useApi()
  const [params, setParams] = useSearchParams()

  const region = params.get('region') ?? ''
  const workload = params.get('workload') ?? ''
  const state = params.get('state') ?? ''

  const filter = {
    region: region === '' ? undefined : region,
    workload: workload === '' ? undefined : workload,
    state: state === '' ? undefined : state as Schemas['InstanceState'],
  }

  const instances = useQuery({
    queryKey: ['instances', filter],
    queryFn: () => unwrap(api.GET('/instances', { params: { query: filter } })),
  })
  const drivers = useQuery({
    queryKey: ['drivers'],
    queryFn: () => unwrap(api.GET('/drivers')),
  })
  const workloads = useQuery({
    queryKey: ['workloads'],
    queryFn: () => unwrap(api.GET('/workloads')),
  })

  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value === '') {
      next.delete(key)
    } else {
      next.set(key, value)
    }
    setParams(next, { replace: true })
  }

  const regions = [...new Set((drivers.data?.items ?? []).flatMap((driver) => driver.regions))].sort()

  return (
    <div>
      <PageHeader title={t('nav.instances')} />
      <Card>
        <div className="mb-4 flex flex-wrap gap-3">
          <Field label={t('common.region')}>
            <Select value={region} onChange={(e) => setFilter('region', e.target.value)}>
              <option value="">{t('common.all')}</option>
              {regions.map((item) => <option key={item} value={item}>{item}</option>)}
            </Select>
          </Field>
          <Field label={t('instances.workload')}>
            <Select value={workload} onChange={(e) => setFilter('workload', e.target.value)}>
              <option value="">{t('common.all')}</option>
              {(workloads.data?.items ?? []).map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
            </Select>
          </Field>
          <Field label={t('common.status')} hint={t('instances.terminatedHint')}>
            <Select value={state} onChange={(e) => setFilter('state', e.target.value)}>
              <option value="">{t('instances.active')}</option>
              {instanceStateValues.map((item) => <option key={item} value={item}>{t(`enum.instanceState.${item}`)}</option>)}
            </Select>
          </Field>
        </div>
        <Loaded query={instances}>
          {(data) => <InstanceTable items={data.items} />}
        </Loaded>
      </Card>
    </div>
  )
}
