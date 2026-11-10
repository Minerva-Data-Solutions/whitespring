import Busboy from 'busboy'
import { routes } from '../../../../contracts/routes'
import { addVersion, assertCanAddVersion } from '../../../../services/deliverables'
import { fail } from '../../../../services/errors'
import { assertDiskSpace, discard, MAX_FILE_BYTES, storeStream, type StoredFile } from '../../../../services/files'

// multipart/form-data: optional `file` part and optional `note` text part. The file is streamed to disk (never held
// in memory) after the permission check; anything over the limit is cut off with 413.
export default defineApi(routes.addVersion, async ({ event, actor, params }) => {
  await assertCanAddVersion(actor!, params.id)
  await assertDiskSpace()
  const type = getHeader(event, 'content-type') ?? ''
  if (!type.toLowerCase().startsWith('multipart/form-data')) fail(415, 'unsupported_media_type')
  if (Number(getHeader(event, 'content-length') ?? 0) > MAX_FILE_BYTES + 1024 * 1024) fail(413, 'file_too_large')

  let note: string | undefined
  let stored: StoredFile | undefined
  let pending: Promise<void> = Promise.resolve()
  let failure: unknown
  await new Promise<void>((resolve, reject) => {
    const bb = Busboy({ headers: event.node.req.headers, limits: { files: 1, fields: 4, fieldSize: 20_000, parts: 6 } })
    bb.on('field', (name, value) => { if (name === 'note') note = value })
    bb.on('file', (name, stream, info) => {
      if (name !== 'file' || !info.filename || stored || failure) { stream.resume(); return }
      pending = storeStream(stream, info.filename, MAX_FILE_BYTES, { actor: actor!, policy: 'team' }).then((s) => { stored = s }, (e) => { failure = e })
    })
    bb.on('error', reject)
    bb.on('close', () => resolve())
    event.node.req.pipe(bb)
  })
  await pending
  if (failure) throw failure
  if (note !== undefined && note.length > 5000) {
    if (stored) await discard(stored.storageKey)
    fail(400, 'validation_error')
  }
  return addVersion(actor!, params.id, { note, stored })
})
