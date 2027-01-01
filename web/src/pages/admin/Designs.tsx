import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'
import Originals, { type OriginalFile } from '../../components/admin/Originals'
import { saveExport, sideLabel } from '../../lib/exportFile'
import { toast } from '../../store/toast'
import { IconDownload } from '../../components/ui/Icons'
import { designStatusLabel } from '../../lib/adminLabels'
import { useI18n } from '../../lib/i18n'
import { formatRelative } from '../../lib/format'
import { ErrorState, LoadingState } from '../../components/ui/Feedback'
import { Pager, SearchInput, Toolbar } from '../../components/admin/DataView'
import { useAdminPage } from './AdminLayout'

interface AdminDesign {
  id: string
  name: string
  status: string
  preview: { front?: string; back?: string }
  printConfiguration: { front: boolean; back: boolean }
  objectCount: number
  originals: OriginalFile[]
  sides: Array<'FRONT' | 'BACK'>
  product: string
  owner: string
  updatedAt: string
}

export default function Designs() {
  const { locale, isHy } = useI18n()
  const [params, setParams] = useSearchParams()
  const page = Number(params.get('page') ?? 1)
  const wanted = params.get('search') ?? ''
  const [search, setSearch] = useState(wanted)

  useAdminPage({ title: 'Designs', titleHy: 'Դիզայններ', crumbs: ['Dashboard', 'Designs'] }, [])

  const query = useQuery({
    queryKey: ['admin', 'designs', page, wanted],
    queryFn: () =>
      api.get<{ items: AdminDesign[]; page: number; total: number; totalPages: number }>(
        '/admin/designs?' + new URLSearchParams({ page: String(page), ...(wanted ? { search: wanted } : {}) }),
      ),
    placeholderData: keepPreviousData,
  })

  if (query.isLoading) return <LoadingState />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />

  const data = query.data!
  const download = async (design: AdminDesign, side: string) => {
    try {
      await saveExport('/admin/designs/' + design.id + '/export?format=PDF&side=' + side, design.name.trim() || 'design', side, 'PDF')
    } catch {
      toast.error(isHy ? 'Ֆայլը պատրաստել չստացվեց' : 'The file could not be made')
    }
  }

  return (
    <>
      <Toolbar>
        <SearchInput
          value={search}
          onChange={setSearch}
          onSearch={(text) => setParams(text ? { search: text } : {}, { replace: true })}
          placeholder={isHy ? 'Պատվերի համար, անուն, հեռախոս...' : 'Order number, name, phone...'}
        />
      </Toolbar>
      <p className="meta">
        {data.total} {isHy ? 'դիզայն' : 'designs'}
        <span className="slash">·</span>
        {isHy
          ? 'Հաճախորդների դիզայնները հասանելի են միայն արտադրության նպատակով։'
          : 'Customer designs are shown for production purposes only.'}
      </p>

      {data.items.length === 0 ? (
        <div className="table-wrap">
          <p className="meta py-12 text-center">{wanted ? (isHy ? 'Այսպիսի դիզայն չգտնվեց' : 'Nothing found') : isHy ? 'Դիզայններ չկան' : 'No designs yet'}</p>
        </div>
      ) : (
        <div className="design-grid design-grid--files">
          {data.items.map((design) => (
            <article key={design.id} className="design-card">
              <div className="design-card__preview">
                {design.preview?.front || design.preview?.back ? (
                  <img src={design.preview.front ?? design.preview.back} alt={design.name} loading="lazy" />
                ) : (
                  <span className="design-card__empty">{isHy ? 'Առանց նախադիտման' : 'No preview'}</span>
                )}
              </div>
              <div className="design-card__body">
                <h3 className="design-card__name" title={design.name}>
                  {design.name}
                </h3>
                <p className="meta">{design.product}</p>
                <p className="meta">
                  {isHy && design.owner === 'Guest' ? 'Հյուր' : design.owner}
                  <span className="slash">·</span>
                  {design.objectCount} {isHy ? 'տարր' : 'objects'}
                </p>
                <p className="flex flex-wrap gap-1">
                  {design.printConfiguration.front && <span className="badge">{sideLabel('FRONT', isHy)}</span>}
                  {design.printConfiguration.back && <span className="badge">{sideLabel('BACK', isHy)}</span>}
                  <span className={'badge ' + (design.status === 'ORDERED' ? 'badge--ok' : '')}>{designStatusLabel(design.status, isHy)}</span>
                </p>
                <p className="meta">{formatRelative(design.updatedAt, locale)}</p>
                <Originals files={design.originals} base={design.name.trim() || 'design'} />
                <div className="design-card__files">
                  {design.sides.map((side) => (
                    <button key={side} type="button" className="btn btn--primary btn--sm" onClick={() => void download(design, side)}>
                      <IconDownload size={14} />
                      PDF{design.sides.length > 1 && ' · ' + sideLabel(side, isHy)}
                    </button>
                  ))}
                </div>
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
