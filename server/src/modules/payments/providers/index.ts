import type { PaymentProvider as ProviderName } from '../../../types/enums.js'
import { badRequest } from '../../../lib/errors.js'
import { CashProvider } from './cash.provider.js'
import { ArcaProvider, IdramProvider, TelcellProvider } from './gateway.provider.js'
import type { PaymentProviderAdapter } from './types.js'

const registry = new Map<ProviderName, PaymentProviderAdapter>()

function build(): void {
  if (registry.size) return
  for (const provider of [IdramProvider(), TelcellProvider(), ArcaProvider(), new CashProvider()]) {
    registry.set(provider.name, provider)
  }
}

export function getPaymentProvider(name: ProviderName): PaymentProviderAdapter {
  build()
  const provider = registry.get(name)
  if (!provider) throw badRequest('Unknown payment method.')
  return provider
}

export function listPaymentProviders(): PaymentProviderAdapter[] {
  build()
  return [...registry.values()]
}

export type { PaymentProviderAdapter, PaymentIntent, PaymentInitResult } from './types.js'
