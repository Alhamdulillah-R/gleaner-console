import { useQuery } from '@tanstack/react-query'
import { unwrap } from '../../api/client'
import { useApi } from '../../app/session'

/**
 * gateway 可选机型: 不套 worker 的选机规则, 只列 2 到 8 核的 amd64, 查价未完时轮询。
 */
export function useGatewayTypes(driver: string, region: string, enabled: boolean) {
  const api = useApi()

  const offerings = useQuery({
    queryKey: ['offerings', 'gateway', driver, region],
    queryFn: () => unwrap(api.GET('/drivers/{driver}/regions/{region}/offerings', {
      params: {
        path: { driver, region },
        query: { family_levels: '', arch: 'amd64', min_cpu: 2, max_cpu: 8, max_interruption_rate: '' },
      },
    })),
    enabled,
    refetchInterval: (query) => (query.state.data?.refreshing ? 3000 : false),
  })

  // 同一机型多个可用区各一行, 按机型去重, 按核数和内存排
  const byType = new Map<string, NonNullable<typeof offerings.data>['items'][number]>()
  for (const offering of offerings.data?.items ?? []) {
    byType.set(offering.instance_type, offering)
  }
  const types = [...byType.values()].sort((a, b) => a.cpu - b.cpu || a.memory_gib - b.memory_gib || a.instance_type.localeCompare(b.instance_type))

  return { offerings, types }
}
