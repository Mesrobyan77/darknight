import { useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { formatRelative } from '../../lib/format'
import { ErrorState, LoadingState } from '../../components/ui/Feedback'
import { Pager } from '../../components/admin/DataView'
import { useAdminPage } from './AdminLayout'

interface AdminDesign {
  id: string
  name: string
  status: string
  preview: { front?: string; back?: string }
  printConfiguration: { front: boolean; back: boolean }
  objectCount: number
  product: string
  owner: string
  updatedAt: string
}

export default function Designs() {
  const { locale, isHy } = useI18n()
  const [params, setParams] = useSearchParams()
  const page = Number(params.get('page') ?? 1)

  useAdminPage({ title: 'DESIGNS', titleHy: 'ԴԻԶԱՅՆՆԵՐ', crumbs: ['DASHBOARD', 'DESIGNS'] }, [])

  const query = useQuery({
    queryKey: ['admin', 'designs', page],
    queryFn: () =>
      api.get<{ items: AdminDesign[]; page: number; total: number; totalPages: number }>(
        '/admin/designs?page=' + page,
      ),
    placeholderData: keepPreviousData,
  })

  if (query.isLoading) return <LoadingState />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />

  const data = query.data!

  return (
    <>
      <p className="meta">
        {data.total} {isHy ? 'դիզայն' : 'designs'}
        <span className="slash">//</span>
        {isHy
          ? 'Հաճախորդների դիզայնները հասանելի են միայն արտադրության նպատակով։'
          : 'Customer designs are shown for production purposes only.'}
      </p>

      {data.items.length === 0 ? (
        <div className="table-wrap">
          <p className="meta py-12 text-center">{isHy ? 'ԴԻԶԱՅՆՆԵՐ ՉԿԱՆ' : 'NO DESIGNS YET'}</p>
        </div>
      ) : (
        <div className="design-grid">
          {data.items.map((design) => (
            <article key={design.id} className="design-card">
              <div className="design-card__preview">
                {design.preview?.front || design.preview?.back ? (
                  <img src={design.preview.front ?? design.preview.back} alt={design.name} loading="lazy" />
                ) : (
                  <span className="design-card__empty">{isHy ? 'ԱՌԱՆՑ ՆԱԽԱԴԻՏՄԱՆ' : 'NO PREVIEW'}</span>
                )}
              </div>
              <div className="design-card__body">
                <h3 className="design-card__name" title={design.name}>
                  {design.name}
                </h3>
                <p className="meta">{design.product}</p>
                <p className="meta">
                  {design.owner}
                  <span className="slash">//</span>
                  {design.objectCount} {isHy ? 'տարր' : 'objects'}
                </p>
                <p className="flex flex-wrap gap-1">
                  {design.printConfiguration.front && <span className="badge">FRONT</span>}
                  {design.printConfiguration.back && <span className="badge">BACK</span>}
                  <span className={'badge ' + (design.status === 'ORDERED' ? 'badge--ok' : '')}>{design.status}</span>
                </p>
                <p className="meta">{formatRelative(design.updatedAt, locale)}</p>
              </div>
            </article>
          ))}
        </div>
      )}

      <Pager
        page={data.page}
        totalPages={data.totalPages}
        onChange={(next) => {
          const params2 = new URLSearchParams(params)
          params2.set('page', String(next))
          setParams(params2, { replace: true })
        }}
      />
    </>
  )
}
