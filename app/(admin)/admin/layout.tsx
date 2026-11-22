import type { Metadata } from "next"
import { requireRole, AuthError } from "@/lib/auth"
import { redirect } from "next/navigation"
import { AdminNav } from "./admin-nav"
import { ShieldX } from "lucide-react"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Admin Console", robots: { index: false, follow: false } }

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  let staff
  try {
    staff = await requireRole("staff", "admin")
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.code === "not_authenticated") redirect("/auth/sign-in?next=/admin")
      // Signed in but not staff — honest 403, not a redirect loop.
      return (
        <div className="mx-auto max-w-md px-4 py-24 text-center">
          <ShieldX className="mx-auto size-10 text-muted-foreground" />
          <h1 className="mt-4 text-xl font-bold text-foreground">No access</h1>
          <p className="mt-2 text-sm text-muted-foreground">This area is restricted to Ember staff. If you believe this is a mistake, contact your administrator.</p>
        </div>
      )
    }
    throw error
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-chart-4">Staff only</p>
          <h1 className="text-2xl font-bold text-foreground">Admin Console</h1>
        </div>
        <p className="text-xs text-muted-foreground">Signed in as <span className="font-medium text-foreground">{staff.name}</span> · {staff.role}</p>
      </div>
      <div className="flex flex-col gap-8 md:flex-row">
        <AdminNav role={staff.role} />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  )
}
