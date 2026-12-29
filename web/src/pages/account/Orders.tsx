import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { formatDate, formatPrice } from '../../lib/format'
import type { OrderSummary } from '../../lib/types'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/Feedback'
import { StatusPill } from '../../components/account/OrderStatus'

export default function Orders() {
  const { t, locale, isHy } = useI18n()

  const query = useQuery({
    queryKey: ['account', 'orders'],
    queryFn: () => api.get<{ items: OrderSummary[] }>('/orders'),
  })

  if (query.isLoading) return <LoadingState />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />

  const orders = query.data!.items

  if (orders.length === 0) {
    return (
      <EmptyState
        title={t('account.noOrders')}
        action={
          <div className="grid justify-items-center gap-3">
            <Link to="/shop" className="btn btn--primary btn--lg">
              {t('cart.emptyCta')}
            </Link>
            <Link to="/track" className="link meta">
              {isHy ? 'Պատվիրել էիր առանց մուտքի՞։ Գտիր համարով ու հեռախոսով' : 'Ordered without signing in? Find it by number and phone'}
            </Link>
          </div>
        }
      />
    )
  }

  return (
    <ul className="grid gap-3">
      {orders.map((order) => (
        <li key={order.id}>
          <Link to={'/account/orders/' + order.id} className="order-row">
            <div className="order-row__head">
              <div>
                <span className="order-row__number">{order.orderNumber}</span>
                <p className="meta mt-1">
                  {formatDate(order.createdAt, locale)}
                  <span className="slash">·</span>
                  {order.itemCount} {isHy ? 'ապրանք' : 'items'}
                  {order.hasCustomItems && (
                    <>
                      <span className="slash">·</span>
                      {t('cart.customized')}
                    </>
                  )}
                </p>
              </div>
              <StatusPill status={order.status} locale={locale} />
            </div>

            <div className="order-row__thumbs">
              {(order.items ?? []).slice(0, 6).map((item, index) => (
                <span key={index} className="order-row__thumb">
                  {item.image && <img src={item.image} alt="" loading="lazy" />}
                </span>
              ))}
            </div>

            <div className="flex items-baseline justify-between gap-3">
              <span className="meta">{isHy ? 'Ընդամենը' : 'Total'}</span>
              <span className="price">{formatPrice(order.totals.total, locale)}</span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )
}
