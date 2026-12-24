import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { ART, tryOnTemplate } from '../../lib/art'
import { useI18n } from '../../lib/i18n'
import type { SiteContent } from '../../lib/content'
import { useContent } from '../../lib/content'
import { formatPrice } from '../../lib/format'
import { givePicture } from '../../lib/handoff'
import { calm } from '../../lib/motion'
import { IconArrowRight, IconUpload } from '../ui/Icons'
import LivingTee from './LivingTee'

/** Each drawing comes with its own sheet of backdrop paper, and a word until the visitor types one. */
const CHOICES = [
  { id: 'pomegranate', paper: 'apricot', hy: 'Երևան', en: 'Yerevan' },
  { id: 'mountain', paper: 'sky', hy: 'Հայաստան', en: 'Armenia' },
  { id: 'heart', paper: 'rose', hy: 'Մամա', en: 'Mum' },
  { id: 'sun', paper: 'butter', hy: 'Արև', en: 'Sunny' },
  { id: 'paw', paper: 'pistachio', hy: 'Բոբիկ', en: 'Rex' },
]
const choiceOf = (id: string) => CHOICES.find((c) => c.id === id)!

const MAX = 14

/** What the shirt tries on by itself, once, until somebody touches anything. */
const SHOW = ['heart', 'mountain', 'paw', 'pomegranate']

/** The hero is the product: type a word, pick a drawing, and the shirt already wears it. */
export default function TryOn({ intro, studio, price }: { intro?: SiteContent['heroIntro']; studio: string; price?: number }) {
  const { isHy, locale } = useI18n()
  const { tx } = useContent()
  /** The drawing on the shirt, and the one before it, whose paper opens to let the new one through. */
  const [{ art, from }, setLook] = useState<{ art: string; from?: string }>({ art: CHOICES[0].id })
  const wear = (next: string) => setLook((now) => (now.art === next ? now : { art: next, from: now.art }))
  const [word, setWord] = useState<string | null>(null)
  const [picture, setPicture] = useState<string>()
  const [spot, setSpot] = useState<string>()
  const touched = useRef(false)

  // The shirt tries on a few designs to show what it does, then rests on the first one.
  useEffect(() => {
    if (calm()) return
    const timers = SHOW.map((s, i) =>
      setTimeout(() => {
        if (!touched.current && !document.hidden) wear(s)
      }, 2000 + i * 2600),
    )
    return () => timers.forEach(clearTimeout)
  }, [])
  const take = () => {
    touched.current = true
  }

  useEffect(() => () => {
    if (picture) URL.revokeObjectURL(picture)
  }, [picture])
  const choose = (file?: File) => {
    if (!file) return
    take()
    givePicture(file)
    setWord(null)
    setPicture(URL.createObjectURL(file))
  }
  const dropPicture = () => {
    givePicture(null)
    setPicture(undefined)
  }

  const { paper, ...words } = choiceOf(art)
  const sample = isHy ? words.hy : words.en
  const text = (word ?? sample).trim()
  const query = new URLSearchParams({ art, ...(text ? { text } : {}) })

  return (
    <section className="hero" data-testid="home-hero" data-paper={paper}>
      {from && <span key={art} className="hero__old" data-paper={choiceOf(from).paper} style={spot ? { ['--spot' as string]: spot } : undefined} aria-hidden="true" />}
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
              placeholder={sample}
              autoComplete="off"
              onFocus={take}
              onChange={(e) => {
                take()
                dropPicture()
                setWord(e.target.value)
              }}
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
                    aria-pressed={!picture && art === choice.id}
                    aria-label={isHy ? drawing.hy : drawing.en}
                    onClick={(e) => {
                      // The new sheet of paper opens out from the drawing that was chosen.
                      const dot = e.currentTarget.getBoundingClientRect()
                      const hero = e.currentTarget.closest('.hero')!.getBoundingClientRect()
                      setSpot(dot.left + dot.width / 2 - hero.left + 'px ' + (dot.top + dot.height / 2 - hero.top) + 'px')
                      take()
                      dropPicture()
                      wear(choice.id)
                    }}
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
            <Link to={picture ? studio : studio + '?' + query} className="btn btn--primary btn--lg" data-testid="tryon-continue">
              {isHy ? 'Շարունակել ստուդիայում' : 'Continue in the studio'} <IconArrowRight size={18} />
            </Link>
            {intro?.ctaLink && intro.ctaLink !== '/studio' ? (
              <Link to={intro.ctaLink} className="btn btn--ghost btn--lg">
                {isHy ? 'Տպել իմ նկարը' : 'Print my picture'}
              </Link>
            ) : (
              <label className="btn btn--ghost btn--lg hero__upload">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="sr-only"
                  data-testid="hero-picture"
                  onChange={(e) => {
                    choose(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
                <IconUpload size={18} />
                {picture ? (isHy ? 'Ուրիշ նկար' : 'Another picture') : isHy ? 'Տպել իմ նկարը' : 'Print my picture'}
              </label>
            )}
          </div>
          {price !== undefined && (
            <p className="hero__price">
              <strong className="numeric">{formatPrice(price, locale)}</strong> {isHy ? 'շապիկը՝ տպագրությամբ' : 'for the shirt with your print'}
            </p>
          )}
        </div>

        <div className="hero__garment" aria-label={isHy ? 'Սպիտակ շապիկ՝ քո տպագրությամբ' : 'White tee with your print'} role="img">
          <LivingTee template={tryOnTemplate(art, text)} picture={picture} />
        </div>
      </div>
    </section>
  )
}
