import { useState } from 'react'

import { paymentLabel } from '../../lib/adminLabels'
import { api, ApiError } from '../../lib/api'
import { BRAND } from '../../lib/brand'
import { saveBlob } from '../../lib/exportFile'
import { formatPhone } from '../../lib/format'
import { useI18n } from '../../lib/i18n'
import type { OrderStatus } from '../../lib/types'
import { xlsx } from '../../lib/xlsx'
import { toast } from '../../store/toast'
import { statusLabel } from '../account/OrderStatus'

interface ReportOrder {
  orderNumber: string
  customer: string
  phone: string
  totals: { subtotal: number; printTotal: number; discount: number; delivery: number; total: number }
  status: OrderStatus
  paymentProvider: string
  paymentStatus: string
  itemCount: number
  createdAt: string
  deliveredAt?: string
  cashReceivedAt?: string
  items: Array<{ name: string; nameHy: string; color: string; colorHy: string; size: string; quantity: number }>
}

const day = (date: Date) => date.toISOString().slice(0, 10)

/** This month so far, or the whole of last month, by the calendar in Yerevan. */
function month(back: 0 | 1): { from: string; to: string } {
  const now = new Date(Date.now() + 4 * 3_600_000)
  const first = (offset: number) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1))
  return back ? { from: day(first(-1)), to: day(new Date(first(0).getTime() - 86_400_000)) } : { from: day(first(0)), to: day(now) }
}

const cashOf = (o: ReportOrder) => (o.paymentProvider === 'CASH' && o.paymentStatus === 'PAID' ? o.totals.total : 0)

function table(orders: ReportOrder[], isHy: boolean) {
  const t = (hy: string, en: string) => (isHy ? hy : en)
  const counted = orders.filter((o) => o.status !== 'CANCELLED')
  const sum = (pick: (order: ReportOrder) => number) => counted.reduce((total, order) => total + pick(order), 0)

  return xlsx({
    name: t('Պատվերներ', 'Orders'),
    columns: [
      { title: t('Պատվեր', 'Order'), width: 20 },
      { title: t('Պատվերի օր', 'Ordered'), width: 18 },
      { title: t('Կարգավիճակ', 'Status'), width: 20 },
      { title: t('Առաքված է', 'Delivered'), width: 18 },
      { title: t('Հաճախորդ', 'Customer'), width: 26 },
      { title: t('Հեռախոս', 'Phone'), width: 19 },
      { title: t('Ինչ է պատվիրել', 'Items'), width: 52 },
      { title: t('Քանակ', 'Quantity'), width: 11 },
      { title: t('Հագուստ, դրամ', 'Garments, AMD'), width: 17 },
      { title: t('Տպագրություն, դրամ', 'Printing, AMD'), width: 22 },
      { title: t('Զեղչ, դրամ', 'Discount, AMD'), width: 16 },
      { title: t('Առաքում, դրամ', 'Delivery, AMD'), width: 17 },
      { title: t('Ընդամենը, դրամ', 'Total, AMD'), width: 18 },
      { title: t('Վճարում', 'Payment'), width: 34 },
      { title: t('Ստացված կանխիկ, դրամ', 'Cash received, AMD'), width: 24 },
      { title: t('Կանխիկն ստացվել է', 'Cash received on'), width: 20 },
    ],
    rows: orders.map((o) => [
      o.orderNumber,
      new Date(o.createdAt),
      statusLabel(o.status, isHy ? 'hy' : 'en'),
      o.deliveredAt ? new Date(o.deliveredAt) : null,
      o.customer,
      formatPhone(o.phone),
      o.items.map((i) => [isHy ? i.nameHy : i.name, isHy ? i.colorHy : i.color, i.size].join(', ') + ' × ' + i.quantity).join('; '),
      o.itemCount,
      o.totals.subtotal,
      o.totals.printTotal,
      o.totals.discount,
      o.totals.delivery,
      o.totals.total,
      // An unmarked order may still have been paid: the table says only what somebody has said.
      o.paymentProvider !== 'CASH'
        ? paymentLabel(o, isHy)
        : t('Կանխիկ՝ ստանալիս', 'Cash on delivery') + (o.paymentStatus === 'PAID' ? t(', ստացված է', ', received') : t(', ստացումը նշված չէ', ', not marked as received')),
      cashOf(o) || null,
      o.cashReceivedAt ? new Date(o.cashReceivedAt) : null,
    ]),
    footer: [
      t('Ընդամենը՝ առանց չեղարկվածների', 'Total without cancelled orders'),
      null, null, null, null, null, null,
      sum((o) => o.itemCount),
      sum((o) => o.totals.subtotal),
      sum((o) => o.totals.printTotal),
      sum((o) => o.totals.discount),
      sum((o) => o.totals.delivery),
      sum((o) => o.totals.total),
      null,
      sum(cashOf),
    ],
  })
}

