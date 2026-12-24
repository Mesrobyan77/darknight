import { useQuery } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router-dom'

import { api } from '../../lib/api'
import { formatPrice } from '../../lib/format'
import { useI18n } from '../../lib/i18n'
import type { Product } from '../../lib/types'
import { ErrorState, LoadingState } from '../ui/Feedback'

export function usePrintable() {
  return useQuery({
    queryKey: ['studio', 'catalogue'],
    queryFn: () => api.get<{ items: Product[] }>('/products?printable=true&limit=48'),
    select: (data) => data.items.filter((p) => p.customization.enabled),
    staleTime: 5 * 60_000,
  })
}

/** One garment as a choice: its real photograph, its name and what it costs. */
export function GarmentChoices({ current }: { current?: string }) {
  const { locale, pick, isHy } = useI18n()
  const printable = usePrintable()
  // A word and drawing begun on the home page go with whichever garment is picked.
  const { search } = useLocation()

  if (printable.isLoading) return <LoadingState />
  if (printable.isError) return <ErrorState error={printable.error} onRetry={() => printable.refetch()} />

  return (
    <div className="garments">
      {(printable.data ?? []).map((product) => (
        <Link
          key={product.id}
          to={'/studio/' + product.slug + (current ? '' : search)}
          className="garment"
          aria-current={product.slug === current || undefined}
          data-testid="garment-choice"
        >
          <span className="garment__photo">
            <img src={product.colors[0]?.mockups?.FRONT ?? product.images[0]?.url} alt="" loading="lazy" width={400} height={460} />
          </span>
          <strong>{pick(product, 'name')}</strong>
          <span className="numeric">
            {formatPrice(product.basePrice, locale)} {isHy ? '+ տպագրություն' : '+ printing'}
          </span>
        </Link>
      ))}
    </div>
  )
}
