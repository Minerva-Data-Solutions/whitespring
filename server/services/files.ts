// Private file storage (v0.3.0, OR-7). Bytes live on the private volume (FILES_DIR, `app_files` in Compose) under a
// generated key; the original name is metadata only. The type is decided by content, never by the extension, and
// downloads always go through an authorised handler (never served statically).
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { copyFile, mkdir, rename, rm, statfs } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { basename, join } from 'node:path'
import type { Actor } from './access/actor'
import { clamdConfig, scanFile } from './antivirus'
import { audit } from './audit'
import { getDb } from '../database'
import { fail } from './errors'

export const MAX_FILE_BYTES = 50 * 1024 * 1024

/** The private files volume. Other stores keep to a directory of their own under it (e.g. `app-icon/`). */
export const filesDir = () => process.env.FILES_DIR || join(process.cwd(), '.data', 'files')

/** Absolute path of a stored key. Keys are 32 hex chars we generate, so no user input reaches the path. */
export function filePath(storageKey: string) {
  if (!/^[0-9a-f]{32}$/.test(storageKey)) throw new Error('invalid storage key')
  return join(filesDir(), storageKey.slice(0, 2), storageKey)
}

const OFFICE: Record<string, string> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odp: 'application/vnd.oasis.opendocument.presentation',
}
const TEXT: Record<string, string> = { md: 'text/markdown', csv: 'text/csv', txt: 'text/plain' }
const starts = (b: Buffer, sig: number[]) => sig.every((x, i) => b[i] === x)
const ext = (name: string) => name.toLowerCase().split('.').pop() ?? ''

