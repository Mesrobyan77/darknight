import { formatPrice } from '../../lib/format'
import { useI18n } from '../../lib/i18n'
import type { DeliveryOption } from '../../lib/types'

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
