import { createEventStream } from 'h3'
import { routes } from '../../../../../contracts/routes'
import { preflight, runTurn, type TurnEvent } from '../../../../../services/assistant/loop'
import { localRouteRunner } from '../../../../../utils/assistant-runner'

// With `Accept: text/event-stream` the answer streams (delta, tool, action, done, error); otherwise JSON at the end.
export default defineApi(routes.sendAssistantMessage, async ({ event, actor, params, body, key }) => {
  const input = { text: body.text, context: body.context }
  if (!(getHeader(event, 'accept') ?? '').includes('text/event-stream')) return runTurn(actor!, params.id, input, { key, runner: localRouteRunner })
  // Refusals (off, notice, limit, not found) stay ordinary HTTP errors: checked before the stream opens.
  await preflight(actor!, params.id, key)
  const stream = createEventStream(event)
  const push = (e: TurnEvent | { event: 'done', data: unknown }) => stream.push({ event: e.event, data: JSON.stringify(e.data) })
  runTurn(actor!, params.id, input, { key, runner: localRouteRunner, emit: push })
    .then(r => push({ event: 'done', data: { messageId: r.thread.messages.at(-1)?.id ?? null, usage: r.usage, error: r.error } }))
    .catch((err: { data?: { code?: string } }) => {
      console.error('[assistant] stream failed', err?.data?.code ?? (err as Error)?.name)
      return push({ event: 'error', data: { code: err?.data?.code ?? 'error' } })
    })
    .finally(() => stream.close())
  return stream.send()
})
