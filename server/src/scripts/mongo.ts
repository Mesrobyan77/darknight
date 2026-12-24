import fs from 'node:fs'
import path from 'node:path'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { createLogger } from '../lib/logger.js'

const log = createLogger('mongo')

/**
 * Development MongoDB.
 *
 * Runs a real mongod on a fixed port with a persistent data directory, so the seed script
 * and the API server share one database and data survives restarts. Production connects to
 * a managed MongoDB through MONGODB_URI and never uses this script.
 */
async function main(): Promise<void> {
  const dbPath = path.resolve(process.cwd(), '.mongo-data')
  fs.mkdirSync(dbPath, { recursive: true })

  const port = Number(process.env.DEV_MONGO_PORT ?? 27017)

  const server = await MongoMemoryServer.create({
    // A busy computer can need well over the default ten seconds.
    instance: { launchTimeout: 90_000, port, dbPath, storageEngine: 'wiredTiger', dbName: 'darknight' },
  })

  log.info('development MongoDB ready at ' + server.getUri())
  log.info('data directory: ' + dbPath)
  log.info('press Ctrl+C to stop')

  const stop = async () => {
    log.info('stopping MongoDB')
    // Keep the data directory so the next start reuses the same database.
    await server.stop({ doCleanup: false, force: false })
    process.exit(0)
  }

  process.on('SIGINT', () => void stop())
  process.on('SIGTERM', () => void stop())
}

main().catch((err) => {
  log.error('could not start development MongoDB', err)
  process.exit(1)
})
