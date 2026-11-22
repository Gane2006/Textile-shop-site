"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Loader2, CheckCircle2 } from "lucide-react"
import { toast } from "sonner"
import { apiFetch, ApiError } from "@/lib/client-api"

const TOPICS = [
  ["order", "Order issue"],
  ["fit", "Fit & sizing"],
  ["returns", "Returns & exchanges"],
  ["product", "Product question"],
  ["privacy", "Privacy request"],
  ["other", "Other"],
] as const

export function ContactForm() {
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [topic, setTopic] = useState<string>("order")
  const [message, setMessage] = useState("")
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setSending(true)
    try {
      await apiFetch("/api/contact", { method: "POST", body: { name, email, topic, message } })
      setSent(true)
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Could not send your message — please try again.")
    } finally {
      setSending(false)
    }
  }

  if (sent) {
    return (
      <div className="rounded-xl border border-chart-2/40 bg-chart-2/5 p-6 text-center">
        <CheckCircle2 className="mx-auto size-8 text-chart-2" />
        <p className="mt-2 font-semibold text-foreground">Message received</p>
        <p className="mt-1 text-sm text-muted-foreground">We answer within 1–2 business days. A confirmation email is on its way to {email}.</p>
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="contact-name" className="text-xs font-medium text-muted-foreground">Name</label>
          <Input id="contact-name" required value={name} onChange={(e) => setName(e.target.value)} disabled={sending} autoComplete="name" />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="contact-email" className="text-xs font-medium text-muted-foreground">Email</label>
          <Input id="contact-email" required type="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={sending} autoComplete="email" />
        </div>
      </div>
      <div className="flex flex-col gap-1.5 sm:max-w-xs">
        <label htmlFor="contact-topic" className="text-xs font-medium text-muted-foreground">Topic</label>
        <Select value={topic} onValueChange={(v) => setTopic(v ?? "order")}>
          <SelectTrigger id="contact-topic"><SelectValue /></SelectTrigger>
          <SelectContent>
            {TOPICS.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="contact-message" className="text-xs font-medium text-muted-foreground">Message</label>
        <Textarea id="contact-message" required minLength={10} maxLength={4000} rows={5} value={message} onChange={(e) => setMessage(e.target.value)} disabled={sending} placeholder="Include your order number if it's about a purchase…" />
      </div>
      <div>
        <Button type="submit" disabled={sending || message.trim().length < 10}>
          {sending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
          Send message
        </Button>
      </div>
    </form>
  )
}
