import { useI18n } from '../../lib/i18n'
import { toast } from '../../store/toast'
import { useEditorStore } from '../../store/editor'
import { formatPrice } from '../../lib/format'
import { GarmentChoices } from './GarmentPicker'
import { IconMinus, IconPlus } from '../ui/Icons'

/**
 * Garment options.
 *
 * Changing colour swaps the real garment mockup behind the canvas rather than tinting a
 * background, and it never touches the artwork: design colours belong to the design.
 */
export default function ProductOptions() {
  const { t, isHy, pick, locale } = useI18n()

  const product = useEditorStore((s) => s.product)
  const colorIndex = useEditorStore((s) => s.colorIndex)
  // Re-evaluated whenever the product or colour changes (both are subscribed above).
  const allowedSides = useEditorStore.getState().allowedSides()
  const sizeIndex = useEditorStore((s) => s.sizeIndex)
  const quantity = useEditorStore((s) => s.quantity)
  const premiumPrint = useEditorStore((s) => s.premiumPrint)
  const printConfiguration = useEditorStore((s) => s.printConfiguration)
  const rules = product?.customization?.pricingRules

  const setColorIndex = useEditorStore((s) => s.setColorIndex)
  const setSizeIndex = useEditorStore((s) => s.setSizeIndex)
  const setQuantity = useEditorStore((s) => s.setQuantity)
  const setPremiumPrint = useEditorStore((s) => s.setPremiumPrint)
  const commit = useEditorStore((s) => s.commit)

  if (!product) return null

  const color = product.colors[colorIndex]
  const size = color?.sizes[sizeIndex]

  const togglePrintSide = (side: 'front' | 'back') => {
    const key = side === 'front' ? 'FRONT' : 'BACK'
    const { objects, setSide } = useEditorStore.getState()
    // An empty side is neither printed nor charged: the press shows it, ready for something to be put there.
    if (!printConfiguration[side] && objects[key].length === 0) {
      setSide(key)
      toast.info(
        side === 'back'
          ? isHy ? 'Հետևը դեռ դատարկ է։ Դիր նկար կամ գրություն, և այն կտպվի։' : 'The back is still empty. Put a picture or words on it and it will be printed.'
          : isHy ? 'Դիմացը դեռ դատարկ է։ Դիր նկար կամ գրություն, և այն կտպվի։' : 'The front is still empty. Put a picture or words on it and it will be printed.',
      )
      return
    }
    commit()
    useEditorStore.setState({
      printConfiguration: { ...printConfiguration, [side]: !printConfiguration[side] },
      dirty: true,
    })
  }

  return (
    <div className="options">
      <details className="options__change">
        <summary>{isHy ? 'Փոխել հագուստը' : 'Change the garment'}</summary>
        <GarmentChoices current={product.slug} />
      </details>

      <div className="options__row">
        <span className="panel-title">
          {t('shop.color')}
          <span className="slash">·</span>
          {pick(color, 'color')}
        </span>
        <div className="flex flex-wrap gap-2">
          {product.colors.map((option, index) => (
            <button
              key={option.color}
              type="button"
              className="swatch swatch--lg"
              style={{ background: option.colorHex }}
              aria-pressed={index === colorIndex}
              aria-label={pick(option, 'color')}
              title={pick(option, 'color')}
              onClick={() => setColorIndex(index)}
            />
          ))}
        </div>
      </div>

      <div className="options__row">
        <span className="panel-title">{t('shop.size')}</span>
        <div className="options__sizes">
          {(color?.sizes ?? []).map((option, index) => (
            <button
              key={option.variantId}
              type="button"
              className="filters__size"
              aria-pressed={index === sizeIndex}
              disabled={!option.inStock}
              title={option.inStock ? undefined : t('product.outOfStock')}
              onClick={() => setSizeIndex(index)}
            >
              {option.size}
            </button>
          ))}
        </div>
        {size && !size.inStock && <p className="field__hint text-danger">{t('product.outOfStock')}</p>}
        {size && size.inStock && size.available <= 3 && (
          <p className="field__hint">
            {isHy ? 'Մնացել է ' + size.available + ' հատ' : 'Only ' + size.available + ' left'}
          </p>
        )}
      </div>

      <div className="options__row">
        <span className="panel-title">{t('studio.printSides')}</span>
        <div className="flex flex-wrap gap-2">
          {(['front', 'back'] as const).map((side) => {
            const key = side.toUpperCase() as 'FRONT' | 'BACK'
            if (!allowedSides.includes(key)) return null
            const price = rules?.[side === 'front' ? 'frontPrint' : 'backPrint']
            return (
              <button
                key={side}
                type="button"
                className="chip"
                aria-pressed={printConfiguration[side]}
                onClick={() => togglePrintSide(side)}
              >
                {side === 'front' ? t('studio.front') : t('studio.back')}
                {price ? <span className="numeric">+{formatPrice(price, locale)}</span> : null}
              </button>
            )
          })}
        </div>
        <label className="check">
          <input type="checkbox" checked={premiumPrint} onChange={(e) => setPremiumPrint(e.target.checked)} />
          <span>{isHy ? 'Պրեմիում տպագրություն' : 'Premium print finish'}{rules?.premiumPrint ? ' +' + formatPrice(rules.premiumPrint, locale) : ''}</span>
        </label>
      </div>

      <div className="options__row">
        <span className="panel-title">{t('product.quantity')}</span>
        <div className="qty">
          <button
            type="button"
            onClick={() => setQuantity(quantity - 1)}
            disabled={quantity <= 1}
            aria-label={isHy ? 'Պակասեցնել' : 'Decrease'}
          >
            <IconMinus size={16} />
          </button>
          <span aria-live="polite">{quantity}</span>
          <button
            type="button"
            onClick={() => setQuantity(quantity + 1)}
            disabled={quantity >= Math.min(99, size?.available ?? 99)}
            aria-label={isHy ? 'Ավելացնել' : 'Increase'}
          >
            <IconPlus size={16} />
          </button>
        </div>
      </div>
    </div>
  )
}
