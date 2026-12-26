import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { monthLabel } from '../../lib/adminLabels'
import { useI18n } from '../../lib/i18n'
import { formatPrice, formatRelative } from '../../lib/format'
import { ErrorState, LoadingState } from '../../components/ui/Feedback'
import { DataView } from '../../components/admin/DataView'
import { AreaChart, BarChart } from '../../components/admin/Charts'
import { StatusPill } from '../../components/account/OrderStatus'
import { useAdminPage } from './AdminLayout'
import type { OrderStatus } from '../../lib/types'
import { useAuthStore } from '../../store/auth'
import { IconAlert, IconBag, IconPlus, IconPrinter, IconUser } from '../../components/ui/Icons'

interface OverviewData {
  revenue: { total: number; today: number; month: number; averageOrderValue: number }
  orders: { total: number; today: number; pending: number }
  production: { active: number }
  inventory: { lowStock: number }
  customers: { total: number }
}

interface RevenueSeries {
  series: Array<{ label: string; month: number; revenue: number; orders: number }>
}

interface ProductStats {
  topProducts: Array<{ name: string; nameHy?: string; units: number; revenue: number; image?: string }>
  sizes: Array<{ size: string; units: number }>
  colors: Array<{ color: string; colorHex: string; units: number }>
  custom: { custom: { units: number; revenue: number }; readyMade: { units: number; revenue: number } }
}

interface Activity {
  items: Array<{
    orderId: string
    orderNumber: string
    customer: string
    total: number
    status: OrderStatus
    hasCustomItems: boolean
    at: string
  }>
}

