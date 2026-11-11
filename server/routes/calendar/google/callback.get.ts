// Google sends the person back here after consent (calendari-real 04). Browser session only; the state is encrypted
// and bound to this person. Always ends on the calendar settings with an outcome code, never with an error page.
import { requireActor } from '../../../services/access/actor'
import { completeGoogle } from '../../../services/calendar-sync/connections'

export default defineEventHandler(async (event) => {
  const q = getQuery(event) as Record<string, string | undefined>
  let outcome = 'connected'
  try {
    if (getHeader(event, 'authorization')) throw createError({ statusCode: 403, data: { code: 'forbidden' } })
    await completeGoogle(await requireActor(event), { code: q.code, state: q.state, error: q.error })
  }
  catch (err) {
    outcome = (err as { data?: { code?: string } }).data?.code ?? 'calendar_provider_error'
    if (outcome === 'unauthenticated') return sendRedirect(event, '/login?next=%2Fsettings%3Ftab%3Dcalendar', 302)
  }
  return sendRedirect(event, `/settings?tab=calendar&calendar=${encodeURIComponent(outcome)}`, 302)
})
