import { lazy, type ComponentType } from 'react'

const KEY = 'dn.renewed'

/**
 * A page loaded when it is first opened. A tab left open while the site was updated asks for a
 * file that no longer exists; loading the site again brings the new one. Once only: if that does
 * not help within half a minute, PageGuard says so instead of reloading for ever.
 */
export const page = <P extends object = object>(load: () => Promise<{ default: ComponentType<P> }>) =>
  lazy(() =>
    load().catch((error: unknown) => {
      try {
        if (Date.now() - Number(sessionStorage.getItem(KEY)) < 30_000) throw error
        sessionStorage.setItem(KEY, String(Date.now()))
      } catch {
        throw error
      }
      location.reload()
      return new Promise<never>(() => undefined)
    }),
  )
