import { createError } from 'h3'

/** Domain failure with an HTTP status and a stable code the UI translates (`errors.<code>`). */
export function fail(statusCode: number, code: string, data?: Record<string, unknown>): never {
  throw createError({ statusCode, statusMessage: code, message: code, data: { code, ...data } })
}

export const notFound = (): never => fail(404, 'not_found')

/** Postgres error code of a driver error, if any (23505 unique, 23P01 exclusion, 23503 FK, 23514 check). */
export function pgCode(err: unknown): string | undefined {
  const e = err as { code?: unknown, cause?: { code?: unknown } }
  const code = e?.cause?.code ?? e?.code
  return typeof code === 'string' ? code : undefined
}
