import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { toast } from '../../store/toast'
import { ErrorState, LoadingState } from '../../components/ui/Feedback'
import ImageField from '../../components/admin/ImageField'
import { useAdminPage } from './AdminLayout'

export interface L { hy: string; en: string }
export interface SiteContent {
  heroIntro: { title: L; subtitle: L; ctaLabel: L; ctaLink: string }
  announcement: { enabled: boolean; text: L; link: string }
  hero: Array<{ image: string; eyebrow: L; title: L; subtitle: L; ctaLabel: L; ctaLink: string }>
  tiles: Array<{ image: string; title: L; link: string }>
  steps: Array<{ title: L; text: L }>
  benefits: Array<{ title: L; text: L }>
  cta: { image: string; title: L; text: L; label: L; link: string }
  contact: { phone: string; email: string; instagram: string; address: L; hours: L }
  pages: Array<{ slug: string; title: L; body: L; published: boolean }>
}

const emptyL = (): L => ({ hy: '', en: '' })

/** One text field in both languages. */
function LField({ label, value, onChange, rows }: { label: string; value: L; onChange: (v: L) => void; rows?: number }) {
  const Tag = rows ? 'textarea' : 'input'
  return (
    <div className="field-grid field-grid--2">
      {(['hy', 'en'] as const).map((lang) => (
        <label key={lang} className="field">
          <span className="field__label">{label} ({lang.toUpperCase()})</span>
          <Tag
            className={rows ? 'textarea' : 'input'}
            rows={rows}
            lang={lang}
            value={value[lang]}
            onChange={(e) => onChange({ ...value, [lang]: e.target.value })}
          />
        </label>
      ))}
    </div>
  )
}

