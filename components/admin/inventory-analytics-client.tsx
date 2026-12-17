"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import {
  AlertTriangle,
  Boxes,
  Info,
  Loader2,
  PackageX,
  TrendingUp,
} from "lucide-react"
import { toast } from "sonner"

import { formatInr } from "@/lib/money"
import { EmptyState } from "@/components/admin/empty-state"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

type InventoryAnalyticsResponse = {
  range: { preset: string; fromDate: string; toDate: string; timezone: string }
  slowMovingDays: number
  lowVelocityRatio: number
  monthFilter: string | null
  summary: {
    totalActiveProducts: number
    unsoldSkuCount: number
    unsoldVariantRows: number
    slowMovingCount: number
    outOfStockCount: number
    lowStockCount: number
    totalConfiguredCostValueCents: number | null
    productsWithCostCount: number
    hasHistoricalSnapshots: boolean
  }
  topByUnits: Array<{
    productId: string
    name: string
    slug: string
    sku: string
    image: string
    categoryName: string
    unitsSold: number
    revenueCents: number
    currentStock: number
    lastSaleDate: string | null
  }>
  topByRevenue: Array<{
    productId: string
    name: string
    slug: string
    sku: string
    image: string
    categoryName: string
    unitsSold: number
    revenueCents: number
    currentStock: number
    lastSaleDate: string | null
  }>
  categoryRankings: Array<{
    categoryId: string
    categoryName: string
    unitsSold: number
    revenueCents: number
    activeProductCount: number
    topProduct: string
    sharePct: number
  }>
  unsoldStock: Array<{
    productId: string
    name: string
    slug: string
    sku: string
    image: string
    categoryName: string
    size: string
    color: string
    currentStock: number
    unitCostCents: number | null
    stockCostValueCents: number | null
    lastSaleDate: string | null
    daysSinceLastSale: number | null
    stockStatus: string
    risks: string[]
    suggestions: string[]
  }>
  slowMoving: Array<{
    productId: string
    name: string
    slug: string
    sku: string
    image: string
    categoryName: string
    currentStock: number
    unitsSoldInPeriod: number
    revenueCentsInPeriod: number
    sellThroughRatio: number
    lastSaleDate: string | null
    daysSinceLastSale: number | null
    unitCostCents: number | null
    stockCostValueCents: number | null
    risks: string[]
    suggestions: string[]
  }>
  categories: Array<{ id: string; name: string; slug: string }>
  products: Array<{ id: string; name: string; sku: string }>
}

