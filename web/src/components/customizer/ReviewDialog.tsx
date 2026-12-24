import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { formatPrice } from '../../lib/format'
import type { DeliveryOption, PriceBreakdownLine } from '../../lib/types'
import { useEditorStore } from '../../store/editor'
import { IconClose } from '../ui/Icons'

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
  buildPreview: () => Promise<string | undefined>
  total?: number
  breakdown?: PriceBreakdownLine[]
  busy: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  const { t, locale, isHy, pick } = useI18n()
  const [preview, setPreview] = useState<string>()
  const closeRef = useRef<HTMLButtonElement>(null)

  const product = useEditorStore((s) => s.product)
  const color = useEditorStore((s) => s.activeColor())
  const sizeIndex = useEditorStore((s) => s.sizeIndex)
  const confirmed = useEditorStore((s) => s.sizeConfirmed)
  const quantity = useEditorStore((s) => s.quantity)
  const setSizeIndex = useEditorStore((s) => s.setSizeIndex)

  const delivery = useQuery({
    queryKey: ['delivery-options'],
    queryFn: () => api.get<{ methods: DeliveryOption[] }>('/settings/delivery'),
  })

  useEffect(() => {
    let live = true
    void buildPreview().then((url) => live && setPreview(url), () => undefined)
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
          {preview && <img src={preview} alt={(product && pick(product, 'name')) || ''} data-testid="review-preview" />}
        </div>

        <div>
          <p className="review__label">{isHy ? 'Ընտրիր չափսը' : 'Choose your size'}</p>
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
        </div>

        <div className="summary__rows">
          {breakdown?.map((line) => (
            <div key={line.label} className="summary__row">
              <span>{isHy ? line.labelHy : line.label}</span>
              <span>{formatPrice(line.amount, locale)}</span>
            </div>
          ))}
          <div className="summary__row summary__row--total">
            <span>
              {t('cart.total')}
              {quantity > 1 ? ' (' + quantity + ')' : ''}
            </span>
            <span>{total !== undefined ? formatPrice(total, locale) : '—'}</span>
          </div>
        </div>
        <DeliveryPrices methods={delivery.data?.methods} />

        <button
          type="button"
          className="btn btn--primary btn--lg btn--block"
          onClick={onConfirm}
          disabled={!confirmed || busy}
          data-busy={busy}
          data-testid="review-confirm"
        >
          {confirmed ? t('product.addToCart') : isHy ? 'Նախ ընտրիր չափսը' : 'Choose a size first'}
        </button>
      </div>
    </div>
  )
}

/** Delivery prices from the shop's own settings, shown before checkout. */
export function DeliveryPrices({ methods }: { methods?: DeliveryOption[] }) {
  const { t, locale, isHy, pick } = useI18n()
  if (!methods?.length) return null
  return (
    <div className="delivery-prices" data-testid="delivery-prices">
      {methods.map((m) => (
        <p key={m.method}>
          <span>
            {pick(m, 'label')}
            {m.price > 0 && m.freeAbove > 0 && (
              <small>
                {isHy
                  ? 'անվճար՝ ' + formatPrice(m.freeAbove, locale) + '-ից սկսած'
                  : 'free from ' + formatPrice(m.freeAbove, locale)}
              </small>
            )}
          </span>
          <span>{m.price > 0 ? formatPrice(m.price, locale) : t('cart.free')}</span>
        </p>
      ))}
    </div>
  )
}
