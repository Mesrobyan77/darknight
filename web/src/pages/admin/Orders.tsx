import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { paymentLabel } from '../../lib/adminLabels'
import { useI18n } from '../../lib/i18n'
import { formatDateTime, formatPhone, formatPrice } from '../../lib/format'
import type { OrderStatus } from '../../lib/types'
import { ErrorState, LoadingState } from '../../components/ui/Feedback'
import { StatusPill, statusLabel } from '../../components/account/OrderStatus'
import { OrdersReport } from '../../components/admin/OrdersReport'
import { DataView, Pager, SearchInput, Toolbar } from '../../components/admin/DataView'
import { useAdminPage } from './AdminLayout'

interface AdminOrderRow {
  id: string
  orderNumber: string
  customer: string
  phone: string
  total: number
  status: OrderStatus
  paymentStatus: string
  paymentProvider: string
  itemCount: number
  hasCustomItems: boolean
  createdAt: string
}

const STATUSES: OrderStatus[] = [
  'PENDING',
  'CONFIRMED',
  'IN_PRODUCTION',
  'PRINTING',
  'QUALITY_CHECK',
  'READY',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
]

export default function Orders() {
  const { locale, isHy } = useI18n()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(params.get('search') ?? '')

  const page = Number(params.get('page') ?? 1)
  const status = params.get('status') ?? ''

  useAdminPage({ title: 'Orders', titleHy: 'Պատվերներ', crumbs: ['Dashboard', 'Orders'] }, [])

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    setParams(next, { replace: true })
  }

  const query = useQuery({
    queryKey: ['admin', 'orders', page, status, params.get('search')],
    // New orders appear on their own while the page is open.
    refetchInterval: 30_000,
    queryFn: () =>
      api.get<{ sum?: number; items: AdminOrderRow[]; page: number; total: number; totalPages: number }>(
        '/admin/orders?' +
          new URLSearchParams({
            page: String(page),
            ...(status ? { status } : {}),
            ...(params.get('search') ? { search: params.get('search')! } : {}),
          }),
      ),
    placeholderData: keepPreviousData,
  })

  if (query.isLoading) return <LoadingState />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />

  const data = query.data!

  return (
    <>
      <Toolbar>
        <SearchInput
          value={search}
          onChange={setSearch} onSearch={(text) => setParam('search', text)}
          placeholder={isHy ? 'Համար, հեռախոս, էլ. փոստ...' : 'Order number, phone, email...'}
        />

        <label className="sr-only" htmlFor="order-status">
          {isHy ? 'Կարգավիճակ' : 'Status'}
        </label>
        <select
          id="order-status"
          className="select w-auto"
          value={status}
          onChange={(event) => setParam('status', event.target.value)}
        >
          <option value="">{isHy ? 'Բոլոր կարգավիճակները' : 'All statuses'}</option>
          {STATUSES.map((value) => (
            <option key={value} value={value}>
              {statusLabel(value, locale)}
            </option>
          ))}
          <option value="CASH_DUE">{isHy ? 'Առաքված, բայց կանխիկը նշված չէ' : 'Delivered, cash not marked'}</option>
        </select>

        <span className="meta numeric ml-auto">
          {data.total} {isHy ? 'պատվեր' : 'orders'}
          {data.sum !== undefined && <strong data-testid="cash-due"> · {formatPrice(data.sum, locale)}</strong>}
        </span>
      </Toolbar>
      <OrdersReport />

      <DataView
        empty={data.items.length === 0}
        headers={[
          isHy ? 'Համար' : 'Order',
          isHy ? 'Հաճախորդ' : 'Customer',
          isHy ? 'Ամսաթիվ' : 'Date',
          isHy ? 'Վճարում' : 'Payment',
          isHy ? 'Կարգավիճակ' : 'Status',
          isHy ? 'Գումար' : 'Total',
        ]}
        rows={data.items.map((order) => (
          <tr key={order.id}>
            <td>
              <Link to={'/admin/orders/' + order.id} className="link font-mono font-bold">
                {order.orderNumber}
              </Link>
              {order.hasCustomItems && <span className="badge ml-2">{isHy ? 'Դիզայն' : 'Custom'}</span>}
            </td>
            <td>
              <span className="block">{order.customer}</span>
              <span className="meta">{formatPhone(order.phone)}</span>
            </td>
            <td className="meta">{formatDateTime(order.createdAt, locale)}</td>
            <td className="meta">
              {paymentLabel(order, isHy)}
            </td>
            <td>
              <StatusPill status={order.status} locale={locale} />
            </td>
            <td className="numeric font-bold">{formatPrice(order.total, locale)}</td>
          </tr>
        ))}
        cards={data.items.map((order) => (
          <Link key={order.id} to={'/admin/orders/' + order.id} className="row-card">
            <div className="row-card__head">
              <span className="row-card__id">{order.orderNumber}</span>
              <StatusPill status={order.status} locale={locale} />
            </div>
            <p className="text-step--1">
              {order.customer}
              <span className="meta block">{formatPhone(order.phone)}</span>
            </p>
            <dl className="row-card__meta">
              <div>
                <dt>{isHy ? 'Ամսաթիվ' : 'Date'}</dt>
                <dd>{formatDateTime(order.createdAt, locale)}</dd>
              </div>
              <div>
                <dt>{isHy ? 'Վճարում' : 'Payment'}</dt>
                <dd>{paymentLabel(order, isHy)}</dd>
              </div>
              <div>
                <dt>{isHy ? 'Գումար' : 'Total'}</dt>
                <dd className="font-bold">{formatPrice(order.total, locale)}</dd>
              </div>
            </dl>
          </Link>
        ))}
      />

      <Pager page={data.page} totalPages={data.totalPages} onChange={(next) => setParam('page', String(next))} />
    </>
  )
}
