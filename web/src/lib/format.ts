import type { Locale } from './i18n'

/**
 * Formats a price in Armenian dram.
 *
 * AMD has no minor unit in retail use, so amounts are whole numbers with a thin space
 * group separator, which is how prices are written in Armenia.
 */
export function formatPrice(amount: number, locale: Locale = 'hy'): string {
  const rounded = Math.round(amount)
  const grouped = new Intl.NumberFormat(locale === 'hy' ? 'hy-AM' : 'en-US', {
    maximumFractionDigits: 0,
  }).format(rounded)
  return grouped + ' AMD'
}

/** Price split into parts, for typographic control over the currency mark. */
export function priceParts(amount: number, locale: Locale = 'hy'): { value: string; currency: string } {
  return {
    value: new Intl.NumberFormat(locale === 'hy' ? 'hy-AM' : 'en-US', { maximumFractionDigits: 0 }).format(
      Math.round(amount),
    ),
    currency: 'AMD',
  }
}

// Chrome ships without Armenian dates and quietly falls back to English, so they are written here.
const MONTHS_HY = ['հունվարի', 'փետրվարի', 'մարտի', 'ապրիլի', 'մայիսի', 'հունիսի', 'հուլիսի', 'օգոստոսի', 'սեպտեմբերի', 'հոկտեմբերի', 'նոյեմբերի', 'դեկտեմբերի']

export function formatDate(value: string | Date, locale: Locale = 'hy'): string {
  const date = typeof value === 'string' ? new Date(value) : value
  if (locale === 'hy') return MONTHS_HY[date.getMonth()] + ' ' + date.getDate() + ', ' + date.getFullYear()
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export function formatDateTime(value: string | Date, locale: Locale = 'hy'): string {
  const date = typeof value === 'string' ? new Date(value) : value
  if (locale === 'hy') {
    const time = [date.getHours(), date.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':')
    return MONTHS_HY[date.getMonth()] + ' ' + date.getDate() + ', ' + time
  }
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

/** Relative time such as "3 days ago", used in activity feeds. */
export function formatRelative(value: string | Date, locale: Locale = 'hy'): string {
  const date = typeof value === 'string' ? new Date(value) : value
  const seconds = Math.round((date.getTime() - Date.now()) / 1000)
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ['year', 31536000],
    ['month', 2592000],
    ['week', 604800],
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ]

  if (locale === 'hy') {
    const names: Record<string, string> = { year: 'տարի', month: 'ամիս', week: 'շաբաթ', day: 'օր', hour: 'ժամ', minute: 'րոպե' }
    const found = units.find(([, size]) => Math.abs(seconds) >= size)
    return found ? Math.round(Math.abs(seconds) / found[1]) + ' ' + names[found[0]] + ' առաջ' : 'հենց նոր'
  }

  for (const [unit, secondsInUnit] of units) {
    if (Math.abs(seconds) >= secondsInUnit) {
      return rtf.format(Math.round(seconds / secondsInUnit), unit)
    }
  }
  return rtf.format(Math.round(seconds), 'second')
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

/**
 * Formats an Armenian phone number for display: +374 77 12 34 56.
 * Anything that does not match the expected shape is returned untouched rather than
 * mangled.
 */
export function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  if (digits.length === 11 && digits.startsWith('374')) {
    const local = digits.slice(3)
    return '+374 ' + local.slice(0, 2) + ' ' + local.slice(2, 4) + ' ' + local.slice(4, 6) + ' ' + local.slice(6)
  }
  return phone
}

/** Millimetres shown to one decimal, for print dimensions. */
export function formatMm(value: number): string {
  return value.toFixed(1) + ' mm'
}
