// One-time upload links (accounting-invoicing OR-10, accounting 10 and research 05 §2). An agent cannot carry a file
// over MCP, so for the original proposal document of a planned project it asks for a link: `APP_URL/u/<token>` opens a
// minimal page (no app bundle, no session) with one file field. The link lives 30 minutes and takes one file: the
// upload claims it (`used_at`) before writing and gives it back if the upload fails. Only the SHA-256 of the token is
// stored and the URL is shown once. Unknown, expired and used tokens get the same 404, and the public route is limited
// per IP. The file goes through `storeStream` with the strict (client) type policy and the antivirus, like any upload
// from outside the team, and is stored as a file of the planned project (`files.owner_type = 'planned_project'`).
import { createHash } from 'node:crypto'
import { Readable } from 'node:stream'
import type { ReadableStream as WebReadableStream } from 'node:stream/web'
import Busboy from 'busboy'
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm'
import { eventHandler, getRequestHeaders, getRouterParam, setHeaders, setResponseStatus, type H3Event } from 'h3'
import ca from '../../../i18n/locales/ca.json'
import { getDb } from '../../database'
import { files, plannedProjects, uploadLinks, user } from '../../database/schema'
import { requireInternal, type Actor } from '../access/actor'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { assertDiskSpace, discard, MAX_FILE_BYTES, storeStream, type StoredFile } from '../files'
import { getSettings } from '../settings'
import { hashToken, newToken } from '../tokens'
import { rateLimit } from '../../utils/rate-limit'
import { requireAccounting } from './access'

export const UPLOAD_LINK_MINUTES = 30
/** Requests per minute and IP to the public page (`/u/<token>`), GET and POST together, whatever the token. */
export const UPLOAD_LINK_RATE_PER_MINUTE = 20

const linkUrl = (token: string) => `${(process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')}/u/${token}`

async function requirePlanned(id: string) {
  const [p] = await getDb().select({ id: plannedProjects.id }).from(plannedProjects).where(eq(plannedProjects.id, id))
  return p ?? notFound()
}

/**
 * POST /planned-projects/{id}/upload-links (accounting flag; direct for agents: the link only lets someone add a file).
 * The URL appears in this response only; it is never stored, so no Idempotency-Key replay could return it either.
 */
export async function createUploadLink(actor: Actor, plannedProjectId: string) {
  requireAccounting(actor)
  await requirePlanned(plannedProjectId)
  const { token, tokenHash } = newToken()
  return getDb().transaction(async (tx) => {
    const [row] = await tx.insert(uploadLinks).values({
      ownerType: 'planned_project', ownerId: plannedProjectId, tokenHash, createdBy: actor.userId,
      expiresAt: sql`now() + make_interval(mins => ${UPLOAD_LINK_MINUTES})`,
    }).returning()
    await audit(tx, actor, 'upload_link.create', 'planned_project', plannedProjectId, { linkId: row!.id, expiresAt: row!.expiresAt.toISOString() })
    return { id: row!.id, url: linkUrl(token), expiresAt: row!.expiresAt }
  })
}

/** GET /planned-projects/{id}/files: the proposal documents of a planned project, newest first (whoever sees planned projects). */
export async function listPlannedFiles(actor: Actor, plannedProjectId: string) {
  requireInternal(actor)
  await requirePlanned(plannedProjectId)
  return getDb().select({
    id: files.id, name: files.originalName, mimeType: files.mimeType, sizeBytes: files.sizeBytes, scanStatus: files.scanStatus,
    createdAt: files.createdAt, createdBy: files.createdBy, createdByName: user.name,
  }).from(files).innerJoin(user, eq(user.id, files.createdBy))
    .where(and(eq(files.ownerType, 'planned_project'), eq(files.ownerId, plannedProjectId)))
    .orderBy(desc(files.createdAt), desc(files.id)).limit(200)
}

// ---- the public page

const validToken = (token: string) => /^[\w-]{20,100}$/.test(token)

/** The link behind a token while it can still be used (not used, not expired); null otherwise. Reading does not claim it. */
async function usableLink(token: string) {
  if (!validToken(token)) return null
  const [link] = await getDb().select().from(uploadLinks)
    .where(and(eq(uploadLinks.tokenHash, hashToken(token)), isNull(uploadLinks.usedAt), gt(uploadLinks.expiresAt, sql`now()`)))
  return link ?? null
}

