import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, api, getAccessToken } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { formatBytes, formatDateTime, formatPhone, formatPrice } from '../../lib/format'
import { toast } from '../../store/toast'
import type { ExportJobView, OrderStatus } from '../../lib/types'
import { ErrorState, LoadingState } from '../../components/ui/Feedback'
import { StatusPill, statusLabel } from '../../components/account/OrderStatus'
import { useAdminPage } from './AdminLayout'
import { IconAlert, IconArrowLeft, IconCheck, IconDownload, IconRotate } from '../../components/ui/Icons'

interface AdminOrderDetail {
  order: {
    id: string
    orderNumber: string
    status: OrderStatus
    customer: { firstName: string; lastName: string; phone: string; email: string }
    delivery: Record<string, string | number | undefined>
    totals: { subtotal: number; printTotal: number; discount: number; delivery: number; total: number }
    paymentProvider: string
    paymentStatus: string
    trackingToken: string
    customerNote?: string
    internalNote?: string
    createdAt: string
  }
  items: Array<{
    id: string
    snapshot: { productName: string; color: string; colorHex: string; size: string; sku: string; image?: string }
    quantity: number
    unitPrice: number
    lineTotal: number
    printConfiguration: { front: boolean; back: boolean }
    premiumPrint: boolean
    customized: boolean
    design: {
      name: string
      dpi: number
      preview?: { front?: string; back?: string }
      printAreas: Record<string, { widthMm: number; heightMm: number; widthPx: number; heightPx: number }>
      printConfiguration: { front: boolean; back: boolean }
      frontObjects: number
      backObjects: number
      fonts: string[]
    } | null
  }>
  history: Array<{ previousStatus?: OrderStatus; newStatus: OrderStatus; actor: string; note?: string; at: string }>
  exports: ExportJobView[]
}

const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus[]>> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['IN_PRODUCTION', 'CANCELLED'],
  IN_PRODUCTION: ['PRINTING', 'CANCELLED'],
  PRINTING: ['QUALITY_CHECK', 'CANCELLED'],
  QUALITY_CHECK: ['READY', 'PRINTING', 'CANCELLED'],
  READY: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
}

