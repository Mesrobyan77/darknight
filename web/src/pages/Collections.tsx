import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'

import { api } from '../lib/api'
import { useContent, useTemplates } from '../lib/content'
import { priceParts } from '../lib/format'
import { calm, loud, useI18n } from '../lib/i18n'
import type { Category, ColorGroup, Paged, Product } from '../lib/types'
import type { CollectionItem } from './admin/Content'
import type { Template } from '../lib/art'
import { categoryPhoto } from '../lib/categoryPhoto'
import { ErrorState, LoadingState, Seo } from '../components/ui/Feedback'
import { IconArrowRight } from '../components/ui/Icons'
import DesignedGarment from '../components/product/DesignedGarment'

interface Ready { item: CollectionItem; product: Product; colour: ColorGroup; template?: Template }

/** Ready designs on chosen garments, grouped by the themes set under Admin → Content; below them, the kinds of clothes. */
export default function Collections() {
  const { t, locale, pick, isHy } = useI18n()
  const { content, isLoading, tx } = useContent()
  const { templates } = useTemplates()

  const chosen = (content?.collections ?? []).filter((c) => c.show)
  const slugs = [...new Set(chosen.flatMap((c) => c.items.map((i) => i.product)))].sort()
  const products = useQuery({
    queryKey: ['products', 'collections', slugs],
    enabled: slugs.length > 0,
    queryFn: () => api.get<Paged<Product>>('/products?limit=48&slug=' + slugs.map(encodeURIComponent).join(',')),
  })
  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<{ items: Category[] }>('/categories'),
  })

  if (isLoading || categories.isLoading || (slugs.length > 0 && products.isLoading)) return <LoadingState />
  const failed = products.isError ? products : categories.isError ? categories : null
  if (failed) {
    return (
      <div className="shell section">
        <ErrorState error={failed.error} onRetry={() => failed.refetch()} />
      </div>
    )
  }

  // A garment, colour or design that is hidden now takes its cards with it, and an empty collection its heading.
  const collections = chosen
    .map((c) => ({
      ...c,
      ready: c.items.flatMap((item): Ready[] => {
        const product = products.data?.items.find((p) => p.slug === item.product)
        const colour = product?.colors.find((x) => x.color === item.color)
        const template = templates.find((x) => x.id === item.template)
        if (!product || !colour || (item.template && (!template || !product.customization.enabled))) return []
        return [{ item, product, colour, template }]
      }),
    }))
    .filter((c) => c.ready.length > 0)

  return (
    <div className="shell shop-page">
      <Seo
        title={t('home.collectionsTitle')}
        description={isHy ? 'Պատրաստի դիզայնով հագուստ՝ ըստ թեմաների։ Ընտրիր և պատվիրիր քո չափսը։' : 'Clothes with a ready design, by theme. Pick one and order your size.'}
        path="/collections"
      />

      <header className="shop__head mb-6">
        <h1 className="shop__title" lang={locale}>{loud(t('home.collectionsTitle'))}</h1>
        {collections.length > 1 && (
          <nav className="sf-tabs" aria-label={isHy ? 'Թեմաներ' : 'Themes'}>
            {collections.map((c) => (
              <a key={c.id} href={'#' + c.id}>{tx(c.title)}</a>
            ))}
          </nav>
        )}
      </header>

      {collections.map((c) => (
        <section key={c.id} id={c.id} className="themed" aria-labelledby={c.id + '-title'} data-testid="themed-collection">
          <h2 id={c.id + '-title'} className="sf-h2">{loud(tx(c.title))}</h2>
          {tx(c.text) && <p className="sf-lead">{tx(c.text)}</p>}
          <ul className="themed__grid">
            {c.ready.map((r, i) => <li key={i}><ReadyCard {...r} /></li>)}
          </ul>
        </section>
      ))}

      <section className="themed" aria-labelledby="kinds-title">
        <h2 id="kinds-title" className="sf-h2">{loud(isHy ? 'Ըստ հագուստի' : 'By garment')}</h2>
        <div className="collections">
          {categories.data!.items.map((category) => (
            <Link key={category.id} to={'/shop/' + category.slug} className="collection">
              <div className="collection__art">
                <img src={categoryPhoto(category) ?? '/photos/rail.webp'} alt="" loading="lazy" decoding="async" width={1000} height={1150} />
              </div>
              <h3 className="collection__name" lang={locale}>{pick(category, 'name')}</h3>
              <p className="collection__meta">
                <span>{pick(category, 'description')}</span>
                <IconArrowRight size={14} />
              </p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  )

  function ReadyCard({ item, product, colour, template }: Ready) {
    const rules = product.customization.pricingRules
    // Without the garment's own rules the price of printing is not known here, so it is not guessed.
    const print = !template ? 0 : item.side === 'BACK' ? rules?.backPrint : rules?.frontPrint
    const price = priceParts(colour.fromPrice + (print ?? 0), locale)
    const query = new URLSearchParams({ color: colour.color, ...(template && { template: template.id, side: item.side }) })
    return (
      <Link to={(template ? '/studio/' : '/product/') + product.slug + '?' + query} className="themed__card" data-testid="themed-item">
        <DesignedGarment product={product} colour={colour} side={item.side} template={template} />
        <strong>{template ? calm(isHy ? template.hy : template.en) : pick(product, 'name')}</strong>
        <span className="themed__what">
          {template && pick(product, 'name') + ', '}{(isHy ? colour.colorHy : colour.color).toLowerCase()}
          {template && item.side === 'BACK' && (isHy ? ', մեջքին' : ', on the back')}
        </span>
        <span className="numeric">{price.value} {price.currency}{print === undefined && (isHy ? ' + տպագրություն' : ' + printing')}</span>
      </Link>
    )
  }
}
