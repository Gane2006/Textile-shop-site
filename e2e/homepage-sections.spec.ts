import { test, expect } from "@playwright/test"

/**
 * Homepage composition (owner requests, 2026-12-13): the #LakshimiStyle,
 * Trending now, Women's edit, Men's edit, Today's deals and New arrivals
 * sections are removed from the homepage. Only the Best sellers rail
 * remains (plus hero, categories, sale panel and recently viewed).
 */

const REMOVED_HEADINGS = [
  "#LakshimiStyle",
  "Trending now",
  "Women's edit",
  "Men's edit",
  "Today's deals",
  "New arrivals",
]
const REMOVED_RAILS = ["Trending products", "Women's edit", "Men's edit", "Today's deals", "New arrivals"]

test("removed homepage sections stay removed", async ({ page }) => {
  await page.goto("/")
  // Wait until the streamed homepage body has rendered before asserting absence.
  await expect(page.getByRole("heading", { name: "Best sellers", exact: true })).toBeVisible()

  for (const title of REMOVED_HEADINGS) {
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
      `heading "${title}" should be removed from the homepage`,
    ).toHaveCount(0)
  }

  for (const name of REMOVED_RAILS) {
    await expect(
      page.getByRole("group", { name, exact: true }),
      `rail "${name}" should be removed from the homepage`,
    ).toHaveCount(0)
  }
})

test("remaining Best sellers rail still renders", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Best sellers", exact: true })).toBeVisible()

  const rail = page.getByRole("group", { name: "Best sellers", exact: true })
  await expect(rail).toHaveCount(1)
  await expect(rail.locator("[data-rail-item]")).not.toHaveCount(0)
})
