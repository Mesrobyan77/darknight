export interface StoredObject {
  key: string
  size: number
  contentType: string
}

export interface PutOptions {
  contentType: string
  /** Public objects may be served without an authorization check. */
  visibility: 'public' | 'private'
  cacheControl?: string
}

/**
 * Object storage abstraction. Development uses the local disk driver; production is
 * expected to use an S3-compatible service. Nothing outside this module knows which.
 */
export interface StorageDriver {
  readonly name: string
  put(key: string, body: Buffer, options: PutOptions): Promise<StoredObject>
  get(key: string): Promise<Buffer>
  delete(key: string): Promise<void>
  exists(key: string): Promise<boolean>
  /** Absolute URL used by the browser. Private objects are served through the API. */
  url(key: string, visibility?: 'public' | 'private'): string
}
