"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { LayoutDashboard, Package, Undo2, Star, Boxes, Users, Store, LogOut } from "lucide-react"
import { cn } from "@/lib/utils"
import { apiFetch } from "@/lib/client-api"
import { toast } from "sonner"

const items = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/orders", label: "Orders", icon: Package },
  { href: "/admin/returns", label: "Returns & Exchanges", icon: Undo2 },
  { href: "/admin/reviews", label: "Reviews", icon: Star },
  { href: "/admin/products", label: "Stock", icon: Boxes },
]

export function AdminNav({ role }: { role: "customer" | "staff" | "admin" }) {
  const pathname = usePathname()
  const router = useRouter()

  async function signOut() {
    await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => undefined)
    toast.success("Signed out")
    router.push("/")
    router.refresh()
  }

  const link = (href: string, label: string, Icon: typeof Package, exact = false) => {
    const active = exact ? pathname === href : pathname.startsWith(href)
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
          active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )}
      >
        <Icon className="size-4" />
        {label}
      </Link>
    )
  }

  return (
    <aside className="md:w-56 md:shrink-0">
      <nav className="flex gap-1 overflow-x-auto pb-2 md:flex-col md:pb-0" aria-label="Admin navigation">
        {items.map((item) => link(item.href, item.label, item.icon, item.exact))}
        {role === "admin" && link("/admin/team", "Team & Roles", Users)}
        <Link href="/" className="mt-2 flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
          <Store className="size-4" />
          View storefront
        </Link>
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
