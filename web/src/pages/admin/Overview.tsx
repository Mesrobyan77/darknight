import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { monthLabel } from '../../lib/adminLabels'
import { useI18n } from '../../lib/i18n'
import { formatPrice, formatRelative } from '../../lib/format'
import { ErrorState, LoadingState } from '../../components/ui/Feedback'
import { AreaChart, BarChart, Sparkline } from '../../components/admin/Charts'
import { StatusPill } from '../../components/account/OrderStatus'
import { useAdminPage } from './AdminLayout'
import type { OrderStatus } from '../../lib/types'
import { IconAlert, IconBox, IconPlus, IconPrinter } from '../../components/ui/Icons'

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
  topProducts: Array<{ name: string; units: number; revenue: number }>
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
  const { locale, isHy } = useI18n()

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
    queryFn: () => api.get<RevenueSeries>('/admin/analytics/revenue?months=8'),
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

  return (
    <>
      {/* --------------------------------- KPIs -------------------------------- */}
      <section className="kpis">
        <article className="kpi">
          <div className="kpi__head">
            <span className="kpi__label">{isHy ? 'Հասույթ՝ առանց չեղարկվածների' : 'Revenue, cancelled left out'}</span>
          </div>
          <span className="kpi__value">{formatPrice(data.revenue.total, locale)}</span>
          <Sparkline data={series.map((point) => point.revenue)} />
          <div className="kpi__foot">
            <span>{isHy ? 'Այս ամիս' : 'This month'}</span>
            <span className="numeric">{formatPrice(data.revenue.month, locale)}</span>
          </div>
        </article>

        <article className="kpi">
          <div className="kpi__head">
            <span className="kpi__label">{isHy ? 'Նոր պատվերներ' : 'New orders'}</span>
            {data.orders.pending > 0 && <span className="badge badge--warn">{isHy ? 'Սպասում է' : 'Pending'}</span>}
          </div>
          <span className="kpi__value">{data.orders.pending}</span>
          <div className="kpi__foot">
            <span>{isHy ? 'Այսօր' : 'Today'}</span>
            <span className="numeric">{data.orders.today}</span>
          </div>
        </article>

        <article className="kpi">
          <div className="kpi__head">
            <span className="kpi__label">{isHy ? 'Տպագրություն' : 'Printing jobs'}</span>
            {data.production.active > 0 && <span className="badge badge--ok">{isHy ? 'Ակտիվ' : 'Active'}</span>}
          </div>
          <span className="kpi__value">{data.production.active}</span>
          <div className="kpi__thumbs">
            <span className="kpi__thumb">
              <img src="/uploads/photos/base-tee-white-front.jpg" alt="" loading="lazy" />
            </span>
            <span className="kpi__thumb">
              <img src="/uploads/photos/base-hoodie-mocha-front.jpg" alt="" loading="lazy" />
            </span>
          </div>
          <div className="kpi__foot">
            <Link to="/admin/production" className="link">
              {isHy ? 'Արտադրություն' : 'Production board'}
            </Link>
            <IconPrinter size={14} />
          </div>
        </article>

        <article className="kpi">
          <div className="kpi__head">
            <span className="kpi__label">{isHy ? 'Քիչ պաշար' : 'Low stock'}</span>
            {data.inventory.lowStock > 0 && <IconAlert size={15} />}
          </div>
          <span className="kpi__value">{data.inventory.lowStock}</span>
          <div className="kpi__foot">
            <Link to="/admin/inventory?lowOnly=true" className="link">
              {isHy ? 'Ստուգել պահեստը' : 'Review inventory'}
            </Link>
            <IconBox size={14} />
          </div>
        </article>
      </section>

      {/* -------------------------------- Charts ------------------------------- */}
      <section className="admin__split grid gap-4">
        <div className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'Հասույթ' : 'Sales overview'}</h2>
            <span className="meta">
              {isHy ? 'Վերջին 8 ամիս' : 'Last 8 months'}
              <span className="slash">·</span>
              AMD
            </span>
          </div>
          <div className="chart-card__body">
            {revenue.isLoading ? (
              <div className="skeleton h-60 w-full" />
            ) : (
              <AreaChart
                data={series.map((point) => ({ label: monthLabel(point, isHy), value: point.revenue }))}
                label={isHy ? 'Հասույթն ըստ ամիսների' : 'Revenue by month'}
                formatValue={(value) => (value >= 1000 ? Math.round(value / 1000) + 'k' : String(value))}
              />
            )}
          </div>
        </div>

        <div className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'Չափսեր' : 'Popular sizes'}</h2>
            <span className="meta">{isHy ? 'Միավոր' : 'Units'}</span>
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
          </div>
        </div>
      </section>

      {/* ------------------------- Custom split and top -------------------------- */}
      <section className="admin__split grid gap-4">
        <div className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'Ակտիվություն' : 'Recent activity'}</h2>
            <Link to="/admin/orders" className="link meta">
              {isHy ? 'Բոլոր պատվերները' : 'All orders'}
            </Link>
          </div>
          <div className="chart-card__body">
            {(activity.data?.items.length ?? 0) === 0 ? (
              <p className="meta py-8 text-center">{isHy ? 'Դեռ պատվերներ չկան' : 'No orders yet'}</p>
            ) : (
              <div className="activity">
                {activity.data!.items.map((item) => (
                  <Link key={item.orderId} to={'/admin/orders/' + item.orderId} className="activity__row">
                    <span className="activity__mark">
                      <IconBox size={14} />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-step--1">
                        <strong>{item.orderNumber}</strong>
                        <span className="slash">·</span>
                        {item.customer}
                        {item.hasCustomItems && <span className="badge ml-2">{isHy ? 'Դիզայն' : 'Custom'}</span>}
                      </span>
                      <span className="meta">{formatRelative(item.at, locale)}</span>
                    </span>
                    <span className="grid justify-items-end gap-1">
                      <span className="numeric text-step--1">{formatPrice(item.total, locale)}</span>
                      <StatusPill status={item.status} locale={locale} />
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'Ամենավաճառվող' : 'Top products'}</h2>
          </div>
          <div className="chart-card__body grid gap-4">
            {(products.data?.topProducts.length ?? 0) === 0 ? (
              <p className="meta py-6 text-center">{isHy ? 'Դեռ տվյալներ չկան' : 'No data yet'}</p>
            ) : (
              <ul className="grid gap-3">
                {products.data!.topProducts.map((product, index) => (
                  <li key={product.name} className="grid gap-1">
                    <span className="flex items-baseline justify-between gap-3 text-step--1">
                      <span className="truncate">
                        <span className="meta mr-2">{String(index + 1).padStart(2, '0')}</span>
                        {product.name}
                      </span>
                      <span className="numeric flex-none">{product.units}</span>
                    </span>
                    <span className="job__meter">
                      <span
                        style={{
                          width:
                            Math.round((product.units / (products.data!.topProducts[0]?.units || 1)) * 100) + '%',
                          background: 'var(--brand-bone)',
                        }}
                      />
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {products.data && (
              <div className="grid gap-2 border-t border-line-faint pt-4">
                <span className="kpi__label">{isHy ? 'Անհատական ընդդեմ պատրաստի' : 'Custom vs ready-made'}</span>
                <div className="flex items-baseline justify-between gap-3 text-step--1">
                  <span>{isHy ? 'Անհատական' : 'Custom'}</span>
                  <span className="numeric">{products.data.custom.custom.units}</span>
                </div>
                <div className="flex items-baseline justify-between gap-3 text-step--1">
                  <span>{isHy ? 'Պատրաստի' : 'Ready-made'}</span>
                  <span className="numeric">{products.data.custom.readyMade.units}</span>
                </div>
              </div>
            )}

            <div className="grid gap-2 border-t border-line-faint pt-4">
              <span className="kpi__label">{isHy ? 'Միջին պատվեր' : 'Average order'}</span>
              <span className="text-step-1 font-bold numeric">
                {formatPrice(data.revenue.averageOrderValue, locale)}
              </span>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
