import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { formatPrice } from '../lib/format'
import { useAuthStore } from '../store/auth'
import { toast } from '../store/toast'
import type {
  CartResponse,
  DeliveryMethod,
  DeliveryOption,
  PaymentMethodOption,
  PaymentProviderName,
} from '../lib/types'
import { EmptyState, ErrorState, LoadingState, Seo } from '../components/ui/Feedback'
import { IconAlert, IconArrowLeft } from '../components/ui/Icons'

const YEREVAN = 'Երևան'
const REGIONS = [
  'Արագածոտն',
  'Արարատ',
  'Արմավիր',
  'Գեղարքունիք',
  'Լոռի',
  'Կոտայք',
  'Շիրակ',
  'Սյունիք',
  'Վայոց ձոր',
  'Տավուշ',
]

const REGIONS_EN = ['Aragatsotn', 'Ararat', 'Armavir', 'Gegharkunik', 'Lori', 'Kotayk', 'Shirak', 'Syunik', 'Vayots Dzor', 'Tavush']

interface FormState {
  firstName: string
  lastName: string
  phone: string
  email: string
  method: DeliveryMethod
  region: string
  city: string
  district: string
  street: string
  building: string
  apartment: string
  instructions: string
  provider: PaymentProviderName
  customerNote: string
}

/** Mirrors the server's Armenian phone rule so the customer is told before submitting. */
function isValidArmenianPhone(value: string): boolean {
  const digits = value.replace(/[\s\-()]/g, '')
  return /^(\+374|00374|0)?[1-9]\d{7}$/.test(digits)
}

/** As much as the server takes. A longer text is refused there without naming the field. */
const MOST: Partial<Record<keyof FormState, number>> = { firstName: 80, lastName: 80, city: 120, district: 120, street: 200, building: 40, apartment: 40, instructions: 500, customerNote: 1000 }

/** What was typed, kept in the page's memory only: a look back at the bag must not cost it. */
let typed: { by?: string; form: FormState } | null = null

