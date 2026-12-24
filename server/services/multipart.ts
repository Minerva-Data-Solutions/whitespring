// One file part from a multipart/form-data body, streamed to the private volume (never held in memory), plus the short
// text fields that came with it, in whatever order. Shared by the one-time upload page and the expense receipts route.
import { Readable } from 'node:stream'
import type { ReadableStream as WebReadableStream } from 'node:stream/web'
import Busboy from 'busboy'
import { getRequestHeaders, type H3Event } from 'h3'
import { fail } from './errors'
import { discard, type StoredFile } from './files'

export interface FilePart { stored: StoredFile | null, fields: Record<string, string> }

/**
 * Read the body and store its `file` part with `store`. A parser error (a body cut short) does not stop a file part
 * already being stored: it is awaited either way and then dropped (`400 invalid_upload`). A store failure is rethrown.
 * The caller records the file and calls `discard` if that fails.
 */
export async function readFilePart(event: H3Event, store: (stream: Readable, filename: string) => Promise<StoredFile>, limits = { fields: 2, parts: 3, fieldSize: 1024 }): Promise<FilePart> {
  let stored: StoredFile | null = null
  let failure: unknown
  let pending: Promise<void> = Promise.resolve()
  let started = false
  let broken: unknown
  const fields: Record<string, string> = {}
  await new Promise<void>((resolve) => {
    const bb = Busboy({ headers: getRequestHeaders(event) as Record<string, string>, limits: { files: 1, ...limits } })
    bb.on('file', (name, stream, info) => {
      if (name !== 'file' || !info.filename || started) { stream.resume(); return }
      started = true
      pending = store(stream, info.filename).then((s) => { stored = s }, (e) => { failure = e; stream.resume() })
    })
    bb.on('field', (name, value) => { fields[name] = value })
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
  return { stored, fields }
}
