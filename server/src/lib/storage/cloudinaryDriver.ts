import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary'
import { env } from '../../config/env.js'
import { notFound } from '../errors.js'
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

export class CloudinaryStorageDriver implements StorageDriver {
  readonly name = 'cloudinary'

  constructor() {
    if (!env.CLOUDINARY_URL) {
      throw new Error('STORAGE_DRIVER=cloudinary requires CLOUDINARY_URL')
    }
    cloudinary.config({ secure: true })
  }

  async put(key: string, body: Buffer, options: PutOptions): Promise<StoredObject> {
    await new Promise<UploadApiResponse>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          resource_type: RESOURCE,
          type: DELIVERY[options.visibility],
          public_id: key,
          overwrite: true,
          invalidate: true,
          use_filename: false,
          unique_filename: false,
        },
        (err, result) => (err || !result ? reject(err ?? new Error('Cloudinary upload failed')) : resolve(result)),
      )
      stream.end(body)
    })
    return { key, size: body.length, contentType: options.contentType }
  }

  async get(key: string): Promise<Buffer> {
    // Private first, then public: the caller does not always know which delivery type was used.
    for (const visibility of ['private', 'public'] as const) {
      const url = cloudinary.url(key, {
        resource_type: RESOURCE,
        type: DELIVERY[visibility],
        sign_url: visibility === 'private',
        secure: true,
      })
      // A request that never answers would hold up every file behind it.
      const response = await fetch(url, { signal: AbortSignal.timeout(60_000) })
      if (response.ok) return Buffer.from(await response.arrayBuffer())
    }
    throw notFound('Stored object not found')
  }

  async delete(key: string): Promise<void> {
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
