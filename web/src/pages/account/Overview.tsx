import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { formatDate, formatPrice } from '../../lib/format'
import type { DesignSummary, OrderSummary } from '../../lib/types'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/Feedback'
import { StatusPill } from '../../components/account/OrderStatus'
import { IconArrowRight } from '../../components/ui/Icons'

interface OverviewResponse {
  recentOrders: OrderSummary[]
  recentDesigns: DesignSummary[]
  stats: { orders: number; spent: number; designs: number }
}

export default function Overview() {
  const { t, locale, isHy } = useI18n()

  const query = useQuery({
    queryKey: ['account', 'overview'],
    queryFn: () => api.get<OverviewResponse>('/account/overview'),
  })

  if (query.isLoading) return <LoadingState />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />

  const { recentOrders, recentDesigns, stats } = query.data!

  return (
    <div className="grid gap-8">
      <section className="stats">
        <div className="stat">
          <span className="stat__label">{t('account.orders')}</span>
          <span className="stat__value">{stats.orders}</span>
        </div>
        <div className="stat">
          <span className="stat__label">{t('account.spent')}</span>
          <span className="stat__value">{formatPrice(stats.spent, locale)}</span>
        </div>
        <div className="stat">
          <span className="stat__label">{t('account.designs')}</span>
          <span className="stat__value">{stats.designs}</span>
        </div>
      </section>

      <section>
        <header className="mb-4 flex items-baseline justify-between gap-3 border-b border-line pb-3">
          <h2 className="panel-title">{t('account.orders')}</h2>
          <Link to="/account/orders" className="link meta">
            {isHy ? 'ԲՈԼՈՐԸ' : 'VIEW ALL'}
          </Link>
        </header>

        {recentOrders.length === 0 ? (
          <EmptyState
            title={t('account.noOrders')}
            action={
              <Link to="/shop" className="btn btn--primary">
                {t('cart.emptyCta')}
              </Link>
            }
          />
        ) : (
          <ul className="grid gap-3">
            {recentOrders.map((order) => (
              <li key={order.id}>
                <Link to={'/account/orders/' + order.id} className="order-row">
                  <div className="order-row__head">
                    <span className="order-row__number">{order.orderNumber}</span>
                    <StatusPill status={order.status} locale={locale} />
                  </div>
                  <div className="order-row__thumbs">
                    {(order.items ?? []).slice(0, 4).map((item, index) => (
                      <span key={index} className="order-row__thumb">
                        {item.image && <img src={item.image} alt="" loading="lazy" />}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="meta">{formatDate(order.createdAt, locale)}</span>
                    <span className="price">{formatPrice(order.totals.total, locale)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <header className="mb-4 flex items-baseline justify-between gap-3 border-b border-line pb-3">
          <h2 className="panel-title">{t('account.designs')}</h2>
          <Link to="/account/designs" className="link meta">
            {isHy ? 'ԲՈԼՈՐԸ' : 'VIEW ALL'}
          </Link>
        </header>

        {recentDesigns.length === 0 ? (
          <EmptyState
            title={t('account.noDesigns')}
            action={
              <Link to="/studio" className="btn btn--primary">
                {t('account.createFirst')}
              </Link>
            }
          />
        ) : (
          <div className="design-grid">
            {recentDesigns.map((design) => (
              <article key={design.id} className="design-card">
                <div className="design-card__preview">
                  {design.preview?.front ? (
                    <img src={design.preview.front} alt={design.name} loading="lazy" />
                  ) : (
                    <span className="design-card__empty">{isHy ? 'ԱՌԱՆՑ ՆԱԽԱԴԻՏՄԱՆ' : 'NO PREVIEW'}</span>
                  )}
                </div>
                <div className="design-card__body">
                  <h3 className="design-card__name">{design.name}</h3>
                  <div className="design-card__actions">
                    <Link to={'/studio/design/' + design.id} className="btn btn--ghost btn--sm flex-1">
                      {t('account.continueEditing')}
                      <IconArrowRight size={13} />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
