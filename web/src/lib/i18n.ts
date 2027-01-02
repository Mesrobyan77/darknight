import { BRAND } from './brand'
import { create } from 'zustand'
import { messages, type Messages } from './messages'

export type Locale = 'hy' | 'en'

/** Names stored in capitals are shown in sentence case; ordinary text is left alone. */
export function calm(text: string): string {
  if (/\p{Ll}/u.test(text) || !/\p{Lu}{4}/u.test(text) || text.includes(BRAND)) return text
  const lower = text.toLocaleLowerCase('hy-AM').replace(/եւ|եվ/g, 'և')
  return lower.charAt(0).toLocaleUpperCase('hy-AM') + lower.slice(1)
}

/** For words the page sets in capitals: a browser turns «և» into «ԵՒ», while Armenian writes «ԵՎ». */
export const loud = (text: string): string => text.replace(/և/g, 'եվ')

/** What a customer's own words become in capitals: on the screen and, the same way, in `reconstruct.ts`. */
export const capitals = (text: string): string => loud(text).toLocaleUpperCase('hy-AM')

const STORAGE_KEY = 'dn.locale'

function readStoredLocale(): Locale {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === 'hy' || stored === 'en') return stored
    // Armenian is the brand's primary language. Many customers in Armenia use English-language
    // browsers, so the browser language must not decide it: English is an explicit choice.
    return 'hy'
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

// The page is served as Armenian: an English choice kept from last time must be said again at every load.
if (typeof document !== 'undefined') document.documentElement.lang = useLocaleStore.getState().locale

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
    if (locale === 'hy' && typeof hy === 'string' && hy) return calm(hy)
    const fallback = record[base]
    return typeof fallback === 'string' ? calm(fallback) : ''
  }

  return { t, locale, setLocale, toggleLocale: toggle, pick, isHy: locale === 'hy' }
}

export type { Messages }
