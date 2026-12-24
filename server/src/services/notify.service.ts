import { env } from '../config/env.js'
import { createLogger } from '../lib/logger.js'

const log = createLogger('notify')

/**
 * Tells the shop about a new order in Telegram, when a bot is configured. Customer details
 * stay out of the message: they are one tap away in the admin panel.
 */
export async function notifyNewOrder(order: { id: string; orderNumber: string; total: number }): Promise<void> {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return
  try {
    const response = await fetch('https://api.telegram.org/bot' + env.TELEGRAM_BOT_TOKEN + '/sendMessage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        chat_id: env.TELEGRAM_CHAT_ID,
        text:
          'Նոր պատվեր ' + order.orderNumber + '\n' + order.total + ' AMD\n' +
          env.PUBLIC_BASE_URL + '/admin/orders/' + order.id,
      }),
    })
    if (!response.ok) log.error('Telegram refused the order message: ' + response.status)
  } catch {
    // The order is already saved. The error may hold the bot address, so it is not logged.
    log.error('could not reach Telegram for order ' + order.orderNumber)
  }
}
