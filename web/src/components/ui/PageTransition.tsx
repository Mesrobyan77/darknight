import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion, useScroll, useSpring } from 'framer-motion'

/**
 * Route-change curtain.
 *
 * A single bone panel wipes across on navigation. It runs for under half a second and is
 * `pointer-events: none` throughout, so it reads as a cut between scenes rather than a
 * loading screen that blocks anything.
 *
 * Under reduced motion it does not render at all.
 */
export function PageTransition() {
  const location = useLocation()
  const reduced = useReducedMotion()
  const [key, setKey] = useState(location.pathname)

  useEffect(() => {
    setKey(location.pathname)
  }, [location.pathname])

  if (reduced) return null

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={key}
        className="curtain"
        aria-hidden="true"
        initial={{ scaleY: 1 }}
        animate={{ scaleY: 0 }}
        transition={{ duration: 0.55, ease: [0.76, 0, 0.24, 1] }}
        style={{ originY: 0 }}
      />
    </AnimatePresence>
  )
}

/** Reading-progress rule pinned under the header. */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll()
  const reduced = useReducedMotion()
  const width = useSpring(scrollYProgress, { stiffness: 220, damping: 34, restDelta: 0.001 })

  if (reduced) return null
  return <motion.div className="scroll-progress" style={{ scaleX: width }} aria-hidden="true" />
}
