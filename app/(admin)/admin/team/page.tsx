import { forbidden, redirect } from "next/navigation"
import { ShieldCheck, Users } from "lucide-react"

import { AuthError, requireRole } from "@/lib/auth"
import { db } from "@/lib/db"
import { AdminPage } from "@/components/admin/admin-page"
import { EmptyState } from "@/components/admin/empty-state"
import { StatusPill } from "@/components/admin/status-pill"
import { TeamGrantForm } from "@/components/admin/team-grant-form"
import { TeamRoleSelect } from "@/components/admin/team-role-select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

export const dynamic = "force-dynamic"

export default async function AdminTeamPage() {
  let current
  try {
    current = await requireRole("admin")
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.code === "not_authenticated") redirect("/auth/sign-in?next=/admin/team")
      if (error.code === "forbidden") forbidden()
    }
    throw error
  }

  const members = await db.customer.findMany({
    where: { role: { in: ["staff", "admin"] } },
    orderBy: [{ role: "asc" }, { name: "asc" }],
    select: { id: true, name: true, email: true, role: true, emailVerifiedAt: true, createdAt: true },
  })

  const adminCount = members.filter((member) => member.role === "admin").length

  return (
    <AdminPage
      eyebrow="Team"
      title="Team & Roles"
      description="Admin-only role management. Staff can use the rest of the console but cannot view or change this page."
      actions={
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-3 py-1.5 text-xs font-medium text-primary">
          <ShieldCheck className="size-3.5" aria-hidden="true" />
          {adminCount} admin{adminCount === 1 ? "" : "s"} · {members.length} staff
        </span>
      }
    >
      <section className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <h2 className="font-heading text-sm font-semibold">Current team</h2>
            <p className="text-xs text-muted-foreground">Role changes take effect immediately by invalidating sessions</p>
          </div>
          <Users className="size-4 text-muted-foreground" aria-hidden="true" />
        </div>
        {members.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={Users}
              title="No staff accounts"
              message="Grant access to an existing customer account below to add the first member of staff."
            />
          </div>
        ) : (
          <Table data-admin-table>
            <caption className="sr-only">Staff and admin accounts</caption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Verified</TableHead>
                <TableHead>Role / action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map((member) => (
                <TableRow key={member.id}>
                  <TableCell className="font-medium">
                    {member.name}
                    {member.id === current.id && <span className="ml-2 text-[11px] text-muted-foreground">(you)</span>}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{member.email}</TableCell>
                  <TableCell>
                    <StatusPill status={member.emailVerifiedAt ? "active" : "pending"} label={member.emailVerifiedAt ? "yes" : "no"} />
                  </TableCell>
                  <TableCell>
                    <TeamRoleSelect
                      customerId={member.id}
                      name={member.name}
                      email={member.email}
                      role={member.role as "customer" | "staff" | "admin"}
                      isSelf={member.id === current.id}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <div className="mt-6">
        <h2 className="mb-3 font-heading text-sm font-semibold">Add a team member</h2>
        <TeamGrantForm />
      </div>
    </AdminPage>
  )
}
