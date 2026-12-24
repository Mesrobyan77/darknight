import { useState } from 'react'
import { Link } from 'react-router-dom'

import { ART, tryOnTemplate } from '../../lib/art'
import { useI18n } from '../../lib/i18n'
import type { SiteContent } from '../../lib/content'
import { useContent } from '../../lib/content'
import { IconArrowRight } from '../ui/Icons'
import PrintedTee from './PrintedTee'

/** Each drawing comes with its own sheet of backdrop paper. */
const CHOICES = [
  { id: 'pomegranate', paper: 'apricot' },
  { id: 'mountain', paper: 'sky' },
  { id: 'heart', paper: 'rose' },
  { id: 'sun', paper: 'butter' },
  { id: 'paw', paper: 'pistachio' },
] as const

const MAX = 14

/** The hero is the product: type a word, pick a drawing, and the shirt already wears it. */
export default function TryOn({ intro, studio }: { intro?: SiteContent['heroIntro']; studio: string }) {
  const { isHy, locale } = useI18n()
  const { tx } = useContent()
  const [art, setArt] = useState<string>(CHOICES[0].id)
  const [word, setWord] = useState<string | null>(null)

  const text = (word ?? (isHy ? 'Երևան' : 'Yerevan')).trim()
  const paper = CHOICES.find((c) => c.id === art)?.paper ?? 'apricot'
  const query = new URLSearchParams({ art, ...(text ? { text } : {}) })

  return (
    <section className="hero" data-testid="home-hero" data-paper={paper}>
      <div className="shell hero__grid">
        <div className="hero__copy">
          <h1 className="hero__title" lang={locale}>
            {intro ? tx(intro.title) : isHy ? 'Տպիր քո գաղափարը հագուստի վրա' : 'Print your idea on real clothes'}
          </h1>
          <p className="hero__sub">{intro && tx(intro.subtitle)}</p>

          <div className="tryon">
            <label className="tryon__label" htmlFor="tryon-word">
              {isHy ? 'Գրիր մի բառ և տես շապիկի վրա' : 'Type a word and see it on the shirt'}
            </label>
            <input
              id="tryon-word"
              className="tryon__input"
              value={word ?? ''}
              maxLength={MAX}
              placeholder={isHy ? 'Երևան' : 'Yerevan'}
              autoComplete="off"
              onChange={(e) => setWord(e.target.value)}
              data-testid="tryon-word"
            />
            <div className="tryon__arts" role="group" aria-label={isHy ? 'Նկար' : 'Drawing'}>
              {CHOICES.map((choice) => {
                const drawing = ART.find((a) => a.id === choice.id)!
                return (
                  <button
                    key={choice.id}
                    type="button"
                    className="tryon__art"
                    aria-pressed={art === choice.id}
                    aria-label={isHy ? drawing.hy : drawing.en}
                    onClick={() => setArt(choice.id)}
                  >
                    <svg viewBox="-4 -4 108 110" aria-hidden="true">
                      <path d={drawing.d} fill="currentColor" />
                    </svg>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="hero__actions">
            <Link to={studio + '?' + query} className="btn btn--primary btn--lg" data-testid="tryon-continue">
              {isHy ? 'Շարունակել ստուդիայում' : 'Continue in the studio'} <IconArrowRight size={18} />
            </Link>
            <Link to={intro?.ctaLink || '/studio'} className="btn btn--ghost btn--lg">
              {isHy ? 'Տպել իմ նկարը' : 'Print my picture'}
            </Link>
          </div>
        </div>

        <div className="hero__garment" aria-label={isHy ? 'Սպիտակ շապիկ՝ քո տպագրությամբ' : 'White tee with your print'} role="img">
          <PrintedTee template={tryOnTemplate(art, text)} eager />
        </div>
      </div>
    </section>
  )
}
