import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'

import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import type { Category, Paged, Product } from '../lib/types'
import ProductCard, { ProductCardSkeleton } from '../components/product/ProductCard'
import { Grain, Reveal, RevealLines } from '../components/ui/Reveal'
import { Seo } from '../components/ui/Feedback'
import { IconArrowDown, IconArrowRight } from '../components/ui/Icons'

/* The hero garment is a seeded mockup, referenced directly so the largest element on the
   page paints without waiting for an API round trip. */
const HERO_GARMENT = '/uploads/mockups/hoodie-black-front.svg'

/** Print area of the hoodie front, matching the seeded product configuration. */
const HERO_PRINT_BOX = { top: '21%', left: '34%', width: '32%', height: '30.5%' }

export default function Home() {
  const { t, locale, pick, isHy } = useI18n()

  const featured = useQuery({
    queryKey: ['products', 'featured'],
    queryFn: () => api.get<Paged<Product>>('/products?featured=true&limit=5'),
  })

  const bestsellers = useQuery({
    queryKey: ['products', 'bestsellers'],
    queryFn: () => api.get<Paged<Product>>('/products?bestseller=true&limit=6'),
  })

  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get<{ items: Category[] }>('/categories'),
  })

  const heroLines = [t('home.heroLine1'), t('home.heroLine2')]

  return (
    <>
      <Seo
        title="DARKNIGHT.AM — Wear your idea"
        description={
          isHy
            ? 'Ստեղծիր քո սեփական հագուստը՝ հայերեն տառատեսակով, վեկտորային գրաֆիկայով և 300 DPI տպագրությամբ։'
            : 'Design your own streetwear in the browser. Armenian type, vector artwork, 300 DPI production printing.'
        }
        path="/"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Organization',
          name: 'DARKNIGHT.AM',
          url: 'https://darknight.am',
          description: 'Premium Armenian streetwear and custom design studio.',
          address: { '@type': 'PostalAddress', addressLocality: 'Yerevan', addressCountry: 'AM' },
        }}
      />

      {/* ------------------------------- HERO ------------------------------- */}
      <section className="hero">
        <div className="hero__ground" />
        <Grain className="hero__grain" />

        <div className="shell hero__body">
          <Reveal className="hero__garment" delay={0.15} y={40}>
            <img
              src={HERO_GARMENT}
              alt={isHy ? 'Սև հուդի հայերեն տպագրությամբ' : 'Black hoodie with Armenian print'}
              width={1000}
              height={1150}
              fetchPriority="high"
              decoding="async"
            />
            {/* The print sits inside the real print area, exactly as the studio composites it. */}
            <div className="hero__print" style={HERO_PRINT_BOX} aria-hidden="true">
              <span lang="hy">
                ԱՐԱՐԻՐ
                <br />
                ՔՈ
                <br />
                ՍԵՓԱԿԱՆԸ
                <small>DARKNIGHT.AM</small>
              </span>
            </div>
          </Reveal>

          <div className="hero__type">
            <h1 className="hero__title">
              <RevealLines lines={heroLines} delay={0.2} lang={locale} />
            </h1>

            <Reveal delay={0.62} y={16}>
              <div className="hero__actions">
                <Link to="/studio" className="btn btn--primary btn--lg">
                  {t('home.heroPrimary')}
                </Link>
                <Link to="/shop" className="btn btn--bracket btn--lg">
                  {t('home.heroSecondary')}
                </Link>
              </div>
            </Reveal>
          </div>
        </div>

        <div className="shell hero__foot">
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <a href="mailto:hello@darknight.am">{isHy ? 'ԿԱՊ' : 'CONTACT'}</a>
            <span aria-hidden="true">/</span>
            <a href="https://instagram.com/darknight.am" target="_blank" rel="noreferrer noopener">
              {isHy ? 'ՀԵՏԵՎԵԼ' : 'FOLLOW'}
            </a>
            <span aria-hidden="true">/</span>
            <Link to="/story">{isHy ? 'ՊԱՏՄՈՒԹՅՈՒՆ' : 'STORY'}</Link>
          </div>
          <span className="hero__scroll">
            {t('home.scroll')}
            <IconArrowDown size={16} />
          </span>
        </div>
      </section>

      {/* ------------------------------ MARQUEE ----------------------------- */}
      <div className="marquee" aria-hidden="true">
        {[0, 1].map((copy) => (
          <div className="marquee__track" key={copy}>
            {[
              isHy ? 'ԳԻՇԵՐԸ ՄԵՐՆ Է' : 'THE NIGHT IS OURS',
              isHy ? 'ՀԱԳԻՐ ՔՈ ԳԱՂԱՓԱՐԸ' : 'WEAR YOUR IDEA',
              isHy ? '300 DPI ՏՊԱԳՐՈՒԹՅՈՒՆ' : '300 DPI PRODUCTION',
              isHy ? 'ՊԱՏՐԱՍՏՎԱԾ ԵՐԵՎԱՆՈՒՄ' : 'MADE IN YEREVAN',
            ].map((phrase) => (
              <span key={phrase}>
                {phrase}
                <span className="marquee__dot">•</span>
              </span>
            ))}
          </div>
        ))}
      </div>

      {/* ----------------------------- STATEMENT ---------------------------- */}
      <section className="section shell" id="statement">
        <div className="statement">
          <Reveal>
            <p className="eyebrow mb-4">01 / {isHy ? 'ԴԻՐՔՈՐՈՇՈՒՄ' : 'POSITION'}</p>
            <h2 className="statement__title" lang={locale}>
              {t('home.statement')}
            </h2>
          </Reveal>
          <Reveal delay={0.12}>
            <p className="lede">{t('home.statementSub')}</p>
            <Link to="/studio" className="link mt-5 inline-flex items-center gap-2">
              {t('home.createCta')}
              <IconArrowRight size={16} />
            </Link>
          </Reveal>
        </div>
      </section>

      {/* ---------------------------- COLLECTIONS --------------------------- */}
      <section className="section shell" id="collections">
        <header className="mb-6 flex items-baseline justify-between gap-4 border-b border-line pb-4">
          <h2 className="shop__title" lang={locale}>
            {t('home.collectionsTitle')}
          </h2>
          <Link to="/shop" className="link meta">
            {isHy ? 'ԲՈԼՈՐԸ' : 'VIEW ALL'}
          </Link>
        </header>

        <div className="collections">
          {(categories.data?.items ?? []).map((category, index) => (
            <Reveal key={category.id} as="div" delay={index * 0.06}>
              <Link to={'/shop/' + category.slug} className="collection h-full">
                <div className="collection__art">
                  <img
                    src={collectionArt(category.slug)}
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    decoding="async"
                    width={1000}
                    height={1150}
                  />
                </div>
                <h3 className="collection__name" lang={locale}>
                  {pick(category, 'name')}
                </h3>
                <p className="collection__meta">
                  <span className="numeric">{String(category.productCount).padStart(2, '0')}</span>
                  <span aria-hidden="true">—</span>
                  <span>{pick(category, 'description')}</span>
                </p>
              </Link>
            </Reveal>
          ))}

          {categories.isLoading &&
            Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="collection">
                <div className="skeleton absolute inset-0" />
              </div>
            ))}
        </div>
      </section>

      {/* -------------------------- CREATE YOUR OWN ------------------------- */}
      <section className="create section" id="create">
        <div className="shell create__inner">
          <Reveal>
            <p className="eyebrow mb-5">02 / {isHy ? 'ՍՏՈՒԴԻԱ' : 'THE STUDIO'}</p>
            <h2 className="create__title" lang={locale}>
              {isHy ? (
                <>
                  ՍՏԵՂԾԻՐ
                  <br />
                  <em>ՔՈ ՍԵՓԱԿԱՆԸ</em>
                </>
              ) : (
                <>
                  CREATE
                  <br />
                  YOUR
                  <br />
                  <em>OWN</em>
                </>
              )}
            </h2>
            <p className="lede mt-6">{t('home.createBody')}</p>
            <Link to="/studio" className="btn btn--primary btn--lg mt-6">
              {t('home.createCta')}
              <IconArrowRight size={18} />
            </Link>
          </Reveal>

          <Reveal delay={0.14}>
            <div className="create__stage">
              <img
                src="/uploads/mockups/tee-bone-front.svg"
                alt={isHy ? 'Շապիկ տպագրական տարածքի ուղեցույցով' : 'T-shirt showing the print area guide'}
                loading="lazy"
                decoding="async"
                width={1000}
                height={1150}
              />
              <span
                className="create__guide"
                style={{ top: '22%', left: '33%', width: '34%', height: '34%' }}
                aria-hidden="true"
              />
            </div>
          </Reveal>
        </div>
      </section>

      {/* ---------------------------- SELECTED ------------------------------ */}
      <section className="section shell" id="selected">
        <header className="mb-6 flex flex-wrap items-baseline justify-between gap-3 border-b border-line pb-4">
          <div>
            <h2 className="shop__title" lang={locale}>
              {t('home.selectedTitle')}
            </h2>
            <p className="meta mt-2">{t('home.selectedSub')}</p>
          </div>
          <Link to="/shop" className="link meta">
            {isHy ? 'ԲՈԼՈՐ ԱՊՐԱՆՔՆԵՐԸ' : 'ALL PRODUCTS'}
          </Link>
        </header>

        <div className="shop__grid">
          {bestsellers.isLoading &&
            Array.from({ length: 4 }).map((_, i) => <ProductCardSkeleton key={i} variant={i === 0 ? 'split' : 'default'} />)}

          {(bestsellers.data?.items ?? featured.data?.items ?? []).map((product, index) => (
            <ProductCard
              key={product.id}
              product={product}
              index={index}
              variant={index % 5 === 0 ? 'split' : index % 5 === 1 ? 'image' : 'default'}
            />
          ))}
        </div>
      </section>

      {/* ----------------------------- PROCESS ------------------------------ */}
      <section className="section shell" id="process">
        <Reveal>
          <p className="eyebrow mb-6">03 / {t('home.processTitle')}</p>
        </Reveal>
        <div className="steps">
          {(isHy
            ? [
                { h: 'ԸՆՏՐԻՐ', p: 'Ընտրիր հագուստը, գույնը և չափսը։' },
                { h: 'ԴԻԶԱՅՆԻՐ', p: 'Բեռնիր PNG կամ SVG, ավելացրու հայերեն տեքստ, տեղափոխիր։' },
                { h: 'ՍՏՈՒԳԻՐ', p: 'Համակարգը ստուգում է լուծաչափը և տպագրական տարածքը։' },
                { h: 'ՍՏԱՑԻՐ', p: '300 DPI տպագրություն, առաքում ամբողջ Հայաստանում։' },
              ]
            : [
                { h: 'CHOOSE', p: 'Pick the garment, the colour and the size.' },
                { h: 'DESIGN', p: 'Upload PNG or SVG, set Armenian type, move it where you want it.' },
                { h: 'VALIDATE', p: 'We check resolution and print area before anything is made.' },
                { h: 'RECEIVE', p: '300 DPI production printing, delivered across Armenia.' },
              ]
          ).map((step, index) => (
            <Reveal key={step.h} as="div" className="step" delay={index * 0.07}>
              <h3 lang={locale}>{step.h}</h3>
              <p>{step.p}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ---------------------------- FINAL CTA ----------------------------- */}
      <section className="final shell" id="start">
        <Reveal>
          <h2 className="final__title" lang={locale}>
            {t('home.finalTitle')}
          </h2>
          <Link to="/studio" className="btn btn--primary btn--lg">
            {t('home.finalCta')}
            <IconArrowRight size={18} />
          </Link>
        </Reveal>
      </section>
    </>
  )
}

/**
 * Maps a category to the image that best represents it.
 *
 * Referenced by path rather than fetched, because these are decided by the catalogue's
 * shape rather than by data, and the tiles should paint with the rest of the section.
 * Every category the seed creates is listed; the fallback exists for a category added
 * later from the admin, which will show a garment rather than a broken image.
 */
function collectionArt(slug: string): string {
  const map: Record<string, string> = {
    hoodies: '/uploads/photos/hoodie-charcoal-1.jpg',
    't-shirts': '/uploads/photos/tee-black-1.jpg',
    oversized: '/uploads/photos/oversized-bone-1.jpg',
    sweatshirts: '/uploads/photos/sweatshirt-beige-1.jpg',
    parkas: '/uploads/catalogue/sentinel-fur-hood-parka.jpg',
    jackets: '/uploads/catalogue/casing-leather-bomber.jpg',
    coats: '/uploads/catalogue/nocturne-long-coat.jpg',
    knitwear: '/uploads/catalogue/standard-crewneck-knit.jpg',
  }
  return map[slug] ?? '/uploads/mockups/tee-black-front.svg'
}
