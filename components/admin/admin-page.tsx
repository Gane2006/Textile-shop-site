import * as React from "react"

import { PageHeader } from "./page-header"

export function AdminPage({
  title,
  description,
  eyebrow,
  actions,
  children,
}: {
  title: string
  description?: string
  eyebrow?: string
  actions?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="mx-auto w-full max-w-[1600px]">
      <PageHeader title={title} description={description} eyebrow={eyebrow} actions={actions} />
      {children}
    </section>
  )
}
