import { formatInr } from "@/lib/money"

// Shared email snippets. Keep tiny — full templates live with their callers.
export const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;")

// Order amounts are stored as USD minor units; customer email shows INR.
export const moneyFromCents = (cents: number) => formatInr(cents)
