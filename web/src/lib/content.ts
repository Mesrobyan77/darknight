import { useQuery } from '@tanstack/react-query'
import { api } from './api'
import { TEMPLATES } from './art'
import { calm, useI18n } from './i18n'
import type { SiteContent, L } from '../pages/admin/Content'

export type { SiteContent, L }

/** Ready designs to offer: the shop's own list once edited, otherwise the ones shipped here. */
export function useTemplates() {
  const { content, isLoading } = useContent()
  return { templates: (content?.templates ?? TEMPLATES).filter((t) => t.show !== false), isLoading }
}

/** The menu as the shop arranged it, without links to pages that are switched off. */
export function useMenu() {
  const { content } = useContent()
  const live = new Set(content?.pages.map((p) => '/p/' + p.slug))
  return (content?.menu ?? []).filter((m) => m.show && (!m.link.startsWith('/p/') || live.has(m.link)))
}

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
