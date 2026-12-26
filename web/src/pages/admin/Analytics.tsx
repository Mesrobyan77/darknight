import { useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { monthLabel } from '../../lib/adminLabels'
import { useI18n } from '../../lib/i18n'
import { formatPrice } from '../../lib/format'
import type { OrderStatus } from '../../lib/types'
import { ErrorState, LoadingState } from '../../components/ui/Feedback'
import { AreaChart, BarChart } from '../../components/admin/Charts'
import { statusLabel } from '../../components/account/OrderStatus'
import { useAdminPage } from './AdminLayout'

interface RevenueSeries {
  series: Array<{ label: string; month: number; revenue: number; orders: number }>
}

interface ProductStats {
  topProducts: Array<{ name: string; units: number; revenue: number }>
  sizes: Array<{ size: string; units: number }>
  colors: Array<{ color: string; colorHex: string; units: number }>
  custom: { custom: { units: number; revenue: number }; readyMade: { units: number; revenue: number } }
}

export default function Analytics() {
  const { locale, isHy } = useI18n()

  useAdminPage({ title: 'Analytics', titleHy: 'Վերլուծություն', crumbs: ['Dashboard', 'Analytics'] }, [])

  const revenue = useQuery({
    queryKey: ['admin', 'revenue', 12],
    queryFn: () => api.get<RevenueSeries>('/admin/analytics/revenue?months=12'),
  })

  const products = useQuery({
    queryKey: ['admin', 'product-stats'],
    queryFn: () => api.get<ProductStats>('/admin/analytics/products'),
  })

  const distribution = useQuery({
    queryKey: ['admin', 'status-distribution'],
    queryFn: () => api.get<{ items: Array<{ status: OrderStatus; count: number }> }>('/admin/analytics/status-distribution'),
  })

  if (revenue.isLoading) return <LoadingState />
  if (revenue.isError) return <ErrorState error={revenue.error} onRetry={() => revenue.refetch()} />

  const series = revenue.data!.series
  const stats = products.data
  const totalCustom = (stats?.custom.custom.units ?? 0) + (stats?.custom.readyMade.units ?? 0)
  const customShare = totalCustom > 0 ? Math.round(((stats?.custom.custom.units ?? 0) / totalCustom) * 100) : 0

  return (
    <>
      <section className="chart-card">
        <div className="chart-card__head">
          <h2 className="chart-card__title">{isHy ? 'Հասույթ ըստ ամիսների' : 'Revenue by month'}</h2>
          <span className="meta">AMD</span>
        </div>
        <div className="chart-card__body">
          <AreaChart
            data={series.map((point) => ({ label: monthLabel(point, isHy), value: point.revenue }))}
            label={isHy ? 'Հասույթն ըստ ամիսների' : 'Revenue by month'}
            height={280}
            formatValue={(value) => (value >= 1000 ? Math.round(value / 1000) + 'k' : String(value))}
          />
        </div>
      </section>

      <section className="chart-card">
        <div className="chart-card__head">
          <h2 className="chart-card__title">{isHy ? 'Պատվերներ ըստ ամիսների' : 'Orders by month'}</h2>
        </div>
        <div className="chart-card__body">
          <BarChart
            data={series.map((point) => ({ label: monthLabel(point, isHy), value: point.orders }))}
            label={isHy ? 'Պատվերներն ըստ ամիսների' : 'Orders by month'}
            height={220}
          />
        </div>
      </section>

      <section className="admin__split grid gap-4">
        <div className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'Գույներ' : 'Colours sold'}</h2>
          </div>
          <div className="chart-card__body grid gap-3">
            {(stats?.colors.length ?? 0) === 0 ? (
              <p className="meta py-6 text-center">{isHy ? 'Տվյալներ չկան' : 'No data yet'}</p>
            ) : (
              stats!.colors.map((color) => (
                <div key={color.color} className="grid gap-1">
                  <span className="flex items-center justify-between gap-3 text-step--1">
                    <span className="flex items-center gap-2">
                      <span
                        className="swatch pointer-events-none"
                        style={{ background: color.colorHex }}
                        aria-hidden="true"
                      />
                      {color.color}
                    </span>
                    <span className="numeric">{color.units}</span>
                  </span>
                  <span className="job__meter">
                    <span
                      style={{
                        width: Math.round((color.units / (stats!.colors[0]?.units || 1)) * 100) + '%',
                        background: color.colorHex,
                      }}
                    />
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'Կարգավիճակներ' : 'Order status'}</h2>
          </div>
          <div className="chart-card__body grid gap-2">
            {(distribution.data?.items.length ?? 0) === 0 ? (
              <p className="meta py-6 text-center">{isHy ? 'Տվյալներ չկան' : 'No data yet'}</p>
            ) : (
              distribution.data!.items.map((entry) => (
                <div key={entry.status} className="flex items-baseline justify-between gap-3 border-b border-line-faint py-2">
                  <span className="text-step--1">{statusLabel(entry.status, locale)}</span>
                  <span className="numeric font-bold">{entry.count}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {stats && totalCustom > 0 && (
        <section className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'Անհատական ընդդեմ պատրաստի' : 'Custom vs ready-made'}</h2>
            <span className="meta numeric">{customShare}% {isHy ? 'անհատական' : 'custom'}</span>
          </div>
          <div className="chart-card__body grid gap-4">
            <div className="job__meter h-2">
              <span style={{ width: customShare + '%' }} />
            </div>
            <div className="kpis">
              <div className="kpi">
                <span className="kpi__label">{isHy ? 'Անհատական' : 'Custom'}</span>
                <span className="kpi__value">{stats.custom.custom.units}</span>
                <span className="meta">{formatPrice(stats.custom.custom.revenue, locale)}</span>
              </div>
              <div className="kpi">
                <span className="kpi__label">{isHy ? 'Պատրաստի' : 'Ready-made'}</span>
                <span className="kpi__value">{stats.custom.readyMade.units}</span>
                <span className="meta">{formatPrice(stats.custom.readyMade.revenue, locale)}</span>
              </div>
            </div>
          </div>
        </section>
      )}
    </>
  )
}
