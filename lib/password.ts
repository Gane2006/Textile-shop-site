import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto"

// scrypt password hashing — no external dependency, memory-hard, per-user salt.
// Format: scrypt:N:r:p:salt_b64:hash_b64

const N = 16384
const R = 8
const P = 1
const KEYLEN = 64

export function hashPassword(password: string): string {
  const salt = randomBytes(16)
  const hash = scryptSync(password, salt, KEYLEN, { N, r: R, p: P })
  return `scrypt:${N}:${R}:${P}:${salt.toString("base64")}:${hash.toString("base64")}`
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [scheme, n, r, p, saltB64, hashB64] = stored.split(":")
    if (scheme !== "scrypt") return false
    const N_ = Number(n)
    const R_ = Number(r)
    const P_ = Number(p)
    if (!N_ || !R_ || !P_) return false
    const salt = Buffer.from(saltB64, "base64")
    const expected = Buffer.from(hashB64, "base64")
    const actual = scryptSync(password, salt, expected.length, { N: N_, r: R_, p: P_ })
    return timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}
