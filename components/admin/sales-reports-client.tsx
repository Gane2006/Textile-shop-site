"use client"

import * as React from "react"
import Link from "next/link"
import {
  Calendar,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Loader2,
  TrendingDown,
  TrendingUp,
} from "lucide-react"
import { toast } from "sonner"

import { formatInr } from "@/lib/money"
import { BarChart } from "@/components/admin/bar-chart"
import { HorizontalBarComparison, RevenueLineChart } from "@/components/admin/analytics-charts"
import { EmptyState } from "@/components/admin/empty-state"
import { StatusPill } from "@/components/admin/status-pill"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

type SalesApiResponse = {
  range: { preset: string; fromDate: string; toDate: string; timezone: string }
  summary: {
    totalOrders: number
    unitsSold: number
    grossSalesCents: number
    discountsCents: number
    refundsCents: number
    netSalesCents: number
    aovCents: number
  }
  dateWise: Array<{
    date: string
    totalOrders: number
    unitsSold: number
    grossSalesCents: number
    discountsCents: number
    refundsCents: number
    netSalesCents: number
    paymentMethods: string
  }>
  monthWise: Array<{
    month: string
    monthLabel: string
    totalOrders: number
    unitsSold: number
    grossSalesCents: number
    discountsCents: number
    refundsCents: number
    netSalesCents: number
    topProduct: string
    topCategory: string
  }>
  categoryWise: Array<{
    categoryId: string
    categoryName: string
    categorySlug: string
    unitsSold: number
    orderCount: number
    grossRevenueCents: number
    netSalesCents: number
    sharePct: number
    topProduct: string
    lowestProduct: string
  }>
  productWise: Array<{
    productId: string
    name: string
    sku: string
    categoryName: string
    unitsSold: number
    revenueCents: number
    avgSellingPriceCents: number
    currentStock: number
    lastSaleDate: string | null
    trendPct: number | null
  }>
  top10ByRevenue: Array<{
    productId: string
    name: string
    sku: string
    revenueCents: number
    unitsSold: number
  }>
  top10ByUnits: Array<{
    productId: string
    name: string
    sku: string
    revenueCents: number
    unitsSold: number
  }>
  previousNetSalesCents: number
  overallTrendPct: number | null
  categories: Array<{ id: string; name: string; slug: string }>
  products: Array<{ id: string; name: string; sku: string; categoryId: string }>
}

type DateOrdersResponse = {
  date: string
  timeZone: string
  orders: Array<{
    id: string
    orderNumber: string
    status: string
    paymentStatus: string
    paymentMethod: string
    totalCents: number
    discountCents: number
    refundedCents: number
    itemCount: number
    createdAtIso: string
  }>
}

const PRESETS = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
  { id: "this_month", label: "This month" },
  { id: "prev_month", label: "Previous month" },
  { id: "yearly", label: "Yearly" },
  { id: "custom", label: "Custom" },
] as const

const PRODUCT_SORTS = [
  { id: "revenue_desc", label: "Highest revenue" },
  { id: "units_desc", label: "Highest units sold" },
  { id: "units_asc", label: "Lowest units sold" },
  { id: "no_sales", label: "No sales" },
  { id: "stock_desc", label: "Current stock" },
] as const

