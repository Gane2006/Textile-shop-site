"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { LogOut, Menu, Store } from "lucide-react"
import { toast } from "sonner"

import { apiFetch } from "@/lib/client-api"
import { cn } from "@/lib/utils"
import { BrandLogo } from "@/components/layout/brand-logo"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { adminNavItems, isNavActive, navLabelForPath, navSections } from "./admin-nav-items"
import { AdminGlobalSearch } from "./admin-global-search"

type Role = "customer" | "staff" | "admin"

export function AdminShell({
  staffName,
  staffRole,
  environment,
  shopName = "Sri Lakshmi Textiles",
  consoleName = "Operations Console",
  children,
}: {
  staffName: string
  staffRole: Role
  environment: string
  shopName?: string
  consoleName?: string
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const router = useRouter()
  const [mobileOpen, setMobileOpen] = React.useState(false)
  const [lastPathname, setLastPathname] = React.useState(pathname)

  // React-sanctioned render-time sync: close the mobile sheet when navigation changes.
  if (lastPathname !== pathname) {
    setLastPathname(pathname)
    setMobileOpen(false)
  }

  async function signOut() {
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => undefined)
    toast.success("Signed out")
    router.push("/")
    router.refresh()
  }

  const items = adminNavItems.filter((item) => !item.adminOnly || staffRole === "admin")

  const navList = (compact: boolean) => (
    <nav aria-label="Admin navigation" className="flex flex-col gap-5">
      {navSections.map((section) => {
        const sectionItems = items.filter((item) => item.section === section)
        if (sectionItems.length === 0) return null
        return (
          <div key={section}>
            {!compact && (
              <p className="mb-1.5 px-3 text-[10px] font-semibold tracking-[0.14em] text-[var(--admin-sidebar-muted)] uppercase">
                {section}
              </p>
            )}
            <div className="flex flex-col gap-0.5">
              {sectionItems.map((item) => {
                const active = isNavActive(pathname, item)
                const Icon = item.icon
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    aria-label={compact ? item.label : undefined}
                    title={compact ? item.label : undefined}
                    data-admin-nav-link
                    className={cn(
                      "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                      compact && "justify-center px-0",
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    {!compact && <span className="truncate">{item.label}</span>}
                  </Link>
                )
              })}
            </div>
          </div>
        )
      })}
    </nav>
  )

  return (
    <div data-admin-shell className="flex min-h-screen bg-background text-foreground">
      <aside
        data-admin-sidebar
        className="sticky top-0 hidden h-screen w-16 shrink-0 flex-col border-r border-white/10 py-4 md:flex lg:w-64"
      >
        <div className="mb-6 px-3 lg:px-4">
          <BrandLogo tone="sidebar" brandName={shopName} textClassName="hidden lg:block" priority />
          <p className="mt-1 hidden pl-11 text-[10px] tracking-wide text-[var(--admin-sidebar-muted)] lg:block">
            {consoleName}
          </p>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 lg:px-3">
          <div className="lg:hidden">{navList(true)}</div>
          <div className="hidden lg:block">{navList(false)}</div>
        </div>
        <div className="hidden px-3 pt-3 text-[10px] text-[var(--admin-sidebar-muted)] lg:block">
          Staff console · v2.0
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          data-admin-topbar
          data-print-hide
          className="sticky top-0 z-40 flex h-16 shrink-0 items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur sm:px-6 relative"
        >
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger
              render={<Button variant="ghost" size="icon-sm" className="md:hidden" aria-label="Open admin navigation" />}
            >
              <Menu aria-hidden="true" />
            </SheetTrigger>
            <SheetContent side="left" className="border-0 bg-[var(--admin-sidebar)] p-0 text-[var(--admin-sidebar-fg)]">
              <SheetHeader className="border-b border-white/10 px-4 py-4">
                <SheetTitle className="text-[var(--admin-sidebar-fg)]">
                  <BrandLogo tone="sidebar" size="sm" brandName={shopName} />
                </SheetTitle>
                <p className="text-xs text-[var(--admin-sidebar-muted)]">{consoleName}</p>
              </SheetHeader>
              <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4">{navList(false)}</div>
            </SheetContent>
          </Sheet>

          <div className="hidden min-w-0 sm:block">
            <p className="text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">{shopName}</p>
            <p className="truncate font-heading text-sm font-semibold">{navLabelForPath(pathname)}</p>
          </div>

          <div className="mx-auto hidden w-full max-w-md md:block">
            <AdminGlobalSearch />
          </div>

          <div className="ml-auto flex items-center gap-2">
            <span
              className={cn(
                "hidden rounded-full px-2 py-1 text-[10px] font-semibold tracking-wide uppercase sm:inline-flex",
                environment === "production"
                  ? "bg-success/15 text-success"
                  : "bg-warning/15 text-warning-foreground",
              )}
              title={`NODE_ENV=${environment}`}
            >
              {environment}
            </span>
            <Button variant="outline" size="sm" render={<Link href="/" />} className="hidden sm:inline-flex">
              <Store aria-hidden="true" />
              View storefront
            </Button>
            <div className="hidden text-right md:block">
              <p className="max-w-32 truncate text-xs font-medium">{staffName}</p>
              <p className="text-[10px] tracking-wide text-muted-foreground uppercase">{staffRole}</p>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={signOut}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut aria-hidden="true" />
            </Button>
          </div>
          <div className="absolute top-full right-0 left-0 border-b border-border bg-background/95 p-2 backdrop-blur md:hidden">
            <AdminGlobalSearch />
          </div>
        </header>

        <main data-admin-main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  )
}
