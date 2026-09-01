import { randomUUID } from 'node:crypto'
import type { PaymentIntent, PaymentInitResult, PaymentProviderAdapter, WebhookResult } from './types.js'
import { badRequest } from '../../../lib/errors.js'

/**
 * Cash on delivery. There is no online settlement: the order is accepted as awaiting
 * payment and the courier collects. This is a real, complete flow, not a simulation.
 */
export class CashProvider implements PaymentProviderAdapter {
  readonly name = 'CASH' as const
  readonly configured = true
  readonly offline = true

  async initiate(intent: PaymentIntent): Promise<PaymentInitResult> {
    return {
      providerRef: 'cash-' + randomUUID(),
      status: 'PENDING',
      simulated: false,
      message: 'Payment will be collected on delivery for order ' + intent.orderNumber + '.',
    }
  }

  async handleWebhook(): Promise<WebhookResult> {
    throw badRequest('Cash on delivery does not receive payment callbacks.')
  }
}
