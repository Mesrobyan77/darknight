import { confirmDialog } from '../store/confirm'
import { Suspense, lazy, useCallback, useEffect, useState, useRef } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { gone, ApiError, api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { formatPrice } from '../lib/format'
import { useEditorStore } from '../store/editor'
import { useAuthStore } from '../store/auth'
import { toast } from '../store/toast'
import type { DeliveryOption, DesignSummary, DesignValidation, PriceBreakdownLine, Product, QuantityTier } from '../lib/types'
import { inkFor, type DesignObject } from '../lib/design'

import DesignCanvas from '../components/customizer/DesignCanvas'
import { givePicture, hasPicture } from '../lib/handoff'
import UploadPanel from '../components/customizer/UploadPanel'
import TextPanel from '../components/customizer/TextPanel'
import ElementsPanel from '../components/customizer/ElementsPanel'
import LayersPanel from '../components/customizer/LayersPanel'
import PropertiesPanel from '../components/customizer/PropertiesPanel'
import ProductOptions from '../components/customizer/ProductOptions'
import TemplatesPanel from '../components/customizer/TemplatesPanel'
import { GarmentChoices } from '../components/customizer/GarmentPicker'
import ReviewDialog, { type OrderSize } from '../components/customizer/ReviewDialog'
import { homeSpot, moveArtwork } from '../lib/garments'
import WrapNotice from '../components/customizer/WrapNotice'
import AsideNotice from '../components/customizer/AsideNotice'
import { tryOnTemplate } from '../lib/art'
import { useTemplates } from '../lib/content'
import { templateObjects } from '../components/customizer/artwork'
import { quantityDiscount } from '../lib/discount'
import { page } from '../lib/page'
import { clearDraft, readDraft, setAside, writeDraft } from '../lib/draft'
import { renderPreview } from '../components/customizer/previewRenderer'
import { ErrorState, GoneState, LoadingState, Seo } from '../components/ui/Feedback'
import {
  IconAlert,
  IconArrowLeft,
  IconCheck,
  IconLayers,
  IconMinus,
  IconPlus,
  IconRedo,
  IconShapes,
  IconSparkle,
  IconSliders,
  IconType,
  IconUndo,
  IconUpload,
} from '../components/ui/Icons'

// Asked for with the studio itself: failing later would cost the customer the design.
const sheetFile = import('../components/customizer/StudioSheet')
sheetFile.catch(() => undefined)
const StudioSheet = lazy(() => sheetFile)

type Tool = 'upload' | 'text' | 'templates' | 'elements' | 'layers' | 'properties' | 'product'

const TOOLS: Array<{ id: Tool; labelKey: string; Icon: typeof IconUpload }> = [
  { id: 'upload', labelKey: 'studio.upload', Icon: IconUpload },
  { id: 'text', labelKey: 'studio.text', Icon: IconType },
  { id: 'templates', labelKey: 'studio.templates', Icon: IconSparkle },
  { id: 'elements', labelKey: 'studio.elements', Icon: IconShapes },
  { id: 'layers', labelKey: 'studio.layers', Icon: IconLayers },
  { id: 'properties', labelKey: 'studio.properties', Icon: IconSliders },
]

type SavedSide = { width: number; height: number; objects: DesignObject[] }

// The 3D view brings its own library, so it is fetched only when asked for.
const Garment3D = page(() => import('../components/customizer/Garment3D'))

export default function Studio() {
  const { productSlug, designId } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { t, isHy, pick } = useI18n()
  const user = useAuthStore((s) => s.user)

  const [tool, setTool] = useState<Tool>('upload')
  const [mode, setMode] = useState<'2d' | '3d' | 'split'>('2d')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [reviewing, setReviewing] = useState(false)
  const [validation, setValidation] = useState<DesignValidation | null>(null)

  // A picture brought from the home page belongs on a fresh garment, never on a saved or ready design.
  useState(() => (designId || searchParams.has('template')) && givePicture(null))
  const store = useEditorStore()
  const objectsBySide = store.objects
  const {
    product,
    side,
    objects,
    zoom,
    dirty,
    designName,
    printConfiguration,
    quantity,
    premiumPrint,
  } = store

  // Decided on arrival: the address loses its parameters once a ready design is placed.
  const keepsDraft = useRef(!designId && !['template', 'art', 'text', 'item'].some((name) => searchParams.has(name)) && !hasPicture())

  /** Garments already opened on this visit: the design travels between them, and is not its own rival. */
  const visited = useRef(new Set<string>())
  /** How long the undo history was when a ready design had been laid down; anything longer is the customer's own work. */
  const readyAt = useRef(-1)

  /* ------------------------------ Load data ------------------------------- */

  const designQuery = useQuery({
    queryKey: ['design', designId],
    queryFn: () =>
      api.get<{
        design: DesignSummary & {
          canvas: { front: SavedSide; back: SavedSide }
        }
        assets: Array<{
          id: string
          kind: 'RASTER' | 'VECTOR'
          url: string
          previewUrl?: string
          markup?: string
        }>
        product: { slug: string }
        variant?: { color: string; size: string }
        validation: DesignValidation
      }>('/designs/' + designId),
    enabled: Boolean(designId),
  })

  const resolvedSlug =
    productSlug ?? designQuery.data?.product.slug

  const productQuery = useQuery({
    queryKey: ['product', resolvedSlug],
    queryFn: () => api.get<{ product: Product }>('/products/' + resolvedSlug),
    enabled: Boolean(resolvedSlug),
  })


  // Load the product into the editor once it arrives.
  useEffect(() => {
    const loaded = productQuery.data?.product
    if (!loaded) return

    // Another garment picked here keeps the colour and size chosen on the first one, where it has them.
    const was = visited.current.size > 0 ? useEditorStore.getState() : null
    const colorParam = searchParams.get('color') ?? designQuery.data?.variant?.color ?? was?.activeColor()?.color
    const colorIndex = colorParam
      ? Math.max(0, loaded.colors.findIndex((c) => c.color.toLowerCase() === colorParam.toLowerCase()))
      : 0

    const sizeParam = searchParams.get('size') ?? designQuery.data?.variant?.size ?? (was?.sizeConfirmed ? was.activeSize()?.size : undefined)
    const sizeIndex = loaded.colors[colorIndex]?.sizes.findIndex((s) => s.size === sizeParam && s.inStock) ?? -1

    // A new design begun here earlier comes back; a saved, ready or handed-over one is never touched.
    // Changing the garment carries the art across, so an older draft of the new one stays out.
    const empty = Object.values(useEditorStore.getState().objects).every((list) => list.length === 0)
    const draft = keepsDraft.current && empty ? readDraft(loaded.slug) : null
    if (!draft && !designId && !visited.current.has(loaded.slug)) setAside(loaded.slug)
    visited.current.add(loaded.slug)
    store.loadProduct(loaded, {
      colorIndex: draft && !colorParam && loaded.colors[draft.colorIndex] ? draft.colorIndex : colorIndex,
      sizeIndex: sizeIndex >= 0 ? sizeIndex : undefined,
    })
    if (draft) {
      useEditorStore.setState({ objects: draft.objects, printConfiguration: draft.printConfiguration, quantity: draft.quantity ?? 1, premiumPrint: draft.premiumPrint ?? false, dirty: true })
      toast.info(isHy ? 'Վերադարձրինք քո չավարտած ձևավորումը' : 'Your unfinished design is back')
    }
    // Intentionally keyed on identity only: reloading would discard in-progress work.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productQuery.data?.product?.id])

  /**
   * Restores a saved design.
   *
   * Renderable artwork is stripped when a design is saved — the asset id is the real
   * reference — so it is put back here from the resolved asset list before the objects
   * reach the canvas.
   */
  useEffect(() => {
    const data = designQuery.data
    const loaded = productQuery.data?.product
    if (!data || !loaded) return

    const assets = new Map(data.assets.map((asset) => [asset.id, asset]))
    const hydrate = (objects: DesignObject[]): DesignObject[] =>
      objects.map((object) => {
        if (object.type === 'image') {
          const asset = assets.get(object.assetId)
          return { ...object, src: asset?.previewUrl ?? asset?.url }
        }
        if (object.type === 'svg') {
          return { ...object, markup: assets.get(object.assetId)?.markup }
        }
        return object
      })

    // A design made before the whole garment became printable sat in a smaller box on the chest.
    const place = (key: 'FRONT' | 'BACK', saved?: SavedSide) => {
      const list = hydrate(saved?.objects ?? [])
      const area = useEditorStore.getState().printArea(key)
      if (!saved || !area || Math.abs(saved.width - area.widthPx) <= 1) return list
      return moveArtwork(
        list,
        { cx: saved.width / 2, cy: saved.height / 2 },
        homeSpot(area, useEditorStore.getState().mockupUrl(key)),
      )
    }

    store.loadDesign({
      designId: data.design.id,
      name: data.design.name,
      front: place('FRONT', data.design.canvas?.front),
      back: place('BACK', data.design.canvas?.back),
      printConfiguration: data.design.printConfiguration,
    })
    setValidation(data.validation)
    // Opened from the bag: as many pieces, printed the same way, as the line there says.
    const pieces = Number(searchParams.get('quantity'))
    if (pieces >= 1) useEditorStore.setState({ quantity: Math.min(99, Math.round(pieces)), premiumPrint: searchParams.get('premium') === '1' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [designQuery.data?.design?.id, productQuery.data?.product?.id])

  // Started on the home page: the word and drawing chosen there are already on the garment.
  const handedOver = useRef(false)
  const ready = useTemplates()
  useEffect(() => {
    // A design the shop made itself is only known once the site content has arrived.
    if (searchParams.has('template') && ready.isLoading) return
    const template =
      ready.templates.find((item) => item.id === searchParams.get('template')) ??
      (searchParams.has('art') || searchParams.has('text')
        ? tryOnTemplate(searchParams.get('art') ?? '', (searchParams.get('text') ?? '').slice(0, 40))
        : null)
    const state = useEditorStore.getState()
    const wanted = searchParams.get('side') ?? template?.side
    const side = wanted === 'BACK' && state.printArea('BACK') ? 'BACK' : 'FRONT'
    const area = state.printArea(side)
    if (!template || !area || designId || handedOver.current || state.product?.slug !== productSlug) return
    handedOver.current = true
    state.setSide(side)
    void templateObjects(template, homeSpot(area, state.mockupUrl(side)), inkFor(state.activeColor()?.colorHex)).then((list) => {
      if (searchParams.has('template')) readyAt.current = Infinity
      for (const object of list) useEditorStore.getState().addObject({ ...object, zIndex: undefined })
      if (searchParams.has('template')) readyAt.current = useEditorStore.getState().past.length
    }).catch(() => {
      toast.error(isHy ? 'Չստացվեց բացել այս դիզայնը։ Ընտրիր այն «Պատրաստի» բաժնից։' : 'This design could not be opened. Pick it under “Ready”.')
    }).finally(() => navigate('/studio/' + productSlug, { replace: true }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product, productSlug, designId, searchParams, navigate, ready.isLoading])

  useEffect(() => {
    if (!product || !hasPicture()) return
    setTool('upload')
    setSheetOpen(true)
  }, [product])

  // Something was just added: get the phone sheet out of the way so it can be seen.
  const objectCount = objects.FRONT.length + objects.BACK.length
  const previousCount = useRef(objectCount)
  useEffect(() => {
    if (objectCount > previousCount.current || (objectCount < previousCount.current && tool === 'properties')) setSheetOpen(false)
    previousCount.current = objectCount
  }, [objectCount])

  // What the server refused was about the design as it was then. Any change gets a new chance.
  useEffect(
    () =>
      useEditorStore.subscribe((state, before) => {
        if (state.objects !== before.objects || state.printConfiguration !== before.printConfiguration) setValidation(null)
      }),
    [],
  )

  const draftSaved = useRef(true)
  // Every change to a new design is kept until it reaches the cart.
  useEffect(
    () =>
      useEditorStore.subscribe((state, before) => {
        if (designId || !state.product || state.product.slug !== productSlug || !before.product) return
        if (state.objects === before.objects && state.printConfiguration === before.printConfiguration && state.colorIndex === before.colorIndex && state.quantity === before.quantity && state.premiumPrint === before.premiumPrint) return
        draftSaved.current = writeDraft(state.product.slug, { objects: state.objects, printConfiguration: state.printConfiguration, colorIndex: state.colorIndex, quantity: state.quantity, premiumPrint: state.premiumPrint, ready: state.past.length <= readyAt.current })
      }),
    [designId, productSlug],
  )

  // Reset the editor when the studio unmounts so the next visit starts clean.
  useEffect(() => () => useEditorStore.getState().reset(), [])

  /* ------------------------- Live server-side price ------------------------ */

  const variantId = store.activeSize()?.variantId

  const quote = useQuery({
    queryKey: ['quote', product?.id, variantId, quantity, printConfiguration, premiumPrint],
    enabled: Boolean(product && variantId),
    queryFn: () =>
      api.post<{ quote: { unitPrice: number; lineTotal: number; breakdown: PriceBreakdownLine[] } }>('/cart/quote', {
        productId: product!.id,
        variantId,
        quantity,
        printConfiguration,
        premiumPrint,
      }),
  })

  /* --------------------------------- Save ---------------------------------- */

  const buildPreviews = useCallback(async () => {
    const state = useEditorStore.getState()
    const front = state.printArea('FRONT')
    const back = state.printArea('BACK')

    const [frontPreview, backPreview] = await Promise.all([
      front && state.printConfiguration.front
        ? renderPreview({ garmentUrl: state.mockupUrl('FRONT'), objects: state.objects.FRONT, printArea: front })
        : Promise.resolve(undefined),
      back && state.printConfiguration.back
        ? renderPreview({ garmentUrl: state.mockupUrl('BACK'), objects: state.objects.BACK, printArea: back })
        : Promise.resolve(undefined),
    ])

    return { front: frontPreview, back: backPreview }
  }, [])

  /** The design about which it is already settled that it may change everywhere. */
  const sharedAnswer = useRef<string | null>(null)
  const adding = useRef(false)

  const save = useMutation({
    mutationFn: async () => {
      const payload = useEditorStore.getState().toPayload()
      if (!payload) throw new ApiError(400, { code: 'INCOMPLETE', message: t('common.somethingWrong') })

      const preview = await buildPreviews()
      const body = { ...payload, preview }
      let currentId = useEditorStore.getState().designId
      // Several lines of the bag may wear one design: changing it for one of them must not change the rest unasked.
      if (currentId && sharedAnswer.current !== currentId) {
        const bag = await api.get<{ items: Array<{ itemId: string; designId?: string }> }>('/cart').catch(() => null)
        const others = bag?.items.filter((line) => line.designId === currentId && line.itemId !== searchParams.get('item')) ?? []
        if (others.length > 0) {
          const all = await confirmDialog({
            title: isHy ? 'Փոխե՞լ նաև զամբյուղի մյուս հագուստների վրա' : 'Change it on the other garments in your bag too?',
            message: isHy ? 'Այս նույն դիզայնը զամբյուղում կա նաև ուրիշ հագուստի կամ չափսի վրա։' : 'The same design is also on another garment or size in your bag.',
            confirmLabel: isHy ? 'Բոլորի վրա' : 'On all of them',
            cancelLabel: isHy ? 'Միայն այս մեկի' : 'Only on this one',
          })
          if (!all) currentId = null
        }
        sharedAnswer.current = currentId
      }

      return currentId
        ? api.put<{ design: DesignSummary; validation: DesignValidation }>('/designs/' + currentId, body)
        : api.post<{ design: DesignSummary; validation: DesignValidation }>('/designs', body)
    },
    onSuccess: (result) => {
      useEditorStore.getState().setDesignId(result.design.id)
      useEditorStore.getState().markClean()
      sharedAnswer.current = result.design.id
      setValidation(result.validation)
      void queryClient.invalidateQueries({ queryKey: ['account'] })
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : t('common.somethingWrong')),
  })

  /* ------------------------------- Add to cart ----------------------------- */

  const addToCart = useMutation({
    mutationFn: async (sizes: OrderSize[]) => {
      let currentId = useEditorStore.getState().designId
      // The design must exist server-side before it can be ordered.
      if (!currentId || useEditorStore.getState().dirty) {
        const saved = await save.mutateAsync()
        currentId = saved.design.id
      }

      // One line per size. In order, because every request edits the same cart.
      for (const size of sizes) {
        await api.post('/cart/items', {
          productId: product!.id,
          variantId: size.variantId,
          designId: currentId,
          quantity: size.quantity,
          printConfiguration,
          premiumPrint,
        })
      }

      // Editing a line from the cart replaces it instead of ordering a second one.
      const replaced = searchParams.get('item')
      if (replaced) {
        await api.delete('/cart/items/' + replaced).catch(() =>
          toast.error(
            isHy
              ? 'Հին տարբերակը մնաց զամբյուղում։ Հեռացրու այն, եթե պետք չէ։'
              : 'The previous version is still in your cart. Remove it if you do not need it.',
          ),
        )
      }
    },
    onSuccess: () => {
      if (product) clearDraft(product.slug)
      setReviewing(false)
      void queryClient.invalidateQueries({ queryKey: ['cart'] })
      toast.success(isHy ? 'Ավելացվեց զամբյուղ' : 'Added to cart')
      navigate('/cart')
    },
    onError: (error) => {
      const message = error instanceof ApiError ? error.message : t('common.somethingWrong')
      toast.error(message)
      if (error instanceof ApiError && error.details) {
        const details = error.details as { issues?: DesignValidation['issues'] }
        if (details.issues) {
          setValidation({ valid: false, issues: details.issues })
          // What is wrong is on the garment, so the garment is what has to be seen.
          setReviewing(false)
          setSheetOpen(false)
          const at = details.issues.find((issue) => issue.severity === 'ERROR')?.side
          if (at) useEditorStore.getState().setSide(at)
        }
      }
    },
    onSettled: () => {
      adding.current = false
    },
  })

  /* ------------------------- Unsaved-work protection ----------------------- */

  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      // A new design is kept in the browser, so there is nothing to warn about unless that failed.
      if (!designId && productSlug && draftSaved.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty, designId, productSlug])

  /* --------------------------------- Render -------------------------------- */

  if (productQuery.isLoading || designQuery.isLoading) {
    return <LoadingState label={isHy ? 'Ստուդիան բացվում է...' : 'Opening the studio...'} />
  }

  if (!productSlug && !designId) {
    return (
      <div className="shell section picker">
        <Seo title={t('studio.title')} path="/studio" />
        <h1 className="sf-h2">{isHy ? 'Ինչի՞ վրա ես ուզում տպել' : 'What do you want to print on?'}</h1>
        <p className="picker__lead">
          {isHy ? 'Ընտրիր հագուստը։ Հետո կարող ես փոխել՝ նկարդ չի կորչի։' : 'Pick a garment. You can change it later without losing your artwork.'}
        </p>
        <GarmentChoices />
      </div>
    )
  }

  if (productQuery.isError) {
    return (
      <div className="shell section">
        {gone(productQuery.error) ? <GoneState to="/studio" /> : <ErrorState error={productQuery.error} onRetry={() => productQuery.refetch()} />}
      </div>
    )
  }

  if (!product && productQuery.data) return <LoadingState />

  if (!product) {
    return (
      <div className="shell section">
        <ErrorState
          error={new Error(isHy ? 'Այս ապրանքը հասանելի չէ։' : 'This product is not available.')}
        />
      </div>
    )
  }

  const errors = validation?.issues.filter((i) => i.severity === 'ERROR') ?? []
  const openTool = (next: Tool) => {
    setTool(next)
    setSheetOpen(true)
  }

  const toolPanel = (
    <>
      {tool === 'upload' && <UploadPanel />}
      {tool === 'text' && <TextPanel />}
      {tool === 'templates' && <TemplatesPanel />}
      {tool === 'elements' && <ElementsPanel />}
      {tool === 'layers' && <LayersPanel />}
      {tool === 'properties' && <PropertiesPanel />}
      {tool === 'product' && (
        <div className="tool-panel">
          <ProductOptions />
        </div>
      )}
    </>
  )

  return (
    <div className="studio">
      <Seo title={t('studio.title') + ' — ' + pick(product, 'name')} noindex path="/studio" />

      {/* ------------------------------- Top bar ------------------------------ */}
      <header className="studio__top">
        <Link
          to={'/product/' + product.slug}
          className="icon-btn"
          aria-label={t('studio.exit')}
          onClick={(event) => {
            if (!dirty) return
            event.preventDefault()
            const target = '/product/' + product.slug
            void confirmDialog({
              title: isHy ? 'Չպահպանված փոփոխություններ կան։' : 'You have unsaved changes.',
              message: isHy ? 'Դուրս գալու դեպքում դրանք կկորչեն։' : 'They will be lost if you leave.',
              confirmLabel: isHy ? 'Դուրս գալ' : 'Leave',
              cancelLabel: isHy ? 'Մնալ' : 'Stay',
              danger: true,
            }).then((ok) => ok && navigate(target))
          }}
        >
          <IconArrowLeft />
        </Link>

        <div className="studio__title">
          <strong>{designName && !/ — custom( \(\d+\))?$/.test(designName) ? designName : pick(product, 'name')}</strong>
          <span>
            {store.activeColor() && pick(store.activeColor()!, 'color')}
            {store.sizeConfirmed && <span className="slash">·</span>}
            {store.sizeConfirmed && store.activeSize()?.size}
            {dirty && <span className="slash">•</span>}
            {dirty && (isHy ? 'չպահպանված' : 'unsaved')}
          </span>
        </div>

        {store.allowedSides().length > 1 && (
        <div className="side-switch" role="group" aria-label={t('studio.printSides')}>
          {(['FRONT', 'BACK'] as const).filter((value) => store.allowedSides().includes(value)).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={side === value}
              data-has-art={objects[value].length > 0}
              onClick={() => store.setSide(value)}
            >
              {value === 'FRONT' ? t('studio.front') : t('studio.back')}
            </button>
          ))}
        </div>
        )}

        <button
          type="button"
          className="icon-btn"
          onClick={() => store.undo()}
          disabled={!store.canUndo()}
          aria-label={t('studio.undo')}
          title={t('studio.undo') + ' (Ctrl+Z)'}
        >
          <IconUndo />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => store.redo()}
          disabled={!store.canRedo()}
          aria-label={t('studio.redo')}
          title={t('studio.redo') + ' (Ctrl+Shift+Z)'}
        >
          <IconRedo />
        </button>

        <button
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={() => save.mutate(undefined, { onSuccess: () => toast.success(t('studio.saved')) })}
          data-busy={save.isPending}
          disabled={save.isPending}
          aria-label={!dirty && !save.isPending ? t('studio.saved') : undefined}
          title={!dirty && !save.isPending ? t('studio.saved') : undefined}
        >
          {save.isPending ? t('studio.saving') : dirty ? t('studio.save') : <IconCheck size={15} />}
        </button>
      </header>

      {/* ---------------------------- Desktop left ---------------------------- */}
      <aside className="studio__left">
        <div className="tabs" role="tablist">
          {TOOLS.filter((item) => item.id !== 'properties').map(({ id, labelKey, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-pressed={tool === id}
              aria-selected={tool === id}
              onClick={() => setTool(id)}
            >
              <Icon size={17} />
              {t(labelKey)}
            </button>
          ))}
        </div>
        <div className="studio__scroll">{tool !== 'properties' ? toolPanel : <LayersPanel />}</div>
      </aside>

      {/* ------------------------------- Canvas ------------------------------- */}
      <div className="studio__canvas" data-mode={mode} data-issue={errors.length > 0 || undefined}>
        <DesignCanvas garmentUrl={store.mockupUrl()} />
        {mode !== '2d' && (
          <Suspense fallback={null}>
            <Garment3D />
          </Suspense>
        )}
        <div className="studio__mode" role="group" aria-label={isHy ? 'Դիտելու ձևը' : 'How to view'}>
          {(['2d', '3d', 'split'] as const).map((m) => (
            <button key={m} type="button" className="studio__mode-btn" data-mode={m} data-testid={'mode-' + m} aria-pressed={mode === m} onClick={() => setMode(m)}>
              {m === 'split' ? (isHy ? 'Կողք կողքի' : 'Side by side') : m.toUpperCase()}
            </button>
          ))}
        </div>

        <div className="zoom">
          <button type="button" onClick={() => store.setZoom(zoom + 0.15)} aria-label={t('studio.zoom') + ' +'}>
            <IconPlus size={15} />
          </button>
          <button type="button" onClick={() => store.setZoom(1)} disabled={zoom === 1} aria-label={t('studio.reset')}>
            {Math.round(zoom * 100)}
          </button>
          <button type="button" onClick={() => store.setZoom(zoom - 0.15)} aria-label={t('studio.zoom') + ' -'}>
            <IconMinus size={15} />
          </button>
        </div>

        <WrapNotice />
        {!designId && product && <AsideNotice slug={product.slug} />}

        {errors.length > 0 && (
          <div className="studio__issues" role="alert">
            <IconAlert size={15} />
            <span>
              {errors[0].side && (errors[0].side === 'BACK' ? t('studio.back') : t('studio.front')) + '. '}
              {isHy ? errors[0].messageHy : errors[0].message}
            </span>
          </div>
        )}
      </div>

      {/* ---------------------------- Desktop right --------------------------- */}
      <aside className="studio__right">
        <div className="tabs">
          <button type="button" aria-pressed>
            <IconSliders size={17} />
            {t('studio.properties')}
          </button>
        </div>
        <div className="studio__scroll">
          <PropertiesPanel />
          <div className="tool-panel border-t border-line">
            <ProductOptions />
          </div>
        </div>
        <PurchaseBar
          total={quote.data?.quote.lineTotal}
          breakdown={quote.data?.quote.breakdown}
          busy={addToCart.isPending || save.isPending}
          disabled={errors.length > 0 || objectCount === 0 || !store.activeColor()?.sizes.some((size) => size.inStock)}
          onAdd={() => setReviewing(true)}
        />
      </aside>

      {/* ----------------------- Mobile dock and purchase --------------------- */}
      <div className="studio__purchase-mobile">
        <nav className="dock" aria-label={t('studio.title')}>
          {TOOLS.map(({ id, labelKey, Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={sheetOpen && tool === id}
              onClick={() => openTool(id)}
            >
              <Icon size={19} />
              {t(labelKey)}
            </button>
          ))}
        </nav>
        <PurchaseBar
          total={quote.data?.quote.lineTotal}
          breakdown={quote.data?.quote.breakdown}
          busy={addToCart.isPending || save.isPending}
          disabled={errors.length > 0 || objectCount === 0 || !store.activeColor()?.sizes.some((size) => size.inStock)}
          onAdd={() => setReviewing(true)}
          onOpenOptions={() => openTool('product')}
        />
      </div>

      <AnimatePresence>
        {sheetOpen && (
          <Suspense fallback={null}>
            <StudioSheet
              title={t(TOOLS.find((item) => item.id === tool)?.labelKey ?? 'studio.product')}
              onClose={() => setSheetOpen(false)}
            >
              {toolPanel}
            </StudioSheet>
          </Suspense>
        )}
      </AnimatePresence>

      {reviewing && (
        <ReviewDialog
          buildPreview={async () => {
            const previews = await buildPreviews()
            const { objects: art } = useEditorStore.getState()
            // Only sides that carry artwork, unless nothing does.
            const sides = [art.FRONT.length ? previews.front : undefined, art.BACK.length ? previews.back : undefined]
            return sides.filter((url): url is string => Boolean(url))
          }}
          total={quote.data?.quote.lineTotal}
          breakdown={quote.data?.quote.breakdown}
          busy={addToCart.isPending || save.isPending}
          onConfirm={(sizes) => {
            // Two quick presses are one order.
            if (adding.current) return
            adding.current = true
            addToCart.mutate(sizes)
          }}
          onClose={() => setReviewing(false)}
        />
      )}

      {(() => {
        const empty = Object.values(objectsBySide).every((list) => list.length === 0)
        if (empty) {
          return (
            <p className="studio__hint" data-testid="studio-howto">
              {isHy
                ? 'Սեղմիր «Իմ նկարը» կամ «Տեքստ»։ Սխալվելուց մի վախեցիր, ամեն ինչ կարելի է հետ բերել։'
                : 'Tap “Upload” or “Text”. Do not worry about mistakes, everything can be undone.'}
            </p>
          )
        }
        return null
      })()}
      {!user && !Object.values(objectsBySide).every((list) => list.length === 0) && (
        <motion.p
          className="studio__hint"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6 }}
        >
          {isHy ? 'Մուտք գործիր՝ դիզայնը պահպանելու համար։' : 'Sign in to keep this design in your library.'}
        </motion.p>
      )}
    </div>
  )
}

/* ------------------------------ Purchase bar -------------------------------- */

function PurchaseBar({
  total,
  breakdown,
  busy,
  disabled,
  onAdd,
  onOpenOptions,
}: {
  total?: number
  breakdown?: PriceBreakdownLine[]
  busy: boolean
  disabled: boolean
  onAdd: () => void
  onOpenOptions?: () => void
}) {
  const { t, locale, isHy } = useI18n()
  const quantity = useEditorStore((s) => s.quantity)
  const shop = useQuery({
    queryKey: ['delivery-options'],
    queryFn: () => api.get<{ methods: DeliveryOption[]; quantityTiers?: QuantityTier[] }>('/settings/delivery'),
  })
  const { percent, discount } = quantityDiscount(shop.data?.quantityTiers, quantity, total ?? 0)

  // On a computer the options are already in view, so the price is only words there.
  const Price = onOpenOptions ? 'button' : 'div'

  return (
    <div className="purchase">
      <Price
        type={onOpenOptions && 'button'}
        className="purchase__price text-left"
        onClick={onOpenOptions}
        title={breakdown?.map((line) => (isHy ? line.labelHy : line.label) + ': ' + line.amount).join('\n')}
      >
        <strong>{total !== undefined ? formatPrice(total - discount, locale) : '—'}</strong>
        <span>
          {quantity > 1 ? quantity + ' × ' : ''}
          {breakdown && breakdown.length > 1
            ? (quantity > 1 ? '(' : '') +
              breakdown.map((line) => formatPrice(line.amount, locale).replace(' AMD', '')).join(' + ') +
              (isHy ? ' տպագրություն' : ' incl. printing') +
              (quantity > 1 ? ')' : '')
            : isHy
              ? 'ներառյալ տպագրությունը'
              : 'incl. printing'}
          {discount > 0 ? (isHy ? ' · զեղչ −' : ' · discount −') + percent + '%' : ''}
        </span>
      </Price>

      <button
        type="button"
        className="btn btn--primary"
        onClick={onAdd}
        data-busy={busy}
        disabled={busy || disabled}
      >
        {t('product.addToCart')}
      </button>
    </div>
  )
}
