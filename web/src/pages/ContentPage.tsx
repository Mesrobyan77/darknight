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

/** Safe mini-renderer: "## heading", "- item", "1. item", paragraphs. Never injects HTML. */
function renderBody(source: string) {
  const blocks = source.replace(/\r/g, '').split(/\n{2,}/)
  return blocks.map((block, i) => {
    const lines = block.split('\n').filter((l) => l.trim() !== '')
    if (lines.length === 0) return null
    if (/^##\s/.test(lines[0])) {
      return (
        <Fragment key={i}>
          <h2>{lines[0].replace(/^##\s+/, '')}</h2>
          {lines.length > 1 && renderBody(lines.slice(1).join('\n'))}
        </Fragment>
      )
    }
    if (lines.every((l) => /^-\s/.test(l))) return <ul key={i}>{lines.map((l, j) => <li key={j}>{l.replace(/^-\s+/, '')}</li>)}</ul>
    if (lines.every((l) => /^\d+\.\s/.test(l))) return <ol key={i}>{lines.map((l, j) => <li key={j}>{l.replace(/^\d+\.\s+/, '')}</li>)}</ol>
    return <p key={i}>{lines.join(' ')}</p>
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