export function SalesReportsClient({ initialData }: { initialData: SalesApiResponse }) {
  const [data, setData] = React.useState<SalesApiResponse>(initialData)
  const [loading, setLoading] = React.useState(false)
  const [exporting, setExporting] = React.useState<"csv" | "xlsx" | "pdf" | null>(null)

  const [preset, setPreset] = React.useState(initialData.range.preset || "30d")
  const [fromDate, setFromDate] = React.useState(initialData.range.fromDate)
  const [toDate, setToDate] = React.useState(initialData.range.toDate)
  const [year, setYear] = React.useState(initialData.range.fromDate.slice(0, 4))
  const [categoryId, setCategoryId] = React.useState("all")
  const [productId, setProductId] = React.useState("all")
  const [variant, setVariant] = React.useState("")
  const [orderStatus, setOrderStatus] = React.useState("all")
  const [paymentStatus, setPaymentStatus] = React.useState("all")

  const [productSort, setProductSort] = React.useState<string>("revenue_desc")
  const [productSearch, setProductSearch] = React.useState("")
  const [productPage, setProductPage] = React.useState(1)

  const [inspectDate, setInspectDate] = React.useState<string | null>(null)
  const [dateOrders, setDateOrders] = React.useState<DateOrdersResponse | null>(null)
  const [dateOrdersLoading, setDateOrdersLoading] = React.useState(false)

  const buildQuery = React.useCallback(
    (overridePreset?: string) => {
      const p = overridePreset ?? preset
      const sp = new URLSearchParams()
      sp.set("preset", p)
      if (p === "custom") {
        sp.set("from", fromDate)
        sp.set("to", toDate)
      }
      if (p === "yearly") {
        sp.set("year", year)
      }
      if (categoryId !== "all") sp.set("categoryId", categoryId)
      if (productId !== "all") sp.set("productId", productId)
      if (variant.trim()) sp.set("variant", variant.trim())
      if (orderStatus !== "all") sp.set("orderStatus", orderStatus)
      if (paymentStatus !== "all") sp.set("paymentStatus", paymentStatus)
      return sp
    },
    [preset, fromDate, toDate, year, categoryId, productId, variant, orderStatus, paymentStatus],
  )

  async function fetchReport(overridePreset?: string) {
    setLoading(true)
    try {
      const sp = buildQuery(overridePreset)
      const res = await fetch(`/api/admin/reports/sales?${sp.toString()}`, { cache: "no-store" })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json?.error?.message ?? "Could not load sales report")
        return
      }
      setData(json)
      setFromDate(json.range.fromDate)
      setToDate(json.range.toDate)
      setProductPage(1)
    } catch {
      toast.error("Network error while loading sales report")
    } finally {
      setLoading(false)
    }
  }

  async function handleExport(format: "csv" | "xlsx" | "pdf") {
    setExporting(format)
    try {
      const sp = buildQuery()
      sp.set("format", format)
      const res = await fetch(`/api/admin/reports/sales/export?${sp.toString()}`)
      if (!res.ok) {
        const err = await res.json().catch(() => null)
        toast.error(err?.error?.message ?? `Failed to export ${format.toUpperCase()}`)
        return
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `sri-lakshmi-sales-${data.range.fromDate}-to-${data.range.toDate}.${format}`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast.success(`Exported ${format.toUpperCase()} report`)
    } catch {
      toast.error(`Could not download ${format.toUpperCase()} report`)
    } finally {
      setExporting(null)
    }
  }

  async function openDateDetails(dateKey: string) {
    setInspectDate(dateKey)
    setDateOrdersLoading(true)
    try {
      const sp = buildQuery()
      sp.set("date", dateKey)
      const res = await fetch(`/api/admin/reports/sales?${sp.toString()}`, { cache: "no-store" })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json?.error?.message ?? "Could not load orders for date")
        return
      }
      setDateOrders(json)
    } catch {
      toast.error("Failed to load daily orders")
    } finally {
      setDateOrdersLoading(false)
    }
  }

  const sortedProducts = React.useMemo(() => {
    const q = productSearch.trim().toLowerCase()
    let rows = data.productWise.filter(
      (p) => !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.categoryName.toLowerCase().includes(q),
    )
    if (productSort === "no_sales") {
      rows = rows.filter((p) => p.unitsSold === 0)
    }
    return [...rows].sort((a, b) => {
      switch (productSort) {
        case "units_desc":
          return b.unitsSold - a.unitsSold || b.revenueCents - a.revenueCents
        case "units_asc":
          return a.unitsSold - b.unitsSold || a.revenueCents - b.revenueCents
        case "stock_desc":
          return b.currentStock - a.currentStock
        case "no_sales":
          return b.currentStock - a.currentStock
        case "revenue_desc":
        default:
          return b.revenueCents - a.revenueCents || b.unitsSold - a.unitsSold
      }
    })
  }, [data.productWise, productSort, productSearch])

  const pageSize = 20
  const pageCount = Math.max(1, Math.ceil(sortedProducts.length / pageSize))
  const pagedProducts = sortedProducts.slice((productPage - 1) * pageSize, productPage * pageSize)

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Filter className="size-4 text-primary" />
              Report Filters
              <span className="text-xs font-normal text-muted-foreground">
                ({data.range.fromDate} → {data.range.toDate} · {data.range.timezone})
              </span>
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={Boolean(exporting)}
                onClick={() => handleExport("csv")}
              >
                {exporting === "csv" ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <Download className="mr-1.5 size-3.5" />}
                CSV
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={Boolean(exporting)}
                onClick={() => handleExport("xlsx")}
              >
                {exporting === "xlsx" ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <FileSpreadsheet className="mr-1.5 size-3.5" />}
                Excel (.xlsx)
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={Boolean(exporting)}
                onClick={() => handleExport("pdf")}
              >
                {exporting === "pdf" ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <FileText className="mr-1.5 size-3.5" />}
                PDF
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <Button
                key={p.id}
                type="button"
                size="sm"
                variant={preset === p.id ? "default" : "outline"}
                onClick={() => {
                  setPreset(p.id)
                  if (p.id !== "custom") {
                    void fetchReport(p.id)
                  }
                }}
              >
                {p.label}
              </Button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            {preset === "custom" && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">From date</label>
                  <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">To date</label>
                  <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
                </div>
              </>
            )}

            {preset === "yearly" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Year</label>
                <Input
                  type="number"
                  min={2020}
                  max={2035}
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                />
              </div>
            )}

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
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Variant (Size/Colour)</label>
              <Input
                placeholder="e.g. M, Red"
                value={variant}
                onChange={(e) => setVariant(e.target.value)}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Order status</label>
              <select
                className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                value={orderStatus}
                onChange={(e) => setOrderStatus(e.target.value)}
              >
                <option value="all">Valid sales (excl. cancelled)</option>
                <option value="pending">Pending</option>
                <option value="processing">Processing</option>
                <option value="shipped">Shipped</option>
                <option value="delivered">Delivered</option>
                <option value="refunded">Refunded</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Payment status</label>
              <select
                className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value)}
              >
                <option value="all">Paid & refunded</option>
                <option value="paid">Paid</option>
                <option value="partially_refunded">Partially refunded</option>
                <option value="refunded">Refunded</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
              </select>
            </div>

            <div className="flex items-end">
              <Button type="button" className="w-full" disabled={loading} onClick={() => fetchReport()}>
                {loading && <Loader2 className="mr-1.5 size-4 animate-spin" />}
                Generate Report
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Summary KPIs */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs font-medium text-muted-foreground">Net Sales</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
                {formatInr(data.summary.netSalesCents)}
              </p>
              <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                {data.overallTrendPct !== null && (
                  <span
                    className={
                      data.overallTrendPct >= 0
                        ? "inline-flex items-center font-medium text-emerald-600"
                        : "inline-flex items-center font-medium text-destructive"
                    }
                  >
                    {data.overallTrendPct >= 0 ? (
                      <TrendingUp className="mr-0.5 size-3.5" />
                    ) : (
                      <TrendingDown className="mr-0.5 size-3.5" />
                    )}
                    {data.overallTrendPct >= 0 ? `+${data.overallTrendPct}%` : `${data.overallTrendPct}%`}
                  </span>
                )}
                <span>vs previous period ({formatInr(data.previousNetSalesCents)})</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-5">
              <p className="text-xs font-medium text-muted-foreground">Gross Sales</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
                {formatInr(data.summary.grossSalesCents)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Discounts: {formatInr(data.summary.discountsCents)} · Refunds: {formatInr(data.summary.refundsCents)}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-5">
              <p className="text-xs font-medium text-muted-foreground">Total Orders</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
                {data.summary.totalOrders}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                AOV: {formatInr(data.summary.aovCents)}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-5">
              <p className="text-xs font-medium text-muted-foreground">Products Sold</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
                {data.summary.unitsSold}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Across {data.categoryWise.filter((c) => c.unitsSold > 0).length} categories
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tabs */}
      <Tabs defaultValue="charts" className="space-y-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="charts">Sales Charts</TabsTrigger>
          <TabsTrigger value="daily">Date-wise ({data.dateWise.length})</TabsTrigger>
          <TabsTrigger value="monthly">Month-wise ({data.monthWise.length})</TabsTrigger>
          <TabsTrigger value="category">Category-wise ({data.categoryWise.length})</TabsTrigger>
          <TabsTrigger value="product">Product-wise ({data.productWise.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="charts" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Daily Revenue Trend</CardTitle>
              </CardHeader>
              <CardContent>
                <RevenueLineChart
                  data={data.dateWise.map((d) => ({
                    label: d.date,
                    value: d.netSalesCents,
                    formattedValue: formatInr(d.netSalesCents),
                  }))}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Monthly Revenue Comparison</CardTitle>
              </CardHeader>
              <CardContent>
                {data.monthWise.length === 0 ? (
                  <p className="py-12 text-center text-xs text-muted-foreground">No monthly sales in selected range.</p>
                ) : (
                  <BarChart
                    data={data.monthWise.map((m) => ({
                      label: m.monthLabel,
                      value: m.netSalesCents,
                      title: `${m.monthLabel}: ${formatInr(m.netSalesCents)}`,
                    }))}
                    height={200}
                  />
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Category Sales Comparison</CardTitle>
              </CardHeader>
              <CardContent>
                <HorizontalBarComparison
                  items={data.categoryWise.map((c) => ({
                    id: c.categoryId,
                    label: c.categoryName,
                    sublabel: `${c.sharePct}%`,
                    value: c.netSalesCents,
                    formattedValue: formatInr(c.netSalesCents),
                  }))}
                  emptyLabel="No category sales in selected range."
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Sales Trend Comparison</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <HorizontalBarComparison
                  items={[
                    {
                      id: "current",
                      label: `Current Period (${data.range.fromDate} → ${data.range.toDate})`,
                      value: data.summary.netSalesCents,
                      formattedValue: formatInr(data.summary.netSalesCents),
                    },
                    {
                      id: "previous",
                      label: "Previous Equivalent Period",
                      value: data.previousNetSalesCents,
                      formattedValue: formatInr(data.previousNetSalesCents),
                    },
                  ]}
                  accentClass="bg-emerald-600"
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Top 10 Products by Revenue</CardTitle>
              </CardHeader>
              <CardContent>
                <HorizontalBarComparison
                  items={data.top10ByRevenue.map((p) => ({
                    id: p.productId,
                    label: p.name,
                    sublabel: p.sku,
                    value: p.revenueCents,
                    formattedValue: formatInr(p.revenueCents),
                  }))}
                  emptyLabel="No product revenue recorded."
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Top 10 Products by Quantity Sold</CardTitle>
              </CardHeader>
              <CardContent>
                <HorizontalBarComparison
                  items={data.top10ByUnits.map((p) => ({
                    id: p.productId,
                    label: p.name,
                    sublabel: p.sku,
                    value: p.unitsSold,
                    formattedValue: `${p.unitsSold} units`,
                  }))}
                  emptyLabel="No units sold recorded."
                  accentClass="bg-amber-600"
                />
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="daily">
          <Card>
            <CardContent className="pt-5">
              {data.dateWise.length === 0 ? (
                <EmptyState
                  icon={Calendar}
                  title="No daily sales found"
                  message="Try expanding your date range or clearing product/category filters."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-right">Orders</TableHead>
                      <TableHead className="text-right">Products Sold</TableHead>
                      <TableHead className="text-right">Gross Sales</TableHead>
                      <TableHead className="text-right">Discounts</TableHead>
                      <TableHead className="text-right">Refunds</TableHead>
                      <TableHead className="text-right">Net Sales</TableHead>
                      <TableHead>Payment Method</TableHead>
                      <TableHead className="text-right">Inspect</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.dateWise.map((row) => (
                      <TableRow key={row.date}>
                        <TableCell className="font-mono text-xs">{row.date}</TableCell>
                        <TableCell className="text-right tabular-nums">{row.totalOrders}</TableCell>
                        <TableCell className="text-right tabular-nums">{row.unitsSold}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{formatInr(row.grossSalesCents)}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{formatInr(row.discountsCents)}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{formatInr(row.refundsCents)}</TableCell>
                        <TableCell className="text-right font-mono font-semibold tabular-nums">{formatInr(row.netSalesCents)}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{row.paymentMethods}</TableCell>
                        <TableCell className="text-right">
                          <Button size="sm" variant="ghost" onClick={() => openDateDetails(row.date)}>
                            View orders
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="monthly">
          <Card>
            <CardContent className="pt-5">
              {data.monthWise.length === 0 ? (
                <EmptyState
                  icon={Calendar}
                  title="No monthly sales found"
                  message="No valid orders recorded in the selected date range."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Month</TableHead>
                      <TableHead className="text-right">Orders</TableHead>
                      <TableHead className="text-right">Products Sold</TableHead>
                      <TableHead className="text-right">Gross Sales</TableHead>
                      <TableHead className="text-right">Discounts</TableHead>
                      <TableHead className="text-right">Refunds</TableHead>
                      <TableHead className="text-right">Net Sales</TableHead>
                      <TableHead>Highest-Selling Product</TableHead>
                      <TableHead>Highest-Selling Category</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.monthWise.map((row) => (
                      <TableRow key={row.month}>
                        <TableCell className="font-medium">{row.monthLabel}</TableCell>
                        <TableCell className="text-right tabular-nums">{row.totalOrders}</TableCell>
                        <TableCell className="text-right tabular-nums">{row.unitsSold}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{formatInr(row.grossSalesCents)}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{formatInr(row.discountsCents)}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{formatInr(row.refundsCents)}</TableCell>
                        <TableCell className="text-right font-mono font-semibold tabular-nums">{formatInr(row.netSalesCents)}</TableCell>
                        <TableCell className="text-xs">{row.topProduct}</TableCell>
                        <TableCell className="text-xs">{row.topCategory}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="category">
          <Card>
            <CardContent className="pt-5">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Category</TableHead>
                    <TableHead className="text-right">Units Sold</TableHead>
                    <TableHead className="text-right">Orders</TableHead>
                    <TableHead className="text-right">Gross Revenue</TableHead>
                    <TableHead className="text-right">Net Sales</TableHead>
                    <TableHead className="text-right">% Share</TableHead>
                    <TableHead>Highest-Selling Product</TableHead>
                    <TableHead>Lowest-Selling Product</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.categoryWise.map((cat) => (
                    <TableRow key={cat.categoryId}>
                      <TableCell className="font-medium">{cat.categoryName}</TableCell>
                      <TableCell className="text-right tabular-nums">{cat.unitsSold}</TableCell>
                      <TableCell className="text-right tabular-nums">{cat.orderCount}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{formatInr(cat.grossRevenueCents)}</TableCell>
                      <TableCell className="text-right font-mono font-semibold tabular-nums">{formatInr(cat.netSalesCents)}</TableCell>
                      <TableCell className="text-right tabular-nums">{cat.sharePct}%</TableCell>
                      <TableCell className="text-xs">{cat.topProduct}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{cat.lowestProduct}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="product">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Input
                  placeholder="Search product name, SKU or category..."
                  className="max-w-xs"
                  value={productSearch}
                  onChange={(e) => {
                    setProductSearch(e.target.value)
                    setProductPage(1)
                  }}
                />
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">Sort by:</span>
                  <select
                    className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
                    value={productSort}
                    onChange={(e) => {
                      setProductSort(e.target.value)
                      setProductPage(1)
                    }}
                  >
                    {PRODUCT_SORTS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>SKU</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead className="text-right">Units Sold</TableHead>
                    <TableHead className="text-right">Revenue</TableHead>
                    <TableHead className="text-right">Avg Price</TableHead>
                    <TableHead className="text-right">Stock</TableHead>
                    <TableHead>Last Sale</TableHead>
                    <TableHead className="text-right">Trend</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagedProducts.map((p) => (
                    <TableRow key={p.productId}>
                      <TableCell className="font-medium">{p.name}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">{p.sku}</TableCell>
                      <TableCell className="text-xs">{p.categoryName}</TableCell>
                      <TableCell className="text-right tabular-nums">{p.unitsSold}</TableCell>
                      <TableCell className="text-right font-mono font-semibold tabular-nums">{formatInr(p.revenueCents)}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{formatInr(p.avgSellingPriceCents)}</TableCell>
                      <TableCell className="text-right tabular-nums">{p.currentStock}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">{p.lastSaleDate ?? "No sales"}</TableCell>
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {p.trendPct === null ? (
                          "—"
                        ) : (
                          <span className={p.trendPct >= 0 ? "text-emerald-600" : "text-destructive"}>
                            {p.trendPct >= 0 ? `+${p.trendPct}%` : `${p.trendPct}%`}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {pageCount > 1 && (
                <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    Page {productPage} of {pageCount} ({sortedProducts.length} products)
                  </span>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={productPage <= 1}
                      onClick={() => setProductPage((p) => p - 1)}
                    >
                      Previous
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={productPage >= pageCount}
                      onClick={() => setProductPage((p) => p + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Date Orders Inspection Dialog */}
      <Dialog open={Boolean(inspectDate)} onOpenChange={(open) => !open && setInspectDate(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Orders on {inspectDate}</DialogTitle>
            <DialogDescription>
              Detailed orders recorded in {data.range.timezone}.
            </DialogDescription>
          </DialogHeader>
          {dateOrdersLoading ? (
            <div className="space-y-2 py-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : !dateOrders || dateOrders.orders.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No matching orders found for this date.</p>
          ) : (
            <div className="max-h-[60vh] overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order #</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Payment</TableHead>
                    <TableHead className="text-right">Items</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dateOrders.orders.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell>
                        <Link href={`/admin/orders/${o.id}`} className="font-mono text-xs font-medium text-primary hover:underline">
                          {o.orderNumber}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <StatusPill status={o.status} />
                      </TableCell>
                      <TableCell className="text-xs">{o.paymentStatus} · {o.paymentMethod}</TableCell>
                      <TableCell className="text-right tabular-nums">{o.itemCount}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{formatInr(o.totalCents)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
