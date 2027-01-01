import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { DeliveryPrices } from '../components/product/DeliveryPrices'
import { formatPrice } from '../lib/format'
import { confirmDialog } from '../store/confirm'
import { toast } from '../store/toast'
import type { CartResponse, DeliveryOption } from '../lib/types'
import { EmptyState, ErrorState, LoadingState, Seo } from '../components/ui/Feedback'
import { IconAlert, IconMinus, IconPencil, IconPlus, IconTrash } from '../components/ui/Icons'

export default function Cart() {
  const { t, locale, isHy, pick } = useI18n()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const cart = useQuery({
    queryKey: ['cart'],
    queryFn: () => api.get<CartResponse>('/cart'),
  })

  const delivery = useQuery({
    queryKey: ['delivery-options'],
    queryFn: () => api.get<{ methods: DeliveryOption[] }>('/settings/delivery'),
  })

  const mutateCart = useMutation({
    mutationFn: (action: { type: 'update'; itemId: string; quantity: number } | { type: 'remove'; itemId: string }) =>
      action.type === 'remove'
        ? api.delete<CartResponse>('/cart/items/' + action.itemId)
        : api.put<CartResponse>('/cart/items/' + action.itemId, { quantity: action.quantity }),
    onSuccess: (data) => queryClient.setQueryData(['cart'], data),
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : t('common.somethingWrong'))
      // Changed in another tab: show the bag as it is now.
      void queryClient.invalidateQueries({ queryKey: ['cart'] })
    },
  })

  /** A plain garment is added again in a moment; a design took work, so its bin asks first. */
  const remove = async (line: CartResponse['items'][number]) => {
    const sure = !line.designId || (await confirmDialog({
      title: isHy ? 'Հանե՞լ այս դիզայնը զամբյուղից' : 'Remove this design from the bag?',
      confirmLabel: isHy ? 'Հանել' : 'Remove',
      danger: true,
    }))
    if (sure) mutateCart.mutate({ type: 'remove', itemId: line.itemId })
  }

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
        <Seo title={t('cart.title')} noindex path="/cart" />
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

  return (
    <div className="shell commerce">
      <Seo title={t('cart.title')} noindex path="/cart" />

      <header className="commerce__head ">
        <p className="eyebrow mb-2">
          {data.itemCount} {isHy ? 'ապրանք' : data.itemCount === 1 ? 'item' : 'items'}
        </p>
        <h1 className="commerce__title" lang={locale}>
          {t('cart.title')}
        </h1>
      </header>

      <div className="cart-lines">
        {data.items.map((line) => (
          <article key={line.itemId} className={'cart-line' + (line.designId ? ' cart-line--custom' : '')}>
            <Link to={'/product/' + line.slug} className="cart-line__media">
              {line.image && <img src={line.image} alt="" loading="lazy" />}
            </Link>

            <div className="cart-line__body">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="cart-line__name">
                    <Link to={'/product/' + line.slug}>{pick(line, 'name')}</Link>
                  </h2>
                  <p className="cart-line__spec">
                    <span className="swatch pointer-events-none" style={{ background: line.colorHex }} aria-hidden="true" />
                    {pick(line, 'color')}
                    <span className="slash">·</span>
                    {line.size}
                  </p>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => void remove(line)}
                  aria-label={t('cart.remove')}
                >
                  <IconTrash size={17} />
                </button>
              </div>

              {line.designId && (
                <p className="flex flex-wrap items-center gap-2">
                  <span className="badge badge--solid">{t('cart.customized')}</span>
                  {line.printConfiguration.front && <span className="badge">{t('studio.front')}</span>}
                  {line.printConfiguration.back && <span className="badge">{t('studio.back')}</span>}
                  {line.premiumPrint && <span className="badge">{isHy ? 'Պրեմիում' : 'Premium'}</span>}
                  <Link to={'/studio/design/' + line.designId + '?item=' + line.itemId + '&color=' + encodeURIComponent(line.color) + '&size=' + encodeURIComponent(line.size) + '&quantity=' + line.quantity + (line.premiumPrint ? '&premium=1' : '')} className="link meta inline-flex items-center gap-1">
                    <IconPencil size={13} />
                    {t('common.edit')}
                  </Link>
                </p>
              )}

              {line.issues.map((issue) => (
                <p key={issue.code} className="cart-line__issue" role="alert">
                  <IconAlert size={14} />
                  {isHy ? issue.messageHy : issue.message}
                </p>
              ))}

              <div className="cart-line__foot">
                <div className="qty">
                  <button
                    type="button"
                    onClick={() => mutateCart.mutate({ type: 'update', itemId: line.itemId, quantity: line.quantity - 1 })}
                    disabled={line.quantity <= 1 || mutateCart.isPending}
                    aria-label={isHy ? 'Պակասեցնել' : 'Decrease'}
                  >
                    <IconMinus size={15} />
                  </button>
                  <span aria-live="polite">{line.quantity}</span>
                  <button
                    type="button"
                    onClick={() => mutateCart.mutate({ type: 'update', itemId: line.itemId, quantity: line.quantity + 1 })}
                    disabled={line.quantity >= line.available || mutateCart.isPending}
                    aria-label={isHy ? 'Ավելացնել' : 'Increase'}
                  >
                    <IconPlus size={15} />
                  </button>
                  {line.quantity > 1 && line.quantity >= line.available && (
                    <span className="meta" style={{ width: 'auto', paddingInline: '0.75rem' }}>{isHy ? 'Ավելին չկա' : 'No more left'}</span>
                  )}
                </div>

                <div className="text-right">
                  <p className="price">{formatPrice(line.lineTotal, locale)}</p>
                  {line.unitPrintPrice > 0 && (
                    <p className="meta">
                      {formatPrice(line.unitGarmentPrice, locale)} + {formatPrice(line.unitPrintPrice, locale)}{' '}
                      {isHy ? 'տպագրություն' : 'print'}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>

      <aside className="summary">
        <h2 className="panel-title">{t('checkout.summary')}</h2>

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
          <div className="summary__row summary__row--total">
            <span>{t('cart.total')}</span>
            <span>{formatPrice(data.totals.total, locale)}</span>
          </div>
        </div>

        <div>
          <DeliveryPrices
            methods={delivery.data?.methods}
            total={data.totals.total}
            merchandise={data.totals.subtotal + data.totals.printTotal}
          />
        </div>

        <button
          type="button"
          className="btn btn--primary btn--lg btn--block"
          disabled={!data.valid}
          onClick={() => navigate('/checkout')}
        >
          {t('cart.checkout')}
        </button>

        {!data.valid && (
          <p className="field__error">
            <IconAlert size={14} />
            {isHy
              ? 'Ուղղիր նշված խնդիրները՝ շարունակելու համար։'
              : 'Resolve the issues above to continue.'}
          </p>
        )}

        <Link to="/shop" className="link meta text-center">
          {t('cart.continueShopping')}
        </Link>
      </aside>
    </div>
  )
}
