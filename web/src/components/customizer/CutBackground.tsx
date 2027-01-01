import { useMutation } from '@tanstack/react-query'

import { ApiError, api } from '../../lib/api'
import type { DesignObject, ImageDesignObject } from '../../lib/design'
import { useI18n } from '../../lib/i18n'
import { useEditorStore } from '../../store/editor'
import { toast } from '../../store/toast'

interface Picture {
  id: string
  width: number
  height: number
  url: string
  previewUrl?: string
}

/** Takes a plain background off a picture, and puts it back. Everything happens to a copy on the server. */
export default function CutBackground({ object }: { object: ImageDesignObject }) {
  const { t, isHy } = useI18n()
  const whole = object.uncut ?? object.assetId

  const change = useMutation({
    mutationFn: (way: 'outside' | 'inside' | 'back') =>
      way === 'back'
        ? api.get<{ asset: Picture }>('/uploads/design-assets/' + whole)
        : api.post<{ asset: Picture }>('/uploads/design-assets/' + whole + '/cutout', { inside: way === 'inside' }),
    onSuccess: ({ asset }, way) => {
      const state = useEditorStore.getState()
      const now = [...state.objects.FRONT, ...state.objects.BACK].find((o) => o.id === object.id)
      // Removed or exchanged while the server was busy: nothing to change any more.
      if (now?.type !== 'image' || now.assetId !== object.assetId) return
      state.commit()
      state.updateObject(object.id, {
        assetId: asset.id,
        naturalWidth: asset.width,
        naturalHeight: asset.height,
        src: asset.previewUrl ?? asset.url,
        uncut: way === 'back' ? undefined : whole,
      } as Partial<DesignObject>)
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : t('common.somethingWrong')),
  })

  return (
    <div className="field" data-testid="background">
      <span className="field__label">{isHy ? 'Նկարի ֆոնը' : 'Background of the picture'}</span>
      <div className="flex flex-wrap gap-2">
        {object.uncut ? (
          <>
            <button type="button" className="btn btn--ghost btn--sm" data-testid="background-back" disabled={change.isPending} onClick={() => change.mutate('back')}>
              {isHy ? 'Վերադարձնել ֆոնը' : 'Put the background back'}
            </button>
            <button type="button" className="btn btn--ghost btn--sm" data-testid="background-inside" disabled={change.isPending} onClick={() => change.mutate('inside')}>
              {isHy ? 'Մաքրել նաև ներսի բացվածքները' : 'Clear the openings inside too'}
            </button>
          </>
        ) : (
          <button type="button" className="btn btn--ghost btn--sm" data-testid="background-cut" disabled={change.isPending} onClick={() => change.mutate('outside')}>
            {isHy ? 'Հեռացնել ֆոնը' : 'Remove the background'}
          </button>
        )}
      </div>
      <span className="field__hint" role="status">
        {change.isPending
          ? isHy ? 'Մի քանի վայրկյան…' : 'A few seconds…'
          : object.uncut
            ? isHy ? 'Նայիր՝ նկարից ավելորդ բան չի՞ պակասել։' : 'Check that nothing of the picture itself is missing.'
            : isHy ? 'Ստացվում է, երբ ֆոնը մեկ գույնի է, օրինակ՝ սպիտակ։' : 'Works when the background is one plain colour, such as white.'}
      </span>
    </div>
  )
}
