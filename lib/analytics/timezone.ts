export const DEFAULT_SHOP_TIMEZONE = "Asia/Kolkata"

export type DatePreset =
  | "today"
  | "yesterday"
  | "7d"
  | "30d"
  | "this_month"
  | "prev_month"
  | "custom"
  | "yearly"

export interface DateRangeResult {
  preset: DatePreset
  fromDate: string // YYYY-MM-DD in shop timezone
  toDate: string   // YYYY-MM-DD in shop timezone
  startUtc: Date
  endUtc: Date     // exclusive upper bound (next day 00:00:00 in shop timezone)
  timezone: string
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/**
 * Format a UTC Date into YYYY-MM-DD in the given IANA timezone.
 * Uses en-CA which formats as YYYY-MM-DD deterministically.
 */
export function toShopDateKey(date: Date, timeZone = DEFAULT_SHOP_TIMEZONE): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date)
}

export function toShopMonthKey(date: Date, timeZone = DEFAULT_SHOP_TIMEZONE): string {
  return toShopDateKey(date, timeZone).slice(0, 7)
}

/**
 * Compute UTC offset in milliseconds for a given IANA timezone at a reference instant.
 */
function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(date)

  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
  const hour = get("hour") === 24 ? 0 : get("hour")
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), hour, get("minute"), get("second"))
  return asUtc - date.getTime()
}

/**
 * Convert a shop-local YYYY-MM-DD at 00:00:00 to a UTC Date.
 */
export function shopDateStartToUtc(dateStr: string, timeZone = DEFAULT_SHOP_TIMEZONE): Date {
  const [y, m, d] = dateStr.split("-").map(Number)
  const approxUtc = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0))
  const offset = getTimeZoneOffsetMs(approxUtc, timeZone)
  return new Date(approxUtc.getTime() - offset)
}

export function addDaysToDateKey(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays))
  return dt.toISOString().slice(0, 10)
}

export function isValidDateKey(value: string | undefined | null): value is string {
  if (!value || !DATE_RE.test(value)) return false
  const [y, m, d] = value.split("-").map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

export function resolveDateRange(
  input: {
    preset?: string | null
    from?: string | null
    to?: string | null
    year?: string | null
    now?: Date
    timeZone?: string
  } = {},
): { ok: true; range: DateRangeResult } | { ok: false; error: string } {
  const timeZone = input.timeZone || DEFAULT_SHOP_TIMEZONE
  const now = input.now ?? new Date()
  const todayKey = toShopDateKey(now, timeZone)
  const presetRaw = (input.preset ?? "30d") as DatePreset
  const validPresets: DatePreset[] = [
    "today",
    "yesterday",
    "7d",
    "30d",
    "this_month",
    "prev_month",
    "custom",
    "yearly",
  ]
  const preset: DatePreset = validPresets.includes(presetRaw) ? presetRaw : "30d"

  let fromDate = todayKey
  let toDate = todayKey

  switch (preset) {
    case "today":
      fromDate = todayKey
      toDate = todayKey
      break
    case "yesterday":
      fromDate = addDaysToDateKey(todayKey, -1)
      toDate = fromDate
      break
    case "7d":
      fromDate = addDaysToDateKey(todayKey, -6)
      toDate = todayKey
      break
    case "30d":
      fromDate = addDaysToDateKey(todayKey, -29)
      toDate = todayKey
      break
    case "this_month":
      fromDate = `${todayKey.slice(0, 7)}-01`
      toDate = todayKey
      break
    case "prev_month": {
      const [y, m] = todayKey.split("-").map(Number)
      const firstOfThisMonth = new Date(Date.UTC(y, m - 1, 1))
      const lastOfPrevMonth = new Date(firstOfThisMonth.getTime() - 86_400_000)
      const prevYm = lastOfPrevMonth.toISOString().slice(0, 7)
      fromDate = `${prevYm}-01`
      toDate = lastOfPrevMonth.toISOString().slice(0, 10)
      break
    }
    case "yearly": {
      const yr = input.year && /^\d{4}$/.test(input.year) ? input.year : todayKey.slice(0, 4)
      fromDate = `${yr}-01-01`
      toDate = yr === todayKey.slice(0, 4) ? todayKey : `${yr}-12-31`
      break
    }
    case "custom": {
      if (!isValidDateKey(input.from) || !isValidDateKey(input.to)) {
        return { ok: false, error: "Please select valid start and end dates (YYYY-MM-DD)." }
      }
      if (input.from > input.to) {
        return { ok: false, error: "Start date cannot be after end date." }
      }
      const startMs = Date.parse(input.from)
      const endMs = Date.parse(input.to)
      const diffDays = Math.round((endMs - startMs) / 86_400_000)
      if (diffDays > 731) {
        return { ok: false, error: "Custom date range cannot exceed 24 months (731 days)." }
      }
      fromDate = input.from
      toDate = input.to
      break
    }
  }

  const startUtc = shopDateStartToUtc(fromDate, timeZone)
  const nextDayKey = addDaysToDateKey(toDate, 1)
  const endUtc = shopDateStartToUtc(nextDayKey, timeZone)

  return {
    ok: true,
    range: {
      preset,
      fromDate,
      toDate,
      startUtc,
      endUtc,
      timezone: timeZone,
    },
  }
}

export function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number)
  if (!y || !m) return ym
  return new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, 1)),
  )
}
