import "server-only"

// CSRF / origin guard for state-changing route handlers.
// SameSite=Lax cookies already block cross-site POSTs from carrying session
// cookies; we additionally require a matching Origin (when present) and a
// custom header set by our own fetch client. Defense in depth.

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"

export function mutationGuard(req: Request): { ok: true } | { ok: false; status: number; error: string } {
  const method = req.method.toUpperCase()
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(method)) return { ok: true }

  const origin = req.headers.get("origin")
  if (origin) {
    try {
      const originHost = new URL(origin).host
      const appHost = new URL(APP_URL).host
      const reqHost = req.headers.get("host")
      if (originHost !== appHost && (!reqHost || originHost !== reqHost)) {
        return { ok: false, status: 403, error: "origin_not_allowed" }
      }
    } catch {
      return { ok: false, status: 403, error: "origin_not_allowed" }
    }
  }

  // Our client always sends this header; browsers don't send it cross-site.
  if (req.headers.get("x-requested-with") !== "ember-fetch") {
    return { ok: false, status: 403, error: "missing_client_header" }
  }

  return { ok: true }
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for")
  if (fwd) return fwd.split(",")[0]!.trim()
  return req.headers.get("x-real-ip") ?? "unknown"
}
