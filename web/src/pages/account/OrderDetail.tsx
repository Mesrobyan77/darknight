import { confirmDialog } from '../../store/confirm'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { paymentLabel } from '../../lib/adminLabels'
import { formatDateTime, formatPhone, formatPrice } from '../../lib/format'
import { toast } from '../../store/toast'
import type { OrderStatus, OrderSummary } from '../../lib/types'
import { ErrorState, LoadingState } from '../../components/ui/Feedback'
import { StatusPill, statusLabel } from '../../components/account/OrderStatus'
import { IconArrowLeft } from '../../components/ui/Icons'

interface OrderDetailResponse {
  order: OrderSummary & {
    customer: { firstName: string; lastName: string; phone: string; email: string }
    delivery: Record<string, string | number | undefined>
    customerNote?: string
  }
  items: Array<{
    id: string
    name: string
    nameHy: string
    slug: string
    color: string
    colorHy: string
    size: string
    colorHex: string
    image?: string
    quantity: number
    unitPrice: number
    lineTotal: number
    customized: boolean
    printConfiguration: { front: boolean; back: boolean }
    designPreview?: { front?: string; back?: string }
  }>
  history: Array<{ status: OrderStatus; at: string; note?: string }>
  payment?: { provider: string; status: string; simulated: boolean }
}

/** Statuses a customer may still cancel from. */
const CANCELLABLE: OrderStatus[] = ['PENDING', 'CONFIRMED']

export default function OrderDetail() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const { t, locale, isHy, pick } = useI18n()

  const query = useQuery({
    queryKey: ['account', 'order', id],
    queryFn: () => api.get<OrderDetailResponse>('/orders/' + id),
  })

  const cancel = useMutation({
    mutationFn: () => api.post('/orders/' + id + '/cancel'),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['account'] })
      toast.success(isHy ? 'Պատվերը չեղարկվեց' : 'Order cancelled')
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : t('common.somethingWrong')),
  })

  if (query.isLoading) return <LoadingState />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />

  const { order, items, history, payment } = query.data!
  const address = [
    order.delivery.street,
    order.delivery.building,
    order.delivery.apartment ? (isHy ? 'բն. ' : 'apt ') + order.delivery.apartment : null,
    order.delivery.district,
    order.delivery.city,
    order.delivery.region === order.delivery.city ? null : order.delivery.region,
  ]
    .filter(Boolean)
    .join(', ')

  return (
    <div className="grid gap-6">
      <Link to="/account/orders" className="link meta inline-flex w-fit items-center gap-2">
        <IconArrowLeft size={14} />
        {t('account.orders')}
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
        <div>
          <h2 className="order-row__number text-step-2">{order.orderNumber}</h2>
          <p className="meta mt-2">{formatDateTime(order.createdAt, locale)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <StatusPill status={order.status} locale={locale} />
          <Link to={'/track/' + order.trackingToken} className="btn btn--ghost btn--sm">
            {t('order.track')}
          </Link>
        </div>
      </header>

      <section>
        <h3 className="panel-title mb-3">{isHy ? 'Ապրանքներ' : 'Items'}</h3>
        <div className="cart-lines">
          {items.map((item) => (
            <article key={item.id} className="cart-line">
              <span className="cart-line__media">
                {(item.designPreview?.front ?? item.image) && (
                  <img src={item.designPreview?.front ?? item.image} alt="" loading="lazy" />
                )}
              </span>
              <div className="cart-line__body">
                <h4 className="cart-line__name">
                  <Link to={'/product/' + item.slug}>{pick(item, 'name')}</Link>
                </h4>
                <p className="cart-line__spec">
                  <span className="swatch pointer-events-none" style={{ background: item.colorHex }} aria-hidden="true" />
                  {pick(item, 'color')}
                  <span className="slash">·</span>
                  {item.size}
                  <span className="slash">·</span>× {item.quantity}
                </p>
                {item.customized && (
                  <p className="flex flex-wrap gap-2">
                    <span className="badge badge--solid">{t('cart.customized')}</span>
                    {item.printConfiguration.front && <span className="badge">{t('studio.front')}</span>}
                    {item.printConfiguration.back && <span className="badge">{t('studio.back')}</span>}
                  </p>
                )}
                <p className="price">{formatPrice(item.lineTotal, locale)}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="panel">
          <div className="panel__header">
            <h3 className="panel__title">{t('checkout.deliveryTitle')}</h3>
          </div>
          <div className="panel__body grid gap-2 text-step--1">
            <p className="font-bold">
              {order.customer.firstName} {order.customer.lastName}
            </p>
            <p className="text-ink-secondary">{formatPhone(order.customer.phone)}</p>
            <p className="text-ink-secondary">{order.customer.email}</p>
            {address && <p className="text-ink-secondary">{address}</p>}
            {order.delivery.instructions && <p className="meta">{order.delivery.instructions}</p>}
          </div>
        </section>

        <section className="panel">
          <div className="panel__header">
            <h3 className="panel__title">{t('checkout.summary')}</h3>
          </div>
          <div className="panel__body">
            <div className="summary__rows">
              <div className="summary__row">
                <span>{t('cart.subtotal')}</span>
                <span>{formatPrice(order.totals.subtotal, locale)}</span>
              </div>
              {order.totals.printTotal > 0 && (
                <div className="summary__row">
                  <span>{t('cart.printing')}</span>
                  <span>{formatPrice(order.totals.printTotal, locale)}</span>
                </div>
              )}
              {order.totals.discount > 0 && (
                <div className="summary__row summary__row--discount">
                  <span>{t('cart.discount')}</span>
                  <span>-{formatPrice(order.totals.discount, locale)}</span>
                </div>
              )}
              <div className="summary__row">
                <span>{t('cart.delivery')}</span>
                <span>{order.totals.delivery === 0 ? t('cart.free') : formatPrice(order.totals.delivery, locale)}</span>
              </div>
              <div className="summary__row summary__row--total">
                <span>{t('cart.total')}</span>
                <span>{formatPrice(order.totals.total, locale)}</span>
              </div>
            </div>
            {payment && (
              <p className="meta mt-4">
                {t('checkout.payment')}
                <span className="slash">·</span>
                {paymentLabel({ paymentProvider: payment.provider, paymentStatus: payment.status, status: order.status }, isHy)}
              </p>
            )}
          </div>
        </section>
      </div>

      {history.length > 0 && (
        <section>
          <h3 className="panel-title mb-3">{isHy ? 'Պատմություն' : 'History'}</h3>
          <ol className="grid gap-2">
            {history.map((entry, index) => (
              <li key={index} className="flex flex-wrap items-baseline justify-between gap-3 border-b border-line-faint py-2">
                <span className="text-step--1">{statusLabel(entry.status, locale)}</span>
                <span className="meta">{formatDateTime(entry.at, locale)}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {CANCELLABLE.includes(order.status) && (
        <div>
          <button
            type="button"
            className="btn btn--danger"
            data-busy={cancel.isPending}
            disabled={cancel.isPending}
            onClick={async () => {
              const ok = await confirmDialog({
                title: isHy ? 'Չեղարկե՞լ պատվերը։' : 'Cancel this order?',
                confirmLabel: isHy ? 'Չեղարկել պատվերը' : 'Cancel order',
                cancelLabel: isHy ? 'Պահել' : 'Keep order',
                danger: true,
              })
              if (ok) cancel.mutate()
            }}
          >
            {isHy ? 'Չեղարկել պատվերը' : 'Cancel order'}
          </button>
        </div>
      )}
    </div>
  )
}
