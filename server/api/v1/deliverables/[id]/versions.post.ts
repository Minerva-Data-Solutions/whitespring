import { z } from 'zod'
import { routes } from '../../../../contracts/routes'
import { addVersion } from '../../../../services/deliverables'
import { fail } from '../../../../services/errors'
import { MAX_FILE_BYTES } from '../../../../services/files'

// multipart/form-data: optional `file` part and optional `note` text part.
export default defineApi(routes.addVersion, async ({ event, actor, params }) => {
  if (Number(getHeader(event, 'content-length') ?? 0) > MAX_FILE_BYTES + 1024 * 1024) fail(413, 'file_too_large')
  const parts = (await readMultipartFormData(event)) ?? []
  const filePart = parts.find(p => p.name === 'file' && p.filename)
  const note = z.string().max(5000).optional().parse(parts.find(p => p.name === 'note')?.data.toString('utf8'))
  return addVersion(actor!, params.id, { note, file: filePart ? { data: filePart.data, name: filePart.filename! } : undefined })
})
