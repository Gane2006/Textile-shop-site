import "server-only"
import { cache } from "react"
import { db } from "@/lib/db"
import { getAuthToken, sha256, newOpaqueToken, setAuthToken, clearAuthToken } from "@/lib/session"
import { verifyPassword, hashPassword } from "@/lib/password"
import { sendEmail } from "@/lib/email"
import { logger } from "@/lib/logger"

// Server-side auth. Bearer token in ember_auth cookie; DB stores sha256(token).
// Sessions expire after 30 days of inactivity; all state changes go through
// these functions — never trust client-supplied identity.

const SESSION_TTL_MS = 30 * 86_400_000
const VERIFY_TTL_MS = 24 * 3_600_000 // 24h
const RESET_TTL_MS = 3_600_000 // 1h

export interface SessionCustomer {
  id: string
  email: string
  name: string
  role: "customer" | "staff" | "admin"
  emailVerifiedAt: Date | null
  fitGuaranteeOptIn: boolean
}

/** Read the current session's customer, or null. Cached per request. */
export const getSessionCustomer = cache(async (): Promise<SessionCustomer | null> => {
  const token = await getAuthToken()
  if (!token) return null
  const session = await db.session.findUnique({
    where: { tokenHash: sha256(token) },
    select: {
      expiresAt: true,
      customer: { select: { id: true, email: true, name: true, role: true, emailVerifiedAt: true, fitGuaranteeOptIn: true } },
    },
  })
  if (!session) return null
  if (session.expiresAt <= new Date()) {
    await db.session.delete({ where: { tokenHash: sha256(token) } }).catch(() => {})
    return null
  }
  const c = session.customer
  return { id: c.id, email: c.email, name: c.name, role: c.role as SessionCustomer["role"], emailVerifiedAt: c.emailVerifiedAt, fitGuaranteeOptIn: c.fitGuaranteeOptIn }
})

/** Throws unless signed in. For route handlers and server components. */
export async function requireCustomer(): Promise<SessionCustomer> {
  const customer = await getSessionCustomer()
  if (!customer) throw new AuthError("not_authenticated", "Please sign in to continue.")
  return customer
}

/** Throws unless signed in with staff or admin role. Admin RBAC is enforced here, on the server, always. */
export async function requireRole(...roles: Array<"staff" | "admin">): Promise<SessionCustomer> {
  const customer = await requireCustomer()
  if (!roles.includes(customer.role as "staff" | "admin")) {
    logger.warn("auth.forbidden", { customerId: customer.id, role: customer.role, required: roles })
    throw new AuthError("forbidden", "You don't have access to this area.")
  }
  return customer
}

export class AuthError extends Error {
  constructor(public code: string, message: string) {
    super(message)
    this.name = "AuthError"
  }
}

export async function createSession(customerId: string, meta?: { ip?: string; userAgent?: string }) {
  const token = newOpaqueToken()
  await db.session.create({
    data: {
      customerId,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      ip: meta?.ip ?? null,
      userAgent: meta?.userAgent?.slice(0, 256) ?? null,
    },
  })
  await setAuthToken(token)
}

export async function destroySession() {
  const token = await getAuthToken()
  if (token) {
    await db.session.deleteMany({ where: { tokenHash: sha256(token) } })
  }
  await clearAuthToken()
}

export async function registerCustomer(input: { name: string; email: string; password: string }) {
  const email = input.email.trim().toLowerCase()
  const existing = await db.customer.findUnique({ where: { email }, select: { id: true } })
  if (existing) throw new AuthError("email_taken", "An account with this email already exists.")
  const customer = await db.customer.create({
    data: { email, name: input.name.trim(), passwordHash: hashPassword(input.password) },
    select: { id: true, email: true, name: true },
  })
  await issueVerificationToken(email, "verify-email")
  return customer
}

export async function signIn(input: { email: string; password: string }, meta?: { ip?: string; userAgent?: string }) {
  const email = input.email.trim().toLowerCase()
  const customer = await db.customer.findUnique({ where: { email } })
  // Uniform failure — never reveal which part failed.
  const ok = customer?.passwordHash ? verifyPassword(input.password, customer.passwordHash) : false
  if (!customer || !ok) throw new AuthError("invalid_credentials", "Invalid email or password.")
  await createSession(customer.id, meta)
  return customer
}

export async function issueVerificationToken(email: string, purpose: "verify-email" | "reset-password") {
  const token = newOpaqueToken()
  await db.verificationToken.create({
    data: {
      email: email.trim().toLowerCase(),
      purpose,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + (purpose === "verify-email" ? VERIFY_TTL_MS : RESET_TTL_MS)),
    },
  })
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"
  const link = purpose === "verify-email"
    ? `${base}/auth/verify-email?token=${token}`
    : `${base}/auth/reset-password?token=${token}`
  const subject = purpose === "verify-email" ? "Verify your Lakshimi Textiles email" : "Reset your Lakshimi Textiles password"
  const html = `<p>Hello,</p><p><a href="${link}">${purpose === "verify-email" ? "Verify your email address" : "Reset your password"}</a> (valid ${purpose === "verify-email" ? "24 hours" : "1 hour"}).</p><p>If you didn't request this, you can ignore this email.</p>`
  await sendEmail({
    to: email.trim().toLowerCase(),
    subject,
    html,
    text: `${subject}: ${link}`,
  })
}

export async function verifyEmailToken(token: string) {
  const row = await db.verificationToken.findUnique({ where: { tokenHash: sha256(token) } })
  if (!row || row.purpose !== "verify-email" || row.usedAt || row.expiresAt <= new Date()) {
    throw new AuthError("invalid_token", "This verification link is invalid or has expired.")
  }
  await db.$transaction([
    db.verificationToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
    db.customer.updateMany({ where: { email: row.email }, data: { emailVerifiedAt: new Date() } }),
  ])
}

export async function resetPasswordWithToken(token: string, newPassword: string) {
  const row = await db.verificationToken.findUnique({ where: { tokenHash: sha256(token) } })
  if (!row || row.purpose !== "reset-password" || row.usedAt || row.expiresAt <= new Date()) {
    throw new AuthError("invalid_token", "This reset link is invalid or has expired.")
  }
  const passwordHash = hashPassword(newPassword)
  await db.$transaction([
    db.verificationToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
    db.customer.updateMany({ where: { email: row.email }, data: { passwordHash } }),
    // Sign out everywhere after a password reset.
    db.session.deleteMany({ where: { customer: { email: row.email } } }),
  ])
}
