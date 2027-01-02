import { BRAND } from '../lib/brand'
import { Fragment } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import type { DeliveryOption } from '../lib/types'
import { DeliveryPrices } from '../components/product/DeliveryPrices'
import { useI18n } from '../lib/i18n'
import { useContent } from '../lib/content'
import { LoadingState, Seo } from '../components/ui/Feedback'
import NotFound from './NotFound'

const KINDS = { heading: /^##\s+/, bullet: /^-\s+/, step: /^\d+\.\s+/ }
const kindOf = (line: string) => (Object.keys(KINDS) as Array<keyof typeof KINDS>).find((kind) => KINDS[kind].test(line)) ?? 'words'

/**
 * Safe mini-renderer: "## heading", "- item", "1. item", paragraphs. Never injects HTML.
 * Lines of one kind go together, so a list may follow a sentence without an empty line between them,
 * and a line break typed in the admin is a line break on the page.
 */
function renderBody(source: string) {
  const groups: Array<{ kind: ReturnType<typeof kindOf>; lines: string[] }> = []
  let apart = true
  for (const raw of source.replace(/\r/g, '').split('\n')) {
    const line = raw.trim()
    if (!line) {
      apart = true
      continue
    }
    const kind = kindOf(line)
    const text = kind === 'words' ? line : line.replace(KINDS[kind], '')
    const last = groups.at(-1)
    if (last && !apart && last.kind === kind && kind !== 'heading') last.lines.push(text)
    else groups.push({ kind, lines: [text] })
    apart = false
  }
  return groups.map(({ kind, lines }, i) => {
    if (kind === 'heading') return <h2 key={i}>{lines[0]}</h2>
    if (kind === 'bullet') return <ul key={i}>{lines.map((l, j) => <li key={j}>{l}</li>)}</ul>
    if (kind === 'step') return <ol key={i}>{lines.map((l, j) => <li key={j}>{l}</li>)}</ol>
    return <p key={i}>{lines.map((l, j) => <Fragment key={j}>{j > 0 && <br />}{l}</Fragment>)}</p>
  })
}

/** Straight from the shop's settings, so this page can never quote an old price. */
function Delivery() {
  const { isHy } = useI18n()
  const delivery = useQuery({ queryKey: ['delivery-options'], queryFn: () => api.get<{ methods: DeliveryOption[] }>('/settings/delivery') })
  if (!delivery.data?.methods.length) return null
  return (
    <>
      <h2>{isHy ? 'Առաքման գինը' : 'What delivery costs'}</h2>
      <DeliveryPrices methods={delivery.data.methods} />
    </>
  )
}

export default function ContentPage() {
  const { slug } = useParams()
  const { isHy } = useI18n()
  const { content, isLoading, tx } = useContent()
  if (isLoading) return <LoadingState />
  const page = content?.pages.find((p) => p.slug === slug)
  if (!page) return <NotFound />
  return (
    <article className="shell sf-page" data-testid="content-page">
      <Seo title={tx(page.title) + ' — ' + BRAND} description={tx(page.title)} path={'/p/' + page.slug} />
      <h1 lang={isHy ? 'hy' : 'en'}>{tx(page.title)}</h1>
      {renderBody(isHy ? page.body.hy || page.body.en : page.body.en || page.body.hy)}
      {page.slug === 'how-to-order' && <Delivery />}
    </article>
  )
}
