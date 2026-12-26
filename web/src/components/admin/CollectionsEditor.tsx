import { useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { TEMPLATES } from '../../lib/art'
import { useI18n } from '../../lib/i18n'
import type { Paged, Product } from '../../lib/types'
import type { Collection, CollectionItem, SiteContent } from '../../pages/admin/Content'
import DesignedGarment from '../product/DesignedGarment'
import { Card, Check, LField, Row, emptyL, move } from './ContentFields'

/** Themes of the "Collections" page: which design on which garment, in which colour and on which side. */
export default function CollectionsEditor({ c, upd }: { c: SiteContent; upd: <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void }) {
  const { isHy, pick } = useI18n()
  const T = (hy: string, en: string) => (isHy ? hy : en)
  const products = useQuery({ queryKey: ['products', 'collections-editor'], queryFn: () => api.get<Paged<Product>>('/products?limit=48') }).data?.items ?? []
  const templates = c.templates ?? TEMPLATES
  const set = (i: number, patch: Partial<Collection>) => upd('collections', c.collections.map((x, j) => (j === i ? { ...x, ...patch } : x)))

  const line = (item: CollectionItem, change: (patch: Partial<CollectionItem>) => void) => {
    const product = products.find((p) => p.slug === item.product)
    const colour = product?.colors.find((x) => x.color === item.color)
    const template = templates.find((x) => x.id === item.template)
    return (
      <div className="template-edit">
        {product && colour ? <DesignedGarment product={product} colour={colour} side={item.side} template={template} /> : <span className="field__hint">{T('Սա հիմա խանութում չկա, ուստի հաճախորդը չի տեսնում։', 'Not in the shop now, so customers do not see it.')}</span>}
        <div className="grid gap-3">
          <label className="field">
            <span className="field__label">{T('Հագուստ', 'Garment')}</span>
            <select className="select" value={item.product} onChange={(e) => change({ product: e.target.value, color: products.find((p) => p.slug === e.target.value)?.colors[0]?.color ?? '' })}>
              {!product && <option value={item.product}>{item.product}</option>}
              {products.map((p) => <option key={p.id} value={p.slug}>{pick(p, 'name')}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field__label">{T('Գույն', 'Colour')}</span>
            <select className="select" value={item.color} onChange={(e) => change({ color: e.target.value })}>
              {!colour && <option value={item.color}>{item.color}</option>}
              {product?.colors.map((x) => <option key={x.color} value={x.color}>{isHy ? x.colorHy : x.color}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field__label">{T('Դիզայն', 'Design')}</span>
            <select className="select" value={item.template} onChange={(e) => change({ template: e.target.value })}>
              <option value="">{T('Առանց դիզայնի՝ հագուստն ինչպես կա', 'None: the garment as it is')}</option>
              {item.template && !template && <option value={item.template}>{item.template}</option>}
              {templates.map((x) => <option key={x.id} value={x.id}>{isHy ? x.hy : x.en}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field__label">{T('Որտեղ', 'Where')}</span>
            <select className="select" value={item.side} onChange={(e) => change({ side: e.target.value as CollectionItem['side'] })}>
              <option value="FRONT">{T('Դիմացից', 'On the front')}</option>
              <option value="BACK">{T('Մեջքին', 'On the back')}</option>
            </select>
          </label>
        </div>
      </div>
    )
  }

  return (
    <Card
      title={T('Հավաքածուներ', 'Collections')}
      hint={T('Երևում են «Հավաքածուներ» էջում։ Դիզայններն ավելանում են վերևում՝ «Պատրաստի դիզայններ» մասում։ Քո լուսանկարով պատրաստի հագուստն ավելացրու «Ապրանքներ» էջում, հետո ընտրիր այստեղ՝ առանց դիզայնի։', 'Shown on the Collections page. Designs are added above under Ready designs. Add a finished garment with your own photo under Products, then pick it here without a design.')}
      action={
        <button type="button" className="btn btn--sm" data-testid="collection-add" onClick={() => upd('collections', [{ id: 'own-' + Date.now().toString(36), title: { hy: 'Նոր հավաքածու', en: 'New collection' }, text: emptyL(), show: true, items: [] }, ...c.collections])}>
          + {T('Ավելացնել', 'Add')}
        </button>
      }
    >
      {c.collections.map((g, i) => (
        <Row
          key={g.id}
          name={'collection-' + i}
          first={i === 0}
          last={i === c.collections.length - 1}
          onRemove={() => upd('collections', c.collections.filter((_, j) => j !== i))}
          onUp={() => upd('collections', move(c.collections, i, Math.max(0, i - 1)))}
          onDown={() => upd('collections', move(c.collections, i, Math.min(c.collections.length - 1, i + 1)))}
        >
          <Check label={T('Երևում է', 'Shown')} checked={g.show} onChange={(show) => set(i, { show })} />
          <LField label={T('Անուն', 'Name')} value={g.title} onChange={(title) => set(i, { title })} />
          <LField label={T('Տեքստ', 'Text')} value={g.text} onChange={(text) => set(i, { text })} />
          {g.items.map((item, k) => (
            <Row
              key={k}
              name={'collection-' + i + '-item-' + k}
              first={k === 0}
              last={k === g.items.length - 1}
              onRemove={() => set(i, { items: g.items.filter((_, j) => j !== k) })}
              onUp={() => set(i, { items: move(g.items, k, Math.max(0, k - 1)) })}
              onDown={() => set(i, { items: move(g.items, k, Math.min(g.items.length - 1, k + 1)) })}
            >
              {line(item, (patch) => set(i, { items: g.items.map((x, j) => (j === k ? { ...x, ...patch } : x)) }))}
            </Row>
          ))}
          <button
            type="button"
            className="btn btn--sm w-fit"
            data-testid={'collection-' + i + '-item-add'}
            disabled={products.length === 0 || g.items.length >= 24}
            onClick={() => set(i, { items: [...g.items, { product: products[0].slug, color: products[0].colors[0]?.color ?? '', template: templates[0]?.id ?? '', side: 'FRONT' }] })}
          >
            + {T('Ավելացնել հագուստ', 'Add a garment')}
          </button>
        </Row>
      ))}
    </Card>
  )
}
