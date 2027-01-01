import { BRAND } from '../../lib/brand'
import { createContext, useContext, useEffect, useState } from 'react'
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { useAuthStore } from '../../store/auth'
import { EmptyState, Seo } from '../../components/ui/Feedback'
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
  IconEye,
  IconScissors,
  IconSettings,
  IconTag,
  IconUser,
} from '../../components/ui/Icons'

const NAV = [
  { to: '/admin', end: true, en: 'Dashboard', hy: 'Գլխավոր', Icon: IconHome, permission: 'analytics:read' },
  { to: '/admin/orders', end: false, en: 'Orders', hy: 'Պատվերներ', Icon: IconBox, permission: 'orders:read' },
  { to: '/admin/products', end: false, en: 'Products', hy: 'Ապրանքներ', Icon: IconTag, permission: 'products:read' },
  { to: '/admin/categories', end: false, en: 'Categories', hy: 'Կատեգորիաներ', Icon: IconLayers, permission: 'products:write' },
  { to: '/admin/inventory', end: false, en: 'Inventory', hy: 'Պահեստ', Icon: IconGrid, permission: 'inventory:read' },
  { to: '/admin/production', end: false, en: 'Production', hy: 'Արտադրություն', Icon: IconScissors, permission: 'production:read' },
  { to: '/admin/designs', end: false, en: 'Designs', hy: 'Դիզայններ', Icon: IconPencil, permission: 'designs:read' },
  { to: '/admin/customers', end: false, en: 'Customers', hy: 'Հաճախորդներ', Icon: IconUser, permission: 'customers:read' },
  { to: '/admin/analytics', end: false, en: 'Analytics', hy: 'Վերլուծություն', Icon: IconChart, permission: 'analytics:read' },
  { to: '/admin/users', end: false, en: 'Users', hy: 'Օգտատերեր', Icon: IconLayers, permission: 'users:write' },
  { to: '/admin/content', end: false, en: 'Content', hy: 'Կայքի տեսքը', Icon: IconPencil, permission: 'settings:write' },
  { to: '/admin/settings', end: false, en: 'Settings', hy: 'Կարգավորումներ', Icon: IconSettings, permission: 'settings:write' },
]

/** The rail in the order a day goes: what has to be done, then the shop, the people, the site. */
const GROUPS = [
  { en: 'Every day', hy: 'Ամենօրյա', items: ['/admin', '/admin/orders', '/admin/production', '/admin/designs'] },
  { en: 'Shop', hy: 'Խանութ', items: ['/admin/products', '/admin/categories', '/admin/inventory'] },
  { en: 'People', hy: 'Մարդիկ', items: ['/admin/customers', '/admin/users'] },
  { en: 'Site', hy: 'Կայք', items: ['/admin/analytics', '/admin/content', '/admin/settings'] },
]

const CRUMB_HY: Record<string, string> = { New: 'Նոր', 'New product': 'Նոր ապրանք', ...Object.fromEntries(NAV.map((item) => [item.en, item.hy])) }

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

  // Remembers the page it was opened on: a slow page arriving late must not shut a menu opened after the press.
  const [openedAt, setOpenedAt] = useState<string | null>(null)
  const railOpen = openedAt !== null
  const setRailOpen = (open: boolean) => setOpenedAt(open ? window.location.pathname : null)
  const [meta, setMeta] = useState<PageMeta>({ title: 'Overview', titleHy: 'Ընդհանուր' })

  useEffect(() => setOpenedAt((at) => (at === location.pathname ? at : null)), [location.pathname])

  useEffect(() => {
    document.body.style.overflow = railOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [railOpen])

  // Only the sections this account may actually use are listed.
  const links = NAV.filter((item) => can(item.permission))
  /** The section the address belongs to: the longest match, since every address starts with /admin. */
  const here = NAV.filter((item) => location.pathname === item.to || (!item.end && location.pathname.startsWith(item.to + '/'))).at(-1)
  const allowed = !here || can(here.permission)
  const pending = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: () => api.get<{ orders: { pending: number } }>('/admin/analytics/overview'),
    enabled: can('analytics:read'),
    staleTime: 30_000,
  }).data?.orders.pending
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
              {BRAND}<i className="logo__dot" /> <span>admin</span>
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
            {GROUPS.map((group) => {
              const items = links.filter((item) => group.items.includes(item.to))
              return items.length > 0 && (
                <div key={group.en} className="admin__group">
                  <span className="admin__group-name">{isHy ? group.hy : group.en}</span>
                  {items.map(({ to, end, en, hy, Icon }) => (
                    <NavLink key={to} to={to} end={end} onClick={() => setRailOpen(false)}>
                      <Icon size={18} />
                      {isHy ? hy : en}
                      {to === '/admin/orders' && Boolean(pending) && <b className="numeric" aria-hidden="true">{pending}</b>}
                    </NavLink>
                  ))}
                </div>
              )
            })}
          </nav>

          <div className="admin__rail-foot">
            <a href="/" className="btn btn--quiet btn--sm justify-start">
              <IconEye size={15} />
              {isHy ? 'Դիտել կայքը' : 'View site'}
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
              {isHy ? 'Դուրս գալ' : 'Sign out'}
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
              {isHy ? (meta.titleHy ?? CRUMB_HY[meta.title] ?? meta.title) : meta.title}
            </h1>
            {meta.crumbs && meta.crumbs.length > 0 && (
              <nav className="admin__crumbs" aria-label="Breadcrumb">
                {meta.crumbs.map((crumb, index) => (
                  <span key={crumb + index}>
                    {index > 0 && <span className="slash">·</span>}
                    {isHy ? (CRUMB_HY[crumb] ?? crumb) : crumb}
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
          {allowed ? (
            <Outlet />
          ) : links[0] && here?.to === '/admin' ? (
            <Navigate to={links[0].to} replace />
          ) : (
            <EmptyState
              title={isHy ? 'Այս բաժինը քեզ համար փակ է' : 'This section is closed to you'}
              body={isHy ? 'Իրավունքները տալիս է խանութի տերը՝ «Օգտատերեր» բաժնում։' : 'The shop owner gives access under Users.'}
            />
          )}
        </main>
      </div>
    </PageMetaContext.Provider>
  )
}