function RiskBadge({ risk }: { risk: string }) {
  const styles: Record<string, string> = {
    out_of_stock: "bg-destructive/10 text-destructive",
    low_stock: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    available_no_sales: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
    slow_moving: "bg-orange-500/15 text-orange-700 dark:text-orange-300",
    high_stock_low_sales: "bg-purple-500/15 text-purple-700 dark:text-purple-300",
  }
  const labels: Record<string, string> = {
    out_of_stock: "Out of stock",
    low_stock: "Low stock",
    available_no_sales: "Available · No sales",
    slow_moving: "Slow-moving",
    high_stock_low_sales: "High stock · Low sales",
  }
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${styles[risk] ?? "bg-muted text-muted-foreground"}`}>
      {labels[risk] ?? risk}
    </span>
  )
}

export function InventoryAnalyticsClient({ initialData }: { initialData: InventoryAnalyticsResponse }) {
  const [data, setData] = React.useState<InventoryAnalyticsResponse>(initialData)
  const [loading, setLoading] = React.useState(false)

  const [preset, setPreset] = React.useState(initialData.range.preset || "30d")
  const [fromDate, setFromDate] = React.useState(initialData.range.fromDate)
  const [toDate, setToDate] = React.useState(initialData.range.toDate)
  const [monthFilter, setMonthFilter] = React.useState("")
  const [categoryId, setCategoryId] = React.useState("all")
  const [productId, setProductId] = React.useState("all")
  const [slowDays, setSlowDays] = React.useState(String(initialData.slowMovingDays || 30))
  const [topN, setTopN] = React.useState<5 | 10 | 20>(10)
  const [rankBy, setRankBy] = React.useState<"revenue" | "units">("revenue")

  async function refreshAnalytics(overrides?: { month?: string; slow?: string }) {
    setLoading(true)
    try {
      const sp = new URLSearchParams()
      sp.set("preset", preset)
      if (preset === "custom") {
        sp.set("from", fromDate)
        sp.set("to", toDate)
      }
      const effMonth = overrides?.month !== undefined ? overrides.month : monthFilter
      if (effMonth) sp.set("month", effMonth)
      if (categoryId !== "all") sp.set("categoryId", categoryId)
      if (productId !== "all") sp.set("productId", productId)
      sp.set("slowDays", overrides?.slow ?? slowDays)

      const res = await fetch(`/api/admin/analytics/inventory?${sp.toString()}`, { cache: "no-store" })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json?.error?.message ?? "Failed to load inventory analytics")
        return
      }
      setData(json)
    } catch {
      toast.error("Network error while loading inventory analytics")
    } finally {
      setLoading(false)
    }
  }

  const rankedProducts = (rankBy === "revenue" ? data.topByRevenue : data.topByUnits).slice(0, topN)

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <Card>
        <CardContent className="pt-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Period</label>
              <select
                className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                value={preset}
                onChange={(e) => setPreset(e.target.value)}
              >
                <option value="7d">Last 7 days</option>
                <option value="30d">Last 30 days</option>
                <option value="this_month">This month</option>
                <option value="prev_month">Previous month</option>
                <option value="yearly">This year</option>
                <option value="custom">Custom range</option>
              </select>
            </div>

            {preset === "custom" && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">From</label>
                  <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">To</label>
                  <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
                </div>
              </>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Month-wise Override</label>
              <Input
                type="month"
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                placeholder="YYYY-MM"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Category</label>
              <select
                className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="all">All categories</option>
                {data.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Product</label>
              <select
                className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
              >
                <option value="all">All products</option>
                {data.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Slow-moving threshold (days)</label>
              <div className="flex gap-1.5">
                <Input
                  type="number"
                  min={1}
                  max={365}
                  value={slowDays}
                  onChange={(e) => setSlowDays(e.target.value)}
                />
                <Button type="button" disabled={loading} onClick={() => refreshAnalytics()}>
                  {loading && <Loader2 className="mr-1.5 size-4 animate-spin" />}
                  Apply
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Risk & Valuation Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs font-medium text-muted-foreground">Unsold SKUs</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums">{data.summary.unsoldSkuCount}</p>
            <p className="mt-1 text-xs text-muted-foreground">{data.summary.unsoldVariantRows} variant/cell rows</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs font-medium text-muted-foreground">Slow-Moving</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums">{data.summary.slowMovingCount}</p>
            <p className="mt-1 text-xs text-muted-foreground">Threshold: {data.slowMovingDays} days</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs font-medium text-muted-foreground">Out of Stock</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-destructive">{data.summary.outOfStockCount}</p>
            <p className="mt-1 text-xs text-muted-foreground">Active products at 0 units</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs font-medium text-muted-foreground">Low Stock (≤10)</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-600">{data.summary.lowStockCount}</p>
            <p className="mt-1 text-xs text-muted-foreground">Active products</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs font-medium text-muted-foreground">Stock Cost Valuation</p>
            {data.summary.totalConfiguredCostValueCents !== null ? (
              <>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
                  {formatInr(data.summary.totalConfiguredCostValueCents)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Based on {data.summary.productsWithCostCount} products with unit cost
                </p>
              </>
            ) : (
              <>
                <p className="mt-1 text-sm font-semibold text-muted-foreground">Purchase cost not configured.</p>
                <p className="mt-1 text-xs text-muted-foreground">Selling price is never used as cost.</p>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Historical limitation notice */}
      {!data.summary.hasHistoricalSnapshots && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          <Info className="mt-0.5 size-4 shrink-0" />
          <div>
            <strong>Historical stock note:</strong> Only current stock levels and recorded sales are available for prior periods. A <code>StockMovement</code> ledger has been enabled for future inventory changes.
          </div>
        </div>
      )}

      <Tabs defaultValue="top-selling" className="space-y-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="top-selling">Highest-Selling Products</TabsTrigger>
          <TabsTrigger value="categories">Highest-Selling Categories</TabsTrigger>
          <TabsTrigger value="unsold">Unsold Stock ({data.unsoldStock.length})</TabsTrigger>
          <TabsTrigger value="slow-moving">Slow-Moving & Risk ({data.slowMoving.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="top-selling">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <TrendingUp className="size-4 text-primary" />
                  Top {topN} Products ({rankBy === "revenue" ? "by Revenue" : "by Units Sold"})
                </CardTitle>
                <div className="flex flex-wrap gap-2">
                  <div className="flex rounded-md border border-input p-0.5">
                    <Button
                      size="sm"
                      variant={rankBy === "revenue" ? "default" : "ghost"}
                      onClick={() => setRankBy("revenue")}
                    >
                      By Revenue
                    </Button>
                    <Button
                      size="sm"
                      variant={rankBy === "units" ? "default" : "ghost"}
                      onClick={() => setRankBy("units")}
                    >
                      By Units Sold
                    </Button>
                  </div>
                  <div className="flex rounded-md border border-input p-0.5">
                    {([5, 10, 20] as const).map((n) => (
                      <Button
                        key={n}
                        size="sm"
                        variant={topN === n ? "default" : "ghost"}
                        onClick={() => setTopN(n)}
                      >
                        Top {n}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {rankedProducts.length === 0 ? (
                <EmptyState
                  icon={Boxes}
                  title="No sales recorded in this period"
                  message="Try selecting a wider date range or clearing filters."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead>SKU</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead className="text-right">Units Sold</TableHead>
                      <TableHead className="text-right">Revenue</TableHead>
                      <TableHead className="text-right">Current Stock</TableHead>
                      <TableHead>Last Sale</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rankedProducts.map((p) => (
                      <TableRow key={p.productId}>
                        <TableCell>
                          <Link href={`/admin/products?q=${encodeURIComponent(p.sku)}`} className="flex items-center gap-2.5 hover:underline">
                            <Image src={p.image} alt={p.name} width={36} height={36} className="size-9 rounded-md object-cover" />
                            <span className="font-medium">{p.name}</span>
                          </Link>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">{p.sku}</TableCell>
                        <TableCell className="text-xs">{p.categoryName}</TableCell>
                        <TableCell className="text-right font-mono font-semibold tabular-nums">{p.unitsSold}</TableCell>
                        <TableCell className="text-right font-mono font-semibold tabular-nums">{formatInr(p.revenueCents)}</TableCell>
                        <TableCell className="text-right tabular-nums">{p.currentStock}</TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">{p.lastSaleDate ?? "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="categories">
          <Card>
            <CardContent className="pt-5">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Category</TableHead>
                    <TableHead className="text-right">Units Sold</TableHead>
                    <TableHead className="text-right">Total Revenue</TableHead>
                    <TableHead className="text-right">Active Products</TableHead>
                    <TableHead>Highest-Selling Product</TableHead>
                    <TableHead className="text-right">% of Total Sales</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.categoryRankings.map((c) => (
                    <TableRow key={c.categoryId}>
                      <TableCell className="font-medium">{c.categoryName}</TableCell>
                      <TableCell className="text-right tabular-nums">{c.unitsSold}</TableCell>
                      <TableCell className="text-right font-mono font-semibold tabular-nums">{formatInr(c.revenueCents)}</TableCell>
                      <TableCell className="text-right tabular-nums">{c.activeProductCount}</TableCell>
                      <TableCell className="text-xs">{c.topProduct}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{c.sharePct}%</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="unsold">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <PackageX className="size-4 text-destructive" />
                Unsold Stock
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Stock available but no sales recorded in the selected period.
              </p>
            </CardHeader>
            <CardContent>
              {data.unsoldStock.length === 0 ? (
                <EmptyState
                  icon={Boxes}
                  title="No unsold stock in this period"
                  message="Every in-stock product recorded at least one sale."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead>SKU</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Size / Colour</TableHead>
                      <TableHead className="text-right">Stock</TableHead>
                      <TableHead className="text-right">Stock Cost Value</TableHead>
                      <TableHead>Last Sale</TableHead>
                      <TableHead>Status & Suggestions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.unsoldStock.map((u, idx) => (
                      <TableRow key={`${u.productId}-${u.size}-${u.color}-${idx}`}>
                        <TableCell>
                          <Link href={`/admin/products?q=${encodeURIComponent(u.sku)}`} className="flex items-center gap-2.5 hover:underline">
                            <Image src={u.image} alt={u.name} width={36} height={36} className="size-9 rounded-md object-cover" />
                            <span className="font-medium">{u.name}</span>
                          </Link>
                        </TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">{u.sku}</TableCell>
                        <TableCell className="text-xs">{u.categoryName}</TableCell>
                        <TableCell className="text-xs">{u.size} · {u.color}</TableCell>
                        <TableCell className="text-right font-mono font-semibold tabular-nums">{u.currentStock}</TableCell>
                        <TableCell className="text-right text-xs">
                          {u.stockCostValueCents !== null ? (
                            <span className="font-mono">{formatInr(u.stockCostValueCents)}</span>
                          ) : (
                            <span className="text-muted-foreground">Purchase cost not configured.</span>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {u.lastSaleDate ? `${u.lastSaleDate} (${u.daysSinceLastSale}d ago)` : "Never sold"}
                        </TableCell>
                        <TableCell className="max-w-xs space-y-1">
                          <div className="flex flex-wrap gap-1">
                            {u.risks.map((r) => <RiskBadge key={r} risk={r} />)}
                          </div>
                          <p className="text-[11px] text-muted-foreground">{u.suggestions[0]}</p>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="slow-moving">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <AlertTriangle className="size-4 text-amber-600" />
                  Slow-Moving Stock (≥ {data.slowMovingDays} days or low sell-through)
                </CardTitle>
                <div className="flex gap-1.5">
                  {[30, 60, 90].map((d) => (
                    <Button
                      key={d}
                      size="sm"
                      variant={Number(slowDays) === d ? "default" : "outline"}
                      onClick={() => {
                        setSlowDays(String(d))
                        void refreshAnalytics({ slow: String(d) })
                      }}
                    >
                      {d} days
                    </Button>
                  ))}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {data.slowMoving.length === 0 ? (
                <EmptyState
                  icon={Boxes}
                  title="No slow-moving stock detected"
                  message="All products are moving above your configured threshold."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead className="text-right">Stock</TableHead>
                      <TableHead className="text-right">Sold (Period)</TableHead>
                      <TableHead className="text-right">Days Since Sale</TableHead>
                      <TableHead>Risk Indicators</TableHead>
                      <TableHead>Action Suggestions (Read-only)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.slowMoving.map((s) => (
                      <TableRow key={s.productId}>
                        <TableCell>
                          <Link href={`/admin/products?q=${encodeURIComponent(s.sku)}`} className="flex items-center gap-2.5 hover:underline">
                            <Image src={s.image} alt={s.name} width={36} height={36} className="size-9 rounded-md object-cover" />
                            <div>
                              <p className="font-medium">{s.name}</p>
                              <p className="font-mono text-[11px] text-muted-foreground">{s.sku}</p>
                            </div>
                          </Link>
                        </TableCell>
                        <TableCell className="text-xs">{s.categoryName}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{s.currentStock}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{s.unitsSoldInPeriod}</TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {s.daysSinceLastSale !== null ? `${s.daysSinceLastSale}d` : "Never"}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {s.risks.map((r) => <RiskBadge key={r} risk={r} />)}
                          </div>
                        </TableCell>
                        <TableCell className="max-w-xs text-xs text-muted-foreground">
                          <ul className="list-disc pl-4 space-y-0.5">
                            {s.suggestions.map((sg, idx) => (
                              <li key={idx}>{sg}</li>
                            ))}
                          </ul>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
