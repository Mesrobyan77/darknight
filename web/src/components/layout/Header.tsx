import { BRAND } from '../../lib/brand'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useQuery } from '@tanstack/react-query'

import { useI18n } from '../../lib/i18n'
import { api } from '../../lib/api'
import { useAuthStore } from '../../store/auth'
import { useContent, useMenu } from '../../lib/content'
import type { CartResponse } from '../../lib/types'
import { IconBag, IconClose, IconMenu, IconUser } from '../ui/Icons'
import MenuLink from './MenuLink'
import { LocaleDropdown, LocaleToggle, ThemeDropdown, ThemeToggle } from './Toggles'

const CLOSED_KEY = 'dn.announcement-closed'
const readClosed = () => {
  try {
    return localStorage.getItem(CLOSED_KEY)
  } catch {
    return null
  }
}

export default function Header() {
  const { t, locale } = useI18n()
  const location = useLocation()
  const user = useAuthStore((s) => s.user)
  const { content, tx } = useContent()
  const isHy = locale === 'hy'
  const menu = useMenu()

  // Closed until the shop writes something else there.
  const announcement = content?.announcement.enabled ? content.announcement.text.hy + content.announcement.text.en : ''
  const [closed, setClosed] = useState(readClosed)
  const closeAnnouncement = () => {
    setClosed(announcement)
    try {
      localStorage.setItem(CLOSED_KEY, announcement)
    } catch {
      /* Private browsing: closed for this visit only. */
    }
  }

  const [menuOpen, setMenuOpen] = useState(false)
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
   * Scroll behaviour: on small
   * screens the bar retracts while scrolling down so the content owns the viewport.
   */
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY
      const goingDown = y > lastScroll.current && y > 220
      setHidden(goingDown && window.innerWidth < 1024 && !menuOpen)
      lastScroll.current = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [menuOpen])

  useEffect(() => {
    const show = () => setHidden(false)
    window.addEventListener('bag', show)
    return () => window.removeEventListener('bag', show)
  }, [])

  // The owner decides how many links there are. When they do not fit, they wait behind the menu button.
  const navRef = useRef<HTMLElement>(null)
  const [crowded, setCrowded] = useState(false)
  useEffect(() => {
    const nav = navRef.current
    if (!nav) return
    const measure = () => {
      if (!nav.clientWidth) return
      // The menu button itself takes room; what it takes must not decide whether it is needed.
      const button = nav.parentElement?.querySelector<HTMLElement>('.header__menu-btn')?.offsetWidth ?? 0
      setCrowded(nav.scrollWidth > nav.clientWidth + button + 5)
    }
    const watch = new ResizeObserver(measure)
    watch.observe(nav)
    for (const link of nav.children) watch.observe(link)
    measure()
    return () => watch.disconnect()
  }, [menu.length, isHy])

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
      {content && announcement !== closed && content.announcement.enabled && tx(content.announcement.text) && (
        <div className="sf-announce" data-testid="announcement">
          {content.announcement.link ? <MenuLink to={content.announcement.link}>{tx(content.announcement.text)}</MenuLink> : tx(content.announcement.text)}
          <button type="button" className="sf-announce__close" onClick={closeAnnouncement} aria-label={isHy ? 'Փակել հայտարարությունը' : 'Close the announcement'}>
            <IconClose size={18} />
          </button>
        </div>
      )}
      <header className="header" data-ground="ink" data-hidden={hidden} data-crowded={crowded || undefined}>
        <div className="shell header__bar">
          <Link to="/" className="logo" aria-label={BRAND + ' home'}>
            {BRAND}<span className="logo__dot" />
          </Link>

          <nav className="header__nav" aria-label="Main" ref={navRef}>
            {menu.map((item) => (
              <MenuLink key={item.link} to={item.link}>{tx(item.label)}</MenuLink>
            ))}
          </nav>

          <div className="header__actions">
            <Link to="/studio" className="btn btn--primary header__cta">
              {isHy ? 'Ստեղծել' : 'Create'}
            </Link>
            <ThemeDropdown />
            <LocaleDropdown />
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

            <Link to={user ? '/account' : '/login'} className="icon-btn header__account" aria-label={t('nav.account')}>
              <IconUser />
            </Link>

            <button
              type="button"
              className="icon-btn header__menu-btn"
              onClick={() => setMenuOpen(true)}
              aria-expanded={menuOpen}
              aria-controls="main-menu"
              aria-label={t('nav.menu')}
            >
              <IconMenu />
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            id="main-menu"
            className="menu"
            role="dialog"
            aria-modal="true"
            aria-label={t('nav.menu')}
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          >
            {/* The menu covers the header, so it carries its own way out. */}
            <div className="menu__head">
              <button type="button" className="icon-btn" onClick={() => setMenuOpen(false)} aria-label={t('nav.close')} autoFocus>
                <IconClose />
              </button>
            </div>
            <nav className="menu__list" aria-label="Mobile">
              {[...menu.slice(0, 1), { link: '/studio', label: { hy: t('nav.create'), en: t('nav.create') } }, ...menu.slice(1, 2)].map((item, index) => (
                <motion.div
                  key={item.link}
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.08 + index * 0.05, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                >
                  <MenuLink to={item.link} className="menu__link" lang={locale}>
                    {tx(item.label)}
                  </MenuLink>
                </motion.div>
              ))}
            </nav>

            <nav className="menu__more" aria-label={isHy ? 'Ավելին' : 'More'}>
              {menu.slice(2).map((item) => (
                <MenuLink key={item.link} to={item.link}>{tx(item.label)}</MenuLink>
              ))}
              {!menu.some((item) => item.link === '/collections') && <Link to="/collections">{t('nav.collections')}</Link>}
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
