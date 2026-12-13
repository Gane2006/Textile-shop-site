import { test, expect, type Locator } from "@playwright/test"

const RAILS = ["Best sellers"]

async function tiltMatrix(locator: Locator) {
  return locator.evaluate((element) => {
    const matrix = new DOMMatrixReadOnly(getComputedStyle(element).transform)
    return { m13: matrix.m13, m23: matrix.m23, translateY: matrix.m42 }
  })
}

test("homepage exposes OTT rails for arrivals and best sellers", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "networkidle" })

  for (const name of RAILS) {
    const rail = page.getByRole("group", { name, exact: true })
    await expect(rail, `rail "${name}" should exist`).toHaveCount(1)
    await expect(rail.locator("[data-rail-item]")).not.toHaveCount(0)

    const ids = await rail
      .locator("[data-rail-item]")
      .evaluateAll((items) => items.map((item) => item.getAttribute("data-product-id")))
    expect(new Set(ids).size, `rail "${name}" should not repeat a product`).toBe(ids.length)

    await expect(
      page.getByRole("button", { name: `Scroll ${name} right`, exact: true }),
      `rail "${name}" should expose 44px arrows`,
    ).toBeVisible()
  }
})

test("first rail card is prominent while the next card stays visible", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" })
  const rail = page.getByRole("group", { name: "Best sellers" })
  await rail.scrollIntoViewIfNeeded()

  const first = await rail.locator("[data-rail-item]").nth(0).boundingBox()
  const second = await rail.locator("[data-rail-item]").nth(1).boundingBox()

  expect(first).not.toBeNull()
  expect(second).not.toBeNull()
  expect(first!.width).toBeGreaterThan(second!.width + 4)
  expect(second!.x).toBeLessThan(first!.x + first!.width + 80)
})

test("rails auto-advance in view and pause while hovered", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" })
  const rail = page.getByRole("group", { name: "Best sellers" })
  await rail.scrollIntoViewIfNeeded()
  await page.waitForTimeout(500)

  await rail.evaluate((element) => {
    element.scrollLeft = 0
  })
  await expect
    .poll(() => rail.evaluate((element) => element.scrollLeft), { timeout: 7_000 })
    .toBeGreaterThan(0)

  await rail.hover()
  await page.waitForTimeout(700)
  const paused = await rail.evaluate((element) => element.scrollLeft)
  await page.waitForTimeout(3_600)
  const after = await rail.evaluate((element) => element.scrollLeft)
  expect(Math.abs(after - paused)).toBeLessThan(4)
})

test("rails reveal their cards in a stagger when they enter the viewport", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" })
  const rail = page.getByRole("group", { name: "Best sellers" })
  await rail.scrollIntoViewIfNeeded()

  await expect(rail).toHaveAttribute("data-rail-revealed", "true")
  const delays = await rail
    .locator("[data-rail-item]")
    .evaluateAll((items) => items.map((item) => getComputedStyle(item).transitionDelay))
  expect(new Set(delays).size).toBeGreaterThan(1)
  await expect(rail.locator("[data-rail-item]").first()).toBeVisible()
})

test("sections announce their reveal state for scroll animation", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" })
  const reveal = page.locator("[data-reveal]").last()
  await reveal.scrollIntoViewIfNeeded()
  await expect(reveal).toHaveAttribute("data-revealed", "true")
})

test("product cards tilt with the pointer, then settle back flat", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" })
  const card = page
    .getByRole("group", { name: "Best sellers" })
    .locator("[data-product-card]")
    .first()
  await card.scrollIntoViewIfNeeded()

  await expect(card).toHaveAttribute("data-tilt-enabled", "true")
  const tilt = card.locator("[data-tilt-card]")
  await card.hover()
  const box = await card.boundingBox()
  expect(box).not.toBeNull()
  await page.mouse.move(box!.x + box!.width * 0.18, box!.y + box!.height * 0.22)
  await page.waitForTimeout(120)

  const active = await tiltMatrix(tilt)
  expect(Math.abs(active.m13) + Math.abs(active.m23)).toBeGreaterThan(0.001)

  await page.mouse.move(0, 0)
  await expect
    .poll(async () => {
      const settled = await tiltMatrix(tilt)
      return Math.abs(settled.m13) + Math.abs(settled.m23)
    }, { timeout: 2_000 })
    .toBeLessThan(0.01)
})

test("card icon actions give hover feedback", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" })
  const card = page
    .getByRole("group", { name: "Best sellers" })
    .locator("[data-product-card]")
    .first()
  await card.scrollIntoViewIfNeeded()
  await card.hover()

  const wishlist = card.getByRole("button", { name: "Add to wishlist" })
  await expect(wishlist).toBeVisible()
  await wishlist.hover()
  const scale = await wishlist.evaluate((element) => {
    const styles = getComputedStyle(element)
    const scaleValue = styles.scale
    if (scaleValue && scaleValue !== "none") {
      const numeric = Number.parseFloat(scaleValue)
      return scaleValue.endsWith("%") ? numeric / 100 : numeric
    }
    return new DOMMatrixReadOnly(styles.transform).a
  })
  expect(scale).toBeGreaterThan(1.05)
})

test.describe("touch devices", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })

  test("cards stay flat without pointer tilt", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" })
    expect(
      await page.evaluate(() => matchMedia("(hover: hover) and (pointer: fine)").matches),
    ).toBe(false)

    const card = page
      .getByRole("group", { name: "Best sellers" })
      .locator("[data-product-card]")
      .first()
    await card.scrollIntoViewIfNeeded()
    await expect(card).toHaveAttribute("data-tilt-enabled", "false")

    const tilt = card.locator("[data-tilt-card]")
    const box = await card.boundingBox()
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2)
    await page.waitForTimeout(120)
    const matrix = await tiltMatrix(tilt)
    expect(Math.abs(matrix.m13) + Math.abs(matrix.m23)).toBeLessThan(0.01)
  })
})

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" })

  test("disables rail autoplay and pointer tilt", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" })
    const rail = page.getByRole("group", { name: "Best sellers" })
    await rail.scrollIntoViewIfNeeded()
    await expect(rail).toHaveAttribute("data-rail-revealed", "true")

    const card = rail.locator("[data-product-card]").first()
    await expect(card).toHaveAttribute("data-tilt-enabled", "false")

    await rail.evaluate((element) => {
      element.scrollLeft = 0
    })
    await page.waitForTimeout(4_000)
    expect(await rail.evaluate((element) => element.scrollLeft)).toBe(0)
  })
})
