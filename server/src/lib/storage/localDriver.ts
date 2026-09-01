import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { env } from '../../config/env.js'
import { notFound } from '../errors.js'
import { LEADING_SEPARATORS } from '../regex.js'
import type { PutOptions, StorageDriver, StoredObject } from './types.js'

const ROOT = path.resolve(process.cwd(), env.STORAGE_LOCAL_DIR)

/** Rejects keys that could escape the storage root. */
function resolveKey(key: string): string {
  const normalized = path.normalize(key).replace(LEADING_SEPARATORS, '')
  const full = path.resolve(ROOT, normalized)
  if (!full.startsWith(ROOT + path.sep) && full !== ROOT) {
    throw new Error('Refusing to access a storage path outside the storage root')
  }
  return full
}

export class LocalStorageDriver implements StorageDriver {
  readonly name = 'local'

  async put(key: string, body: Buffer, options: PutOptions): Promise<StoredObject> {
    const full = resolveKey(key)
    await fs.mkdir(path.dirname(full), { recursive: true })
    await fs.writeFile(full, body)
    const meta = {
      contentType: options.contentType,
      visibility: options.visibility,
      checksum: createHash('sha256').update(body).digest('hex'),
      size: body.length,
    }
    await fs.writeFile(full + '.meta.json', JSON.stringify(meta))
    return { key, size: body.length, contentType: options.contentType }
  }

  async get(key: string): Promise<Buffer> {
    try {
      return await fs.readFile(resolveKey(key))
    } catch {
      throw notFound('Stored object not found')
    }
  }

  async delete(key: string): Promise<void> {
    const full = resolveKey(key)
    await fs.rm(full, { force: true })
    await fs.rm(full + '.meta.json', { force: true })
  }

  async exists(key: string): Promise<boolean> {
    try {
      await fs.access(resolveKey(key))
      return true
    } catch {
      return false
    }
  }

  url(key: string, visibility: 'public' | 'private' = 'public'): string {
    if (visibility === 'private') {
      return env.PUBLIC_BASE_URL + '/api/uploads/file/' + encodeURIComponent(key)
    }
    return env.PUBLIC_BASE_URL + '/uploads/' + key.split('/').map(encodeURIComponent).join('/')
  }
}
