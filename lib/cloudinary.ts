import "server-only"

import { createHash, randomUUID } from "node:crypto"
import { mkdir, unlink, writeFile } from "node:fs/promises"
import path from "node:path"

import { env } from "@/lib/env"
import { logger } from "@/lib/logger"
import type { UploadedImage } from "@/lib/telegram/state"

// Image storage adapter. Cloudinary is used when configured (production
// requirement). On a loopback/local deployment we allow a filesystem fallback
// so the bot can be tested before Cloudinary credentials are added.

const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"])

export class ImageUploadError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "ImageUploadError"
  }
}

function isLoopbackAppUrl(): boolean {
  try {
    const host = new URL(env.NEXT_PUBLIC_APP_URL).hostname
    return host === "localhost" || host === "127.0.0.1" || host === "::1"
  } catch {
    return false
  }
}

function localFallbackAllowed(): boolean {
  return !env.isProd || isLoopbackAppUrl()
}

function extensionForMime(mime: string): string {
  if (mime === "image/png") return "png"
  if (mime === "image/webp") return "webp"
  return "jpg"
}

function normalizeMime(value: string | undefined): string {
  const mime = (value ?? "image/jpeg").toLowerCase()
  return ALLOWED_MIME.has(mime) ? mime : "image/jpeg"
}

function signature(params: Record<string, string>, secret: string): string {
  const toSign = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&")
  return createHash("sha1").update(`${toSign}${secret}`).digest("hex")
}

async function uploadToCloudinary(buffer: Buffer, mime: string): Promise<UploadedImage> {
  const timestamp = Math.floor(Date.now() / 1000).toString()
  const signed = { folder: env.CLOUDINARY_FOLDER, timestamp }
  const form = new FormData()
  form.append("file", new Blob([new Uint8Array(buffer)], { type: mime }))
  form.append("api_key", env.CLOUDINARY_API_KEY)
  form.append("timestamp", timestamp)
  form.append("folder", env.CLOUDINARY_FOLDER)
  form.append("signature", signature(signed, env.CLOUDINARY_API_SECRET))

  const res = await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`, {
    method: "POST",
    body: form,
  })
  const body = (await res.json().catch(() => null)) as { secure_url?: string; public_id?: string; error?: { message?: string } } | null
  if (!res.ok || !body?.secure_url) {
    logger.error("telegram.image_upload_failed", { provider: "cloudinary", status: res.status, message: body?.error?.message })
    throw new ImageUploadError("Image upload failed. Please try again.")
  }
  return { url: body.secure_url, publicId: body.public_id }
}

async function uploadToLocalDisk(buffer: Buffer, mime: string): Promise<UploadedImage> {
  if (!localFallbackAllowed()) {
    throw new ImageUploadError("Cloudinary is not configured. Add Cloudinary credentials before uploading product images.")
  }
  const directory = path.join(process.cwd(), "public", "uploads", "telegram")
  await mkdir(directory, { recursive: true })
  const filename = `${randomUUID()}.${extensionForMime(mime)}`
  const filePath = path.join(directory, filename)
  await writeFile(filePath, buffer)
  return { url: `/uploads/telegram/${filename}`, localPath: filePath }
}

export async function uploadProductImage(buffer: Buffer, mimeInput: string | undefined): Promise<UploadedImage> {
  if (!buffer.length) throw new ImageUploadError("The image was empty.")
  if (buffer.length > MAX_IMAGE_BYTES) throw new ImageUploadError("Image is larger than 10 MB. Please send a smaller photo.")
  const mime = normalizeMime(mimeInput)
  if (env.cloudinaryEnabled) return uploadToCloudinary(buffer, mime)
  return uploadToLocalDisk(buffer, mime)
}

/** Best-effort cleanup; never blocks the main operation. */
export async function deleteUploadedImage(image: UploadedImage): Promise<void> {
  try {
    if (image.publicId && env.cloudinaryEnabled) {
      const timestamp = Math.floor(Date.now() / 1000).toString()
      const signed = { public_id: image.publicId, timestamp }
      const form = new FormData()
      form.append("api_key", env.CLOUDINARY_API_KEY)
      form.append("public_id", image.publicId)
      form.append("timestamp", timestamp)
      form.append("signature", signature(signed, env.CLOUDINARY_API_SECRET))
      const res = await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/destroy`, {
        method: "POST",
        body: form,
      })
      if (!res.ok) logger.warn("telegram.image_delete_failed", { provider: "cloudinary", status: res.status })
      return
    }
    if (image.localPath) await unlink(image.localPath)
  } catch (error) {
    logger.warn("telegram.image_delete_failed", {
      provider: image.publicId ? "cloudinary" : "local",
      error: error instanceof Error ? error.message : String(error),
    })
  }
}

/** Remove assets that are no longer referenced after a product update. */
export async function cleanupUnreferencedImages(previous: UploadedImage[], next: UploadedImage[]): Promise<void> {
  const kept = new Set(next.map((image) => image.url))
  await Promise.all(previous.filter((image) => !kept.has(image.url)).map((image) => deleteUploadedImage(image)))
}
