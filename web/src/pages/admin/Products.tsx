import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { adminError } from '../../lib/adminError'
import { useAuthStore } from '../../store/auth'
import { toast } from '../../store/toast'
import { confirmDialog } from '../../store/confirm'
import { TYPE_HY, askDelete, deleteError } from './ProductEdit'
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

  const queryClient = useQueryClient()
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['admin', 'products'] })
  const toggle = useMutation({
    mutationFn: (p: AdminProduct) => api.put('/admin/products/' + p.id, { active: !p.active }),
    onSuccess: refresh,
    onError: (error) => toast.error(adminError(error, isHy)),
  })
  const remove = useMutation({
    mutationFn: (p: AdminProduct) => api.delete('/admin/products/' + p.id),
    onSuccess: () => {
      refresh()
      toast.success(isHy ? 'Ապրանքը ջնջված է' : 'Product deleted')
    },
    onError: (error) => toast.error(deleteError(error, isHy)),
  })
  const retire = useMutation({
    mutationFn: () => api.post<{ hidden: number }>('/admin/products/retire-first'),
    onSuccess: ({ hidden }) => {
      refresh()
      void queryClient.invalidateQueries({ queryKey: ['categories'] })
      toast.success(isHy ? hidden + ' հին ապրանք թաքցված է' : hidden + ' old products hidden')
    },
    onError: (error) =>
      toast.error(
        isHy && (error as { status?: number }).status === 409
          ? 'Նախ ցույց տուր նոր հագուստից գոնե մեկը և գրիր դրա քանակը, այլապես խանութը դատարկ կմնա։'
          : adminError(error, isHy),
      ),
  })
  const canWrite = useAuthStore((s) => s.can('products:write'))
  const actions = (product: AdminProduct) => canWrite && (
    <div className="flex gap-2">
      <button type="button" className="btn btn--sm" disabled={toggle.isPending} onClick={() => toggle.mutate(product)}>
        {product.active ? (isHy ? 'Թաքցնել' : 'Hide') : isHy ? 'Ցույց տալ' : 'Show'}
      </button>
      <button
        type="button"
        className="btn btn--sm"
        disabled={remove.isPending}
        onClick={async () => {
          if (await askDelete(isHy)) remove.mutate(product)
        }}
      >
        {isHy ? 'Ջնջել' : 'Delete'}
      </button>
    </div>
  )

  if (query.isLoading) return <LoadingState />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />

  const data = query.data!

  return (
    <>
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} onSearch={(text) => setParam('search', text)} placeholder={isHy ? 'Անվանում...' : 'Product name...'} />
        {canWrite && <button
          type="button"
          className="btn btn--sm btn--ghost"
          data-testid="retire-first"
          disabled={retire.isPending}
          onClick={async () => {
            const sure = await confirmDialog({
              title: isHy ? 'Թաքցնե՞լ բոլոր հին ապրանքները' : 'Hide all the old products?',
              message: isHy
                ? 'Խանութից կանհետանան առաջին ապրանքներն իրենց լուսանկարներով և դատարկ մնացած բաժինները։ Պատվերներն ու տպագրական ֆայլերը կմնան։ Ցանկացածը հետո կարող ես նորից ցույց տալ։'
                : 'The first products, their photographs and the sections left empty go from the shop. Orders and print files stay. Any of them can be shown again.',
              confirmLabel: isHy ? 'Թաքցնել' : 'Hide',
              cancelLabel: isHy ? 'Չեղարկել' : 'Cancel',
            })
            if (sure) retire.mutate()
          }}
        >
          {isHy ? 'Թաքցնել հին ապրանքները' : 'Hide old products'}
        </button>}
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
          '',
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
            <td className="meta">{isHy ? TYPE_HY[product.type] : product.type.replace(/_/g, ' ')}</td>
            <td className="numeric">{product.variantCount}</td>
            <td className="numeric">{formatPrice(product.basePrice, locale)}</td>
            <td>
              <span className={'badge ' + (product.active ? 'badge--ok' : '')}>
                {product.active ? (isHy ? 'Ակտիվ' : 'Active') : isHy ? 'Թաքցված' : 'Hidden'}
              </span>
            </td>
            <td>{actions(product)}</td>
          </tr>
        ))}
        cards={data.items.map((product) => (
          <div key={product.id} className="grid gap-2">
          <Link to={'/admin/products/' + product.id} className="row-card">
            <div className="row-card__head">
              <span className="row-card__id">{pick(product, 'name')}</span>
              <span className={'badge ' + (product.active ? 'badge--ok' : '')}>
                {product.active ? (isHy ? 'Ակտիվ' : 'ACTIVE') : isHy ? 'Թաքցված' : 'HIDDEN'}
              </span>
            </div>
            <dl className="row-card__meta">
              <div>
                <dt>{isHy ? 'Տեսակ' : 'Type'}</dt>
                <dd>{isHy ? TYPE_HY[product.type] : product.type.replace(/_/g, ' ')}</dd>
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
          {actions(product)}
          </div>
        ))}
      />

      <Pager page={data.page} totalPages={data.totalPages} onChange={(next) => setParam('page', String(next))} />
    </>
  )
}