function Text({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="field">
      <span className="field__label">{label}</span>
      <input className="input" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

function move<T>(list: T[], index: number, to: number): T[] {
  const next = [...list]
  const [item] = next.splice(index, 1)
  next.splice(to, 0, item)
  return next
}

function Row({ children, onRemove, onUp, onDown, name }: { children: React.ReactNode; onRemove: () => void; onUp: () => void; onDown: () => void; name: string }) {
  return (
    <div className="grid gap-3 border-b border-line-faint pb-4 last:border-0" data-testid={name}>
      <div className="flex gap-2 justify-end">
        <button type="button" className="btn btn--sm" onClick={onUp} aria-label="Move up">↑</button>
        <button type="button" className="btn btn--sm" onClick={onDown} aria-label="Move down">↓</button>
        <button type="button" className="btn btn--sm" onClick={onRemove}>REMOVE</button>
      </div>
      {children}
    </div>
  )
}

export default function Content() {
  const { isHy } = useI18n()
  const queryClient = useQueryClient()
  useAdminPage({ title: 'CONTENT', titleHy: 'ԲՈՎԱՆԴԱԿՈՒԹՅՈՒՆ', crumbs: ['DASHBOARD', 'CONTENT'] }, [])

  const query = useQuery({
    queryKey: ['admin', 'content'],
    queryFn: () => api.get<{ content: SiteContent }>('/admin/content'),
  })
  const [c, setC] = useState<SiteContent | null>(null)
  useEffect(() => {
    if (query.data) setC(query.data.content)
  }, [query.data])

  const save = useMutation({
    mutationFn: () => api.put<{ content: SiteContent }>('/admin/content', c),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'content'] })
      void queryClient.invalidateQueries({ queryKey: ['content'] })
      toast.success(isHy ? 'Պահպանված է' : 'Saved')
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not save.'),
  })

  if (query.isLoading || !c) return <LoadingState />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />

  const upd = <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => setC({ ...c, [key]: value })
  const T = (hy: string, en: string) => (isHy ? hy : en)

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="meta">{T('Խանութի էջերի տեքստերն ու նկարները։ Փոփոխությունները հայտնվում են անմիջապես։', 'Storefront text and imagery. Changes go live immediately.')}</p>
        <button type="button" className="btn btn--primary" onClick={() => save.mutate()} disabled={save.isPending} data-testid="content-save">
          {T('ՊԱՀՊԱՆԵԼ ԱՄԵՆ ԻՆՉ', 'SAVE ALL')}
        </button>
      </div>

      <section className="chart-card">
        <div className="chart-card__head"><h2 className="chart-card__title">{T('ԳԱՐՈՒՆ ՀՂՈՒՄ', 'Announcement bar')}</h2></div>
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
        <div className="chart-card__head"><h2 className="chart-card__title">{T('ԳԼԽԱՎՈՐ ՎԵՐՆԱԳԻՐ', 'Hero heading')}</h2></div>
        <div className="chart-card__body grid gap-4">
          <LField label={T('Վերնագիր', 'Title')} value={c.heroIntro.title} onChange={(v) => upd('heroIntro', { ...c.heroIntro, title: v })} />
          <LField label={T('Նկարագրություն', 'Subtitle')} rows={2} value={c.heroIntro.subtitle} onChange={(v) => upd('heroIntro', { ...c.heroIntro, subtitle: v })} />
          <LField label={T('Կոճակ', 'Button')} value={c.heroIntro.ctaLabel} onChange={(v) => upd('heroIntro', { ...c.heroIntro, ctaLabel: v })} />
          <Text label={T('Կոճակի հղում', 'Button link')} value={c.heroIntro.ctaLink} onChange={(v) => upd('heroIntro', { ...c.heroIntro, ctaLink: v })} />
        </div>
      </section>

      <section className="chart-card">
        <div className="chart-card__head">
          <h2 className="chart-card__title">{T('ԿԱԽԱՐԴՎԱԾ ՔԱՐՏԵՐ (նկարի վրա տեքստ չկա, երևում է hover-ի ժամանակ)', 'Hanging cards (no text on the photo; shown on hover)')}</h2>
          <button type="button" className="btn btn--sm" onClick={() => upd('hero', [...c.hero, { image: '', eyebrow: emptyL(), title: emptyL(), subtitle: emptyL(), ctaLabel: emptyL(), ctaLink: '/shop' }])}>+ ADD</button>
        </div>
        <div className="chart-card__body grid gap-5">
          {c.hero.map((s, i) => (
            <Row key={i} name={'hero-' + i} onRemove={() => upd('hero', c.hero.filter((_, j) => j !== i))} onUp={() => upd('hero', move(c.hero, i, Math.max(0, i - 1)))} onDown={() => upd('hero', move(c.hero, i, Math.min(c.hero.length - 1, i + 1)))}>
              <ImageField label={T('Նկար', 'Image')} value={s.image} onChange={(v) => upd('hero', c.hero.map((x, j) => (j === i ? { ...x, image: v } : x)))} />
              <LField label={T('Վերնագիր', 'Eyebrow')} value={s.eyebrow} onChange={(v) => upd('hero', c.hero.map((x, j) => (j === i ? { ...x, eyebrow: v } : x)))} />
              <LField label={T('Գլխավոր տեքստ', 'Title')} value={s.title} onChange={(v) => upd('hero', c.hero.map((x, j) => (j === i ? { ...x, title: v } : x)))} />
              <LField label={T('Նկարագրություն', 'Subtitle')} rows={2} value={s.subtitle} onChange={(v) => upd('hero', c.hero.map((x, j) => (j === i ? { ...x, subtitle: v } : x)))} />
              <LField label={T('Կոճակ', 'Button')} value={s.ctaLabel} onChange={(v) => upd('hero', c.hero.map((x, j) => (j === i ? { ...x, ctaLabel: v } : x)))} />
              <Text label={T('Կոճակի հղում', 'Button link')} value={s.ctaLink} onChange={(v) => upd('hero', c.hero.map((x, j) => (j === i ? { ...x, ctaLink: v } : x)))} />
            </Row>
          ))}
        </div>
      </section>

      <section className="chart-card">
        <div className="chart-card__head">
          <h2 className="chart-card__title">{T('ԿԱՏԵԳՈՐԻԱՅԻ ՔԱՐՏԵՐ', 'Category tiles')}</h2>
          <button type="button" className="btn btn--sm" onClick={() => upd('tiles', [...c.tiles, { image: '', title: emptyL(), link: '/shop' }])}>+ ADD</button>
        </div>
        <div className="chart-card__body grid gap-5">
          {c.tiles.map((t, i) => (
            <Row key={i} name={'tile-' + i} onRemove={() => upd('tiles', c.tiles.filter((_, j) => j !== i))} onUp={() => upd('tiles', move(c.tiles, i, Math.max(0, i - 1)))} onDown={() => upd('tiles', move(c.tiles, i, Math.min(c.tiles.length - 1, i + 1)))}>
              <ImageField label={T('Նկար', 'Image')} value={t.image} onChange={(v) => upd('tiles', c.tiles.map((x, j) => (j === i ? { ...x, image: v } : x)))} />
              <LField label={T('Անվանում', 'Title')} value={t.title} onChange={(v) => upd('tiles', c.tiles.map((x, j) => (j === i ? { ...x, title: v } : x)))} />
              <Text label={T('Հղում', 'Link')} value={t.link} onChange={(v) => upd('tiles', c.tiles.map((x, j) => (j === i ? { ...x, link: v } : x)))} />
            </Row>
          ))}
        </div>
      </section>

      {(['steps', 'benefits'] as const).map((key) => (
        <section className="chart-card" key={key}>
          <div className="chart-card__head">
            <h2 className="chart-card__title">{key === 'steps' ? T('ԻՆՉՊԵՍ ՊԱՏՎԻՐԵԼ', 'How to order') : T('ՄԵՐ ԱՌԱՎԵԼՈՒԹՅՈՒՆՆԵՐԸ', 'Why choose us')}</h2>
            <button type="button" className="btn btn--sm" onClick={() => upd(key, [...c[key], { title: emptyL(), text: emptyL() }])}>+ ADD</button>
          </div>
          <div className="chart-card__body grid gap-5">
            {c[key].map((item, i) => (
              <Row key={i} name={key + '-' + i} onRemove={() => upd(key, c[key].filter((_, j) => j !== i))} onUp={() => upd(key, move(c[key], i, Math.max(0, i - 1)))} onDown={() => upd(key, move(c[key], i, Math.min(c[key].length - 1, i + 1)))}>
                <LField label={T('Վերնագիր', 'Title')} value={item.title} onChange={(v) => upd(key, c[key].map((x, j) => (j === i ? { ...x, title: v } : x)))} />
                <LField label={T('Տեքստ', 'Text')} rows={2} value={item.text} onChange={(v) => upd(key, c[key].map((x, j) => (j === i ? { ...x, text: v } : x)))} />
              </Row>
            ))}
          </div>
        </section>
      ))}

      <section className="chart-card">
        <div className="chart-card__head"><h2 className="chart-card__title">{T('ՎԵՐՋՆԱԿԱՆ ԿՈՉ', 'Closing call to action')}</h2></div>
        <div className="chart-card__body grid gap-4">
          <ImageField label={T('Նկար', 'Image')} value={c.cta.image} onChange={(v) => upd('cta', { ...c.cta, image: v })} />
          <LField label={T('Վերնագիր', 'Title')} value={c.cta.title} onChange={(v) => upd('cta', { ...c.cta, title: v })} />
          <LField label={T('Տեքստ', 'Text')} value={c.cta.text} onChange={(v) => upd('cta', { ...c.cta, text: v })} />
          <LField label={T('Կոճակ', 'Button')} value={c.cta.label} onChange={(v) => upd('cta', { ...c.cta, label: v })} />
          <Text label={T('Հղում', 'Link')} value={c.cta.link} onChange={(v) => upd('cta', { ...c.cta, link: v })} />
        </div>
      </section>

      <section className="chart-card">
        <div className="chart-card__head"><h2 className="chart-card__title">{T('ԿՈՆՏԱԿՏՆԵՐ', 'Contact')}</h2></div>
        <div className="chart-card__body grid gap-4">
          <div className="field-grid field-grid--2">
            <Text label={T('Հեռախոս', 'Phone')} value={c.contact.phone} onChange={(v) => upd('contact', { ...c.contact, phone: v })} />
            <Text label="Email" value={c.contact.email} onChange={(v) => upd('contact', { ...c.contact, email: v })} />
          </div>
          <Text label="Instagram" value={c.contact.instagram} onChange={(v) => upd('contact', { ...c.contact, instagram: v })} />
          <LField label={T('Հասցե', 'Address')} value={c.contact.address} onChange={(v) => upd('contact', { ...c.contact, address: v })} />
          <LField label={T('Աշխատանքային ժամեր', 'Hours')} value={c.contact.hours} onChange={(v) => upd('contact', { ...c.contact, hours: v })} />
        </div>
      </section>

      <section className="chart-card">
        <div className="chart-card__head">
          <h2 className="chart-card__title">{T('ԷՋԵՐ', 'Pages')}</h2>
          <button type="button" className="btn btn--sm" data-testid="page-add" onClick={() => upd('pages', [...c.pages, { slug: 'new-page', title: emptyL(), body: emptyL(), published: false }])}>+ ADD</button>
        </div>
        <div className="chart-card__body grid gap-5">
          {c.pages.map((p, i) => (
            <Row key={i} name={'page-' + i} onRemove={() => upd('pages', c.pages.filter((_, j) => j !== i))} onUp={() => upd('pages', move(c.pages, i, Math.max(0, i - 1)))} onDown={() => upd('pages', move(c.pages, i, Math.min(c.pages.length - 1, i + 1)))}>
              <div className="field-grid field-grid--2">
                <Text label={T('Հասցե (slug) → /p/…', 'Slug → /p/…')} value={p.slug} onChange={(v) => upd('pages', c.pages.map((x, j) => (j === i ? { ...x, slug: v.toLowerCase().replace(/[^a-z0-9-]/g, '-') } : x)))} />
                <label className="check" style={{ alignSelf: 'end' }}>
                  <input type="checkbox" checked={p.published} onChange={(e) => upd('pages', c.pages.map((x, j) => (j === i ? { ...x, published: e.target.checked } : x)))} />
                  <span>{T('Հրապարակված', 'Published')}</span>
                </label>
              </div>
              <LField label={T('Վերնագիր', 'Title')} value={p.title} onChange={(v) => upd('pages', c.pages.map((x, j) => (j === i ? { ...x, title: v } : x)))} />
              <LField label={T('Տեքստ (## վերնագիր, - ցուցակ, 1. քայլեր)', 'Body (## heading, - list, 1. steps)')} rows={8} value={p.body} onChange={(v) => upd('pages', c.pages.map((x, j) => (j === i ? { ...x, body: v } : x)))} />
            </Row>
          ))}
        </div>
      </section>
    </>
  )
}
