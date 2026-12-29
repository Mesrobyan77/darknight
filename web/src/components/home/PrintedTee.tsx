import { useContext } from 'react'

import type { Template } from '../../lib/art'
import TemplateArt from '../customizer/TemplateArt'
import { TeeContext } from './tee'

/** The tee cut out of its photograph, with a design where the studio would place it. */
export default function PrintedTee({ template, picture, eager }: { template: Template; picture?: string; eager?: boolean }) {
  const tee = useContext(TeeContext)
  return (
    <span className="tee">
      <img src={tee.src} alt="" width={tee.w} height={tee.h} loading={eager ? 'eager' : 'lazy'} draggable={false} />
      {picture ? <img src={picture} alt="" className="tee__picture" data-testid="tee-picture" /> : <TemplateArt template={template} />}
    </span>
  )
}
