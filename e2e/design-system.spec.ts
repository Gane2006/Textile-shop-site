import { test, expect } from "@playwright/test"

test("storefront uses the la.txt type system and palette", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" })

  const result = await page.evaluate(() => {
    const storefront = document.querySelector<HTMLElement>("[data-storefront]")!
    const body = getComputedStyle(document.body)
    const heading = document.querySelector("h2")!
    const nav = document.querySelector('nav[aria-label="Main navigation"] a')!
    const button = document.querySelector('[data-slot="button"]')!
    const tokens = getComputedStyle(storefront)
    return {
      bodyFont: body.fontFamily,
      headingFont: getComputedStyle(heading).fontFamily,
      navFont: getComputedStyle(nav).fontFamily,
      buttonFont: getComputedStyle(button).fontFamily,
      background: tokens.getPropertyValue("--background").trim(),
      primary: tokens.getPropertyValue("--primary").trim(),
      secondary: tokens.getPropertyValue("--secondary").trim(),
      bodyBackground: body.backgroundColor,
    }
  })

  expect(result.bodyFont).toMatch(/DM[_ ]Sans/i)
  expect(result.headingFont).toMatch(/Playfair[_ ]Display/i)
  expect(result.navFont).toMatch(/Outfit/i)
  expect(result.buttonFont).toMatch(/Outfit/i)
  expect(result.background.toLowerCase()).toBe("#f8f5ef")
  expect(result.primary.toLowerCase()).toBe("#641c32")
  expect(result.secondary.toLowerCase()).toBe("#254b49")
  expect(result.bodyBackground).toBe("rgb(248, 245, 239)")
})

test("category cards are square, lift on hover, and the brand strip is gone", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" })

  await expect(page.getByRole("heading", { name: "Shop by brand" })).toHaveCount(0)

  const section = page
    .getByRole("heading", { name: "Shop by category" })
    .locator("xpath=ancestor::section")
  const card = section.locator('a[href="/categories/men"]').first()
  await expect(card).toBeVisible()

  expect(await card.evaluate((el) => getComputedStyle(el).borderRadius)).toBe("0px")

  const shadow = () => card.evaluate((el) => getComputedStyle(el).boxShadow)
  expect(await shadow()).toBe("none")

  await card.hover()
  await expect.poll(shadow, { timeout: 2_000 }).not.toBe("none")
})

test("dark storefront keeps the derived palette", async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("theme", "dark"))
  await page.goto("/", { waitUntil: "networkidle" })
  await expect(page.locator("html")).toHaveClass(/dark/)

  const tokens = await page.evaluate(() => {
    const storefront = document.querySelector<HTMLElement>("[data-storefront]")!
    const styles = getComputedStyle(storefront)
    return {
      background: styles.getPropertyValue("--background").trim(),
      primary: styles.getPropertyValue("--primary").trim(),
      bodyBackground: getComputedStyle(document.body).backgroundColor,
    }
  })

  expect(tokens.background.toLowerCase()).toBe("#12100d")
  expect(tokens.primary.toLowerCase()).toBe("#d98fa4")
  expect(tokens.bodyBackground).toBe("rgb(18, 16, 13)")
})
