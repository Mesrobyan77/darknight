import sharp from 'sharp'
import { createApp } from './app.js'
import { connectDatabase, disconnectDatabase } from './config/db.js'
import { env } from './config/env.js'
import { BRAND } from './config/brand.js'
import { createLogger } from './lib/logger.js'
import { closePublicAccounts, ensureAdminAccess, addGarments, addGarmentColours, addNewPages, addReturnsPage, renameShop, replacePictures, syncStudioBases } from './startup.js'
import { forgetCatalog } from './lib/catalogMemory.js'
import { startExportWorker, stopExportWorker } from './jobs/exportWorker.js'
import { releaseStuckPackages } from './exports/package.js'


const log = createLogger('server')

// Memory, not speed, is what a small server runs out of: no pictures are kept for later, one thread.
sharp.cache(false)
sharp.concurrency(1)

async function main() {
  await connectDatabase()

  const app = createApp()
  const server = app.listen(env.PORT, () => {
    log.info(BRAND + ' API listening on http://localhost:' + env.PORT)
  })

  startExportWorker()
  void releaseStuckPackages().catch((err) => log.error('half made print packages not released', err))
  // None of these may stop the shop from opening.
  void ensureAdminAccess()
    // After it, so the owner's own password is already in place when the test ones are looked for.
    .then(() => (env.isProd ? closePublicAccounts() : 0))
    .catch((err) => log.error('admin access not applied', err))
  // These change the saved texts, so each waits for the one before.
  void renameShop()
    .catch((err) => log.error('old shop name not replaced', err))
    .then(replacePictures)
    .catch((err) => log.error('old pictures not replaced', err))
    .then(addNewPages)
    .catch((err) => log.error('new pages not linked', err))
    .then(addReturnsPage)
    .catch((err) => log.error('the page of return terms was not added', err))
  void syncStudioBases()
    .catch((err) => log.error('studio bases not refreshed', err))
    .then(addGarments)
    .then(addGarmentColours)
    .catch((err) => log.error('new garments not added', err))
    .finally(forgetCatalog)

  const shutdown = async (signal: string) => {
    log.info('received ' + signal + ', shutting down')
    stopExportWorker()
    server.close()
    await disconnectDatabase()
    process.exit(0)
  }

  process.on('SIGINT', () => void shutdown('SIGINT'))
  process.on('SIGTERM', () => void shutdown('SIGTERM'))
  process.on('unhandledRejection', (reason) => log.error('unhandled rejection', reason))
}

main().catch((err) => {
  log.error('failed to start', err)
  process.exit(1)
})
