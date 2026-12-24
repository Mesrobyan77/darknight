import { Link } from 'react-router-dom'
import { useI18n } from '../../lib/i18n'
import { LocaleToggle, ThemeToggle } from './Toggles'
import { useContent } from '../../lib/content'

export default function Footer() {
  const { t, isHy } = useI18n()
  const year = new Date().getFullYear()
  const { content, tx } = useContent()
  const contact = content?.contact
  const hasContact = Boolean(contact?.phone || contact?.email || contact?.instagram)

  return (
    <footer className="footer">
      <div className="shell">
        <Link to="/" className="footer__wordmark" aria-label="DARKNIGHT.AM">
          darknight<span className="logo__dot">.am</span>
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
              </ul>
            </div>
          )}

          <div className="footer__col">
            <h3>{t('nav.shop')}</h3>
            <ul>
              <li>
                <Link to="/shop">{isHy ? 'Բոլոր ապրանքները' : 'All products'}</Link>
              </li>
              <li>
                <Link to="/shop/hoodies">{isHy ? 'Հուդիներ' : 'Hoodies'}</Link>
              </li>
              <li>
                <Link to="/shop/t-shirts">{isHy ? 'Շապիկներ' : 'T-Shirts'}</Link>
              </li>
              <li>
                <Link to="/shop/oversized">{isHy ? 'Լայն շապիկներ' : 'Oversized'}</Link>
              </li>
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
              <li>
                <Link to="/story">{t('nav.story')}</Link>
              </li>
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
          <span>© {year} DARKNIGHT.AM — {isHy ? 'Երևան, Հայաստան' : 'Yerevan, armenia'}</span>
          <div className="menu__utilities">
            <ThemeToggle />
            <LocaleToggle />
          </div>
        </div>
      </div>
    </footer>
  )
}
