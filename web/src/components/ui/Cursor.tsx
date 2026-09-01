import { useEffect, useRef, useState } from 'react'

/**
 * Custom cursor.
 *
 * A small ring that follows the pointer and grows into a labelled disc over things worth
 * acting on. Three rules keep it from becoming a gimmick:
 *
 * 1. It only exists on devices with a real pointer. Touch never sees it.
 * 2. The native cursor is hidden only while this one is active, so a keyboard or
 *    screen-reader user is never left without one.
 * 3. It reads `data-cursor` from the element under the pointer rather than guessing, so a
 *    label always describes what will actually happen.
 */

const FOLLOW = 0.18

export default function Cursor() {
  const dotRef = useRef<HTMLDivElement>(null)
  const [label, setLabel] = useState<string | null>(null)
  const [active, setActive] = useState(false)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    // Coarse pointers and reduced-motion users get the native cursor, untouched.
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)')
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (!fine.matches || reduced.matches) return

    document.documentElement.classList.add('has-custom-cursor')

    const target = { x: window.innerWidth / 2, y: window.innerHeight / 2 }
    const current = { ...target }
    let frame = 0

    const render = () => {
      current.x += (target.x - current.x) * FOLLOW
      current.y += (target.y - current.y) * FOLLOW
      if (dotRef.current) {
        dotRef.current.style.transform =
          'translate3d(' + (current.x - 20) + 'px, ' + (current.y - 20) + 'px, 0)'
      }
      frame = requestAnimationFrame(render)
    }
    frame = requestAnimationFrame(render)

    const onMove = (event: PointerEvent) => {
      target.x = event.clientX
      target.y = event.clientY
      setVisible(true)

      const element = (event.target as HTMLElement)?.closest<HTMLElement>(
        '[data-cursor], a, button, [role="button"], input, textarea, select, label',
      )

      if (!element) {
        setActive(false)
        setLabel(null)
        return
      }

      setActive(true)
      setLabel(element.dataset.cursor ?? null)
    }

    const onLeave = () => setVisible(false)

    window.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('pointerleave', onLeave)

    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerleave', onLeave)
      document.documentElement.classList.remove('has-custom-cursor')
    }
  }, [])

  return (
    <div
      ref={dotRef}
      className="cursor"
      data-active={active}
      data-labelled={Boolean(label)}
      data-visible={visible}
      aria-hidden="true"
    >
      {label && <span className="cursor__label">{label}</span>}
    </div>
  )
}

/**
 * Magnetic pull for a primary action.
 *
 * The element leans a few pixels toward the pointer and springs back on exit. It is a
 * transform only, so it never changes the hit area or the layout.
 */
export function useMagnetic<T extends HTMLElement>(strength = 0.28) {
  const ref = useRef<T>(null)

  useEffect(() => {
    const element = ref.current
    if (!element) return

    const fine = window.matchMedia('(hover: hover) and (pointer: fine)')
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (!fine.matches || reduced.matches) return

    const onMove = (event: PointerEvent) => {
      const rect = element.getBoundingClientRect()
      const dx = event.clientX - (rect.left + rect.width / 2)
      const dy = event.clientY - (rect.top + rect.height / 2)
      element.style.transform = 'translate(' + dx * strength + 'px, ' + dy * strength + 'px)'
    }

    const onLeave = () => {
      element.style.transform = ''
    }

    element.addEventListener('pointermove', onMove)
    element.addEventListener('pointerleave', onLeave)
    return () => {
      element.removeEventListener('pointermove', onMove)
      element.removeEventListener('pointerleave', onLeave)
    }
  }, [strength])

  return ref
}
