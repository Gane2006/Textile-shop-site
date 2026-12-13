export const ORDER_TIMELINE = [
  {
    key: "pending",
    label: "Order placed",
    description: "We have received your order and are confirming payment.",
  },
  {
    key: "processing",
    label: "Preparing your order",
    description: "Your pieces are being picked, checked and packed.",
  },
  {
    key: "shipped",
    label: "Shipped",
    description: "Your parcel has left our studio and is on its way.",
  },
  {
    key: "delivered",
    label: "Delivered",
    description: "Your order has arrived. We hope it fits beautifully.",
  },
] as const

export type OrderTimelineKey = (typeof ORDER_TIMELINE)[number]["key"]

const STATUS_LABELS: Record<string, string> = {
  pending: "Order placed",
  processing: "Processing",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  refunded: "Refunded",
}

const STATUS_RANK: Record<string, number> = {
  pending: 0,
  processing: 1,
  shipped: 2,
  delivered: 3,
  cancelled: -1,
  refunded: -1,
}

export function normalizeOrderStatus(status: string) {
  return status.trim().toLowerCase()
}

export function orderStatusLabel(status: string) {
  const normalized = normalizeOrderStatus(status)
  return STATUS_LABELS[normalized] ?? normalized.replace(/_/g, " ")
}

export function orderStatusRank(status: string) {
  return STATUS_RANK[normalizeOrderStatus(status)] ?? 0
}

export function isOrderClosed(status: string) {
  const normalized = normalizeOrderStatus(status)
  return normalized === "cancelled" || normalized === "refunded"
}

export function trackingCarrier(trackingNumber: string | null | undefined) {
  if (!trackingNumber) return null
  const value = trackingNumber.replace(/\s+/g, "").toUpperCase()
  if (value.startsWith("1Z") || /^UPS/.test(value)) return "UPS"
  if (/^[0-9]{20,22}$/.test(value)) return "USPS"
  if (/^[0-9]{12}$/.test(value)) return "FedEx"
  if (/^[A-Z0-9]{10}$/.test(value)) return "DHL"
  return null
}

export function maskEmail(email: string) {
  const [local, domain] = email.split("@")
  if (!domain) return "your email"
  const visible = local.slice(0, 1)
  return `${visible}${"*".repeat(Math.max(2, local.length - 1))}@${domain}`
}
