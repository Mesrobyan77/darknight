import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { formatPrice } from '../../lib/format'
import type { Product } from '../../lib/types'
import { ErrorState, LoadingState } from '../../components/ui/Feedback'
import { DataView, Pager, SearchInput, Toolbar } from '../../components/admin/DataView'
import { useAdminPage } from './AdminLayout'
import { IconPlus } from '../../components/ui/Icons'

type AdminProduct = Product & { active: boolean; variantCount: number }

export default function Products() {
  const { locale, isHy, pick } = useI18n()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(params.get('search') ?? '')
  const page = Number(params.get('page') ?? 1)

  useAdminPage(
    {
      title: 'Products',
      titleHy: 'Ապրանքներ',
      crumbs: ['Dashboard', 'Products'],
      actions: (
        <Link to="/admin/products/new" className="btn btn--primary btn--sm">
          <IconPlus size={15} />
          <span className="hidden sm:inline">{isHy ? 'Նոր ապրանք' : 'New product'}</span>
        </Link>
      ),
    },
    [isHy],
  )

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    setParams(next, { replace: true })
  }

  const query = useQuery({
    queryKey: ['admin', 'products', page, params.get('search')],
    queryFn: () =>
      api.get<{ items: AdminProduct[]; page: number; total: number; totalPages: number }>(
        '/admin/products?' +
          new URLSearchParams({
            page: String(page),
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
        <SearchInput value={search} onChange={setSearch} placeholder={isHy ? 'Անվանում...' : 'Product name...'} />
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => setParam('search', search.trim())}>
          {isHy ? 'Որոնել' : 'Search'}
        </button>
        <span className="meta numeric ml-auto">
          {data.total} {isHy ? 'ապրանք' : 'products'}
        </span>
      </Toolbar>

      <DataView
        empty={data.items.length === 0}
        headers={[
          '',
          isHy ? 'Անվանում' : 'Product',
          isHy ? 'Տեսակ' : 'Type',
          isHy ? 'Տարբերակներ' : 'Variants',
          isHy ? 'Գին' : 'Price',
          isHy ? 'Կարգավիճակ' : 'Status',
        ]}
        rows={data.items.map((product) => (
          <tr key={product.id}>
            <td>
              <span className="kpi__thumb">
                {product.images[0]?.url && <img src={product.images[0].url} alt="" loading="lazy" />}
              </span>
            </td>
            <td>
              <Link to={'/admin/products/' + product.id} className="link font-bold">
                {pick(product, 'name')}
              </Link>
              <span className="meta block">{product.slug}</span>
            </td>
            <td className="meta">{product.type.replace(/_/g, ' ')}</td>
            <td className="numeric">{product.variantCount}</td>
            <td className="numeric">{formatPrice(product.basePrice, locale)}</td>
            <td>
              <span className={'badge ' + (product.active ? 'badge--ok' : '')}>
                {product.active ? (isHy ? 'Ակտիվ' : 'Active') : isHy ? 'Թաքցված' : 'Hidden'}
              </span>
            </td>
          </tr>
        ))}
        cards={data.items.map((product) => (
          <Link key={product.id} to={'/admin/products/' + product.id} className="row-card">
            <div className="row-card__head">
              <span className="row-card__id">{pick(product, 'name')}</span>
              <span className={'badge ' + (product.active ? 'badge--ok' : '')}>
                {product.active ? 'ACTIVE' : 'HIDDEN'}
              </span>
            </div>
            <dl className="row-card__meta">
              <div>
                <dt>{isHy ? 'Տեսակ' : 'Type'}</dt>
                <dd>{product.type.replace(/_/g, ' ')}</dd>
              </div>
              <div>
                <dt>{isHy ? 'Տարբերակներ' : 'Variants'}</dt>
                <dd>{product.variantCount}</dd>
              </div>
              <div>
                <dt>{isHy ? 'Գին' : 'Price'}</dt>
                <dd className="font-bold">{formatPrice(product.basePrice, locale)}</dd>
              </div>
            </dl>
          </Link>
        ))}
      />

      <Pager page={data.page} totalPages={data.totalPages} onChange={(next) => setParam('page', String(next))} />
    </>
  )
}
