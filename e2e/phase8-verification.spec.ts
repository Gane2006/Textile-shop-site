import { test, expect } from "@playwright/test"

/**
 * Phase 8 — verification: accessibility and performance regressions.
 *
 * Covers the la.txt requirements that are not visual features:
 * keyboard users must see the control they tab to, primary actions need a
 * minimum target size, below-fold images must lazy-load, and the admin
 * area must stay guarded and clean after the storefront redesign.
 */

const CARD = "[data-product-card]"

test.describe("keyboard access", () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test("keyboard focus reveals hover-only card actions", async ({ page }) => {
    await page.goto("/")
    await page.locator(CARD).first().scrollIntoViewIfNeeded()

    const wishlist = page.locator(`${CARD} button[aria-label="Add to wishlist"]`).first()
    await wishlist.focus()
    await expect
      .poll(() => wishlist.evaluate((el) => getComputedStyle(el).opacity))
      .toBe("1")

    const quickView = page.locator(`${CARD} button[aria-label^="Quick view"]`).first()
    await quickView.focus()
    await expect
      .poll(() => quickView.evaluate((el) => getComputedStyle(el).opacity))
      .toBe("1")

    const addToBag = page.locator(`${CARD} button[aria-label$="to bag"]`).first()
    await addToBag.focus()
    await expect
      .poll(() =>
        addToBag.evaluate(
          (el) => getComputedStyle(el.closest("[class*='absolute']")!).opacity,
        ),
      )
      .toBe("1")
  })

  test("keyboard focus reveals the compare action on the catalogue", async ({ page }) => {
    await page.goto("/products")
    const compare = page.locator(`${CARD} button[aria-label^="Compare"]`).first()
    await compare.scrollIntoViewIfNeeded()
    await compare.focus()
    await expect
      .poll(() => compare.evaluate((el) => getComputedStyle(el).opacity))
      .toBe("1")
  })
})

test.describe("minimum target sizes", () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test("announcement dismiss and section actions are at least 24px", async ({ page }) => {
    await page.goto("/")

    const dismiss = (await page
      .getByRole("button", { name: "Dismiss announcement" })
      .boundingBox())!
    expect(Math.round(dismiss.width)).toBeGreaterThanOrEqual(24)
    expect(Math.round(dismiss.height)).toBeGreaterThanOrEqual(24)

    const viewAll = (await page.getByRole("link", { name: /View all/ }).first().boundingBox())!
    expect(Math.round(viewAll.height)).toBeGreaterThanOrEqual(24)
  })
})

test.describe("image performance", () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test("product card images lazy-load; only hero slides are eager", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" })

    const cardLoadings = await page
      .locator(`${CARD} img`)
      .evaluateAll((imgs) => imgs.map((img) => img.getAttribute("loading")))
    expect(cardLoadings.length).toBeGreaterThan(0)
    expect(cardLoadings.every((value) => value === "lazy")).toBe(true)

    const eagerCount = await page.evaluate(
      () =>
        Array.from(document.querySelectorAll("img")).filter(
          (img) => img.getAttribute("loading") === "eager",
        ).length,
    )
    expect(eagerCount).toBeLessThanOrEqual(2)
  })
})

test.describe("admin regression", () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test("unauthenticated /admin redirects to sign-in without errors or overflow", async ({
    page,
  }) => {
    const errors: string[] = []
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text())
    })
    page.on("pageerror", (error) => errors.push(error.message))

    await page.goto("/admin")
    await expect(page).toHaveURL(/\/auth\/sign-in/)
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible()

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )
    expect(overflow).toBe(0)
    expect(errors).toEqual([])
  })
})
