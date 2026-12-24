// MCP tools generated from the /api/v1 contracts (v0.4.0, agents-mcp tickets 03–04). One tool per eligible route:
// same name (operationId), same input (params + query + body), same behaviour — a tool call is forwarded to the API
// route itself, so validation, permissions, limits and audit are exactly the HTTP ones. Pure module: no I/O here.
import { z } from 'zod'
import { routes, type Contract } from '../contracts/routes'
import { actsAsAssistant, type Actor } from '../services/access/actor'
import { fail } from '../services/errors'

export const TOOLSETS = [...new Set(Object.values(routes).map(c => c.tag))]
export const DEFAULT_TOOLSETS = new Set(['Projects', 'Tasks', 'Planning', 'Time', 'Proposals', 'Conversations', 'Assist'])
/** Self-describing or very large documents: not useful as model tools. */
const EXCLUDED = new Set(['openapi', 'exportData'])

export function parseToolsets(raw: string | undefined): Set<string> {
  if (!raw?.trim()) return new Set(DEFAULT_TOOLSETS)
  if (raw.trim().toLowerCase() === 'all') return new Set(TOOLSETS)
  const out = new Set<string>()
  for (const name of raw.split(',').map(s => s.trim()).filter(Boolean)) {
    const match = TOOLSETS.find(t => t.toLowerCase() === name.toLowerCase())
    if (!match) fail(400, 'validation_error', { issues: [{ path: 'toolsets', code: 'invalid_value' }], allowed: TOOLSETS })
    out.add(match!)
  }
  return out
}

/**
 * A file route with a response schema also answers JSON with `format=json` (the expense exports): as a tool it always
 * asks for the JSON, and `format` is not part of its input.
 */
const answersJson = (c: Contract) => !!c.produces && !!c.response

/** Routes a token may reach as tools: internal, token-usable, JSON in and out. */
function eligible(name: string, c: Contract) {
  // The assistant chat's own routes are for people in the app, never tools (agent-chat).
  return !EXCLUDED.has(name) && c.tag !== 'Assistant' && c.auth === 'any' && (c.audience ?? 'internal') === 'internal' && (!c.produces || answersJson(c)) && c.multipart !== true
}

const queryShape = (c: Contract) => {
  const shape = shapeOf(c.query)
  if (!shape || !answersJson(c)) return shape
  const { format: _format, ...rest } = shape
  return rest
}

export interface Tool { name: string, contract: Contract, readOnly: boolean }

export function toolsFor(actor: Actor, toolsets: Set<string>): Tool[] {
  return (Object.entries(routes) as [string, Contract][])
    .filter(([name, c]) => eligible(name, c) && toolsets.has(c.tag))
    .filter(([, c]) => actor.scope === 'write' || c.method === 'get')
    .filter(([, c]) => !c.adminOnly || actor.role === 'admin')
    // The accounting module answers 403 to anyone without the flag (v0.26.0): its tools are not offered to them.
    .filter(([, c]) => c.tag !== 'Accounting' || !!actor.canManageAccounting)
    .filter(([, c]) => !c.personOnly || (actor.kind === 'person' && !actsAsAssistant(actor)))
    .map(([name, contract]) => ({ name, contract, readOnly: contract.method === 'get' }))
}

const shapeOf = (s: z.ZodType | undefined): Record<string, z.ZodType> | undefined => (s && 'shape' in s ? (s as z.ZodObject).shape as Record<string, z.ZodType> : undefined)

/**
 * Input of a tool: the contract's params, query and body fields side by side (a non-object body travels as `body`),
 * plus `idempotencyKey` when the route accepts one and `dryRun` when it has effects. Validation uses the contract's
 * own schemas but returns the input unchanged, so values reach the API exactly as the model sent them.
 */
export function inputSchemaFor(c: Contract) {
  const body = c.body && !shapeOf(c.body) ? { body: c.body } : shapeOf(c.body)
  const shape: Record<string, z.ZodType> = {
    ...shapeOf(c.params), ...queryShape(c), ...body,
    ...(c.idempotencyKey ? { idempotencyKey: z.string().max(200).optional().meta({ description: 'Makes retries safe: the same key never runs twice.' }) } : {}),
    ...(c.method !== 'get' ? { dryRun: z.boolean().optional().meta({ description: 'Validate and check permissions without executing.' }) } : {}),
  }
  const schema = z.object(shape)
  const std = schema['~standard']
  return {
    shape,
    '~standard': {
      ...std,
      vendor: 'whitespring',
      validate: (value: unknown) => {
        const r = schema.safeParse(value)
        return r.success ? { value } : { issues: r.error.issues.map(i => ({ message: i.message, path: i.path })) }
      },
    },
  } as unknown as z.ZodType & { shape: Record<string, z.ZodType> }
}

/** Tool arguments split back into the contract's params, query and body (the shape POST /proposals takes). */
export function splitArgs(c: Contract, args: Record<string, unknown>) {
  const take = (s: z.ZodType | undefined) => Object.fromEntries(Object.keys(shapeOf(s) ?? {}).filter(k => args[k] !== undefined).map(k => [k, args[k]]))
  const out: { params?: Record<string, unknown>, query?: Record<string, unknown>, body?: unknown } = {}
  if (c.params) out.params = take(c.params)
  if (c.query) out.query = take(c.query)
  if (c.body) out.body = shapeOf(c.body) ? take(c.body) : args.body
  return out
}

/** The HTTP request a tool call stands for. Path parameters are URL-encoded; query values are sent as given. */
export function toRequest(c: Contract, args: Record<string, unknown>) {
  const take = (s: z.ZodType | undefined) => Object.fromEntries(Object.keys(shapeOf(s) ?? {}).filter(k => args[k] !== undefined).map(k => [k, args[k]]))
  let path = `/api/v1${c.path}`
  for (const [k, v] of Object.entries(take(c.params))) path = path.replace(`{${k}}`, encodeURIComponent(String(v)))
  const query = new URLSearchParams([
    ...Object.entries(take(c.query)).filter(([k]) => !(answersJson(c) && k === 'format')).map(([k, v]) => [k, String(v)]),
    ...(answersJson(c) ? [['format', 'json']] : []),
  ]).toString()
  const body = !c.body ? undefined : shapeOf(c.body) ? take(c.body) : args.body
  return {
    method: c.method.toUpperCase(),
    path: query ? `${path}?${query}` : path,
    body,
    headers: (c.idempotencyKey && typeof args.idempotencyKey === 'string' ? { 'idempotency-key': args.idempotencyKey } : {}) as Record<string, string>,
  }
}
