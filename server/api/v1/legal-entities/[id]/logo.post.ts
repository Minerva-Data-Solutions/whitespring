import Busboy from 'busboy'
import { routes } from '../../../../contracts/routes'
import { assertCanSetLogo, LOGO_MAX_BYTES, setLogo } from '../../../../services/accounting/config'
import { fail } from '../../../../services/errors'
import { assertDiskSpace } from '../../../../services/files'

// multipart/form-data with one `file` part: checked (permission, company) before the body is read, then streamed to
// disk with the logo's own size limit.
export default defineApi(routes.setLegalEntityLogo, async ({ event, actor, params }) => {
  await assertCanSetLogo(actor!, params.id)
  await assertDiskSpace()
  const type = getHeader(event, 'content-type') ?? ''
  if (!type.toLowerCase().startsWith('multipart/form-data')) fail(415, 'unsupported_media_type')
  if (Number(getHeader(event, 'content-length') ?? 0) > LOGO_MAX_BYTES + 64 * 1024) fail(413, 'file_too_large')
  let result: Awaited<ReturnType<typeof setLogo>> | undefined
  let failure: unknown
  let pending: Promise<void> = Promise.resolve()
  let started = false
  await new Promise<void>((resolve, reject) => {
    const bb = Busboy({ headers: event.node.req.headers, limits: { files: 1, fields: 2, parts: 3 } })
    bb.on('file', (name, stream, info) => {
      if (name !== 'file' || !info.filename || started) { stream.resume(); return }
      started = true
      pending = setLogo(actor!, params.id, stream, info.filename).then((r) => { result = r }, (e) => { failure = e })
    })
    bb.on('error', reject)
    bb.on('close', () => resolve())
    event.node.req.pipe(bb)
  })
  await pending
  if (failure) throw failure
  if (!result) fail(400, 'file_required')
  return result!
})
