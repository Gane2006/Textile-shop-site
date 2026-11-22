import { RecentlyViewedClient } from "./recently-viewed-client"
export const dynamic = "force-dynamic"
export default function RecentlyViewedPage() {
  return (
    <div>
      <h2 className="text-lg font-semibold text-foreground">Recently viewed</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">Kept on this device only — we never send your browsing history to our servers.</p>
      <RecentlyViewedClient />
    </div>
  )
}
