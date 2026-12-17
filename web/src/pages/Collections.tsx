import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'

import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import type { Category } from '../lib/types'
import { ErrorState, LoadingState, Seo } from '../components/ui/Feedback'
import { Reveal } from '../components/ui/Reveal'
import { IconArrowRight } from '../components/ui/Icons'

const ART: Record<string, string> = {
  hoodies: '/uploads/photos/base-hoodie-mocha-front.jpg',
  't-shirts': '/uploads/photos/base-tee-white-front.jpg',
  oversized: '/uploads/photos/base-oversized-rose-front.jpg',
  sweatshirts: '/uploads/catalogue/ridge-hooded-puffer.jpg',
}

export default function Collections() {
  const { t, locale, pick, isHy } = useI18n()

  const query = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<{ items: Category[] }>('/categories'),
  })

  if (query.isLoading) return <LoadingState />
  if (query.isError) {
    return (
      <div className="shell section">
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      </div>
    )
  }

  return (
    <div className="shell shop-page">
      <Seo
        title={t('home.collectionsTitle')}
        description={
          isHy
            ? 'Հուդիներ, շապիկներ, օվերսայզ և սվիտշոթներ՝ պատրաստ քո դիզայնի համար։'
            : 'Hoodies, t-shirts, oversized and sweatshirts, ready for your design.'
        }
        path="/collections"
      />

      <header className="shop__head mb-6">
        <div>
          <p className="eyebrow mb-2">{isHy ? 'ԿՈԼԵԿՑԻԱՆԵՐ' : 'COLLECTIONS'}</p>
          <h1 className="shop__title" lang={locale}>
            {t('home.collectionsTitle')}
          </h1>
        </div>
        <Link to="/shop" className="link meta">
          {isHy ? 'ԲՈԼՈՐ ԱՊՐԱՆՔՆԵՐԸ' : 'ALL PRODUCTS'}
        </Link>
      </header>

      <div className="collections">
        {query.data!.items.map((category, index) => (
          <Reveal key={category.id} as="div" delay={index * 0.07}>
            <Link to={'/shop/' + category.slug} className="collection h-full" data-cursor={isHy ? 'ԴԻՏԵԼ' : 'EXPLORE'}>
              <div className="collection__art">
                <img
                  src={ART[category.slug] ?? ART['t-shirts']}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  decoding="async"
                  width={1000}
                  height={1150}
                />
              </div>
              <h2 className="collection__name" lang={locale}>
                {pick(category, 'name')}
              </h2>
              <p className="collection__meta">
                <span className="numeric">{String(category.productCount).padStart(2, '0')}</span>
                <span aria-hidden="true">—</span>
                <span>{pick(category, 'description')}</span>
                <IconArrowRight size={14} />
              </p>
            </Link>
          </Reveal>
        ))}
      </div>
    </div>
  )
}
