import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { formatPrice } from '../../lib/format'
import { toast } from '../../store/toast'
import type { Category, ColorGroup, PrintAreaSpec, Product } from '../../lib/types'
import { ErrorState, LoadingState } from '../../components/ui/Feedback'
import { useAdminPage } from './AdminLayout'
import { IconArrowLeft } from '../../components/ui/Icons'
import StudioPhotos from '../../components/admin/StudioPhotos'

interface AdminVariant {
  id: string
  color: string
  colorHy: string
  colorHex: string
  size: string
  sku: string
  price: number
  priceModifier: number
  active: boolean
  stock: number
  reserved: number
}

interface ProductForm {
  name: string
  nameHy: string
  slug: string
  description: string
  descriptionHy: string
  categoryId: string
  type: Product['type']
  basePrice: number
  compareAtPrice?: number
  materials: string
  materialsHy: string
  care: string
  badges: string
  featured: boolean
  bestseller: boolean
  active: boolean
  customizationEnabled: boolean
  audience: NonNullable<Product['audience']>
  sides: Array<'FRONT' | 'BACK'>
  frontPrint: number
  backPrint: number
  premiumPrint: number
  minimumDpi: number
}

const TYPES: Product['type'][] = ['T_SHIRT', 'OVERSIZED', 'HOODIE', 'SWEATSHIRT', 'JACKET', 'COAT', 'KNITWEAR', 'ACCESSORY']

const EMPTY: ProductForm = {
  name: '',
  nameHy: '',
  slug: '',
  description: '',
  descriptionHy: '',
  categoryId: '',
  type: 'T_SHIRT',
  basePrice: 12000,
  materials: '',
  materialsHy: '',
  care: '',
  badges: '',
  featured: false,
  bestseller: false,
  active: true,
  customizationEnabled: true,
  audience: 'UNISEX',
  sides: ['FRONT', 'BACK'],
  frontPrint: 2000,
  backPrint: 2500,
  premiumPrint: 1500,
  minimumDpi: 150,
}

