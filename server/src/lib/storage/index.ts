import { env } from '../../config/env.js'
import { LocalStorageDriver } from './localDriver.js'
import { S3StorageDriver } from './s3Driver.js'
import type { StorageDriver } from './types.js'

let driver: StorageDriver | null = null

export function storage(): StorageDriver {
  if (!driver) {
    driver = env.STORAGE_DRIVER === 's3' ? new S3StorageDriver() : new LocalStorageDriver()
  }
  return driver
}

export type { StorageDriver, PutOptions, StoredObject } from './types.js'
export { LocalStorageDriver } from './localDriver.js'
