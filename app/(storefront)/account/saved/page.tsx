import { SavedClient } from "./saved-client"
export const dynamic = "force-dynamic"
export default function SavedPage() {
  return (
    <div>
      <h2 className="text-lg font-semibold text-foreground">Saved for later</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">Items you moved out of your cart. Move them back any time.</p>
      <SavedClient />
    </div>
  )
}
