import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { adminError } from '../../lib/adminError'
import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { toast } from '../../store/toast'
import { ErrorState, LoadingState } from '../../components/ui/Feedback'
import { DataView, Pager, SearchInput, Toolbar } from '../../components/admin/DataView'
import { useAdminPage } from './AdminLayout'
import { IconAlert } from '../../components/ui/Icons'

interface InventoryRow {
  id: string
  variantId: string
  productName: string
  productSlug?: string
  sku: string
  color: string
  colorHex: string
  size: string
  stock: number
  reserved: number
  available: number
  lowStockThreshold: number
  low: boolean
}

export default function Inventory() {
  const { isHy } = useI18n()
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(params.get('search') ?? '')

  const page = Number(params.get('page') ?? 1)
  const lowOnly = params.get('lowOnly') === 'true'

  useAdminPage({ title: 'Inventory', titleHy: 'Պահեստ', crumbs: ['Dashboard', 'Inventory'] }, [])

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    setParams(next, { replace: true })
  }

  const query = useQuery({
    queryKey: ['admin', 'inventory', page, lowOnly, params.get('search')],
    queryFn: () =>
      api.get<{ items: InventoryRow[]; page: number; total: number; totalPages: number }>(
        '/admin/inventory?' +
          new URLSearchParams({
            page: String(page),
            ...(lowOnly ? { lowOnly: 'true' } : {}),
            ...(params.get('search') ? { search: params.get('search')! } : {}),
          }),
      ),
    placeholderData: keepPreviousData,
  })

  const adjust = useMutation({
    mutationFn: ({ variantId, stock }: { variantId: string; stock: number }) =>
      api.patch('/admin/inventory/' + variantId, { stock }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin'] })
      toast.success(isHy ? 'Պահեստը թարմացվեց' : 'Stock updated')
    },
    onError: (error) => toast.error(adminError(error, isHy)),
  })

  if (query.isLoading) return <LoadingState />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />

  const data = query.data!

  /** Commits a stock edit only when the value actually changed. */
  const commitStock = (row: InventoryRow, field: HTMLInputElement) => {
    const next = Number(field.value)
    // An emptied box is not "none left".
    if (!field.value.trim() || !Number.isInteger(next) || next < 0) {
      field.value = String(row.stock)
      toast.error(isHy ? 'Գրիր ամբողջ թիվ՝ 0 կամ ավելի։ Պահեստը չի փոխվել։' : 'Type a whole number, 0 or more. The stock is as it was.')
      return
    }
    if (next === row.stock) return
    adjust.mutate({ variantId: row.variantId, stock: next })
  }

  return (
    <>
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} onSearch={(text) => setParam('search', text)} placeholder={isHy ? 'SKU կամ ապրանք...' : 'SKU or product...'} />
        <button
          type="button"
          className="chip"
          aria-pressed={lowOnly}
          onClick={() => setParam('lowOnly', lowOnly ? '' : 'true')}
        >
          <IconAlert size={13} />
          {isHy ? 'Միայն քիչ պաշար' : 'Low stock only'}
        </button>
        <span className="meta numeric ml-auto">
          {data.total} {isHy ? 'տարբերակ' : 'variants'}
        </span>
      </Toolbar>

      <DataView
        empty={data.items.length === 0}
        headers={[
          isHy ? 'Ապրանք' : 'Product',
          'SKU',
          isHy ? 'Գույն' : 'Color',
          isHy ? 'Չափս' : 'Size',
          isHy ? 'Պահեստ' : 'Stock',
          isHy ? 'Ամրագրված' : 'Reserved',
          isHy ? 'Հասանելի' : 'Available',
        ]}
        rows={data.items.map((row) => (
          <tr key={row.id}>
            <td>
              {row.productName}
              {row.low && <span className="badge badge--warn ml-2">{isHy ? 'Քիչ' : 'Low'}</span>}
            </td>
            <td className="meta">{row.sku}</td>
            <td>
              <span className="flex items-center gap-2">
                <span className="swatch pointer-events-none" style={{ background: row.colorHex }} aria-hidden="true" />
                {row.color}
              </span>
            </td>
            <td className="numeric">{row.size}</td>
            <td>
              {/* Editing stock here writes an audited inventory transaction server-side. */}
              <input
                type="number"
                min={0}
                className="input numeric w-24 py-1"
                defaultValue={row.stock}
                onBlur={(event) => commitStock(row, event.target)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur()
                }}
                aria-label={(isHy ? 'Պահեստ ' : 'Stock for ') + row.sku}
              />
            </td>
            <td className="numeric text-ink-muted">{row.reserved}</td>
            <td className="numeric font-bold">{row.available}</td>
          </tr>
        ))}
        cards={data.items.map((row) => (
          <div key={row.id} className="row-card">
            <div className="row-card__head">
              <span className="row-card__id">{row.sku}</span>
              {row.low && <span className="badge badge--warn">{isHy ? 'Քիչ պաշար' : 'Low stock'}</span>}
            </div>
            <p className="text-step--1">{row.productName}</p>
            <p className="cart-line__spec">
              <span className="swatch pointer-events-none" style={{ background: row.colorHex }} aria-hidden="true" />
              {row.color}
              <span className="slash">·</span>
              {row.size}
            </p>
            <dl className="row-card__meta">
              <div>
                <dt>{isHy ? 'Ամրագրված' : 'Reserved'}</dt>
                <dd>{row.reserved}</dd>
              </div>
              <div>
                <dt>{isHy ? 'Հասանելի' : 'Available'}</dt>
                <dd className="font-bold">{row.available}</dd>
              </div>
            </dl>
            <label className="field">
              <span className="field__label">{isHy ? 'Պահեստ' : 'Stock'}</span>
              <input
                type="number"
                min={0}
                className="input numeric"
                defaultValue={row.stock}
                onBlur={(event) => commitStock(row, event.target)}
              />
            </label>
          </div>
        ))}
      />

      <Pager page={data.page} totalPages={data.totalPages} onChange={(next) => setParam('page', String(next))} />
    </>
  )
}
