"use client"

import { useState } from "react"
import { Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { useCurrency } from "@/components/currency-provider"
import { SUPPORTED_CURRENCIES, type StoreCurrency } from "@/lib/money"

const LABEL: Record<StoreCurrency, string> = {
  USD: "USD — US Dollar",
  EUR: "EUR — Euro",
  GBP: "GBP — British Pound",
  INR: "INR — Indian Rupee",
  JPY: "JPY — Japanese Yen",
}

export function CurrencySelector() {
  const { currency, setCurrency } = useCurrency()
  const [open, setOpen] = useState(false)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={
        <Button variant="ghost" size="sm" className="h-8 gap-1 px-2 text-xs" aria-label={`Currency: ${currency}`} />
      }>
        <span>{currency}</span>
      </PopoverTrigger>
      <PopoverContent className="w-56 p-1" align="end">
        {SUPPORTED_CURRENCIES.map((code) => (
          <button
            key={code}
            onClick={() => { setCurrency(code); setOpen(false) }}
            className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-accent"
            aria-pressed={currency === code}
          >
            <span>{LABEL[code]}</span>
            {currency === code && <Check className="size-4 text-primary" />}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  )
}
