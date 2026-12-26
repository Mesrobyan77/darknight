import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

export type SortKey = 'featured' | 'newest' | 'price-asc' | 'price-desc' | 'name'

export interface ShopFilters {
  colors: string[]
  sizes: string[]
  types: string[]
  minPrice?: number
  maxPrice?: number
  sort: SortKey
  search?: string
  audience?: 'WOMEN' | 'MEN' | 'KIDS'
  printable?: boolean
}

/**
 * Shop filter state, stored entirely in the URL.
 *
 * Keeping it there rather than in component state means a filtered view survives a
 * refresh, can be shared as a link, and works with the browser's back button — which is
 * how people actually expect a catalogue to behave.
 */
export function useShopFilters() {
  const [params, setParams] = useSearchParams()

  const filters = useMemo<ShopFilters>(() => {
    const list = (key: string) => params.get(key)?.split(',').filter(Boolean) ?? []
    const number = (key: string) => {
      const raw = params.get(key)
      const value = raw === null ? Number.NaN : Number(raw)
      return Number.isFinite(value) ? value : undefined
    }

    return {
      colors: list('color'),
      sizes: list('size'),
      types: list('type'),
      minPrice: number('minPrice'),
      maxPrice: number('maxPrice'),
      sort: (params.get('sort') as SortKey) || 'featured',
      search: params.get('search') || undefined,
      audience: (['WOMEN', 'MEN', 'KIDS'] as const).find((a) => a === params.get('audience')),
      printable: params.get('printable') === 'true' ? true : undefined,
    }
  }, [params])

  /** Writes a value, removing the key entirely when it is empty so URLs stay clean. */
  const setParam = useCallback(
    (key: string, value: string | number | string[] | undefined) => {
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous)
          const empty =
            value === undefined || value === '' || (Array.isArray(value) && value.length === 0)

          if (empty) next.delete(key)
          else next.set(key, Array.isArray(value) ? value.join(',') : String(value))

          // Any filter change returns to the first page of results.
          if (key !== 'page') next.delete('page')
          return next
        },
        { replace: true },
      )
    },
    [setParams],
  )

  const toggleInList = useCallback(
    (key: 'color' | 'size' | 'type', value: string) => {
      const current = params.get(key)?.split(',').filter(Boolean) ?? []
      const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value]
      setParam(key, next)
    },
    [params, setParam],
  )

  const clear = useCallback(() => {
    setParams(new URLSearchParams(), { replace: true })
  }, [setParams])

  const activeCount =
    filters.colors.length +
    filters.sizes.length +
    filters.types.length +
    (filters.minPrice !== undefined ? 1 : 0) +
    (filters.maxPrice !== undefined ? 1 : 0) +
    (filters.search ? 1 : 0) +
    (filters.audience ? 1 : 0) +
    (filters.printable ? 1 : 0)

  /** Serialises the current filters into the catalogue API query string. */
  const toQuery = useCallback(
    (extra: Record<string, string | number | undefined> = {}) => {
      const query = new URLSearchParams()
      if (filters.colors.length) query.set('color', filters.colors.join(','))
      if (filters.sizes.length) query.set('size', filters.sizes.join(','))
      if (filters.types.length) query.set('type', filters.types.join(','))
      if (filters.minPrice !== undefined) query.set('minPrice', String(filters.minPrice))
      if (filters.maxPrice !== undefined) query.set('maxPrice', String(filters.maxPrice))
      if (filters.search) query.set('search', filters.search)
      if (filters.audience) query.set('audience', filters.audience)
      if (filters.printable) query.set('printable', 'true')
      query.set('sort', filters.sort)

      for (const [key, value] of Object.entries(extra)) {
        if (value !== undefined) query.set(key, String(value))
      }
      return query.toString()
    },
    [filters],
  )

  return { filters, setParam, toggleInList, clear, activeCount, toQuery }
}
