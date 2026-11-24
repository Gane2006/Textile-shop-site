"use client"

import * as React from "react"
import { Clipboard, ClipboardCheck } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"

export function QuestionDraft({ author, question }: { author: string; question: string }) {
  const [copied, setCopied] = React.useState(false)

  // There is no admin answer endpoint in this API, so staff get an honest,
  // read-only draft they can copy into the support inbox.
  const draft = `Hi ${author},\n\nThanks for asking about: ${question}\n\nThanks for reaching out — we'll follow up with the sizing and fit details shortly.\n\n— Lakshimi Textiles Support`

  async function copy() {
    try {
      await navigator.clipboard.writeText(draft)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
      toast.success("Draft copied to clipboard")
    } catch {
      toast.error("Clipboard unavailable — select the draft text and copy it manually")
    }
  }

  return (
    <div className="mt-3 rounded-lg bg-muted/40 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">Suggested reply draft · read-only</p>
        <Button size="xs" variant="outline" onClick={copy}>
          {copied ? <ClipboardCheck aria-hidden="true" /> : <Clipboard aria-hidden="true" />}
          {copied ? "Copied" : "Copy draft"}
        </Button>
      </div>
      <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap font-sans text-xs text-muted-foreground">{draft}</pre>
      <p className="mt-2 text-[11px] text-muted-foreground">
        Answering questions from the admin console is not available in this API yet. Copy the draft and reply from your support inbox.
      </p>
    </div>
  )
}
