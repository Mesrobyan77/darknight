import { homeSpot } from '../../lib/garments'
import { useCallback, useEffect, useRef, useState, useId } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'

import { ApiError, api, uploadFile } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { formatBytes } from '../../lib/format'
import { useEditorStore, type SideKey } from '../../store/editor'
import { createId, type DesignObject } from '../../lib/design'
import { takePicture } from '../../lib/handoff'
import { toast } from '../../store/toast'
import { IconAlert, IconUpload } from '../ui/Icons'

interface UploadedAsset {
  id: string
  filename: string
  mime: string
  kind: 'RASTER' | 'VECTOR'
  width: number
  height: number
  size: number
  hasTransparency: boolean
  url: string
  thumbnailUrl?: string
  previewUrl?: string
}

const ACCEPT = 'image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg'
/** Effective resolution an uploaded picture is placed at when it cannot fill the default size. */
const SHARP_DPI = 170
const MAX_BYTES = 25 * 1024 * 1024

/**
 * Artwork upload.
 *
 * The upload is a real request with real progress, and a failure offers a retry rather
 * than disappearing. Vectors are kept as vectors: an SVG is fetched back as sanitized
 * markup and placed as vector data, never rasterized on the way in.
 */
export default function UploadPanel() {
  const { t, isHy } = useI18n()
  const inputRef = useRef<HTMLInputElement>(null)
  // The panel stands on the page twice, beside the garment and in the phone's sheet: each needs its own.
  const inputId = useId()
  const abortRef = useRef<AbortController | null>(null)

  const [dragging, setDragging] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [lastFile, setLastFile] = useState<File | null>(null)


  const library = useQuery({
    queryKey: ['design-assets'],
    queryFn: () => api.get<{ items: UploadedAsset[] }>('/uploads/design-assets'),
    staleTime: 30_000,
  })

  /** Places an uploaded asset on the canvas, sized to a sensible share of the print area. */
  const placeAsset = useCallback(
    async (asset: UploadedAsset, side: SideKey = useEditorStore.getState().side) => {
      const store = useEditorStore.getState()
      const printArea = store.printArea(side)
      if (!printArea) return
      // The upload took a moment: the picture still belongs to the side it was chosen for.
      const add = (object: DesignObject) => {
        store.setSide(side)
        store.addObject(object, { free: true })
      }

      const home = homeSpot(printArea, store.mockupUrl(side))
      let targetWidth = home.widthPx
      // A picture is placed no larger than the size at which it still prints sharp, so a
      // customer never has to understand "DPI": it simply arrives at a good size.
      let shrunk = false
      if (asset.kind !== 'VECTOR') {
        const sharpWidthPx = ((asset.width * 25.4) / SHARP_DPI / printArea.widthMm) * printArea.widthPx
        if (sharpWidthPx < targetWidth) {
          // Never tiny: from about 12 cm on, the customer decides.
          targetWidth = Math.max(sharpWidthPx, home.widthPx * 0.48)
          shrunk = true
        }
      }
      const ratio = asset.height / asset.width
      const width = targetWidth
      const height = targetWidth * ratio

      const base = {
        id: createId(),
        name: asset.filename,
        x: home.cx - width / 2,
        y: home.cy - height / 2,
        width,
        height,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        opacity: 1,
      }

      if (asset.kind === 'VECTOR') {
        // Vector artwork keeps its markup so it stays editable all the way to production.
        const { markup } = await api.get<{ markup: string }>('/uploads/design-assets/' + asset.id + '/svg')
        add({ ...base, type: 'svg', assetId: asset.id, markup } as DesignObject)
        toast.success(t('studio.vectorKept'))
        return
      }

      if (shrunk) {
        const sharp = targetWidth > home.widthPx * 0.481
        toast.info(
          !sharp
            ? isHy
              ? 'Նկարը փոքր է, ավելի որակյալն ավելի հստակ կտպվի։'
              : 'This picture is small. A higher quality one would print sharper.'
            : isHy
            ? 'Այս չափով նկարը հստակ կտպվի։ Ուզո՞ւմ ես ավելի մեծ՝ քաշիր անկյունից։'
            : 'At this size the picture prints sharp. Want it bigger? Drag a corner.',
        )
      }
      add({
        ...base,
        type: 'image',
        assetId: asset.id,
        naturalWidth: asset.width,
        naturalHeight: asset.height,
        src: asset.previewUrl ?? asset.url,
      } as DesignObject)
    },
    [t, isHy],
  )

  const upload = useCallback(
    async (file: File) => {
      setError(null)
      setLastFile(file)

      if (file.size > MAX_BYTES) {
        setError(
          isHy
            ? 'Ֆայլը չափազանց մեծ է (առավելագույնը ' + formatBytes(MAX_BYTES) + ')։'
            : 'That file is too large (maximum ' + formatBytes(MAX_BYTES) + ').',
        )
        return
      }

      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      setProgress(0)
      const side = useEditorStore.getState().side

      try {
        const result = await uploadFile<{ asset: UploadedAsset }>(
          '/uploads/design-assets',
          file,
          setProgress,
          controller.signal,
        )
        await placeAsset(result.asset, side)
        void library.refetch()
      } catch (err) {
        if ((err as Error).name === 'AbortError') return
        const message = err instanceof ApiError ? err.message : t('common.somethingWrong')
        setError(message)
        // On a phone the panel that did the work may be the one that is not in view.
        if (!inputRef.current?.offsetParent) toast.error(message)
      } finally {
        setProgress(null)
      }
    },
    [isHy, library, placeAsset, t],
  )

  // A picture already chosen on the home page goes straight onto the garment.
  const { productSlug } = useParams()
  const loaded = useEditorStore((s) => s.product?.slug)
  useEffect(() => {
    const file = loaded && loaded === productSlug && takePicture()
    if (file) void upload(file)
  }, [loaded, productSlug, upload])

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault()
      setDragging(false)
      const file = event.dataTransfer.files?.[0]
      if (file) void upload(file)
    },
    [upload],
  )

  return (
    <div className="tool-panel">
      <div
        className="dropzone"
        data-dragging={dragging}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="sr-only"
          id={inputId}
          data-testid="artwork-input"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void upload(file)
            e.target.value = ''
          }}
        />

        {progress === null ? (
          <>
            <IconUpload size={26} />
            <p className="dropzone__title">{t('studio.dropHere')}</p>
            <label htmlFor={inputId} className="btn btn--ghost btn--sm cursor-pointer">
              {t('studio.orBrowse')}
            </label>
            <p className="meta">{t('studio.accepted')}</p>
            <p className="field__hint">
              {isHy
                ? 'Հեռախոսով արված սովորական լուսանկարը բավական է։ Եթե նկարը փոքր է, չափը կհարմարեցնենք, որ հստակ տպվի։ Տպված գույնը կարող է մի փոքր տարբերվել էկրանից։'
                : 'An ordinary phone photo is enough. A small picture is resized so it prints sharp. Printed colours can differ slightly from your screen.'}
            </p>
          </>
        ) : (
          <div className="w-full">
            <p className="meta mb-2">
              {t('studio.uploading')} <span className="numeric">{progress}%</span>
            </p>
            <div className="progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
              <div className="progress__bar" style={{ width: progress + '%' }} />
            </div>
            <button
              type="button"
              className="btn btn--quiet btn--sm mt-2"
              onClick={() => abortRef.current?.abort()}
            >
              {t('common.cancel')}
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="notice notice--error" role="alert">
          <IconAlert size={16} />
          <div className="flex-1">
            <p>{error}</p>
            {lastFile && (
              <button type="button" className="btn btn--quiet btn--sm mt-1" onClick={() => void upload(lastFile)}>
                {t('common.retry')}
              </button>
            )}
          </div>
        </div>
      )}

      {(library.data?.items.length ?? 0) > 0 && (
        <div className="mt-5">
          <p className="eyebrow mb-3">{isHy ? 'Քո ֆայլերը' : 'Your uploads'}</p>
          <div className="asset-grid">
            {library.data!.items.map((asset) => (
              <button
                key={asset.id}
                type="button"
                className="asset"
                onClick={() => void placeAsset(asset)}
                title={asset.filename}
              >
                <img src={asset.thumbnailUrl ?? asset.url} alt={asset.filename} loading="lazy" />
                {asset.kind === 'VECTOR' && <span className="asset__tag">SVG</span>}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
