import { z } from 'zod'
import { DELIVERY_METHODS, PAYMENT_PROVIDERS } from '../../types/enums.js'
import { armenianPhone } from '../auth/auth.schema.js'

/** Armenian regions, used to validate regional delivery addresses. */
export const ARMENIAN_REGIONS = [
  'Երևան',
  'Արագածոտն',
  'Արարատ',
  'Արմավիր',
  'Գեղարքունիք',
  'Լոռի',
  'Կոտայք',
  'Շիրակ',
  'Սյունիք',
  'Վայոց ձոր',
  'Տավուշ',
] as const

export const checkoutSchema = z
  .object({
    customer: z.object({
      firstName: z.string().trim().min(1, 'First name is required').max(80),
      lastName: z.string().trim().min(1, 'Last name is required').max(80),
      phone: armenianPhone,
      // The shop confirms by phone, so an email is welcome but not needed to order.
      email: z.string().trim().toLowerCase().email('Enter a valid email address').optional(),
    }),
    delivery: z.object({
      method: z.enum(DELIVERY_METHODS),
      region: z.string().trim().max(80).optional(),
      city: z.string().trim().max(120).optional(),
      district: z.string().trim().max(120).optional(),
      street: z.string().trim().max(200).optional(),
      building: z.string().trim().max(40).optional(),
      apartment: z.string().trim().max(40).optional(),
      instructions: z.string().trim().max(500).optional(),
    }),
    paymentProvider: z.enum(PAYMENT_PROVIDERS),
    customerNote: z.string().trim().max(1000).optional(),
  })
  .superRefine((data, ctx) => {
    // Pickup needs no address; every delivered order does.
    if (data.delivery.method === 'PICKUP') return

    const require = (field: 'city' | 'street' | 'building', message: string) => {
      if (!data.delivery[field]) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['delivery', field], message })
      }
    }
    require('city', 'City is required for delivery')
    require('street', 'Street is required for delivery')
    require('building', 'Building number is required for delivery')

    if (data.delivery.method === 'REGIONS' && !data.delivery.region) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['delivery', 'region'], message: 'Region is required' })
    }
  })

export type CheckoutInput = z.infer<typeof checkoutSchema>
