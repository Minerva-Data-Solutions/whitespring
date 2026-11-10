// Runs one approved proposal operation through its own /api/v1 route, in-process (agents-actius 01): the same
// validation, permission checks, services and audit as any request. The route authenticates the approver through a
// one-use in-memory credential (services/access/actor.ts), never a cookie or a token.
import { grantExecution } from '../services/access/actor'
import type { Executor } from '../services/proposals'

export const httpExecutor: Executor = async (op, contract, { actor, idempotencyKey }) => {
  let path = `/api/v1${contract.path}`
  for (const [k, v] of Object.entries(op.params ?? {})) path = path.replace(`{${k}}`, encodeURIComponent(String(v)))
  const query = new URLSearchParams(Object.entries(op.query ?? {}).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])).toString()
  const grant = grantExecution(actor)
  try {
    const res = await useNitroApp().localFetch(query ? `${path}?${query}` : path, {
      method: contract.method.toUpperCase(),
      headers: {
        [grant.header]: grant.nonce, accept: 'application/json',
        ...(op.body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(contract.idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}),
      },
      ...(op.body !== undefined ? { body: JSON.stringify(op.body) } : {}),
    })
    const raw = await res.text()
    const json = raw ? JSON.parse(raw) as unknown : null
    if (res.ok) return { ok: true, response: json }
    const code = (json as { data?: { code?: string } } | null)?.data?.code ?? 'error'
    return { ok: false, httpStatus: res.status, code }
  }
  finally { grant.revoke() }
}
