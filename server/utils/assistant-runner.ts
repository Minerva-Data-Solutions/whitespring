// Runs one assistant tool call through its own /api/v1 route, in-process (agent-chat 01): Nitro's local fetch with the
// turn's Bearer token, exactly like the MCP tools, so validation, authorize, rate limits, services and audit run as for
// any API client. The token never reaches the browser, logs or the model.
import type { RouteRunner } from '../services/assistant/loop'

export const localRouteRunner: RouteRunner = async (req, token) => {
  const res = await useNitroApp().localFetch(req.path, {
    method: req.method,
    headers: { authorization: `Bearer ${token}`, accept: 'application/json', ...(req.body !== undefined ? { 'content-type': 'application/json' } : {}), ...req.headers },
    ...(req.body !== undefined ? { body: JSON.stringify(req.body) } : {}),
  })
  const raw = await res.text()
  let json: unknown = null
  try { json = raw ? JSON.parse(raw) : null }
  catch { json = null }
  return { status: res.status, json }
}
