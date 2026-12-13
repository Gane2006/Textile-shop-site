"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState, useEffect } from "react"
import {
  Search,
  ShoppingCart,
  Menu,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { MiniCartDrawer } from "@/components/storefront/mini-cart-drawer"
import { BrandLogo } from "@/components/layout/brand-logo"
import { ThemeToggle } from "@/components/layout/theme-toggle"
import { SearchBar } from "@/components/storefront/search-bar"
import { cn } from "@/lib/utils"
import { formatInr } from "@/lib/money"
import { useCart } from "@/context/cart-context"
import type { Category } from "@/types"

export const storeNavItems = [
  { title: "Men", href: "/categories/men" },
  { title: "Women", href: "/categories/women" },
  { title: "Footwear", href: "/categories/footwear" },
  { title: "Accessories", href: "/categories/accessories" },
  { title: "Sale", href: "/products?sale=true" },
]

const navLinkClass =
  "relative rounded-lg px-3 py-2 font-nav text-sm font-medium text-muted-foreground transition-colors hover:text-primary " +
  "after:absolute after:inset-x-3 after:-bottom-0.5 after:h-0.5 after:origin-left after:scale-x-0 " +
  "after:bg-primary after:transition-transform after:duration-300 after:content-[''] " +
  "hover:after:scale-x-100 focus-visible:after:scale-x-100 motion-reduce:after:transition-none"

export function StoreHeader({ categories }: { categories: Category[] }) {
  const pathname = usePathname()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [announcementVisible, setAnnouncementVisible] = useState(true)
  const [hoveredCategory, setHoveredCategory] = useState<string | null>(null)
  const [miniCartOpen, setMiniCartOpen] = useState(false)
  const { count: cartCount } = useCart()

  useEffect(() => {
    function handleScroll() {
      setScrolled(window.scrollY > 50)
    }
    window.addEventListener("scroll", handleScroll, { passive: true })
    return () => window.removeEventListener("scroll", handleScroll)
  }, [])

  return (
    <>
      {/* Announcement bar */}
      {announcementVisible && (
        <div className="relative bg-pattern px-4 py-2.5 text-center font-nav text-xs text-pattern-foreground">
          <span className="inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <span>Free shipping over {formatInr(10_000)}</span>
            <span aria-hidden="true" className="hidden h-3 w-px bg-pattern-foreground/30 sm:inline-block" />
            <span>30-day returns</span>
            <span aria-hidden="true" className="hidden h-3 w-px bg-pattern-foreground/30 sm:inline-block" />
            <Link href="/fit-passport" className="underline underline-offset-2 transition-colors hover:text-pattern-foreground/80">
              Meet the Fit Passport
            </Link>
          </span>
          <button
            onClick={() => setAnnouncementVisible(false)}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 transition-opacity hover:opacity-70 pointer-coarse:size-11"
            aria-label="Dismiss announcement"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      <header className={cn(
        "sticky top-0 z-40 border-b border-rule bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/60 transition-all duration-200"
      )}>
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className={cn(
            "flex items-center gap-2 transition-all duration-200 sm:gap-4",
            scrolled ? "h-14" : "h-16"
          )}>
            {/* Mobile menu button */}
            <Button
              variant="ghost"
              size="icon"
              className="touch-target lg:hidden"
              aria-label="Open menu"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </Button>

            {/* Logo */}
            <Link
              href="/"
              className="touch-target flex shrink-0 items-center"
              aria-label="Lakshimi Textiles home"
            >
              <BrandLogo size={scrolled ? "sm" : "md"} priority textClassName="hidden sm:inline" />
            </Link>

            {/* Desktop navigation with mega menu */}
            <nav className="hidden lg:flex lg:items-center lg:gap-1" aria-label="Main navigation">
              {storeNavItems.map((item) => {
                const category = categories.find(
                  (c) => item.href === `/categories/${c.slug}`
                )
                const isActive =
                  item.href.startsWith("/categories/") && pathname === item.href
                const linkClass = cn(navLinkClass, isActive && "text-primary after:scale-x-100")
                if (!category) {
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      className={linkClass}
                    >
                      {item.title}
                    </Link>
                  )
                }
                return (
                  <div
                    key={item.href}
                    className="relative"
                    onMouseEnter={() => setHoveredCategory(category.slug)}
                    onMouseLeave={() => setHoveredCategory(null)}
                    onFocus={() => setHoveredCategory(category.slug)}
                    onBlur={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                        setHoveredCategory(null)
                      }
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") setHoveredCategory(null)
                    }}
                  >
                    <Link
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      className={linkClass}
                    >
                      {item.title}
                    </Link>
                    {hoveredCategory === category.slug && (
                      <div className="absolute left-0 top-full z-50 pt-2">
                        <div className="w-64 border border-rule bg-card p-4">
                          <p className="mb-2 font-nav text-xs font-medium text-muted-foreground">
                            {category.name}
                          </p>
                          <div className="flex flex-col gap-1">
                            {category.subcategories.map((sub) => (
                              <Link
                                key={sub.slug}
                                href={`/categories/${category.slug}?sub=${sub.slug}`}
                                className="rounded-lg px-2 py-1.5 font-nav text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                                onClick={() => setHoveredCategory(null)}
                              >
                                {sub.name}
                              </Link>
                            ))}
                          </div>
                          <div className="mt-3 border-t border-border pt-3">
                            <Link
                              href={item.href}
                              className="font-nav text-xs font-medium text-primary hover:underline"
                              onClick={() => setHoveredCategory(null)}
                            >
                              View all {category.name}
                            </Link>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </nav>

            {/* Search bar (desktop) */}
            <div className="hidden flex-1 lg:block lg:max-w-sm xl:max-w-md">
              <SearchBar />
            </div>

            <div className="flex-1 lg:hidden" />

            {/* Action icons */}
            <div className="flex items-center gap-0.5">
              {/* Mobile search toggle */}
              <Button
                variant="ghost"
                size="icon"
                className="touch-target lg:hidden"
                aria-label={searchOpen ? "Close search" : "Open search"}
                onClick={() => setSearchOpen(!searchOpen)}
              >
                {searchOpen ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
              </Button>

              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon"
                      className="touch-target relative"
                      aria-label={`Cart (${cartCount} items)`}
                      onClick={() => setMiniCartOpen(true)}
                    >
                      <ShoppingCart className="h-5 w-5" />
                      {cartCount > 0 && (
                        <Badge className="absolute -top-1 -right-1 flex size-[18px] items-center justify-center rounded-full p-0 text-[10px]">
                          {cartCount}
                        </Badge>
                      )}
                    </Button>
                  }
                />
                <TooltipContent>Cart</TooltipContent>
              </Tooltip>

              <ThemeToggle />
            </div>
          </div>

          {/* Mobile search bar */}
          {searchOpen && (
            <div className="border-t border-border py-3 lg:hidden">
              <SearchBar />
            </div>
          )}
        </div>

        {/* Mobile navigation sheet */}
        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetContent side="left" className="w-72 p-0">
            <SheetHeader className="border-b border-border px-4 py-4">
              <SheetTitle className="flex items-center">
                <BrandLogo size="sm" />
              </SheetTitle>
            </SheetHeader>
            <nav className="flex flex-col p-4" aria-label="Mobile navigation">
              {storeNavItems.map((item) => {
                const isActive =
                  item.href.startsWith("/categories/") && pathname === item.href
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center rounded-lg px-3 py-2 font-nav text-sm font-medium transition-colors hover:bg-muted hover:text-foreground",
                      isActive ? "bg-muted text-foreground" : "text-muted-foreground",
                    )}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    {item.title}
                  </Link>
                )
              })}
              <div className="my-2 border-t border-border" />
              <Link
                href="/fit-passport"
                className="flex min-h-11 items-center rounded-lg px-3 py-2 font-nav text-sm font-medium text-primary transition-colors hover:bg-muted"
                onClick={() => setMobileMenuOpen(false)}
              >
                Fit Passport
              </Link>
            </nav>
          </SheetContent>
        </Sheet>

        <MiniCartDrawer open={miniCartOpen} onOpenChange={setMiniCartOpen} />
      </header>
    </>
  )
}
