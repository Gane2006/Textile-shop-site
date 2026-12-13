import { test, expect } from "@playwright/test"

/**
 * Owner request (2026-12-13): product name first, company/brand name below it —
 * on product cards, the PDP header, quick view and search suggestions.
 */

test("product card shows name above brand", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Best sellers", exact: true })).toBeVisible()

  const card = page
    .getByRole("group", { name: "Best sellers", exact: true })
    .locator("[data-product-card]")
    .first()
  await card.scrollIntoViewIfNeeded()

  const info = await card.evaluate((el) => {
    const nameEl = el.querySelector("h3")
    const brandEl = [...el.querySelectorAll("p")].find((p) => {
      const t = p.textContent?.trim() ?? ""
      return t.length > 0 && !t.startsWith("Sizes:") && !t.startsWith("Out of stock")
    })
    if (!nameEl || !brandEl) return null
    const n = nameEl.getBoundingClientRect()
    const b = brandEl.getBoundingClientRect()
    return {
      name: nameEl.textContent?.trim(),
      brand: brandEl.textContent?.trim(),
      nameTop: n.top,
      brandTop: b.top,
      nameBeforeInDom: Boolean(
        nameEl.compareDocumentPosition(brandEl) & Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    }
  })

  expect(info, "card should expose both a name heading and a brand line").not.toBeNull()
  expect(info!.nameBeforeInDom).toBe(true)
  expect(info!.nameTop).toBeLessThan(info!.brandTop)
})

test("PDP shows product name above brand", async ({ page }) => {
  await page.goto("/products/relaxed-linen-shirt")
  const heading = page.getByRole("heading", { level: 1 })
  await expect(heading).toBeVisible()

  const info = await heading.evaluate((h1) => {
    const scope = h1.parentElement?.parentElement
    const brandEl = scope?.querySelector("p")
    if (!brandEl) return null
    const h = h1.getBoundingClientRect()
    const b = brandEl.getBoundingClientRect()
    return {
      brand: brandEl.textContent?.trim(),
      nameTop: h.top,
      brandTop: b.top,
      nameBeforeInDom: Boolean(
        h1.compareDocumentPosition(brandEl) & Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    }
  })

  expect(info, "PDP header should expose a brand line").not.toBeNull()
  expect(info!.brand!.length).toBeGreaterThan(0)
  expect(info!.nameBeforeInDom).toBe(true)
  expect(info!.nameTop).toBeLessThan(info!.brandTop)
})

test("search suggestions show name above brand", async ({ page }) => {
  await page.goto("/")
  const search = page.getByLabel("Search products").first()
  await search.fill("linen")

  const suggestion = page.locator("li a", { hasText: "Linen" }).first()
  await expect(suggestion).toBeVisible({ timeout: 15000 })

  const info = await suggestion.evaluate((link) => {
    const spans = [...link.querySelectorAll("span")]
    const nameSpan = spans.find((s) => /linen/i.test(s.textContent ?? ""))
    const brandSpan = spans.find(
      (s) =>
        s !== nameSpan &&
        (s.textContent?.trim().length ?? 0) > 2 &&
        !(s.textContent ?? "").includes("$") &&
        !(s.textContent ?? "").includes("₹"),
    )
    if (!nameSpan || !brandSpan) return null
    const n = nameSpan.getBoundingClientRect()
    const b = brandSpan.getBoundingClientRect()
    return {
      name: nameSpan.textContent?.trim(),
      brand: brandSpan.textContent?.trim(),
      nameBottom: n.bottom,
      brandTop: b.top,
      brandDisplay: getComputedStyle(brandSpan).display,
    }
  })

  expect(info, "suggestion should expose name and brand lines").not.toBeNull()
  expect(info!.brandDisplay).toBe("block")
  expect(info!.nameBottom).toBeLessThanOrEqual(info!.brandTop + 1)
})
