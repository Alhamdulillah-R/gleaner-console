import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react'
import { createHashRouter, Navigate, RouterProvider } from 'react-router'
import { ConnectPage } from '../pages/connect/ConnectPage'
import { Layout } from './Layout'
import { useSessionControl } from './session'

// 各页面按需加载, 首屏只拉外框和当前页
const OverviewPage = lazy(() => import('../pages/overview/OverviewPage').then((m) => ({ default: m.OverviewPage })))
const GatewaysPage = lazy(() => import('../pages/gateways/GatewaysPage').then((m) => ({ default: m.GatewaysPage })))
const PricesPage = lazy(() => import('../pages/prices/PricesPage').then((m) => ({ default: m.PricesPage })))
const RegionsPage = lazy(() => import('../pages/regions/RegionsPage').then((m) => ({ default: m.RegionsPage })))
const InstancesPage = lazy(() => import('../pages/instances/InstancesPage').then((m) => ({ default: m.InstancesPage })))
const WorkloadsPage = lazy(() => import('../pages/workloads/WorkloadsPage').then((m) => ({ default: m.WorkloadsPage })))
const PlacementPage = lazy(() => import('../pages/placement/PlacementPage').then((m) => ({ default: m.PlacementPage })))
const EventsPage = lazy(() => import('../pages/events/EventsPage').then((m) => ({ default: m.EventsPage })))
const CostPage = lazy(() => import('../pages/cost/CostPage').then((m) => ({ default: m.CostPage })))
const SettingsPage = lazy(() => import('../pages/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })))

function page(Page: LazyExoticComponent<ComponentType>) {
  return (
    <Suspense fallback={null}>
      <Page />
    </Suspense>
  )
}

// hash 路由, 打包后放在任意静态服务器上都不用配回退规则
const router = createHashRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: page(OverviewPage) },
      { path: 'gateways', element: page(GatewaysPage) },
      { path: 'gateways/:id', element: page(GatewaysPage) },
      { path: 'regions', element: page(RegionsPage) },
      { path: 'prices', element: page(PricesPage) },
      { path: 'instances', element: page(InstancesPage) },
      { path: 'workloads', element: page(WorkloadsPage) },
      { path: 'placement', element: page(PlacementPage) },
      { path: 'events', element: page(EventsPage) },
      { path: 'cost', element: page(CostPage) },
      { path: 'settings', element: page(SettingsPage) },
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