/** The accountant's file: every order placed between two days, as an Excel table. */
export function OrdersReport() {
  const { isHy } = useI18n()
  const [open, setOpen] = useState(false)
  const [range, setRange] = useState(() => month(0))
  const [busy, setBusy] = useState(false)

  const reversed = Boolean(range.from && range.to && range.from > range.to)
  const chosen = (back: 0 | 1) => range.from === month(back).from && range.to === month(back).to
  const ready = Boolean(range.from && range.to) && !reversed

  const download = async () => {
    setBusy(true)
    try {
      const { orders } = await api.get<{ orders: ReportOrder[] }>('/admin/orders/report?' + new URLSearchParams(range))
      if (!orders.length) {
        toast.info(isHy ? 'Այս օրերին պատվեր չկա' : 'No orders on these days')
        return
      }
      saveBlob(table(orders, isHy), `${BRAND.toLowerCase()}-${range.from}_${range.to}.xlsx`)
      toast.success(isHy ? `Աղյուսակը պատրաստ է՝ ${orders.length} պատվեր` : `The table is ready: ${orders.length} orders`)
    } catch (error) {
      const tooMany = error instanceof ApiError && error.status === 400
      toast.error(
        tooMany
          ? isHy ? 'Այսքան պատվերը մեկ ֆայլում չի տեղավորվում։ Ընտրիր ավելի քիչ օր։' : 'Too many orders for one file. Choose fewer days.'
          : isHy ? 'Աղյուսակը չներբեռնվեց։ Փորձիր նորից։' : 'The table was not downloaded. Try again.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="table-toolbar">
      <button type="button" className="btn btn--ghost btn--sm" aria-expanded={open} onClick={() => setOpen(!open)}>
        {isHy ? 'Աղյուսակ հաշվապահի համար' : 'Table for the accountant'}
      </button>
      {open && (
        <form
          className="report"
          onSubmit={(event) => {
            event.preventDefault()
            if (ready && !busy) void download()
          }}
        >
          <label>
            <span className="meta">{isHy ? 'Սկսած' : 'From'}</span>
            <input type="date" className="input" required value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
          </label>
          <label>
            <span className="meta">{isHy ? 'Մինչև (ներառյալ)' : 'To (included)'}</span>
            <input type="date" className="input" required value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} />
          </label>
          <button type="button" className="btn btn--ghost btn--sm" disabled={chosen(0)} onClick={() => setRange(month(0))}>
            {isHy ? 'Այս ամիս' : 'This month'}
          </button>
          <button type="button" className="btn btn--ghost btn--sm" disabled={chosen(1)} onClick={() => setRange(month(1))}>
            {isHy ? 'Անցած ամիս' : 'Last month'}
          </button>
          <button type="submit" className="btn btn--primary btn--sm" disabled={!ready || busy}>
            {busy ? (isHy ? 'Պատրաստվում է…' : 'Preparing…') : isHy ? 'Ներբեռնել Excel' : 'Download Excel'}
          </button>
          <p className="meta" role={reversed ? 'alert' : undefined}>
            {reversed
              ? isHy ? 'Առաջին օրը վերջինից ուշ է։' : 'The first day is after the last one.'
              : isHy
                ? 'Այս օրերին արված բոլոր պատվերները՝ անկախ վերևի որոնումից։ Ֆայլում հաճախորդների անուններ և հեռախոսներ կան։'
                : 'Every order placed on these days, whatever is searched above. The file holds customers’ names and phones.'}
          </p>
        </form>
      )}
    </div>
  )
}
