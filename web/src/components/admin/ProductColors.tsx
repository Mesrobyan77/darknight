import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { adminError } from '../../lib/adminError'
import { useI18n } from '../../lib/i18n'
import { confirmDialog } from '../../store/confirm'
import { toast } from '../../store/toast'
import ImageField from './ImageField'

const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const

export interface AdminVariant {
  id: string
  color: string
  colorHy: string
  colorHex: string
  size: string
  sku: string
  price: number
  priceModifier: number
  images?: string[]
  active: boolean
  stock: number
  reserved: number
}

interface Draft {
  color: string
  colorHy: string
  colorHex: string
  images: string[]
  active: boolean
  sizes: Array<{ size: string; price: number }>
  stock: number
}

/** Colours, their photos, sizes and prices. Each colour is saved on its own. */
export default function ProductColors({ productId, basePrice, variants }: { productId: string; basePrice: number; variants: AdminVariant[] }) {
  const { isHy } = useI18n()
  const [adding, setAdding] = useState(false)
  const colors = [...new Set(variants.map((v) => v.color))]

  return (
    <section className="chart-card" data-testid="product-colors">
      <div className="chart-card__head">
        <h2 className="chart-card__title">{isHy ? 'Գույներ, նկարներ, չափսեր, գներ' : 'Colours, photos, sizes, prices'}</h2>
        {!adding && (
          <button type="button" className="btn btn--sm" onClick={() => setAdding(true)} data-testid="color-add">
            + {isHy ? 'Ավելացնել գույն' : 'Add colour'}
          </button>
        )}
      </div>
      <div className="chart-card__body grid gap-6">
        {colors.length === 0 && !adding && (
          <p className="field__hint">
            {isHy ? 'Ապրանքը խանութում կերևա, երբ ավելացնես գոնե մեկ գույն։' : 'The product appears in the shop once it has at least one colour.'}
          </p>
        )}
        {(adding || colors.length === 0) && (
          <Color
            key="new"
            productId={productId}
            onDone={() => setAdding(false)}
            initial={{ color: '', colorHy: '', colorHex: '#ffffff', images: [], active: true, stock: 0, sizes: ['S', 'M', 'L', 'XL'].map((size) => ({ size, price: basePrice })) }}
            basePrice={basePrice}
          />
        )}
        {colors.map((name) => {
          const rows = variants.filter((v) => v.color === name)
          const shown = rows.some((v) => v.active)
          return (
            <Color
              key={name}
              productId={productId}
              current={name}
              basePrice={basePrice}
              initial={{
                color: name,
                colorHy: rows[0].colorHy,
                colorHex: rows[0].colorHex,
                images: rows[0].images ?? [],
                active: shown,
                stock: 0,
                // Sizes taken off sale stay in the list of rows; they are simply unticked here.
                sizes: rows.filter((v) => v.active || !shown).map((v) => ({ size: v.size, price: v.price + v.priceModifier })),
              }}
            />
          )
        })}
      </div>
    </section>
  )
}

