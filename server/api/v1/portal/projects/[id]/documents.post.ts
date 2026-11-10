import Busboy from 'busboy'
import { routes } from '../../../../../contracts/routes'
import { portalBeginUpload, portalStoreDocument } from '../../../../../services/portal'

// multipart/form-data with one `file` part. Everything checkable is checked before the body is read; the file is
// streamed to disk (never held in memory) and recorded within the account's quota.
export default defineApi(routes.portalUploadDocument, async ({ event, actor, params, query }) => {
  const type = getHeader(event, 'content-type') ?? ''
  if (!type.toLowerCase().startsWith('multipart/form-data')) throw createError({ statusCode: 415, statusMessage: 'unsupported_media_type', data: { code: 'unsupported_media_type' } })
  const ctx = await portalBeginUpload(actor!, params.id, query.requestId ?? null, Number(getHeader(event, 'content-length') ?? 0))
  let result: Awaited<ReturnType<typeof portalStoreDocument>> | undefined
  let failure: unknown
  let pending: Promise<void> = Promise.resolve()
  let started = false
  await new Promise<void>((resolve, reject) => {
    const bb = Busboy({ headers: event.node.req.headers, limits: { files: 1, fields: 2, parts: 3 } })
    bb.on('file', (name, stream, info) => {
      if (name !== 'file' || !info.filename || started) { stream.resume(); return }
      started = true
      pending = portalStoreDocument(actor!, ctx, stream, info.filename).then((r) => { result = r }, (e) => { failure = e })
    })
    bb.on('error', reject)
    bb.on('close', () => resolve())
    event.node.req.pipe(bb)
  })
  await pending
  if (failure) throw failure
  if (!result) throw createError({ statusCode: 400, statusMessage: 'file_required', data: { code: 'file_required' } })
  return result
})
