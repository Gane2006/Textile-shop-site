import Link from "next/link"
import { Separator } from "@/components/ui/separator"
import { BrandLogo } from "@/components/layout/brand-logo"
import { NewsletterForm } from "@/components/layout/newsletter-form"

const shopLinks = [
  { title: "All Products", href: "/products" },
  { title: "Men", href: "/categories/men" },
  { title: "Women", href: "/categories/women" },
  { title: "Footwear", href: "/categories/footwear" },
  { title: "Accessories", href: "/categories/accessories" },
  { title: "Sale", href: "/products?sale=true" },
]

const helpLinks = [
  { title: "Delivery & Shipping", href: "/shipping" },
  { title: "Returns & Exchanges", href: "/returns" },
  { title: "Fit Passport", href: "/fit-passport" },
  { title: "Fit Guarantee", href: "/fit-guarantee" },
  { title: "Contact Us", href: "/contact" },
]

const companyLinks = [
  { title: "Our Story", href: "/about" },
  { title: "Privacy Policy", href: "/privacy" },
  { title: "Terms of Service", href: "/terms" },
  { title: "Sustainability", href: "/sustainability" },
]

export function StoreFooter() {
  return (
    <footer className="border-t border-border bg-muted/40">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <h3 className="text-base font-semibold text-foreground">Shop</h3>
            <ul className="mt-4 space-y-3">
              {shopLinks.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                    {link.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-base font-semibold text-foreground">Help</h3>
            <ul className="mt-4 space-y-3">
              {helpLinks.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                    {link.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-base font-semibold text-foreground">Company</h3>
            <ul className="mt-4 space-y-3">
              {companyLinks.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                    {link.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-base font-semibold text-foreground">Newsletter</h3>
            <p className="mt-4 text-base text-muted-foreground">
              New arrivals, restocks and styling notes. One email a week, unsubscribe any time.
            </p>
            <NewsletterForm />
          </div>
        </div>

        <Separator className="my-8" />

        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex flex-wrap items-center gap-3">
            <BrandLogo size="sm" />
            <span className="text-sm text-muted-foreground">
              &copy; {new Date().getFullYear()} Lakshimi Textiles. All rights reserved.
            </span>
          </div>
          <nav className="flex items-center gap-4 text-xs text-muted-foreground" aria-label="Legal">
            <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
            <Link href="/terms" className="hover:text-foreground">Terms</Link>
            <Link href="/returns" className="hover:text-foreground">Returns</Link>
          </nav>
        </div>
      </div>
    </footer>
  )
}
