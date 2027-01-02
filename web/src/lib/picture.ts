import { ApiError, refreshSession, uploadFile } from './api'

/** What the server takes as it is. */
const PLAIN = 'image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg'
const ALSO = ',.heic,.heif,.avif,.gif,.bmp,.tif,.tiff,.jfif'
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
/** An iPhone hands over a JPG by itself, unless the list says that its own format is welcome too. */
export const PICTURES = PLAIN + (apple ? '' : ALSO)
export const PHOTOS = PICTURES.replace('image/svg+xml,', '').replace(',.svg', '')

export const MAX_BYTES = 25 * 1024 * 1024
/** As many points as the server keeps of a picture: a whole garment needs no more. */
const MAX_POINTS = 16_000_000

type Kind = 'plain' | 'svg' | 'heic' | 'other'

/** Told by the first bytes: names and types lie, or are missing when a phone's app sends the file. */
async function kindOf(file: File): Promise<Kind> {
  const head = new Uint8Array(await file.slice(0, 64).arrayBuffer())
  const text = String.fromCharCode(...head)
  if (head[0] === 0xff && head[1] === 0xd8) return 'plain'
  if (text.startsWith('\x89PNG') || (text.startsWith('RIFF') && text.slice(8, 12) === 'WEBP')) return 'plain'
  if (text.slice(4, 8) === 'ftyp') return /heic|heix|hevc|heim|heis|mif1|msf1/.test(text.slice(8, 40)) && !text.slice(8, 40).includes('avif') ? 'heic' : 'other'
  if (/^\s*(\u00ef\u00bb\u00bf)?\s*(<\?xml|<svg|<!DOCTYPE svg|<!--)/i.test(text) || /\.svg$/i.test(file.name)) return 'svg'
  return 'other'
}

function open(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob)
  const image = new Image()
  return new Promise<HTMLImageElement>((resolve, reject) => {
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('not opened'))
    image.src = url
  }).finally(() => URL.revokeObjectURL(url))
}

/** The picture drawn anew: a JPG, or a PNG where something can be seen through it. */
async function redraw(image: CanvasImageSource, width: number, height: number, name: string): Promise<File> {
  const shrink = Math.min(1, Math.sqrt(MAX_POINTS / (width * height)))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.floor(width * shrink))
  canvas.height = Math.max(1, Math.floor(height * shrink))
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  let clear = false
  // A strip at a time: the whole picture at once would be held in memory twice.
  for (let y = 0; y < canvas.height && !clear; y += 256) {
    const { data } = ctx.getImageData(0, y, canvas.width, Math.min(256, canvas.height - y))
    for (let i = 3; i < data.length; i += 4) if (data[i] < 250) { clear = true; break }
  }
  const save = (type: string, quality?: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality))
  const blob = clear ? await save('image/png') : await save('image/jpeg', 0.95)
  canvas.width = canvas.height = 0 // a phone gives the memory back at once
  if (!blob) throw new Error('not drawn')
  return new File([blob], name.replace(/\.[^.]*$/, '') + (clear ? '.png' : '.jpg'), { type: blob.type })
}

/** The chosen file as the server and every later step can open it. Ordinary pictures are not touched. */
export async function prepared(file: File, smaller = false): Promise<File> {
  const kind = await kindOf(file)
  if (kind === 'svg' || (kind === 'plain' && !smaller && file.size <= MAX_BYTES)) return file
  try {
    const image = await open(file)
    return await redraw(image, image.naturalWidth, image.naturalHeight, file.name)
  } catch {
    if (kind !== 'heic') return file // the server opens a few more kinds, and has words for the rest
  }
  // Only Apple's browsers open their own format; for the others the opener is fetched, once it is needed.
  const { heicTo } = await import('heic-to')
  const bitmap = await heicTo({ blob: file, type: 'bitmap' })
  try {
    return await redraw(bitmap, bitmap.width, bitmap.height, file.name)
  } finally {
    bitmap.close()
  }
}

/** Sends a picture. One the server finds too large goes again, smaller, without asking the customer. */
export async function sendPicture<T>(path: string, file: File, onProgress?: (percent: number) => void, signal?: AbortSignal): Promise<T> {
  const ready = await prepared(file).catch(() => file)
  if (signal?.aborted) throw new DOMException('Upload cancelled', 'AbortError')
  if (ready.size > MAX_BYTES) throw new ApiError(413, { code: 'IMAGE_TOO_LARGE', message: 'This picture is too large. Choose a smaller one.' })
  const send = async (picture: File) => {
    try {
      return await uploadFile<T>(path, picture, onProgress, signal)
    } catch (err) {
      // The sign-in lasts less than an hour; renewed, as every other request does.
      if (err instanceof ApiError && err.status === 401 && (await refreshSession())) return uploadFile<T>(path, picture, onProgress, signal)
      throw err
    }
  }
  try {
    return await send(ready)
  } catch (err) {
    if (!(err instanceof ApiError) || err.code !== 'IMAGE_TOO_LARGE') throw err
    const less = await prepared(file, true)
    if (less === file) throw err
    return send(less)
  }
}
