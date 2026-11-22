import { db } from "@/lib/db"
import { StockEditor } from "./stock-editor"

export const dynamic = "force-dynamic"

export default async function AdminProductsPage() {
  // Worst-first: out of stock, then lowest stock first.
  const products = await db.product.findMany({
    where: { status: "active", stock: { lte: 25 } },
    orderBy: [{ stock: "asc" }, { name: "asc" }],
    take: 60,
    select: { id: true, name: true, sku: true, stock: true, status: true, variants: { select: { id: true, type: true, value: true, stock: true } } },
  })

  return (
    <div>
      <h2 className="text-lg font-semibold text-foreground">Stock levels</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">Active products at or below 25 units, worst first. Edits save immediately and write an audit log.</p>

      <div className="mt-4 flex flex-col gap-2">
        {products.map((p) => (
          <div key={p.id} className="rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-foreground">{p.name}</p>
                <p className="text-[10px] uppercase tracking-wide text-muted-foreground">SKU {p.sku}</p>
              </div>
              <StockEditor productId={p.id} stock={p.stock} />
            </div>
            {p.variants.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
                {p.variants.map((v) => (
                  <StockEditor key={v.id} productId={p.id} variantId={v.id} label={`${v.type}: ${v.value}`} stock={v.stock} compact />
                ))}
              </div>
            )}
          </div>
        ))}
        {products.length === 0 && <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Stock healthy — nothing at or below 25 units.</p>}
      </div>
    </div>
  )
}
