import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { adminError } from '../../lib/adminError'
import { useI18n } from '../../lib/i18n'
import { toast } from '../../store/toast'
import { ErrorState, LoadingState } from '../../components/ui/Feedback'
import { useAdminPage } from './AdminLayout'
import { IconAlert, IconCheck } from '../../components/ui/Icons'

interface DeliveryMethodSetting {
  method: 'YEREVAN' | 'REGIONS' | 'PICKUP'
  label: string
  labelHy: string
  price: number
  freeAbove: number
  estimatedDays: string
  estimatedDaysHy: string
  active: boolean
}

interface SettingsResponse {
  settings: {
    delivery: { methods: DeliveryMethodSetting[] }
    printPricing: {
      frontPrint: number
      backPrint: number
      premiumPrint: number
      quantityTiers: Array<{ minQuantity: number; discountPercent: number }>
    }
    payments: {
      providers: Array<{
        provider: string
        label: string
        labelHy: string
        active: boolean
        configured: boolean
      }>
    }
    store: Record<string, string>
  }
}

const typed = (text: string) => (text.trim() === '' ? NaN : Number(text))
const shown = (n: number) => (Number.isNaN(n) ? '' : n)

export default function Settings() {
  const { isHy } = useI18n()
  const queryClient = useQueryClient()

  useAdminPage({ title: 'Settings', titleHy: 'Կարգավորումներ', crumbs: ['Dashboard', 'Settings'] }, [])

  const query = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: () => api.get<SettingsResponse>('/admin/settings'),
  })

  const [delivery, setDelivery] = useState<DeliveryMethodSetting[]>([])
  const [pricing, setPricing] = useState<SettingsResponse['settings']['printPricing'] | null>(null)

  useEffect(() => {
    if (!query.data) return
    setDelivery(query.data.settings.delivery.methods)
    setPricing(query.data.settings.printPricing)
  }, [query.data])

  const save = useMutation({
    mutationFn: ({ key, value }: { key: string; value: unknown }) => api.put('/admin/settings/' + key, { value }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] })
      toast.success(isHy ? 'Պահպանված է' : 'Saved')
    },
    onError: (error) => toast.error(adminError(error, isHy)),
  })

  /** An emptied price is a question, not a zero: with a zero the delivery became free. */
  const store = (key: string, value: unknown, numbers: number[]) => {
    if (numbers.some((n) => Number.isNaN(n) || n < 0)) {
      toast.error(isHy ? 'Գնի կամ քանակի մի դաշտ դատարկ է կամ սխալ։ Ուղղիր այն։ Եթե անվճար է, գրիր 0։' : 'A price or quantity is empty or wrong. Correct it. Write 0 if it is free.')
      return
    }
    save.mutate({ key, value })
  }

  if (query.isLoading) return <LoadingState />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />

  const payments = query.data!.settings.payments

  return (
    <>
      <p className="meta">
        {isHy
          ? 'Այս արժեքները կարդացվում են սերվերից պատվերի ամեն հաշվարկի ժամանակ։ Ոչինչ կոշտ կոդավորված չէ ինտերֆեյսում։'
          : 'These values are read by the server on every price calculation. Nothing here is hardcoded in the interface.'}
      </p>

      {/* ------------------------------- Delivery ------------------------------ */}
      <section className="chart-card">
        <div className="chart-card__head">
          <h2 className="chart-card__title">{isHy ? 'Առաքում' : 'Delivery'}</h2>
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => store('delivery', { methods: delivery }, delivery.flatMap((m) => [m.price, m.freeAbove]))}
            disabled={save.isPending}
          >
            {isHy ? 'Պահպանել' : 'Save'}
          </button>
        </div>
        <div className="chart-card__body grid gap-4">
          {delivery.map((method, index) => (
            <div key={method.method} className="grid gap-3 border-b border-line-faint pb-4 last:border-0 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <strong>{isHy ? method.labelHy : method.label}</strong>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={method.active}
                    onChange={(event) => {
                      const next = [...delivery]
                      next[index] = { ...method, active: event.target.checked }
                      setDelivery(next)
                    }}
                  />
                  <span>{isHy ? 'Ակտիվ' : 'Active'}</span>
                </label>
              </div>

              <div className="field-grid field-grid--2">
                <label className="field">
                  <span className="field__label">{isHy ? 'Գին (AMD)' : 'Price (AMD)'}</span>
                  <input
                    type="number"
                    min={0}
                    className="input numeric"
                    value={shown(method.price)}
                    onChange={(event) => {
                      const next = [...delivery]
                      next[index] = { ...method, price: typed(event.target.value) }
                      setDelivery(next)
                    }}
                  />
                </label>
                <label className="field">
                  <span className="field__label">{isHy ? 'Անվճար ավելին (AMD)' : 'Free above (AMD)'}</span>
                  <input
                    type="number"
                    min={0}
                    className="input numeric"
                    value={shown(method.freeAbove)}
                    onChange={(event) => {
                      const next = [...delivery]
                      next[index] = { ...method, freeAbove: typed(event.target.value) }
                      setDelivery(next)
                    }}
                  />
                  <span className="field__hint">{isHy ? '0՝ անջատված։ Կայքի վերևի տողի թիվն առանձին է փոխվում՝ «Կայքի տեսքը» բաժնում։' : '0 disables the threshold. The number in the line at the top of the site is changed separately, in Content.'}</span>
                </label>
                {(
                  [
                    ['labelHy', isHy ? 'Անուն (HY)' : 'Name (HY)'],
                    ['label', isHy ? 'Անուն (EN)' : 'Name (EN)'],
                    ['estimatedDaysHy', isHy ? 'Ժամկետ (HY)' : 'Time (HY)'],
                    ['estimatedDays', isHy ? 'Ժամկետ (EN)' : 'Time (EN)'],
                  ] as const
                ).map(([key, text]) => (
                  <label key={key} className="field">
                    <span className="field__label">{text}</span>
                    <input
                      className="input"
                      value={method[key]}
                      onChange={(event) => setDelivery(delivery.map((m, i) => (i === index ? { ...m, [key]: event.target.value } : m)))}
                    />
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ---------------------------- Print pricing ---------------------------- */}
      {pricing && (
        <section className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'Տպագրության գներ' : 'Print pricing'}</h2>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => store('printPricing', pricing, [pricing.frontPrint, pricing.backPrint, pricing.premiumPrint, ...pricing.quantityTiers.flatMap((x) => [x.minQuantity, x.discountPercent])])}
              disabled={save.isPending}
            >
              {isHy ? 'Պահպանել' : 'Save'}
            </button>
          </div>
          <div className="chart-card__body grid gap-4">
            <div className="field-grid field-grid--2">
              {(
                [
                  ['frontPrint', isHy ? 'Դիմաց' : 'Front print'],
                  ['backPrint', isHy ? 'Հետև' : 'Back print'],
                  ['premiumPrint', isHy ? 'Պրեմիում' : 'Premium finish'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="field">
                  <span className="field__label">{label} (AMD)</span>
                  <input
                    type="number"
                    min={0}
                    className="input numeric"
                    value={shown(pricing[key])}
                    onChange={(event) => setPricing({ ...pricing, [key]: typed(event.target.value) })}
                  />
                </label>
              ))}
            </div>

            <p className="field__hint">{isHy ? 'Այստեղ փոխված գինը կիրառվում է բոլոր ապրանքների վրա։ Առանձին ապրանքինը փոխիր նրա էջում։' : 'A price changed here applies to every product. Change a single product on its own page.'}</p>

            <div>
              <p className="field__label mb-2">{isHy ? 'Քանակի զեղչեր' : 'Quantity discounts'}</p>
              <div className="grid gap-2">
                {pricing.quantityTiers.map((tier, index) => (
                  <div key={index} className="flex flex-wrap items-end gap-3">
                    <label className="field">
                      <span className="field__label">{isHy ? 'Նվազ. քանակ' : 'Min qty'}</span>
                      <input
                        type="number"
                        min={2}
                        className="input numeric w-28"
                        value={shown(tier.minQuantity)}
                        onChange={(event) => {
                          const tiers = [...pricing.quantityTiers]
                          tiers[index] = { ...tier, minQuantity: typed(event.target.value) }
                          setPricing({ ...pricing, quantityTiers: tiers })
                        }}
                      />
                    </label>
                    <label className="field">
                      <span className="field__label">{isHy ? 'Զեղչ %' : 'Discount %'}</span>
                      <input
                        type="number"
                        min={0}
                        max={90}
                        className="input numeric w-28"
                        value={shown(tier.discountPercent)}
                        onChange={(event) => {
                          const tiers = [...pricing.quantityTiers]
                          tiers[index] = { ...tier, discountPercent: typed(event.target.value) }
                          setPricing({ ...pricing, quantityTiers: tiers })
                        }}
                      />
                    </label>
                    <button type="button" className="btn btn--sm" onClick={() => setPricing({ ...pricing, quantityTiers: pricing.quantityTiers.filter((_, i) => i !== index) })}>
                      {isHy ? 'Ջնջել' : 'Delete'}
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="btn btn--sm w-fit"
                  onClick={() => {
                    const top = Math.max(1, ...pricing.quantityTiers.map((x) => x.minQuantity))
                    setPricing({ ...pricing, quantityTiers: [...pricing.quantityTiers, { minQuantity: top + 5, discountPercent: 5 }] })
                  }}
                >
                  + {isHy ? 'Ավելացնել զեղչ' : 'Add discount'}
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ------------------------------ Payments ------------------------------- */}
      <section className="chart-card">
        <div className="chart-card__head">
          <h2 className="chart-card__title">{isHy ? 'Վճարման եղանակներ' : 'Payment providers'}</h2>
        </div>
        <div className="chart-card__body grid gap-3">
          {payments.providers.map((provider) => (
            <div key={provider.provider} className="export-row">
              <span className="export-row__format">{provider.provider}</span>
              <span className="export-row__meta">{provider.label}</span>
              {/* Connection state is read from the environment, not editable here: a
                  provider becomes available only when real credentials are configured. */}
              <span className={'badge ' + (provider.configured ? 'badge--ok' : 'badge--warn')}>
                {provider.configured ? <IconCheck size={12} /> : <IconAlert size={12} />}
                {provider.configured
                  ? isHy
                    ? 'Միացված'
                    : 'Connected'
                  : isHy
                    ? 'Չի կարգավորված'
                    : 'Not configured'}
              </span>
            </div>
          ))}
          <p className="field__hint">
            {isHy
              ? 'Չկարգավորված եղանակը հասանելի չէ վճարման էջում և երբեք չի ցուցադրվում որպես հաջողված վճարում։'
              : 'An unconfigured provider is unavailable at checkout and is never reported as a successful payment.'}
          </p>
        </div>
      </section>
    </>
  )
}
