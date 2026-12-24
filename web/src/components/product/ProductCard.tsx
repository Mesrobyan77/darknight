import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'

import { badgeLabel } from '../../lib/badges'
import { useI18n } from '../../lib/i18n'
import { priceParts } from '../../lib/format'
import { api } from '../../lib/api'
import { openWithPhoto } from '../../lib/motion'
import type { Product } from '../../lib/types'
import { IconPencil } from '../ui/Icons'

export type CardVariant = 'default' | 'split' | 'image'

interface Props {
  product: Product
  variant?: CardVariant
  /** Staggered reveal index. */
  index?: number
  /** Above-the-fold cards load eagerly; everything else is lazy. */
  priority?: boolean
}

/**
 * Fallback spec line for the printable range, which shares one construction.
 *
 * Anything with its own materials on record shows those instead — a leather bomber
 * described as premium cotton is worse than no line at all.
 */
const SPEC = {
  hy: 'Պրեմիում բամբակ / օվերսայզ / գրաֆիկա',
  en: 'Premium cotton / oversized fit / graphic accents',
}

export default function ProductCard({ product, variant = 'default', index = 0, priority = false }: Props) {
  const { t, locale, pick } = useI18n()
  const [activeColor, setActiveColor] = useState(0)
  const navigate = useNavigate()
  const client = useQueryClient()
  const to = '/product/' + product.slug
  /** Asked for as soon as the finger is down, so the page is ready when the photograph lands. */
  const prepare = () => {
    void import('../../pages/ProductDetail')
    void client.prefetchQuery({ queryKey: ['product', product.slug], queryFn: () => api.get('/products/' + product.slug) })
  }
  const open = (e: React.MouseEvent<HTMLElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    const photo = e.currentTarget.closest('.card')!.querySelector<HTMLElement>('[data-role="front"]')
    if (openWithPhoto(navigate, to, photo, '.pdp__stage img')) e.preventDefault()
  }

  const color = product.colors[activeColor] ?? product.colors[0]

  /*
   * Photography first, flat mockup as the fallback.
   *
   * The mockups are what the design studio is built on, but a catalogue that shows only
   * flat renders looks like a template. Where a colourway has been photographed, that is
   * what the card shows — and because photographs are stored per colourway, choosing a
   * colour swaps the photograph rather than tinting one image.
   */
  const shots = color?.images ?? []
  const front = shots[0] ?? color?.mockups?.FRONT ?? product.images.find((i) => i.primary)?.url ?? product.images[0]?.url
  const back = shots[1] ?? color?.mockups?.BACK ?? product.images[1]?.url

  const price = priceParts(color?.fromPrice || product.basePrice, locale)
  const name = pick(product, 'name')

  // Cut-outs arrive on one flat brand ground, so the card has to put that same colour
  // behind them; full photographs bring their own background and simply fill the frame.
  const media = product.mediaStyle === 'STUDIO' ? ' card--studio' : product.mediaStyle === 'LIFESTYLE' ? ' card--lifestyle' : ''
  const spec = (locale === 'hy' ? product.materialsHy : product.materials) || SPEC[locale]

  return (
    <motion.article
      className={'card card--' + variant + media}
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.5, delay: Math.min(index, 5) * 0.05, ease: [0.16, 1, 0.3, 1] }}
    >
      <Link to={to} onPointerEnter={prepare} onPointerDown={prepare} onClick={open} className="card__media" aria-label={name}>
        {product.badges.length > 0 && (
          <div className="card__badges">
            {product.badges.slice(0, 2).map((badge) => (
              <span key={badge} className="badge">
                {badgeLabel(badge, locale === 'hy')}
              </span>
            ))}
            {product.bestseller && <span className="badge badge--solid">{locale === 'hy' ? 'Հիթ' : 'Bestseller'}</span>}
          </div>
        )}

        {front && (
          <img
            src={front}
            alt={name + ' — ' + (color?.color ?? '')}
            data-role="front"
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            width={1000}
            height={1150}
          />
        )}
        {back && (
          <img
            src={back}
            alt=""
            data-role="back"
            loading="lazy"
            decoding="async"
            aria-hidden="true"
            width={1000}
            height={1150}
          />
        )}
      </Link>

      <div className="card__body">
        <div>
          <h3 className="card__name" lang={locale}>
            <Link to={to} onPointerEnter={prepare} onPointerDown={prepare} onClick={open}>{name}</Link>
          </h3>
          <p className="card__price price">
            {price.value}
            <span className="price__currency">{price.currency}</span>
            {product.compareAtPrice && product.compareAtPrice > product.basePrice && (
              <span className="price--was">{priceParts(product.compareAtPrice, locale).value}</span>
            )}
          </p>
        </div>

        <p className="card__spec">{spec}</p>

        {product.colors.length > 0 && (
          <div className="card__swatches" role="group" aria-label={t('shop.color')}>
            {product.colors.map((c, i) => (
              <button
                key={c.color}
                type="button"
                className="swatch"
                style={{ background: c.colorHex }}
                aria-pressed={i === activeColor}
                aria-label={pick(c, 'color')}
                title={pick(c, 'color')}
                onClick={(e) => {
                  e.preventDefault()
                  setActiveColor(i)
                }}
              />
            ))}
          </div>
        )}

        {product.customization.enabled && (
          <div className="card__actions">
            <Link to={'/studio/' + product.slug} className="card__design">
              {t('product.design')}
              <IconPencil size={14} />
            </Link>
          </div>
        )}
      </div>
    </motion.article>
  )
}

/** Placeholder shown while the catalogue loads, matching the card's real proportions. */
export function ProductCardSkeleton({ variant = 'default' }: { variant?: CardVariant }) {
  return (
    <div className={'card card--' + variant} aria-hidden="true">
      <div className="card__media">
        <div className="skeleton" style={{ width: '100%', height: '100%' }} />
      </div>
      <div className="card__body">
        <div className="skeleton" style={{ height: 22, width: '70%' }} />
        <div className="skeleton" style={{ height: 16, width: '35%' }} />
        <div className="skeleton" style={{ height: 12, width: '85%' }} />
        <div className="skeleton" style={{ height: 40, width: '60%', marginTop: 'auto' }} />
      </div>
    </div>
  )
}
