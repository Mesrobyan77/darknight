import { useEffect, useRef, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'
import SizeChart from '../product/SizeChart'
import { useI18n } from '../../lib/i18n'
import { formatPrice } from '../../lib/format'
import { quantityDiscount } from '../../lib/discount'
import type { DeliveryOption, PriceBreakdownLine, QuantityTier } from '../../lib/types'
import { useEditorStore } from '../../store/editor'
import { IconClose, IconMinus, IconPlus } from '../ui/Icons'

export interface OrderSize {
  variantId: string
  quantity: number
}

/**
 * Last look before the cart: how the print sits on the garment, the size, and what it
 * will cost with delivery. The size is never assumed, so nobody orders an XS by accident.
 */
export default function ReviewDialog({
  buildPreview,
  total,
  breakdown,
  busy,
  onConfirm,
  onClose,
}: {
  buildPreview: () => Promise<string[]>
  total?: number
  breakdown?: PriceBreakdownLine[]
  busy: boolean
  onConfirm: (sizes: OrderSize[]) => void
  onClose: () => void
}) {
  const { t, locale, isHy, pick } = useI18n()
  const [previews, setPreviews] = useState<string[]>([])
  // Teams and families order one design in several sizes at once.
  const [several, setSeveral] = useState(false)
  const [counts, setCounts] = useState<Record<string, number>>({})
  const closeRef = useRef<HTMLButtonElement>(null)

  const product = useEditorStore((s) => s.product)
  const color = useEditorStore((s) => s.activeColor())
  const sizeIndex = useEditorStore((s) => s.sizeIndex)
  const confirmed = useEditorStore((s) => s.sizeConfirmed)
  const quantity = useEditorStore((s) => s.quantity)
  const setSizeIndex = useEditorStore((s) => s.setSizeIndex)

  const delivery = useQuery({
    queryKey: ['delivery-options'],
    queryFn: () => api.get<{ methods: DeliveryOption[]; quantityTiers?: QuantityTier[] }>('/settings/delivery'),
  })

  const printConfiguration = useEditorStore((s) => s.printConfiguration)
  const premiumPrint = useEditorStore((s) => s.premiumPrint)

  const chosen: OrderSize[] = several
    ? (color?.sizes ?? []).filter((s) => counts[s.variantId]).map((s) => ({ variantId: s.variantId, quantity: counts[s.variantId] }))
    : confirmed && color?.sizes[sizeIndex]
      ? [{ variantId: color.sizes[sizeIndex].variantId, quantity }]
      : []
  const pieces = chosen.reduce((sum, s) => sum + s.quantity, 0)

  // Several sizes are priced by the server too: some sizes cost more than others.
  const mixed = useQuery({
    queryKey: ['quote', 'sizes', product?.id, chosen, printConfiguration, premiumPrint],
    enabled: several && chosen.length > 0,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const quotes = await Promise.all(
        chosen.map((s) =>
          api.post<{ quote: { lineTotal: number } }>('/cart/quote', { productId: product!.id, ...s, printConfiguration, premiumPrint }),
        ),
      )
      return quotes.reduce((sum, q) => sum + q.quote.lineTotal, 0)
    },
  })
  const amount = several ? (chosen.length ? mixed.data : undefined) : total
  // The cart takes the shop's discount for many pieces off this sum; it is shown here already.
  const count = several ? pieces : quantity
  const { percent, discount } = quantityDiscount(delivery.data?.quantityTiers, count, amount ?? 0)
  const due = amount !== undefined ? amount - discount : undefined
  const setCount = (variantId: string, value: number, max: number) =>
    setCounts((c) => ({ ...c, [variantId]: Math.max(0, Math.min(max, value)) }))

  useEffect(() => {
    let live = true
    void buildPreview().then((urls) => live && setPreviews(urls), () => undefined)
    return () => {
      live = false
    }
    // The artwork cannot change while the dialog is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      previous?.focus?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal review" role="dialog" aria-modal="true" aria-labelledby="review-title" data-testid="review-dialog">
        <div className="review__head">
          <h2 id="review-title" className="modal__title">
            {isHy ? 'Այսպես կերևա' : 'This is how it will look'}
          </h2>
          <button type="button" ref={closeRef} className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            <IconClose />
          </button>
        </div>

        <div className="review__photo">
          {previews.map((url, i) => (
            <img key={i} src={url} alt={(product && pick(product, 'name')) || ''} data-testid={i === 0 ? 'review-preview' : 'review-preview-back'} />
          ))}
        </div>

        <div>
          <p className="review__label">{isHy ? 'Ընտրիր չափսը' : 'Choose your size'}</p>
          {!several && (
          <div className="options__sizes">
            {(color?.sizes ?? []).map((option, index) => (
              <button
                key={option.variantId}
                type="button"
                className="filters__size"
                aria-pressed={confirmed && index === sizeIndex}
                disabled={!option.inStock}
                onClick={() => setSizeIndex(index)}
              >
                {option.size}
              </button>
            ))}
          </div>
          )}
          <SizeChart rows={product?.sizeChart} />
          {several && (
            <ul className="size-counts" data-testid="size-counts">
              {(color?.sizes ?? []).map((option) => {
                const count = counts[option.variantId] ?? 0
                return (
                  <li key={option.variantId} data-off={!option.inStock || undefined}>
                    <strong>{option.size}</strong>
                    <div className="qty">
                      <button type="button" onClick={() => setCount(option.variantId, count - 1, option.available)} disabled={count === 0} aria-label={option.size + ' −'}>
                        <IconMinus size={16} />
                      </button>
                      <span aria-live="polite">{count}</span>
                      <button type="button" onClick={() => setCount(option.variantId, count + 1, option.available)} disabled={count >= option.available} aria-label={option.size + ' +'}>
                        <IconPlus size={16} />
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
          <button type="button" className="link review__several" onClick={() => setSeveral(!several)} data-testid="several-sizes">
            {several ? (isHy ? 'Միայն մեկ չափս' : 'Just one size') : isHy ? 'Ինձ մի քանի չափս է պետք' : 'I need several sizes'}
          </button>
        </div>

        <div className="summary__rows">
          {!several && breakdown?.map((line) => (
            <div key={line.label} className="summary__row">
              <span>{isHy ? line.labelHy : line.label}</span>
              <span>{formatPrice(line.amount, locale)}</span>
            </div>
          ))}
          {discount > 0 && (
            <div className="summary__row summary__row--discount" data-testid="review-discount">
              <span>{t('cart.discount')} ({percent}%)</span>
              <span>-{formatPrice(discount, locale)}</span>
            </div>
          )}
          <div className="summary__row summary__row--total">
            <span>
              {t('cart.total')}
              {(several ? pieces : quantity) > 1 ? ' (' + (several ? pieces : quantity) + ')' : ''}
            </span>
            <span>{due !== undefined ? formatPrice(due, locale) : '—'}</span>
          </div>
        </div>
        <DeliveryPrices methods={delivery.data?.methods} total={due} merchandise={amount} />

        <button
          type="button"
          className="btn btn--primary btn--lg btn--block"
          onClick={() => onConfirm(chosen)}
          disabled={chosen.length === 0 || busy}
          data-busy={busy}
          data-testid="review-confirm"
        >
          {chosen.length ? t('product.addToCart') : isHy ? 'Նախ ընտրիր չափսը' : 'Choose a size first'}
        </button>
      </div>
    </div>
  )
}

/**
 * Delivery prices from the shop's own settings, shown long before checkout. Given a total,
 * it also adds each one up, because the full amount is what people want to know first.
 */
export function DeliveryPrices({
  methods,
  total,
  merchandise = total,
}: {
  methods?: DeliveryOption[]
  total?: number
  /** Value the free-delivery threshold is measured on, before any discount. */
  merchandise?: number
}) {
  const { t, locale, isHy, pick } = useI18n()
  if (!methods?.length) return null
  return (
    <div className="delivery-prices" data-testid="delivery-prices">
      {total !== undefined && (
        <p className="delivery-prices__head">
          <span>{isHy ? 'Ամբողջ գումարը՝ առաքումով' : 'Full amount with delivery'}</span>
        </p>
      )}
      {methods.map((m) => {
        const free = m.price === 0 || (m.freeAbove > 0 && (merchandise ?? 0) >= m.freeAbove)
        const price = free ? 0 : m.price
        return (
          <p key={m.method}>
            <span>
              {pick(m, 'label')}
              <small>
                {total !== undefined && (free ? t('cart.free') : '+' + formatPrice(price, locale))}
                {total !== undefined && !free && m.freeAbove > 0 && ' · '}
                {!free &&
                  m.freeAbove > 0 &&
                  (isHy
                    ? formatPrice(m.freeAbove, locale) + '-ից սկսած անվճար'
                    : 'free from ' + formatPrice(m.freeAbove, locale))}
              </small>
            </span>
            <strong>
              {total !== undefined ? formatPrice(total + price, locale) : free ? t('cart.free') : formatPrice(price, locale)}
            </strong>
          </p>
        )
      })}
    </div>
  )
}
