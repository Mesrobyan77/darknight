import { BRAND } from '../lib/brand'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { gone, ApiError, api } from '../lib/api'
import { DeliveryPrices } from '../components/product/DeliveryPrices'
import { badgeLabel, careLabel } from '../lib/badges'
import { useContent } from '../lib/content'
import { useI18n } from '../lib/i18n'
import { flyToBag } from '../lib/motion'
import { quantityDiscount } from '../lib/discount'
import { formatPrice, priceParts } from '../lib/format'
import { toast } from '../store/toast'
import type { Product, DeliveryOption, QuantityTier } from '../lib/types'
import SizeChart from '../components/product/SizeChart'
import ProductCard from '../components/product/ProductCard'
import { ErrorState, GoneState, LoadingState, Seo } from '../components/ui/Feedback'
import { Reveal } from '../components/ui/Reveal'
import { IconChevronDown, IconMinus, IconPencil, IconPlus } from '../components/ui/Icons'

export default function ProductDetail() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { t, locale, pick, isHy } = useI18n()

  const [colorIndex, setColorIndex] = useState(0)
  const [sizeIndex, setSizeIndex] = useState<number | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [imageIndex, setImageIndex] = useState(0)

  const query = useQuery({
    queryKey: ['product', slug],
    queryFn: () => api.get<{ product: Product; related: Product[] }>('/products/' + slug),
  })

  const product = query.data?.product
  const color = product?.colors[colorIndex]
  const size = sizeIndex !== null ? color?.sizes[sizeIndex] : undefined

  /**
   * Every image for the selected colourway.
   *
   * Photographs lead, because that is what someone deciding whether to buy wants to see.
   * The flat front and back mockups follow: they are the clearest view of the print area
   * and the shape, and they are the surface the studio actually draws on.
   */
  const gallery = useMemo(() => {
    if (!color) return []
    const mockups = [color.mockups.FRONT, color.mockups.BACK].filter(Boolean) as string[]
    return [...new Set([...color.images, ...mockups])]
  }, [color])

  // The price with a print on it, from the same engine that charges for it.
  const printVariant = size ?? color?.sizes.find((s) => s.inStock) ?? color?.sizes[0]
  const printQuote = useQuery({
    queryKey: ['quote', product?.id, printVariant?.variantId, 'one-side', quantity],
    placeholderData: keepPreviousData,
    enabled: Boolean(product?.customization.enabled && printVariant),
    queryFn: () =>
      api.post<{ quote: { lineTotal: number; unitGarmentPrice: number; unitPrintPrice: number } }>('/cart/quote', {
        productId: product!.id,
        variantId: printVariant!.variantId,
        quantity,
        printConfiguration: { front: true, back: false },
        premiumPrint: false,
      }),
  })
  const delivery = useQuery({
    queryKey: ['delivery-options'],
    queryFn: () => api.get<{ methods: DeliveryOption[]; quantityTiers?: QuantityTier[] }>('/settings/delivery'),
  })
  const { content, tx } = useContent()
  const washing = content?.pages.find((p) => p.slug === 'washing')
  const printed = printQuote.data?.quote
  // The shop's discount for many pieces, as the bag will take it.
  const off = quantityDiscount(delivery.data?.quantityTiers, quantity, printed?.lineTotal ?? 0)
  const plainTotal = (printed?.unitGarmentPrice ?? 0) * quantity
  const backPrint = product?.customization.pricingRules?.backPrint ?? 0

  const addToCart = useMutation({
    mutationFn: () =>
      api.post('/cart/items', {
        productId: product!.id,
        variantId: size!.variantId,
        quantity,
        printConfiguration: { front: false, back: false },
        premiumPrint: false,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['cart'] })
      flyToBag(document.querySelector<HTMLImageElement>('.pdp__stage img'))
      toast.success(isHy ? 'Ավելացվեց զամբյուղ' : 'Added to cart')
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : t('common.somethingWrong')),
  })

  if (query.isLoading) return <LoadingState />
  if (query.isError || !product) {
    return (
      <div className="shell section">
        {gone(query.error) ? <GoneState to="/shop" /> : <ErrorState error={query.error} onRetry={() => query.refetch()} />}
      </div>
    )
  }

  const name = pick(product, 'name')
  const price = priceParts(size?.price ?? color?.fromPrice ?? product.basePrice, locale)
  const tiers = delivery.data?.quantityTiers ?? []
  const canAddToCart = Boolean(size?.inStock)

  return (
    <div className="shell shop-page">
      <Seo
        title={name}
        description={pick(product, 'description').slice(0, 160)}
        image={gallery[0]}
        path={'/product/' + product.slug}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: product.name,
          description: product.description,
          image: gallery,
          brand: { '@type': 'Brand', name: BRAND },
          sku: size?.sku ?? color?.sizes[0]?.sku,
          offers: {
            '@type': 'AggregateOffer',
            priceCurrency: 'AMD',
            lowPrice: Math.min(...product.colors.map((c) => c.fromPrice)),
            highPrice: Math.max(...product.colors.flatMap((c) => c.sizes.map((s) => s.price))),
            availability: product.colors.some((c) => c.sizes.some((s) => s.inStock))
              ? 'https://schema.org/InStock'
              : 'https://schema.org/OutOfStock',
          },
        }}
      />

      <nav className="meta mb-5 flex flex-wrap items-center gap-2" aria-label="Breadcrumb">
        <Link to="/shop" className="link">
          {t('shop.title')}
        </Link>
        <span className="slash">·</span>
        <span className="text-ink">{name}</span>
      </nav>

      <div className={'pdp' + (product.mediaStyle === 'STUDIO' ? ' pdp--studio' : product.mediaStyle === 'LIFESTYLE' ? ' pdp--lifestyle' : '')}>
        {/* ------------------------------ Gallery ----------------------------- */}
        <div className="pdp__gallery">
          <div className="pdp__stage">
            {gallery[imageIndex] && (
              <img
                src={gallery[imageIndex]}
                alt={name + ' — ' + pick(color, 'color')}
                width={1000}
                height={1150}
                fetchPriority="high"
                decoding="async"
              />
            )}
            {product.badges.length > 0 && (
              <div className="card__badges">
                {product.badges.map((badge) => (
                  <span key={badge} className="badge">
                    {badgeLabel(badge, isHy)}
                  </span>
                ))}
              </div>
            )}
          </div>

          {gallery.length > 1 && (
            <div className="pdp__thumbs" role="group" aria-label={isHy ? 'Պատկերներ' : 'Images'}>
              {gallery.map((image, index) => (
                <button
                  key={image}
                  type="button"
                  className="pdp__thumb"
                  aria-pressed={index === imageIndex}
                  onClick={() => setImageIndex(index)}
                >
                  <img src={image} alt="" aria-hidden="true" loading="lazy" />
                </button>
              ))}
            </div>
          )}

          {product.photoCredits.length > 0 && (
            <p className="pdp__credit">
              {isHy ? 'Լուսանկարները՝ ' : 'Photography: '}
              {product.photoCredits.map((credit, index) => (
                <span key={credit.photographer + index}>
                  {index > 0 && ', '}
                  <a href={credit.photographerUrl} target="_blank" rel="noopener noreferrer">
                    {credit.photographer}
                  </a>
                </span>
              ))}
              {' · '}
              <a href="https://www.pexels.com" target="_blank" rel="noopener noreferrer">
                Pexels
              </a>
            </p>
          )}
        </div>

        {/* -------------------------------- Info ------------------------------ */}
        <div className="pdp__info">
          <div>
            <h1 className="pdp__title" lang={locale}>
              {name}
            </h1>
            <p className="pdp__price price mt-3">
              {price.value}
              <span className="price__currency">{price.currency}</span>
              {product.compareAtPrice && product.compareAtPrice > product.basePrice && (
                <span className="price--was">{priceParts(product.compareAtPrice, locale).value}</span>
              )}
            </p>
          </div>

          {printed && (
            <div className="pdp__printed" data-testid="printed-price">
              <p className="pdp__printed-total">
                <span>
                  {isHy ? 'Քո նկարով կամ տեքստով' : 'With your print'}
                  {quantity > 1 && ' × ' + quantity}
                </span>
                <strong>{formatPrice(printed.lineTotal - off.discount, locale)}</strong>
              </p>
              <p className="field__hint">
                {isHy ? 'հագուստ ' : 'garment '}
                {formatPrice(printed.unitGarmentPrice, locale)} + {isHy ? 'տպագրություն ' : 'print '}
                {formatPrice(printed.unitPrintPrice, locale)}
                {off.discount > 0 && (isHy ? ' · զեղչ −' : ' · discount −') + off.percent + '%'}
              </p>
              {backPrint > 0 && product.customization.sides.includes('BACK') && (
                <p className="field__hint" data-testid="back-price">
                  {isHy ? 'Հետևում էլ տպելու համար՝ +' : 'To print the back as well: +'}
                  {formatPrice(backPrint, locale)}
                </p>
              )}
              <DeliveryPrices methods={delivery.data?.methods} total={printed.lineTotal - off.discount} merchandise={printed.lineTotal} />
            </div>
          )}

          {/* The customiser is the point of the brand, so it leads. */}
          {product.customization.enabled && (
            <Link
              to={'/studio/' + product.slug + '?color=' + encodeURIComponent(color?.color ?? '') + (size ? '&size=' + encodeURIComponent(size.size) : '')}
              className="btn btn--primary btn--lg btn--block"
            >
              {t('product.design')}
              <IconPencil size={17} />
            </Link>
          )}

          <div className="pdp__group">
            <div className="pdp__group-label">
              <span>{t('shop.color')}</span>
              <span className="text-ink">{pick(color, 'color')}</span>
            </div>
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
                  onClick={() => {
                    setColorIndex(index)
                    setImageIndex(0)
                    setSizeIndex(null)
                  }}
                />
              ))}
            </div>
          </div>

          <div className="pdp__group">
            <div className="pdp__group-label">
              <span>{t('shop.size')}</span>
              {size && (
                <span className={size.available <= 3 ? 'text-warn' : 'text-ink'}>
                  {size.available === 0
                    ? t('product.outOfStock')
                    : size.available <= 3
                      ? t('product.lowStock')
                      : t('product.inStock')}
                </span>
              )}
            </div>
            <div className="pdp__sizes">
              {(color?.sizes ?? []).map((option, index) => (
                <button
                  key={option.variantId}
                  type="button"
                  className="pdp__size"
                  aria-pressed={index === sizeIndex}
                  disabled={!option.inStock}
                  onClick={() => setSizeIndex(index)}
                >
                  {option.size}
                </button>
              ))}
            </div>
            <SizeChart rows={product.sizeChart} />
            {washing && <Link to="/p/washing" className="link meta w-fit">{tx(washing.title)}</Link>}
            {sizeIndex === null && <p className="field__hint">{t('product.selectSize')}</p>}
          </div>

          <div className="pdp__group">
            <span className="pdp__group-label">{t('product.quantity')}</span>
            <div className="pdp__qty">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1}
                aria-label={isHy ? 'Պակասեցնել' : 'Decrease'}
              >
                <IconMinus size={16} />
              </button>
              <span aria-live="polite">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(size?.available ?? 99, q + 1))}
                disabled={quantity >= (size?.available ?? 99)}
                aria-label={isHy ? 'Ավելացնել' : 'Increase'}
              >
                <IconPlus size={16} />
              </button>
            </div>
          </div>

          {tiers.length > 0 && (
            <p className="field__hint" data-testid="quantity-tiers">
              {isHy ? 'Շատ պատվիրելիս էժան է՝ ' : 'Cheaper by quantity: '}
              {tiers.map((tier) => (isHy ? tier.minQuantity + ' հատից −' : tier.minQuantity + '+ −') + tier.discountPercent + '%').join(', ')}
            </p>
          )}

          {/* The buttons below sell the garment as it is: without this line the price with a print was taken for theirs. */}
          {printed && (
            <p className="pdp__printed-total" data-testid="plain-price">
              <span>{(isHy ? 'Մաքուր, առանց տպագրության' : 'Plain, without a print') + (quantity > 1 ? ' × ' + quantity : '')}</span>
              <strong>{formatPrice(plainTotal - quantityDiscount(delivery.data?.quantityTiers, quantity, plainTotal).discount, locale)}</strong>
            </p>
          )}
          <div className="pdp__sticky">
            <button
              type="button"
              className="btn btn--ghost btn--lg"
              disabled={!canAddToCart || addToCart.isPending}
              data-busy={addToCart.isPending}
              onClick={() => addToCart.mutate()}
            >
              {size ? t('product.addToCart') : t('product.selectSize')}
            </button>
            <button
              type="button"
              className="btn btn--primary btn--lg"
              disabled={!canAddToCart || addToCart.isPending}
              onClick={() => addToCart.mutate(undefined, { onSuccess: () => navigate('/checkout') })}
            >
              {t('product.buyNow')}
            </button>
          </div>

          <div>
            {pick(product, 'description') && (
              <Accordion title={isHy ? 'Նկարագրություն' : 'Description'} open>
                {pick(product, 'description')}
              </Accordion>
            )}
            {(product.materials || product.materialsHy) && (
              <Accordion title={t('product.materials')}>{pick(product, 'materials')}</Accordion>
            )}
            {product.care && <Accordion title={t('product.care')}>{careLabel(product.care, isHy)}</Accordion>}
            <Accordion title={t('product.shipping')}>
              {(delivery.data?.methods ?? []).map((m) => (
                <span key={m.method} className="block">
                  {pick(m, 'label')}
                  {isHy ? '՝ ' : ': '}
                  {pick(m, 'estimatedDays')}, {m.price > 0 ? formatPrice(m.price, locale) : t('cart.free')}
                  {m.price > 0 && m.freeAbove > 0 && ' (' + formatPrice(m.freeAbove, locale) + (isHy ? '-ից սկսած անվճար)' : ' and over is free)')}
                </span>
              ))}
            </Accordion>
          </div>
        </div>
      </div>

      {/* ------------------------------ Related ------------------------------- */}
      {(query.data?.related.length ?? 0) > 0 && (
        <section className="section">
          <header className="mb-6 border-b border-line pb-4">
            <h2 className="shop__title" lang={locale}>
              {t('product.related')}
            </h2>
          </header>
          <Reveal>
            <div className="shop__grid shop__grid--even">
              {query.data!.related.map((related, index) => (
                <ProductCard key={related.id} product={related} index={index} variant="default" />
              ))}
            </div>
          </Reveal>
        </section>
      )}
    </div>
  )
}

function Accordion({ title, children, open }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details className="pdp__accordion" open={open}>
      <summary>
        {title}
        <IconChevronDown size={16} />
      </summary>
      <p>{children}</p>
    </details>
  )
}

export { formatPrice }
