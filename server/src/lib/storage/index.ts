import { env } from '../../config/env.js'
import { LocalStorageDriver } from './localDriver.js'
import { S3StorageDriver } from './s3Driver.js'
import { CloudinaryStorageDriver } from './cloudinaryDriver.js'
import type { StorageDriver } from './types.js'

let driver: StorageDriver | null = null

export function storage(): StorageDriver {
  if (!driver) {
    if (env.STORAGE_DRIVER === 's3') driver = new S3StorageDriver()
    else if (env.STORAGE_DRIVER === 'cloudinary') driver = new CloudinaryStorageDriver()
    else driver = new LocalStorageDriver()
  }
  return driver
}

export type { StorageDriver, PutOptions, StoredObject } from './types.js'
export { LocalStorageDriver } from './localDriver.js'
