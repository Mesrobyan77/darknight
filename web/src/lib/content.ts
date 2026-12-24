import { useQuery } from '@tanstack/react-query'
import { api } from './api'
import { calm, useI18n } from './i18n'
import type { SiteContent, L } from '../pages/admin/Content'

export type { SiteContent, L }

/** Storefront copy and imagery, edited in the admin under Content. */
export function useContent() {
  const query = useQuery({
    queryKey: ['content'],
    queryFn: () => api.get<{ content: SiteContent }>('/settings/content'),
    staleTime: 30_000,
  })
  const { isHy } = useI18n()
  /** Picks the active language, falling back to the other one if it is empty. */
  const tx = (value: L | undefined): string => (value ? calm(isHy ? value.hy || value.en : value.en || value.hy) : '')
  return { content: query.data?.content, isLoading: query.isLoading, tx }
}