function Color({ productId, current, initial, basePrice, onDone }: { productId: string; current?: string; initial: Draft; basePrice: number; onDone?: () => void }) {
  const { isHy } = useI18n()
  const queryClient = useQueryClient()
  const [d, setD] = useState<Draft>(initial)
  const signature = JSON.stringify(initial)
  // Follows the server after a save or a change of the product price.
  useEffect(() => setD(JSON.parse(signature) as Draft), [signature])

  const path = '/admin/products/' + productId + '/colors'
  const fail = (error: unknown) => void toast.error(adminError(error, isHy))
  const done = (message: string) => {
    void queryClient.invalidateQueries({ queryKey: ['admin'] })
    toast.success(message)
    onDone?.()
  }
  const save = useMutation({
    mutationFn: () => {
      const body = { ...d, stock: isNewSize ? d.stock : 0, colorHy: d.colorHy.trim() || d.color, color: d.color.trim() || d.colorHy, images: d.images.filter(Boolean) }
      return current ? api.put(path + '/' + encodeURIComponent(current), body) : api.post(path, body)
    },
    onSuccess: () => done(isHy ? 'Պահպանված է' : 'Saved'),
    onError: fail,
  })
  const remove = useMutation({
    mutationFn: () => api.delete(path + '/' + encodeURIComponent(current!)),
    onSuccess: () => done(isHy ? 'Գույնը ջնջված է' : 'Colour deleted'),
    onError: fail,
  })

  const has = (size: string) => d.sizes.find((s) => s.size === size)
  const isNewSize = d.sizes.some((s) => !initial.sizes.some((x) => x.size === s.size)) || !current

  return (
    <div className="grid gap-4 border-b border-line-faint pb-5 last:border-0" data-testid={'color-' + (current ?? 'new')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <strong className="flex items-center gap-2">
          <span className="swatch pointer-events-none" style={{ background: d.colorHex }} aria-hidden="true" />
          {(isHy ? d.colorHy : d.color) || (isHy ? 'Նոր գույն' : 'New colour')}
        </strong>
        <div className="flex gap-2">
          {current ? (
            <button
              type="button"
              className="btn btn--sm"
              disabled={remove.isPending}
              onClick={async () => {
                const ok = await confirmDialog({
                  title: isHy ? 'Ջնջե՞լ այս գույնը' : 'Delete this colour?',
                  message: isHy ? 'Կջնջվեն նաև նրա չափսերն ու պահեստի թվերը։' : 'Its sizes and stock go with it.',
                  confirmLabel: isHy ? 'Ջնջել' : 'Delete',
                  danger: true,
                })
                if (ok) remove.mutate()
              }}
            >
              {isHy ? 'Ջնջել' : 'Delete'}
            </button>
          ) : (
            onDone && (
              <button type="button" className="btn btn--sm" onClick={onDone}>
                {isHy ? 'Չեղարկել' : 'Cancel'}
              </button>
            )
          )}
          <button
            type="button"
            className="btn btn--primary btn--sm"
            disabled={save.isPending || d.sizes.length === 0 || !(d.color.trim() || d.colorHy.trim())}
            onClick={() => {
              const empty = d.sizes.find((s) => !(s.price > 0))
              if (empty) toast.error(isHy ? 'Գրիր ' + empty.size + ' չափսի գինը։' : 'Enter a price for size ' + empty.size + '.')
              else if (isNewSize && !(Number.isInteger(d.stock) && d.stock >= 0)) toast.error(isHy ? 'Քանակը գրիր ամբողջ թվով՝ 0 կամ ավելի։' : 'The stock must be a whole number, 0 or more.')
              else save.mutate()
            }}
            data-testid="color-save"
          >
            {isHy ? 'Պահպանել գույնը' : 'Save colour'}
          </button>
        </div>
      </div>

      <div className="field-grid field-grid--3">
        <label className="field">
          <span className="field__label">{isHy ? 'Գույնի անուն (HY)' : 'Colour name (HY)'}</span>
          <input className="input" lang="hy" value={d.colorHy} onChange={(e) => setD({ ...d, colorHy: e.target.value })} />
        </label>
        <label className="field">
          <span className="field__label">{isHy ? 'Գույնի անուն (EN)' : 'Colour name (EN)'}</span>
          <input className="input" value={d.color} onChange={(e) => setD({ ...d, color: e.target.value })} />
        </label>
        <label className="field">
          <span className="field__label">{isHy ? 'Գույն' : 'Colour'}</span>
          <input type="color" className="input color-input" value={d.colorHex} onChange={(e) => setD({ ...d, colorHex: e.target.value })} />
        </label>
      </div>

      <div className="grid gap-3">
        <span className="field__label">{isHy ? 'Խանութի նկարներ (առաջինը գլխավորն է)' : 'Shop photos (the first one leads)'}</span>
        {d.images.map((url, i) => (
          <div key={i} className="photo-row">
            <ImageField label={(isHy ? 'Նկար ' : 'Photo ') + (i + 1)} value={url} onChange={(v) => setD({ ...d, images: v ? d.images.map((x, j) => (j === i ? v : x)) : d.images.filter((_, j) => j !== i) })} />
            {i > 0 && (
              <button type="button" className="btn btn--sm" onClick={() => setD({ ...d, images: [url, ...d.images.filter((_, j) => j !== i)] })}>
                {isHy ? 'Դարձնել գլխավոր' : 'Make first'}
              </button>
            )}
          </div>
        ))}
        {d.images.length < 12 && !d.images.includes('') && (
          <button type="button" className="btn btn--sm w-fit" onClick={() => setD({ ...d, images: [...d.images, ''] })}>
            + {isHy ? 'Ավելացնել նկար' : 'Add photo'}
          </button>
        )}
      </div>

      <div className="grid gap-2">
        <span className="field__label">{isHy ? 'Չափսեր և գին (AMD)' : 'Sizes and price (AMD)'}</span>
        <div className="size-prices">
          {SIZES.map((size) => {
            const row = has(size)
            return (
              <div key={size} className="size-price">
                <label className="check">
                  <input
                    type="checkbox"
                    checked={Boolean(row)}
                    onChange={(e) => setD({ ...d, sizes: e.target.checked ? [...d.sizes, { size, price: basePrice }] : d.sizes.filter((s) => s.size !== size) })}
                  />
                  <span>{size}</span>
                </label>
                <input
                  type="number"
                  min={0}
                  className="input numeric"
                  aria-label={(isHy ? 'Գին ' : 'Price ') + size}
                  disabled={!row}
                  value={row && !Number.isNaN(row.price) ? row.price : ''}
                  aria-invalid={Boolean(row && !(row.price > 0))}
                  onChange={(e) => setD({ ...d, sizes: d.sizes.map((s) => (s.size === size ? { ...s, price: e.target.value === '' ? NaN : Number(e.target.value) } : s)) })}
                />
              </div>
            )
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-4">
        {isNewSize && (
          <label className="field">
            <span className="field__label">{isHy ? 'Քանակ ամեն նոր չափսից' : 'Stock for each new size'}</span>
            <input type="number" min={0} className="input numeric" value={Number.isNaN(d.stock) ? '' : d.stock} aria-invalid={!(Number.isInteger(d.stock) && d.stock >= 0)} onChange={(e) => setD({ ...d, stock: e.target.value === '' ? NaN : Number(e.target.value) })} />
          </label>
        )}
        <label className="check">
          <input type="checkbox" checked={d.active} onChange={(e) => setD({ ...d, active: e.target.checked })} />
          <span>{isHy ? 'Երևում է խանութում' : 'Shown in the shop'}</span>
        </label>
      </div>
    </div>
  )
}
