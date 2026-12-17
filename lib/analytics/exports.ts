import ExcelJS from "exceljs"
import { jsPDF } from "jspdf"
import autoTable from "jspdf-autotable"
import { formatInr } from "@/lib/money"
import type { computeSalesReport } from "./sales-calc"

type ReportData = ReturnType<typeof computeSalesReport>

export interface ExportMeta {
  shopName: string
  reportTitle: string
  dateRange: string
  generatedAt: string
  filtersSummary: string
  timezone: string
}

function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value)
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
  return `"${safe.replaceAll('"', '""')}"`
}

export function buildSalesCsv(report: ReportData, meta: ExportMeta): string {
  const lines: string[] = []
  lines.push([meta.shopName, meta.reportTitle].map(csvCell).join(","))
  lines.push(["Date Range", meta.dateRange, "Timezone", meta.timezone].map(csvCell).join(","))
  lines.push(["Generated At", meta.generatedAt, "Filters", meta.filtersSummary].map(csvCell).join(","))
  lines.push("")
  lines.push(["SUMMARY"].map(csvCell).join(","))
  lines.push(["Total Orders", "Products Sold", "Gross Sales (INR)", "Discounts (INR)", "Refunds (INR)", "Net Sales (INR)", "AOV (INR)"].map(csvCell).join(","))
  lines.push(
    [
      report.summary.totalOrders,
      report.summary.unitsSold,
      formatInr(report.summary.grossSalesCents),
      formatInr(report.summary.discountsCents),
      formatInr(report.summary.refundsCents),
      formatInr(report.summary.netSalesCents),
      formatInr(report.summary.aovCents),
    ]
      .map(csvCell)
      .join(","),
  )

  lines.push("")
  lines.push(["DATE-WISE SALES"].map(csvCell).join(","))
  lines.push(["Date", "Total Orders", "Products Sold", "Gross Sales (INR)", "Discounts (INR)", "Refunds (INR)", "Net Sales (INR)", "Payment Method"].map(csvCell).join(","))
  for (const r of report.dateWise) {
    lines.push(
      [
        r.date,
        r.totalOrders,
        r.unitsSold,
        formatInr(r.grossSalesCents),
        formatInr(r.discountsCents),
        formatInr(r.refundsCents),
        formatInr(r.netSalesCents),
        r.paymentMethods,
      ]
        .map(csvCell)
        .join(","),
    )
  }

  lines.push("")
  lines.push(["CATEGORY-WISE SALES"].map(csvCell).join(","))
  lines.push(["Category", "Units Sold", "Orders", "Gross Revenue (INR)", "Net Sales (INR)", "Share %", "Top Product", "Lowest Product"].map(csvCell).join(","))
  for (const c of report.categoryWise) {
    lines.push(
      [
        c.categoryName,
        c.unitsSold,
        c.orderCount,
        formatInr(c.grossRevenueCents),
        formatInr(c.netSalesCents),
        `${c.sharePct}%`,
        c.topProduct,
        c.lowestProduct,
      ]
        .map(csvCell)
        .join(","),
    )
  }

  lines.push("")
  lines.push(["PRODUCT-WISE SALES"].map(csvCell).join(","))
  lines.push(["Product", "SKU", "Category", "Units Sold", "Revenue (INR)", "Avg Selling Price (INR)", "Current Stock", "Last Sale Date"].map(csvCell).join(","))
  for (const p of report.productWise) {
    lines.push(
      [
        p.name,
        p.sku,
        p.categoryName,
        p.unitsSold,
        formatInr(p.revenueCents),
        formatInr(p.avgSellingPriceCents),
        p.currentStock,
        p.lastSaleDate ?? "No sales",
      ]
        .map(csvCell)
        .join(","),
    )
  }

  return `\uFEFF${lines.join("\r\n")}\r\n`
}

