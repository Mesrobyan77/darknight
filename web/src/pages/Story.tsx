import { Link } from 'react-router-dom'

import { useContent } from '../lib/content'
import { loud, useI18n } from '../lib/i18n'
import { LoadingState, Seo } from '../components/ui/Feedback'
import { Reveal } from '../components/ui/Reveal'
import { IconArrowRight } from '../components/ui/Icons'

export default function Story() {
  const { t, locale, isHy } = useI18n()

  const { content, isLoading, tx } = useContent()
  if (isLoading) return <LoadingState />
  const story = content?.story

  return (
    <>
      <Seo
        title={t('nav.story')}
        description={
          isHy
            ? 'Hagnem-ի պատմությունը՝ հայերեն տառատեսակ, վեկտորային դիզայն և իրական տպագրություն Երևանից։'
            : 'The Hagnem story: Armenian type, vector design and real production printing from Yerevan.'
        }
        path="/story"
      />

      <section className="story-hero" data-ground="ink">
        <div className="shell">
          <h1 className="story-hero__title loud" lang={locale}>
            {loud(tx(story?.title))}
          </h1>
          <p className="lede mt-6">{tx(story?.text)}</p>
        </div>
      </section>

      <div className="shell section">
        <div className="chapters">
          {story?.chapters.map((chapter, index) => (
            <Reveal key={index} as="article" className="chapter" delay={index * 0.06}>
              <span className="chapter__n numeric">{String(index + 1).padStart(2, '0')}</span>
              <div>
                <h2 className="chapter__h" lang={locale}>
                  {tx(chapter.title)}
                </h2>
                <p className="chapter__p">{tx(chapter.text)}</p>
              </div>
              {chapter.image && (
                <figure className="chapter__art">
                  <img src={chapter.image} alt="" loading="lazy" decoding="async" width={1800} height={1012} />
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
