import type { OrderStatus } from '../../lib/types'

/** Groups the nine order states into four tones the customer can read at a glance. */
export function statusTone(status: OrderStatus): 'pending' | 'active' | 'done' | 'cancelled' {
  if (status === 'CANCELLED') return 'cancelled'
  if (status === 'DELIVERED') return 'done'
  if (status === 'PENDING') return 'pending'
  return 'active'
}

const LABELS: Record<OrderStatus, { en: string; hy: string }> = {
  PENDING: { en: 'Pending', hy: 'Սպասում է' },
  CONFIRMED: { en: 'Confirmed', hy: 'Հաստատված' },
  IN_PRODUCTION: { en: 'In production', hy: 'Արտադրության մեջ' },
  PRINTING: { en: 'Printing', hy: 'Տպագրվում է' },
  QUALITY_CHECK: { en: 'Quality check', hy: 'Որակի ստուգում' },
  READY: { en: 'Ready', hy: 'Պատրաստ' },
  SHIPPED: { en: 'Shipped', hy: 'Ուղարկված' },
  DELIVERED: { en: 'Delivered', hy: 'Առաքված' },
  CANCELLED: { en: 'Cancelled', hy: 'Չեղարկված' },
}

export function statusLabel(status: OrderStatus, locale: 'hy' | 'en'): string {
  return LABELS[status]?.[locale] ?? status
}

export function StatusPill({ status, locale }: { status: OrderStatus; locale: 'hy' | 'en' }) {
  return (
    <span className="status" data-tone={statusTone(status)}>
      {statusLabel(status, locale)}
    </span>
  )
}
