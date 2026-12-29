import { Router } from 'express'
import { requireStaff } from '../../middleware/auth.js'
import { adminOrdersRouter } from './admin.orders.routes.js'
import { adminCatalogRouter } from './admin.catalog.routes.js'
import { adminInventoryRouter } from './admin.inventory.routes.js'
import { adminProductionRouter } from './admin.production.routes.js'
import { adminPrintRouter } from './admin.print.routes.js'
import { adminAnalyticsRouter } from './admin.analytics.routes.js'
import { adminMiscRouter } from './admin.misc.routes.js'
import { adminContentRouter } from '../content/content.routes.js'

export const adminRouter = Router()

/**
 * Every admin route sits behind this guard, and each individual route additionally
 * requires its specific permission. Hiding links in the UI is not part of this boundary.
 */
adminRouter.use(requireStaff)

adminRouter.use('/orders', adminOrdersRouter)
adminRouter.use('/inventory', adminInventoryRouter)
adminRouter.use('/production', adminProductionRouter)
adminRouter.use('/print', adminPrintRouter)
adminRouter.use('/analytics', adminAnalyticsRouter)
adminRouter.use('/', adminContentRouter)
adminRouter.use('/', adminCatalogRouter)
adminRouter.use('/', adminMiscRouter)