export default function OrderDetail() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const { locale, isHy } = useI18n()
  const [note, setNote] = useState('')

  const query = useQuery({
    queryKey: ['admin', 'order', id],
    queryFn: () => api.get<AdminOrderDetail>('/admin/orders/' + id),
    // Export jobs finish in the background, so the panel keeps itself current.
    refetchInterval: (q) =>
      (q.state.data?.exports ?? []).some((job) => job.status === 'QUEUED' || job.status === 'PROCESSING') ? 3000 : false,
  })

  useAdminPage(
    { title: query.data?.order.orderNumber ?? 'ORDER', crumbs: ['DASHBOARD', 'ORDERS', query.data?.order.orderNumber ?? ''] },
    [query.data?.order.orderNumber],
  )

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin'] })

  const changeStatus = useMutation({
    mutationFn: (status: OrderStatus) => api.patch('/admin/orders/' + id + '/status', { status, note: note || undefined }),
    onSuccess: () => {
      setNote('')
      void invalidate()
      toast.success(isHy ? 'Կարգավիճակը թարմացվեց' : 'Status updated')
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not update the status.'),
  })

  const saveNote = useMutation({
    mutationFn: (internalNote: string) => api.patch('/admin/orders/' + id + '/note', { internalNote }),
    onSuccess: () => {
      void invalidate()
      toast.success(isHy ? 'Նշումը պահպանվեց' : 'Note saved')
    },
  })

  const retryExport = useMutation({
    mutationFn: (jobId: string) => api.post('/admin/production/exports/' + jobId + '/retry'),
    onSuccess: () => {
      void invalidate()
      toast.success(isHy ? 'Ֆայլը վերագեներացվում է' : 'Regenerating the file')
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Retry failed.'),
  })

  if (query.isLoading) return <LoadingState />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />

  const { order, items, history, exports } = query.data!
  const address = [
    order.delivery.street,
    order.delivery.building,
    order.delivery.apartment ? 'apt ' + order.delivery.apartment : null,
    order.delivery.district,
    order.delivery.city,
    order.delivery.region,
  ]
    .filter(Boolean)
    .join(', ')

  /** Streams a finished production file through the authorized admin endpoint. */
  const download = async (job: ExportJobView) => {
    try {
      const response = await fetch('/api/admin/production/exports/' + job.id + '/download', {
        credentials: 'include',
        headers: getAccessToken() ? { Authorization: 'Bearer ' + getAccessToken() } : {},
      })
      if (!response.ok) throw new Error('Download failed')

      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download =
        order.orderNumber + '-' + job.side.toLowerCase() + '.' + (job.actualFormat ?? job.requestedFormat).toLowerCase()
      anchor.click()
      requestAnimationFrame(() => URL.revokeObjectURL(url))
    } catch {
      toast.error(isHy ? 'Ներբեռնումը ձախողվեց' : 'The download failed. Please try again.')
    }
  }

  return (
    <>
      <Link to="/admin/orders" className="link meta inline-flex w-fit items-center gap-2">
        <IconArrowLeft size={14} />
        {isHy ? 'ՊԱՏՎԵՐՆԵՐ' : 'ORDERS'}
      </Link>

      <div className="flex flex-wrap items-center gap-3">
        <StatusPill status={order.status} locale={locale} />
        <span className="meta">{formatDateTime(order.createdAt, locale)}</span>
        <Link to={'/track/' + order.trackingToken} className="link meta" target="_blank" rel="noreferrer">
          {isHy ? 'ՀԵՏԵՎՄԱՆ ԷՋ' : 'TRACKING PAGE'}
        </Link>
      </div>

      {/* ------------------------- Status transitions ------------------------- */}
      <section className="chart-card">
        <div className="chart-card__head">
          <h2 className="chart-card__title">{isHy ? 'ԿԱՐԳԱՎԻՃԱԿ' : 'Status'}</h2>
        </div>
        <div className="chart-card__body grid gap-3">
          <div className="flex flex-wrap gap-2">
            {(NEXT_STATUS[order.status] ?? []).map((status) => (
              <button
                key={status}
                type="button"
                className={status === 'CANCELLED' ? 'btn btn--danger btn--sm' : 'btn btn--primary btn--sm'}
                onClick={() => changeStatus.mutate(status)}
                disabled={changeStatus.isPending}
              >
                {statusLabel(status, locale)}
              </button>
            ))}
            {(NEXT_STATUS[order.status] ?? []).length === 0 && (
              <p className="meta">{isHy ? 'ԱՅԼԵՎՍ ՓՈՓՈԽՈՒԹՅՈՒՆ ՀՆԱՐԱՎՈՐ ՉԷ' : 'NO FURTHER TRANSITIONS'}</p>
            )}
          </div>
          <input
            className="input"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={isHy ? 'Նշում այս փոփոխության համար (ըստ ցանկության)' : 'Note for this change (optional)'}
          />
        </div>
      </section>

      {/* -------------------------- Items and designs ------------------------- */}
      <section className="chart-card">
        <div className="chart-card__head">
          <h2 className="chart-card__title">{isHy ? 'ԱՊՐԱՆՔՆԵՐ' : 'Items'}</h2>
          <span className="meta numeric">{items.length}</span>
        </div>
        <div className="chart-card__body grid gap-4">
          {items.map((item) => (
            <article key={item.id} className="cart-line">
              <span className="cart-line__media">
                {(item.design?.preview?.front ?? item.snapshot.image) && (
                  <img src={item.design?.preview?.front ?? item.snapshot.image} alt="" loading="lazy" />
                )}
              </span>
              <div className="cart-line__body">
                <h3 className="cart-line__name">{item.snapshot.productName}</h3>
                <p className="cart-line__spec">
                  <span className="swatch pointer-events-none" style={{ background: item.snapshot.colorHex }} aria-hidden="true" />
                  {item.snapshot.color}
                  <span className="slash">//</span>
                  {item.snapshot.size}
                  <span className="slash">//</span>
                  {item.snapshot.sku}
                  <span className="slash">//</span>× {item.quantity}
                </p>

                {item.design ? (
                  <dl className="row-card__meta">
                    <div>
                      <dt>{isHy ? 'ԴԻԶԱՅՆ' : 'DESIGN'}</dt>
                      <dd>{item.design.name}</dd>
                    </div>
                    <div>
                      <dt>DPI</dt>
                      <dd>{item.design.dpi}</dd>
                    </div>
                    <div>
                      <dt>{isHy ? 'ԴԻՄԱՑ' : 'FRONT'}</dt>
                      <dd>
                        {item.design.printConfiguration.front
                          ? item.design.frontObjects + (isHy ? ' տարր' : ' objects')
                          : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt>{isHy ? 'ՀԵՏԵՎ' : 'BACK'}</dt>
                      <dd>
                        {item.design.printConfiguration.back
                          ? item.design.backObjects + (isHy ? ' տարր' : ' objects')
                          : '—'}
                      </dd>
                    </div>
                    {Object.entries(item.design.printAreas).map(([side, area]) => (
                      <div key={side}>
                        <dt>{side}</dt>
                        <dd>
                          {Math.round(area.widthMm)} × {Math.round(area.heightMm)} mm
                        </dd>
                      </div>
                    ))}
                    {item.design.fonts.length > 0 && (
                      <div>
                        <dt>{isHy ? 'ՏԱՌԱՏԵՍԱԿ' : 'FONTS'}</dt>
                        <dd>{item.design.fonts.join(', ')}</dd>
                      </div>
                    )}
                  </dl>
                ) : (
                  <p className="meta">{isHy ? 'ԱՌԱՆՑ ԴԻԶԱՅՆԻ' : 'READY-MADE, NO DESIGN'}</p>
                )}

                <p className="price">{formatPrice(item.lineTotal, locale)}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* ---------------------------- Production files ------------------------ */}
      {exports.length > 0 && (
        <section className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'ՏՊԱԳՐԱԿԱՆ ՖԱՅԼԵՐ' : 'Production files'}</h2>
            <span className="meta">
              {exports.filter((job) => job.status === 'COMPLETED').length} / {exports.length} {isHy ? 'ՊԱՏՐԱՍՏ' : 'READY'}
            </span>
          </div>
          <div className="chart-card__body">
            {(['FRONT', 'BACK'] as const).map((side) => {
              const sideJobs = exports.filter((job) => job.side === side)
              if (sideJobs.length === 0) return null

              return (
                <div key={side} className="mb-5 last:mb-0">
                  <p className="kpi__label mb-2">{side}</p>
                  <div className="exports">
                    {sideJobs.map((job) => (
                      <div key={job.id} className="export-row">
                        <span className="export-row__format">{job.requestedFormat}</span>

                        <span className="export-row__meta">
                          {job.status === 'COMPLETED' ? (
                            <>
                              {job.widthPx} × {job.heightPx} px
                              <span className="slash">//</span>
                              {job.dpi} DPI
                              {job.fileSize ? (
                                <>
                                  <span className="slash">//</span>
                                  {formatBytes(job.fileSize)}
                                </>
                              ) : null}
                            </>
                          ) : job.status === 'FAILED' ? (
                            (job.error ?? 'Failed')
                          ) : (
                            (isHy ? 'ԳԵՆԵՐԱՑՎՈՒՄ Է...' : 'GENERATING...')
                          )}
                        </span>

                        <span
                          className={
                            'badge ' +
                            (job.status === 'COMPLETED'
                              ? 'badge--ok'
                              : job.status === 'FAILED'
                                ? 'badge--danger'
                                : 'badge--warn')
                          }
                        >
                          {job.status}
                        </span>

                        {job.status === 'COMPLETED' && (
                          <button type="button" className="btn btn--ghost btn--sm" onClick={() => void download(job)}>
                            <IconDownload size={14} />
                            {isHy ? 'ՆԵՐԲԵՌՆԵԼ' : 'DOWNLOAD'}
                          </button>
                        )}

                        {job.status === 'FAILED' && (
                          <button
                            type="button"
                            className="btn btn--ghost btn--sm"
                            onClick={() => retryExport.mutate(job.id)}
                            disabled={retryExport.isPending}
                          >
                            <IconRotate size={14} />
                            {isHy ? 'ԿՐԿԻՆ' : 'RETRY'}
                          </button>
                        )}

                        {/* The true format is stated whenever it differs from the request. */}
                        {job.formatNotice && (
                          <span className="export-row__notice">
                            <IconAlert size={13} />
                            {job.formatNotice}
                          </span>
                        )}

                        {job.validation && (
                          <ul className="check-list mt-2 basis-full">
                            {job.validation.checks.map((check) => (
                              <li key={check.id} data-passed={check.passed}>
                                {check.passed ? <IconCheck size={13} /> : <IconAlert size={13} />}
                                {check.label}
                                {check.detail && <span className="meta ml-1">{check.detail}</span>}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* ------------------------- Customer and totals ------------------------ */}
      <section className="admin__split grid gap-4">
        <div className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'ՀԱՃԱԽՈՐԴ' : 'Customer'}</h2>
          </div>
          <div className="chart-card__body grid gap-2 text-step--1">
            <p className="font-bold">
              {order.customer.firstName} {order.customer.lastName}
            </p>
            <a href={'tel:' + order.customer.phone} className="link w-fit">
              {formatPhone(order.customer.phone)}
            </a>
            {order.customer.email && (
              <a href={'mailto:' + order.customer.email} className="link w-fit">
                {order.customer.email}
              </a>
            )}
            {address && <p className="text-ink-secondary">{address}</p>}
            <p className="meta">
              {String(order.delivery.method)}
              {order.delivery.instructions ? ' — ' + order.delivery.instructions : ''}
            </p>
            {order.customerNote && (
              <p className="notice notice--info mt-2">
                {isHy ? 'Հաճախորդի նշում: ' : 'Customer note: '}
                {order.customerNote}
              </p>
            )}
          </div>
        </div>

        <div className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'ԳՈՒՄԱՐ' : 'Totals'}</h2>
          </div>
          <div className="chart-card__body">
            <div className="summary__rows">
              <div className="summary__row">
                <span>{isHy ? 'Ենթագումար' : 'Subtotal'}</span>
                <span>{formatPrice(order.totals.subtotal, locale)}</span>
              </div>
              <div className="summary__row">
                <span>{isHy ? 'Տպագրություն' : 'Printing'}</span>
                <span>{formatPrice(order.totals.printTotal, locale)}</span>
              </div>
              {order.totals.discount > 0 && (
                <div className="summary__row summary__row--discount">
                  <span>{isHy ? 'Զեղչ' : 'Discount'}</span>
                  <span>-{formatPrice(order.totals.discount, locale)}</span>
                </div>
              )}
              <div className="summary__row">
                <span>{isHy ? 'Առաքում' : 'Delivery'}</span>
                <span>{formatPrice(order.totals.delivery, locale)}</span>
              </div>
              <div className="summary__row summary__row--total">
                <span>{isHy ? 'ԸՆԴԱՄԵՆԸ' : 'TOTAL'}</span>
                <span>{formatPrice(order.totals.total, locale)}</span>
              </div>
            </div>
            <p className="meta mt-3">
              {order.paymentProvider}
              <span className="slash">//</span>
              {order.paymentStatus}
            </p>
          </div>
        </div>
      </section>

      {/* ----------------------- Internal note and history -------------------- */}
      <section className="admin__split grid gap-4">
        <div className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'ՆԵՐՔԻՆ ՆՇՈՒՄ' : 'Internal note'}</h2>
          </div>
          <div className="chart-card__body grid gap-3">
            <textarea
              className="textarea"
              rows={3}
              defaultValue={order.internalNote ?? ''}
              onBlur={(event) => {
                if (event.target.value !== (order.internalNote ?? '')) saveNote.mutate(event.target.value)
              }}
              placeholder={isHy ? 'Տեսանելի է միայն աշխատակազմին' : 'Visible to staff only'}
            />
          </div>
        </div>

        <div className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'ՊԱՏՄՈՒԹՅՈՒՆ' : 'History'}</h2>
          </div>
          <div className="chart-card__body">
            <ol className="activity">
              {history.map((entry, index) => (
                <li key={index} className="activity__row">
                  <span className="activity__mark">
                    <IconCheck size={13} />
                  </span>
                  <span>
                    <span className="block text-step--1">
                      {entry.previousStatus ? statusLabel(entry.previousStatus, locale) + ' → ' : ''}
                      {statusLabel(entry.newStatus, locale)}
                    </span>
                    {entry.note && <span className="meta">{entry.note}</span>}
                  </span>
                  <span className="meta text-right">
                    {formatDateTime(entry.at, locale)}
                    <span className="block">{entry.actor}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>
    </>
  )
}
