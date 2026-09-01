import { Link } from 'react-router-dom'

import { useI18n } from '../lib/i18n'
import { Seo } from '../components/ui/Feedback'
import { Grain } from '../components/ui/Reveal'

export default function NotFound() {
  const { t, locale, isHy } = useI18n()

  return (
    <section className="notfound">
      <Grain className="hero__grain" opacity={0.4} />
      <div className="shell">
        <p className="notfound__code numeric" aria-hidden="true">
          404
        </p>
        <h1 className="notfound__title" lang={locale}>
          {isHy ? 'ՈՉԻՆՉ ՉԿԱ ԱՅՍՏԵՂ' : 'NOTHING HERE'}
        </h1>
        <p className="lede mx-auto mt-4 text-center">
          {isHy
            ? 'Այս էջը գոյություն չունի կամ տեղափոխվել է։'
            : 'This page does not exist, or it moved.'}
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link to="/" className="btn btn--primary btn--lg">
            {isHy ? 'ԳԼԽԱՎՈՐ' : 'HOME'}
          </Link>
          <Link to="/shop" className="btn btn--ghost btn--lg">
            {t('shop.title')}
          </Link>
        </div>
      </div>
    </section>
  )
}
