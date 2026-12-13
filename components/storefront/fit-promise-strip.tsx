const promises = [
  {
    label: "Fit Passport",
    detail: "Per-size fit scores before you buy",
  },
  {
    label: "Free fit exchanges",
    detail: "Swap the size, keep the style",
  },
  {
    label: "30-day returns",
    detail: "On everything, no fine print",
  },
]

export function FitPromiseStrip() {
  return (
    <section aria-label="Fit promise" className="border-b border-pattern/40 bg-pattern text-pattern-foreground">
      <dl className="mx-auto grid max-w-7xl grid-cols-1 divide-y divide-dashed divide-pattern-foreground/25 px-4 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-6 lg:px-8">
        {promises.map((promise) => (
          <div
            key={promise.label}
            className="flex items-baseline justify-between gap-4 py-4 sm:flex-col sm:items-start sm:gap-1 sm:px-6 sm:py-5 sm:first:pl-0 sm:last:pr-0"
          >
            <dt className="font-heading text-base font-semibold tracking-tight text-pattern-foreground">
              {promise.label}
            </dt>
            <dd className="text-right text-xs text-pattern-foreground/75 sm:text-left">
              {promise.detail}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