/** Claim the link for this upload: one UPDATE, so two uploads at once cannot both use it. */
async function claim(token: string) {
  if (!validToken(token)) return null
  const [link] = await getDb().update(uploadLinks).set({ usedAt: new Date() })
    .where(and(eq(uploadLinks.tokenHash, hashToken(token)), isNull(uploadLinks.usedAt), gt(uploadLinks.expiresAt, sql`now()`)))
    .returning()
  return link ?? null
}

const release = (id: string) => getDb().update(uploadLinks).set({ usedAt: null }).where(eq(uploadLinks.id, id))

const T = ca.uploadLink
const escape = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' })[c]!)
const STYLE = [
  ':root{color-scheme:light dark;--ink:#342f2b;--paper:#faf8f5;--line:#d8d2ca;--accent:#342f2b;--on-accent:#fff;--muted:#5c554e}',
  '@media (prefers-color-scheme:dark){:root{--ink:#f1ece6;--paper:#1f1c1a;--line:#4a4440;--accent:#f1ece6;--on-accent:#1f1c1a;--muted:#c9c1b8}}',
  '*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;background:var(--paper);color:var(--ink)}',
  'main{max-width:32rem;margin:0 auto;padding:2rem 1rem}h1{font-size:1.4rem;margin:0 0 .5rem}p{margin:.5rem 0}.muted{color:var(--muted)}',
  'form{display:flex;flex-direction:column;gap:1rem;margin-top:1.5rem}label{font-weight:600}',
  'input[type=file]{width:100%;padding:.75rem;border:1px solid var(--line);border-radius:.5rem;background:transparent;color:inherit;font:inherit}',
  'button{min-height:2.75rem;padding:.5rem 1rem;border:0;border-radius:.5rem;background:var(--accent);color:var(--on-accent);font:inherit;font-weight:600;cursor:pointer}',
  ':focus-visible{outline:3px solid #2f6fdf;outline-offset:2px}[role=alert]{border-left:4px solid #b3261e;padding-left:.75rem}',
].join('')
const STYLE_HASH = createHash('sha256').update(STYLE).digest('base64')
/** Accepted on the form (a hint for the phone's picker); the server checks the content anyway. */
const ACCEPT = 'application/pdf,image/png,image/jpeg,image/gif,image/webp,.docx,.xlsx,.pptx,.odt,.ods,.odp,.txt,.md,.csv'

function page(event: H3Event, status: number, title: string, body: string) {
  setResponseStatus(event, status)
  setHeaders(event, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'private, no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    // No script at all; the only style is the inline block above (by hash); the form posts to this same address.
    'Content-Security-Policy': `default-src 'none'; style-src 'sha256-${STYLE_HASH}'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`,
  })
  return `<!doctype html><html lang="ca"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">`
    + `<meta name="robots" content="noindex, nofollow"><title>${escape(title)}</title><style>${STYLE}</style></head>`
    + `<body><main>${body}</main></body></html>`
}

async function brand() {
  try { return (await getSettings()).brandName }
  catch { return '' }
}

const notFoundPage = (event: H3Event) => page(event, 404, T.notFoundTitle, `<h1>${escape(T.notFoundTitle)}</h1><p>${escape(T.notFound)}</p>`)

function form(error?: string) {
  return `${error ? `<p role="alert" id="upload-error">${escape(error)}</p>` : ''}`
    + `<form method="post" enctype="multipart/form-data">`
    + `<label for="file">${escape(T.label)}</label>`
    + `<input id="file" name="file" type="file" required accept="${ACCEPT}" aria-describedby="file-help${error ? ' upload-error' : ''}">`
    + `<p id="file-help" class="muted">${escape(T.help.replace('{mb}', String(MAX_FILE_BYTES / 1024 / 1024)))}</p>`
    + `<button type="submit">${escape(T.submit)}</button></form>`
}

const formPage = async (event: H3Event, status = 200, error?: string) => {
  const name = await brand()
  return page(event, status, T.title, `<h1>${escape(T.title)}</h1>${name ? `<p class="muted">${escape(name)}</p>` : ''}<p>${escape(T.intro.replace('{minutes}', String(UPLOAD_LINK_MINUTES)))}</p>${form(error)}`)
}

