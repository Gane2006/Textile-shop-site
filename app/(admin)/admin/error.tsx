"use client"

import { AlertCircle, RotateCcw } from "lucide-react"

import { Button } from "@/components/ui/button"

export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg rounded-xl bg-card p-8 text-center ring-1 ring-foreground/10">
      <span className="mx-auto grid size-12 place-items-center rounded-xl bg-destructive/10 text-destructive">
        <AlertCircle className="size-6" aria-hidden="true" />
      </span>
      <h1 className="mt-4 font-heading text-xl font-semibold">This panel could not load</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        The data query failed. No changes were made. Try again, or reload the page.
      </p>
      {error.digest && <p className="mt-2 font-mono text-[10px] text-muted-foreground">Ref: {error.digest}</p>}
      <Button className="mt-5" onClick={reset}>
        <RotateCcw aria-hidden="true" />
        Retry
      </Button>
    </div>
  )
}
