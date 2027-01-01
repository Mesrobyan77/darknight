import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'

import { ApiError, api } from '../lib/api'
import { useContent } from '../lib/content'
import { useI18n } from '../lib/i18n'
import { myOrders } from '../lib/myOrders'
import { formatDateTime, formatPrice } from '../lib/format'
import type { OrderStatus, TrackingStep } from '../lib/types'
import { ErrorState, LoadingState, Seo } from '../components/ui/Feedback'
import { IconCheck, IconSearch } from '../components/ui/Icons'

interface TrackResponse {
  order: {
    orderNumber: string
    status: OrderStatus
    createdAt: string
    itemCount: number
    total: number
    cancelled: boolean
    delivery: { method: string; city?: string }
    customerFirstName: string
  }
  steps: TrackingStep[]
  items: Array<{ name: string; nameHy: string; color: string; colorHy: string; size: string; quantity: number; image?: string }>
}

export default function Track() {
  const { token } = useParams()
  const navigate = useNavigate()
  const { t, locale, isHy, pick } = useI18n()
  const contact = useContent().content?.contact
  const [input, setInput] = useState('')
  const [missing, setMissing] = useState(false)

  const query = useQuery({
    queryKey: ['track', token],
    queryFn: () => api.get<TrackResponse>('/track/' + token),
    enabled: Boolean(token),
    // Production status moves while the customer is watching.
    refetchInterval: 60_000,
  })

  if (!token) {
    return (
      <div className="shell section">
        <Seo title={t('order.trackTitle')} noindex path="/track" />
        <div className="auth">
          <h1 className="auth__title" lang={locale}>
            {t('order.trackTitle')}
          </h1>
          <Mine />
          <Lookup />
          <p className="lede text-center">
            {isHy ? 'Կամ տեղադրիր հետևման հղումը։' : 'Or paste your tracking link.'}
          </p>
          <form
            data-testid="track-code"
            className="field"
            onSubmit={(event) => {
              event.preventDefault()
              const value = input.trim()
              if (!value) {
                setMissing(true)
                event.currentTarget.querySelector('input')?.focus()
                return
              }
              // Accept either the raw token or the full link the customer was given.
              const parsed = value.includes('/track/') ? value.split('/track/').pop()! : value
              navigate('/track/' + encodeURIComponent(parsed))
            }}
          >
            <input
              className="input"
              value={input}
              onChange={(e) => {
                setInput(e.target.value)
                setMissing(false)
              }}
              aria-invalid={missing}
              placeholder={isHy ? 'Հետևման կոդ' : 'Tracking code'}
              aria-label={isHy ? 'Հետևման կոդ' : 'Tracking code'}
            />
            {missing && (
              <span className="field__error" role="alert">
                {isHy ? 'Նախ տեղադրիր հղումը կամ կոդը։' : 'Enter the link or the code first.'}
              </span>
            )}
            <button type="submit" className="btn btn--primary btn--lg btn--block mt-3">
              <IconSearch size={16} />
              {t('order.track')}
            </button>
          </form>
        </div>
      </div>
    )
  }

  if (query.isLoading) return <LoadingState />
  if (query.isError) {
    return (
      <div className="shell section">
        <div className="notice notice--error" role="status">
          <p>
            {isHy
              ? 'Այս հղումով պատվեր չգտնվեց։ Փնտրիր համարով ու հեռախոսով։'
              : 'We could not find an order with this link. Look it up by number and phone.'}
          </p>
          <Link to="/track" className="link">{isHy ? 'Փնտրել' : 'Look it up'}</Link>
        </div>
      </div>
    )
  }

  const { order, steps, items } = query.data!

  return (
    <div className="shell shop-page">
      <Seo title={t('order.trackTitle') + ' — ' + order.orderNumber} noindex />

      <div className="track">
        <header className="border-b border-line pb-5">
          <p className="eyebrow mb-2">{t('order.trackTitle')}</p>
          <h1 className="commerce__title" lang={locale}>
            {order.orderNumber}
          </h1>
          <p className="meta mt-3">
            {formatDateTime(order.createdAt, locale)}
            <span className="slash">·</span>
            {order.itemCount} {isHy ? 'ապրանք' : 'items'}
            <span className="slash">·</span>
            {formatPrice(order.total, locale)}
          </p>
        </header>

        {order.cancelled ? (
          <div className="notice notice--error mt-6" role="status">
            <p>{t('order.cancelled')}</p>
          </div>
        ) : (
          <ol className="track__steps">
            {steps.map((step, index) => (
              <motion.li
                key={step.status}
                className="track__step"
                data-reached={step.reached}
                data-current={step.current}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.06, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              >
                <span className="track__marker">
                  {step.reached ? <IconCheck size={15} /> : String(index + 1).padStart(2, '0')}
                </span>
                <span>
                  <span className="track__label">{isHy ? step.labelHy : step.label}</span>
                  {step.at && <span className="track__time block">{formatDateTime(step.at, locale)}</span>}
                </span>
              </motion.li>
            ))}
          </ol>
        )}

        <section className="mt-8">
          <h2 className="panel-title mb-4">{isHy ? 'Ապրանքներ' : 'Items'}</h2>
          <ul className="grid gap-3">
            {items.map((item, index) => (
              <li key={index} className="flex items-center gap-3">
                <span className="cart-line__media h-16 w-14 flex-none">
                  {item.image && <img src={item.image} alt="" loading="lazy" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{pick(item, 'name')}</span>
                  <span className="meta">
                    {pick(item, 'color')} / {item.size} × {item.quantity}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/shop" className="btn btn--ghost">
            {t('cart.continueShopping')}
          </Link>
          {contact?.phone && (
            <a href={'tel:' + contact.phone.replace(/\s/g, '')} className="btn btn--quiet">
              {isHy ? 'Զանգել մեզ' : 'Call us'}
            </a>
          )}
        </div>
      </div>
    </div>
  )
}

function Mine() {
  const { isHy } = useI18n()
  const orders = myOrders()
  if (orders.length === 0) return null
  return (
    <div className="grid gap-2" data-testid="my-orders">
      <p className="field__label">{isHy ? 'Այս սարքից արած պատվերները' : 'Ordered from this device'}</p>
      {orders.map((order) => (
        <Link key={order.token} to={'/track/' + order.token} className="btn btn--ghost btn--block">
          {order.number}
        </Link>
      ))}
    </div>
  )
}

function Lookup() {
  const { isHy } = useI18n()
  const navigate = useNavigate()
  const [orderNumber, setOrderNumber] = useState('')
  const [phone, setPhone] = useState('')
  const [missing, setMissing] = useState(false)
  const find = useMutation({
    mutationFn: () => api.post<{ token: string }>('/track/lookup', { orderNumber, phone }),
    onSuccess: ({ token }) => navigate('/track/' + token),
  })
  const failed = find.error instanceof ApiError && find.error.code === 'RATE_LIMITED'

  return (
    <form
      className="grid gap-3"
      data-testid="track-lookup"
      onSubmit={(event) => {
        event.preventDefault()
        const empty = orderNumber.trim().length < 3 || phone.trim().length < 6
        setMissing(empty)
        if (!empty) find.mutate()
      }}
      noValidate
    >
      <input className="input" value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} required minLength={3}
        placeholder={isHy ? 'Պատվերի համարը (HG-...)' : 'Order number (HG-...)'} aria-label={isHy ? 'Պատվերի համարը' : 'Order number'} />
      <input className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required minLength={6}
        placeholder={isHy ? 'Քո հեռախոսահամարը' : 'Your phone number'} aria-label={isHy ? 'Հեռախոսահամար' : 'Phone number'} />
      {missing && (
        <span className="field__error" role="alert">
          {isHy ? 'Գրիր և՛ պատվերի համարը, և՛ հեռախոսահամարը։' : 'Enter both the order number and the phone number.'}
        </span>
      )}
      {!missing && find.isError && (
        <span className="field__error" role="alert">
          {failed
            ? isHy ? 'Շատ փորձեր եղան։ Մի քանի րոպեից նորից փորձիր։' : 'Too many tries. Please wait a few minutes.'
            : isHy ? 'Այս համարով ու հեռախոսով պատվեր չկա։ Ստուգիր երկուսն էլ։' : 'No order with this number and phone. Check both.'}
        </span>
      )}
      <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={find.isPending}>
        {isHy ? 'Գտնել պատվերը' : 'Find my order'}
      </button>
    </form>
  )
}
