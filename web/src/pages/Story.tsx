import { Link } from 'react-router-dom'

import { useI18n } from '../lib/i18n'
import { Seo } from '../components/ui/Feedback'
import { Grain, Reveal } from '../components/ui/Reveal'
import { IconArrowRight } from '../components/ui/Icons'

export default function Story() {
  const { t, locale, isHy } = useI18n()

  /*
   * A plate per chapter, keyed by chapter number so the two locales share one mapping.
   *
   * These are the editorial photographs downloaded by `tsx tools/pexels.ts sync`; the
   * chapter about Yerevan shows Yerevan, and the chapters about production show real
   * screen printing rather than a stock idea of it.
   */
  const CHAPTER_ART: Record<string, { src: string; alt: string; altHy: string }> = {
    '01': {
      src: '/uploads/photos/editorial-yerevan.jpg',
      alt: 'Yerevan at night',
      altHy: 'Երևանը գիշերով',
    },
    '02': {
      src: '/uploads/photos/editorial-fabric.jpg',
      alt: 'Close detail of black cotton fabric',
      altHy: 'Սև բամբակե գործվածքի մանրամասը',
    },
    '03': {
      src: '/uploads/photos/editorial-screen.jpg',
      alt: 'A screen being pulled over a garment',
      altHy: 'Տպագրական շրջանակը հագուստի վրա',
    },
    '04': {
      src: '/uploads/photos/editorial-press.jpg',
      alt: 'A printing press in a workshop',
      altHy: 'Տպագրական հաստոց արհեստանոցում',
    },
    '05': {
      src: '/uploads/photos/editorial-studio.jpg',
      alt: 'Stacked screen frames in a print workshop',
      altHy: 'Տպագրական շրջանակները արհեստանոցում',
    },
  }

  const chapters = isHy
    ? [
        {
          n: '01',
          h: 'ԵՐԵՎԱՆ, ԳԻՇԵՐԸ',
          p: 'Darknight-ը սկսվեց մի պարզ բանից՝ քաղաքում վաճառվող հագուստը մերը չէր։ Ուրիշի գաղափարը, ուրիշի տառատեսակը, ուրիշի լեզուն։',
        },
        {
          n: '02',
          h: 'ՀԱՅԵՐԵՆ ՏԱՌԱՏԵՍԱԿ',
          p: 'Հայերենը ոչ թե դեկորացիա է, այլ հիմք։ Ստուդիան աշխատում է հայերեն Unicode-ով ամբողջությամբ՝ էկրանից մինչև 300 DPI տպագրական ֆայլ։',
        },
        {
          n: '03',
          h: 'ՎԵԿՏՈՐԸ ՄՆՈՒՄ Է ՎԵԿՏՈՐ',
          p: 'Եթե բեռնում ես SVG, այն մնում է վեկտոր։ Եթե գրում ես տեքստ, այն մնում է տեքստ։ Ոչինչ չի վերածվում սքրինշոթի ճանապարհին։',
        },
        {
          n: '04',
          h: 'ՏՊԱԳՐՈՒԹՅՈՒՆ, ՈՉ ԽՈՍՏՈՒՄ',
          p: 'Յուրաքանչյուր պատվեր անցնում է իրական ստուգում՝ լուծաչափ, տպագրական տարածք, տառատեսակների առկայություն։ Եթե ինչ-որ բան կարգին չէ, մենք ասում ենք։',
        },
      ]
    : [
        {
          n: '01',
          h: 'YEREVAN, AT NIGHT',
          p: 'Darknight started from something simple: the clothing sold in this city was not ours. Someone else idea, someone else typeface, someone else language.',
        },
        {
          n: '02',
          h: 'ARMENIAN TYPE',
          p: 'Armenian is the foundation, not decoration. The studio handles Armenian Unicode end to end, from the screen to the 300 DPI production file.',
        },
        {
          n: '03',
          h: 'VECTORS STAY VECTORS',
          p: 'Upload an SVG and it stays an SVG. Set text and it stays text. Nothing is flattened into a screenshot along the way.',
        },
        {
          n: '04',
          h: 'PRINTING, NOT PROMISES',
          p: 'Every order is really validated: resolution, print area, font availability. If something will not print well, we say so before it is made.',
        },
      ]

  return (
    <>
      <Seo
        title={t('nav.story')}
        description={
          isHy
            ? 'Darknight.am-ի պատմությունը՝ հայերեն տառատեսակ, վեկտորային դիզայն և իրական տպագրություն Երևանից։'
            : 'The Darknight.am story: Armenian type, vector design and real production printing from Yerevan.'
        }
        path="/story"
      />

      <section className="story-hero">
        <Grain className="hero__grain" opacity={0.35} />
        <div className="shell">
          <p className="eyebrow mb-5">{isHy ? 'ՊԱՏՄՈՒԹՅՈՒՆ' : 'STORY'}</p>
          <h1 className="story-hero__title" lang={locale}>
            {isHy ? (
              <>
                ԳԻՇԵՐԸ
                <br />
                ՄԵՐՆ Է
              </>
            ) : (
              <>
                THE NIGHT
                <br />
                IS OURS
              </>
            )}
          </h1>
          <p className="lede mt-6">{t('home.statementSub')}</p>
        </div>
      </section>

      <div className="shell section">
        <div className="chapters">
          {chapters.map((chapter, index) => (
            <Reveal key={chapter.n} as="article" className="chapter" delay={index * 0.06}>
              <span className="chapter__n numeric">{chapter.n}</span>
              <div>
                <h2 className="chapter__h" lang={locale}>
                  {chapter.h}
                </h2>
                <p className="chapter__p">{chapter.p}</p>
              </div>
              {CHAPTER_ART[chapter.n] && (
                <figure className="chapter__art">
                  <img
                    src={CHAPTER_ART[chapter.n].src}
                    alt={isHy ? CHAPTER_ART[chapter.n].altHy : CHAPTER_ART[chapter.n].alt}
                    loading="lazy"
                    decoding="async"
                    width={1800}
                    height={1012}
                  />
                </figure>
              )}
            </Reveal>
          ))}
        </div>
      </div>

      <section className="final shell">
        <Reveal>
          <h2 className="final__title" lang={locale}>
            {t('home.createTitle')}
          </h2>
          <Link to="/studio" className="btn btn--primary btn--lg">
            {t('home.createCta')}
            <IconArrowRight size={18} />
          </Link>
        </Reveal>
      </section>
    </>
  )
}
