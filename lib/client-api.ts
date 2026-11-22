"use client"

// Browser-side fetch wrapper for our route handlers. Always sends the header
// the origin guard expects; parses the uniform { error: { code, message } } shape.

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
  ) {
    super(message)
    this.name = "ApiError"
  }
}

export async function apiFetch<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(path, {
    method: init?.method ?? (init?.body !== undefined ? "POST" : "GET"),
    headers: {
      "Content-Type": "application/json",
      "X-Requested-With": "ember-fetch",
    },
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  })
  const json = (await res.json().catch(() => null)) as (T & { error?: { code: string; message: string } }) | null
  if (!res.ok) {
    throw new ApiError(json?.error?.code ?? "request_failed", json?.error?.message ?? "Something went wrong. Please try again.", res.status)
  }
  return json as T
}
