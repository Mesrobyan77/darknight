import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, api } from '../../lib/api'
import { exportStatus, formatLabel, formatNotice, saveExport, sideLabel } from '../../lib/exportFile'
import { stageLabel } from '../../lib/adminLabels'
import { useI18n } from '../../lib/i18n'
import { formatBytes, formatDateTime } from '../../lib/format'
import { toast } from '../../store/toast'
import type { ExportJobView } from '../../lib/types'
import { ErrorState, LoadingState } from '../../components/ui/Feedback'
import FileChecks from '../../components/admin/FileChecks'
import PrintCenter from '../../components/admin/PrintCenter'
import PrintSheet from '../../components/admin/PrintSheet'
import { useAdminPage } from './AdminLayout'
import { IconAlert, IconArrowLeft, IconDownload, IconRotate } from '../../components/ui/Icons'

type Stage = 'NEW' | 'CONFIRMED' | 'PRINTING' | 'QUALITY_CHECK' | 'READY' | 'SHIPPED'

interface Detail {
  job: {
    id: string
    orderNumber: string
    orderId: string
    itemId: string
    stage: Stage
    quantity: number
    garment: { productName: string; color: string; colorHex: string; size: string; sku: string }
    sides: Array<{ side: 'FRONT' | 'BACK'; widthMm: number; heightMm: number; dpi: number; filesReady: boolean }>
    notes: Array<{ at: string; authorLabel: string; text: string }>
  }
  design: {
    name: string
    dpi: number
    preview?: { front?: string; back?: string }
    printConfiguration: { front: boolean; back: boolean }
    fonts: Array<{ family: string; embeddable: boolean }>
    front: { width: number; height: number; objectCount: number }
    back: { width: number; height: number; objectCount: number }
  } | null
  exports: ExportJobView[]
}

const STAGES: Stage[] = ['NEW', 'CONFIRMED', 'PRINTING', 'QUALITY_CHECK', 'READY', 'SHIPPED']

