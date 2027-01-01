import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { adminError } from '../../lib/adminError'
import { confirmDialog } from '../../store/confirm'
import { toast } from '../../store/toast'
import { ErrorState, LoadingState } from '../../components/ui/Feedback'
import ImageField from '../../components/admin/ImageField'
import CollectionsEditor from '../../components/admin/CollectionsEditor'
import ContentExtras from '../../components/admin/ContentExtras'
import { LField, Row, Text, emptyL, move } from '../../components/admin/ContentFields'
import type { Template } from '../../lib/art'
import { useAdminPage } from './AdminLayout'

export interface L { hy: string; en: string }
export interface SiteContent {
  heroIntro: { title: L; subtitle: L; ctaLabel: L; ctaLink: string }
  announcement: { enabled: boolean; text: L; link: string }
  hero: Array<{ image: string; eyebrow: L; title: L; subtitle: L; ctaLabel: L; ctaLink: string }>
  tiles: Array<{ image: string; title: L; link: string }>
  occasions: Array<{ image: string; title: L; link: string }>
  steps: Array<{ title: L; text: L }>
  benefits: Array<{ title: L; text: L }>
  cta: { image: string; title: L; text: L; label: L; link: string }
  contact: { phone: string; email: string; instagram: string; address: L; hours: L }
  pages: Array<{ slug: string; title: L; body: L; published: boolean }>
  sections: Array<{ id: string; show: boolean; title: L; text: L }>
  menu: Array<{ label: L; link: string; show: boolean }>
  story: { title: L; text: L; chapters: Array<{ title: L; text: L; image: string }> }
  social: Array<{ label: string; link: string }>
  collections: Collection[]
  /** Absent until edited: the site then uses the designs and phrases it ships with. */
  templates?: Template[]
  phrases?: string[]
}

export interface CollectionItem { product: string; color: string; template: string; side: 'FRONT' | 'BACK' }
export interface Collection { id: string; title: L; text: L; show: boolean; items: CollectionItem[] }

/** Typed but not saved. Kept while the owner looks at another section, so a press in the menu does not cost it. */
let unsaved: SiteContent | null = null

