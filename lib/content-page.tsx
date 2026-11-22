// Shared chrome for static content pages (footer links). Keeps policy pages
// accessible, consistent and easy to audit.
export function ContentShell({
  title,
  lede,
  updated,
  children,
}: {
  title: string
  lede?: string
  updated?: string
  children: React.ReactNode
}) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold tracking-tight text-foreground">{title}</h1>
      {lede && <p className="mt-3 text-base leading-relaxed text-muted-foreground">{lede}</p>}
      {updated && <p className="mt-1 text-xs text-muted-foreground">Last updated: {updated}</p>}
      <div className="mt-8 flex flex-col gap-6 text-[15px] leading-relaxed text-muted-foreground [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-foreground [&_h3]:font-semibold [&_h3]:text-foreground [&_a]:text-primary [&_a]:hover:underline [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:pl-5 [&_li]:mt-1">
        {children}
      </div>
    </div>
  )
}
