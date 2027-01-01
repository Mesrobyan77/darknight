import { useRef } from 'react'

import { deliveryLabel } from '../../lib/adminLabels'
import { BRAND } from '../../lib/brand'
import { formatDateTime, formatPhone, formatPrice } from '../../lib/format'
import { useI18n } from '../../lib/i18n'
import { printOnly } from '../../lib/printOnly'
import type { OrderStatus } from '../../lib/types'

interface Props {
  order: {
    orderNumber: string
    status: OrderStatus
    customer: { firstName: string; lastName: string; phone: string }
    delivery: Record<string, string | number | undefined>
    totals: { total: number }
    paymentProvider: string
    paymentStatus: string
    customerNote?: string
    createdAt: string
  }
  items: Array<{ id: string; quantity: number; snapshot: { productName: string; productNameHy?: string; color: string; colorHy?: string; size: string } }>
}

export function addressOf(delivery: Props['order']['delivery'], isHy: boolean): string {
  return [
    [delivery.street, delivery.building].filter(Boolean).join(' '),
    delivery.apartment && (isHy ? 'բն. ' : 'apt ') + delivery.apartment,
    delivery.district,
    delivery.city,
    // In Yerevan the region only repeats the city, sometimes in the other alphabet.
    delivery.method !== 'YEREVAN' && delivery.region !== delivery.city && delivery.region,
  ]
    .filter(Boolean)
    .join(', ')
}

/** What goes with the parcel: whom to find, what to hand over and how much to take. The shop's own notes stay out of it. */
export default function CourierSheet({ order, items }: Props) {
  const { locale, isHy } = useI18n()
  const sheet = useRef<HTMLDivElement>(null)
  const pickup = order.delivery.method === 'PICKUP'
  const address = addressOf(order.delivery, isHy)
  const pieces = items.reduce((sum, item) => sum + item.quantity, 0)

  const take =
    order.status === 'CANCELLED'
      ? isHy ? 'Պատվերը չեղարկված է։ Մի հանձնիր։' : 'The order is cancelled. Do not hand it over.'
      : order.paymentStatus === 'PAID'
        ? isHy ? 'Վճարված է։ Գումար մի վերցրու։' : 'Paid. Take no money.'
        : order.paymentProvider === 'CASH'
          ? (isHy ? 'Վերցնել կանխիկ՝ ' : 'Take in cash: ') + formatPrice(order.totals.total, locale)
          : isHy ? 'Վճարումը դեռ չի հաստատվել։ Հարցրու խանութին։' : 'The payment is not confirmed yet. Ask the shop.'

  return (
    <div className="courier" ref={sheet} data-testid="courier-sheet">
      <div className="print-sheet__head">
        <strong className="courier__number">
          {BRAND} · {order.orderNumber}
        </strong>
        <button type="button" className="btn btn--ghost btn--sm print-sheet__button" onClick={() => printOnly(sheet.current)}>
          {isHy ? 'Տպել առաքիչի համար' : 'Print for the courier'}
        </button>
      </div>
      <dl className="courier__facts">
        <div>
          <dt>{isHy ? 'Ում' : 'To'}</dt>
          <dd>
            <strong>
              {order.customer.firstName} {order.customer.lastName}
            </strong>
          </dd>
        </div>
        <div>
          <dt>{isHy ? 'Հեռախոս' : 'Phone'}</dt>
          <dd>
            <strong>{formatPhone(order.customer.phone)}</strong>
          </dd>
        </div>
        <div>
          <dt>{pickup ? (isHy ? 'Ստանալու ձևը' : 'How') : isHy ? 'Հասցե' : 'Address'}</dt>
          <dd>{pickup || !address ? deliveryLabel(String(order.delivery.method), isHy) : address}</dd>
        </div>
        {order.delivery.instructions && (
          <div>
            <dt>{isHy ? 'Ցուցումներ' : 'Directions'}</dt>
            <dd>{order.delivery.instructions}</dd>
          </div>
        )}
        {order.customerNote && (
          <div>
            <dt>{isHy ? 'Հաճախորդի նշում' : 'Customer note'}</dt>
            <dd>{order.customerNote}</dd>
          </div>
        )}
        <div>
          <dt>{isHy ? 'Պատվերի օր' : 'Ordered'}</dt>
          <dd>{formatDateTime(order.createdAt, locale)}</dd>
        </div>
      </dl>
      <ol className="courier__items">
        {items.map((item) => (
          <li key={item.id}>
            <span>
              {[isHy ? (item.snapshot.productNameHy ?? item.snapshot.productName) : item.snapshot.productName, isHy ? (item.snapshot.colorHy ?? item.snapshot.color) : item.snapshot.color, item.snapshot.size].join(', ')}
            </span>
            <strong>× {item.quantity}</strong>
          </li>
        ))}
      </ol>
      <p>
        {isHy ? 'Ընդամենը՝ ' + pieces + ' հատ' : pieces + (pieces === 1 ? ' piece in all' : ' pieces in all')}
      </p>
      <p className="courier__take" data-testid="courier-take">{take}</p>
      <p className="courier__sign">{isHy ? 'Ստացա (ստորագրություն, օր)՝' : 'Received (signature, date):'}</p>
    </div>
  )
}