export default function Overview() {
  const { locale, isHy, pick } = useI18n()
  const user = useAuthStore((s) => s.user)
  const [months, setMonths] = useState(6)

  useAdminPage(
    {
      title: 'Overview',
      titleHy: 'Ընդհանուր',
      crumbs: ['Dashboard', isHy ? 'Ընդհանուր' : 'Overview'],
      actions: (
        <Link to="/admin/products/new" className="btn btn--primary btn--sm">
          <IconPlus size={15} />
          <span className="hidden sm:inline">{isHy ? 'Նոր ապրանք' : 'New product'}</span>
        </Link>
      ),
    },
    [isHy],
  )

  const overview = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: () => api.get<OverviewData>('/admin/analytics/overview'),
  })

  const revenue = useQuery({
    queryKey: ['admin', 'revenue'],
    queryFn: () => api.get<RevenueSeries>('/admin/analytics/revenue?months=12'),
  })

  const products = useQuery({
    queryKey: ['admin', 'product-stats'],
    queryFn: () => api.get<ProductStats>('/admin/analytics/products'),
  })

  const activity = useQuery({
    queryKey: ['admin', 'activity'],
    queryFn: () => api.get<Activity>('/admin/analytics/activity'),
  })

  if (overview.isLoading) return <LoadingState />
  if (overview.isError) return <ErrorState error={overview.error} onRetry={() => overview.refetch()} />

  const data = overview.data!
  const series = revenue.data?.series ?? []

  const shown = series.slice(-months)
  const now = series[series.length - 1]?.revenue ?? 0
  const before = series[series.length - 2]?.revenue ?? 0
  /** Said only when there was a month before to compare with. */
  const change = before > 0 ? Math.round(((now - before) / before) * 100) : null
  const top = products.data?.topProducts ?? []

  const tiles = [
    { to: '/admin/orders?status=PENDING', Icon: IconBag, value: data.orders.pending, hy: 'Նոր պատվեր', en: 'New orders', due: data.orders.pending > 0 },
    { to: '/admin/production', Icon: IconPrinter, value: data.production.active, hy: 'Տպվում է հիմա', en: 'Printing jobs', due: false },
    { to: '/admin/inventory?lowOnly=true', Icon: IconAlert, value: data.inventory.lowStock, hy: 'Քիչ է մնացել', en: 'Low stock', due: data.inventory.lowStock > 0 },
    { to: '/admin/customers', Icon: IconUser, value: data.customers.total, hy: 'Հաճախորդ', en: 'Customers', due: false },
  ]

  return (
    <>
      <section className="hello">
        <h2>{isHy ? 'Բարև' : 'Hello'}{user?.firstName ? ', ' + user.firstName : ''}</h2>
        <p>
          {isHy ? 'Այսօր՝ ' : 'Today: '}
          <span className="numeric">{data.orders.today}</span> {isHy ? 'պատվեր, ' : data.orders.today === 1 ? 'order, ' : 'orders, '}
          <span className="numeric">{formatPrice(data.revenue.today, locale)}</span>
        </p>
      </section>

      <section className="tiles">
        {tiles.map(({ to, Icon, value, hy, en, due }) => (
          <Link key={en} to={to} className="tile" data-due={due}>
            <span className="tile__icon"><Icon size={20} /></span>
            <span className="tile__text">
              {isHy ? hy : en}
              <strong>{value}</strong>
            </span>
          </Link>
        ))}
      </section>

      <section className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-step-1">{isHy ? 'Վաճառք' : 'Sales'}</h2>
          <div className="periods" role="group" aria-label={isHy ? 'Ժամանակահատված' : 'Period'}>
            {[3, 6, 12].map((n) => (
              <button key={n} type="button" aria-pressed={months === n} onClick={() => setMonths(n)}>
                {n} {isHy ? 'ամիս' : 'months'}
              </button>
            ))}
          </div>
        </div>
        <div className="sales">
          <div className="sales__sum">
            <span className="meta">{isHy ? 'Այս ամիս' : 'This month'}</span>
            <strong>{formatPrice(data.revenue.month, locale)}</strong>
            {change !== null && (
              <span className={'sales__change badge ' + (change < 0 ? 'badge--danger' : 'badge--ok')}>
                {(change > 0 ? '+' : '') + change + '% ' + (isHy ? 'նախորդ ամսվա համեմատ' : 'against last month')}
              </span>
            )}
            <dl className="sales__facts">
              <div><dt>{isHy ? 'Ընդամենը' : 'All time'}</dt><dd className="numeric">{formatPrice(data.revenue.total, locale)}</dd></div>
              <div><dt>{isHy ? 'Միջին պատվեր' : 'Average order'}</dt><dd className="numeric">{formatPrice(data.revenue.averageOrderValue, locale)}</dd></div>
            </dl>
            <span className="meta">{isHy ? 'Չեղարկված պատվերները հաշված չեն։' : 'Cancelled orders are left out.'}</span>
          </div>
          {revenue.isLoading ? (
            <div className="skeleton h-60 w-full" />
          ) : (
            <AreaChart
              data={shown.map((point) => ({
                label: monthLabel(point, isHy),
                value: point.revenue,
                full: formatPrice(point.revenue, locale),
                note: point.orders + (isHy ? ' պատվեր' : point.orders === 1 ? ' order' : ' orders'),
              }))}
              label={isHy ? 'Հասույթն ըստ ամիսների' : 'Revenue by month'}
              formatValue={(value) => (value >= 1000 ? Math.round(value / 1000) + 'k' : String(value))}
            />
          )}
        </div>
      </section>

      <section className="admin__split grid gap-4 items-start">
        <div className="grid gap-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-step-1">{isHy ? 'Վերջին պատվերները' : 'Latest orders'}</h2>
            <Link to="/admin/orders" className="link meta">
              {isHy ? 'Բոլոր պատվերները' : 'All orders'}
            </Link>
          </div>
          <DataView
            empty={(activity.data?.items.length ?? 0) === 0}
            headers={isHy ? ['Պատվեր', 'Հաճախորդ', 'Երբ', 'Վիճակ', 'Գումար'] : ['Order', 'Customer', 'When', 'Status', 'Total']}
            rows={activity.data?.items.map((item) => (
              <tr key={item.orderId}>
                <td className="whitespace-nowrap"><Link to={'/admin/orders/' + item.orderId} className="link font-bold">{item.orderNumber}</Link></td>
                <td>{item.customer}</td>
                <td className="meta whitespace-nowrap">{formatRelative(item.at, locale)}</td>
                <td><StatusPill status={item.status} locale={locale} /></td>
                <td className="numeric font-bold whitespace-nowrap">{formatPrice(item.total, locale)}</td>
              </tr>
            ))}
            cards={activity.data?.items.map((item) => (
              <Link key={item.orderId} to={'/admin/orders/' + item.orderId} className="row-card">
                <span className="row-card__head">
                  <span className="row-card__id">{item.orderNumber}</span>
                  <span className="numeric font-bold">{formatPrice(item.total, locale)}</span>
                </span>
                <span className="flex flex-wrap items-center justify-between gap-2 text-step--1">
                  <span>{item.customer} <span className="meta">{formatRelative(item.at, locale)}</span></span>
                  <StatusPill status={item.status} locale={locale} />
                </span>
              </Link>
            ))}
          />
        </div>

        <div className="grid gap-4">
          {top.length > 0 && (
            <div className="best">
              <h2 className="chart-card__title">{isHy ? 'Ամենաշատը վաճառվածը' : 'Best seller'}</h2>
              <div className="best__first">
                {top[0].image && <img src={top[0].image} alt="" loading="lazy" />}
                <strong>{pick(top[0], 'name')}</strong>
                <span className="numeric">{top[0].units} {isHy ? 'հատ' : 'sold'}</span>
              </div>
              {top.length > 1 && (
                <ol>
                  {top.slice(1, 5).map((product) => (
                    <li key={product.name}>
                      {product.image && <img src={product.image} alt="" loading="lazy" />}
                      <span className="min-w-0 truncate">{pick(product, 'name')}</span>
                      <span className="numeric">{product.units}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}

          <div className="chart-card">
            <div className="chart-card__head">
              <h2 className="chart-card__title">{isHy ? 'Չափսեր' : 'Popular sizes'}</h2>
              <span className="meta">{isHy ? 'Հատ' : 'Units'}</span>
            </div>
            <div className="chart-card__body">
              {products.isLoading ? (
                <div className="skeleton h-60 w-full" />
              ) : (products.data?.sizes.length ?? 0) === 0 ? (
                <p className="meta py-10 text-center">{isHy ? 'Դեռ տվյալներ չկան' : 'No data yet'}</p>
              ) : (
                <BarChart
                  data={products.data!.sizes.map((size) => ({ label: size.size, value: size.units }))}
                  label={isHy ? 'Վաճառք ըստ չափսերի' : 'Units sold by size'}
                />
              )}
              {products.data && (
                <dl className="sales__facts">
                  <div><dt>{isHy ? 'Հաճախորդի դիզայնով' : 'With a customer design'}</dt><dd className="numeric">{products.data.custom.custom.units}</dd></div>
                  <div><dt>{isHy ? 'Պատրաստի' : 'Ready-made'}</dt><dd className="numeric">{products.data.custom.readyMade.units}</dd></div>
                </dl>
              )}
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
