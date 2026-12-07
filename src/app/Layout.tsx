import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { useTranslation } from 'react-i18next'
import { Activity, Coins, Cpu, Globe, Layers, LayoutGrid, Map, Menu, Network, Scale, ShieldAlert, SlidersHorizontal, X } from 'lucide-react'
import { setLanguage } from '../i18n'
import { Badge, Button, Mark } from '../components/ui'
import { ControlPanel, PauseBanner } from './Control'
import { LiveSync } from './LiveSync'
import { useSession, useStreamStatus } from './session'

const navItems = [
  { to: '/', key: 'overview', icon: LayoutGrid },
  { to: '/prices', key: 'prices', icon: Scale },
  { to: '/regions', key: 'regions', icon: Globe },
  { to: '/gateways', key: 'gateways', icon: Network },
  { to: '/instances', key: 'instances', icon: Cpu },
  { to: '/workloads', key: 'workloads', icon: Layers },
  { to: '/placement', key: 'placement', icon: Map },
  { to: '/events', key: 'events', icon: Activity },
  { to: '/cost', key: 'cost', icon: Coins },
  { to: '/settings', key: 'settings', icon: SlidersHorizontal },
]

/**
 * Layout 是连接后的外框: 导航、实时连接状态、暂停横幅和紧急操作。
 */
export function Layout() {
  const { t, i18n } = useTranslation()
  const { connection, disconnect } = useSession()
  const stream = useStreamStatus()
  const [menuOpen, setMenuOpen] = useState(false)
  const [controlOpen, setControlOpen] = useState(false)
  const location = useLocation()

  const streamTone = { open: 'good', connecting: 'warning', closed: 'critical' } as const

  return (
    <div className="flex min-h-full">
      <LiveSync />

      <aside className={`${menuOpen ? 'slide-in fixed inset-0 z-40 flex' : 'hidden'} w-full flex-col bg-canvas md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:border-r md:border-line`}>
        <div className="flex items-center justify-between px-5 pt-6 pb-5">
          <div className="flex items-center gap-2.5">
            <Mark className="h-7 w-7" />
            <span className="font-serif text-xl font-medium tracking-[-0.01em]">Gleaner</span>
          </div>
          <Button variant="ghost" className="md:hidden" onClick={() => setMenuOpen(false)} aria-label={t('common.close')}>
            <X size={18} />
          </Button>
        </div>
        <nav className="flex flex-col gap-0.5 px-3">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) => `group flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${isActive ? 'bg-plane font-medium text-ink' : 'text-ink-secondary hover:bg-plane/60 hover:text-ink'}`}
            >
              {({ isActive }) => (
                <>
                  <item.icon size={17} strokeWidth={1.75} className={isActive ? 'text-accent' : 'text-ink-muted group-hover:text-ink-secondary'} />
                  {t(`nav.${item.key}`)}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto px-5 py-5">
          <div className="text-xs text-ink-muted">brain</div>
          <div className="mt-0.5 break-all font-mono text-xs text-ink-secondary">{connection.brain}</div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-canvas/85 px-4 py-2.5 backdrop-blur md:px-8">
          <Button variant="ghost" className="px-2 md:hidden" onClick={() => setMenuOpen(true)} aria-label={t('common.menu')}>
            <Menu size={18} />
          </Button>
          <Badge tone={streamTone[stream]} live={stream === 'open'}>{t(`stream.${stream}`)}</Badge>
          <div className="ml-auto flex items-center gap-1.5">
            <Button variant="ghost" onClick={() => setLanguage(i18n.language === 'zh' ? 'en' : 'zh')}>
              {i18n.language === 'zh' ? 'EN' : '中文'}
            </Button>
            <Button onClick={() => setControlOpen(true)}>
              <ShieldAlert size={15} strokeWidth={1.9} className="text-status-critical" />
              <span className="hidden sm:inline">{t('control.title')}</span>
            </Button>
            <Button variant="ghost" onClick={() => disconnect()}>{t('common.disconnect')}</Button>
          </div>
        </header>

        <PauseBanner />

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-8 md:py-8">
          <div key={location.pathname} className="page-enter">
            <Outlet />
          </div>
        </main>
      </div>

      <ControlPanel open={controlOpen} onClose={() => setControlOpen(false)} />
    </div>
  )
}
