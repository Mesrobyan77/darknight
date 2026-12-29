import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'

import { useI18n } from '../../lib/i18n'
import { useAuthStore } from '../../store/auth'
import { Seo } from '../../components/ui/Feedback'
import { IconBox, IconHome, IconLogout, IconPencil, IconUser } from '../../components/ui/Icons'

const LINKS = [
  { to: '/account', end: true, key: 'account.dashboard', Icon: IconHome },
  { to: '/account/orders', end: false, key: 'account.orders', Icon: IconBox },
  { to: '/account/designs', end: false, key: 'account.designs', Icon: IconPencil },
  { to: '/account/profile', end: false, key: 'account.profile', Icon: IconUser },
]

export default function AccountLayout() {
  const { t, locale } = useI18n()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)

  return (
    <div className="shell account">
      <Seo title={t('account.title')} noindex path="/account" />

      <header className="account__head">
        <div>
          <p className="eyebrow mb-2">{user ? user.firstName + ' ' + user.lastName : ''}</p>
          <h1 className="account__title" lang={locale}>
            {t('account.title')}
          </h1>
        </div>
        <button
          type="button"
          className="btn btn--quiet btn--sm"
          onClick={async () => {
            await logout()
            queryClient.clear()
            navigate('/')
          }}
        >
          <IconLogout size={15} />
          {t('account.logout')}
        </button>
      </header>

      {(user?.role === 'ADMIN' || user?.role === 'MANAGER') && (
        <Link to="/admin" className="btn btn--primary btn--sm w-fit" data-testid="to-admin">
          {locale === 'hy' ? 'Կառավարման վահանակ' : 'Admin panel'}
        </Link>
      )}

      <nav className="account__nav" aria-label={t('account.title')}>
        {LINKS.map(({ to, end, key, Icon }) => (
          <NavLink key={to} to={to} end={end}>
            <Icon size={15} />
            {t(key)}
          </NavLink>
        ))}
      </nav>

      <div>
        <Outlet />
      </div>
    </div>
  )
}
