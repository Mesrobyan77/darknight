import { BRAND } from '../../lib/brand'
import { Link } from 'react-router-dom'
import { useI18n } from '../../lib/i18n'
import { LocaleToggle, ThemeToggle } from './Toggles'
import { useQuery } from '@tanstack/react-query'
import { api } from '../../lib/api'
import { useContent, useMenu } from '../../lib/content'
import type { Category } from '../../lib/types'
import MenuLink from './MenuLink'

export default function Footer() {
  const { t, isHy, pick } = useI18n()
  const year = new Date().getFullYear()
  const { content, tx } = useContent()
  const contact = content?.contact
  const social = content?.social ?? []
  const menu = useMenu()
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => api.get<{ items: Category[] }>('/categories'), staleTime: 60_000 })
  const hasContact = Boolean(contact?.phone || contact?.email || contact?.instagram || social.length)

  return (
    <footer className="footer">
      <div className="shell">
        <Link to="/" className="footer__wordmark" aria-label={BRAND}>
          {BRAND.toLowerCase()}<span className="logo__dot">.</span>
        </Link>

        <div className="footer__grid">
          {hasContact && (
            <div className="footer__col" data-testid="footer-contact">
              <h3>{isHy ? 'Կապ' : 'Contact'}</h3>
              <ul>
                {contact?.phone && (
                  <li>
                    <a href={'tel:' + contact.phone.replace(/\s/g, '')}>{contact.phone}</a>
                  </li>
                )}
                {contact?.email && (
                  <li>
                    <a href={'mailto:' + contact.email}>{contact.email}</a>
                  </li>
                )}
                {contact?.instagram && (
                  <li>
                    <a href={contact.instagram} target="_blank" rel="noreferrer noopener">
                      Instagram
                    </a>
                  </li>
                )}
                {social.map((s) => (
                  <li key={s.link}>
                    <MenuLink to={s.link}>{s.label}</MenuLink>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="footer__col">
            <h3>{t('nav.shop')}</h3>
            <ul>
              <li>
                <Link to="/shop">{isHy ? 'Բոլոր ապրանքները' : 'All products'}</Link>
              </li>
              {categories.data?.items.map((c) => (
                <li key={c.id}>
                  <Link to={'/shop/' + c.slug}>{pick(c, 'name')}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="footer__col">
            <h3>{isHy ? 'Ստուդիա' : 'Studio'}</h3>
            <ul>
              <li>
                <Link to="/studio">{t('home.createCta')}</Link>
              </li>
              <li>
                <Link to="/account/designs">{t('account.designs')}</Link>
              </li>
              {menu.filter((m) => !['/shop', '/track'].includes(m.link) && !m.link.startsWith('/p/')).map((m) => (
                <li key={m.link}>
                  <MenuLink to={m.link}>{tx(m.label)}</MenuLink>
                </li>
              ))}
              {content?.pages.map((p) => (
                <li key={p.slug}>
                  <Link to={'/p/' + p.slug}>{tx(p.title)}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="footer__col">
            <h3>{isHy ? 'Հաշիվ' : 'Account'}</h3>
            <ul>
              <li>
                <Link to="/account">{t('account.dashboard')}</Link>
              </li>
              <li>
                <Link to="/account/orders">{t('account.orders')}</Link>
              </li>
              <li>
                <Link to="/track">{t('order.track')}</Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="footer__bottom">
          <span>© {year} {BRAND} — {tx(contact?.address)}</span>
          <div className="menu__utilities">
            <ThemeToggle />
            <LocaleToggle />
          </div>
        </div>
      </div>
    </footer>
  )
}
