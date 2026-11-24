import { test, expect } from "@playwright/test"

// Smoke: the paths that must never regress silently. Runs via workflow_dispatch
// (see .github/workflows/ci.yml). Requires seeded demo data (SEED_DEMO_USERS=true).

test("homepage renders and product navigation works", async ({ page }) => {
  await page.goto("/")
  await expect(page).toHaveTitle(/Lakshimi Textiles/i)
  const firstProduct = page.locator('a[href^="/products/"]').first()
  await expect(firstProduct).toBeVisible()
  await firstProduct.click()
  await expect(page).toHaveURL(/\/products\/.+/)
  await expect(page.locator("h1").first()).toBeVisible()
})

test("PDP shows purchase actions and cart page renders", async ({ page }) => {
  await page.goto("/products/relaxed-linen-shirt")
  await expect(page.getByRole("button", { name: /add to cart/i }).first()).toBeVisible()
  await page.goto("/cart")
  await expect(page.locator("main")).toBeVisible()
})

test("account redirects unauthenticated visitors to sign in", async ({ page }) => {
  await page.goto("/account")
  await expect(page).toHaveURL(/\/auth\/sign-in/)
})
