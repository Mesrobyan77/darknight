import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ApiError, api } from '../../lib/api'
import { toast } from '../../store/toast'
import type { ColorGroup, GarmentSide, PrintAreaSpec, Product } from '../../lib/types'
import ImageField from './ImageField'

type Placement = PrintAreaSpec['placement']

/**
 * Per-colour studio photographs and the print rectangle on each. A side that has no
 * photograph is not offered in the studio, so this panel is where "can the customer print
 * on the back of the grey one?" is answered.
 */
export default function StudioPhotos({ product, colors, isHy }: { product: Product; colors: ColorGroup[]; isHy: boolean }) {
  return (
    <section className="chart-card" data-testid="studio-photos">
      <div className="chart-card__head">
        <h2 className="chart-card__title">{isHy ? 'ՍՏՈՒԴԻԱՅԻ ՆԿԱՐՆԵՐ' : 'Studio photos'}</h2>
      </div>
      <div className="chart-card__body grid gap-6">
        <p className="field__hint">
          {isHy
            ? 'Օգտագործեք միայն հագուստի նկարներ՝ առանց մարդկանց։ Տպագրության ուղղանկյունը դրեք հագուստի վրա։'
            : 'Use garment-only photos, no people. Place the print rectangle on the garment.'}
        </p>
        {colors.map((color) => (
          <ColorStudio key={color.color} product={product} color={color} isHy={isHy} />
        ))}
      </div>
    </section>
  )
}

function ColorStudio({ product, color, isHy }: { product: Product; color: ColorGroup; isHy: boolean }) {
  const queryClient = useQueryClient()
  const [mockups, setMockups] = useState<Partial<Record<GarmentSide, string>>>({})
  const [placements, setPlacements] = useState<Partial<Record<GarmentSide, Placement>>>({})

  useEffect(() => {
    setMockups({ FRONT: color.mockups.FRONT ?? '', BACK: color.mockups.BACK ?? '' })
    setPlacements(color.placements ?? {})
  }, [color])

  const save = useMutation({
    mutationFn: () => {
      const cleanMockups: Record<string, string> = {}
      const cleanPlacements: Record<string, Placement> = {}
      for (const side of ['FRONT', 'BACK'] as const) {
        const url = mockups[side]
        if (!url) continue
        cleanMockups[side] = url
        const area = product.customization.printAreas[side]
        const p = placements[side] ?? area?.placement
        if (p) cleanPlacements[side] = p
      }
      return api.put('/admin/products/' + product.id + '/colors/' + encodeURIComponent(color.color) + '/studio', {
        mockups: cleanMockups,
        placements: cleanPlacements,
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin'] })
      toast.success(isHy ? 'Պահպանված է' : 'Saved')
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not save.'),
  })

  const place = (side: GarmentSide, key: keyof Placement, value: number) => {
    const area = product.customization.printAreas[side]
    const current = placements[side] ?? area?.placement
    if (!current || !area) return
    const next = { ...current, [key]: value }
    // The stage is 1000:1150; keep the rectangle at the production aspect ratio.
    next.heightPct = Math.round(next.widthPct * (1000 / 1150) * (area.heightPx / area.widthPx) * 10) / 10
    setPlacements({ ...placements, [side]: next })
  }

  return (
    <div className="grid gap-4 border-b border-line-faint pb-5 last:border-0" data-testid={'studio-' + color.color}>
      <div className="flex items-center justify-between gap-3">
        <strong className="flex items-center gap-2">
          <span className="swatch pointer-events-none" style={{ background: color.colorHex }} aria-hidden="true" />
          {color.color}
        </strong>
        <button type="button" className="btn btn--primary btn--sm" disabled={save.isPending} onClick={() => save.mutate()}>
          {isHy ? 'ՊԱՀՊԱՆԵԼ' : 'SAVE'}
        </button>
      </div>
      <div className="field-grid field-grid--2">
        {(['FRONT', 'BACK'] as const).map((side) => {
          const enabled = product.customization.sides.includes(side)
          const area = product.customization.printAreas[side]
          const p = placements[side] ?? area?.placement
          return (
            <div key={side} className="grid gap-3" style={{ opacity: enabled ? 1 : 0.5 }}>
              <ImageField
                label={(side === 'FRONT' ? (isHy ? 'ԴԻՄԱՑ' : 'FRONT') : isHy ? 'ՀԵՏԵՎ' : 'BACK') + (enabled ? '' : isHy ? ' (անջատված է)' : ' (disabled)')}
                value={mockups[side] ?? ''}
                onChange={(v) => setMockups({ ...mockups, [side]: v })}
              />
              {p && mockups[side] && (
                <div className="field-grid field-grid--3">
                  {(['topPct', 'leftPct', 'widthPct'] as const).map((key) => (
                    <label key={key} className="field">
                      <span className="field__label">{key.replace('Pct', '').toUpperCase()} %</span>
                      <input
                        type="number"
                        step={0.5}
                        min={0}
                        max={100}
                        className="input numeric"
                        aria-label={side + ' ' + key}
                        value={p[key]}
                        onChange={(e) => place(side, key, Number(e.target.value))}
                      />
                    </label>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
