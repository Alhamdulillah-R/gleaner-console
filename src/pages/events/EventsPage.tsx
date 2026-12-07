import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'
import { useTranslation } from 'react-i18next'
import { unwrap } from '../../api/client'
import { eventTypeValues } from '../../api/schema'
import { useApi } from '../../app/session'
import { EnumBadge } from '../../components/status'
import { Button, Card, Empty, Field, Input, Loaded, PageHeader, Select } from '../../components/ui'
import { formatSeconds, formatTime } from '../../lib/format'
import { RecoveryView } from './RecoveryView'

/**
 * 事件页: 默认是回收恢复视图, 另一个标签是可筛选的时间线。
 */
export function EventsPage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'timeline' ? 'timeline' : 'recoveries'

  return (
    <div>
      <PageHeader title={t('nav.events')} />
      <div className="mb-4 flex gap-1 border-b border-line">
        {(['recoveries', 'timeline'] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setParams({ view: item }, { replace: true })}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${item === view ? 'border-series-1 font-medium text-ink' : 'border-transparent text-ink-secondary hover:text-ink'}`}
          >
            {t(`events.view.${item}`)}
          </button>
        ))}
      </div>
      {view === 'recoveries' ? <RecoveryView /> : <Timeline />}
    </div>
  )
}

function Timeline() {
  const { t } = useTranslation()
  const api = useApi()
  const [params, setParams] = useSearchParams()

  const type = params.get('type') ?? ''
  const region = params.get('region') ?? ''
  const instanceId = params.get('instance_id') ?? ''

  const filter = {
    type: type === '' ? undefined : type,
    region: region === '' ? undefined : region,
    instance_id: instanceId === '' ? undefined : instanceId,
  }

  const events = useInfiniteQuery({
    queryKey: ['events', 'timeline', filter],
    queryFn: ({ pageParam }) => unwrap(api.GET('/events', { params: { query: { ...filter, before: pageParam, limit: 100 } } })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.next_before ?? undefined,
  })
  const drivers = useQuery({
    queryKey: ['drivers'],
    queryFn: () => unwrap(api.GET('/drivers')),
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
  const groups = [...new Set(eventTypeValues.map((value) => value.split('.')[0]))]

  return (
    <Card>
      <div className="mb-4 grid grid-cols-1 gap-3 sm:flex sm:flex-wrap">
        <Field label={t('events.type')}>
          <Select value={type} onChange={(e) => setFilter('type', e.target.value)}>
            <option value="">{t('common.all')}</option>
            {groups.map((group) => {
              const members = eventTypeValues.filter((value) => value.startsWith(`${group}.`))
              return (
                <optgroup key={group} label={group}>
                  {members.length > 1 && <option value={members.join(',')}>{group}.*</option>}
                  {members.map((value) => <option key={value} value={value}>{value}</option>)}
                </optgroup>
              )
            })}
          </Select>
        </Field>
        <Field label={t('common.region')}>
          <Select value={region} onChange={(e) => setFilter('region', e.target.value)}>
            <option value="">{t('common.all')}</option>
            {regions.map((item) => <option key={item} value={item}>{item}</option>)}
          </Select>
        </Field>
        <Field label={t('events.instance')}>
          <Input defaultValue={instanceId} onBlur={(e) => setFilter('instance_id', e.target.value.trim())} onKeyDown={(e) => { if (e.key === 'Enter') { setFilter('instance_id', e.currentTarget.value.trim()) } }} />
        </Field>
      </div>

      <Loaded query={events}>
        {(data) => {
          const items = data.pages.flatMap((page) => page.items)
          if (items.length === 0) {
            return <Empty>{t('events.empty')}</Empty>
          }
          return (
            <>
              <ol className="flex flex-col divide-y divide-line">
                {items.map((event) => {
                  const recovery = event.type === 'recovery.completed' && typeof event.data === 'object' && 'recovery_seconds' in event.data ? event.data : null
                  return (
                    <li key={event.id} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-start sm:gap-3">
                      <span className="shrink-0 text-xs text-ink-muted tabular-nums sm:w-40 sm:pt-0.5">{formatTime(event.at)}</span>
                      <span className="shrink-0"><EnumBadge group="severity" value={event.severity} /></span>
                      <div className="min-w-0 text-sm">
                        <div>
                          <span className="font-mono text-xs text-ink-secondary">{event.type}</span>
                          <span className="ml-2">{event.message}</span>
                        </div>
                        <div className="text-xs text-ink-muted">
                          {[event.region, event.workload, event.instance_id, event.gateway_id].filter(Boolean).join(' · ')}
                          {recovery && ` · ${t('recovery.total')} ${formatSeconds(recovery.recovery_seconds)}`}
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ol>
              {events.hasNextPage && (
                <div className="mt-3 text-center">
                  <Button disabled={events.isFetchingNextPage} onClick={() => events.fetchNextPage()}>{t('common.loadMore')}</Button>
                </div>
              )}
            </>
          )
        }}
      </Loaded>
    </Card>
  )
}
