import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useQuery } from '@tanstack/react-query'

import { api } from '../lib/api'
import { formatPrice } from '../lib/format'

import { useI18n } from '../lib/i18n'
import { rememberOrder } from '../lib/myOrders'
import { toast } from '../store/toast'
import Burst from '../components/ui/Burst'
import { Seo } from '../components/ui/Feedback'
import { IconArrowRight, IconCheck } from '../components/ui/Icons'

export default function OrderComplete() {
  const [params] = useSearchParams()
  const { t, locale, isHy } = useI18n()

  const orderNumber = params.get('order')
  const token = params.get('token')

  useEffect(() => {
    if (orderNumber && token) rememberOrder({ number: orderNumber, token })
  }, [orderNumber, token])

  const order = useQuery({
    queryKey: ['track', token],
    queryFn: () => api.get<{ order: { itemCount: number; total: number } }>('/track/' + token),
    enabled: Boolean(token),
  }).data?.order

  const link = token ? window.location.origin + '/track/' + token : ''
  const copy = () =>
    navigator.clipboard.writeText(link).then(
      () => toast.success(isHy ? 'Հղումը պատճենվեց' : 'Link copied'),
      () => toast.error(isHy ? 'Չստացվեց։ Սեղմած պահիր հղման վրա և պատճենիր։' : 'Could not copy. Press and hold the link.'),
    )

  return (
    <div className="shell">
      <Seo title={t('order.thanks')} noindex path="/checkout/complete" />

      <div className="confirm">
        <motion.div
          className="justify-self-center relative"
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', damping: 14, stiffness: 220 }}
        >
          <Burst />
          <span className="confirm__mark">
            <IconCheck size={28} />
          </span>
        </motion.div>

        <h1 className="commerce__title" lang={locale}>
          {t('order.thanks')}
        </h1>

        {orderNumber && (
          <div>
            <p className="eyebrow mb-2">{t('order.number')}</p>
            <p className="confirm__number">{orderNumber}</p>
            {order && (
              <p className="meta mt-2" data-testid="confirm-sum">
                {order.itemCount} {isHy ? 'ապրանք' : order.itemCount === 1 ? 'item' : 'items'}
                <span className="slash">·</span>
                {formatPrice(order.total, locale)}
              </p>
            )}
          </div>
        )}

        <p className="lede mx-auto text-center">
          {isHy
            ? 'Կզանգենք՝ պատվերը հաստատելու համար։ Տպագրությունը սկսվում է հաստատումից հետո։'
            : 'We will call to confirm. Printing starts once the order is confirmed.'}
        </p>

        <div className="flex flex-wrap justify-center gap-3">
          {token && (
            <Link to={'/track/' + token} className="btn btn--primary btn--lg">
              {t('order.track')}
              <IconArrowRight size={17} />
            </Link>
          )}
          <Link to="/shop" className="btn btn--ghost btn--lg">
            {t('cart.continueShopping')}
          </Link>
        </div>

        {token && (
          <div className="grid justify-items-center gap-2" data-testid="track-link">
            <p className="meta text-center">
              {isHy
                ? 'Պահպանիր այս հղումը, կամ հիշիր պատվերի համարը. համարով ու հեռախոսով էլ կգտնես։'
                : 'Keep this link, or remember the order number: it finds the order together with your phone.'}
            </p>
            <a className="link meta break-all text-center" href={link}>{link}</a>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => void copy()}>
              {isHy ? 'Պատճենել հղումը' : 'Copy the link'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
