import { create } from 'zustand'
import { messages, type Messages } from './messages'

export type Locale = 'hy' | 'en'

const STORAGE_KEY = 'dn.locale'

function readStoredLocale(): Locale {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === 'hy' || stored === 'en') return stored
    // Armenian is the brand's primary language; only an explicitly English browser
    // starts in English.
    return navigator.language.startsWith('hy') ? 'hy' : navigator.language.startsWith('en') ? 'en' : 'hy'
  } catch {
    return 'hy'
  }
}

interface LocaleState {
  locale: Locale
  setLocale: (locale: Locale) => void
  toggle: () => void
}

export const useLocaleStore = create<LocaleState>((set, get) => ({
  locale: readStoredLocale(),
  setLocale: (locale) => {
    try {
      localStorage.setItem(STORAGE_KEY, locale)
    } catch {
      /* Private browsing: the choice simply does not persist. */
    }
    document.documentElement.lang = locale
    set({ locale })
  },
  toggle: () => get().setLocale(get().locale === 'hy' ? 'en' : 'hy'),
}))

/**
 * Translation hook.
 *
 * `t` takes a dotted path so call sites read as prose, and returns the key itself when a
 * string is missing, which makes gaps visible instead of rendering blank.
 */
export function useI18n() {
  const locale = useLocaleStore((s) => s.locale)
  const setLocale = useLocaleStore((s) => s.setLocale)
  const toggle = useLocaleStore((s) => s.toggle)

  const dict = messages[locale] as unknown as Record<string, Record<string, string>>

  const t = (path: string): string => {
    const [group, key] = path.split('.')
    return dict[group]?.[key] ?? path
  }

  /**
   * Picks the right field from a record that carries both languages, such as a product
   * with `name` and `nameHy`. Falls back to the English field when the Armenian one is
   * empty rather than rendering nothing.
   */
  const pick = (source: object | null | undefined, base: string): string => {
    if (!source) return ''
    const record = source as Record<string, unknown>
    const hy = record[base + 'Hy']
    if (locale === 'hy' && typeof hy === 'string' && hy) return hy
    const fallback = record[base]
    return typeof fallback === 'string' ? fallback : ''
  }

  return { t, locale, setLocale, toggleLocale: toggle, pick, isHy: locale === 'hy' }
}

export type { Messages }
