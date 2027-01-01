import { BRAND } from '../lib/brand'
import { Fragment, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'

import { api } from '../lib/api'
import { useContent, useTemplates } from '../lib/content'
import { priceParts } from '../lib/format'
import { loud, useI18n } from '../lib/i18n'
import { calm } from '../lib/motion'
import type { Category, Paged, Product } from '../lib/types'
import Rail from '../components/home/Rail'
import PrintedTee from '../components/home/PrintedTee'
import { GREY, TeeContext, WHITE, teeStyle, withQuery } from '../components/home/tee'
import TryOn from '../components/home/TryOn'
import { Seo } from '../components/ui/Feedback'
import { IconArrowRight } from '../components/ui/Icons'

/** What the page shows before the shop's own arrangement arrives. */
const FIRST_SECTIONS = [
  {
    id: 'garments',
    show: true,
    title: { hy: 'Ընտրիր, թե ինչի վրա տպել', en: 'Pick what to print on' },
    text: { hy: 'Տպիր ամբողջ հագուստի վրա՝ դիմացից և հետևից, ցանկացած չափով։', en: 'Print across the whole garment, front and back, at any size.' },
  },
  {
    id: 'ready',
    show: true,
    title: { hy: 'Չգիտե՞ս ինչից սկսել', en: 'Not sure where to start?' },
    text: { hy: 'Վերցրու պատրաստին և գրիր քո բառերը։', en: 'Take a ready design and type your own words.' },
  },
]

/** Studio garments have a cut-out made from their own photograph. */
const cutout = (url?: string) => {
  const name = /base-([a-z0-9-]+)\.jpg/.exec(url ?? '')?.[1]
  return name && '/cutouts/' + name + '.webp'
}

/** The cheapest product of each base garment, so the price shown is where that garment starts. */
function byGarment(products: Product[]): Product[] {
  const price = (p: Product) => p.colors[0]?.fromPrice || p.basePrice
  const cheapest = new Map<string, Product>()
  for (const p of products) {
    const photo = p.colors[0]?.mockups?.FRONT ?? p.id
    const known = cheapest.get(photo)
    if (!known || price(p) < price(known)) cheapest.set(photo, p)
  }
  return [...cheapest.values()].sort((a, b) => price(a) - price(b))
}

/** The wire the shirt hangs from; the rail itself is the line above the row. */
const Hanger = () => (
  <svg className="hanger" viewBox="0 0 100 46" aria-hidden="true">
    <path d="M50 26 V19 C50 14 57 14 57 8 C57 3 52 1 49 2 C46 3 45 5 45 8 M50 26 L22 44 M50 26 L78 44" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
)

/** Where there is no mouse to turn a garment over, it turns once by itself as it comes into view. */
function showBack(card: HTMLElement | null) {
  if (!card || calm() || matchMedia('(hover: hover)').matches || card.dataset.watched) return
  card.dataset.watched = 'true'
  const watcher = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return
    watcher.disconnect()
    setTimeout(() => (card.dataset.turned = 'true'), 350)
    setTimeout(() => delete card.dataset.turned, 1900)
  }, { threshold: 0.75 })
  watcher.observe(card)
}

