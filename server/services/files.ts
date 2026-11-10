// Private file storage (v0.3.0, OR-7). Bytes live on the private volume (FILES_DIR, `app_files` in Compose) under a
// generated key; the original name is metadata only. The type is decided by content, never by the extension, and
// downloads always go through an authorised handler (never served statically).
import { createHash, randomBytes } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import type { Readable } from 'node:stream'
import { basename, join } from 'node:path'
import { fail } from './errors'

export const MAX_FILE_BYTES = 50 * 1024 * 1024

const filesDir = () => process.env.FILES_DIR || join(process.cwd(), '.data', 'files')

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

export interface StoredFile { storageKey: string, originalName: string, mimeType: string, sizeBytes: number, sha256: string }

/** Validate and write the bytes (atomically). The caller records metadata and calls `discard` if that fails. */
export async function storeFile(data: Buffer, name: string): Promise<StoredFile> {
  if (data.length > MAX_FILE_BYTES) fail(413, 'file_too_large')
  const mimeType = detectType(data, name)
  if (!mimeType) fail(400, 'file_type_not_allowed')
  const storageKey = randomBytes(16).toString('hex')
  const path = filePath(storageKey)
  await mkdir(join(filesDir(), storageKey.slice(0, 2)), { recursive: true })
  await writeFile(`${path}.part`, data, { mode: 0o600 })
  await rename(`${path}.part`, path)
  const originalName = basename(name.replace(/\\/g, '/')).replace(/[\u0000-\u001F"]/g, '').slice(0, 200) || 'file'
  return { storageKey, originalName, mimeType: mimeType!, sizeBytes: data.length, sha256: createHash('sha256').update(data).digest('hex') }
}

/**
 * Streaming variant for uploads (us-diari OR-8): the bytes go straight to a `.part` file while the size, SHA-256 and
 * type are worked out on the fly, so a 50 MB upload never sits in memory. Over the limit → the stream is drained, the
 * partial file removed and 413. The type is decided from the first bytes (and, for text, from the whole stream).
 */
export async function storeStream(stream: Readable, name: string, limit = MAX_FILE_BYTES): Promise<StoredFile> {
  const storageKey = randomBytes(16).toString('hex')
  const path = filePath(storageKey)
  await mkdir(join(filesDir(), storageKey.slice(0, 2)), { recursive: true })
  const out = createWriteStream(`${path}.part`, { mode: 0o600 })
  const hash = createHash('sha256')
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let head = Buffer.alloc(0)
  let size = 0
  let text = true
  let tooLarge = false
  try {
    for await (const chunk of stream as AsyncIterable<Buffer>) {
      if (tooLarge) continue // keep draining so the client gets the 413 instead of a reset connection
      size += chunk.length
      if (size > limit) { tooLarge = true; continue }
      if (head.length < 4096) head = Buffer.concat([head, chunk.subarray(0, 4096 - head.length)])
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
    const mimeType = sniffed && (sniffed.startsWith('text/') ? text : true) ? sniffed : null
    if (!mimeType) fail(400, 'file_type_not_allowed')
    await rename(`${path}.part`, path)
    const originalName = basename(name.replace(/\\/g, '/')).replace(/[\u0000-\u001F"]/g, '').slice(0, 200) || 'file'
    return { storageKey, originalName, mimeType: mimeType!, sizeBytes: size, sha256: hash.digest('hex') }
  }
  catch (err) {
    out.destroy()
    await rm(`${path}.part`, { force: true })
    throw err
  }
}

export const discard = (storageKey: string) => rm(filePath(storageKey), { force: true })