export default function Content() {
  const { isHy } = useI18n()
  const queryClient = useQueryClient()
  useAdminPage({ title: 'Content', titleHy: 'Կայքի տեսքը', crumbs: ['Dashboard', 'Content'] }, [])

  const query = useQuery({
    queryKey: ['admin', 'content'],
    queryFn: () => api.get<{ content: SiteContent }>('/admin/content'),
  })
  const [c, setC] = useState<SiteContent | null>(null)
  const saved = query.data?.content
  useEffect(() => {
    if (!saved) return
    if (unsaved) toast.info(isHy ? 'Չպահպանված փոփոխություններդ այստեղ են' : 'Your unsaved changes are still here')
    setC(unsaved ?? saved)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved])
  const changed = Boolean(c && saved && c !== saved && JSON.stringify(c) !== JSON.stringify(saved))
  useEffect(() => {
    if (c) unsaved = changed ? c : null
    if (!changed) return
    const ask = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [c, changed])

  const save = useMutation({
    mutationFn: () => api.put<{ content: SiteContent }>('/admin/content', {
        ...c,
        // Half-filled lines are dropped rather than refused.
        phrases: c?.phrases?.map((p) => p.trim()).filter(Boolean),
        social: c?.social.filter((s) => s.label.trim() && s.link.trim() !== 'https://'),
        collections: c?.collections.map((g) => ({ ...g, items: g.items.filter((i) => i.product) })),
        menu: c?.menu.filter((m) => m.label.hy.trim() || m.label.en.trim()),
      }),
    onSuccess: (result) => {
      unsaved = null
      setC(result.content)
      queryClient.setQueryData(['admin', 'content'], (before: object | undefined) => ({ ...before, content: result.content }))
      void queryClient.invalidateQueries({ queryKey: ['admin', 'content'] })
      void queryClient.invalidateQueries({ queryKey: ['content'] })
      toast.success(isHy ? 'Պահպանված է' : 'Saved')
    },
    onError: (error) => toast.error(adminError(error, isHy)),
  })

  if (query.isLoading || !c) return <LoadingState />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />

  const upd = <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => setC({ ...c, [key]: value })
  const T = (hy: string, en: string) => (isHy ? hy : en)

  return (
    <>
      <div className="save-bar">
        <p className="meta">{T('Խանութի էջերի տեքստերն ու նկարները։ Կայքում երևում են, երբ սեղմես «Պահպանել ամեն ինչ»։', 'Storefront text and imagery. They appear on the site as soon as you save.')}</p>
        {changed && (
          <>
            <strong data-testid="content-unsaved">{T('Կան չպահպանված փոփոխություններ', 'There are unsaved changes')}</strong>
            <button
              type="button"
              className="btn btn--sm"
              data-testid="content-discard"
              onClick={async () => {
                const sure = await confirmDialog({
                  title: T('Հետ վերցնե՞լ չպահպանված փոփոխությունները', 'Undo the unsaved changes?'),
                  message: T('Կմնա այն, ինչ հիմա կայքում է։', 'What is on the site now will stay.'),
                  confirmLabel: T('Հետ վերցնել', 'Undo'),
                  danger: true,
                })
                if (sure) setC(saved!)
              }}
            >
              {T('Հետ վերցնել', 'Undo all')}
            </button>
          </>
        )}
        <button type="button" className="btn btn--primary" onClick={() => save.mutate()} disabled={save.isPending} data-testid="content-save">
          {T('Պահպանել ամեն ինչ', 'Save all')}
        </button>
      </div>

      <section className="chart-card">
        <div className="chart-card__head"><h2 className="chart-card__title">{T('Հայտարարության տող (կայքի վերևում)', 'Announcement bar')}</h2></div>
        <div className="chart-card__body grid gap-4">
          <label className="check">
            <input type="checkbox" checked={c.announcement.enabled} onChange={(e) => upd('announcement', { ...c.announcement, enabled: e.target.checked })} />
            <span>{T('Ցուցադրել', 'Show')}</span>
          </label>
          <LField label={T('Տեքստ', 'Text')} value={c.announcement.text} onChange={(v) => upd('announcement', { ...c.announcement, text: v })} />
          <Text label={T('Հղում', 'Link')} value={c.announcement.link} onChange={(v) => upd('announcement', { ...c.announcement, link: v })} />
        </div>
      </section>

      <section className="chart-card">
        <div className="chart-card__head"><h2 className="chart-card__title">{T('Գլխավոր վերնագիր', 'Hero heading')}</h2></div>
        <div className="chart-card__body grid gap-4">
          <LField label={T('Վերնագիր', 'Title')} value={c.heroIntro.title} onChange={(v) => upd('heroIntro', { ...c.heroIntro, title: v })} />
          <LField label={T('Նկարագրություն', 'Subtitle')} rows={2} value={c.heroIntro.subtitle} onChange={(v) => upd('heroIntro', { ...c.heroIntro, subtitle: v })} />
          <Text label={T('«Շարունակել ստուդիայում» կոճակի հղում', 'Button link')} value={c.heroIntro.ctaLink} onChange={(v) => upd('heroIntro', { ...c.heroIntro, ctaLink: v })} />
        </div>
      </section>

      <ContentExtras c={c} upd={upd} />
      <CollectionsEditor c={c} upd={upd} />

      <section className="chart-card">
        <div className="chart-card__head">
          <h2 className="chart-card__title">{T('Լուսանկարներ գլխավոր էջում', 'Photo cards on the home page')}</h2>
          <button type="button" className="btn btn--sm" onClick={() => upd('hero', [...c.hero, { image: '', eyebrow: emptyL(), title: emptyL(), subtitle: emptyL(), ctaLabel: emptyL(), ctaLink: '/shop' }])}>+ {T('Ավելացնել', 'Add')}</button>
        </div>
        <div className="chart-card__body grid gap-5">
          {c.hero.map((s, i) => (
            <Row first={i === 0} last={i === c.hero.length - 1} key={i} name={'hero-' + i} onRemove={() => upd('hero', c.hero.filter((_, j) => j !== i))} onUp={() => upd('hero', move(c.hero, i, Math.max(0, i - 1)))} onDown={() => upd('hero', move(c.hero, i, Math.min(c.hero.length - 1, i + 1)))}>
              <ImageField label={T('Նկար', 'Image')} value={s.image} onChange={(v) => upd('hero', c.hero.map((x, j) => (j === i ? { ...x, image: v } : x)))} />
              <LField label={T('Գլխավոր տեքստ', 'Title')} value={s.title} onChange={(v) => upd('hero', c.hero.map((x, j) => (j === i ? { ...x, title: v } : x)))} />
              <LField label={T('Նկարագրություն', 'Subtitle')} rows={2} value={s.subtitle} onChange={(v) => upd('hero', c.hero.map((x, j) => (j === i ? { ...x, subtitle: v } : x)))} />
              <Text label={T('Կոճակի հղում', 'Button link')} value={s.ctaLink} onChange={(v) => upd('hero', c.hero.map((x, j) => (j === i ? { ...x, ctaLink: v } : x)))} />
            </Row>
          ))}
        </div>
      </section>

      {(['tiles', 'occasions'] as const).map((key) => (
        <section className="chart-card" key={key}>
          <div className="chart-card__head">
            <h2 className="chart-card__title">{key === 'tiles' ? T('Կատեգորիայի քարտեր', 'Category tiles') : T('Առիթներ', 'Occasions')}</h2>
            <button type="button" className="btn btn--sm" onClick={() => upd(key, [...c[key], { image: '', title: emptyL(), link: '/shop' }])}>+ {T('Ավելացնել', 'Add')}</button>
          </div>
          <div className="chart-card__body grid gap-5">
            {c[key].map((t, i) => (
              <Row first={i === 0} last={i === c[key].length - 1} key={i} name={(key === 'tiles' ? 'tile-' : 'occasion-') + i} onRemove={() => upd(key, c[key].filter((_, j) => j !== i))} onUp={() => upd(key, move(c[key], i, Math.max(0, i - 1)))} onDown={() => upd(key, move(c[key], i, Math.min(c[key].length - 1, i + 1)))}>
                <ImageField label={T('Նկար', 'Image')} value={t.image} onChange={(v) => upd(key, c[key].map((x, j) => (j === i ? { ...x, image: v } : x)))} />
                <LField label={T('Անվանում', 'Title')} value={t.title} onChange={(v) => upd(key, c[key].map((x, j) => (j === i ? { ...x, title: v } : x)))} />
                <Text label={T('Հղում', 'Link')} value={t.link} onChange={(v) => upd(key, c[key].map((x, j) => (j === i ? { ...x, link: v } : x)))} />
              </Row>
            ))}
          </div>
        </section>
      ))}

      {(['steps', 'benefits'] as const).map((key) => (
        <section className="chart-card" key={key}>
          <div className="chart-card__head">
            <h2 className="chart-card__title">{key === 'steps' ? T('Ինչպես պատվիրել', 'How to order') : T('Մեր առավելությունները', 'Why choose us')}</h2>
            <button type="button" className="btn btn--sm" onClick={() => upd(key, [...c[key], { title: emptyL(), text: emptyL() }])}>+ {T('Ավելացնել', 'Add')}</button>
          </div>
          <div className="chart-card__body grid gap-5">
            {c[key].map((item, i) => (
              <Row first={i === 0} last={i === c[key].length - 1} key={i} name={key + '-' + i} onRemove={() => upd(key, c[key].filter((_, j) => j !== i))} onUp={() => upd(key, move(c[key], i, Math.max(0, i - 1)))} onDown={() => upd(key, move(c[key], i, Math.min(c[key].length - 1, i + 1)))}>
                <LField label={T('Վերնագիր', 'Title')} value={item.title} onChange={(v) => upd(key, c[key].map((x, j) => (j === i ? { ...x, title: v } : x)))} />
                <LField label={T('Տեքստ', 'Text')} rows={2} value={item.text} onChange={(v) => upd(key, c[key].map((x, j) => (j === i ? { ...x, text: v } : x)))} />
              </Row>
            ))}
          </div>
        </section>
      ))}

      <section className="chart-card">
        <div className="chart-card__head"><h2 className="chart-card__title">{T('Վերջնական կոչ', 'Closing call to action')}</h2></div>
        <div className="chart-card__body grid gap-4">
          <LField label={T('Վերնագիր', 'Title')} value={c.cta.title} onChange={(v) => upd('cta', { ...c.cta, title: v })} />
          <LField label={T('Տեքստ', 'Text')} value={c.cta.text} onChange={(v) => upd('cta', { ...c.cta, text: v })} />
          <LField label={T('Կոճակ', 'Button')} value={c.cta.label} onChange={(v) => upd('cta', { ...c.cta, label: v })} />
          <Text label={T('Հղում', 'Link')} value={c.cta.link} onChange={(v) => upd('cta', { ...c.cta, link: v })} />
        </div>
      </section>

      <section className="chart-card">
        <div className="chart-card__head"><h2 className="chart-card__title">{T('Կոնտակտներ', 'Contact')}</h2></div>
        <div className="chart-card__body grid gap-4">
          <div className="field-grid field-grid--2">
            <Text label={T('Հեռախոս', 'Phone')} value={c.contact.phone} onChange={(v) => upd('contact', { ...c.contact, phone: v })} />
            <Text label="Email" value={c.contact.email} onChange={(v) => upd('contact', { ...c.contact, email: v })} />
          </div>
          <Text label="Instagram" value={c.contact.instagram} onChange={(v) => upd('contact', { ...c.contact, instagram: v })} onDone={(v) => /^@?[\w.]+$/.test(v.trim()) && upd('contact', { ...c.contact, instagram: 'https://www.instagram.com/' + v.trim().replace(/^@/, '') })} />
          <LField label={T('Հասցե', 'Address')} value={c.contact.address} onChange={(v) => upd('contact', { ...c.contact, address: v })} />
          <LField label={T('Աշխատանքային ժամեր', 'Hours')} value={c.contact.hours} onChange={(v) => upd('contact', { ...c.contact, hours: v })} />
        </div>
      </section>

      <section className="chart-card">
        <div className="chart-card__head">
          <h2 className="chart-card__title">{T('Էջեր', 'Pages')}</h2>
          <button type="button" className="btn btn--sm" data-testid="page-add" onClick={() => upd('pages', [...c.pages, { slug: 'new-page', title: emptyL(), body: emptyL(), published: false }])}>+ {T('Ավելացնել', 'Add')}</button>
        </div>
        <div className="chart-card__body grid gap-5">
          {c.pages.map((p, i) => (
            <Row first={i === 0} last={i === c.pages.length - 1} key={i} name={'page-' + i} onRemove={() => upd('pages', c.pages.filter((_, j) => j !== i))} onUp={() => upd('pages', move(c.pages, i, Math.max(0, i - 1)))} onDown={() => upd('pages', move(c.pages, i, Math.min(c.pages.length - 1, i + 1)))}>
              <div className="field-grid field-grid--2">
                <Text label={T('Էջի հասցեն՝ անգլերեն տառերով → /p/…', 'Slug → /p/…')} value={p.slug} onChange={(v) => upd('pages', c.pages.map((x, j) => (j === i ? { ...x, slug: v.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-/, '') } : x)))} />
                <label className="check" style={{ alignSelf: 'end' }}>
                  <input type="checkbox" checked={p.published} onChange={(e) => upd('pages', c.pages.map((x, j) => (j === i ? { ...x, published: e.target.checked } : x)))} />
                  <span>{T('Հրապարակված', 'Published')}</span>
                </label>
              </div>
              <LField label={T('Վերնագիր', 'Title')} value={p.title} onChange={(v) => upd('pages', c.pages.map((x, j) => (j === i ? { ...x, title: v } : x)))} />
              <LField label={T('Տեքստ (## վերնագիր, - ցուցակ, 1. քայլեր)', 'Body (## heading, - list, 1. steps)')} rows={8} value={p.body} onChange={(v) => upd('pages', c.pages.map((x, j) => (j === i ? { ...x, body: v } : x)))} />
              {!p.body.hy.trim() && !p.body.en.trim() && (
                <p className="field__hint">
                  {p.slug === 'returns'
                    ? T('Այս էջը քո խոսքերին է սպասում։ Գրիր՝ քանի օրում կարելի է վերադարձնել, ինչ եք անում, եթե տպագրությունը վնասված է կամ չափսը չի եկել, և ով է վճարում հետ ուղարկելու համար։ Հետո նշիր «Հրապարակված»։', 'This page waits for your words: within how many days a return is possible, what you do if the print is damaged or the size is wrong, and who pays for sending it back. Then tick “Published”.')
                    : T('Քանի դեռ տեքստ չկա, էջը կայքում չի երևա։', 'While there is no text, the page does not show on the site.')}
                </p>
              )}
            </Row>
          ))}
        </div>
      </section>
    </>
  )
}
