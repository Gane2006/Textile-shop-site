import { test, expect } from "@playwright/test"

function parseRgb(value: string) {
  const [r, g, b] = value.match(/\d+(?:\.\d+)?/g)!.slice(0, 3).map(Number)
  return [r, g, b] as const
}

function luminance([r, g, b]: readonly number[]) {
  const channel = (value: number) => {
    const c = value / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function contrast(a: readonly number[], b: readonly number[]) {
  const first = luminance(a)
  const second = luminance(b)
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
}

test("hero keeps two independent slides with two working dots", async ({ page }) => {
  await page.goto("/")
  await page.waitForLoadState("networkidle")

  const slides = page.locator('[aria-roledescription="slide"]')
  await expect(slides).toHaveCount(2)
  await expect(page.getByRole("group", { name: "Choose a slide" }).getByRole("button")).toHaveCount(2)
  await expect(slides.nth(0)).toHaveAttribute("aria-hidden", "false")
  await expect(slides.nth(1)).toHaveAttribute("aria-hidden", "true")

  const images = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLImageElement>('img[src*="hero-slide"]')).map((image) => ({
      src: image.getAttribute("src"),
      loaded: image.complete && image.naturalWidth > 0,
    })),
  )
  expect(images).toHaveLength(2)
  expect(images.every((image) => image.loaded)).toBe(true)

  await page.getByRole("button", { name: "Next slide" }).click()
  await expect(slides.nth(0)).toHaveAttribute("aria-hidden", "true")
  await expect(slides.nth(1)).toHaveAttribute("aria-hidden", "false")
  await expect(page.getByRole("button", { name: "Play slideshow" })).toBeVisible()
})

test("category spotlight uses the live catalogue departments", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Shop by category" })).toBeVisible()
  const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Shop by category" }) })
  const titles = await section.locator("h3").allTextContents()

  expect(titles.length).toBeGreaterThanOrEqual(4)
  expect(titles).toEqual(expect.arrayContaining(["Men", "Women", "Footwear", "Accessories"]))
  expect(titles.join(" ")).not.toMatch(/Kids/i)
})

test("homepage does not overflow at 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto("/")
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})

test("product rails scroll with accessible arrows and stay keyboard reachable", async ({ page }) => {
  await page.goto("/")
  const rail = page.getByRole("group", { name: "Best sellers" })
  await expect(rail).toBeVisible()
  await expect(rail).toHaveAttribute("tabindex", "0")
  await expect(rail.locator("[data-rail-item]")).toHaveCount(8)

  const next = page.getByRole("button", { name: "Scroll Best sellers right" })
  await expect(next).toBeVisible()
  const box = await next.boundingBox()
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(44)
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44)

  const before = await rail.evaluate((el) => el.scrollLeft)
  await next.click()
  await expect.poll(() => rail.evaluate((el) => el.scrollLeft)).toBeGreaterThan(before)
})

test("scroll progress tracks the page and nav marks the current department", async ({ page }) => {
  await page.goto("/")
  const progress = page.locator("[data-scroll-progress]")
  await expect(progress).toHaveCount(1)

  const scale = () =>
    progress.evaluate((el) => {
      const value = getComputedStyle(el).transform
      return value === "none" ? 0 : new DOMMatrixReadOnly(value).a
    })

  expect(await scale()).toBeLessThan(0.05)

  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }))
  await expect.poll(scale, { timeout: 5_000 }).toBeGreaterThan(0.5)

  await page.goto("/categories/men")
  const men = page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Men", exact: true })
  await expect(men).toHaveAttribute("aria-current", "page")
})

test("focus keeps the hero paused after the pointer leaves", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" })
  await expect(page.getByText("Auto-advances every 5 seconds")).toBeVisible()

  await page.getByRole("button", { name: "Next slide" }).focus()
  await expect(page.getByText("Paused while interacting")).toBeVisible()

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }))
  const image = page.locator('[aria-label="Featured collections"] img').first()
  const box = await image.boundingBox()
  expect(box).not.toBeNull()

  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2)
  await page.waitForTimeout(150)
  await page.mouse.move(1, 1)

  await expect(page.getByText("Paused while interacting")).toBeVisible()
})

test("reduced motion disables the dead autoplay control", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/")

  await expect(page.getByText("Autoplay off (reduced motion)")).toBeVisible()
  await expect(page.getByRole("button", { name: /slideshow/i })).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Next slide" })).toBeVisible()

  const slides = page.locator('[aria-roledescription="slide"]')
  await page.getByRole("button", { name: "Next slide" }).click()
  await expect(slides.nth(1)).toHaveAttribute("aria-hidden", "false")
})

test("reduced motion page hydrates without console errors", async ({ page }) => {
  const errors: string[] = []
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text())
  })
  page.on("pageerror", (error) => errors.push(error.message))

  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/", { waitUntil: "networkidle" })
  await expect(page.getByText("Autoplay off (reduced motion)")).toBeVisible()

  expect(errors).toEqual([])
})

test("dark mode keeps newsletter and sale badge readable", async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("theme", "dark"))
  await page.goto("/")
  await expect(page.locator("html")).toHaveClass(/dark/)

  const colors = await page.evaluate(() => {
    const footer = document.querySelector("footer")!
    const input = footer.querySelector<HTMLInputElement>('input[type="email"]')!
    const sale = Array.from(document.querySelectorAll("span")).find((span) => span.textContent === "Sale")
    return {
      footer: getComputedStyle(footer).backgroundColor,
      input: getComputedStyle(input).color,
      saleText: sale ? getComputedStyle(sale).color : null,
      saleBackground: sale ? getComputedStyle(sale).backgroundColor : null,
    }
  })

  expect(contrast(parseRgb(colors.input), parseRgb(colors.footer))).toBeGreaterThanOrEqual(4.5)
  expect(contrast(parseRgb(colors.saleText!), parseRgb(colors.saleBackground!))).toBeGreaterThanOrEqual(4.5)
})
