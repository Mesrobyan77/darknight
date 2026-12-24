import type { Template } from '../../lib/art'
import TemplateArt from '../customizer/TemplateArt'

/** The white tee cut out of its photograph, with a design where the studio would place it. */
export default function PrintedTee({ template, eager }: { template: Template; eager?: boolean }) {
  return (
    <span className="tee">
      <img src="/cutouts/tee-white-front.webp" alt="" width={774} height={914} loading={eager ? 'eager' : 'lazy'} />
      <TemplateArt template={template} />
    </span>
  )
}
