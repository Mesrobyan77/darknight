import { ART, TEMPLATES, type Part, type Template } from '../../lib/art'
import { PHRASES } from '../../lib/phrases'
import { useI18n } from '../../lib/i18n'
import type { SiteContent } from '../../pages/admin/Content'
import TemplateArt from '../customizer/TemplateArt'
import ImageField from './ImageField'
import { Card, Check, LField, Row, Text, emptyL, move } from './ContentFields'

type Upd = <K extends keyof SiteContent>(key: K, value: SiteContent[K]) => void

/** Home sections, menu, story, ready designs and phrases: everything beyond the photo blocks. */
export default function ContentExtras({ c, upd }: { c: SiteContent; upd: Upd }) {
  const { isHy } = useI18n()
  const T = (hy: string, en: string) => (isHy ? hy : en)
  const put = <X,>(list: X[], i: number, patch: Partial<X>) => list.map((x, j) => (j === i ? { ...x, ...patch } : x))
  const rowProps = <X,>(list: X[], i: number, set: (next: X[]) => void) => ({
    onRemove: () => set(list.filter((_, j) => j !== i)),
    onUp: () => set(move(list, i, Math.max(0, i - 1))),
    onDown: () => set(move(list, i, Math.min(list.length - 1, i + 1))),
    first: i === 0,
    last: i === list.length - 1,
  })
  const add = (onClick: () => void, testid?: string) => (
    <button type="button" className="btn btn--sm" onClick={onClick} data-testid={testid}>
      + {T('Ավելացնել', 'Add')}
    </button>
  )

  const names: Record<string, string> = {
    garments: T('Հագուստ տպելու համար', 'Garments to print on'),
    occasions: T('Առիթներ', 'Occasions'),
    ready: T('Պատրաստի դիզայններ', 'Ready designs'),
    steps: T('Ինչպես պատվիրել', 'How to order'),
    shop: T('Պատրաստի հագուստ', 'Ready to wear'),
    closing: T('Վերջին մաս և առավելություններ', 'Closing part and benefits'),
  }

  const templates = c.templates ?? TEMPLATES
  const setTemplates = (next: Template[]) => upd('templates', next.map((t) => ({ ...t, show: t.show ?? true })))
  const phrases = c.phrases ?? PHRASES

  return (
    <>
      <Card title={T('Գլխավոր էջի բաժիններ', 'Home page sections')} hint={T('Հանիր նշումը, որ բաժինը չերևա։ Սլաքներով փոխիր հերթականությունը։', 'Untick a section to hide it. Use the arrows to change the order.')}>
        {c.sections.map((s, i) => (
          <div key={s.id} className="grid gap-3 border-b border-line-faint pb-4 last:border-0" data-testid={'section-' + s.id}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Check label={names[s.id] ?? s.id} checked={s.show} onChange={(v) => upd('sections', put(c.sections, i, { show: v }))} />
              <div className="flex gap-2">
                <button type="button" className="btn btn--sm" disabled={i === 0} aria-label={T('Տեղափոխել վերև', 'Move up')} onClick={() => upd('sections', move(c.sections, i, Math.max(0, i - 1)))}>↑</button>
                <button type="button" className="btn btn--sm" disabled={i === c.sections.length - 1} aria-label={T('Տեղափոխել ներքև', 'Move down')} onClick={() => upd('sections', move(c.sections, i, Math.min(c.sections.length - 1, i + 1)))}>↓</button>
              </div>
            </div>
            {s.id !== 'closing' && (
              <>
                <LField label={T('Վերնագիր', 'Title')} value={s.title} onChange={(v) => upd('sections', put(c.sections, i, { title: v }))} />
                <LField label={T('Տեքստ վերնագրի տակ', 'Text under the title')} value={s.text} onChange={(v) => upd('sections', put(c.sections, i, { text: v }))} />
              </>
            )}
          </div>
        ))}
      </Card>

      <Card
        title={T('Կայքի մենյու', 'Site menu')}
        action={add(() => upd('menu', [...c.menu, { label: emptyL(), link: '/shop', show: true }]), 'menu-add')}
        hint={T('Հղումը գրիր այսպես՝ /shop, /shop/hoodies, /p/քո-էջը կամ https://…', 'Links look like /shop, /shop/hoodies, /p/your-page or https://…')}
      >
        {c.menu.map((m, i) => (
          <Row key={i} name={'menu-' + i} {...rowProps(c.menu, i, (v) => upd('menu', v))}>
            <Check label={T('Երևում է', 'Shown')} checked={m.show} onChange={(v) => upd('menu', put(c.menu, i, { show: v }))} />
            <LField label={T('Անուն', 'Label')} value={m.label} onChange={(v) => upd('menu', put(c.menu, i, { label: v }))} />
            <Text label={T('Հղում', 'Link')} value={m.link} onChange={(v) => upd('menu', put(c.menu, i, { link: v }))} />
          </Row>
        ))}
      </Card>

      <Card
        title={T('Պատրաստի դիզայններ', 'Ready designs')}
        action={add(() => setTemplates([newTemplate(), ...templates]), 'template-add')}
        hint={T('Երևում են գլխավոր էջում և ստուդիայում։ Հաճախորդը բառերը կարող է փոխել։', 'Shown on the home page and in the studio. Customers can change the words.')}
      >
        {templates.map((t, i) => (
          <Row key={t.id} name={'template-' + i} {...rowProps(templates, i, setTemplates)}>
            <div className="template-edit">
              <TemplateArt template={t} />
              <div className="grid gap-3">
                <Check label={T('Երևում է', 'Shown')} checked={t.show ?? true} onChange={(v) => setTemplates(put(templates, i, { show: v }))} />
                <Check label={T('Հետևի համար է', 'For the back')} checked={(t.side ?? TEMPLATES.find((each) => each.id === t.id)?.side) === 'BACK'} onChange={(v) => setTemplates(put(templates, i, { side: v ? 'BACK' : 'FRONT' }))} />
                <LField label={T('Անուն', 'Name')} value={{ hy: t.hy, en: t.en }} onChange={(v) => setTemplates(put(templates, i, { hy: v.hy, en: v.en }))} />
                <TemplateParts template={t} onChange={(parts) => setTemplates(put(templates, i, { parts }))} T={T} isHy={isHy} />
              </div>
            </div>
          </Row>
        ))}
      </Card>

      <Card title={T('Պատրաստի գրություններ ստուդիայում', 'Quick phrases in the studio')} hint={T('Ամեն տողում մեկ գրություն։', 'One phrase per line.')}>
        <textarea
          className="textarea"
          rows={6}
          aria-label={T('Պատրաստի գրություններ', 'Quick phrases')}
          value={phrases.join('\n')}
          onChange={(e) => upd('phrases', e.target.value.split('\n'))}
        />
      </Card>

      <Card
        title={T('«Պատմություն» էջ', 'Story page')}
        action={add(() => upd('story', { ...c.story, chapters: [...c.story.chapters, { title: emptyL(), text: emptyL(), image: '' }] }), 'story-add')}
      >
        <LField label={T('Վերնագիր', 'Title')} value={c.story.title} onChange={(v) => upd('story', { ...c.story, title: v })} />
        <LField label={T('Տեքստ', 'Text')} rows={2} value={c.story.text} onChange={(v) => upd('story', { ...c.story, text: v })} />
        {c.story.chapters.map((ch, i) => {
          const set = (chapters: SiteContent['story']['chapters']) => upd('story', { ...c.story, chapters })
          return (
            <Row key={i} name={'chapter-' + i} {...rowProps(c.story.chapters, i, set)}>
              <ImageField label={T('Նկար', 'Image')} value={ch.image} onChange={(v) => set(put(c.story.chapters, i, { image: v }))} />
              <LField label={T('Հատվածի վերնագիր', 'Chapter title')} value={ch.title} onChange={(v) => set(put(c.story.chapters, i, { title: v }))} />
              <LField label={T('Հատվածի տեքստ', 'Chapter text')} rows={3} value={ch.text} onChange={(v) => set(put(c.story.chapters, i, { text: v }))} />
            </Row>
          )
        })}
      </Card>

      <Card
        title={T('Սոցիալական էջեր և այլ հղումներ', 'Social pages and other links')}
        action={add(() => upd('social', [...c.social, { label: '', link: 'https://' }]))}
        hint={T('Օրինակ՝ Facebook, TikTok, WhatsApp։ Երևում են կայքի ներքևում։', 'For example Facebook, TikTok or WhatsApp. Shown at the bottom of the site.')}
      >
        {c.social.map((s, i) => (
          <Row key={i} name={'social-' + i} {...rowProps(c.social, i, (v) => upd('social', v))}>
            <div className="field-grid field-grid--2">
              <Text label={T('Անուն', 'Name')} value={s.label} onChange={(v) => upd('social', put(c.social, i, { label: v }))} />
              <Text label={T('Հղում', 'Link')} value={s.link} onChange={(v) => upd('social', put(c.social, i, { link: v }))} />
            </div>
          </Row>
        ))}
      </Card>
    </>
  )
}

