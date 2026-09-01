const SPECIAL = /[.*+?^${}()|[\]\\]/g

/**
 * Escapes user-supplied text so it can be embedded in a RegExp literal safely.
 *
 * Admin and catalogue search accept free text; without this a customer name containing
 * `(` or `*` would either throw or match far more than intended.
 */
export function escapeRegex(value: string): string {
  return value.replace(SPECIAL, '\\$&')
}

/** Case-insensitive "contains" matcher for a free-text search term. */
export function containsRegex(value: string): RegExp {
  return new RegExp(escapeRegex(value), 'i')
}

/** Case-insensitive exact matcher, used for filter values such as colour names. */
export function exactRegex(value: string): RegExp {
  return new RegExp('^' + escapeRegex(value) + '$', 'i')
}

/** Matches a path separator on either platform. */
export const PATH_SEPARATOR = /[/\\]/

/** Matches one or more leading path separators. */
export const LEADING_SEPARATORS = /^[/\\]+/
