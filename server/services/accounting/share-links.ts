// Signed links to a document's PDF (accounting-invoicing OR-7, accounting 09). `APP_URL/d/<token>` opens the stored
// PDF without a session until the link expires (1–30 days, default 7) or is revoked. The token is shown once, in the
// create response, and only its SHA-256 is stored. Creating a link puts an amount outside the session: agents propose it
// (`approval: 'accounting'`); revoking is always safe. Unknown, expired and revoked tokens get the same 404, and the
// public route is limited per IP. Documents plug in through `DOCUMENTS` (invoices; quotes since OR-8) with their PDF
// (`documentPdfs`).
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm'
import { createError, eventHandler, getRouterParam, sendStream, setHeaders, type H3Event } from 'h3'
import { z } from 'zod'
import { getDb, type DbOrTx } from '../../database'
import { shareLinks, type ShareResourceType } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { hashToken, newToken } from '../tokens'
import { rateLimit } from '../../utils/rate-limit'
import { requireAccounting } from './access'
import { invoicePdfs } from './pdf'
import { quotePdfs } from './quote-actions'

export const ShareLinkInput = z.object({
  expiresInDays: z.number().int().min(1).max(30).optional().meta({ description: 'Days until the link stops working (1–30, default 7)' }),
})

/** Requests per minute and IP to the public route (`/d/<token>`), whatever the token. */
export const SHARE_LINK_RATE_PER_MINUTE = 30

/** A document that can be shared: its PDF, and the 409 code while it is a draft (not the document the client gets). */
interface SharedDocument {
  pdf: {
    load: (db: DbOrTx, id: string) => Promise<{ status: string, number: string | null, pdfFileId: string | null }>
    get: (actor: Actor, id: string) => Promise<unknown>
    shared: (db: DbOrTx, id: string) => Promise<{ path: string, name: string } | null>
  }
  draft: 'not_issued' | 'not_sent'
}

const DOCUMENTS: Record<ShareResourceType, SharedDocument> = {
  // Issued and cancelled invoices can be shared (a cancelled one with its stamp).
  invoice: { pdf: invoicePdfs, draft: 'not_issued' },
  // OR-8: a quote's link opens the PDF of its current sent revision; while a new revision is a draft, it opens nothing.
  quote: { pdf: quotePdfs, draft: 'not_sent' },
}

const linkUrl = (token: string) => `${(process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')}/d/${token}`

type Row = typeof shareLinks.$inferSelect
function linkView(r: Row, now = new Date()) {
  return {
    id: r.id, resourceType: r.resourceType, resourceId: r.resourceId,
    status: r.revokedAt ? 'revoked' as const : r.expiresAt <= now ? 'expired' as const : 'active' as const,
    expiresAt: r.expiresAt, revokedAt: r.revokedAt, revokedBy: r.revokedBy, createdBy: r.createdBy, createdAt: r.createdAt,
    lastUsedAt: r.lastUsedAt, uses: r.uses,
  }
}

/**
 * POST /invoices/{id}/share-links. The response is the only place the URL (and so the token) ever appears: it is not
 * stored, so no Idempotency-Key replay can return it either. Creating two links by mistake is harmless (revoke one).
 */
export async function createShareLink(actor: Actor, type: ShareResourceType, resourceId: string, input: z.output<typeof ShareLinkInput> = {}) {
  const days = input.expiresInDays ?? 7
  requireAccounting(actor)
  const { pdf, draft } = DOCUMENTS[type]
  const { status, number, pdfFileId } = await pdf.load(getDb(), resourceId)
  if (status === 'draft') fail(409, draft)
  // The link opens the stored copy: make sure there is one.
  if (!pdfFileId) await pdf.get(actor, resourceId)
  const { token, tokenHash } = newToken()
  return getDb().transaction(async (tx) => {
    const [row] = await tx.insert(shareLinks).values({
      resourceType: type, resourceId, tokenHash, createdBy: actor.userId,
      expiresAt: sql`now() + make_interval(days => ${days})`,
    }).returning()
    await audit(tx, actor, 'share_link.create', type, resourceId, { linkId: row!.id, number, expiresAt: row!.expiresAt.toISOString() })
    return { ...linkView(row!), url: linkUrl(token) }
  })
}

/** GET /invoices/{id}/share-links (and /quotes/…): every link of the document, newest first, without its token (never stored). */
export async function listShareLinks(actor: Actor, type: ShareResourceType, resourceId: string) {
  requireAccounting(actor)
  const db = getDb()
  await DOCUMENTS[type].pdf.load(db, resourceId)
  const rows = await db.select().from(shareLinks).where(and(eq(shareLinks.resourceType, type), eq(shareLinks.resourceId, resourceId)))
    .orderBy(desc(shareLinks.createdAt), desc(shareLinks.id)).limit(100)
  const now = new Date()
  return rows.map(r => linkView(r, now))
}

/** DELETE /share-links/{id}: the link stops working at once. Revoking twice is a no-op; the row stays (audit). */
export async function revokeShareLink(actor: Actor, linkId: string) {
  const db = getDb()
  const [found] = await db.select().from(shareLinks).where(eq(shareLinks.id, linkId))
  if (!found) notFound()
  requireAccounting(actor)
  await db.transaction(async (tx) => {
    const [row] = await tx.update(shareLinks).set({ revokedAt: new Date(), revokedBy: actor.userId })
      .where(and(eq(shareLinks.id, linkId), isNull(shareLinks.revokedAt))).returning()
    if (row) await audit(tx, actor, 'share_link.revoke', row.resourceType, row.resourceId, { linkId })
  })
}

/**
 * The document behind a token, counting the use; null for an unknown, expired or revoked token (the caller answers the
 * same 404 for all three). One UPDATE checks and counts, so a link revoked a moment ago is never served.
 */
export async function openShareLink(token: string) {
  if (!/^[\w-]{20,100}$/.test(token)) return null
  const db = getDb()
  const [link] = await db.update(shareLinks).set({ uses: sql`${shareLinks.uses} + 1`, lastUsedAt: new Date() })
    .where(and(eq(shareLinks.tokenHash, hashToken(token)), isNull(shareLinks.revokedAt), gt(shareLinks.expiresAt, sql`now()`)))
    .returning({ resourceType: shareLinks.resourceType, resourceId: shareLinks.resourceId })
  return link ? DOCUMENTS[link.resourceType].pdf.shared(db, link.resourceId) : null
}

/**
 * GET /d/<token> (server/routes/d/[token].get.ts): the PDF, inline, never cached, not indexed and without a referrer,
 * so the token does not leak to a page the PDF links to. Limited per IP before the token is even looked up.
 */
export const serveShareLink = eventHandler(async (event: H3Event) => {
  rateLimit(event, 'share_link', SHARE_LINK_RATE_PER_MINUTE, 60_000)
  const f = await openShareLink(getRouterParam(event, 'token') ?? '')
  const size = f ? await stat(f.path).then(s => s.size, () => null) : null
  if (!f || size === null) throw createError({ statusCode: 404, statusMessage: 'Not Found' })
  const ascii = f.name.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_')
  setHeaders(event, {
    'Content-Type': 'application/pdf',
    'Content-Length': String(size),
    'Content-Disposition': `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    'Cache-Control': 'private, no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    // Not framed elsewhere; no `sandbox` (browsers then refuse to render the PDF inline).
    'Content-Security-Policy': "frame-ancestors 'none'",
  })
  return sendStream(event, createReadStream(f.path))
})
