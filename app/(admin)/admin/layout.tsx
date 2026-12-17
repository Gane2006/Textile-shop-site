import type { Metadata } from "next"
import { forbidden, redirect } from "next/navigation"

import { AuthError, requireRole } from "@/lib/auth"
import { getAdminSettings } from "@/lib/settings"
import { AdminShell } from "@/components/admin/admin-shell"
import "./admin.css"

export const dynamic = "force-dynamic"
export const metadata: Metadata = {
  title: { default: "Lakshimi Textiles Ops", template: "%s · Lakshimi Textiles Ops" },
  robots: { index: false, follow: false },
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  let staff
  try {
    staff = await requireRole("staff", "admin")
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.code === "not_authenticated") redirect("/auth/sign-in?next=/admin")
      // Next's auth interrupt produces a real HTTP 403 (requires experimental.authInterrupts).
      if (error.code === "forbidden") forbidden()
    }
    throw error
  }

  const settings = await getAdminSettings()

  return (
    <AdminShell
      staffName={staff.name}
      staffRole={staff.role}
      environment={process.env.NODE_ENV ?? "development"}
      shopName={settings.shopName}
      consoleName={settings.consoleName}
    >
      {children}
    </AdminShell>
  )
}
