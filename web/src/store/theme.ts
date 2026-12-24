import { create } from 'zustand'

export type ThemePreference = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

const STORAGE_KEY = 'dn.theme'

function readStored(): ThemePreference {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored
  } catch {
    /* Storage unavailable: fall through to the default. */
  }
  return 'light'
}

function systemTheme(): ResolvedTheme {
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

function resolve(preference: ThemePreference): ResolvedTheme {
  return preference === 'system' ? systemTheme() : preference
}

/**
 * Applies the theme to the document.
 *
 * This only ever touches interface tokens. Garment colour comes from product data and
 * artwork colour from the design document, so switching theme is guaranteed not to alter
 * anything that will be printed.
 */
function apply(resolved: ResolvedTheme): void {
  document.documentElement.dataset.theme = resolved
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0c1f1b' : '#ffffff')
}

interface ThemeState {
  preference: ThemePreference
  resolved: ResolvedTheme
  setPreference: (preference: ThemePreference) => void
  cycle: () => void
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  preference: readStored(),
  resolved: resolve(readStored()),

  setPreference: (preference) => {
    try {
      localStorage.setItem(STORAGE_KEY, preference)
    } catch {
      /* The choice simply does not persist in private browsing. */
    }
    const resolved = resolve(preference)
    apply(resolved)
    set({ preference, resolved })
  },

  cycle: () => {
    const order: ThemePreference[] = ['dark', 'light', 'system']
    const next = order[(order.indexOf(get().preference) + 1) % order.length]
    get().setPreference(next)
  },
}))

/** Called once at startup, before React renders, to avoid a flash of the wrong theme. */
export function initTheme(): void {
  const { preference } = useThemeStore.getState()
  apply(resolve(preference))

  const media = window.matchMedia('(prefers-color-scheme: light)')
  media.addEventListener('change', () => {
    const state = useThemeStore.getState()
    if (state.preference !== 'system') return
    const resolved = systemTheme()
    apply(resolved)
    useThemeStore.setState({ resolved })
  })
}
