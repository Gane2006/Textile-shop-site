import { test, expect } from "@playwright/test"

test("hero copy follows the active slide and animates in", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" })

  const copy = page.locator("[data-hero-copy]")
  const heading = copy.getByRole("heading", { level: 1 })

  await expect(copy).toHaveAttribute("data-slide", "0")
  await expect(heading).toHaveText("Everyday essentials, measured.")
  await expect(copy.getByRole("link", { name: "Shop new arrivals" })).toHaveAttribute(
    "href",
    "/products",
  )
  expect(
    await heading.evaluate((element) => getComputedStyle(element).animationName),
  ).toBe("fade-in-up")

  const activeImage = page.locator('[aria-roledescription="slide"][data-active="true"] img')
  await expect(activeImage).toHaveCount(1)
  expect(
    await activeImage.evaluate((element) => getComputedStyle(element).animationName),
  ).toBe("hero-zoom")

  await page.getByRole("button", { name: "Next slide" }).click()
  await expect(copy).toHaveAttribute("data-slide", "1")
  await expect(heading).toHaveText("Crafted for the moments that matter.")
  await expect(copy.getByRole("link", { name: "Shop the edit" })).toHaveAttribute(
    "href",
    "/categories/women",
  )

  await page.getByRole("group", { name: "Choose a slide" }).getByRole("button").first().click()
  await expect(copy).toHaveAttribute("data-slide", "0")
  await expect(heading).toHaveText("Everyday essentials, measured.")
})

test("hero controls keep 44px targets and stay inside 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto("/", { waitUntil: "networkidle" })

  for (const name of [
    "Previous slide",
    "Next slide",
    "Pause slideshow",
    "Go to slide 1",
    "Go to slide 2",
  ]) {
    const box = await page.getByRole("button", { name, exact: true }).boundingBox()
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44)
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44)
  }

  await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})

test("reduced motion turns off hero copy and image motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/", { waitUntil: "networkidle" })

  await expect(page.getByText("Autoplay off (reduced motion)")).toBeVisible()

  const heading = page.locator("[data-hero-copy] h1")
  const duration = await heading.evaluate((element) => getComputedStyle(element).animationDuration)
  expect(duration.endsWith("s")).toBe(true)
  expect(parseFloat(duration)).toBeLessThanOrEqual(0.01)

  const image = page.locator('[aria-roledescription="slide"][data-active="true"] img')
  expect(
    await image.evaluate((element) => getComputedStyle(element).animationName),
  ).toBe("none")
  await expect(heading).toBeVisible()
})
