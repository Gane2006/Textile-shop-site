import { requireRole, AuthError } from "@/lib/auth"
import { redirect } from "next/navigation"
import { db } from "@/lib/db"
import { RoleSelect } from "./role-select"
import { GrantForm } from "./grant-form"

export const dynamic = "force-dynamic"

export default async function AdminTeamPage() {
  let admin
  try {
    admin = await requireRole("admin")
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.code === "not_authenticated") redirect("/auth/sign-in?next=/admin/team")
      redirect("/admin")
    }
    throw error
  }

  const members = await db.customer.findMany({
    where: { role: { in: ["staff", "admin"] } },
    orderBy: [{ role: "asc" }, { name: "asc" }],
    select: { id: true, name: true, email: true, role: true, emailVerifiedAt: true, createdAt: true },
  })

  return (
    <div>
      <h2 className="text-lg font-semibold text-foreground">Team & roles</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">
        Staff can operate orders, returns, reviews and stock. Admins can additionally change roles. Changing a role forces that user to sign in again.
      </p>

      <div className="mt-4 overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
            <tr><th className="px-4 py-2">Name</th><th className="px-4 py-2">Email</th><th className="px-4 py-2">Verified</th><th className="px-4 py-2">Role</th></tr>
          </thead>
          <tbody className="divide-y divide-border">
            {members.map((m) => (
              <tr key={m.id} className="hover:bg-muted/30">
                <td className="px-4 py-2 font-medium text-foreground">{m.name}</td>
                <td className="px-4 py-2 text-muted-foreground">{m.email}</td>
                <td className="px-4 py-2 text-xs text-muted-foreground">{m.emailVerifiedAt ? "yes" : "no"}</td>
                <td className="px-4 py-2">
                  {m.id === admin.id ? (
                    <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">admin (you)</span>
                  ) : (
                    <RoleSelect customerId={m.id} role={m.role as "customer" | "staff" | "admin"} />
                  )}
                </td>
              </tr>
            ))}
            {members.length === 0 && <tr><td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">No staff or admin accounts yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <GrantForm />
    </div>
  )
}
