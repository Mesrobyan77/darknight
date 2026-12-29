import mongoose from 'mongoose'
import { env } from './env.js'
import { createLogger } from '../lib/logger.js'

const log = createLogger('db')

let memoryServer: { stop: () => Promise<unknown> } | null = null

/**
 * Connects to MongoDB.
 *
 * When MONGODB_URI is not configured outside production we start an ephemeral in-memory
 * MongoDB so the platform is runnable on a machine without a local mongod. Production
 * always requires a real connection string — we never silently fall back there.
 */
export async function connectDatabase(): Promise<string> {
  mongoose.set('strictQuery', true)
  // No single question may hold the database: it is stopped and the request fails instead of hanging.
  mongoose.set('maxTimeMS', 15_000)

  let uri = env.MONGODB_URI

  if (!uri) {
    if (env.isProd) {
      throw new Error('MONGODB_URI is required in production. Refusing to start with an ephemeral database.')
    }
    log.warn('MONGODB_URI is not set — starting an in-memory MongoDB (data is not persisted between restarts)')
    const { MongoMemoryServer } = await import('mongodb-memory-server')
    const mem = await MongoMemoryServer.create({ instance: { dbName: env.MONGODB_DB } })
    memoryServer = mem
    uri = mem.getUri()
  }

  await mongoose.connect(uri, {
    dbName: env.MONGODB_DB,
    serverSelectionTimeoutMS: 10_000,
    socketTimeoutMS: 45_000,
    maxPoolSize: 20,
  })

  mongoose.connection.on('error', (err) => log.error('connection error', err))
  mongoose.connection.on('disconnected', () => log.warn('disconnected'))

  log.info(`connected to ${mongoose.connection.host}/${mongoose.connection.name}`)
  return uri
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.connection.close()
  if (memoryServer) {
    await memoryServer.stop()
    memoryServer = null
  }
}

/** True when the connected deployment supports multi-document transactions (replica set / mongos). */
export function supportsTransactions(): boolean {
  const topology = (mongoose.connection as unknown as { client?: { topology?: { description?: { type?: string } } } })
    .client?.topology?.description?.type
  return topology === 'ReplicaSetWithPrimary' || topology === 'Sharded'
}
