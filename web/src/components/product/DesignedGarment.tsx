import type { Template } from '../../lib/art'
import { inkFor } from '../../lib/design'
import { homeSpot } from '../../lib/garments'
import type { ColorGroup, GarmentSide, Product } from '../../lib/types'
import TemplateArt from '../customizer/TemplateArt'

/** A garment's photograph with a ready design on it, at the size and place the studio gives it. */
export default function DesignedGarment({ product, colour, side, template }: { product: Product; colour: ColorGroup; side: GarmentSide; template?: Template }) {
  const photo = colour.mockups[side] ?? colour.mockups.FRONT ?? colour.images[0] ?? product.images[0]?.url
  const shared = product.customization.printAreas[side]
  const area = shared && { ...shared, placement: colour.placements?.[side] ?? shared.placement }
  const spot = area && homeSpot(area, photo)
  return (
    <span className="designed">
      <img src={photo} alt="" loading="lazy" decoding="async" width={1000} height={1150} />
      {template && area && spot && (
        <span
          className="designed__art"
          style={{
            left: area.placement.leftPct + (spot.cx / area.widthPx) * area.placement.widthPct + '%',
            top: area.placement.topPct + (spot.cy / area.heightPx) * area.placement.heightPct + '%',
            // The drawing keeps a tenth of its own width free on each side.
            width: (spot.widthPx / area.widthPx) * area.placement.widthPct * 1.2 + '%',
            color: inkFor(colour.colorHex),
          }}
        >
          <TemplateArt template={template} />
        </span>
      )}
    </span>
  )
}