export default function ProductEdit() {
  const { id } = useParams()
  const isNew = !id || id === 'new'
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { locale, isHy } = useI18n()

  const [form, setForm] = useState<ProductForm>(EMPTY)

  const categories = useQuery({
    queryKey: ['admin', 'categories'],
    queryFn: () => api.get<{ items: Array<Category & { _id: string }> }>('/admin/categories'),
  })

  const query = useQuery({
    queryKey: ['admin', 'product', id],
    queryFn: () =>
      api.get<{
        product: Product & { active: boolean; sortOrder: number }
        variants: AdminVariant[]
        colors: ColorGroup[]
      }>('/admin/products/' + id),
    enabled: !isNew,
  })

  useAdminPage(
    {
      title: isNew ? 'NEW PRODUCT' : (query.data?.product.name ?? 'PRODUCT'),
      crumbs: ['DASHBOARD', 'PRODUCTS', isNew ? 'NEW' : (query.data?.product.slug ?? '')],
    },
    [isNew, query.data?.product.name],
  )

  // Seed the form once the product arrives, or default the category for a new one.
  useEffect(() => {
    const product = query.data?.product
    if (product) {
      setForm({
        name: product.name,
        nameHy: product.nameHy,
        slug: product.slug,
        description: product.description,
        descriptionHy: product.descriptionHy,
        categoryId: product.categoryId,
        type: product.type,
        basePrice: product.basePrice,
        compareAtPrice: product.compareAtPrice,
        materials: product.materials ?? '',
        materialsHy: product.materialsHy ?? '',
        care: product.care ?? '',
        badges: product.badges.join(', '),
        featured: product.featured,
        bestseller: product.bestseller,
        active: product.active,
        customizationEnabled: product.customization.enabled,
        audience: product.audience ?? 'UNISEX',
        sides: product.customization.sides as Array<'FRONT' | 'BACK'>,
        frontPrint: product.customization.pricingRules?.frontPrint ?? 2000,
        backPrint: product.customization.pricingRules?.backPrint ?? 2500,
        premiumPrint: product.customization.pricingRules?.premiumPrint ?? 1500,
        minimumDpi: product.customization.pricingRules?.minimumDpi ?? 150,
      })
      return
    }
    if (isNew && categories.data?.items.length && !form.categoryId) {
      setForm((prev) => ({ ...prev, categoryId: String(categories.data!.items[0]._id) }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.data?.product?.id, categories.data, isNew])

  const set = <K extends keyof ProductForm>(key: K, value: ProductForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }))

  const save = useMutation({
    mutationFn: () => {
      const existing = query.data?.product
      // Print areas are geometry, not copy: they are preserved as-is on an edit and
      // defaulted from the product type when a product is created.
      const printAreas =
        existing?.customization.printAreas ?? defaultPrintAreas(form.type)

      const body = {
        name: form.name.trim(),
        nameHy: form.nameHy.trim() || form.name.trim(),
        slug: form.slug.trim(),
        description: form.description,
        descriptionHy: form.descriptionHy,
        categoryId: form.categoryId,
        type: form.type,
        audience: form.audience,
        basePrice: form.basePrice,
        compareAtPrice: form.compareAtPrice || undefined,
        materials: form.materials || undefined,
        materialsHy: form.materialsHy || undefined,
        care: form.care || undefined,
        badges: form.badges
          .split(',')
          .map((badge) => badge.trim())
          .filter(Boolean),
        featured: form.featured,
        bestseller: form.bestseller,
        active: form.active,
        customization: {
          enabled: form.customizationEnabled,
          sides: form.sides,
          dpi: existing?.customization.dpi ?? 300,
          printAreas,
          pricingRules: {
            frontPrint: form.frontPrint,
            backPrint: form.backPrint,
            premiumPrint: form.premiumPrint,
            minimumDpi: form.minimumDpi,
          },
        },
      }

      return isNew
        ? api.post<{ product: Product }>('/admin/products', body)
        : api.put<{ product: Product }>('/admin/products/' + id, body)
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['admin'] })
      toast.success(isHy ? 'Պահպանված է' : 'Saved')
      if (isNew) navigate('/admin/products/' + result.product.id, { replace: true })
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not save the product.'),
  })

  if (!isNew && query.isLoading) return <LoadingState />
  if (!isNew && query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />

  return (
    <>
      <Link to="/admin/products" className="link meta inline-flex w-fit items-center gap-2">
        <IconArrowLeft size={14} />
        {isHy ? 'ԱՊՐԱՆՔՆԵՐ' : 'PRODUCTS'}
      </Link>

      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          save.mutate()
        }}
      >
        <section className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'ՀԻՄՆԱԿԱՆ' : 'Basics'}</h2>
            <button type="submit" className="btn btn--primary btn--sm" data-busy={save.isPending} disabled={save.isPending}>
              {isHy ? 'ՊԱՀՊԱՆԵԼ' : 'SAVE'}
            </button>
          </div>
          <div className="chart-card__body grid gap-4">
            <div className="field-grid field-grid--2">
              <label className="field">
                <span className="field__label">{isHy ? 'ԱՆՎԱՆՈՒՄ (EN)' : 'NAME (EN)'}</span>
                <input
                  className="input"
                  required
                  value={form.name}
                  onChange={(event) => {
                    set('name', event.target.value)
                    if (isNew) set('slug', slugify(event.target.value))
                  }}
                />
              </label>
              <label className="field">
                <span className="field__label">{isHy ? 'ԱՆՎԱՆՈՒՄ (HY)' : 'NAME (HY)'}</span>
                <input className="input" lang="hy" value={form.nameHy} onChange={(e) => set('nameHy', e.target.value)} />
              </label>
            </div>

            <div className="field-grid field-grid--2">
              <label className="field">
                <span className="field__label">SLUG</span>
                <input className="input" required value={form.slug} onChange={(e) => set('slug', slugify(e.target.value))} />
              </label>
              <label className="field">
                <span className="field__label">{isHy ? 'ԿԱՏԵԳՈՐԻԱ' : 'CATEGORY'}</span>
                <select className="select" value={form.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
                  {(categories.data?.items ?? []).map((category) => (
                    <option key={String(category._id)} value={String(category._id)}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="field-grid field-grid--2">
              <label className="field">
                <span className="field__label">{isHy ? 'ՏԵՍԱԿ' : 'TYPE'}</span>
                <select className="select" value={form.type} onChange={(e) => set('type', e.target.value as Product['type'])}>
                  {TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field__label">{isHy ? 'ԳԻՆ (AMD)' : 'BASE PRICE (AMD)'}</span>
                <input
                  type="number"
                  min={0}
                  className="input numeric"
                  required
                  value={form.basePrice}
                  onChange={(e) => set('basePrice', Number(e.target.value))}
                />
              </label>
            </div>

            <label className="field">
              <span className="field__label">{isHy ? 'ՆԿԱՐԱԳՐՈՒԹՅՈՒՆ (EN)' : 'DESCRIPTION (EN)'}</span>
              <textarea className="textarea" rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} />
            </label>

            <label className="field">
              <span className="field__label">{isHy ? 'ՆԿԱՐԱԳՐՈՒԹՅՈՒՆ (HY)' : 'DESCRIPTION (HY)'}</span>
              <textarea
                className="textarea"
                rows={3}
                lang="hy"
                value={form.descriptionHy}
                onChange={(e) => set('descriptionHy', e.target.value)}
              />
            </label>

            <label className="field">
              <span className="field__label">{isHy ? 'ՆՇԱՆՆԵՐ' : 'BADGES'}</span>
              <input className="input" value={form.badges} onChange={(e) => set('badges', e.target.value)} />
              <span className="field__hint">{isHy ? 'Ստորակետով բաժանված' : 'Comma separated'}</span>
            </label>

            <label className="field">
              <span className="field__label">{isHy ? 'ՈՒՄ ՀԱՄԱՐ' : 'AUDIENCE'}</span>
              <select className="input" value={form.audience} onChange={(e) => set('audience', e.target.value as ProductForm['audience'])}>
                {(['UNISEX', 'WOMEN', 'MEN', 'KIDS'] as const).map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </label>

            <fieldset className="field" disabled={!form.customizationEnabled}>
              <span className="field__label">{isHy ? 'ԹՈՒՅԼԱՏՐՎԱԾ ՏՊԱԳՐՈՒԹՅԱՆ ԿՈՂՄԵՐ' : 'PRINT ZONES CUSTOMERS MAY USE'}</span>
              <div className="flex gap-4">
                {(['FRONT', 'BACK'] as const).map((side) => (
                  <label key={side} className="check">
                    <input
                      type="checkbox"
                      data-testid={'side-' + side}
                      checked={form.sides.includes(side)}
                      onChange={(e) => set('sides', e.target.checked ? [...new Set([...form.sides, side])] : form.sides.filter((s) => s !== side))}
                    />
                    <span>{side === 'FRONT' ? (isHy ? 'Դիմացի' : 'Front') : isHy ? 'Հետևի' : 'Back'}</span>
                  </label>
                ))}
              </div>
              <span className="field__hint">{isHy ? 'Անջատված կողմում հաճախորդը չի կարող տպել։' : 'Customers cannot print on a side that is switched off.'}</span>
            </fieldset>

            <div className="flex flex-wrap gap-4">
              {(
                [
                  ['active', isHy ? 'Ակտիվ' : 'Active'],
                  ['featured', isHy ? 'Ընտրված' : 'Featured'],
                  ['bestseller', isHy ? 'Հիթ' : 'Bestseller'],
                  ['customizationEnabled', isHy ? 'Դիզայնի հնարավորություն' : 'Customisable'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="check">
                  <input type="checkbox" checked={form[key]} onChange={(e) => set(key, e.target.checked)} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>
        </section>

        <section className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'ՏՊԱԳՐՈՒԹՅԱՆ ԳՆԵՐ' : 'Print pricing'}</h2>
          </div>
          <div className="chart-card__body field-grid field-grid--2">
            {(
              [
                ['frontPrint', isHy ? 'ԴԻՄԱՑ (AMD)' : 'FRONT (AMD)'],
                ['backPrint', isHy ? 'ՀԵՏԵՎ (AMD)' : 'BACK (AMD)'],
                ['premiumPrint', isHy ? 'ՊՐԵՄԻՈՒՄ (AMD)' : 'PREMIUM (AMD)'],
                ['minimumDpi', isHy ? 'ՆՎԱԶԱԳՈՒՅՆ DPI' : 'MINIMUM DPI'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="field">
                <span className="field__label">{label}</span>
                <input
                  type="number"
                  min={0}
                  className="input numeric"
                  value={form[key]}
                  onChange={(e) => set(key, Number(e.target.value))}
                />
              </label>
            ))}
          </div>
        </section>
      </form>

      {!isNew && query.data?.product.customization.enabled && (query.data.colors.length ?? 0) > 0 && (
        <StudioPhotos product={query.data.product} colors={query.data.colors} isHy={isHy} />
      )}

      {!isNew && (query.data?.variants.length ?? 0) > 0 && (
        <section className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'ՏԱՐԲԵՐԱԿՆԵՐ' : 'Variants'}</h2>
            <span className="meta numeric">{query.data!.variants.length}</span>
          </div>
          <div className="chart-card__body scroll-x">
            <table className="table" style={{ display: 'table' }}>
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>{isHy ? 'ԳՈՒՅՆ' : 'COLOR'}</th>
                  <th>{isHy ? 'ՉԱՓՍ' : 'SIZE'}</th>
                  <th>{isHy ? 'ԳԻՆ' : 'PRICE'}</th>
                  <th>{isHy ? 'ՊԱՀԵՍՏ' : 'STOCK'}</th>
                </tr>
              </thead>
              <tbody>
                {query.data!.variants.map((variant) => (
                  <tr key={variant.id}>
                    <td className="meta">{variant.sku}</td>
                    <td>
                      <span className="flex items-center gap-2">
                        <span
                          className="swatch pointer-events-none"
                          style={{ background: variant.colorHex }}
                          aria-hidden="true"
                        />
                        {variant.color}
                      </span>
                    </td>
                    <td>{variant.size}</td>
                    <td className="numeric">{formatPrice(variant.price + variant.priceModifier, locale)}</td>
                    <td className="numeric">
                      {variant.stock}
                      {variant.reserved > 0 && <span className="meta"> (−{variant.reserved})</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="field__hint mt-3">
              {isHy ? 'Պահեստը խմբագրվում է Պահեստ բաժնում։' : 'Stock is edited in the Inventory section.'}
            </p>
          </div>
        </section>
      )}
    </>
  )
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Sensible 300 DPI print geometry for a newly created product of each type. */
function defaultPrintAreas(type: Product['type']): Record<string, PrintAreaSpec> {
  const tee: PrintAreaSpec = {
    widthPx: 3000,
    heightPx: 3600,
    widthMm: 254,
    heightMm: 304.8,
    placement: { topPct: 22, leftPct: 33, widthPct: 34, heightPct: 34 },
  }
  const hoodieFront: PrintAreaSpec = {
    widthPx: 2800,
    heightPx: 3200,
    widthMm: 237,
    heightMm: 271,
    placement: { topPct: 21, leftPct: 34, widthPct: 32, heightPct: 30.5 },
  }

  if (type === 'HOODIE') return { FRONT: hoodieFront, BACK: { ...tee, placement: { ...tee.placement, topPct: 17 } } }
  return { FRONT: tee, BACK: { ...tee, placement: { ...tee.placement, topPct: 19 } } }
}
