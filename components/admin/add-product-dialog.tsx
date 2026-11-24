"use client"

import * as React from "react"
import { Plus } from "lucide-react"

import { ProductFormDialog, type CategoryOption } from "@/components/admin/product-form-dialog"
import { Button } from "@/components/ui/button"

export function AddProductDialog({ categories }: { categories: CategoryOption[] }) {
  const [open, setOpen] = React.useState(false)

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus aria-hidden="true" />
        Add product
      </Button>
      {open && <ProductFormDialog categories={categories} open onOpenChange={setOpen} />}
    </>
  )
}
