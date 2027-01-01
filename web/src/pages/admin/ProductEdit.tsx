import { Fragment, useEffect, useState, useRef } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { formatPrice } from '../../lib/format'
import { useAuthStore } from '../../store/auth'
import { toast } from '../../store/toast'
import type { Category, ColorGroup, PrintAreaSpec, Product, SizeChartRow } from '../../lib/types'
import { ErrorState, LoadingState } from '../../components/ui/Feedback'
import { useAdminPage } from './AdminLayout'
import { IconArrowLeft } from '../../components/ui/Icons'
import PrintMeasures, { type Profile } from '../../components/admin/PrintMeasures'
import StudioPhotos from '../../components/admin/StudioPhotos'
import ProductColors, { type AdminVariant } from '../../components/admin/ProductColors'
import { adminError } from '../../lib/adminError'
import { confirmDialog } from '../../store/confirm'

interface ProductForm {
  name: string
  nameHy: string
  slug: string
  description: string
  descriptionHy: string
  categoryId: string
  type: Product['type']
  /** Empty in a new product: a price nobody typed must not reach the shop. */
  basePrice: number | ''
  compareAtPrice?: number
  materials: string
  materialsHy: string
  care: string
  mediaStyle: Product['mediaStyle']
  sortOrder: number
  sizeChart: SizeChartRow[]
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

export const TYPE_HY: Record<Product['type'], string> = {
  T_SHIRT: 'Շապիկ',
  OVERSIZED: 'Լայն շապիկ',
  HOODIE: 'Հուդի',
  SWEATSHIRT: 'Սվիտշոթ',
  JACKET: 'Բաճկոն',
  COAT: 'Վերարկու',
  KNITWEAR: 'Տրիկոտաժ',
  ACCESSORY: 'Աքսեսուար',
}
const AUDIENCE_HY = { UNISEX: 'Բոլորի', WOMEN: 'Կանանց', MEN: 'Տղամարդկանց', KIDS: 'Մանկական' }
const CHART_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL']

export const askDelete = (isHy: boolean) =>
  confirmDialog({
    title: isHy ? 'Ջնջե՞լ այս ապրանքը' : 'Delete this product?',
    message: isHy ? 'Հետ բերել չի լինի։ Եթե ուզում ես միայն թաքցնել, սեղմիր «Թաքցնել»։' : 'This cannot be undone. To take it off the site only, hide it instead.',
    confirmLabel: isHy ? 'Ջնջել' : 'Delete',
    danger: true,
  })

export const deleteError = (error: unknown, isHy: boolean) =>
  isHy && error instanceof ApiError && error.code === 'CONFLICT'
    ? 'Այս ապրանքը պատվիրել են, դրա համար ջնջել չի լինի։ Թաքցրու այն։'
    : adminError(error, isHy)

const EMPTY: ProductForm = {
  name: '',
  nameHy: '',
  slug: '',
  description: '',
  descriptionHy: '',
  categoryId: '',
  type: 'T_SHIRT',
  basePrice: '',
  materials: '',
  materialsHy: '',
  care: '',
  mediaStyle: 'LIFESTYLE',
  sortOrder: 0,
  sizeChart: [],
  badges: '',
  featured: false,
  bestseller: false,
  active: false,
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
        product: Product & { active: boolean; sortOrder: number; production: Profile }
        variants: AdminVariant[]
        colors: ColorGroup[]
      }>('/admin/products/' + id),
    enabled: !isNew,
  })

  useAdminPage(
    {
      title: isNew ? 'New product' : (query.data?.product.name ?? 'Product'),
      titleHy: isNew ? undefined : query.data?.product.nameHy,
      crumbs: ['Dashboard', 'Products', isNew ? 'New' : (query.data?.product.slug ?? '')],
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
        compareAtPrice: product.compareAtPrice ?? undefined,
        materials: product.materials ?? '',
        materialsHy: product.materialsHy ?? '',
        care: product.care ?? '',
        mediaStyle: product.mediaStyle,
        sortOrder: product.sortOrder ?? 0,
        sizeChart: product.sizeChart ?? [],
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

  const canWrite = useAuthStore((s) => s.can('products:write'))
  const set = <K extends keyof ProductForm>(key: K, value: ProductForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }))

  /** Two quick presses must not make two products. */
  const sending = useRef(false)
  const save = useMutation({
    onSettled: () => {
      sending.current = false
    },
    mutationFn: () => {
      const existing = query.data?.product
      // Print areas are geometry, not copy: they are preserved as-is on an edit and
      // defaulted from the product type when a product is created.
      const printAreas =
        existing?.customization.printAreas ?? defaultPrintAreas(form.type)

      const body = {
        name: form.name.trim() || form.nameHy.trim(),
        nameHy: form.nameHy.trim() || form.name.trim(),
        slug: form.slug.trim(),
        description: form.description,
        descriptionHy: form.descriptionHy,
        categoryId: form.categoryId,
        type: form.type,
        audience: form.audience,
        basePrice: form.basePrice,
        compareAtPrice: form.compareAtPrice || null,
        materials: form.materials,
        materialsHy: form.materialsHy,
        care: form.care,
        mediaStyle: form.mediaStyle,
        sortOrder: form.sortOrder,
        sizeChart: form.sizeChart.filter((row) => row.width || row.length || row.sleeve),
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
      toast.success(!isNew || form.active ? (isHy ? 'Պահպանված է' : 'Saved') : isHy ? 'Պահպանված է։ Կայքում դեռ չի երևում։' : 'Saved. It is not in the shop yet.')
      if (isNew) navigate('/admin/products/' + result.product.id, { replace: true })
    },
    onError: (error) => toast.error(adminError(error, isHy)),
  })

  const remove = useMutation({
    mutationFn: () => api.delete('/admin/products/' + id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'products'] })
      toast.success(isHy ? 'Ապրանքը ջնջված է' : 'Product deleted')
      navigate('/admin/products')
    },
    onError: (error) => toast.error(deleteError(error, isHy)),
  })

  if (!isNew && query.isLoading) return <LoadingState />
  if (!isNew && query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />

  return (
    <>
      <Link to="/admin/products" className="link meta inline-flex w-fit items-center gap-2">
        <IconArrowLeft size={14} />
        {isHy ? 'Ապրանքներ' : 'Products'}
      </Link>

      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (sending.current) return
          sending.current = true
          save.mutate()
        }}
      >
        <section className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'Հիմնական' : 'Basics'}</h2>
            {!isNew && canWrite && (
              <button
                type="button"
                className="btn btn--sm ml-auto"
                disabled={remove.isPending}
                data-testid="product-delete"
                onClick={async () => {
                  if (await askDelete(isHy)) remove.mutate()
                }}
              >
                {isHy ? 'Ջնջել ապրանքը' : 'Delete product'}
              </button>
            )}
            <button type="submit" className="btn btn--primary btn--sm" data-busy={save.isPending} disabled={save.isPending || !canWrite}>
              {isHy ? 'Պահպանել' : 'Save'}
            </button>
          </div>
          <div className="chart-card__body grid gap-4">
            <div className="field-grid field-grid--2">
              <label className="field">
                <span className="field__label">{isHy ? 'Անվանում (EN)' : 'Name (EN)'}</span>
                <input
                  className="input"
                  required={!form.nameHy}
                  value={form.name}
                  onChange={(event) => {
                    set('name', event.target.value)
                    if (isNew) set('slug', slugify(event.target.value))
                  }}
                />
              </label>
              <label className="field">
                <span className="field__label">{isHy ? 'Անվանում (HY)' : 'Name (HY)'}</span>
                <input className="input" lang="hy" value={form.nameHy} onChange={(e) => set('nameHy', e.target.value)} />
              </label>
            </div>

            <div className="field-grid field-grid--2">
              <label className="field">
                <span className="field__label">{isHy ? 'Էջի հասցե (լատինատառ)' : 'SLUG'}</span>
                <input className="input" required value={form.slug} onChange={(e) => set('slug', slugify(e.target.value))} />
              </label>
              <label className="field">
                <span className="field__label">{isHy ? 'Կատեգորիա' : 'Category'}</span>
                <select className="select" value={form.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
                  {(categories.data?.items ?? []).map((category) => (
                    <option key={String(category._id)} value={String(category._id)}>
                      {isHy ? (category.nameHy ?? category.name) : category.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="field-grid field-grid--2">
              <label className="field">
                <span className="field__label">{isHy ? 'Տեսակ' : 'Type'}</span>
                <select className="select" value={form.type} onChange={(e) => set('type', e.target.value as Product['type'])}>
                  {TYPES.map((type) => (
                    <option key={type} value={type}>
                      {isHy ? TYPE_HY[type] : type.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field__label">{isHy ? 'Գին (AMD)' : 'Base price (AMD)'}</span>
                <input
                  type="number"
                  min={1}
                  className="input numeric"
                  required
                  value={form.basePrice}
                  onChange={(e) => set('basePrice', e.target.value === '' ? '' : Number(e.target.value))}
                />
              </label>
            </div>

            <label className="field">
              <span className="field__label">{isHy ? 'Նկարագրություն (EN)' : 'Description (EN)'}</span>
              <textarea className="textarea" rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} />
            </label>

            <label className="field">
              <span className="field__label">{isHy ? 'Նկարագրություն (HY)' : 'Description (HY)'}</span>
              <textarea
                className="textarea"
                rows={3}
                lang="hy"
                value={form.descriptionHy}
                onChange={(e) => set('descriptionHy', e.target.value)}
              />
            </label>

            <div className="field-grid field-grid--3">
              <label className="field">
                <span className="field__label">{isHy ? 'Հին գին՝ գծված (AMD)' : 'Old price, crossed out (AMD)'}</span>
                <input type="number" min={0} className="input numeric" value={form.compareAtPrice ?? ''} onChange={(e) => set('compareAtPrice', e.target.value ? Number(e.target.value) : undefined)} />
                <span className="field__hint">{isHy ? 'Դատարկ՝ առանց զեղչի' : 'Leave empty for no sale'}</span>
              </label>
              <label className="field">
                <span className="field__label">{isHy ? 'Հերթականություն' : 'Position'}</span>
                <input type="number" className="input numeric" value={form.sortOrder} onChange={(e) => set('sortOrder', Math.round(Number(e.target.value)))} />
                <span className="field__hint">{isHy ? 'Փոքր թիվը՝ ավելի վերև' : 'Smaller numbers come first'}</span>
              </label>
              <label className="field">
                <span className="field__label">{isHy ? 'Նկարի ձևը' : 'Photo style'}</span>
                <select className="select" value={form.mediaStyle} onChange={(e) => set('mediaStyle', e.target.value as Product['mediaStyle'])}>
                  <option value="LIFESTYLE">{isHy ? 'Լցնում է ամբողջ քարտը' : 'Fills the card'}</option>
                  <option value="MOCKUP">{isHy ? 'Ամբողջությամբ երևում է' : 'Shown whole'}</option>
                  <option value="STUDIO">{isHy ? 'Կտրված՝ միագույն ֆոնի վրա' : 'Cut out on a flat ground'}</option>
                </select>
              </label>
            </div>

            <div className="field-grid field-grid--3">
              {(
                [
                  ['materialsHy', isHy ? 'Կազմ (HY)' : 'Materials (HY)'],
                  ['materials', isHy ? 'Կազմ (EN)' : 'Materials (EN)'],
                  ['care', isHy ? 'Խնամք' : 'Care'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="field">
                  <span className="field__label">{label}</span>
                  <textarea className="textarea" rows={2} value={form[key]} onChange={(e) => set(key, e.target.value)} />
                </label>
              ))}
            </div>

            <div className="field">
              <span className="field__label">{isHy ? 'Չափսերի աղյուսակ (սմ)' : 'Size chart (cm)'}</span>
              <span className="field__hint">{isHy ? 'Չափիր փռված հագուստը։ Դատարկ տողերը կայքում չեն երևա։' : 'Measure the garment laid flat. Empty rows are not shown.'}</span>
              <div className="chart-grid">
                <span />
                <span className="meta">{isHy ? 'Լայնք' : 'Width'}</span>
                <span className="meta">{isHy ? 'Երկար.' : 'Length'}</span>
                <span className="meta">{isHy ? 'Թև' : 'Sleeve'}</span>
                {CHART_SIZES.map((size) => {
                  const row = form.sizeChart.find((x) => x.size === size)
                  return (
                    <Fragment key={size}>
                      <strong>{size}</strong>
                      {(['width', 'length', 'sleeve'] as const).map((key) => (
                        <input
                          key={key}
                          type="number"
                          min={0}
                          max={300}
                          step={0.5}
                          className="input numeric"
                          aria-label={size + ' ' + key}
                          value={row?.[key] ?? ''}
                          onChange={(e) => {
                            const next = { ...(row ?? { size }), [key]: e.target.value ? Number(e.target.value) : undefined }
                            set('sizeChart', CHART_SIZES.flatMap((s) => (s === size ? [next] : form.sizeChart.filter((x) => x.size === s))))
                          }}
                        />
                      ))}
                    </Fragment>
                  )
                })}
              </div>
            </div>

            <label className="field">
              <span className="field__label">{isHy ? 'Նշաններ' : 'Badges'}</span>
              <input className="input" value={form.badges} onChange={(e) => set('badges', e.target.value)} />
              <span className="field__hint">{isHy ? 'Ստորակետով բաժանված' : 'Comma separated'}</span>
            </label>

            <label className="field">
              <span className="field__label">{isHy ? 'Ում համար' : 'Audience'}</span>
              <select className="input" value={form.audience} onChange={(e) => set('audience', e.target.value as ProductForm['audience'])}>
                {(['UNISEX', 'WOMEN', 'MEN', 'KIDS'] as const).map((a) => (
                  <option key={a} value={a}>{isHy ? AUDIENCE_HY[a] : a}</option>
                ))}
              </select>
            </label>

            <fieldset className="field" disabled={!form.customizationEnabled}>
              <span className="field__label">{isHy ? 'Թույլատրված տպագրության կողմեր' : 'Print zones customers may use'}</span>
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
                  ['active', isHy ? 'Երևում է կայքում' : 'Active'],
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
            {!form.active && (
              <p className="field__hint">{isHy ? 'Ապրանքը թաքցված է։ Երբ նկարները, չափսերն ու պահեստը լրացնես, նշիր «Երևում է կայքում» և պահպանիր։' : 'The product is hidden. Once the photos, sizes and stock are in, tick “Active” and save.'}</p>
            )}
          </div>
        </section>

        <section className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'Տպագրության գներ' : 'Print pricing'}</h2>
          </div>
          <div className="chart-card__body field-grid field-grid--2">
            {(
              [
                ['frontPrint', isHy ? 'Դիմաց (AMD)' : 'Front (AMD)'],
                ['backPrint', isHy ? 'Հետև (AMD)' : 'Back (AMD)'],
                ['premiumPrint', isHy ? 'Պրեմիում (AMD)' : 'Premium (AMD)'],
                ['minimumDpi', isHy ? 'Նվազագույն DPI' : 'Minimum DPI'],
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

      {isNew && <p className="field__hint">{isHy ? 'Նախ պահպանիր, հետո կավելացնես գույները, նկարներն ու չափսերը։' : 'Save first, then add colours, photos and sizes.'}</p>}

      {!isNew && query.data && <ProductColors productId={query.data.product.id} basePrice={query.data.product.basePrice} variants={query.data.variants} />}

      {!isNew && query.data?.product.customization.enabled && (query.data.colors.length ?? 0) > 0 && (
        <StudioPhotos product={query.data.product} colors={query.data.colors} isHy={isHy} />
      )}

      {!isNew && query.data?.product.customization.enabled && (
        <PrintMeasures
          key={query.data.product.id + query.data.product.production.version}
          productId={query.data.product.id}
          slug={query.data.product.slug}
          saved={query.data.product.production}
          sizes={[...new Set(query.data.variants.map((v) => v.size))]}
        />
      )}

      {!isNew && (query.data?.variants.length ?? 0) > 0 && (
        <section className="chart-card">
          <div className="chart-card__head">
            <h2 className="chart-card__title">{isHy ? 'Տարբերակներ' : 'Variants'}</h2>
            <span className="meta numeric">{query.data!.variants.length}</span>
          </div>
          <div className="chart-card__body scroll-x">
            <table className="table" style={{ display: 'table' }}>
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>{isHy ? 'Գույն' : 'Color'}</th>
                  <th>{isHy ? 'Չափս' : 'Size'}</th>
                  <th>{isHy ? 'Գին' : 'Price'}</th>
                  <th>{isHy ? 'Պահեստ' : 'Stock'}</th>
                </tr>
              </thead>
              <tbody>
                {query.data!.variants.map((variant) => (
                  <tr key={variant.id} style={{ opacity: variant.active ? 1 : 0.5 }}>
                    <td className="meta">{variant.sku}</td>
                    <td>
                      <span className="flex items-center gap-2">
                        <span
                          className="swatch pointer-events-none"
                          style={{ background: variant.colorHex }}
                          aria-hidden="true"
                        />
                        {isHy ? variant.colorHy : variant.color}
                        {!variant.active && <span className="badge">{isHy ? 'Թաքցված' : 'Hidden'}</span>}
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
