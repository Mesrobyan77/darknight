import { env } from '../../config/env.js'
import { AppError } from '../errors.js'
import type { PutOptions, StorageDriver, StoredObject } from './types.js'

type S3Client = { send: (cmd: unknown) => Promise<Record<string, unknown>> }

/**
 * S3-compatible driver (AWS S3, MinIO, Cloudflare R2).
 *
 * The AWS SDK is loaded lazily so a development install is not forced to carry it. If the
 * driver is selected without the SDK present it fails loudly rather than silently
 * degrading to local disk.
 */
export class S3StorageDriver implements StorageDriver {
  readonly name = 's3'
  private client: S3Client | null = null

  private async sdk(): Promise<Record<string, unknown>> {
    // Resolved through a variable so the optional dependency is not a build-time requirement.
    const specifier = '@aws-sdk/client-s3'
    try {
      return (await import(specifier)) as Record<string, unknown>
    } catch {
      throw new AppError(
        500,
        'STORAGE_DRIVER_UNAVAILABLE',
        'STORAGE_DRIVER=s3 requires @aws-sdk/client-s3 to be installed.',
      )
    }
  }

  private async getClient(): Promise<S3Client> {
    if (this.client) return this.client
    const mod = await this.sdk()
    const Ctor = mod.S3Client as new (cfg: unknown) => S3Client
    this.client = new Ctor({
      region: env.S3_REGION,
      endpoint: env.S3_ENDPOINT || undefined,
      forcePathStyle: Boolean(env.S3_ENDPOINT),
      credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY },
    })
    return this.client
  }

  private async command(name: string, input: Record<string, unknown>): Promise<unknown> {
    const mod = await this.sdk()
    const Ctor = mod[name] as new (i: unknown) => unknown
    return new Ctor(input)
  }

  async put(key: string, body: Buffer, options: PutOptions): Promise<StoredObject> {
    const client = await this.getClient()
    await client.send(
      await this.command('PutObjectCommand', {
        Bucket: env.S3_BUCKET,
        Key: key,
        Body: body,
        ContentType: options.contentType,
        CacheControl: options.cacheControl ?? 'public, max-age=31536000, immutable',
        ACL: options.visibility === 'public' ? 'public-read' : 'private',
      }),
    )
    return { key, size: body.length, contentType: options.contentType }
  }

  async get(key: string): Promise<Buffer> {
    const client = await this.getClient()
    const res = await client.send(await this.command('GetObjectCommand', { Bucket: env.S3_BUCKET, Key: key }))
    const chunks: Uint8Array[] = []
    for await (const chunk of res.Body as AsyncIterable<Uint8Array>) chunks.push(chunk)
    return Buffer.concat(chunks)
  }

  async delete(key: string): Promise<void> {
    const client = await this.getClient()
    await client.send(await this.command('DeleteObjectCommand', { Bucket: env.S3_BUCKET, Key: key }))
  }

  async exists(key: string): Promise<boolean> {
    try {
      const client = await this.getClient()
      await client.send(await this.command('HeadObjectCommand', { Bucket: env.S3_BUCKET, Key: key }))
      return true
    } catch {
      return false
    }
  }

  url(key: string, visibility: 'public' | 'private' = 'public'): string {
    if (visibility === 'private') return env.PUBLIC_BASE_URL + '/api/uploads/file/' + encodeURIComponent(key)
    if (env.S3_ENDPOINT) return env.S3_ENDPOINT.replace(/\/+$/, '') + '/' + env.S3_BUCKET + '/' + key
    return 'https://' + env.S3_BUCKET + '.s3.' + env.S3_REGION + '.amazonaws.com/' + key
  }
}
