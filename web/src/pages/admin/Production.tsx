import { useState } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { stageLabel } from '../../lib/adminLabels'
import { sideLabel } from '../../lib/exportFile'
import { useI18n } from '../../lib/i18n'
import { ErrorState, LoadingState } from '../../components/ui/Feedback'
import { SearchInput } from '../../components/admin/DataView'
import { useAdminPage } from './AdminLayout'
import { IconAlert, IconCheck } from '../../components/ui/Icons'

type Stage = 'NEW' | 'CONFIRMED' | 'PRINTING' | 'QUALITY_CHECK' | 'READY' | 'SHIPPED'

interface ProductionRow {
  id: string
  orderId: string
  orderItemId: string
  orderNumber: string
  stage: Stage
  quantity: number
  garment: { productName: string; productNameHy?: string; color: string; colorHex: string; size: string; sku: string }
  sides: Array<{ side: 'FRONT' | 'BACK'; widthMm: number; heightMm: number; dpi: number; filesReady: boolean }>
  filesTotal: number
  filesReady: number
  filesFailed: number
  printStatus?: 'GREEN' | 'YELLOW' | 'RED'
  printFiles?: number
  createdAt: string
}

const STAGES: Stage[] = ['NEW', 'CONFIRMED', 'PRINTING', 'QUALITY_CHECK', 'READY', 'SHIPPED']

export default function Production() {
  const { isHy } = useI18n()

  useAdminPage({ title: 'Production', titleHy: 'Արտադրություն', crumbs: ['Dashboard', 'Production'] }, [])

  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState('')
  const query = useQuery({
    queryKey: ['admin', 'production', { search }],
    queryFn: () =>
      api.get<{ items: ProductionRow[]; stageCounts: Record<Stage, number>; total: number }>(
        '/admin/production?limit=300' + (search ? '&search=' + encodeURIComponent(search) : ''),
      ),
    placeholderData: keepPreviousData,
    // Files finish generating in the background while the board is open.
    refetchInterval: 15_000,
  })

  if (query.isLoading) return <LoadingState />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />

  const { items, stageCounts } = query.data!

  return (
    <>
      <p className="meta">
        {isHy
          ? 'Յուրաքանչյուր քարտ մեկ պատվերի տող է։ Նշանը ցույց է տալիս՝ քանի տպագրության ֆայլ կա և կարելի՞ է տպել։ «Ուղարկված» սյունակում վերջին 20-ն են։'
          : 'Each card is one order line. The mark says how many print files there are and whether they can be printed. The last column keeps the 20 most recent.'}
      </p>

      <div className="flex max-w-md">
        <SearchInput
          value={typed}
          onChange={(value) => {
            setTyped(value)
            if (!value) setSearch('')
          }}
          onSearch={setSearch}
          placeholder={isHy ? 'Պատվերի համար' : 'Order number'}
        />
      </div>
      {search && items.length === 0 && <p className="meta">{isHy ? 'Այս համարով տպվող պատվեր չկա։' : 'Nothing to print under this number.'}</p>}

      <div className="board">
        {STAGES.map((stage) => {
          const jobs = items.filter((job) => job.stage === stage)
          return (
            <section key={stage} className="board__column">
              <header className="board__head">
                <span>{stageLabel(stage, isHy)}</span>
                <span className="board__count numeric">{stageCounts[stage] ?? 0}</span>
              </header>

              <div className="board__list">
                {jobs.length === 0 && <p className="meta py-4 text-center">—</p>}

                {jobs.map((job) => {
                  const ready = job.filesTotal > 0 && job.filesReady === job.filesTotal
                  const percent = job.filesTotal > 0 ? Math.round((job.filesReady / job.filesTotal) * 100) : 0

                  return (
                    <Link key={job.id} to={'/admin/production/' + job.id} className="job">
                      <span className="job__num">
                        {job.orderNumber}
                        <span className="slash">·</span>× {job.quantity}
                      </span>

                      <span className="job__garment">
                        <span
                          className="swatch pointer-events-none"
                          style={{ background: job.garment.colorHex }}
                          aria-hidden="true"
                        />
                        {job.garment.size}
                        <span className="slash">·</span>
                        <span className="truncate">{(isHy && job.garment.productNameHy) || job.garment.productName}</span>
                      </span>

                      {job.sides.map((side) => (
                        <span key={side.side} className="meta">
                          {sideLabel(side.side, isHy)}
                        </span>
                      ))}

                      {job.printStatus && (
                        <span className={'badge w-fit badge--' + { GREEN: 'ok', YELLOW: 'warn', RED: 'danger' }[job.printStatus]}>
                          {job.printFiles} {isHy ? 'ֆայլ' : 'files'} · {isHy ? { GREEN: 'պատրաստ է', YELLOW: 'ստուգել', RED: 'սխալ կա' }[job.printStatus] : { GREEN: 'ready', YELLOW: 'check', RED: 'errors' }[job.printStatus]}
                        </span>
                      )}

                      {job.filesTotal > 0 && <span className="job__files">
                        {job.filesFailed > 0 ? (
                          <IconAlert size={12} />
                        ) : ready ? (
                          <IconCheck size={12} />
                        ) : null}
                        <span className="job__meter">
                          <span
                            style={{
                              width: percent + '%',
                              background: job.filesFailed > 0 ? 'var(--danger)' : 'var(--ok)',
                            }}
                          />
                        </span>
                        {job.filesReady}/{job.filesTotal}
                      </span>}
                    </Link>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
    </>
  )
}