export default function Checkout() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { t, locale, isHy, pick } = useI18n()
  const user = useAuthStore((s) => s.user)

  const [form, setForm] = useState<FormState>(() => typed?.by === user?.id && typed ? typed.form : {
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    method: 'YEREVAN',
    region: YEREVAN,
    city: isHy ? YEREVAN : 'Yerevan',
    district: '',
    street: '',
    building: '',
    apartment: '',
    instructions: '',
    provider: 'CASH',
    customerNote: '',
  })
  useEffect(() => {
    typed = { by: user?.id, form }
  }, [form, user?.id])
  const [touched, setTouched] = useState<Record<string, boolean>>({})

  // Prefill from the signed-in profile so returning customers barely type.
  useEffect(() => {
    if (!user) return
    setForm((prev) => ({
      ...prev,
      firstName: prev.firstName || user.firstName,
      lastName: prev.lastName || user.lastName,
      email: prev.email || user.email,
      phone: prev.phone || user.phone || '',
    }))
  }, [user])

  const cart = useQuery({
    queryKey: ['cart', form.method],
    queryFn: () => api.get<CartResponse>('/cart?delivery=' + form.method),
  })

  const delivery = useQuery({
    queryKey: ['delivery-options'],
    queryFn: () => api.get<{ methods: DeliveryOption[] }>('/settings/delivery'),
  })

  const payments = useQuery({
    queryKey: ['payment-methods'],
    queryFn: () => api.get<{ methods: PaymentMethodOption[] }>('/payments/methods'),
  })

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }))

  /** The region chosen before a look at the other ways of delivery. */
  const away = useRef({ region: '', city: '' })
  /** Yerevan is filled in only for Yerevan: left in a regional order, it would send the parcel there. */
  const chooseMethod = (method: DeliveryMethod) =>
    setForm((prev) => {
      if (method === prev.method) return prev
      if (prev.method === 'REGIONS') away.current = { region: prev.region, city: prev.city }
      const inYerevan = [YEREVAN, 'Yerevan'].includes(prev.city.trim())
      if (method === 'REGIONS') return { ...prev, method, region: away.current.region || (prev.region === YEREVAN ? '' : prev.region), city: away.current.city || (inYerevan ? '' : prev.city) }
      if (method === 'YEREVAN') return { ...prev, method, region: YEREVAN, city: isHy ? YEREVAN : 'Yerevan' }
      return { ...prev, method }
    })

  const needsAddress = form.method !== 'PICKUP'

  const errors = useMemo(() => {
    const next: Partial<Record<keyof FormState, string>> = {}
    if (!form.firstName.trim()) next.firstName = isHy ? 'Պարտադիր դաշտ' : 'Required'
    if (!form.lastName.trim()) next.lastName = isHy ? 'Պարտադիր դաշտ' : 'Required'
    if (!isValidArmenianPhone(form.phone)) {
      next.phone = isHy ? 'Օրինակ՝ 077 12 34 56' : 'For example 077 12 34 56'
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = isHy ? 'Անվավեր էլ. փոստ' : 'Enter a valid email address'
    }
    if (needsAddress) {
      if (!form.city.trim()) next.city = isHy ? 'Պարտադիր դաշտ' : 'Required'
      if (!form.street.trim()) next.street = isHy ? 'Պարտադիր դաշտ' : 'Required'
      if (!form.building.trim()) next.building = isHy ? 'Պարտադիր դաշտ' : 'Required'
      if (form.method === 'REGIONS' && !form.region.trim()) next.region = isHy ? 'Պարտադիր դաշտ' : 'Required'
    }
    for (const [key, most] of Object.entries(MOST) as Array<[keyof FormState, number]>) {
      const onScreen = needsAddress || !['city', 'district', 'street', 'building', 'apartment', 'instructions'].includes(key)
      if (onScreen && form[key].trim().length > most) next[key] = isHy ? 'Շատ երկար է. տեղավորվում է ' + most + ' նիշ' : 'Too long: ' + most + ' characters fit'
    }
    return next
  }, [form, needsAddress, isHy])

  const placeOrder = useMutation({
    mutationFn: () =>
      api.post<{ order: { orderNumber: string; trackingToken: string }; payment: { redirectUrl?: string } }>('/orders', {
        customer: {
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          phone: form.phone,
          email: form.email.trim() || undefined,
        },
        delivery: {
          method: form.method,
          ...(needsAddress
            ? {
                region: form.region || undefined,
                city: form.city,
                district: form.district || undefined,
                street: form.street,
                building: form.building,
                apartment: form.apartment || undefined,
                instructions: form.instructions || undefined,
              }
            : {}),
        },
        paymentProvider: form.provider,
        customerNote: form.customerNote || undefined,
      }),
    onSuccess: (result) => {
      typed = null
      void queryClient.invalidateQueries({ queryKey: ['cart'] })
      // A hosted gateway takes over from here; otherwise go straight to confirmation.
      if (result.payment.redirectUrl) {
        window.location.href = result.payment.redirectUrl
        return
      }
      navigate(
        '/checkout/complete?order=' + result.order.orderNumber + '&token=' + result.order.trackingToken,
        { replace: true },
      )
    },
    onError: (error) => {
      if (!(error instanceof ApiError)) return toast.error(t('common.somethingWrong'))
      // Someone else was quicker: say so in the customer's language and show the cart, which names the item.
      const details = error.details as { variantId?: string; items?: unknown[] } | undefined
      if (details?.variantId || details?.items) {
        toast.error(
          isHy
            ? 'Պատվերը չձևակերպվեց. ապրանքն այլևս այդ քանակով չկա։ Ստուգիր զամբյուղդ։'
            : 'The order was not placed: there is no longer enough of one item. Please check your cart.',
        )
        void queryClient.invalidateQueries({ queryKey: ['cart'] })
        return navigate('/cart')
      }
      if (error.status === 409) {
        return toast.error(isHy ? 'Այս պատվերն արդեն ձևակերպվում է։' : 'This order is already being placed.')
      }
      toast.error(error.message)
    },
  })

  if (cart.isLoading) return <LoadingState />
  if (cart.isError) {
    return (
      <div className="shell section">
        <ErrorState error={cart.error} onRetry={() => cart.refetch()} />
      </div>
    )
  }

  const data = cart.data!
  if (data.items.length === 0) {
    return (
      <div className="shell">
        <Seo title={t('checkout.title')} noindex />
        <EmptyState
          title={t('cart.empty')}
          action={
            <Link to="/shop" className="btn btn--primary btn--lg">
              {t('cart.emptyCta')}
            </Link>
          }
        />
      </div>
    )
  }

  const canSubmit = Object.keys(errors).length === 0 && data.valid && !placeOrder.isPending
  const field = (key: keyof FormState) => ({
    value: form[key] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      set(key, e.target.value as FormState[typeof key]),
    onBlur: () => setTouched((prev) => ({ ...prev, [key]: true })),
    'aria-invalid': Boolean(touched[key] && errors[key]),
  })

  /** Orders when everything is filled in; otherwise marks what is missing and goes to it. */
  const submit = () => {
    setTouched(Object.fromEntries(Object.keys(form).map((k) => [k, true])))
    if (canSubmit) {
      placeOrder.mutate()
      return
    }
    requestAnimationFrame(() => {
      const first = document.querySelector<HTMLElement>('.commerce [aria-invalid="true"]')
      first?.focus({ preventScroll: true })
      first?.scrollIntoView({ block: 'center' })
    })
  }

  return (
    <div className="shell commerce">
      <Seo title={t('checkout.title')} noindex path="/checkout" />

      <header className="commerce__head border-b border-line pb-4">
        <Link to="/cart" className="link meta mb-3 inline-flex items-center gap-2">
          <IconArrowLeft size={14} />
          {t('cart.title')}
        </Link>
        <h1 className="commerce__title" lang={locale}>
          {t('checkout.title')}
        </h1>
      </header>

      <form
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
        noValidate
      >
        {/* ------------------------------- Contact ---------------------------- */}
        <fieldset className="checkout__section">
          <legend className="checkout__legend" data-step="01">
            {t('checkout.contact')}
          </legend>

          <div className="field-grid field-grid--2">
            <Field label={t('checkout.firstName')} error={touched.firstName ? errors.firstName : undefined} required>
              <input className="input" autoComplete="given-name" {...field('firstName')} />
            </Field>
            <Field label={t('checkout.lastName')} error={touched.lastName ? errors.lastName : undefined} required>
              <input className="input" autoComplete="family-name" {...field('lastName')} />
            </Field>
          </div>

          <div className="field-grid field-grid--2">
            <Field label={t('checkout.phone')} error={touched.phone ? errors.phone : undefined} required>
              <input
                className="input"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="077 12 34 56"
                {...field('phone')}
              />
            </Field>
            <Field
              label={t('checkout.email') + (isHy ? ' (պարտադիր չէ)' : ' (optional)')}
              error={touched.email ? errors.email : undefined}
            >
              <input className="input" type="email" inputMode="email" autoComplete="email" {...field('email')} />
            </Field>
          </div>
        </fieldset>

        {/* ------------------------------ Delivery ---------------------------- */}
        <fieldset className="checkout__section">
          <legend className="checkout__legend" data-step="02">
            {t('checkout.deliveryTitle')}
          </legend>

          <div className="grid gap-2">
            {(delivery.data?.methods ?? []).map((option) => {
              const free = option.freeAbove > 0 && data.totals.subtotal + data.totals.printTotal >= option.freeAbove
              return (
                <button
                  key={option.method}
                  type="button"
                  className="option-card"
                  aria-pressed={form.method === option.method}
                  onClick={() => chooseMethod(option.method)}
                >
                  <span className="option-card__mark" aria-hidden="true" />
                  <span className="option-card__body">
                    <span className="option-card__title">{pick(option, 'label')}</span>
                    <span className="option-card__meta">{pick(option, 'estimatedDays')}</span>
                  </span>
                  <span className="option-card__price">
                    {free || option.price === 0 ? t('cart.free') : formatPrice(option.price, locale)}
                  </span>
                </button>
              )
            })}
          </div>

          {needsAddress && (
            <>
              {form.method === 'REGIONS' && (
                <Field label={t('checkout.region')} error={touched.region ? errors.region : undefined} required>
                  <select className="select" {...field('region')}>
                    <option value="" disabled>
                      {isHy ? 'Ընտրիր մարզը' : 'Choose the region'}
                    </option>
                    {REGIONS.map((region, i) => (
                      <option key={region} value={region}>
                        {isHy ? region : REGIONS_EN[i]}
                      </option>
                    ))}
                  </select>
                </Field>
              )}

              <div className="field-grid field-grid--2">
                <Field label={t('checkout.city')} error={touched.city ? errors.city : undefined} required>
                  <input className="input" autoComplete="address-level2" {...field('city')} />
                </Field>
                <Field label={t('checkout.district')} error={errors.district}>
                  <input className="input" autoComplete="address-level3" {...field('district')} />
                </Field>
              </div>

              <div className="field-grid field-grid--2">
                <Field label={t('checkout.street')} error={touched.street ? errors.street : undefined} required>
                  <input className="input" autoComplete="address-line1" {...field('street')} />
                </Field>
                <div className="field-grid field-grid--2">
                  <Field label={t('checkout.building')} error={touched.building ? errors.building : undefined} required>
                    <input className="input" inputMode="numeric" {...field('building')} />
                  </Field>
                  <Field label={t('checkout.apartment')} error={errors.apartment}>
                    <input className="input" inputMode="numeric" {...field('apartment')} />
                  </Field>
                </div>
              </div>

              <Field label={t('checkout.instructions')} error={errors.instructions}>
                <textarea className="textarea" rows={2} {...field('instructions')} />
              </Field>
            </>
          )}
        </fieldset>

        {/* ------------------------------- Payment ---------------------------- */}
        <fieldset className="checkout__section">
          <legend className="checkout__legend" data-step="03">
            {t('checkout.payment')}
          </legend>

          <div className="grid gap-2">
            {(payments.data?.methods ?? []).filter((m) => m.available).map((method) => (
              <button
                key={method.provider}
                type="button"
                className="option-card"
                aria-pressed={form.provider === method.provider}
                onClick={() => set('provider', method.provider)}
              >
                <span className="option-card__mark" aria-hidden="true" />
                <span className="option-card__body">
                  <span className="option-card__title">{pick(method, 'label')}</span>
                  {method.offline && (
                    <span className="option-card__meta">
                      {isHy ? 'Վճարում առաքման պահին' : 'Pay when it arrives'}
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>

          <Field label={isHy ? 'Նշում պատվերի համար' : 'Order note'} error={errors.customerNote}>
            <textarea className="textarea" rows={2} {...field('customerNote')} />
          </Field>
        </fieldset>
      </form>

      {/* ------------------------------- Summary ------------------------------ */}
      <aside className="summary">
        <h2 className="panel-title">{t('checkout.summary')}</h2>

        <ul className="grid gap-3">
          {data.items.map((line) => (
            <li key={line.itemId} className="flex items-center gap-3">
              <span className="cart-line__media h-14 w-12 flex-none">
                {line.image && <img src={line.image} alt="" loading="lazy" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-step--1 font-bold">{pick(line, 'name')}</span>
                <span className="meta">
                  {pick(line, 'color')} / {line.size} × {line.quantity}
                </span>
              </span>
              <span className="numeric text-step--1">{formatPrice(line.lineTotal, locale)}</span>
            </li>
          ))}
        </ul>

        <div className="summary__rows">
          <div className="summary__row">
            <span>{t('cart.subtotal')}</span>
            <span>{formatPrice(data.totals.subtotal, locale)}</span>
          </div>
          {data.totals.printTotal > 0 && (
            <div className="summary__row">
              <span>{t('cart.printing')}</span>
              <span>{formatPrice(data.totals.printTotal, locale)}</span>
            </div>
          )}
          {data.totals.discount > 0 && (
            <div className="summary__row summary__row--discount">
              <span>
                {t('cart.discount')} ({data.totals.discountPercent}%)
              </span>
              <span>-{formatPrice(data.totals.discount, locale)}</span>
            </div>
          )}
          <div className="summary__row">
            <span>{t('cart.delivery')}</span>
            <span>{data.totals.delivery === 0 ? t('cart.free') : formatPrice(data.totals.delivery, locale)}</span>
          </div>
          <div className="summary__row summary__row--total">
            <span>{t('cart.total')}</span>
            <span>{formatPrice(data.totals.total, locale)}</span>
          </div>
        </div>

        <button
          type="button"
          className="btn btn--primary btn--lg btn--block"
          disabled={!data.valid || placeOrder.isPending}
          data-busy={placeOrder.isPending}
          onClick={submit}
        >
          {placeOrder.isPending ? t('checkout.placing') : t('checkout.place')}
        </button>

        {Object.keys(errors).length > 0 && Object.keys(touched).length > 0 && (
          <p className="field__error">
            <IconAlert size={14} />
            {isHy ? 'Ստուգիր նշված դաշտերը։' : 'Check the marked fields above.'}
          </p>
        )}

        <p className="meta text-center">
          {isHy
            ? 'Սա ամբողջ գումարն է՝ տպագրությամբ և առաքմամբ։'
            : 'This is the full amount, printing and delivery included.'}
        </p>
      </aside>
    </div>
  )
}

function Field({
  label,
  error,
  required,
  children,
}: {
  label: string
  error?: string
  required?: boolean
  children: React.ReactNode
}) {
  return (
    <label className="field">
      <span className="field__label">
        {label}
        {required && <span className="field__required">*</span>}
      </span>
      {children}
      {error && (
        <span className="field__error">
          <IconAlert size={13} />
          {error}
        </span>
      )}
    </label>
  )
}
