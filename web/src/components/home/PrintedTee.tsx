import type { Template } from '../../lib/art'
import TemplateArt from '../customizer/TemplateArt'
import { TEE } from './tee'

/** The grey tee cut out of its photograph, with a design where the studio would place it. */
export default function PrintedTee({ template, picture, eager }: { template: Template; picture?: string; eager?: boolean }) {
  return (
    <span className="tee">
      <img src={TEE.src} alt="" width={TEE.w} height={TEE.h} loading={eager ? 'eager' : 'lazy'} draggable={false} />
      {picture ? <img src={picture} alt="" className="tee__picture" data-testid="tee-picture" /> : <TemplateArt template={template} />}
    </span>
  )
}
