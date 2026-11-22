// Structured JSON logging — one line per event, machine-parseable.
// Swap the sink for OTel-exporter/Sentry in observability wiring without
// touching call sites.

export type LogLevel = "debug" | "info" | "warn" | "error"

interface LogFields {
  [key: string]: unknown
}

function emit(level: LogLevel, event: string, fields: LogFields = {}) {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    service: "ember",
    event,
    ...fields,
  })
  if (level === "error") console.error(line)
  else if (level === "warn") console.warn(line)
  else console.log(line)
}

export const logger = {
  debug: (event: string, fields?: LogFields) => emit("debug", event, fields),
  info: (event: string, fields?: LogFields) => emit("info", event, fields),
  warn: (event: string, fields?: LogFields) => emit("warn", event, fields),
  error: (event: string, fields?: LogFields) => emit("error", event, fields),
}

/** Measure an async operation and log its duration + outcome. */
export async function withTiming<T>(event: string, fields: LogFields, fn: () => Promise<T>): Promise<T> {
  const start = process.hrtime.bigint()
  try {
    const result = await fn()
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6
    logger.info(event, { ...fields, durationMs: Math.round(durationMs * 10) / 10, outcome: "ok" })
    return result
  } catch (error) {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6
    logger.error(event, {
      ...fields,
      durationMs: Math.round(durationMs * 10) / 10,
      outcome: "error",
      error: error instanceof Error ? { message: error.message, name: error.name } : String(error),
    })
    throw error
  }
}
