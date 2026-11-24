"use client"

import * as React from "react"
import { Braces } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

export type WebhookEventRow = {
  id: string
  eventId: string
  type: string
  receivedAt: string
  processedAt: string | null
  error: string | null
}

export function WebhookEventDialog({ event }: { event: WebhookEventRow }) {
  const [open, setOpen] = React.useState(false)

  const payload = {
    eventId: event.eventId,
    type: event.type,
    receivedAt: event.receivedAt,
    processedAt: event.processedAt,
    error: event.error,
    note: "Raw Stripe request body is not persisted by the webhook handler; this is the stored event record.",
  }
  const pretty = JSON.stringify(payload, null, 2)

  return (
    <>
      <Button size="xs" variant="outline" onClick={() => setOpen(true)} aria-label={`Inspect stored JSON for ${event.eventId}`}>
        <Braces aria-hidden="true" />
        Inspect JSON
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-heading text-base font-semibold">Stored event JSON</DialogTitle>
            <DialogDescription className="font-mono text-xs break-all">{event.eventId}</DialogDescription>
          </DialogHeader>
          {/* React escapes every character here; no dangerouslySetInnerHTML is used anywhere. */}
          <pre className="overflow-x-auto rounded-lg bg-muted/50 p-4 font-mono text-xs leading-relaxed text-foreground">{pretty}</pre>
          <p className="text-[11px] text-muted-foreground">
            Read-only. The webhook handler stores event identity, type, timestamps and errors — not the raw Stripe payload.
          </p>
        </DialogContent>
      </Dialog>
    </>
  )
}
