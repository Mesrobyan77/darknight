import { useEffect, useRef, type ReactNode } from 'react'

import { calm } from '../../lib/motion'

/** Shirts on a clothes rail: they swing when the rail is pushed or the page is scrolled past. */
export default function Rail({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const row = ref.current!
    let angle = 0
    let speed = 0
    let frame = 0
    let last = 0
    let left = row.scrollLeft
    let top = scrollY
    let near = false
    const quiet = calm()

    const step = (now: number) => {
      const dt = Math.min(0.033, last ? (now - last) / 1000 : 0.016)
      last = now
      speed += (-angle * 46 - speed * 2.6) * dt
      angle += speed * dt
      row.style.setProperty('--swing', angle.toFixed(2))
      const still = Math.abs(angle) < 0.03 && Math.abs(speed) < 0.1
      if (still) row.style.setProperty('--swing', '0')
      frame = still ? 0 : requestAnimationFrame(step)
    }
    const push = (by: number) => {
      if (quiet || !near) return
      speed = Math.max(-75, Math.min(75, speed + by))
      if (!frame) {
        last = 0
        frame = requestAnimationFrame(step)
      }
    }
    const onRow = () => {
      push((row.scrollLeft - left) * 0.9)
      left = row.scrollLeft
    }
    const onPage = () => {
      push((scrollY - top) * 0.06)
      top = scrollY
    }
    const watcher = new IntersectionObserver(([entry]) => {
      const arrived = entry.isIntersecting && !near
      near = entry.isIntersecting
      if (arrived) push(48)
    }, { threshold: 0.25 })
    watcher.observe(row)

    // A mouse can take hold of the rail as a finger does.
    let grip: { x: number; from: number; moved: boolean } | null = null
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button === 0) grip = { x: e.clientX, from: row.scrollLeft, moved: false }
    }
    const move = (e: PointerEvent) => {
      if (!grip) return
      if (Math.abs(e.clientX - grip.x) > 5) grip.moved = true
      if (!grip.moved) return
      row.dataset.held = 'true'
      row.scrollLeft = grip.from - (e.clientX - grip.x)
    }
    const up = () => {
      delete row.dataset.held
      // Kept until the click that follows has been judged.
      const was = grip
      setTimeout(() => {
        if (grip === was) grip = null
      })
    }
    const click = (e: MouseEvent) => {
      if (grip?.moved) e.preventDefault()
    }
    row.addEventListener('scroll', onRow, { passive: true })
    addEventListener('scroll', onPage, { passive: true })
    row.addEventListener('pointerdown', down)
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    row.addEventListener('click', click, true)
    const noDrag = (e: Event) => e.preventDefault()
    row.addEventListener('dragstart', noDrag)
    return () => {
      cancelAnimationFrame(frame)
      watcher.disconnect()
      row.removeEventListener('scroll', onRow)
      removeEventListener('scroll', onPage)
      row.removeEventListener('pointerdown', down)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      row.removeEventListener('click', click, true)
      row.removeEventListener('dragstart', noDrag)
    }
  }, [])

  return <ul ref={ref} className="ready__row">{children}</ul>
}
