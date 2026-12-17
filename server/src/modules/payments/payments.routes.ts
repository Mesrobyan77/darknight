import { Router } from 'express'
import { z } from 'zod'
import { ah } from '../../lib/asyncHandler.js'
import { badRequest, notFound } from '../../lib/errors.js'
import { validateBody } from '../../middleware/validate.js'
import { Order } from '../../models/Order.js'
import { Payment } from '../../models/Payment.js'
import { PAYMENT_PROVIDERS } from '../../types/enums.js'
import { getPaymentSettings } from '../settings/settings.service.js'
import { getPaymentProvider, listPaymentProviders } from './providers/index.js'
import { transitionOrder } from '../orders/orderStatus.service.js'
import { createLogger } from '../../lib/logger.js'

const log = createLogger('payments')
export const paymentsRouter = Router()

/** Payment methods the checkout may offer, with their real connection status. */
paymentsRouter.get(
  '/methods',
  ah(async (_req, res) => {
    const settings = await getPaymentSettings()
    const adapters = new Map(listPaymentProviders().map((p) => [p.name, p]))

    res.json({
      methods: settings.providers
        .filter((p) => p.active)
        .map((p) => {
          const adapter = adapters.get(p.provider)
          return {
            provider: p.provider,
            label: p.label,
            labelHy: p.labelHy,
            offline: adapter?.offline ?? false,
            // False means the provider has no credentials yet and will refuse the payment.
            available: adapter?.configured ?? false,
          }
        }),
    })
  }),
)

/** Restarts payment for an order that was created but not paid. */
paymentsRouter.post(
  '/create',
  validateBody(
    z.object({
      orderNumber: z.string().trim().min(3),
      provider: z.enum(PAYMENT_PROVIDERS).optional(),
      trackingToken: z.string().trim().min(16).max(200).optional(),
    }),
  ),
  ah(async (req, res) => {
    const order = await Order.findOne({ orderNumber: req.body.orderNumber })
    // Same answer for "missing" and "not yours", so order numbers cannot be probed.
    const owned = order
      ? order.userId
        ? req.auth?.id === String(order.userId)
        : req.body.trackingToken === order.trackingToken
      : false
    if (!order || !owned) throw notFound('Order not found.')
    if (order.paymentStatus === 'PAID') throw badRequest('This order has already been paid.')
    if (order.status === 'CANCELLED') throw badRequest('This order was cancelled.')

    const providerName = req.body.provider ?? order.paymentProvider
    const provider = getPaymentProvider(providerName)
    const result = await provider.initiate({
      orderId: String(order._id),
      orderNumber: order.orderNumber,
      amount: order.totals.total,
      currency: 'AMD',
      customer: order.customer,
      returnUrl: req.headers.origin + '/checkout/complete?order=' + order.orderNumber,
      cancelUrl: req.headers.origin + '/checkout?cancelled=1',
    })

    order.paymentProvider = providerName
    await order.save()

    await Payment.create({
      orderId: order._id,
      provider: providerName,
      status: result.status,
      amount: order.totals.total,
      providerRef: result.providerRef,
      redirectUrl: result.redirectUrl,
      simulated: result.simulated,
    })

    res.json({ status: result.status, redirectUrl: result.redirectUrl, simulated: result.simulated })
  }),
)

/**
 * Provider callback. The signature is verified inside the adapter before anything is
 * trusted, and the charged amount is compared against the authoritative order total.
 */
paymentsRouter.post(
  '/webhook/:provider',
  ah(async (req, res) => {
    const parsed = z.enum(PAYMENT_PROVIDERS).safeParse(req.params.provider.toUpperCase())
    if (!parsed.success) throw notFound('Unknown payment provider.')

    const provider = getPaymentProvider(parsed.data)
    const result = await provider.handleWebhook(req.headers as Record<string, unknown>, req.body)

    if (!result.providerRef) throw badRequest('Webhook did not name a payment attempt.')
    const payment = await Payment.findOne({ providerRef: result.providerRef })
    if (!payment) throw notFound('No matching payment attempt.')

    // Gateways retry callbacks. A settled attempt is final: acknowledge the repeat without
    // appending events or re-running the order transition.
    if (payment.status === 'PAID') {
      res.json({ received: true, duplicate: true })
      return
    }

    const order = await Order.findById(payment.orderId)
    if (!order) throw notFound('Order not found.')

    // Fail closed: a PAID callback must state the amount, and it must match the order total.
    if (result.status === 'PAID' && result.amount !== order.totals.total) {
      payment.status = 'FAILED'
      payment.failureReason =
        'Amount mismatch: provider reported ' + (result.amount ?? 'no amount') + ', order total is ' + order.totals.total
      payment.events.push({ at: new Date(), type: 'AMOUNT_MISMATCH', payload: result.raw })
      await payment.save()
      log.error('amount mismatch on ' + order.orderNumber)
      res.json({ received: true })
      return
    }

    payment.status = result.status
    payment.events.push({ at: new Date(), type: result.status, payload: result.raw })
    if (result.status === 'PAID') payment.paidAt = new Date()
    await payment.save()

    order.paymentStatus = result.status
    await order.save()

    // A settled payment confirms the order and releases it into production.
    if (result.status === 'PAID' && order.status === 'PENDING') {
      await transitionOrder(String(order._id), 'CONFIRMED', { label: 'payment:' + provider.name }, 'Payment received')
    }

    res.json({ received: true })
  }),
)