/** GET /u/<token> (server/routes/u/[token].get.ts): the form, while the link can be used. Nothing about the planned project. */
export const serveUploadPage = eventHandler(async (event: H3Event) => {
  rateLimit(event, 'upload_link', UPLOAD_LINK_RATE_PER_MINUTE, 60_000)
  if (!(await usableLink(getRouterParam(event, 'token') ?? ''))) return notFoundPage(event)
  return formPage(event)
})

const ERRORS = T.errors as Record<string, string>

/** Read the multipart body and store its `file` part; the caller has claimed the link already. */
async function readUpload(event: H3Event, actor: Actor): Promise<StoredFile | null> {
  let stored: StoredFile | null = null
  let failure: unknown
  let pending: Promise<void> = Promise.resolve()
  let started = false
  let broken: unknown
  // A parser error does not stop a file part already being stored: wait for it either way, then drop what it wrote.
  await new Promise<void>((resolve) => {
    const bb = Busboy({ headers: getRequestHeaders(event) as Record<string, string>, limits: { files: 1, fields: 2, parts: 3 } })
    bb.on('file', (name, stream, info) => {
      if (name !== 'file' || !info.filename || started) { stream.resume(); return }
      started = true
      pending = storeStream(stream, info.filename, MAX_FILE_BYTES, { policy: 'client', actor }).then((s) => { stored = s }, (e) => { failure = e; stream.resume() })
    })
    bb.on('error', (e) => { broken ??= e; resolve() })
    bb.on('close', () => resolve())
    // The Node request itself on the server (with backpressure); the Web body when mounted as a Web handler (tests).
    const web = event.web?.request?.body
    const source = web ? Readable.fromWeb(web as unknown as WebReadableStream) : event.node.req
    source.on('error', (e) => { broken ??= e; resolve() }).pipe(bb)
  })
  await pending
  if (broken) {
    if (stored) await discard((stored as StoredFile).storageKey).catch(() => undefined)
    fail(400, 'invalid_upload')
  }
  if (failure) throw failure
  return stored
}

/**
 * POST /u/<token> (server/routes/u/[token].post.ts): one file, once. The link is claimed before anything is written;
 * if the upload fails (type, size, antivirus, disk), it is released so the person can try another file.
 */
export const receiveUpload = eventHandler(async (event: H3Event) => {
  rateLimit(event, 'upload_link', UPLOAD_LINK_RATE_PER_MINUTE, 60_000)
  const link = await claim(getRouterParam(event, 'token') ?? '')
  if (!link) return notFoundPage(event)
  let stored: StoredFile | null = null
  try {
    const type = (getRequestHeaders(event)['content-type'] ?? '').toLowerCase()
    if (!type.startsWith('multipart/form-data')) return await failed(415, 'unsupported_media_type')
    if (Number(getRequestHeaders(event)['content-length'] ?? 0) > MAX_FILE_BYTES + 64 * 1024) return await failed(413, 'file_too_large')
    await assertDiskSpace()
    const creator = { userId: link.createdBy } as Actor
    stored = await readUpload(event, creator)
    if (!stored) return await failed(400, 'file_required')
    const file = stored
    await getDb().transaction(async (tx) => {
      const [p] = await tx.select({ id: plannedProjects.id }).from(plannedProjects).where(eq(plannedProjects.id, link.ownerId))
      if (!p) notFound()
      const [f] = await tx.insert(files).values({ ...file, ownerType: 'planned_project', ownerId: link.ownerId, createdBy: link.createdBy }).returning({ id: files.id })
      // The person who asked for the link is the actor; never the file name (it may say what the document is about).
      await audit(tx, link.createdBy, 'upload_link.use', 'planned_project', link.ownerId, { via: 'upload_link', linkId: link.id, fileId: f!.id, type: file.mimeType, size: file.sizeBytes })
    })
    return page(event, 200, T.doneTitle, `<h1>${escape(T.doneTitle)}</h1><p role="status">${escape(T.done)}</p>`)
  }
  catch (err) {
    if (stored) await discard((stored as StoredFile).storageKey).catch(() => undefined)
    const e = err as { statusCode?: number, data?: { code?: string } }
    if (!e.statusCode || !e.data?.code) {
      await release(link.id)
      throw err
    }
    return failed(e.statusCode, e.data.code)
  }

  async function failed(status: number, code: string) {
    await release(link!.id)
    if (status === 404) return notFoundPage(event)
    return formPage(event, status, ERRORS[code] ?? ERRORS.generic!)
  }
})