function newTemplate(): Template {
  return {
    id: 'own-' + Date.now().toString(36),
    hy: 'Նոր դիզայն',
    en: 'New design',
    parts: [
      { art: 'heart', width: 0.3, y: -0.3 },
      { text: 'ՔՈ ԲԱՌԸ', fit: 0.85, y: 0.02 },
    ],
  }
}

function TemplateParts({ template, onChange, T, isHy }: { template: Template; onChange: (parts: Part[]) => void; T: (hy: string, en: string) => string; isHy: boolean }) {
  const { parts } = template
  const set = (i: number, patch: Partial<Part>) => onChange(parts.map((p, j) => (j === i ? ({ ...p, ...patch } as Part) : p)))
  const size = (p: Part) => Math.round(('text' in p ? p.fit : p.width) * 100)

  return (
    <div className="grid gap-3">
      {parts.map((p, i) => (
        <div key={i} className="template-part">
          <label className="field">
            <span className="field__label">{'text' in p ? T('Բառ', 'Word') : T('Նկար', 'Drawing')}</span>
            {'art' in p ? (
              <select className="select" value={p.art} onChange={(e) => set(i, { art: e.target.value })}>
                {ART.map((a) => (
                  <option key={a.id} value={a.id}>{isHy ? a.hy : a.en}</option>
                ))}
              </select>
            ) : 'image' in p ? (
              <img src={p.image} alt="" width={64} height={64} style={{ objectFit: 'contain' }} />
            ) : (
              <input className="input" maxLength={40} value={p.text} onChange={(e) => set(i, { text: e.target.value })} />
            )}
          </label>
          <label className="field">
            <span className="field__label">{T('Չափ', 'Size')} {size(p)}%</span>
            <input type="range" min={10} max={'image' in p ? 300 : 100} value={size(p)} onChange={(e) => set(i, 'text' in p ? { fit: Number(e.target.value) / 100 } : { width: Number(e.target.value) / 100 })} />
          </label>
          <label className="field">
            <span className="field__label">{T('Վերև – ներքև', 'Up – down')}</span>
            <input type="range" min={-60} max={60} value={Math.round(p.y * 100)} onChange={(e) => set(i, { y: Number(e.target.value) / 100 })} />
          </label>
          <button type="button" className="btn btn--sm" disabled={parts.length === 1} onClick={() => onChange(parts.filter((_, j) => j !== i))} aria-label={T('Հանել այս մասը', 'Remove this part')}>
            ×
          </button>
        </div>
      ))}
      {parts.length < 6 && (
        <div className="flex gap-2">
          <button type="button" className="btn btn--sm" onClick={() => onChange([...parts, { text: 'ԲԱՌ', fit: 0.6, y: 0.25 }])}>+ {T('Բառ', 'Word')}</button>
          <button type="button" className="btn btn--sm" onClick={() => onChange([...parts, { art: 'star', width: 0.2, y: 0.35 }])}>+ {T('Նկար', 'Drawing')}</button>
        </div>
      )}
    </div>
  )
}
