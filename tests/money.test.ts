import { describe, it, expect } from "vitest"
import { convertFromUsdCents, convertCents, formatMoney, currencyFractionDigits, roundHalfUp } from "@/lib/money"
import { escapeHtml } from "@/lib/email-templates"

describe("currency conversion", () => {
  it("USD→USD is identity", () => {
    expect(convertCents(12345, "USD", "USD", {})).toBe(12345)
  })

  it("USD→INR applies rate with rounding to minor units", () => {
    const inr = convertFromUsdCents(10000, 83.2, "INR")
    expect(inr).toBe(832_000) // ₹8,320.00
  })

  it("JPY is zero-decimal", () => {
    expect(currencyFractionDigits("JPY")).toBe(0)
    expect(convertFromUsdCents(10000, 150, "JPY")).toBe(15_000)
  })

  it("cross-currency via USD round-trips approximately", () => {
    const rates = { INR: 83.2, EUR: 0.92 }
    const eur = convertCents(832_000, "INR", "EUR", rates)
    expect(eur).toBeCloseTo( convertCents(10000, "USD", "EUR", rates), -2 )
  })

  it("throws on missing FX rate rather than silently mispricing", () => {
    expect(() => convertCents(100, "EUR", "INR", {})).toThrow(/Missing FX rate/)
  })
})

describe("formatMoney", () => {
  it("formats USD with symbol and cents", () => {
    expect(formatMoney(12900, "USD")).toContain("129")
  })
  it("formats JPY without decimals", () => {
    expect(formatMoney(15000, "JPY")).not.toContain(".")
  })
})

describe("roundHalfUp", () => {
  it("rounds half away from zero", () => {
    expect(roundHalfUp(2.5)).toBe(3)
    expect(roundHalfUp(-2.5)).toBe(-3)
  })
})

describe("escapeHtml", () => {
  it("neutralizes injected markup in email templates", () => {
    expect(escapeHtml('<script>alert("x")</script>')).toBe("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;")
    expect(escapeHtml("a & b 'c'")).toBe("a &amp; b &#39;c&#39;")
  })
})
