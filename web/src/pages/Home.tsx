import type React from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'

import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { useContent } from '../lib/content'
import { priceParts } from '../lib/format'
import type { Paged, Product } from '../lib/types'
import ProductCard, { ProductCardSkeleton } from '../components/product/ProductCard'
import { Seo } from '../components/ui/Feedback'
import { IconArrowRight } from '../components/ui/Icons'

/** Where a "Design" button should land for a printable product. */
const studioLink = (p: Product) => '/studio/' + p.slug

export default function Home() {
  const { isHy, locale, pick } = useI18n()
  const { content, tx } = useContent()

  const printable = useQuery({
    queryKey: ['products', 'printable-home'],
    queryFn: () => api.get<Paged<Product>>('/products?printable=true&limit=4'),
  })
  const bestsellers = useQuery({
    queryKey: ['products', 'bestsellers'],
    queryFn: () => api.get<Paged<Product>>('/products?bestseller=true&limit=4'),
  })


  return (
    <>
      <Seo
        title="DARKNIGHT.AM — Wear your idea"
        description={
          isHy
            ? 'Ստեղծիր քո սեփական հագուստը՝ հայերեն տառատեսակով և դիմացկուն տպագրությամբ։'
            : 'Design your own clothing in the browser. Armenian type, durable printing.'
        }
        path="/"
      />

      {/* HERO: garments worn by real people, hanging from a rail. No text sits on a photo;
          the card's name and link appear only on hover or keyboard focus. */}
      <section className="sf-hero" data-testid="home-hero">
        {content && (
          <div className="shell sf-hero__intro">
            <h1 className="sf-hero__title" lang={locale}>{tx(content.heroIntro.title)}</h1>
            <p className="sf-hero__sub">{tx(content.heroIntro.subtitle)}</p>
            <div className="sf-hero__actions">
              <Link to={content.heroIntro.ctaLink || '/studio'} className="btn btn--primary btn--lg">
                {tx(content.heroIntro.ctaLabel)} <IconArrowRight size={18} />
              </Link>
              <Link to="/shop" className="btn btn--ghost btn--lg">{isHy ? 'Խանութ' : 'Shop'}</Link>
            </div>
          </div>
        )}
        <div className="sf-rail" data-testid="hero-rail">
          <div className="sf-rail__bar" aria-hidden="true" />
          <ul className="sf-rail__items">
            {content?.hero.map((card, i) => (
              <li key={i} className="sf-hang" style={{ '--i': i } as React.CSSProperties}>
                <Link to={card.ctaLink || '/shop'} className="sf-hang__link" data-testid="hero-card">
                  <span className="sf-hang__hook" aria-hidden="true" />
                  <span className="sf-hang__photo">
                    <img src={card.image} alt={tx(card.title)} loading={i < 3 ? 'eager' : 'lazy'} draggable={false} />
                    <span className="sf-hang__info">
                      <span className="sf-eyebrow">{tx(card.eyebrow)}</span>
                      <strong>{tx(card.title)}</strong>
                      <span>{tx(card.subtitle)}</span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* CATEGORY TILES */}
      {content && content.tiles.length > 0 && (
        <section className="section shell" aria-labelledby="tiles-title">
          <h2 id="tiles-title" className="sf-h2">{isHy ? 'Ընտրիր հագուստը' : 'Choose your garment'}</h2>
          <div className="sf-tiles">
            {content.tiles.map((tile, i) => (
              <Link key={i} to={tile.link || '/shop'} className="sf-tile">
                <img src={tile.image} alt="" loading="lazy" />
                <span className="sf-tile__name">{tx(tile.title)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* PRINTABLE PRODUCTS */}
      <section className="section shell" aria-labelledby="design-title">
        <header className="sf-head">
          <h2 id="design-title" className="sf-h2">{isHy ? 'Տպիր քո դիզայնը' : 'Print your design'}</h2>
          <Link to="/shop?printable=true" className="link meta">{isHy ? 'ԲՈԼՈՐԸ' : 'VIEW ALL'}</Link>
        </header>
        <div className="sf-products">
          {printable.isLoading && Array.from({ length: 4 }).map((_, i) => <ProductCardSkeleton key={i} />)}
          {printable.data?.items.map((p) => {
            const color = p.colors[0]
            const img = color?.mockups?.FRONT ?? p.images[0]?.url
            const price = priceParts(color?.fromPrice || p.basePrice, locale)
            return (
              <article key={p.id} className="sf-product" data-testid="design-card">
                <Link to={'/product/' + p.slug} className="sf-product__media">
                  {img && <img src={img} alt={pick(p, 'name')} loading="lazy" />}
                </Link>
                <div className="sf-product__info">
                  <h3>{pick(p, 'name')}</h3>
                  <p className="sf-product__price numeric">{price.value} <small>{price.currency}</small></p>
                  <Link to={studioLink(p)} className="btn btn--primary btn--sm">{isHy ? 'Դիզայն' : 'Design'}</Link>
                </div>
              </article>
            )
          })}
        </div>
      </section>

      {/* HOW TO ORDER */}
      {content && content.steps.length > 0 && (
        <section className="section sf-band" aria-labelledby="steps-title">
          <div className="shell">
            <h2 id="steps-title" className="sf-h2">{isHy ? 'Ինչպես պատվիրել' : 'How to order'}</h2>
            <ol className="sf-steps">
              {content.steps.map((s, i) => (
                <li key={i}>
                  <span className="sf-steps__n numeric">{i + 1}</span>
                  <h3>{tx(s.title)}</h3>
                  <p>{tx(s.text)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {/* BESTSELLERS */}
      {(bestsellers.data?.items.length ?? 0) > 0 && (
        <section className="section shell" aria-labelledby="best-title">
          <header className="sf-head">
            <h2 id="best-title" className="sf-h2">{isHy ? 'Հիթեր' : 'Bestsellers'}</h2>
            <Link to="/shop" className="link meta">{isHy ? 'ԲՈԼՈՐԸ' : 'VIEW ALL'}</Link>
          </header>
          <div className="sf-products">
            {bestsellers.data!.items.map((p, i) => (
              <ProductCard key={p.id} product={p} index={i} />
            ))}
          </div>
        </section>
      )}

      {/* WHY US */}
      {content && content.benefits.length > 0 && (
        <section className="section shell" aria-labelledby="why-title">
          <h2 id="why-title" className="sf-h2">{isHy ? 'Ինչու՞ մենք' : 'Why DARKNIGHT'}</h2>
          <ul className="sf-benefits">
            {content.benefits.map((b, i) => (
              <li key={i}>
                <h3>{tx(b.title)}</h3>
                <p>{tx(b.text)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* CTA */}
      {content?.cta && (
        <section className="sf-cta">
          {content.cta.image && <img src={content.cta.image} alt="" loading="lazy" />}
          <div className="sf-cta__shade" />
          <div className="shell sf-cta__body">
            <h2 className="sf-cta__title" lang={locale}>{tx(content.cta.title)}</h2>
            <p>{tx(content.cta.text)}</p>
            <Link to={content.cta.link || '/studio'} className="btn btn--primary btn--lg">{tx(content.cta.label)}</Link>
          </div>
        </section>
      )}
    </>
  )
}