export default function Home() {
  const { isHy, locale, pick } = useI18n()
  const { content, tx } = useContent()

  const printable = useQuery({
    queryKey: ['products', 'printable-home'],
    queryFn: () => api.get<Paged<Product>>('/products?printable=true&limit=24'),
  })
  const { templates } = useTemplates()
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => api.get<{ items: Category[] }>('/categories'), staleTime: 60_000 })
  /** A picture that would lead to a kind of clothes the shop does not show now. */
  const empty = (link: string) => {
    const slug = /^\/shop\/([a-z0-9-]+)$/.exec(link)?.[1]
    return Boolean(slug && categories.data && !categories.data.items.some((c) => c.slug === slug && c.productCount > 0))
  }
  // The grey tee is the one the page draws on; until it is on sale, the white one, then any printable garment.
  const all = printable.data?.items ?? []
  const start = all.find((p) => p.slug === 'classic-tee') ?? all.find((p) => p.slug === 'apex-t-shirt') ?? all.find((p) => p.colors.some((c) => c.mockups?.FRONT?.includes('base-tee-white-front'))) ?? all[0]
  // Opened in the colour the page shows, when the garment has it.
  const studio = (start ? '/studio/' + start.slug : '/studio') + (start?.colors.some((c) => c.color === 'Grey') ? '?color=Grey' : '')
  const tee = printable.data && !start?.colors.some((c) => c.color === 'Grey') ? WHITE : GREY
  /** Said only when the garment itself carries the price: the shop's own default is not known here. */
  const print = start?.customization.pricingRules?.frontPrint
  const garments = byGarment(all).slice(0, 4)

  /** One entry per section the shop can show, hide and reorder under Admin → Content. */
  const parts: Record<string, (title: string, text: string) => ReactNode> = {
    garments: (title, text) =>
      printable.isLoading || garments.length > 0 && (
        <section className="section torn" aria-labelledby="design-title">
        <div className="shell">
        <h2 id="design-title" className="sf-h2">{loud(title)}</h2>
        {text && <p className="sf-lead">{text}</p>}
        <div className="picks">
          {printable.isLoading && Array.from({ length: 3 }).map((_, i) => <div key={i} className="pick skeleton" style={{ height: 500 }} />)}
          {garments.map((p) => {
            const photo = p.colors[0]?.mockups?.FRONT
            const cut = cutout(photo)
            const price = priceParts(p.colors[0]?.fromPrice || p.basePrice, locale)
            return (
              <Link key={p.id} to={'/studio/' + p.slug} className="pick" ref={showBack} data-testid="design-card">
                <span className="pick__stage">
                {cut ? (
                  <span className="turn">
                    <img src={cut} alt="" loading="lazy" />
                    <img src={cut.replace('-front', '-back')} alt="" loading="lazy" className="turn__back" />
                  </span>
                ) : (
                  <img src={photo ?? p.images[0]?.url} alt="" loading="lazy" data-photo />
                )}
                </span>
                <span className="pick__info">
                  <strong>{pick(p, 'name')}</strong>
                  <span className="numeric">{price.value} {price.currency} {isHy ? '+ տպագրություն' : '+ printing'}</span>
                </span>
                <span className="pick__go">{isHy ? 'Տպել' : 'Print'} <IconArrowRight size={20} /></span>
              </Link>
            )
          })}
        </div>
        </div>
      </section>
      ),
    occasions: (title, text) =>
      content && content.occasions.length > 0 && (
        <section className="section torn" aria-labelledby="occasions-title">
          <div className="shell">
            <h2 id="occasions-title" className="sf-h2">{loud(title)}</h2>
            {text && <p className="sf-lead">{text}</p>}
            <div className="occasions">
              {content.occasions.filter((o) => o.image).map((o, i) => (
                <Link key={i} to={o.link.startsWith('/studio?') ? withQuery(studio, o.link.slice(8)) : o.link || studio} className="occasion" data-testid="occasion">
                  <img src={o.image} alt="" loading="lazy" />
                  <span>{tx(o.title)}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      ),
    ready: (title, text) =>
      templates.length > 0 && (
        <section className="section ready torn" data-ground="ink" aria-labelledby="ready-title">
        <div className="shell">
          <h2 id="ready-title" className="sf-h2">{loud(title)}</h2>
          {text && <p className="sf-lead">{text}</p>}
        </div>
        <Rail>
          {templates.map((template) => (
            <li key={template.id}>
              <Link to={withQuery(studio, 'template=' + template.id)} className="ready__item" data-testid="ready-design">
                <Hanger />
                <PrintedTee template={template} />
                <span>{isHy ? template.hy : template.en}</span>
              </Link>
            </li>
          ))}
        </Rail>
      </section>
      ),
    steps: (title, text) =>
      content && content.steps.length > 0 && (
        <section className="section torn" aria-labelledby="steps-title">
          <div className="shell">
          <h2 id="steps-title" className="sf-h2">{loud(title)}</h2>
          {text && <p className="sf-lead">{text}</p>}
          <ol className="how__steps">
            {content.steps.map((s, i) => (
              <li key={i}>
                <span className="how__n numeric" aria-hidden="true">{i + 1}</span>
                <div>
                  <h3>{tx(s.title)}</h3>
                  <p>{tx(s.text)}</p>
                </div>
              </li>
            ))}
          </ol>
          </div>
        </section>
      ),
    shop: (title, text) =>
      content && content.hero.length + content.tiles.length > 0 && (
        <section className="section torn" aria-labelledby="best-title">
          <div className="shell">
          <header className="sf-head">
            <h2 id="best-title" className="sf-h2">{loud(title)}</h2>
            <Link to="/shop" className="btn btn--primary">{isHy ? 'Ամբողջ խանութը' : 'The whole shop'} <IconArrowRight size={18} /></Link>
          </header>
          {text && <p className="sf-lead">{text}</p>}
          {content.tiles.length > 0 && (
            <nav className="kinds" aria-label={isHy ? 'Տեսակներ' : 'Kinds'}>
              {content.tiles.filter((tile) => tile.image && !empty(tile.link)).map((tile, i) => (
                <Link key={i} to={tile.link || '/shop'} className="kind">
                  <img src={tile.image} alt="" loading="lazy" />
                  <span>{tx(tile.title)}</span>
                </Link>
              ))}
            </nav>
          )}
          <div className="looks">
            {content.hero.filter((card) => card.image && !empty(card.ctaLink)).map((card, i) => (
              <Link key={i} to={card.ctaLink || '/shop'} className="look" data-testid="hero-card">
                <span className="look__photo"><img src={card.image} alt="" loading="lazy" /></span>
                <strong>{tx(card.title)}</strong>
                <span>{tx(card.subtitle)}</span>
              </Link>
            ))}
          </div>
          </div>
        </section>
      ),
    closing: () =>
      content && (
        <section className="closing torn" data-ground="ink">
          <div className="shell">
            <div className="closing__copy">
                <h2 className="closing__title loud" lang={locale}>{loud(tx(content.cta.title))}</h2>
                <p>{tx(content.cta.text)}</p>
                <Link to={content.cta.link || '/studio'} className="btn btn--primary btn--lg">{tx(content.cta.label)} <IconArrowRight size={18} /></Link>
            </div>
            {content.benefits.length > 0 && (
              <dl className="facts">
                {content.benefits.map((b, i) => (
                  <div key={i}>
                    <dt>{tx(b.title)}</dt>
                    <dd>{tx(b.text)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </section>
      ),
  }

  return (
    <TeeContext.Provider value={tee}>
    <div className="contents" style={teeStyle(tee)}>
      <Seo
        title={BRAND + (isHy ? ' — տպիր քո գաղափարը հագուստի վրա' : ' — print your idea on clothes')}
        description={
          isHy
            ? 'Ընտրիր հագուստը, դիր քո նկարը կամ տեքստը ցանկացած տեղում և տես արդյունքը մինչև պատվիրելը։'
            : 'Pick a garment, put your picture or words anywhere on it and see the result before you order.'
        }
        path="/"
      />

      <TryOn
        intro={content?.heroIntro}
        studio={studio}
        price={print === undefined ? undefined : (start!.colors[0]?.fromPrice || start!.basePrice) + print}
      />

      {(content?.sections ?? FIRST_SECTIONS).filter((section) => section.show).map((section) => (
        <Fragment key={section.id}>{parts[section.id]?.(tx(section.title), tx(section.text))}</Fragment>
      ))}
    </div>
    </TeeContext.Provider>
  )
}
