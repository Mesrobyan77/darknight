import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { env } from '../../../config/env.js'
import { AppError, badRequest } from '../../../lib/errors.js'
import { createLogger } from '../../../lib/logger.js'
import type { PaymentProvider as ProviderName } from '../../../types/enums.js'
import type { PaymentIntent, PaymentInitResult, PaymentProviderAdapter, WebhookResult } from './types.js'

const log = createLogger('payments')

interface GatewayConfig {
  name: ProviderName
  merchantId: string
  secret: string
  /** Live hosted-payment endpoint. Used only when credentials are configured. */
  endpoint: string
  signatureHeader: string
}

/**
 * Shared implementation for Armenia's hosted payment gateways (Idram, Telcell, ArCa).
 *
 * All three follow the same shape: redirect the customer to a hosted page, then receive a
 * signed server-to-server callback. Without credentials the adapter refuses to pretend a
 * payment happened; it reports that the provider is unavailable so the customer can pick
 * another method.
 */
export class HostedGatewayProvider implements PaymentProviderAdapter {
  readonly offline = false

  constructor(private readonly config: GatewayConfig) {}

  get name(): ProviderName {
    return this.config.name
  }

  get configured(): boolean {
    return Boolean(this.config.merchantId && this.config.secret)
  }

  async initiate(intent: PaymentIntent): Promise<PaymentInitResult> {
    if (!this.configured) {
      // Never fabricate a successful payment. The customer is told the truth.
      throw new AppError(
        503,
        'PAYMENT_PROVIDER_UNAVAILABLE',
        this.config.name +
          ' is not connected yet. Choose cash on delivery, or contact us to complete this order.',
      )
    }

    const providerRef = this.config.name.toLowerCase() + '-' + randomUUID()
    const params = new URLSearchParams({
      merchant: this.config.merchantId,
      order: intent.orderNumber,
      ref: providerRef,
      amount: String(intent.amount),
      currency: intent.currency,
      success_url: intent.returnUrl,
      cancel_url: intent.cancelUrl,
    })
    params.set('signature', this.sign(params.toString()))

    log.info('initiating ' + this.config.name + ' payment for ' + intent.orderNumber)
    return {
      providerRef,
      status: 'PENDING',
      redirectUrl: this.config.endpoint + '?' + params.toString(),
      simulated: false,
    }
  }

  async handleWebhook(headers: Record<string, unknown>, body: unknown): Promise<WebhookResult> {
    if (!this.configured) throw badRequest('This payment provider is not configured.')

    // The signature covers the exact bytes the gateway sent (raw body), never a re-serialized object.
    const payload = Buffer.isBuffer(body) ? body.toString('utf8') : typeof body === 'string' ? body : ''
    const signature = String(headers[this.config.signatureHeader] ?? '')
    if (!payload || !this.verify(payload, signature)) {
      throw new AppError(401, 'INVALID_SIGNATURE', 'Webhook signature verification failed.')
    }

    let data: Record<string, unknown>
    try {
      data = JSON.parse(payload) as Record<string, unknown>
    } catch {
      throw badRequest('Webhook payload is not valid JSON.')
    }
    const state = String(data.status ?? data.state ?? '').toUpperCase()
    const status =
      state === 'PAID' || state === 'SUCCESS' || state === 'OK'
        ? 'PAID'
        : state === 'FAILED' || state === 'DECLINED'
          ? 'FAILED'
          : state === 'CANCELLED'
            ? 'CANCELLED'
            : 'PENDING'

    return {
      providerRef: String(data.ref ?? data.providerRef ?? ''),
      status,
      amount: Number(data.amount ?? 0) || undefined,
      raw: data,
    }
  }

  private sign(payload: string): string {
    return createHmac('sha256', this.config.secret).update(payload).digest('hex')
  }

  /** Constant-time comparison so the signature check cannot be probed by timing. */
  private verify(payload: string, signature: string): boolean {
    const expected = Buffer.from(this.sign(payload), 'utf8')
    const received = Buffer.from(signature, 'utf8')
    if (expected.length !== received.length) return false
    return timingSafeEqual(expected, received)
  }
}

export const IdramProvider = () =>
  new HostedGatewayProvider({
    name: 'IDRAM',
    merchantId: env.IDRAM_MERCHANT_ID,
    secret: env.IDRAM_SECRET,
    endpoint: 'https://banking.idram.am/Payment/GetPayment',
    signatureHeader: 'x-idram-signature',
  })

export const TelcellProvider = () =>
  new HostedGatewayProvider({
    name: 'TELCELL',
    merchantId: env.TELCELL_SHOP_ID,
    secret: env.TELCELL_SECRET,
    endpoint: 'https://telcellmoney.am/invoices',
    signatureHeader: 'x-telcell-signature',
  })

export const ArcaProvider = () =>
  new HostedGatewayProvider({
    name: 'ARCA',
    merchantId: env.ARCA_MERCHANT_ID,
    secret: env.ARCA_SECRET,
    endpoint: 'https://ipay.arca.am/payment/rest/register.do',
    signatureHeader: 'x-arca-signature',
  })
