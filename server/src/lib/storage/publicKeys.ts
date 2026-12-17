import path from 'node:path'

/**
 * Storage prefixes whose objects are intentionally public: generated mockups, catalogue
 * photography and customer design previews. Everything else (customer artwork, production
 * files) is private and must go through an authorized route.
 */
export const PUBLIC_KEY_PREFIXES = ['mockups/', 'photos/', 'catalogue/', 'design-previews/'] as const

/** Decides whether a raw request path (or storage key) refers to a public object. */
export function isPublicStorageKey(rawPath: string): boolean {
  let key: string
  try {
    key = decodeURIComponent(rawPath).replace(/^\/+/, '')
  } catch {
    return false
  }
  if (!key || key.includes('\0') || key.includes('\\')) return false
  const normalized = path.posix.normalize(key)
  if (normalized.startsWith('..') || normalized.startsWith('/')) return false
  if (normalized.endsWith('.meta.json')) return false
  return PUBLIC_KEY_PREFIXES.some((prefix) => normalized.startsWith(prefix))
}
