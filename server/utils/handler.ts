import { createReadStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import type { H3Event } from 'h3'
import type { z } from 'zod'
import { authorize, needsApprovalFor } from '../contracts/authorize'
import { routes, type Contract } from '../contracts/routes'
import { fail } from '../services/errors'
import { requireActor, type Actor } from '../services/access/actor'
import { consumeRate, type RateState } from '../services/access/rate-limit'
import { asValidationError } from '../services/validation'
import { zipStream, type ZipEntry } from '../services/zip'
import { viewableAs } from '../../shared/utils/viewable'

type Out<T> = T extends z.ZodType ? z.output<T> : undefined
export interface ApiContext<C extends Contract> {
  event: H3Event
  actor: C['auth'] extends 'public' ? undefined : Actor
  params: Out<C['params']>
  query: Out<C['query']>
  body: Out<C['body']>
  /** `Idempotency-Key` header, when the contract accepts one. */
  key: string | undefined
}

/**
 * One /api/v1 handler per contract (server/contracts/routes.ts): resolves the actor (session or API token), refuses
 * tokens on session-only routes, validates params, query and body with the contract's schemas, and maps Zod failures to
 * 400 `validation_error`. Requests made with an API token are counted against its per-minute limit (RateLimit-*
 * headers; 429 `rate_limited` with Retry-After). The same contract produces the OpenAPI document.
 */
export function defineApi<const C extends Contract, R>(contract: C, fn: (ctx: ApiContext<C>) => R | Promise<R>) {
  return defineEventHandler(async (event): Promise<Awaited<R>> => {
    try {
      const actor = contract.auth === 'public' ? undefined : await requireActor(event)
      if (actor?.tokenId) setRateHeaders(event, await consumeRate(actor.tokenId, contract.method === 'get' ? 'read' : 'write'))
      authorize(contract, actor)
      const ctx = {
        event,
        actor,
        params: contract.params ? contract.params.parse(getRouterParams(event, { decode: true })) : undefined,
        query: contract.query ? contract.query.parse(getQuery(event)) : undefined,
        body: contract.body && !sendsParts(event, contract) ? contract.body.parse(await readBody(event)) : undefined,
        key: contract.idempotencyKey ? getHeader(event, 'idempotency-key') ?? undefined : undefined,
      } as ApiContext<C>
      if (await needsApprovalFor(contract, actor, ctx.params, ctx.body)) {
        fail(403, 'approval_required', { proposeWith: { operation: operationName(contract), ...pick({ params: ctx.params, query: ctx.query, body: ctx.body }) } })
      }
      return await fn(ctx)
    }
    catch (err) {
      const limited = (err as { data?: { code?: string, retryAfter?: number, limit?: number } }).data
      if (limited?.code === 'rate_limited' && limited.retryAfter) {
        setRateHeaders(event, { limit: limited.limit ?? 0, remaining: 0, reset: limited.retryAfter })
        setHeader(event, 'Retry-After', limited.retryAfter)
      }
      throw asValidationError(err)
    }
  })
}

/** The handler reads the parts of a multipart body itself. */
const sendsParts = (event: H3Event, c: Contract) =>
  c.multipart === true || (c.multipart === 'optional' && !!getHeader(event, 'content-type')?.toLowerCase().startsWith('multipart/form-data'))

const names = new Map<Contract, string>(Object.entries(routes).map(([k, v]) => [v as Contract, k]))
const operationName = (c: Contract) => names.get(c)!
const pick = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))

function setRateHeaders(event: H3Event, s: RateState) {
  setHeaders(event, { 'RateLimit-Limit': String(s.limit), 'RateLimit-Remaining': String(s.remaining), 'RateLimit-Reset': String(s.reset) })
}

export function sendFile(event: H3Event, body: string, type: string, filename: string) {
  setHeader(event, 'Content-Type', type)
  setHeader(event, 'Content-Disposition', `attachment; filename="${filename}"`)
  return body
}

function fileHeaders(f: { name: string, type: string, size?: number }, disposition: 'attachment' | 'inline') {
  const ascii = f.name.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_')
  return {
    'Content-Type': f.type,
    ...(f.size === undefined ? {} : { 'Content-Length': String(f.size) }),
    'Content-Disposition': `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    'Cache-Control': 'private, no-store',
  }
}

function attachmentHeaders(event: H3Event, f: { name: string, type: string, size: number }) {
  setHeaders(event, { ...fileHeaders(f, 'attachment'), 'Content-Security-Policy': "default-src 'none'; sandbox" })
}

/** Stream a stored file as an attachment: never inline, never cached, sandboxed even if a browser tried to render it. */
export function sendStoredFile(event: H3Event, f: { path: string, name: string, type: string, size: number }) {
  attachmentHeaders(event, f)
  return sendStream(event, createReadStream(f.path))
}

/**
 * A ZIP made while it is sent. `pipeline` reads only as fast as the reader takes it, and stops reading (closing the
 * open file) as soon as they leave.
 */
export async function sendZip(event: H3Event, { name, entries }: { name: string, entries: ZipEntry[] }) {
  setHeaders(event, { ...fileHeaders({ name, type: 'application/zip' }, 'attachment'), 'X-Content-Type-Options': 'nosniff' })
  await pipeline(zipStream(entries), event.node.res).catch((err: NodeJS.ErrnoException) => {
    if (err.code !== 'ERR_STREAM_PREMATURE_CLOSE') console.error('zip_stream_failed', err.code)
  })
}

/** Show a stored file on screen: only what its content says is an image (up to 10 MB) or a PDF; 415 otherwise. */
export function sendInlineFile(event: H3Event, f: { path: string, name: string, type: string, size: number }) {
  const view = viewableAs(f)
  if (!view) fail(415, 'not_viewable')
  setHeaders(event, {
    ...fileHeaders(f, 'inline'),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    // Browsers do not render a sandboxed PDF; an image needs nothing but itself.
    'Content-Security-Policy': view === 'pdf' ? "frame-ancestors 'none'" : "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'",
  })
  return sendStream(event, createReadStream(f.path))
}

/** Bytes generated for this request (a draft PDF), with the same headers as a stored file. */
export function sendBytes(event: H3Event, bytes: Buffer, name: string, type: string) {
  attachmentHeaders(event, { name, type, size: bytes.length })
  return bytes
}
