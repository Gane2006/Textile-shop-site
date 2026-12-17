import {
  BadgeDollarSign,
  BarChart3,
  Bot,
  Boxes,
  CircleDollarSign,
  ClipboardList,
  LineChart,
  Mail,
  MessageSquare,
  Newspaper,
  Package,
  Settings2,
  Undo2,
  Users,
  Webhook,
} from "lucide-react"

export type AdminNavItem = {
  href: string
  label: string
  short: string
  icon: typeof Package
  section: string
  adminOnly?: boolean
  exact?: boolean
}

export const adminNavItems: AdminNavItem[] = [
  { href: "/admin", label: "Overview", short: "Home", icon: BadgeDollarSign, section: "Workspace", exact: true },
  { href: "/admin/products", label: "Products & Stock", short: "Stock", icon: Boxes, section: "Catalog" },
  { href: "/admin/orders", label: "Orders", short: "Orders", icon: ClipboardList, section: "Commerce" },
  { href: "/admin/returns", label: "Returns & Exchanges", short: "Returns", icon: Undo2, section: "Commerce" },
  { href: "/admin/reports/sales", label: "Sales Reports", short: "Sales", icon: BarChart3, section: "Analytics" },
  { href: "/admin/analytics/inventory", label: "Inventory Analytics", short: "Inventory", icon: LineChart, section: "Analytics" },
  { href: "/admin/reviews", label: "Reviews & Q&A", short: "Reviews", icon: MessageSquare, section: "Engagement" },
  { href: "/admin/newsletter", label: "Newsletter", short: "News", icon: Newspaper, section: "Engagement" },
  { href: "/admin/telegram", label: "Telegram Integration", short: "Telegram", icon: Bot, section: "Integrations" },
  { href: "/admin/team", label: "Team & Roles", short: "Team", icon: Users, section: "Team", adminOnly: true },
  { href: "/admin/system/email", label: "Email Queue", short: "Email", icon: Mail, section: "System" },
  { href: "/admin/system/webhooks", label: "Webhooks", short: "Hooks", icon: Webhook, section: "System" },
  { href: "/admin/system/settings", label: "Settings", short: "Config", icon: Settings2, section: "System" },
]

export const navSections = ["Workspace", "Catalog", "Commerce", "Analytics", "Engagement", "Integrations", "Team", "System"] as const

export function navLabelForPath(pathname: string): string {
  const match = adminNavItems
    .filter((item) => (item.exact ? pathname === item.href : pathname.startsWith(item.href)))
    .sort((a, b) => b.href.length - a.href.length)[0]
  return match?.label ?? "Admin"
}

export function isNavActive(pathname: string, item: AdminNavItem): boolean {
  if (item.exact) return pathname === item.href
  return pathname === item.href || pathname.startsWith(`${item.href}/`) || pathname.startsWith(item.href)
}

export { CircleDollarSign }
