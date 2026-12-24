import { flushSync } from 'react-dom'
import type { NavigateFunction } from 'react-router-dom'

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Opens a page while the garment's photograph travels to its place there.
 * Browsers without view transitions, and people who asked for less motion, simply navigate.
 */
export function openWithPhoto(navigate: NavigateFunction, to: string, photo: HTMLElement | null, target: string): boolean {
  if (!photo || !document.startViewTransition || calm()) return false
  photo.style.viewTransitionName = 'garment'
  let landed: HTMLElement | null = null
  const transition = document.startViewTransition(async () => {
    flushSync(() => navigate(to))
    photo.style.viewTransitionName = ''
    // The screen holds still in here, so the wait for the page's data is kept short.
    for (let i = 0; i < 24 && !landed; i++) {
      landed = document.querySelector<HTMLElement>(target)
      if (!landed) await new Promise((r) => setTimeout(r, 25))
    }
    if (landed) landed.style.viewTransitionName = 'garment'
  })
  void transition.finished.finally(() => {
    if (landed) landed.style.viewTransitionName = ''
  })
  transition.ready.catch(() => undefined)
  return true
}

/** What was just bought flies into the bag. */
export function flyToBag(photo: HTMLImageElement | null) {
  const bag = document.querySelector('.header a[href="/cart"]')
  // On a phone the bar with the bag may be tucked away: it comes back to receive the garment.
  dispatchEvent(new Event('bag'))
  if (!photo || !bag || calm()) return
  const from = photo.getBoundingClientRect()
  const to = bag.getBoundingClientRect()
  const size = Math.min(from.width, 260)
  const start = { x: from.left + from.width / 2, y: Math.max(from.top, 0) + Math.min(from.height, innerHeight) / 2 }
  const end = { x: to.left + to.width / 2, y: Math.max(to.top, 0) + to.height / 2 }

  const flyer = photo.cloneNode() as HTMLImageElement
  flyer.removeAttribute('id')
  flyer.alt = ''
  flyer.className = 'flyer'
  flyer.style.width = size + 'px'
  document.body.append(flyer)
  const at = (x: number, y: number, scale: number, turn: number) => `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${scale}) rotate(${turn}deg)`
  flyer
    .animate(
      [
        { transform: at(start.x, start.y, 1, 0), borderRadius: '16px', easing: 'cubic-bezier(0.3, 0, 0.6, 1)' },
        { transform: at((start.x + end.x) / 2, Math.min(start.y, end.y) + 40, 0.55, -8), borderRadius: '60px', offset: 0.55, easing: 'cubic-bezier(0.4, 0, 1, 1)' },
        { transform: at(end.x, end.y, 0.06, 6), borderRadius: '130px' },
      ],
      { duration: 720 },
    )
    .finished.catch(() => undefined)
    .finally(() => flyer.remove())
}
