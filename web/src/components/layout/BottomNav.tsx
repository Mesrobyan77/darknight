import { Link, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import type { CartResponse } from '../../lib/types'
import { useAuthStore } from '../../store/auth'
import { IconBag, IconHome, IconPencil, IconTag, IconUser } from '../ui/Icons'

/** The phone's bar. Checkout goes without it: there is one thing to do there. */
export default function BottomNav() {
  const { isHy } = useI18n()
  const { pathname } = useLocation()
  const user = useAuthStore((s) => s.user)
  const { data: cart } = useQuery({ queryKey: ['cart'], queryFn: () => api.get<CartResponse>('/cart'), staleTime: 15_000 })
  if (pathname === '/checkout') return null

  const count = cart?.itemCount ?? 0
  const places = [
    { to: '/', hy: 'Գլխավոր', en: 'Home', Icon: IconHome, here: pathname === '/' },
    { to: '/shop', hy: 'Խանութ', en: 'Shop', Icon: IconTag, here: /^\/(shop|product)/.test(pathname) },
    { to: '/studio', hy: 'Ստեղծել', en: 'Create', Icon: IconPencil, make: true },
    { to: '/cart', hy: 'Զամբյուղ', en: 'Bag', Icon: IconBag, here: pathname === '/cart', count },
    { to: user ? '/account' : '/login', hy: 'Հաշիվ', en: 'Account', Icon: IconUser, here: /^\/(account|login|register)/.test(pathname) },
  ]

  return (
    <nav className="bottom-nav" aria-label={isHy ? 'Արագ անցում' : 'Quick'} data-testid="bottom-nav">
      {places.map(({ to, hy, en, Icon, here, make, count }) => (
        <Link key={en} to={to} aria-current={here ? 'page' : undefined} className={make ? 'bottom-nav__make' : undefined}>
          {make ? <span><Icon size={20} /></span> : <Icon size={22} />}
          {isHy ? hy : en}
          {Boolean(count) && <b className="numeric">{count! > 99 ? '99+' : count}</b>}
        </Link>
      ))}
    </nav>
  )
}
