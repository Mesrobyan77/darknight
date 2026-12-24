import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useQuery } from '@tanstack/react-query'

import { useI18n } from '../../lib/i18n'
import { api } from '../../lib/api'
import { useAuthStore } from '../../store/auth'
import { useContent } from '../../lib/content'
import type { CartResponse } from '../../lib/types'
import { IconBag, IconClose, IconMenu, IconUser } from '../ui/Icons'
import { ThemeToggle, LocaleToggle } from './Toggles'

const NAV = [
  { to: '/shop', key: 'nav.shop' },
  { to: '/studio', key: 'nav.create' },
  { to: '/story', key: 'nav.story' },
] as const

export default function Header() {
  const { t, locale } = useI18n()
  const location = useLocation()
  const user = useAuthStore((s) => s.user)
  const { content, tx } = useContent()
  const isHy = locale === 'hy'

  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [hidden, setHidden] = useState(false)
  const lastScroll = useRef(0)

  const { data: cart } = useQuery({
    queryKey: ['cart'],
    queryFn: () => api.get<CartResponse>('/cart'),
    staleTime: 15_000,
  })
  const itemCount = cart?.itemCount ?? 0

  // Bump the counter only when it actually changes, so it does not animate on mount.
  const [bump, setBump] = useState(false)
  const previousCount = useRef(itemCount)
  useEffect(() => {
    if (previousCount.current !== itemCount && itemCount > 0) {
      setBump(true)
      const timer = window.setTimeout(() => setBump(false), 450)
      return () => window.clearTimeout(timer)
    }
    previousCount.current = itemCount
  }, [itemCount])

  /**
   * Scroll behaviour: the bar gains a ground once it leaves the hero, and on small
   * screens it retracts while scrolling down so the content owns the viewport.
   */
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY
      setScrolled(y > 24)
      const goingDown = y > lastScroll.current && y > 220
      setHidden(goingDown && window.innerWidth < 1024 && !menuOpen)
      lastScroll.current = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [menuOpen])

  // Close the menu on navigation and lock the page behind it while it is open.
  useEffect(() => setMenuOpen(false), [location.pathname])
  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [menuOpen])

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  return (
    <>
      {content?.announcement.enabled && tx(content.announcement.text) && (
        <div className="sf-announce" data-testid="announcement">
          {content.announcement.link ? <Link to={content.announcement.link}>{tx(content.announcement.text)}</Link> : tx(content.announcement.text)}
        </div>
      )}
      <header className="header" data-scrolled={scrolled} data-hidden={hidden}>
        <div className="shell header__bar">
          <Link to="/" className="logo" aria-label="DARKNIGHT.AM home">
            darknight<span className="logo__dot">.am</span>
          </Link>

          <nav className="header__nav" aria-label="Main">
            {NAV.filter((item) => item.to !== '/studio').map((item) => (
              <NavLink key={item.to} to={item.to}>
                {t(item.key)}
              </NavLink>
            ))}
            <NavLink to="/p/how-to-order">{isHy ? 'Ինչպես պատվիրել' : 'How to order'}</NavLink>
            <NavLink to="/track">{isHy ? 'Իմ պատվերը' : 'Track an order'}</NavLink>
          </nav>

          <div className="header__actions">
            <Link to="/studio" className="btn btn--primary header__cta">
              {isHy ? 'Ստեղծել' : 'Create'}
            </Link>
            <Link
              to="/cart"
              className="icon-btn"
              aria-label={t('nav.cart') + (itemCount ? ' (' + itemCount + ')' : '')}
            >
              <IconBag />
              {itemCount > 0 && (
                <span className="icon-btn__count numeric" data-bump={bump}>
                  {itemCount > 99 ? '99+' : itemCount}
                </span>
              )}
            </Link>

            <Link to={user ? '/account' : '/login'} className="icon-btn" aria-label={t('nav.account')}>
              <IconUser />
            </Link>

            <button
              type="button"
              className="icon-btn header__menu-btn"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-controls="main-menu"
              aria-label={menuOpen ? t('nav.close') : t('nav.menu')}
            >
              {menuOpen ? <IconClose /> : <IconMenu />}
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            id="main-menu"
            className="menu"
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          >
            <nav className="menu__list" aria-label="Mobile">
              {NAV.map((item, index) => (
                <motion.div
                  key={item.to}
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.08 + index * 0.05, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                >
                  <Link to={item.to} className="menu__link" lang={locale}>
                    {t(item.key)}
                  </Link>
                </motion.div>
              ))}
            </nav>

            <nav className="menu__more" aria-label={isHy ? 'Ավելին' : 'More'}>
              <Link to="/p/how-to-order">{isHy ? 'Ինչպես պատվիրել' : 'How to order'}</Link>
              <Link to="/track">{isHy ? 'Իմ պատվերը' : 'Track an order'}</Link>
              <Link to="/collections">{t('nav.collections')}</Link>
            </nav>
            <div className="menu__footer">
              <Link to={user ? '/account' : '/login'} className="btn btn--ghost btn--block">
                {user ? t('account.title') : t('auth.login')}
              </Link>
              <div className="menu__utilities">
                <ThemeToggle />
                <LocaleToggle />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
