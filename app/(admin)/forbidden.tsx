import Link from "next/link"
import { ShieldX } from "lucide-react"

import { Button } from "@/components/ui/button"

export default function AdminForbidden() {
  return (
    <main className="grid min-h-screen place-items-center bg-background px-4">
      <div className="max-w-md rounded-xl bg-card p-8 text-center ring-1 ring-foreground/10">
        <span className="mx-auto grid size-12 place-items-center rounded-xl bg-destructive/10 text-destructive">
          <ShieldX className="size-6" aria-hidden="true" />
        </span>
        <p className="mt-4 text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">403 · Restricted</p>
        <h1 className="mt-1 font-heading text-2xl font-semibold">Lakshimi Textiles staff only</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your account is signed in but does not have staff access. Ask an administrator to grant you a staff role if you should see this area.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Button render={<Link href="/" />}>Back to storefront</Button>
          <Button variant="outline" render={<Link href="/auth/sign-in" />}>Switch account</Button>
        </div>
      </div>
    </main>
  )
}
