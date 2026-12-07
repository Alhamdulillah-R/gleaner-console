import { createHashRouter, Navigate, RouterProvider } from 'react-router'
import { ConnectPage } from '../pages/connect/ConnectPage'
import { CostPage } from '../pages/cost/CostPage'
import { EventsPage } from '../pages/events/EventsPage'
import { GatewaysPage } from '../pages/gateways/GatewaysPage'
import { InstancesPage } from '../pages/instances/InstancesPage'
import { OverviewPage } from '../pages/overview/OverviewPage'
import { PlacementPage } from '../pages/placement/PlacementPage'
import { SettingsPage } from '../pages/settings/SettingsPage'
import { WorkloadsPage } from '../pages/workloads/WorkloadsPage'
import { Layout } from './Layout'
import { useSessionControl } from './session'

// hash 路由, 打包后放在任意静态服务器上都不用配回退规则
const router = createHashRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <OverviewPage /> },
      { path: 'gateways', element: <GatewaysPage /> },
      { path: 'gateways/:id', element: <GatewaysPage /> },
      { path: 'instances', element: <InstancesPage /> },
      { path: 'workloads', element: <WorkloadsPage /> },
      { path: 'placement', element: <PlacementPage /> },
      { path: 'events', element: <EventsPage /> },
      { path: 'cost', element: <CostPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])

export function App() {
  const { session } = useSessionControl()
  if (session === null) {
    return <ConnectPage />
  }
  return <RouterProvider router={router} />
}
