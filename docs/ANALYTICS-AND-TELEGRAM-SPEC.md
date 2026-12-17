# Sri Lakshmi Textiles — Admin Analytics & Telegram Console Specification

## 1. Existing Schema Findings
- **Money storage**: All monetary fields (`Product.priceCents`, `Order.subtotalCents`, `Order.discountCents`, `Order.shippingCents`, `Order.taxCents`, `Order.totalCents`, `OrderItem.unitPriceCents`, `ReturnRequest.refundCents`) are stored in **USD integer minor units (cents)** and converted to **INR (₹)** at the display/export edge via `usdCentsToInrCents` / `formatInr` (`USD_TO_INR = 83.4` in `lib/money.ts`).
- **Shop timezone**: Configured as `Asia/Kolkata` (IST, `UTC+05:30`) for report date-range boundaries, daily grouping, and monthly grouping.
- **Historical stock**: Prior to this module, `Product.stock`, `Variant.stock`, and `ProductStockCell.stock` only store current stock levels; there was no historical stock movement or snapshot table.

---

## 2. Business Formulas & Order-Status Rules

### Valid Sales Orders
An `Order` is counted as a **valid sale** when:
- `order.status !== "cancelled"`
- `order.paymentStatus` is one of `"paid"`, `"partially_refunded"`, or `"refunded"` (i.e., payment was captured; unpaid `"pending"` and `"failed"` orders are excluded from revenue).
- When the admin explicitly filters by `orderStatus` or `paymentStatus` in the report UI, that filter is applied on top of the query (with a clear badge when non-revenue statuses like `pending` or `cancelled` are inspected).

### Revenue & Order Metrics
- **Gross Sales** = `sum(item.unitPriceCents * item.quantity)` using historical `OrderItem.unitPriceCents` (never current `Product.priceCents`).
- **Discounts** = `Order.discountCents` (allocated proportionally when filtering by category/product/variant so totals reconcile without double-counting).
- **Refunds**:
  - For `paymentStatus === "refunded"`: full `Order.totalCents` (or sum of completed/refunded `ReturnRequest.refundCents` if recorded, capped at `Order.totalCents`).
  - For `paymentStatus === "partially_refunded"`: sum of `ReturnRequest.refundCents` where `status IN ("refunded", "completed")`.
  - When filtering by specific product/category/variant, refunds are attributed proportionally by item share of the order subtotal unless item-level return quantities are matched.
- **Net Sales** = `Gross Sales - Discounts - Refunds`.
- **Total Orders** = distinct count of valid `Order.id` (never double-counted across multiple `OrderItem` rows or `ReturnRequest` rows).
- **Products Sold (Units)** = `sum(OrderItem.quantity)` across valid sales orders.
- **Average Selling Price (ASP)** = `Gross Product Revenue / Units Sold`.
- **Payment Method**: Derived from `Order.stripePaymentIntentId` / `Order.stripeCheckoutSessionId` (`"Stripe Card"` when present, `"Dev / Manual"` otherwise, since the current schema has no separate `paymentMethod` column).

### Inventory & Valuation Rules
- **Unsold Stock**: Active products (and variants/stock cells) with `currentStock > 0` and `unitsSold === 0` in the selected period.
- **Slow-Moving Stock**: Active products with `currentStock > 0` where either:
  - `daysSinceLastSale >= thresholdDays` (configurable: 30 / 60 / 90 / custom days), OR
  - `unitsSold / currentStock < lowVelocityRatio` (e.g., `< 0.1` over the selected period).
- **Inventory Valuation**: Uses `Product.costPriceCents * currentStock` only when `Product.costPriceCents != null`. When `costPriceCents` is `null`, the UI displays `"Purchase cost not configured."` and never substitutes selling price or labels stock value as profit.
- **Historical Month-wise Unsold Stock Limitation**:
  - Because `Product` and `Variant` previously did not record historical stock snapshots, for past months before `StockMovement` logging began, we cannot reconstruct exact end-of-month stock quantities without inventing data.
  - Therefore, the UI explicitly states: *"Historical stock snapshots were not recorded for periods prior to stock-movement tracking; showing products created on or before the end of the selected month with current stock > 0 and zero recorded sales in that month."*
  - A `StockMovement` ledger table is added in this migration to record all future stock changes (`admin_edit`, `telegram_create`, `telegram_edit`, `checkout`, `return`) for accurate future historical analysis.
