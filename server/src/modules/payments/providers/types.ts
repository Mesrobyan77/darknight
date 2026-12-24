import type { PaymentProvider as ProviderName, PaymentStatus } from '../../../types/enums.js'

export interface PaymentIntent {
  orderId: string
  orderNumber: string
  amount: number
  currency: 'AMD'
  customer: { firstName: string; lastName: string; email?: string; phone: string }
  returnUrl: string
  cancelUrl: string
}

export interface PaymentInitResult {
  /** Provider-side identifier for this attempt. */
  providerRef: string
  status: PaymentStatus
  /** Hosted payment page the customer must be sent to, when the provider uses one. */
  redirectUrl?: string
  /**
   * True when this result came from a development adapter rather than a live provider.
   * A simulated result is never presented to the customer as a settled payment.
   */
  simulated: boolean
  message?: string
}

export interface WebhookResult {
  providerRef: string
  status: PaymentStatus
  amount?: number
  raw: unknown
}

/**
 * Contract every payment method implements. Order code depends only on this interface,
 * so connecting real Idram/Telcell/ArCa credentials later requires no changes outside the
 * provider class.
 */
export interface PaymentProviderAdapter {
  readonly name: ProviderName
  /** False until real credentials are present. Drives what the checkout UI is allowed to claim. */
  readonly configured: boolean
  /** True when the customer pays later rather than online. */
  readonly offline: boolean
  initiate(intent: PaymentIntent): Promise<PaymentInitResult>
  /** Verifies a provider callback. Must reject any payload whose signature does not match. */
  handleWebhook(headers: Record<string, unknown>, body: unknown): Promise<WebhookResult>
}
