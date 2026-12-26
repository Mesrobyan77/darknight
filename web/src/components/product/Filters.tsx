import { useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'

import { useI18n } from '../../lib/i18n'
import { formatPrice } from '../../lib/format'
import type { Category, Facets } from '../../lib/types'
import type { useShopFilters } from '../../hooks/useShopFilters'
import { IconClose } from '../ui/Icons'

type FilterApi = ReturnType<typeof useShopFilters>

interface Props {
  facets?: Facets
  categories?: Category[]
  filters: FilterApi
}

/** The filter controls themselves, shared by the desktop rail and the mobile sheet. */
export function FilterPanel({ facets, categories, filters }: Props) {
  const { t, locale, pick } = useI18n()
  const { category: activeCategory } = useParams()
  const { filters: value, toggleInList, setParam } = filters

  return (
    <div className="filters">
      <div className="filters__group">
        <h3>{t('shop.category')}</h3>
        <div className="filters__list">
          <Link
            to="/shop"
            className="filters__option"
            aria-pressed={!activeCategory}
            aria-current={!activeCategory ? 'page' : undefined}
          >
            {t('shop.all')}
          </Link>
          {(categories ?? []).filter((c) => c.productCount > 0).map((category) => (
            <Link
              key={category.id}
              to={'/shop/' + category.slug}
              className="filters__option"
              aria-pressed={activeCategory === category.slug}
              aria-current={activeCategory === category.slug ? 'page' : undefined}
            >
              {pick(category, 'name')}
              <span className="filters__count numeric">{category.productCount}</span>
            </Link>
          ))}
        </div>
      </div>

      <div className="filters__group">
        <h3>{t('shop.color')}</h3>
        <div className="filters__list">
          {(facets?.colors ?? []).map((color) => (
            <button
              key={color.color}
              type="button"
              className="filters__option"
              aria-pressed={value.colors.includes(color.color)}
              onClick={() => toggleInList('color', color.color)}
            >
              <span
                className="swatch pointer-events-none"
                style={{ background: color.colorHex }}
                aria-hidden="true"
              />
              {locale === 'hy' ? color.colorHy : color.color}
              <span className="filters__count numeric">{color.count}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="filters__group">
        <h3>{t('shop.size')}</h3>
        <div className="filters__sizes">
          {(facets?.sizes ?? []).map((size) => (
            <button
              key={size}
              type="button"
              className="filters__size"
              aria-pressed={value.sizes.includes(size)}
              onClick={() => toggleInList('size', size)}
            >
              {size}
            </button>
          ))}
        </div>
      </div>

      {facets && facets.price.max > facets.price.min && (
        <div className="filters__group">
          <h3>{t('shop.price')}</h3>
          <div className="filters__price">
            <input
              type="range"
              min={facets.price.min}
              max={facets.price.max}
              step={500}
              value={value.maxPrice ?? facets.price.max}
              onChange={(e) => setParam('maxPrice', Number(e.target.value))}
              aria-label={t('shop.price')}
            />
          </div>
          <p className="meta mt-2">
            {formatPrice(facets.price.min, locale)} — {formatPrice(value.maxPrice ?? facets.price.max, locale)}
          </p>
        </div>
      )}
    </div>
  )
}

/**
 * Mobile filters live in a bottom sheet rather than a shrunken sidebar: it is reachable
 * one-handed, it does not steal vertical space from the products, and it can be dismissed
 * with a tap outside or the Escape key.
 */
export function FilterSheet({
  open,
  onClose,
  total,
  ...props
}: Props & { open: boolean; onClose: () => void; total: number }) {
  const { t } = useI18n()

  useEffect(() => {
    if (!open) return
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="sheet-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.div
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-label={t('shop.filters')}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 320 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.4 }}
            onDragEnd={(_, info) => {
              // A decisive downward flick dismisses the sheet, as it would in a native app.
              if (info.offset.y > 120 || info.velocity.y > 600) onClose()
            }}
          >
            <div className="sheet__grip" aria-hidden="true" />
            <div className="sheet__head">
              <h2 className="sheet__title">{t('shop.filters')}</h2>
              <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
                <IconClose />
              </button>
            </div>

            <div className="sheet__body">
              <FilterPanel {...props} />
            </div>

            <div className="sheet__foot">
              <button type="button" className="btn btn--ghost" onClick={props.filters.clear}>
                {t('shop.clear')}
              </button>
              <button type="button" className="btn btn--primary flex-1" onClick={onClose}>
                {t('shop.apply')} ({total})
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
