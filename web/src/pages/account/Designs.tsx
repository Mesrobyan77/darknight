import { confirmDialog } from '../../store/confirm'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { formatRelative } from '../../lib/format'
import { toast } from '../../store/toast'
import type { DesignSummary } from '../../lib/types'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/Feedback'
import { IconCopy, IconPencil, IconTrash } from '../../components/ui/Icons'

export default function Designs() {
  const { t, locale, isHy, pick } = useI18n()
  // Never named by its owner: the garment's name says more than the working title.
  const titleOf = (design: DesignSummary) => {
    const working = / — custom( \(\d+\))?$/.exec(design.name)
    return design.product && working ? pick(design.product, 'name') + (working[1] ?? '') : design.name
  }
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: ['account', 'designs'],
    queryFn: () => api.get<{ items: DesignSummary[] }>('/account/designs'),
  })

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['account'] })

  const duplicate = useMutation({
    mutationFn: (id: string) => api.post('/designs/' + id + '/duplicate'),
    onSuccess: () => {
      void invalidate()
      toast.success(isHy ? 'Կրկնօրինակվեց' : 'Duplicated')
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : t('common.somethingWrong')),
  })

  const remove = useMutation({
    mutationFn: (id: string) => api.delete('/designs/' + id),
    onSuccess: () => {
      void invalidate()
      toast.success(isHy ? 'Ջնջվեց' : 'Deleted')
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : t('common.somethingWrong')),
  })

  if (query.isLoading) return <LoadingState />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />

  const designs = query.data!.items

  if (designs.length === 0) {
    return (
      <EmptyState
        title={t('account.noDesigns')}
        body={isHy ? 'Ստեղծիր առաջին դիզայնը ստուդիայում։' : 'Make your first design in the studio.'}
        action={
          <Link to="/studio" className="btn btn--primary btn--lg">
            {t('account.createFirst')}
          </Link>
        }
      />
    )
  }

  return (
    <div className="grid gap-5">
      <div className="flex items-center justify-between gap-3">
        <p className="meta">
          {designs.length} {isHy ? 'դիզայն' : designs.length === 1 ? 'design' : 'designs'}
        </p>
        <Link to="/studio" className="btn btn--primary btn--sm">
          {isHy ? 'Նոր դիզայն' : 'New design'}
        </Link>
      </div>

      <div className="design-grid">
        {designs.map((design) => (
          <article key={design.id} className="design-card">
            <Link to={'/studio/design/' + design.id} className="design-card__preview">
              {design.preview?.front || design.preview?.back ? (
                <img src={design.preview.front ?? design.preview.back} alt={titleOf(design)} loading="lazy" />
              ) : (
                <span className="design-card__empty">{isHy ? 'Առանց նախադիտման' : 'No preview'}</span>
              )}
            </Link>

            <div className="design-card__body">
              <h3 className="design-card__name" title={titleOf(design)}>
                {titleOf(design)}
              </h3>
              <p className="meta">
                {design.product && pick(design.product, 'name')}
                <span className="slash">·</span>
                {design.objectCount ?? 0} {isHy ? 'տարր' : 'objects'}
              </p>
              <p className="meta">{formatRelative(design.updatedAt, locale)}</p>

              {design.status === 'ORDERED' && (
                <span className="badge badge--ok w-fit">{isHy ? 'Պատվիրված' : 'Ordered'}</span>
              )}

              <div className="design-card__actions">
                <Link to={'/studio/design/' + design.id} className="btn btn--ghost btn--sm flex-1">
                  <IconPencil size={13} />
                  {t('common.edit')}
                </Link>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => duplicate.mutate(design.id)}
                  aria-label={t('studio.duplicate')}
                  title={t('studio.duplicate')}
                >
                  <IconCopy size={13} />
                </button>
                <button
                  type="button"
                  className="btn btn--danger btn--sm"
                  aria-label={t('common.delete')}
                  title={t('common.delete')}
                  onClick={async () => {
                    const ok = await confirmDialog({
                      title: isHy ? 'Ջնջե՞լ այս դիզայնը։' : 'Delete this design?',
                      message: isHy ? 'Այս գործողությունը հնարավոր չէ հետ շրջել։' : 'This cannot be undone.',
                      confirmLabel: isHy ? 'Ջնջել' : 'Delete',
                      danger: true,
                    })
                    if (ok) remove.mutate(design.id)
                  }}
                >
                  <IconTrash size={13} />
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
