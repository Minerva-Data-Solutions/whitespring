// Google push notices for our calendar (calendari-real 03). Public by necessity; carries no data. A notice only queues
// a pull, after checking the channel token we gave Google. Always 200, so nothing can be learned from the answer.
import { handleGoogleNotice } from '../../../services/calendar-sync/pull'

export default defineEventHandler(async (event) => {
  try {
    await handleGoogleNotice({
      channelId: getHeader(event, 'x-goog-channel-id'), token: getHeader(event, 'x-goog-channel-token'), state: getHeader(event, 'x-goog-resource-state'),
    })
  }
  catch (err) { console.error('[calendar] notice failed', (err as { code?: string }).code ?? (err as Error).name) }
  setResponseStatus(event, 200)
  return ''
})
