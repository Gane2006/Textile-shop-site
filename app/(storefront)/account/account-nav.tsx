"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { LayoutDashboard, Package, Truck, MapPin, Heart, Bookmark, Ruler, UserCircle, Eye, LogOut, ShieldCheck } from "lucide-react"
import { cn } from "@/lib/utils"
import { apiFetch } from "@/lib/client-api"
import { toast } from "sonner"

const items = [
  { href: "/account", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/account/orders", label: "Orders", icon: Package },
  { href: "/track-order", label: "Track Order", icon: Truck },
  { href: "/account/addresses", label: "Addresses", icon: MapPin },
  { href: "/account/wishlist", label: "Wishlist", icon: Heart },
  { href: "/account/saved", label: "Saved for Later", icon: Bookmark },
  { href: "/account/fit-passport", label: "Fit Passport", icon: Ruler },
  { href: "/account/recently-viewed", label: "Recently Viewed", icon: Eye },
  { href: "/account/profile", label: "Profile & Data", icon: UserCircle },
]

export function AccountNav({ role }: { role: "customer" | "staff" | "admin" }) {
  const pathname = usePathname()
  const router = useRouter()

  async function signOut() {
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => undefined)
    toast.success("Signed out")
    router.push("/")
    router.refresh()
  }

  return (
    <aside className="md:w-56 md:shrink-0">
      <nav className="flex gap-1 overflow-x-auto pb-2 md:flex-col md:pb-0" aria-label="Account navigation">
        {items.map((item) => {
          const active = item.exact ? pathname === item.href : pathname.startsWith(item.href)
          const Icon = item.icon
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="size-4" />
              {item.label}
            </Link>
          )
        })}
        {(role === "staff" || role === "admin") && (
          <Link
            href="/admin"
            className="flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-chart-4 transition-colors hover:bg-muted"
          >
            <ShieldCheck className="size-4" />
            Admin Console
          </Link>
        )}
        <button
          onClick={signOut}
          className="flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
        >
          <LogOut className="size-4" />
          Sign Out
        </button>
      </nav>
    </aside>
  )
}