export async function buildSalesExcel(report: ReportData, meta: ExportMeta): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  wb.creator = meta.shopName
  wb.created = new Date()

  const summarySheet = wb.addWorksheet("Summary & Date-Wise")
  summarySheet.addRow([meta.shopName])
  summarySheet.addRow([meta.reportTitle])
  summarySheet.addRow(["Date Range:", meta.dateRange, "Timezone:", meta.timezone])
  summarySheet.addRow(["Generated:", meta.generatedAt, "Filters:", meta.filtersSummary])
  summarySheet.addRow([])
  summarySheet.addRow(["Total Orders", "Products Sold", "Gross Sales", "Discounts", "Refunds", "Net Sales", "AOV"])
  summarySheet.addRow([
    report.summary.totalOrders,
    report.summary.unitsSold,
    formatInr(report.summary.grossSalesCents),
    formatInr(report.summary.discountsCents),
    formatInr(report.summary.refundsCents),
    formatInr(report.summary.netSalesCents),
    formatInr(report.summary.aovCents),
  ])
  summarySheet.addRow([])
  summarySheet.addRow(["Date", "Total Orders", "Products Sold", "Gross Sales", "Discounts", "Refunds", "Net Sales", "Payment Method"])
  for (const r of report.dateWise) {
    summarySheet.addRow([
      r.date,
      r.totalOrders,
      r.unitsSold,
      formatInr(r.grossSalesCents),
      formatInr(r.discountsCents),
      formatInr(r.refundsCents),
      formatInr(r.netSalesCents),
      r.paymentMethods,
    ])
  }

  const monthSheet = wb.addWorksheet("Month-Wise")
  monthSheet.addRow(["Month", "Total Orders", "Products Sold", "Gross Sales", "Discounts", "Refunds", "Net Sales", "Top Product", "Top Category"])
  for (const m of report.monthWise) {
    monthSheet.addRow([
      m.monthLabel,
      m.totalOrders,
      m.unitsSold,
      formatInr(m.grossSalesCents),
      formatInr(m.discountsCents),
      formatInr(m.refundsCents),
      formatInr(m.netSalesCents),
      m.topProduct,
      m.topCategory,
    ])
  }

  const catSheet = wb.addWorksheet("Categories")
  catSheet.addRow(["Category", "Units Sold", "Orders", "Gross Revenue", "Net Sales", "Share %", "Highest-Selling Product", "Lowest-Selling Product"])
  for (const c of report.categoryWise) {
    catSheet.addRow([
      c.categoryName,
      c.unitsSold,
      c.orderCount,
      formatInr(c.grossRevenueCents),
      formatInr(c.netSalesCents),
      `${c.sharePct}%`,
      c.topProduct,
      c.lowestProduct,
    ])
  }

  const prodSheet = wb.addWorksheet("Products")
  prodSheet.addRow(["Product", "SKU", "Category", "Units Sold", "Revenue", "Avg Selling Price", "Current Stock", "Last Sale Date"])
  for (const p of report.productWise) {
    prodSheet.addRow([
      p.name,
      p.sku,
      p.categoryName,
      p.unitsSold,
      formatInr(p.revenueCents),
      formatInr(p.avgSellingPriceCents),
      p.currentStock,
      p.lastSaleDate ?? "No sales",
    ])
  }

  const arrayBuffer = await wb.xlsx.writeBuffer()
  return Buffer.from(arrayBuffer)
}

export function buildSalesPdf(report: ReportData, meta: ExportMeta): Buffer {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" })

  doc.setFontSize(16)
  doc.text(`${meta.shopName} — ${meta.reportTitle}`, 40, 40)
  doc.setFontSize(9)
  doc.setTextColor(90)
  doc.text(`Date Range: ${meta.dateRange} (${meta.timezone})   |   Generated: ${meta.generatedAt}`, 40, 58)
  doc.text(`Filters: ${meta.filtersSummary}`, 40, 72)

  autoTable(doc, {
    startY: 88,
    head: [["Total Orders", "Products Sold", "Gross Sales", "Discounts", "Refunds", "Net Sales", "AOV"]],
    body: [[
      String(report.summary.totalOrders),
      String(report.summary.unitsSold),
      formatInr(report.summary.grossSalesCents),
      formatInr(report.summary.discountsCents),
      formatInr(report.summary.refundsCents),
      formatInr(report.summary.netSalesCents),
      formatInr(report.summary.aovCents),
    ]],
    theme: "grid",
    styles: { fontSize: 8 },
  })

  const afterSummaryY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 140

  autoTable(doc, {
    startY: afterSummaryY + 18,
    head: [["Date", "Orders", "Units", "Gross Sales", "Discounts", "Refunds", "Net Sales", "Payment Method"]],
    body: report.dateWise.map((r) => [
      r.date,
      String(r.totalOrders),
      String(r.unitsSold),
      formatInr(r.grossSalesCents),
      formatInr(r.discountsCents),
      formatInr(r.refundsCents),
      formatInr(r.netSalesCents),
      r.paymentMethods,
    ]),
    theme: "striped",
    styles: { fontSize: 8 },
  })

  const afterDateY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 260
  autoTable(doc, {
    startY: afterDateY + 18,
    head: [["Product", "SKU", "Category", "Units", "Revenue", "ASP", "Stock", "Last Sale"]],
    body: report.productWise.map((p) => [
      p.name,
      p.sku,
      p.categoryName,
      String(p.unitsSold),
      formatInr(p.revenueCents),
      formatInr(p.avgSellingPriceCents),
      String(p.currentStock),
      p.lastSaleDate ?? "No sales",
    ]),
    theme: "striped",
    styles: { fontSize: 7.5 },
  })

  const buf = doc.output("arraybuffer")
  return Buffer.from(buf)
}
