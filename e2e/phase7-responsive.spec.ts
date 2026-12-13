import { test, expect, type Page } from "@playwright/test"

/**
 * Phase 7 — mobile and tablet layout tuning.
 *
 * The la.txt spec asks for touch-friendly horizontal scrolling, comfortable
 * text and button sizes, correctly sized product images, and no horizontal
 * overflow. These checks cover the storefront surfaces that carry product
 * cards: the homepage rails and the catalogue listing.
 */

const CARD = "[data-product-card]"

async function box(page: Page, selector: string) {
  const target = page.locator(selector).first()
  await target.scrollIntoViewIfNeeded()
  const value = await target.boundingBox()
  expect(value, `${selector} should render a box`).not.toBeNull()
  // Round subpixel layout values so 43.9997 does not fail a 44px check.
  return { ...value!, width: Math.round(value!.width), height: Math.round(value!.height) }
}

async function overflow(page: Page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
}

test.describe("mobile layout", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test("product cards expose comfortable touch targets", async ({ page }) => {
    await page.goto("/")
    await page.locator(CARD).first().scrollIntoViewIfNeeded()

    const wishlist = await box(page, `${CARD} button[aria-label="Add to wishlist"]`)
    expect(wishlist.width).toBeGreaterThanOrEqual(44)
    expect(wishlist.height).toBeGreaterThanOrEqual(44)

    const quickView = await box(page, `${CARD} button[aria-label^="Quick view"]`)
    expect(quickView.width).toBeGreaterThanOrEqual(44)
    expect(quickView.height).toBeGreaterThanOrEqual(44)

    const infoLink = await box(page, `${CARD} h3, ${CARD} a:has(p)`)
    expect(infoLink.height).toBeGreaterThanOrEqual(44)

    const addToBag = page.locator(`${CARD} button[aria-label$="to bag"]`).first()
    const opacity = await addToBag.evaluate(
      (element) => getComputedStyle(element.closest("[class*='absolute']")!).opacity,
    )
    expect(opacity, "quick add is reachable without hover").toBe("1")
    expect((await box(page, `${CARD} button[aria-label$="to bag"]`)).height).toBeGreaterThanOrEqual(44)
  })

  test("colour swatches are comfortable to tap", async ({ page }) => {
    await page.goto("/")
    const swatch = page.locator(`${CARD} [role="option"]`).first()
    await swatch.scrollIntoViewIfNeeded()
    const value = (await swatch.boundingBox())!
    expect(value.width).toBeGreaterThanOrEqual(44)
    expect(value.height).toBeGreaterThanOrEqual(44)
  })

  test("card images are requested at their rendered size", async ({ page }) => {
    await page.goto("/")
    const image = page.locator(`${CARD} img`).first()
    await image.scrollIntoViewIfNeeded()

    const metrics = await image.evaluate((element) => {
      const img = element as HTMLImageElement
      const rendered = img.getBoundingClientRect().width
      const requested = Number(/[?&]w=(\d+)/.exec(img.currentSrc)?.[1] ?? 0)
      return { rendered, requested }
    })

    expect(metrics.requested, "a 256px asset must not back a ~292px card").toBeGreaterThanOrEqual(
      Math.floor(metrics.rendered * 0.9),
    )
  })

  test("catalogue listing fits and offers 44px controls", async ({ page }) => {
    await page.goto("/products")
    expect(await overflow(page)).toBe(0)

    const sort = page.getByRole("button", { name: /^Sort/ }).first()
    await expect(sort).toBeVisible()
    const bar = (await sort.boundingBox())!
    expect(Math.round(bar.height)).toBeGreaterThanOrEqual(44)

    await page.getByRole("button", { name: /^Filter/ }).first().click()
    const chip = page.getByRole("button", { name: /^(XS|S|M|L|XL)$/ }).first()
    await expect(chip).toBeVisible()
    expect(Math.round((await chip.boundingBox())!.height)).toBeGreaterThanOrEqual(44)
  })
})

test.describe("tablet layout", () => {
  test.use({ viewport: { width: 768, height: 1024 }, hasTouch: true })

  test("header stays compact and rails stay navigable", async ({ page }) => {
    await page.goto("/")

    await expect(page.getByRole("button", { name: "Open menu" })).toBeVisible()
    await expect(page.getByRole("button", { name: "Open search" })).toBeVisible()
    await expect(page.locator("header nav[aria-label='Main navigation']")).toBeHidden()

    expect(await overflow(page)).toBe(0)

    const next = page.getByRole("button", { name: "Scroll Best sellers right" })
    await expect(next).toBeVisible()
    const nextBox = (await next.boundingBox())!
    expect(nextBox.width).toBeGreaterThanOrEqual(44)
    expect(nextBox.height).toBeGreaterThanOrEqual(44)

    const rail = page.getByRole("group", { name: "Best sellers", exact: true })
    await rail.focus()
    await page.keyboard.press("ArrowRight")
    await expect
      .poll(() => rail.evaluate((element) => element.scrollLeft))
      .toBeGreaterThan(0)
  })

  test("tablet shows several cards without overflow", async ({ page }) => {
    await page.goto("/")
    const rail = page.getByRole("group", { name: "Best sellers", exact: true })
    const visible = await rail.evaluate((element) => {
      const width = window.innerWidth
      return Array.from(element.querySelectorAll("[data-rail-item]")).filter((item) => {
        const rect = item.getBoundingClientRect()
        return rect.left >= -1 && rect.right <= width + 1
      }).length
    })
    expect(visible).toBeGreaterThanOrEqual(2)
  })
})

test.describe("desktop layout", () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test("keeps the full header and compact card chrome", async ({ page }) => {
    await page.goto("/")

    await expect(page.locator("header nav[aria-label='Main navigation']")).toBeVisible()
    const search = page.locator("header input").first()
    await expect(search).toBeVisible()
    expect((await search.boundingBox())!.width).toBeGreaterThan(180)

    expect(await overflow(page)).toBe(0)

    const wishlist = await box(page, `${CARD} button[aria-label="Add to wishlist"]`)
    expect(wishlist.width).toBeLessThanOrEqual(40)
    expect(wishlist.width).toBeGreaterThanOrEqual(28)

    const swatch = (await box(page, `${CARD} [role="option"]`))!
    expect(swatch.width).toBeGreaterThanOrEqual(24)
    expect(swatch.width).toBeLessThanOrEqual(40)
  })
})

test.describe("320px layout", () => {
  test.use({ viewport: { width: 320, height: 800 }, hasTouch: true, isMobile: true })

  test("stays overflow-free with readable headings", async ({ page }) => {
    await page.goto("/")
    expect(await overflow(page)).toBe(0)

    const heading = await page
      .getByRole("heading", { name: "Best sellers" })
      .evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize))
    expect(heading).toBeGreaterThanOrEqual(24)

    const addToBag = await box(page, `${CARD} button[aria-label$="to bag"]`)
    expect(addToBag.width).toBeGreaterThan(120)
  })
})
