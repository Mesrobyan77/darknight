import { Router } from 'express'
import { ah } from '../../lib/asyncHandler.js'
import { getDeliverySettings, getSetting } from './settings.service.js'
import { SETTING_KEYS } from '../../models/Setting.js'

export const publicSettingsRouter = Router()

/** Delivery options and prices come from the database, never from the React bundle. */
publicSettingsRouter.get(
  '/delivery',
  ah(async (_req, res) => {
    const settings = await getDeliverySettings()
    res.json({
      methods: settings.methods
        .filter((m) => m.active)
        .map((m) => ({
          method: m.method,
          label: m.label,
          labelHy: m.labelHy,
          price: m.price,
          freeAbove: m.freeAbove,
          estimatedDays: m.estimatedDays,
          estimatedDaysHy: m.estimatedDaysHy,
        })),
    })
  }),
)

publicSettingsRouter.get(
  '/store',
  ah(async (_req, res) => {
    res.json({ store: await getSetting(SETTING_KEYS.STORE) })
  }),
)
