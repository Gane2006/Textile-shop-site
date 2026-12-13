import { describe, it, expect } from "vitest"
import {
  normalizeBody,
  denormalizeVector,
  sizeRank,
  assessFit,
  fitRiskLevel,
  BODY_REF,
  type GarmentMeasurements,
} from "@/lib/fit/scoring"

describe("normalizeBody / denormalizeVector", () => {
  it("round-trips within tolerance", () => {
    const raw = { chest: 96, waist: 80, hip: 100, inseam: 81, shoulder: 45, height: 178 }
    const v = normalizeBody(raw)
    expect(v).toHaveLength(6)
    for (const n of v) { expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThanOrEqual(1) }
    const back = denormalizeVector(v)
    expect(back.chest).toBeCloseTo(96, 1)
    expect(back.height).toBeCloseTo(178, 1)
  })

  it("clamps out-of-range bodies into 0..1", () => {
    const v = normalizeBody({ chest: 9999, waist: -10, hip: 100, inseam: 81, shoulder: 45, height: 178 })
    expect(v[0]).toBe(1)
    expect(v[1]).toBe(0)
  })
})

describe("sizeRank", () => {
  it("orders standard sizes", () => {
    expect(sizeRank("XS")).toBeLessThan(sizeRank("S"))
    expect(sizeRank("S")).toBeLessThan(sizeRank("M"))
    expect(sizeRank("M")).toBeLessThan(sizeRank("L"))
    expect(sizeRank("3XL")).toBeGreaterThan(sizeRank("2XL"))
  })

  it("parses composite variant labels (order items store 'Size S · Floral')", () => {
    expect(sizeRank("Size S · Floral")).toBe(sizeRank("S"))
    expect(sizeRank("Size M · Floral")).toBe(sizeRank("M"))
    expect(sizeRank("Size S · Floral")).toBeLessThan(sizeRank("Size M · Floral"))
  })

  it("handles numeric and unknown labels without crashing", () => {
    expect(sizeRank("38")).toBe(138)
    expect(Number.isFinite(sizeRank("os-fa"))).toBe(true)
  })
})

const garment = (size: string, chest: number, stretchPct = 0): GarmentMeasurements => ({
  size, stretchPct, fitIntent: "true-to-size",
  chest, length: 72, sleeve: 62, waist: chest - 16, hip: chest + 4, inseam: 81, rise: 28, shoulder: 45,
})

describe("assessFit", () => {
  const vector = normalizeBody({ chest: 96, waist: 80, hip: 100, inseam: 81, shoulder: 45, height: 178 })

  it("returns empty assessment when no garment data", () => {
    const a = assessFit(vector, [])
    expect(a.recommendedSize).toBeNull()
    expect(a.results).toEqual([])
    expect(a.confidence).toBe("low")
  })

  it("recommends a size and scores sorted by sizeRank", () => {
    const a = assessFit(vector, [garment("M", 104), garment("S", 96), garment("L", 112)])
    expect(a.recommendedSize).not.toBeNull()
    const sizeOrder = a.results.map((r) => r.size)
    expect(sizeOrder).toEqual(["S", "M", "L"])
    for (const r of a.results) {
      expect(r.score).toBeGreaterThanOrEqual(0)
      expect(r.score).toBeLessThanOrEqual(100)
    }
  })

  it("slim preference scores slimmer ease than relaxed preference", () => {
    const slim = assessFit(vector, [garment("M", 100)], "slim")
    const relaxed = assessFit(vector, [garment("M", 100)], "relaxed")
    expect(slim.results[0]!.score).not.toBe(relaxed.results[0]!.score)
  })
})

describe("fitRiskLevel", () => {
  it("maps score bands and treats missing data as low risk", () => {
    expect(fitRiskLevel(null)).toBe("low")
    expect(fitRiskLevel(80)).toBe("low")
    expect(fitRiskLevel(60)).toBe("medium")
    expect(fitRiskLevel(40)).toBe("high")
  })
})

describe("BODY_REF", () => {
  it("covers sensible adult ranges", () => {
    expect(BODY_REF.chest[0]).toBeLessThan(BODY_REF.chest[1])
    expect(BODY_REF.height[1]).toBeGreaterThan(190)
  })
})
