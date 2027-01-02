import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, api } from '../../lib/api'
import Originals, { type OriginalFile } from '../../components/admin/Originals'
import { exportStatus, formatLabel, formatNotice, saveExport, sideLabel } from '../../lib/exportFile'
import { deliveryLabel, paymentLabel } from '../../lib/adminLabels'
import { useI18n } from '../../lib/i18n'
import { formatBytes, formatDateTime, formatPhone, formatPrice } from '../../lib/format'
import { toast } from '../../store/toast'
import type { ExportJobView, OrderStatus } from '../../lib/types'
import { ErrorState, LoadingState } from '../../components/ui/Feedback'
import { StatusPill, statusLabel } from '../../components/account/OrderStatus'
import FileChecks from '../../components/admin/FileChecks'
import PrintCenter from '../../components/admin/PrintCenter'
import PrintSheet from '../../components/admin/PrintSheet'
import CourierSheet, { addressOf } from '../../components/admin/CourierSheet'
import { confirmDialog } from '../../store/confirm'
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
    cashReceivedAt?: string
    cashReceivedBy?: string
  }
  items: Array<{
    id: string
    snapshot: { productName: string; productNameHy?: string; color: string; colorHy?: string; colorHex: string; size: string; sku: string; image?: string }
    quantity: number
    unitPrice: number
    lineTotal: number
    printConfiguration: { front: boolean; back: boolean }
    premiumPrint: boolean
    customized: boolean
    design: {
      name: string
      dpi: number
      originals: OriginalFile[]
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
  SHIPPED: ['DELIVERED', 'CANCELLED'],
}

/** Notes the shop writes by itself; what a person wrote stays as it is. */
const NOTE_HY: Record<string, string> = { 'The parcel came back': 'Ծանրոցը հետ եկավ', 'Order placed': 'Պատվերն ընդունվեց', 'Cancelled by customer': 'Հաճախորդը չեղարկեց' }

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
    { title: query.data?.order.orderNumber ?? 'Order', crumbs: ['Dashboard', 'Orders', query.data?.order.orderNumber ?? ''] },
    [query.data?.order.orderNumber],
  )

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin'] })

  const changeStatus = useMutation({
    mutationFn: (status: OrderStatus) => api.patch('/admin/orders/' + id + '/status', { status, note: note || (status === 'CANCELLED' && query.data?.order.status === 'SHIPPED' ? 'The parcel came back' : undefined) }),
    onSuccess: () => {
      setNote('')
      void invalidate()
      toast.success(isHy ? 'Կարգավիճակը թարմացվեց' : 'Status updated')
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : isHy ? 'Չհաջողվեց։ Նորից փորձիր։' : 'Could not update the status.')
      // Someone may have moved it in another window: show it as it is now.
      void invalidate()
    },
  })

  const markCash = useMutation({
    mutationFn: (received: boolean) => api.patch('/admin/orders/' + id + '/cash', { received }),
    onSuccess: (_, received) => {
      void invalidate()
      toast.success(received ? (isHy ? 'Նշված է՝ կանխիկն ստացվել է' : 'Marked: cash received') : isHy ? 'Նշումը հանված է' : 'The mark is removed')
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not save.'),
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
  const address = addressOf(order.delivery, isHy)
  const cash = order.paymentProvider === 'CASH'
  const paid = order.paymentStatus === 'PAID'
  const total = formatPrice(order.totals.total, locale)

  const pickup = order.delivery.method === 'PICKUP'
  const sent = order.status === 'SHIPPED'
  const next = (NEXT_STATUS[order.status] ?? []).map((status) => (pickup && status === 'SHIPPED' ? 'DELIVERED' : status))
  const nextLabel = (status: OrderStatus) =>
    sent && status === 'CANCELLED'
      ? isHy ? 'Հետ եկավ, չստացան' : 'Came back'
      : pickup && status === 'DELIVERED' ? (isHy ? 'Վերցրին' : 'Picked up') : statusLabel(status, locale)

  const move = async (status: OrderStatus) => {
    if (sent && status === 'CANCELLED') {
      const sure = await confirmDialog({
        title: isHy ? order.orderNumber + ' պատվերը հետ եկա՞վ' : 'Did ' + order.orderNumber + ' come back?',
        message:
          (isHy
            ? 'Պատվերը կդառնա չեղարկված։ Տպագրված հագուստը կհանվի պահեստից, մաքուրը կվերադառնա վաճառքի։ Այս քայլը հետ բերել չի լինի։'
            : 'The order becomes cancelled. Printed garments leave the stock, plain ones go back on sale. This cannot be undone.') +
          (cash && paid ? (isHy ? ' Կանխիկն ստացված է՝ ' + total + '. չմոռանաս վերադարձնել հաճախորդին։' : ' The cash was received (' + total + '): remember to give it back.') : ''),
        confirmLabel: isHy ? 'Այո, հետ եկավ' : 'Yes, it came back',
        cancelLabel: isHy ? 'Ոչ, թողնել' : 'No, keep it',
        danger: true,
      })
      if (sure) changeStatus.mutate(status)
      return
    }
    if (status === 'CANCELLED') {
      const sure = await confirmDialog({
        title: isHy ? 'Չեղարկե՞լ ' + order.orderNumber + ' պատվերը' : 'Cancel order ' + order.orderNumber + '?',
        message:
          (isHy ? 'Հետ բերել հնարավոր չի լինի։' : 'This cannot be undone.') +
          (cash && paid ? (isHy ? ' Կանխիկն ստացված է՝ ' + total + '. չմոռանաս վերադարձնել հաճախորդին։' : ' The cash was received (' + total + '): remember to give it back.') : ''),
        confirmLabel: isHy ? 'Չեղարկել պատվերը' : 'Cancel the order',
        cancelLabel: isHy ? 'Ոչ, թողնել' : 'No, keep it',
        danger: true,
      })
      if (!sure) return
    }
    if (status === 'SHIPPED' || status === 'DELIVERED') {
      const sure = await confirmDialog({
        title:
          status === 'SHIPPED'
            ? isHy ? order.orderNumber + ' պատվերն ուղարկվե՞լ է' : 'Has ' + order.orderNumber + ' been sent?'
            : isHy ? 'Հաճախորդն ստացե՞լ է ' + order.orderNumber + ' պատվերը' : 'Has the customer received ' + order.orderNumber + '?',
        message:
          (status === 'SHIPPED'
            ? isHy ? 'Հաճախորդն իր էջում կտեսնի, որ պատվերը ճանապարհին է։' : 'The customer will see that the order is on its way.'
            : isHy ? 'Ապրանքը կհանվի պահեստից։' : 'The garments leave the stock.') +
          (isHy ? ' Այս քայլը հետ բերել չի լինի։' : ' This step cannot be taken back.'),
        confirmLabel: status === 'SHIPPED' ? (isHy ? 'Այո, ուղարկված է' : 'Yes, it is sent') : isHy ? 'Այո, ստացել է' : 'Yes, received',
        cancelLabel: isHy ? 'Ոչ, դեռ ոչ' : 'No, not yet',
      })
      if (!sure) return
    }
    changeStatus.mutate(status)
  }

  const unmarkCash = async () => {
    const sure = await confirmDialog({
      title: isHy ? 'Հանե՞լ նշումը' : 'Remove the mark?',
      message: isHy ? 'Պատվերը նորից կերևա որպես չվճարված։' : 'The order will show as not paid again.',
      confirmLabel: isHy ? 'Հանել նշումը' : 'Remove the mark',
      cancelLabel: isHy ? 'Ոչ, թողնել' : 'No, keep it',
    })
    if (sure) markCash.mutate(false)
  }

  const nameOf = (item: AdminOrderDetail['items'][number]) => (isHy && item.snapshot.productNameHy) || item.snapshot.productName
  const colorOf = (item: AdminOrderDetail['items'][number]) => (isHy && item.snapshot.colorHy) || item.snapshot.color
  const lineTitle = (item: AdminOrderDetail['items'][number], index: number) =>
    order.orderNumber + ' · ' + (index + 1) + '. ' + nameOf(item) + ' · ' + colorOf(item) + ' · ' + item.snapshot.size + ' · × ' + item.quantity

  /** Streams a finished production file through the authorized admin endpoint. */
  const download = async (job: ExportJobView) => {
    try {
      const line = items.findIndex((item) => item.id === job.itemId)
      const base = line < 0 ? order.orderNumber : order.orderNumber + '-' + (line + 1) + '-' + items[line].snapshot.size
      await saveExport('/admin/production/exports/' + job.id + '/download', base, job.side, job.requestedFormat)
      // The file was made anew, so its checks may read differently now.
      void invalidate()
    } catch (error) {
      toast.error((isHy ? 'Ներբեռնումը ձախողվեց։ ' : '') + (error as Error).message)
    }
  }

  return (
    <>
      <Link to="/admin/orders" className="link meta inline-flex w-fit items-center gap-2">
        <IconArrowLeft size={14} />
        {isHy ? 'Պատվերներ' : 'Orders'}
      </Link>

      <div className="flex flex-wrap items-center gap-3">
        <StatusPill status={order.status} locale={locale} />
        <span className="meta">{formatDateTime(order.createdAt, locale)}</span>
        <Link to={'/track/' + order.trackingToken} className="link meta" target="_blank" rel="noreferrer">
          {isHy ? 'Հետևման էջ' : 'Tracking page'}
        </Link>
      </div>

      {/* ------------------------- Status transitions ------------------------- */}
      <section className="chart-card">
        <div className="chart-card__head">
          <h2 className="chart-card__title">{isHy ? 'Կարգավիճակ' : 'Status'}</h2>
        </div>
        <div className="chart-card__body grid gap-3">
          <div className="flex flex-wrap gap-2">
            {next.map((status) => (
              <button
                key={status}
                type="button"
                className={
                  status === 'CANCELLED'
                    ? 'btn btn--danger btn--sm'
                    : // Going back to the press is not the way forward, and must not look like it.
                      order.status === 'QUALITY_CHECK' && status === 'PRINTING'
                      ? 'btn btn--ghost btn--sm'
                      : 'btn btn--primary btn--sm'
                }
                onClick={() => void move(status)}
                disabled={changeStatus.isPending}
              >
                {nextLabel(status)}
              </button>
            ))}
            {next.length === 0 && (
              <p className="meta">{isHy ? 'Այլևս փոփոխություն հնարավոր չէ' : 'No further transitions'}</p>
            )}
          </div>
          <input
            className="input"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={isHy ? 'Նշում այս փոփոխության համար (ըստ ցանկության)' : 'Note for this change (optional)'}
          />
          {cash && (paid || order.status !== 'CANCELLED') && (
            <div className="cash" data-testid="cash">
              <span>
                {paid
                  ? (isHy ? 'Կանխիկն ստացված է՝ ' : 'Cash received: ') + total
                  : (isHy ? 'Կանխիկ՝ ' : 'Cash: ') + total + (isHy ? ', դեռ ստացված չէ' : ', not received yet')}
                {paid && order.cashReceivedAt && (
                  <span className="meta block">
                    {formatDateTime(order.cashReceivedAt, locale)} · {order.cashReceivedBy}
                  </span>
                )}
              </span>
              {paid ? (
                <button type="button" className="btn btn--ghost btn--sm" disabled={markCash.isPending} onClick={() => void unmarkCash()}>
                  {isHy ? 'Հանել նշումը' : 'Remove the mark'}
                </button>
              ) : (
                <button type="button" className={'btn btn--sm ' + (order.status === 'DELIVERED' ? 'btn--primary' : 'btn--ghost')} disabled={markCash.isPending} onClick={() => markCash.mutate(true)}>
                  {isHy ? 'Գումարն ստացա' : 'Cash received'}
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* -------------------------- Items and designs ------------------------- */}
      <section className="chart-card">
        <div className="chart-card__head">
          <h2 className="chart-card__title">{isHy ? 'Ապրանքներ' : 'Items'}</h2>
          <span className="meta numeric">{items.length}</span>
        </div>
        <div className="chart-card__body grid grid-cols-[minmax(0,1fr)] gap-4">
          {items.map((item, index) => (
            <div key={item.id} className="grid min-w-0 gap-3">
            <article className="cart-line min-w-0">
              <span className="cart-line__media">
                {(item.design?.preview?.front ?? item.snapshot.image) && (
                  <img src={item.design?.preview?.front ?? item.snapshot.image} alt="" loading="lazy" />
                )}
              </span>
              <div className="cart-line__body min-w-0">
                <h3 className="cart-line__name">
                  {index + 1}. {nameOf(item)}
                </h3>
                <p className="cart-line__spec">
                  <span className="swatch pointer-events-none" style={{ background: item.snapshot.colorHex }} aria-hidden="true" />
                  {colorOf(item)}
                  <span className="slash">·</span>
                  {item.snapshot.size}
                  <span className="slash">·</span>
                  {item.snapshot.sku}
                  <span className="slash">·</span>× {item.quantity}
                </p>

                {item.design ? (
                  <dl className="row-card__meta">
                    <div>
                      <dt>{isHy ? 'Դիզայն' : 'Design'}</dt>
                      <dd>{/ — custom( \(\d+\))?$/.test(item.design.name) ? (isHy ? 'Առանց անվան' : 'Without a name') : item.design.name}</dd>
                    </div>
                    <div>
                      <dt>DPI</dt>
                      <dd>{item.design.dpi}</dd>
                    </div>
                    <div>
                      <dt>{isHy ? 'Դիմացը' : 'Front'}</dt>
                      <dd>
                        {item.design.printConfiguration.front
                          ? item.design.frontObjects + (isHy ? ' տարր' : ' objects')
                          : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt>{isHy ? 'Հետևը' : 'Back'}</dt>
                      <dd>
                        {item.design.printConfiguration.back
                          ? item.design.backObjects + (isHy ? ' տարր' : ' objects')
                          : '—'}
                      </dd>
                    </div>
                    {Object.entries(item.design.printAreas).map(([side, area]) => (
                      <div key={side}>
                        <dt>{isHy ? (side === 'BACK' ? 'Հետևի չափը' : 'Դիմացի չափը') : side === 'BACK' ? 'Back size' : 'Front size'}</dt>
                        <dd>
                          {Math.round(area.widthMm) / 10} × {Math.round(area.heightMm) / 10} {isHy ? 'սմ' : 'cm'}
                        </dd>
                      </div>
                    ))}
                    {item.design.fonts.length > 0 && (
                      <div>
                        <dt>{isHy ? 'Տառատեսակ' : 'Fonts'}</dt>
                        <dd>{item.design.fonts.join(', ')}</dd>
                      </div>
                    )}
                  </dl>
                ) : (
                  <p className="meta">{isHy ? 'Առանց դիզայնի' : 'Ready-made, no design'}</p>
                )}

                {item.design && <Originals files={item.design.originals} base={order.orderNumber} />}

                <p className="price">{formatPrice(item.lineTotal, locale)}</p>
              </div>
            </article>
            {item.design && <PrintSheet itemId={item.id} title={lineTitle(item, index)} />}
            </div>
          ))}
        </div>
      </section>

      {items.some((item) => item.design) && <PrintCenter orderId={order.id} />}

      {/* Whole-side files of orders from before the print centre. */}
      {exports.length > 0 && (
        <section className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'Հին ձևի ֆայլեր (ամբողջ կողմը մեկ ֆայլով)' : 'Old files (a whole side in one)'}</h2>
            <span className="meta">
              {exports.filter((job) => job.status === 'COMPLETED').length} / {exports.length} {isHy ? 'Պատրաստ' : 'Ready'}
            </span>
          </div>
          <div className="chart-card__body">
            {items.flatMap((item, index) =>
              (['FRONT', 'BACK'] as const).map((side) => {
              const sideJobs = exports.filter((job) => job.side === side && job.itemId === item.id)
              if (sideJobs.length === 0) return null

              return (
                <div key={item.id + side} className="mb-5 last:mb-0">
                  <p className="kpi__label mb-2">
                    {index + 1}. {nameOf(item)} · {colorOf(item)} · {item.snapshot.size} · × {item.quantity} — {sideLabel(side, isHy)}
                  </p>
                  <div className="exports">
                    {sideJobs.map((job) => (
                      <div key={job.id} className="export-row">
                        <span className="export-row__format">{formatLabel(job.requestedFormat)}</span>

                        <span className="export-row__meta">
                          {job.status === 'COMPLETED' ? (
                            <>
                              {job.widthPx} × {job.heightPx} px
                              <span className="slash">·</span>
                              {job.dpi} DPI
                              {job.fileSize ? (
                                <>
                                  <span className="slash">·</span>
                                  {formatBytes(job.fileSize)}
                                </>
                              ) : null}
                            </>
                          ) : job.status === 'FAILED' ? (
                            (job.error ?? 'Failed')
                          ) : (
                            (isHy ? 'Գեներացվում է...' : 'Generating...')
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
                          {exportStatus(job.status, isHy)}
                        </span>

                        {job.status === 'COMPLETED' && (
                          <button type="button" className="btn btn--ghost btn--sm" onClick={() => void download(job)}>
                            <IconDownload size={14} />
                            {isHy ? 'Ներբեռնել' : 'Download'}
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
                            {isHy ? 'Կրկին' : 'Retry'}
                          </button>
                        )}

                        {/* The true format is stated whenever it differs from the request. */}
                        {job.formatNotice && (
                          <span className="export-row__notice">
                            <IconAlert size={13} />
                            {formatNotice(job, isHy)}
                          </span>
                        )}

                        {job.validation && <FileChecks validation={job.validation} />}
                      </div>
                    ))}
                  </div>
                </div>
              )
            }),
            )}
          </div>
        </section>
      )}

      {/* ------------------------- Customer and totals ------------------------ */}
      <section className="admin__split grid gap-4">
        <div className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'Հաճախորդ' : 'Customer'}</h2>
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
              {deliveryLabel(String(order.delivery.method), isHy)}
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
            <h2 className="chart-card__title">{isHy ? 'Գումար' : 'Totals'}</h2>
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
                <span>{isHy ? 'Ընդամենը' : 'Total'}</span>
                <span>{formatPrice(order.totals.total, locale)}</span>
              </div>
            </div>
            <p className="meta mt-3">
              {paymentLabel(order, isHy)}
            </p>
          </div>
        </div>
      </section>

      <section className="chart-card">
        <div className="chart-card__head">
          <h2 className="chart-card__title">{isHy ? 'Թերթիկ առաքիչի համար' : 'Paper for the courier'}</h2>
        </div>
        <div className="chart-card__body">
          <CourierSheet order={order} items={items} />
        </div>
      </section>

      {/* ----------------------- Internal note and history -------------------- */}
      <section className="admin__split grid gap-4">
        <div className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'Ներքին նշում' : 'Internal note'}</h2>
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
            <h2 className="chart-card__title">{isHy ? 'Պատմություն' : 'History'}</h2>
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
                    {entry.note && <span className="meta">{isHy ? (NOTE_HY[entry.note] ?? entry.note) : entry.note}</span>}
                  </span>
                  <span className="meta text-right">
                    {formatDateTime(entry.at, locale)}
                    <span className="block">{isHy && entry.actor === 'customer' ? 'Հաճախորդ' : entry.actor}</span>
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
