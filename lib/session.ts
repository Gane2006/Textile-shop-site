import "server-only"
import { cookies } from "next/headers"
import { createHmac, createHash, randomBytes, timingSafeEqual } from "node:crypto"
import { requireAuthSecret } from "@/lib/env"

// Cookie model
//   ember_auth : opaque 32-byte token (bearer). DB stores sha256(token). HttpOnly.
//   ember_cart : `${cartId}.${hmac}` — HMAC-signed so the server can trust the id
//                without a DB round-trip and tampering is detectable. HttpOnly.
// Both HttpOnly + SameSite=Lax + Secure(prod). Neither is readable from JS.

const AUTH_COOKIE = "ember_auth"
const CART_COOKIE = "ember_cart"
const GUEST_COOKIE = "ember_guest"
const SIXTY_DAYS = 60 * 24 * 60 * 60

const b64url = (buf: Buffer) => buf.toString("base64url")

export function newOpaqueToken(): string {
  return b64url(randomBytes(32))
}

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex")

function hmac(value: string): string {
  return createHmac("sha256", requireAuthSecret()).update(value).digest("base64url")
}

export function signValue(value: string): string {
  return `${value}.${hmac(value)}`
}

export function verifySignedValue(signed: string | undefined | null): string | null {
  if (!signed) return null
  const idx = signed.lastIndexOf(".")
  if (idx <= 0) return null
  const value = signed.slice(0, idx)
  const expected = hmac(value)
  const a = Buffer.from(signed.slice(idx + 1))
  const b = Buffer.from(expected)
  if (a.length !== b.length) return null
  return timingSafeEqual(a, b) ? value : null
}

const secure = process.env.NODE_ENV === "production"

export async function getAuthToken(): Promise<string | null> {
  const store = await cookies()
  return store.get(AUTH_COOKIE)?.value ?? null
}

export async function getCartSessionId(): Promise<string | null> {
  const store = await cookies()
  return verifySignedValue(store.get(CART_COOKIE)?.value)
}

export async function setAuthToken(token: string) {
  const store = await cookies()
  store.set(AUTH_COOKIE, token, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: SIXTY_DAYS })
}

export async function clearAuthToken() {
  const store = await cookies()
  store.delete(AUTH_COOKIE)
}

export async function setCartSessionId(id: string) {
  const store = await cookies()
  store.set(CART_COOKIE, signValue(id), { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: SIXTY_DAYS })
}

export async function clearCartSessionId() {
  const store = await cookies()
  store.delete(CART_COOKIE)
}

// Guest identity for wishlist / saved-for-later (kept distinct from the cart
// cookie so either exists independently). DB stores sha256 of the token.

export function newGuestToken(): string {
  return newOpaqueToken()
}

export async function getGuestKey(): Promise<string | null> {
  const store = await cookies()
  const raw = verifySignedValue(store.get(GUEST_COOKIE)?.value)
  return raw ? sha256(raw) : null
}

export async function ensureGuestKey(): Promise<string> {
  const store = await cookies()
  const raw = verifySignedValue(store.get(GUEST_COOKIE)?.value)
  if (raw) return sha256(raw)
  const token = newGuestToken()
  store.set(GUEST_COOKIE, signValue(token), { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: SIXTY_DAYS })
  return sha256(token)
}

export async function clearGuestKey() {
  const store = await cookies()
  store.delete(GUEST_COOKIE)
}
