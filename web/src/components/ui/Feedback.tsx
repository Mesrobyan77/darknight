import { BRAND } from '../../lib/brand'
import { AnimatePresence, motion } from 'framer-motion'
import type { ReactNode } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'

import { useI18n } from '../../lib/i18n'
import { ApiError } from '../../lib/api'
import { useToastStore } from '../../store/toast'
import { IconAlert, IconCheck, IconClose, IconInfo } from './Icons'

/* --------------------------------- Toasts --------------------------------- */

export function Toaster() {
  const toasts = useToastStore((s) => s.toasts)
  const dismiss = useToastStore((s) => s.dismiss)
  const { t } = useI18n()

  return (
    <div className="toasts" role="status" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((item) => (
          <motion.div
            key={item.id}
            className={'toast toast--' + item.kind}
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.15 } }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            layout
          >
            {item.kind === 'error' ? (
              <IconAlert size={18} />
            ) : item.kind === 'success' ? (
              <IconCheck size={18} />
            ) : (
              <IconInfo size={18} />
            )}
            <span>{item.message}</span>
            {item.action && (
              <button
                type="button"
                className="btn btn--quiet btn--sm"
                onClick={() => {
                  item.action?.run()
                  dismiss(item.id)
                }}
              >
                {item.action.label}
              </button>
            )}
            <button
              type="button"
              className="toast__close"
              onClick={() => dismiss(item.id)}
              aria-label={t('common.close')}
            >
              <IconClose size={16} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

/* ------------------------------- Page states ------------------------------- */

export function LoadingState({ label }: { label?: string }) {
  const { t } = useI18n()
  return (
    <div className="state" role="status" aria-live="polite">
      <div className="skeleton" style={{ width: 120, height: 6 }} />
      <p className="meta">{label ?? t('common.loading')}</p>
    </div>
  )
}

/**
 * Error state with a real explanation and a retry.
 *
 * Retry is offered only when it could plausibly help; a 404 gets an explanation instead
 * of a button that will fail again.
 */
export function ErrorState({
  error,
  onRetry,
  title,
}: {
  error: unknown
  onRetry?: () => void
  title?: string
}) {
  const { t } = useI18n()
  const apiError = error instanceof ApiError ? error : null
  const message = apiError?.message ?? (error instanceof Error ? error.message : t('common.somethingWrong'))
  const canRetry = Boolean(onRetry) && (apiError === null || apiError.retryable)

  return (
    <div className="state state--error" role="alert">
      <IconAlert size={28} />
      <h2 className="state__title">{title ?? t('common.error')}</h2>
      <p className="state__body">{message}</p>
      {canRetry && (
        <button type="button" className="btn btn--ghost" onClick={onRetry}>
          {t('common.retry')}
        </button>
      )}
    </div>
  )
}

/** An old link to a garment the shop has stopped selling: say so, and show the way on. */
export function GoneState({ to }: { to: '/shop' | '/studio' }) {
  const { isHy } = useI18n()
  return (
    <EmptyState
      title={isHy ? 'Այս հագուստն այլևս չկա' : 'This garment is no longer on sale'}
      body={isHy ? 'Ընտրիր ուրիշը՝ մեր հիմիկվա հագուստից։' : 'Pick another from what we have now.'}
      action={<Link to={to} className="btn btn--primary">{isHy ? 'Ընտրել հագուստ' : 'Pick a garment'}</Link>}
    />
  )
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string
  body?: string
  action?: ReactNode
}) {
  return (
    <div className="state">
      <h2 className="state__title">{title}</h2>
      {body && <p className="state__body">{body}</p>}
      {action}
    </div>
  )
}

/* ----------------------------------- SEO ----------------------------------- */

export interface SeoProps {
  title: string
  description?: string
  image?: string
  /** Canonical path, without the origin. */
  path?: string
  noindex?: boolean
  /** JSON-LD structured data emitted alongside the meta tags. */
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>
}

export function Seo({ title, description, image, path, noindex, jsonLd }: SeoProps) {
  const fullTitle = title.includes(BRAND) ? title : title + ' — ' + BRAND
  const canonical = path ? window.location.origin + path : undefined

  return (
    <Helmet>
      <title>{fullTitle}</title>
      {description && <meta name="description" content={description} />}
      {canonical && <link rel="canonical" href={canonical} />}
      {noindex && <meta name="robots" content="noindex, nofollow" />}

      <meta property="og:title" content={fullTitle} />
      {description && <meta property="og:description" content={description} />}
      {image && <meta property="og:image" content={image} />}
      {canonical && <meta property="og:url" content={canonical} />}
      <meta name="twitter:card" content={image ? 'summary_large_image' : 'summary'} />

      {jsonLd && <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>}
    </Helmet>
  )
}
