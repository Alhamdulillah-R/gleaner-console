import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useFleetEvents, useSession } from './session'

/**
 * LiveSync 按事件类型让受影响的查询失效, 各页面因此自动刷新。
 */
export function LiveSync() {
  const queryClient = useQueryClient()
  const { hub } = useSession()

  useFleetEvents((event) => {
    const group = event.type.split('.')[0]
    const keys: string[] = ['events']

    switch (group) {
      case 'instance':
        keys.push('overview', 'instances', 'gateways', 'workloads', 'placement', 'deploys')
        break
      case 'recovery':
        keys.push('overview', 'instances', 'workloads')
        break
      case 'gateway':
        keys.push('overview', 'gateways', 'regions')
        break
      case 'region':
      case 'image':
        keys.push('overview', 'regions', 'settings')
        break
      case 'plan':
        keys.push('overview', 'placement')
        break
      case 'budget':
        keys.push('overview', 'cost')
        break
      case 'settings':
        keys.push('settings', 'placement', 'workloads', 'overview')
        break
      case 'rollout':
      case 'deploy':
        keys.push('instances', 'workloads', 'overview', 'deploys')
        break
      case 'artifact':
        keys.push('artifacts', 'workloads')
        break
      case 'control':
        keys.push('control', 'overview')
        break
    }

    for (const key of keys) {
      queryClient.invalidateQueries({ queryKey: [key] })
    }
  })

  // 断线重开后中间的事件可能漏了, 全部重新拉一遍
  useEffect(() => hub.subscribeReopen(() => queryClient.invalidateQueries()), [hub, queryClient])

  return null
}
