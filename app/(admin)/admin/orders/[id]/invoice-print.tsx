"use client"

import * as React from "react"
import { Printer } from "lucide-react"

import { Button } from "@/components/ui/button"

export function InvoiceAutoPrint() {
  React.useEffect(() => {
    const timer = setTimeout(() => window.print(), 250)
    return () => clearTimeout(timer)
  }, [])
  return null
}

export function PrintButton() {
  return (
    <Button variant="outline" size="sm" onClick={() => window.print()}>
      <Printer aria-hidden="true" />
      Print
    </Button>
  )
}
