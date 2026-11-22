import { AddressesManager } from "./addresses-manager"
export const dynamic = "force-dynamic"
export default function AddressesPage() {
  return (
    <div>
      <h2 className="text-lg font-semibold text-foreground">Saved addresses</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">Used for checkout and delivery estimates.</p>
      <AddressesManager />
    </div>
  )
}