/** MIME type by content for the allowed families (PDF, images, office/ZIP, plain text), or null if not allowed. */
export function detectType(data: Buffer, name: string): string | null {
  if (!data.length) return null
  if (data.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf'
  if (starts(data, [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])) return 'image/png'
  if (starts(data, [0xFF, 0xD8, 0xFF])) return 'image/jpeg'
  if (data.subarray(0, 6).toString('latin1') === 'GIF87a' || data.subarray(0, 6).toString('latin1') === 'GIF89a') return 'image/gif'
  if (data.subarray(0, 4).toString('latin1') === 'RIFF' && data.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp'
  if (starts(data, [0x50, 0x4B, 0x03, 0x04])) return OFFICE[ext(name)] ?? 'application/zip'
  // Text: valid UTF-8 without NUL bytes. Served as an attachment, so even HTML/SVG cannot run in the app's origin.
  if (!data.includes(0)) {
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(data)
      return TEXT[ext(name)] ?? 'text/plain'
    }
    catch { /* not text */ }
  }
  return null
}

export interface StoredFile { storageKey: string, originalName: string, mimeType: string, sizeBytes: number, sha256: string, scanStatus: 'clean' | 'not_scanned' }

/**
 * Who uploads decides how strict the type check is (portal-client 03/06):
 * - `team`: the v0.3.0 allow-list (PDF, images, office/ZIP, UTF-8 text), minus office files with macros.
 * - `client`: no generic ZIP (only real OOXML/ODF documents with a matching extension), no macros, text only as
 *   `.txt`, `.md` or `.csv`.
 */
export type UploadPolicy = 'team' | 'client'
const MACRO_EXT = new Set(['docm', 'dotm', 'xlsm', 'xltm', 'xlsb', 'pptm', 'potm', 'ppsm', 'ppam', 'xlam'])
// Names that only appear (uncompressed, in ZIP headers) when an office file carries macros: OOXML VBA projects and
// ODF Basic/script libraries.
const MACRO_MARKERS = ['vbaProject.bin', 'Basic/script-lc.xml', 'Scripts/'].map(m => Buffer.from(m))
const OOXML_MARKER = Buffer.from('[Content_Types].xml')
const ODF_MARKER = Buffer.from('mimetypeapplication/vnd.oasis.opendocument')

/** Bytes needed to keep across chunks so a marker split between two chunks is still found. */
const OVERLAP = Math.max(OOXML_MARKER.length, ODF_MARKER.length, ...MACRO_MARKERS.map(m => m.length))

const safeName = (name: string) => basename(name.replace(/\\/g, '/')).replace(/[\u0000-\u001F"]/g, '').slice(0, 200) || 'file'

/** Validate and write the bytes (same rules as a streamed upload). The caller records metadata and calls `discard` if that fails. */
export async function storeFile(data: Buffer, name: string, opts: StoreOptions = {}): Promise<StoredFile> {
  return storeStream(Readable.from([data]), name, MAX_FILE_BYTES, opts)
}

export interface StoreOptions {
  policy?: UploadPolicy
  actor?: Actor
  /** false for bytes the server generated itself (an invoice PDF): no antivirus round trip. */
  scan?: boolean
}

/** Free space on the files volume must stay above the upload limit plus a margin; otherwise 507 before writing. */
export async function assertDiskSpace(needed = MAX_FILE_BYTES) {
  try {
    const st = await statfs(filesDir())
    if (Number(st.bavail) * Number(st.bsize) < needed * 2) fail(507, 'disk_full')
  }
  catch (err) {
    if ((err as { data?: { code?: string } }).data?.code === 'disk_full') throw err
    // The directory may not exist yet (first upload): nothing to measure.
  }
}

/**
 * Streaming upload (us-diari OR-8): the bytes go straight to a `.part` file while size, SHA-256, type markers and
 * UTF-8 validity are worked out on the fly, so a 50 MB upload never sits in memory. Over the limit → drained, removed,
 * 413. Then, if the antivirus is configured, the `.part` file is scanned before it becomes visible (fail-closed).
 */
export async function storeStream(stream: Readable, name: string, limit = MAX_FILE_BYTES, opts: StoreOptions = {}): Promise<StoredFile> {
  const policy = opts.policy ?? 'team'
  const storageKey = randomBytes(16).toString('hex')
  const path = filePath(storageKey)
  await mkdir(join(filesDir(), storageKey.slice(0, 2)), { recursive: true })
  const out = createWriteStream(`${path}.part`, { mode: 0o600 })
  const hash = createHash('sha256')
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let head = Buffer.alloc(0)
  let carry = Buffer.alloc(0)
  let size = 0
  let text = true
  let tooLarge = false
  let macros = false
  let ooxml = false
  try {
    for await (const chunk of stream as AsyncIterable<Buffer>) {
      if (tooLarge) continue // keep draining so the client gets the 413 instead of a reset connection
      size += chunk.length
      if (size > limit) { tooLarge = true; continue }
      if (head.length < 4096) head = Buffer.concat([head, chunk.subarray(0, 4096 - head.length)])
      const window = Buffer.concat([carry, chunk])
      if (!macros && MACRO_MARKERS.some(m => window.includes(m))) macros = true
      if (!ooxml && window.includes(OOXML_MARKER)) ooxml = true
      carry = window.subarray(Math.max(0, window.length - OVERLAP))
      if (text) {
        if (chunk.includes(0)) text = false
        else { try { decoder.decode(chunk, { stream: true }) } catch { text = false } }
      }
      hash.update(chunk)
      if (!out.write(chunk)) await new Promise(r => out.once('drain', r))
    }
    if (text) { try { decoder.decode() } catch { text = false } }
    await new Promise<void>((resolve, reject) => out.end((err?: Error | null) => (err ? reject(err) : resolve())))
    if (tooLarge) fail(413, 'file_too_large')
    // The head may end inside a multi-byte character: text is decided by the whole stream, binaries by signature.
    const sniffed = detectType(head, name) ?? (text && size > 0 ? TEXT[ext(name)] ?? 'text/plain' : null)
    // A file whose head looks like text but is not valid UTF-8 overall is not allowed as text.
    let mimeType = sniffed && (sniffed.startsWith('text/') ? text : true) ? sniffed : null
    const isZip = mimeType === 'application/zip' || Object.values(OFFICE).includes(mimeType ?? '')
    // Office with macros is refused for everyone (portal-client 06).
    if (MACRO_EXT.has(ext(name)) || (isZip && macros)) mimeType = null
    if (policy === 'client' && mimeType) {
      const odf = head.subarray(30, 30 + ODF_MARKER.length).equals(ODF_MARKER)
      if (mimeType === 'application/zip') mimeType = null // generic ZIP: never from a client
      else if (isZip && !(ooxml || odf)) mimeType = null // an office extension on a plain ZIP
      else if (mimeType.startsWith('text/') && !TEXT[ext(name)]) mimeType = null // .html, .svg… as text: no
    }
    if (!mimeType) fail(400, 'file_type_not_allowed')
    let scanStatus: StoredFile['scanStatus'] = 'not_scanned'
    const clamd = opts.scan === false ? null : clamdConfig()
    if (clamd) {
      const verdict = await scanFile(`${path}.part`, clamd)
      if (verdict.status === 'infected') {
        if (opts.actor) await audit(getDb(), opts.actor, 'file.infected', 'file', randomUUID(), { name: safeName(name), signature: verdict.signature, size })
        fail(400, 'file_infected')
      }
      scanStatus = 'clean'
    }
    await rename(`${path}.part`, path)
    return { storageKey, originalName: safeName(name), mimeType: mimeType!, sizeBytes: size, sha256: hash.digest('hex'), scanStatus }
  }
  catch (err) {
    out.destroy()
    await rm(`${path}.part`, { force: true })
    throw err
  }
}

/** A second copy, under its own key, of a file that was already checked when it came in. */
export async function copyStored(file: StoredFile): Promise<StoredFile> {
  await assertDiskSpace(file.sizeBytes)
  const storageKey = randomBytes(16).toString('hex')
  await mkdir(join(filesDir(), storageKey.slice(0, 2)), { recursive: true })
  await copyFile(filePath(file.storageKey), filePath(storageKey))
  return { ...file, storageKey }
}

export const discard = (storageKey: string) => rm(filePath(storageKey), { force: true })

/** Removes files a committed change left without owner. One that cannot go stays on the volume: the change stands. */
export async function discardDetached(storageKeys: string[]) {
  for (const key of storageKeys) await discard(key).catch((err: NodeJS.ErrnoException) => console.error('detached_file_not_removed', err.code))
}
