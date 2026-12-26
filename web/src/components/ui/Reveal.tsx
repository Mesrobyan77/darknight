import { motion, useReducedMotion } from 'framer-motion'
import type { ReactNode } from 'react'

/**
 * Scroll reveal.
 *
 * Motion here communicates that content has arrived; it never gates access to it. Under
 * `prefers-reduced-motion` the element renders in place immediately rather than fading,
 * so nothing is hidden behind an animation that will not run.
 */
export function Reveal({
  children,
  delay = 0,
  y = 24,
  className,
  as = 'div',
}: {
  children: ReactNode
  delay?: number
  y?: number
  className?: string
  as?: 'div' | 'section' | 'li' | 'article' | 'header'
}) {
  const reduced = useReducedMotion()
  const Component = motion[as]

  if (reduced) {
    return <Component className={className}>{children}</Component>
  }

  return (
    <Component
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: 0.62, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </Component>
  )
}

/**
 * Line-by-line masked type reveal, used for display headings.
 *
 * Each line sits in its own overflow-hidden box and slides up from beneath the mask,
 * which reads as typesetting rather than a generic fade.
 */
export function RevealLines({
  lines,
  className,
  delay = 0,
  lang,
}: {
  lines: string[]
  className?: string
  delay?: number
  lang?: string
}) {
  const reduced = useReducedMotion()

  return (
    <span className={className} lang={lang}>
      {lines.map((line, index) => (
        // The mask is a separate element from the moving line, so `overflow: hidden`
        // clips the slide-in without ever cropping the glyphs themselves.
        <span key={line + index} className="reveal-mask">
          {reduced ? (
            <span className="reveal-mask__line">{line}</span>
          ) : (
            <motion.span
              className="reveal-mask__line"
              initial={{ y: '112%' }}
              animate={{ y: 0 }}
              transition={{ duration: 0.9, delay: delay + index * 0.11, ease: [0.16, 1, 0.3, 1] }}
            >
              {line}
            </motion.span>
          )}
        </span>
      ))}
    </span>
  )
}
