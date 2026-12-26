import { BRAND } from '../lib/brand'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'

import { api } from '../lib/api'
import { loud, useI18n } from '../lib/i18n'
import { categoryPhoto } from '../lib/categoryPhoto'
import { useShopFilters, type SortKey } from '../hooks/useShopFilters'
import type { Category, Facets, Paged, Product } from '../lib/types'
import ProductCard, { ProductCardSkeleton } from '../components/product/ProductCard'
import { FilterPanel, FilterSheet } from '../components/product/Filters'
import { EmptyState, ErrorState, Seo } from '../components/ui/Feedback'
import { IconFilter, IconGrid, IconTag } from '../components/ui/Icons'

const PAGE_SIZE = 12

/** Cards cycle through three shapes so the grid never reads as a repeating module. */
function variantFor(index: number) {
  const position = index % 5
  if (position === 0) return 'split' as const
  if (position === 1) return 'image' as const
  return 'default' as const
}

export default function Shop() {
  const { category } = useParams()
  const { t, locale, pick, isHy } = useI18n()
  const filters = useShopFilters()
  const [sheetOpen, setSheetOpen] = useState(false)

  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<{ items: Category[] }>('/categories'),
  })

  const facets = useQuery({
    queryKey: ['facets'],
    queryFn: () => api.get<Facets>('/products/facets'),
    staleTime: 5 * 60_000,
  })

  const activeCategory = categories.data?.items.find((c) => c.slug === category)

  const products = useInfiniteQuery({
    queryKey: ['products', category ?? 'all', filters.toQuery()],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      api.get<Paged<Product>>(
        '/products?' + filters.toQuery({ page: pageParam, limit: PAGE_SIZE, category }),
      ),
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
  })

  const items = products.data?.pages.flatMap((page) => page.items) ?? []
  const total = products.data?.pages[0]?.total ?? 0

  // A tab that would show the very same garments looks broken, so only those that choose are shown.
  const { audience, printable } = filters.filters
  const kinds = facets.data?.audiences ?? []
  const audiences = (['WOMEN', 'MEN', 'KIDS'] as const).filter((a) => a === audience || (kinds.includes(a) && kinds.length > 1))
  const askPrintable = Boolean(printable || facets.data?.printableDiffers)
  const AUDIENCE = { WOMEN: isHy ? 'Կանանց' : 'Women', MEN: isHy ? 'Տղամարդկանց' : 'Men', KIDS: isHy ? 'Մանկական' : 'Kids' }

  const title = activeCategory ? pick(activeCategory, 'name') : t('shop.title')

  const sortOptions: Array<{ value: SortKey; label: string }> = [
    { value: 'featured', label: t('shop.sortFeatured') },
    { value: 'newest', label: t('shop.sortNewest') },
    { value: 'price-asc', label: t('shop.sortPriceAsc') },
    { value: 'price-desc', label: t('shop.sortPriceDesc') },
    { value: 'name', label: t('shop.sortName') },
  ]

  return (
    <div className="shell shop-page">
      <Seo
        title={title + ' — ' + BRAND}
        description={
          activeCategory
            ? pick(activeCategory, 'description')
            : isHy
              ? 'Դիտիր ամբողջ կոլեկցիան՝ հուդիներ, շապիկներ, օվերսայզ և սվիտշոթներ։'
              : 'Browse the full collection: hoodies, t-shirts, oversized and sweatshirts.'
        }
        path={category ? '/shop/' + category : '/shop'}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: window.location.origin + '/' },
            { '@type': 'ListItem', position: 2, name: 'Shop', item: window.location.origin + '/shop' },
            ...(activeCategory
              ? [
                  {
                    '@type': 'ListItem',
                    position: 3,
                    name: activeCategory.name,
                    item: window.location.origin + '/shop/' + activeCategory.slug,
                  },
                ]
              : []),
          ],
        }}
      />

      <div className="shop">
        <header className="shop__head">
          <div>
            <h1 className="shop__title" lang={locale}>
              {loud(title)}
            </h1>
          </div>

          <div className="shop__toolbar">
            <span className="meta hidden sm:inline numeric">
              {total} {t('shop.results')}
            </span>

            <label className="sr-only" htmlFor="shop-sort">
              {t('shop.sort')}
            </label>
            <select
              id="shop-sort"
              className="select w-auto"
              value={filters.filters.sort}
              onChange={(e) => filters.setParam('sort', e.target.value)}
            >
              {sortOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="btn btn--ghost btn--sm lg:hidden"
              onClick={() => setSheetOpen(true)}
              aria-haspopup="dialog"
            >
              <IconFilter size={16} />
              {t('shop.filters')}
              {filters.activeCount > 0 && <span className="badge badge--solid">{filters.activeCount}</span>}
            </button>
          </div>
        </header>

        {/* On a phone the kinds of clothes are pictures to tap; the wide page has them in the rail. */}
        <nav className="shop__kinds" aria-label={isHy ? 'Տեսակներ' : 'Kinds'} data-testid="shop-kinds">
          <Link to="/shop" aria-current={!category ? 'page' : undefined}>
            <span><IconGrid size={26} /></span>
            {isHy ? 'Ամբողջը' : 'Everything'}
          </Link>
          {categories.data?.items.filter((c) => c.productCount > 0).map((c) => (
            <Link key={c.id} to={'/shop/' + c.slug} aria-current={c.slug === category ? 'page' : undefined}>
              <span>{categoryPhoto(c) ? <img src={categoryPhoto(c)} alt="" loading="lazy" /> : <IconTag size={26} />}</span>
              {pick(c, 'name')}
            </Link>
          ))}
        </nav>

        {(audiences.length > 0 || askPrintable) && (
        <nav className="sf-tabs" aria-label={isHy ? 'Ում համար' : 'Audience'} data-testid="audience-tabs">
          {[{ value: '', label: isHy ? 'Բոլորը' : 'All' }, ...audiences.map((a) => ({ value: a, label: AUDIENCE[a] }))].map(({ value, label }) => (
            <a
              key={value}
              href="#"
              aria-current={(audience ?? '') === value}
              onClick={(e) => {
                e.preventDefault()
                filters.setParam('audience', value || undefined)
              }}
            >
              {label}
            </a>
          ))}
          {askPrintable && <a
            href="#"
            aria-current={Boolean(printable)}
            onClick={(e) => {
              e.preventDefault()
              filters.setParam('printable', filters.filters.printable ? undefined : 'true')
            }}
          >
            {isHy ? 'Տպագրվող' : 'Printable'}
          </a>}
        </nav>
        )}

        {/* Desktop rail. On mobile the same controls live in a bottom sheet. */}
        <aside className="hidden lg:block">
          <div className="mb-5 flex items-center justify-between">
            <p className="eyebrow">{t('shop.filters')}</p>
            {filters.activeCount > 0 && (
              <button type="button" className="btn btn--quiet btn--sm" onClick={filters.clear}>
                {t('shop.clear')}
              </button>
            )}
          </div>
          <FilterPanel facets={facets.data} categories={categories.data?.items} filters={filters} />
        </aside>

        <div>
          {products.isError && <ErrorState error={products.error} onRetry={() => products.refetch()} />}

          {products.isLoading && (
            <div className="shop__grid">
              {Array.from({ length: 5 }).map((_, i) => (
                <ProductCardSkeleton key={i} variant={variantFor(i)} />
              ))}
            </div>
          )}

          {!products.isLoading && items.length === 0 && !products.isError && (
            <EmptyState
              title={t('shop.empty')}
              action={
                filters.activeCount > 0 ? (
                  <button type="button" className="btn btn--primary" onClick={filters.clear}>
                    {t('shop.emptyCta')}
                  </button>
                ) : undefined
              }
            />
          )}

          {items.length > 0 && (
            <div className="shop__grid">
              {items.map((product, index) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  index={index}
                  variant={variantFor(index)}
                  priority={index < 2}
                />
              ))}
            </div>
          )}

          {products.hasNextPage && (
            <div className="mt-8 flex justify-center">
              <button
                type="button"
                className="btn btn--ghost btn--lg"
                onClick={() => products.fetchNextPage()}
                data-busy={products.isFetchingNextPage}
                disabled={products.isFetchingNextPage}
              >
                {t('shop.loadMore')}
              </button>
            </div>
          )}
        </div>
      </div>

      <FilterSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        total={total}
        facets={facets.data}
        categories={categories.data?.items}
        filters={filters}
      />
    </div>
  )
}
