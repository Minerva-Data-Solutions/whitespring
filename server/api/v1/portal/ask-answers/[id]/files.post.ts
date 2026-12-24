import { routes } from '../../../../../contracts/routes'
import { portalUploadAskFile } from '../../../../../services/portal'

// multipart/form-data with one `file` part, streamed to disk (never held in memory).
export default defineApi(routes.portalUploadAskFile, async ({ event, actor, params }) => {
  if (!getHeader(event, 'content-type')?.toLowerCase().startsWith('multipart/form-data')) throw createError({ statusCode: 415, statusMessage: 'unsupported_media_type', data: { code: 'unsupported_media_type' } })
  return portalUploadAskFile(actor!, params.id, event)
})