export default function ProductionDetail() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const { locale, isHy } = useI18n()
  const [note, setNote] = useState('')

  const query = useQuery({
    queryKey: ['admin', 'production', id],
    queryFn: () => api.get<Detail>('/admin/production/' + id),
    refetchInterval: (q) =>
      (q.state.data?.exports ?? []).some((job) => job.status === 'QUEUED' || job.status === 'PROCESSING') ? 3000 : false,
  })

  useAdminPage(
    {
      title: query.data?.job.orderNumber ?? 'Job',
      crumbs: ['Dashboard', 'Production', query.data?.job.orderNumber ?? ''],
    },
    [query.data?.job.orderNumber],
  )

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin'] })

  const setStage = useMutation({
    mutationFn: (stage: Stage) => api.patch('/admin/production/' + id + '/stage', { stage }),
    onSuccess: () => {
      void invalidate()
      toast.success(isHy ? 'Փուլը թարմացվեց' : 'Stage updated')
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not update the stage.'),
  })

  const addNote = useMutation({
    mutationFn: (text: string) => api.post('/admin/production/' + id + '/notes', { text }),
    onSuccess: () => {
      setNote('')
      void invalidate()
    },
  })

  const retry = useMutation({
    mutationFn: (jobId: string) => api.post('/admin/production/exports/' + jobId + '/retry'),
    onSuccess: () => void invalidate(),
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Retry failed.'),
  })

  if (query.isLoading) return <LoadingState />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />

  const { job, design, exports } = query.data!

  const download = async (exportJob: ExportJobView) => {
    try {
      await saveExport('/admin/production/exports/' + exportJob.id + '/download', job.orderNumber, exportJob.side, exportJob.requestedFormat)
      // The file was made anew, so its checks may read differently now.
      void invalidate()
    } catch (error) {
      toast.error((isHy ? 'Ներբեռնումը ձախողվեց։ ' : '') + (error as Error).message)
    }
  }

  return (
    <>
      <Link to="/admin/production" className="link meta inline-flex w-fit items-center gap-2">
        <IconArrowLeft size={14} />
        {isHy ? 'Արտադրություն' : 'Production'}
      </Link>

      <section className="chart-card">
        <div className="chart-card__head">
          <h2 className="chart-card__title">{isHy ? 'Փուլ' : 'Stage'}</h2>
          <Link to={'/admin/orders/' + job.orderId} className="link meta">
            {job.orderNumber}
          </Link>
        </div>
        <div className="chart-card__body flex flex-wrap gap-2">
          {STAGES.map((stage) => (
            <button
              key={stage}
              type="button"
              className="chip"
              aria-pressed={job.stage === stage}
              onClick={() => setStage.mutate(stage)}
              disabled={setStage.isPending}
            >
              {stageLabel(stage, isHy)}
            </button>
          ))}
        </div>
      </section>

      <section className="admin__split grid gap-4">
        <div className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'Հագուստ' : 'Garment'}</h2>
            <span className="meta numeric">× {job.quantity}</span>
          </div>
          <div className="chart-card__body grid gap-3">
            <p className="flex items-center gap-2 text-step--1">
              <span className="swatch pointer-events-none" style={{ background: job.garment.colorHex }} aria-hidden="true" />
              <strong>{job.garment.productName}</strong>
            </p>
            <dl className="row-card__meta">
              <div>
                <dt>{isHy ? 'Գույն' : 'Color'}</dt>
                <dd>{job.garment.color}</dd>
              </div>
              <div>
                <dt>{isHy ? 'Չափս' : 'Size'}</dt>
                <dd>{job.garment.size}</dd>
              </div>
              <div>
                <dt>SKU</dt>
                <dd>{job.garment.sku}</dd>
              </div>
            </dl>

            {job.sides.map((side) => (
              <p key={side.side} className="notice notice--info">
                <strong>{sideLabel(side.side, isHy)}</strong>
                <span className="slash">·</span>
                {Math.round(side.widthMm)} × {Math.round(side.heightMm)} mm @ {side.dpi} DPI
                <span className="slash">·</span>
                {side.filesReady ? (
                  <span className="text-ok">{isHy ? 'Ֆայլերը պատրաստ են' : 'Files ready'}</span>
                ) : (
                  <span className="text-warn">{isHy ? 'Սպասում է' : 'Pending'}</span>
                )}
              </p>
            ))}
          </div>
        </div>

        <div className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'Դիզայն' : 'Design'}</h2>
          </div>
          <div className="chart-card__body grid gap-3">
            {design ? (
              <>
                <div className="flex gap-3">
                  {(['front', 'back'] as const).map((side) =>
                    design.printConfiguration[side] ? (
                      <span key={side} className="kpi__thumb h-32 w-auto">
                        {design.preview?.[side] ? (
                          <img src={design.preview[side]} alt={side} loading="lazy" />
                        ) : (
                          <span className="design-card__empty">{side.toUpperCase()}</span>
                        )}
                      </span>
                    ) : null,
                  )}
                </div>
                <dl className="row-card__meta">
                  <div>
                    <dt>{isHy ? 'Անվանում' : 'Name'}</dt>
                    <dd>{design.name}</dd>
                  </div>
                  <div>
                    <dt>DPI</dt>
                    <dd>{design.dpi}</dd>
                  </div>
                  <div>
                    <dt>{isHy ? 'Դիմաց' : 'Front'}</dt>
                    <dd>
                      {design.front.width}×{design.front.height} px
                    </dd>
                  </div>
                  <div>
                    <dt>{isHy ? 'Հետև' : 'Back'}</dt>
                    <dd>
                      {design.back.width}×{design.back.height} px
                    </dd>
                  </div>
                </dl>
                {design.fonts.length > 0 && (
                  <p className="meta">
                    {isHy ? 'Տառատեսակ' : 'Fonts'}
                    <span className="slash">·</span>
                    {design.fonts.map((font) => font.family + (font.embeddable ? '' : ' (no embed)')).join(', ')}
                  </p>
                )}
              </>
            ) : (
              <p className="meta">{isHy ? 'Առանց դիզայնի' : 'No design'}</p>
            )}
          </div>
        </div>
      </section>

      {design && (
        <section className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'Ինչը ուր դնել' : 'What goes where'}</h2>
          </div>
          <div className="chart-card__body">
            <PrintSheet
              itemId={job.itemId}
              title={job.orderNumber + ' · ' + job.garment.productName + ' · ' + job.garment.color + ' · ' + job.garment.size + ' · × ' + job.quantity}
            />
          </div>
        </section>
      )}

      {design && <PrintCenter orderId={job.orderId} />}

      {/* Whole-side files of orders from before the print centre. */}
      {exports.length > 0 && <section className="chart-card">
        <div className="chart-card__head">
          <h2 className="chart-card__title">{isHy ? 'Հին ձևի ֆայլեր (ամբողջ կողմը մեկ ֆայլով)' : 'Old files (a whole side in one)'}</h2>
          <span className="meta">
            {exports.filter((exportJob) => exportJob.status === 'COMPLETED').length} / {exports.length}
          </span>
        </div>
        <div className="chart-card__body exports">
          {exports.map((exportJob) => (
            <div key={exportJob.id} className="export-row">
              <span className="export-row__format">{formatLabel(exportJob.requestedFormat)}</span>
              <span className="export-row__format text-ink-muted">{sideLabel(exportJob.side, isHy)}</span>

              <span className="export-row__meta">
                {exportJob.status === 'COMPLETED'
                  ? [
                      exportJob.widthPx + '×' + exportJob.heightPx + ' px',
                      exportJob.dpi + ' DPI',
                      exportJob.widthMm ? exportJob.widthMm + '×' + exportJob.heightMm + ' mm' : null,
                      exportJob.fileSize ? formatBytes(exportJob.fileSize) : null,
                    ]
                      .filter(Boolean)
                      .join('  //  ')
                  : exportJob.status === 'FAILED'
                    ? (exportJob.error ?? 'Failed')
                    : (isHy ? 'Գեներացվում է...' : 'Generating...')}
              </span>

              <span
                className={
                  'badge ' +
                  (exportJob.status === 'COMPLETED'
                    ? 'badge--ok'
                    : exportJob.status === 'FAILED'
                      ? 'badge--danger'
                      : 'badge--warn')
                }
              >
                {exportStatus(exportJob.status, isHy)}
              </span>

              {exportJob.status === 'COMPLETED' && (
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => void download(exportJob)}>
                  <IconDownload size={14} />
                  {isHy ? 'Ներբեռնել' : 'Download'}
                </button>
              )}

              {exportJob.status === 'FAILED' && (
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => retry.mutate(exportJob.id)}
                  disabled={retry.isPending}
                >
                  <IconRotate size={14} />
                  {isHy ? 'Կրկին' : 'Retry'}
                </button>
              )}

              {exportJob.formatNotice && (
                <span className="export-row__notice">
                  <IconAlert size={13} />
                  {formatNotice(exportJob, isHy)}
                </span>
              )}

              {exportJob.validation && <FileChecks validation={exportJob.validation} />}
            </div>
          ))}
        </div>
      </section>}

      {/* --------------------------------- Notes ------------------------------- */}
      <section className="chart-card">
        <div className="chart-card__head">
          <h2 className="chart-card__title">{isHy ? 'Նշումներ' : 'Notes'}</h2>
        </div>
        <div className="chart-card__body grid gap-3">
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              if (note.trim()) addNote.mutate(note.trim())
            }}
          >
            <input
              className="input"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={isHy ? 'Ավելացնել նշում...' : 'Add a note...'}
            />
            <button type="submit" className="btn btn--ghost" disabled={!note.trim() || addNote.isPending}>
              {isHy ? 'Ավելացնել' : 'Add'}
            </button>
          </form>

          <ol className="activity">
            {job.notes.map((entry, index) => (
              <li key={index} className="activity__row">
                <span className="activity__mark">·</span>
                <span className="text-step--1">{entry.text}</span>
                <span className="meta text-right">
                  {formatDateTime(entry.at, locale)}
                  <span className="block">{entry.authorLabel}</span>
                </span>
              </li>
            ))}
            {job.notes.length === 0 && <li className="meta py-3">{isHy ? 'Նշումներ չկան' : 'No notes yet'}</li>}
          </ol>
        </div>
      </section>
    </>
  )
}
