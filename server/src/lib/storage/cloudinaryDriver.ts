import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary'
import { env } from '../../config/env.js'
import { notFound } from '../errors.js'
import { PART_BYTES, noteFor, partKey, readNote, split } from './inParts.js'
import type { PutOptions, StorageDriver, StoredObject } from './types.js'

/**
 * Cloudinary-backed storage. Credentials come from CLOUDINARY_URL (cloudinary://key:secret@cloud).
 *
 * Every object is stored as a raw resource under its storage key, so bytes are kept exactly
 * (SVG and PDF included) and nothing is transformed. Public objects use the `upload` delivery
 * type and are linked directly. Private objects use the `authenticated` type: they are never
 * linked publicly and are read by the server through a signed URL.
 */
const RESOURCE = 'raw' as const
const DELIVERY = { public: 'upload', private: 'authenticated' } as const

/** A hiccup on the way is tried twice more; a refusal (wrong key, file too large) is not. */
async function again<T>(work: () => Promise<T>): Promise<T> {
  for (let n = 1; ; n++) {
    try {
      return await work()
    } catch (err) {
      const code = (err as { http_code?: number }).http_code
      if (n === 3 || (code && code < 500 && code !== 429 && code !== 420 && code !== 499)) throw err
      await new Promise((r) => setTimeout(r, 700 * n))
    }
  }
}

export class CloudinaryStorageDriver implements StorageDriver {
  readonly name = 'cloudinary'

  constructor() {
    if (!env.CLOUDINARY_URL) {
      throw new Error('STORAGE_DRIVER=cloudinary requires CLOUDINARY_URL')
    }
    cloudinary.config({ secure: true })
  }

  async put(key: string, body: Buffer, options: PutOptions): Promise<StoredObject> {
    // Public files are linked directly, so they have to stay in one piece; they are all small.
    if (body.length > PART_BYTES && options.visibility === 'private') {
      const parts = split(body)
      for (const [n, part] of parts.entries()) await this.send(partKey(key, n), part, options.visibility)
      // Last, so that a file half sent is never taken for a whole one.
      await this.send(key, noteFor(parts.length, body.length), options.visibility)
    } else await this.send(key, body, options.visibility)
    return { key, size: body.length, contentType: options.contentType }
  }

  private send(key: string, body: Buffer, visibility: 'public' | 'private'): Promise<unknown> {
    return again(
      () =>
        new Promise<UploadApiResponse>((resolve, reject) => {
          const stream = cloudinary.uploader.upload_stream(
            {
              resource_type: RESOURCE,
              type: DELIVERY[visibility],
              public_id: key,
              overwrite: true,
              invalidate: true,
              use_filename: false,
              unique_filename: false,
              timeout: 60_000,
            },
            (err, result) => (err || !result ? reject(err ?? new Error('Cloudinary upload failed')) : resolve(result)),
          )
          stream.end(body)
        }),
    )
  }

  async get(key: string): Promise<Buffer> {
    const body = await this.fetch(key)
    const note = readNote(body)
    if (!note) return body
    const parts: Buffer[] = []
    for (let n = 0; n < note.parts; n++) parts.push(await this.fetch(partKey(key, n)))
    const whole = Buffer.concat(parts)
    if (whole.length !== note.size) throw new Error('A stored file came back incomplete: ' + key)
    return whole
  }

  private async fetch(key: string): Promise<Buffer> {
    // Private first, then public: the caller does not always know which delivery type was used.
    for (const visibility of ['private', 'public'] as const) {
      const url = cloudinary.url(key, {
        resource_type: RESOURCE,
        type: DELIVERY[visibility],
        sign_url: visibility === 'private',
        secure: true,
      })
      const body = await again(async () => {
        // A request that never answers would hold up every file behind it.
        const response = await fetch(url, { signal: AbortSignal.timeout(60_000) })
        if (response.ok) return Buffer.from(await response.arrayBuffer())
        if (response.status >= 500 || response.status === 429) throw Object.assign(new Error('Cloudinary answered ' + response.status), { http_code: response.status })
        return null
      })
      if (body) return body
    }
    throw notFound('Stored object not found')
  }

  async delete(key: string): Promise<void> {
    const note = await this.fetch(key).then(readNote, () => null)
    for (let n = 0; n < (note?.parts ?? 0); n++) await this.remove(partKey(key, n))
    await this.remove(key)
  }

  private async remove(key: string): Promise<void> {
    for (const visibility of ['public', 'private'] as const) {
      await cloudinary.uploader
        .destroy(key, { resource_type: RESOURCE, type: DELIVERY[visibility], invalidate: true })
        .catch(() => undefined)
    }
  }

  async exists(key: string): Promise<boolean> {
    for (const visibility of ['public', 'private'] as const) {
      try {
        await cloudinary.api.resource(key, { resource_type: RESOURCE, type: DELIVERY[visibility] })
        return true
      } catch {
        // Not under this delivery type; try the next one.
      }
    }
    return false
  }

  url(key: string, visibility: 'public' | 'private' = 'public'): string {
    if (visibility === 'private') {
      return env.PUBLIC_BASE_URL + '/api/uploads/file/' + encodeURIComponent(key)
    }
    return cloudinary.url(key, { resource_type: RESOURCE, type: DELIVERY.public, secure: true })
  }
}
