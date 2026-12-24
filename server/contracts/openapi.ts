import { z } from 'zod'
import { createDocument, type ZodOpenApiOperationObject, type ZodOpenApiPathsObject } from 'zod-openapi'
import { routes, type Contract } from './routes'

// OpenAPI 3.1 of /api/v1, built from the same contracts the handlers validate with. Describes the contract only:
// no data, names or settings of this installation (acces-api ticket 06).

const ErrorBody = z.object({
  statusCode: z.number().int(),
  statusMessage: z.string(),
  data: z.object({
    code: z.string().meta({ description: 'Stable machine code. Clients branch on this, never on the message.' }),
    issues: z.array(z.object({ path: z.string(), code: z.string() })).optional().meta({ description: 'Only for `validation_error`.' }),
  }),
}).meta({ id: 'Error' })

const errorResponse = (description: string) => ({ description, content: { 'application/json': { schema: ErrorBody } } })

function requestContent(body: z.ZodType, multipart: Contract['multipart']) {
  if (!multipart) return { 'application/json': { schema: body } }
  if (multipart === true) return { 'multipart/form-data': { schema: body } }
  const withFile = (body as z.ZodObject).extend({ file: z.string().meta({ format: 'binary' }).optional() })
  return { 'application/json': { schema: body }, 'multipart/form-data': { schema: withFile } }
}

function operation(name: string, c: Contract): ZodOpenApiOperationObject {
  const codes = [
    ...(c.body || c.query || c.params ? ['validation_error'] : []),
    ...(c.auth === 'public' ? [] : ['unauthenticated', 'invalid_token', 'rate_limited']),
    ...(c.auth === 'session' ? ['token_not_allowed'] : []),
    ...(c.method !== 'get' && c.auth !== 'public' ? ['insufficient_scope', 'csrf'] : []),
    ...(c.adminOnly ? ['forbidden'] : []),
    ...(c.params ? ['not_found'] : []),
    ...(c.errors ?? []),
  ]
  // A file route with a response schema also answers JSON with `format=json` (the expense exports, OR-8).
  const success = c.produces
    ? { description: c.response ? 'File download, or JSON with `format=json`' : 'File download', content: { [c.produces]: { schema: z.string() }, ...(c.response ? { 'application/json': { schema: c.response } } : {}) } }
    : { description: 'OK', ...(c.response ? { content: { 'application/json': { schema: c.response } } } : {}) }
  const notes = [
    c.auth === 'session' ? 'Browser session only: API tokens are refused (403 `token_not_allowed`).' : '',
    c.adminOnly ? 'Admin only.' : '',
    c.personOnly ? 'People only: agents get 403 `agent_not_allowed`.' : '',
    c.idempotencyKey ? 'Send an `Idempotency-Key` header to make retries safe.' : '',
    c.approval ? `Outward action (${c.approval === 'publish' ? 'seen by the client' : 'amounts'}${c.approvalIf ? ', for some bodies' : c.approvalWhen ? ', in some cases' : ''}): agents get 403 \`approval_required\` and must propose it with POST /proposals; a person with the ${c.approval} permission approves.` : '',
    `Possible error codes: ${[...new Set(codes)].map(x => `\`${x}\``).join(', ')}.`,
  ].filter(Boolean).join(' ')
  return {
    operationId: name,
    summary: c.summary,
    description: notes,
    tags: [c.tag],
    security: c.auth === 'public' ? [] : c.auth === 'session' ? [{ session: [] }] : [{ bearer: [] }, { session: [] }],
    requestParams: {
      ...(c.params ? { path: c.params } : {}),
      ...(c.query ? { query: c.query } : {}),
      ...(c.idempotencyKey ? { header: z.object({ 'idempotency-key': z.string().max(200).optional() }) } : {}),
    },
    ...(c.body ? { requestBody: { required: !c.body.safeParse(undefined).success, content: requestContent(c.body, c.multipart) } } : {}),
    responses: {
      '200': success,
      '400': errorResponse('Invalid input or domain rule (see `data.code`)'),
      ...(c.auth === 'public' ? {} : { '401': errorResponse('Missing, expired or revoked credentials'), '429': errorResponse('Per-token limit reached (default 600 reads / 120 writes per minute). See Retry-After and RateLimit-* headers.') }),
      '403': errorResponse('Not allowed (permission, token scope or session-only route)'),
      '404': errorResponse('Not found or not visible to the actor (never 403 for hidden resources)'),
      '409': errorResponse('Conflict: stale `version`, overlap or idempotency key reuse'),
    },
  }
}

let cached: ReturnType<typeof createDocument> | undefined
let cachedFor: string | undefined

export function openApiDocument(appUrl: string) {
  if (cached && cachedFor === appUrl) return cached
  const paths: ZodOpenApiPathsObject = {}
  for (const [name, c] of Object.entries(routes) as [string, Contract][]) {
    paths[c.path] = { ...paths[c.path], [c.method]: operation(name, c) }
  }
  cached = createDocument({
    openapi: '3.1.0',
    info: {
      title: 'Whitespring API',
      version: '1',
      description: [
        'Operations API of a Whitespring installation. The web UI is one more client of this API.',
        'Authenticate with `Authorization: Bearer ws_…` (create a token in Settings → API) or a browser session.',
        'A token never has more permissions than its owner; `read` tokens may only use GET.',
        'Each token may make 600 reads and 120 writes per minute by default; responses carry RateLimit-Limit/Remaining/Reset and a 429 `rate_limited` carries Retry-After.',
        'Errors carry a stable `data.code`. Instants are ISO 8601 UTC, civil dates `YYYY-MM-DD`, money is a decimal string.',
        'Hidden resources answer 404, never 403. Mutations on versioned resources take `version` and answer 409 `stale`.',
      ].join('\n\n'),
    },
    servers: [{ url: `${appUrl.replace(/\/$/, '')}/api/v1` }],
    components: {
      securitySchemes: {
        bearer: { type: 'http', scheme: 'bearer', description: 'Personal or agent API token (`ws_…`).' },
        session: { type: 'apiKey', in: 'cookie', name: 'better-auth.session_token', description: 'Browser session (the web app).' },
      },
    },
    paths,
  })
  cachedFor = appUrl
  return cached
}
