import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { ART, tryOnTemplate } from '../../lib/art'
import { loud, useI18n } from '../../lib/i18n'
import type { SiteContent } from '../../lib/content'
import { useContent } from '../../lib/content'
import { formatPrice } from '../../lib/format'
import { changePicture, givePicture } from '../../lib/handoff'
import { PICTURES, prepared } from '../../lib/picture'
import { calm } from '../../lib/motion'
import { IconArrowRight, IconUpload } from '../ui/Icons'
import LivingTee from './LivingTee'
import { withQuery } from './tee'

/** Each drawing comes with its own poster to hang on, and a word until the visitor types one. */
const CHOICES = [
  { id: 'pomegranate', poster: 'lime', hy: 'Երևան', en: 'Yerevan' },
  { id: 'mountain', poster: 'concrete', hy: 'Հայաստան', en: 'Armenia' },
  { id: 'heart', poster: 'violet', hy: 'Մամա', en: 'Mum' },
  { id: 'sun', poster: 'orange', hy: 'Արև', en: 'Sunny' },
  { id: 'paw', poster: 'lime', hy: 'Բոբիկ', en: 'Rex' },
]
const choiceOf = (id: string) => CHOICES.find((c) => c.id === id)!

const MAX = 14

/** What the shirt tries on by itself, once, until somebody touches anything. */
const SHOW = ['heart', 'mountain', 'paw', 'pomegranate']

/** «քո» and "your" are what the shop is about, so they are the word on the lime label. */
function Title({ text }: { text: string }) {
  // Split on spaces rather than with a lookbehind, which iPhones before iOS 16.4 cannot read.
  const words = text.split(' ')
  const at = words.findIndex((word) => /^(քո|your)$/i.test(word))
  if (at < 0) return <>{loud(text)}</>
  return <>{loud(words.slice(0, at).join(' '))} <span className="hero__mark">{loud(words[at])}</span> {loud(words.slice(at + 1).join(' '))}</>
}

/** The hero is the product: type a word, pick a drawing, and the shirt already wears it. */
export default function TryOn({ intro, studio, price }: { intro?: SiteContent['heroIntro']; studio: string; price?: number }) {
  const { isHy, locale } = useI18n()
  const { content, tx } = useContent()
  /** The drawing on the shirt, and the one before it, whose poster stays under the new one. */
  const [{ art, from }, setLook] = useState<{ art: string; from?: string }>({ art: CHOICES[0].id })
  const wear = (next: string) => setLook((now) => (now.art === next ? now : { art: next, from: now.art }))
  const [word, setWord] = useState<string | null>(null)
  const [picture, setPicture] = useState<string>()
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
    // Most browsers cannot show an iPhone's own format: it is opened first, and goes to the studio so.
    void prepared(file).catch(() => file).then((ready) => {
      if (ready !== file && !changePicture(file, ready)) return
      setPicture(URL.createObjectURL(ready))
    })
  }
  const dropPicture = () => {
    givePicture(null)
    setPicture(undefined)
  }

  const { poster, ...words } = choiceOf(art)
  const sample = isHy ? words.hy : words.en
  const text = (word ?? sample).trim()
  const query = new URLSearchParams({ art, ...(text ? { text } : {}) })

  return (
    <section className="hero" data-testid="home-hero" data-ground="ink" data-look={art}>
      <div className="shell hero__grid">
        <div className="hero__copy">
          <h1 className="hero__title loud" lang={locale}>
            <Title text={intro ? tx(intro.title) : isHy ? 'Տպիր քո գաղափարը հագուստի վրա' : 'Print your idea on real clothes'} />
          </h1>
          <p className="hero__sub">{intro && tx(intro.subtitle)}</p>

          <div className="tryon">
            <svg className="tryon__arrow" viewBox="0 0 104 60" aria-hidden="true">
              <path d="M4 50 C22 16 56 6 94 20 M78 8 L96 21 L77 33" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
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
            {(word ?? '').length >= MAX && (
              <p className="tryon__label" role="status">{isHy ? 'Այստեղ ' + MAX + ' նիշ է տեղավորվում։ Ավելին գրիր ստուդիայում։' : MAX + ' letters fit here. Write more in the studio.'}</p>
            )}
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
                    onClick={() => {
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
            <Link to={picture ? studio : withQuery(studio, String(query))} className="btn btn--primary btn--lg" data-testid="tryon-continue">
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
                  accept={PICTURES}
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

        <div className="hero__garment" aria-label={isHy ? 'Շապիկ՝ քո տպագրությամբ' : 'T-shirt with your print'} role="img">
          {from && <span className="poster" data-poster={choiceOf(from).poster} />}
          <span key={art} className="poster poster--new" data-poster={poster} />
          <LivingTee template={tryOnTemplate(art, text)} picture={picture} />
          <div className="stickers">
            {content?.benefits.slice(0, 3).map((b, i) => (
              <span key={i} className="sticker" data-poster={i < 2 ? 'paper' : poster === 'lime' ? 'violet' : 'lime'}>{tx(b.title)}</span>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
