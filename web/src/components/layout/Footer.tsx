import { Link } from 'react-router-dom'
import { useI18n } from '../../lib/i18n'
import { LocaleToggle, ThemeToggle } from './Toggles'

export default function Footer() {
  const { t, isHy } = useI18n()
  const year = new Date().getFullYear()

  return (
    <footer className="footer">
      <div className="shell">
        <div className="footer__wordmark" aria-hidden="true">
          DARKNIGHT
        </div>

        <div className="footer__grid">
          <div className="footer__col">
            <h3>{isHy ? 'ԿԱՊ' : 'CONTACT'}</h3>
            <ul>
              <li>
                <a href="mailto:hello@darknight.am">hello@darknight.am</a>
              </li>
              <li>
                <a href="tel:+37477000000">+374 77 00 00 00</a>
              </li>
              <li>
                <a href="https://instagram.com/darknight.am" target="_blank" rel="noreferrer noopener">
                  Instagram
                </a>
              </li>
            </ul>
          </div>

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
                <Link to="/shop/oversized">{isHy ? 'Օվերսայզ' : 'Oversized'}</Link>
              </li>
            </ul>
          </div>

          <div className="footer__col">
            <h3>{isHy ? 'ՍՏՈՒԴԻԱ' : 'STUDIO'}</h3>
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
            </ul>
          </div>

          <div className="footer__col">
            <h3>{isHy ? 'ՀԱՇԻՎ' : 'ACCOUNT'}</h3>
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
          <span>© {year} DARKNIGHT.AM — {isHy ? 'ԵՐԵՎԱՆ, ՀԱՅԱՍՏԱՆ' : 'YEREVAN, ARMENIA'}</span>
          <div className="menu__utilities">
            <ThemeToggle />
            <LocaleToggle />
          </div>
        </div>
      </div>
    </footer>
  )
}
