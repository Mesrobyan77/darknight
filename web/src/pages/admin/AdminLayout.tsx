import { createContext, useContext, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'

import { useI18n } from '../../lib/i18n'
import { useAuthStore } from '../../store/auth'
import { Seo } from '../../components/ui/Feedback'
import {
  IconBox,
  IconChart,
  IconClose,
  IconGrid,
  IconHome,
  IconLayers,
  IconLogout,
  IconMenu,
  IconPencil,
  IconPrinter,
  IconScissors,
  IconSettings,
  IconTag,
  IconUser,
} from '../../components/ui/Icons'

const NAV = [
  { to: '/admin', end: true, en: 'DASHBOARD', hy: 'ԳԼԽԱՎՈՐ', Icon: IconHome, permission: 'analytics:read' },
  { to: '/admin/orders', end: false, en: 'ORDERS', hy: 'ՊԱՏՎԵՐՆԵՐ', Icon: IconBox, permission: 'orders:read' },
  { to: '/admin/products', end: false, en: 'PRODUCTS', hy: 'ԱՊՐԱՆՔՆԵՐ', Icon: IconTag, permission: 'products:read' },
  { to: '/admin/inventory', end: false, en: 'INVENTORY', hy: 'ՊԱՀԵՍՏ', Icon: IconGrid, permission: 'inventory:read' },
  { to: '/admin/production', end: false, en: 'PRODUCTION', hy: 'ԱՐՏԱԴՐՈՒԹՅՈՒՆ', Icon: IconScissors, permission: 'production:read' },
  { to: '/admin/designs', end: false, en: 'DESIGNS', hy: 'ԴԻԶԱՅՆՆԵՐ', Icon: IconPencil, permission: 'designs:read' },
  { to: '/admin/customers', end: false, en: 'CUSTOMERS', hy: 'ՀԱՃԱԽՈՐԴՆԵՐ', Icon: IconUser, permission: 'customers:read' },
  { to: '/admin/analytics', end: false, en: 'ANALYTICS', hy: 'ՎԵՐԼՈՒԾՈՒԹՅՈՒՆ', Icon: IconChart, permission: 'analytics:read' },
  { to: '/admin/users', end: false, en: 'USERS', hy: 'ՕԳՏԱՏԵՐԵՐ', Icon: IconLayers, permission: 'users:write' },
  { to: '/admin/content', end: false, en: 'CONTENT', hy: 'ԲՈՎԱՆԴԱԿՈՒԹՅՈՒՆ', Icon: IconPencil, permission: 'settings:write' },
  { to: '/admin/settings', end: false, en: 'SETTINGS', hy: 'ԿԱՐԳԱՎՈՐՈՒՄՆԵՐ', Icon: IconSettings, permission: 'settings:write' },
]

/** Lets each page publish its own heading into the sticky admin header. */
interface PageMeta {
  title: string
  titleHy?: string
  crumbs?: string[]
  actions?: React.ReactNode
}

const PageMetaContext = createContext<(meta: PageMeta) => void>(() => {})
export const useAdminPage = (meta: PageMeta, deps: unknown[] = []) => {
  const set = useContext(PageMetaContext)
  useEffect(() => {
    set(meta)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}

export default function AdminLayout() {
  const { isHy } = useI18n()
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const user = useAuthStore((s) => s.user)
  const can = useAuthStore((s) => s.can)
  const logout = useAuthStore((s) => s.logout)

  const [railOpen, setRailOpen] = useState(false)
  const [meta, setMeta] = useState<PageMeta>({ title: 'Overview', titleHy: 'ԸՆԴՀԱՆՈՒՐ' })

  useEffect(() => setRailOpen(false), [location.pathname])

  useEffect(() => {
    document.body.style.overflow = railOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [railOpen])

  // Only the sections this account may actually use are listed.
  const links = NAV.filter((item) => can(item.permission))
  const initials = user ? (user.firstName[0] ?? '') + (user.lastName[0] ?? '') : ''

  return (
    <PageMetaContext.Provider value={setMeta}>
      <div className="admin">
        <Seo title={'Admin — ' + meta.title} noindex />

        {railOpen && (
          <div className="sheet-backdrop lg:hidden" onClick={() => setRailOpen(false)} aria-hidden="true" />
        )}

        <aside className="admin__rail" data-open={railOpen}>
          <div className="admin__brand">
            <strong>
              DARKNIGHT <span>// ADMIN</span>
            </strong>
            <button
              type="button"
              className="icon-btn admin__rail-close"
              onClick={() => setRailOpen(false)}
              aria-label="Close menu"
            >
              <IconClose size={18} />
            </button>
          </div>

          <nav className="admin__nav" aria-label="Admin">
            {links.map(({ to, end, en, hy, Icon }) => (
              <NavLink key={to} to={to} end={end}>
                <Icon size={17} />
                {isHy ? hy : en}
              </NavLink>
            ))}
          </nav>

          <div className="admin__rail-foot">
            <a href="/" className="btn btn--quiet btn--sm justify-start">
              <IconPrinter size={15} />
              {isHy ? 'ԴԻՏԵԼ ԿԱՅՔԸ' : 'VIEW SITE'}
            </a>
            <button
              type="button"
              className="btn btn--quiet btn--sm justify-start"
              onClick={async () => {
                await logout()
                queryClient.clear()
                navigate('/admin/login')
              }}
            >
              <IconLogout size={15} />
              {isHy ? 'ԴՈՒՐՍ ԳԱԼ' : 'SIGN OUT'}
            </button>
          </div>
        </aside>

        <header className="admin__top">
          <button
            type="button"
            className="icon-btn admin__menu-btn"
            onClick={() => setRailOpen(true)}
            aria-label="Open menu"
          >
            <IconMenu />
          </button>

          <div className="admin__heading">
            <h1>
              {meta.title}
              {meta.titleHy && (
                <>
                  <span className="slash">//</span>
                  <span lang="hy">{meta.titleHy}</span>
                </>
              )}
            </h1>
            {meta.crumbs && meta.crumbs.length > 0 && (
              <nav className="admin__crumbs" aria-label="Breadcrumb">
                {meta.crumbs.map((crumb, index) => (
                  <span key={crumb + index}>
                    {index > 0 && <span className="slash">//</span>}
                    {crumb}
                  </span>
                ))}
              </nav>
            )}
          </div>

          {meta.actions}

          <div className="admin__user">
            <span className="admin__avatar">{initials || '··'}</span>
            <span className="hidden sm:inline">{user?.firstName}</span>
          </div>
        </header>

        <main className="admin__main">
          <Outlet />
        </main>
      </div>
    </PageMetaContext.Provider>
  )
}
