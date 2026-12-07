import { useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { useTranslation } from 'react-i18next'
import { setLanguage } from '../i18n'
import { Badge, Button } from '../components/ui'
import { ControlPanel, PauseBanner } from './Control'
import { LiveSync } from './LiveSync'
import { useSession, useStreamStatus } from './session'

const navItems = [
  { to: '/', key: 'overview' },
  { to: '/gateways', key: 'gateways' },
  { to: '/instances', key: 'instances' },
  { to: '/workloads', key: 'workloads' },
  { to: '/placement', key: 'placement' },
  { to: '/events', key: 'events' },
  { to: '/cost', key: 'cost' },
  { to: '/settings', key: 'settings' },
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

  const streamTone = { open: 'good', connecting: 'warning', closed: 'critical' } as const

  return (
    <div className="flex min-h-full">
      <LiveSync />

      <aside className={`${menuOpen ? 'fixed inset-0 z-40 flex' : 'hidden'} w-full flex-col bg-surface md:static md:flex md:w-52 md:shrink-0 md:border-r md:border-line`}>
        <div className="flex items-center justify-between px-4 py-4">
          <span className="text-base font-semibold">Gleaner</span>
          <Button variant="ghost" className="md:hidden" onClick={() => setMenuOpen(false)}>{t('common.close')}</Button>
        </div>
        <nav className="flex flex-col gap-0.5 px-2">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) => `rounded-md px-3 py-2 text-sm ${isActive ? 'bg-plane font-medium text-ink' : 'text-ink-secondary hover:bg-plane'}`}
            >
              {t(`nav.${item.key}`)}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto break-all px-4 py-4 text-xs text-ink-muted">{connection.brain}</div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-2 border-b border-line bg-surface px-4 py-2">
          <Button variant="ghost" className="md:hidden" onClick={() => setMenuOpen(true)}>{t('common.menu')}</Button>
          <Badge tone={streamTone[stream]}>{t(`stream.${stream}`)}</Badge>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="ghost" onClick={() => setLanguage(i18n.language === 'zh' ? 'en' : 'zh')}>
              {i18n.language === 'zh' ? 'EN' : '中文'}
            </Button>
            <Button onClick={() => setControlOpen(true)}>{t('control.title')}</Button>
            <Button variant="ghost" onClick={() => disconnect()}>{t('common.disconnect')}</Button>
          </div>
        </header>

        <PauseBanner />

        <main className="mx-auto w-full max-w-7xl flex-1 p-4">
          <Outlet />
        </main>
      </div>

      <ControlPanel open={controlOpen} onClose={() => setControlOpen(false)} />
    </div>
  )
}
