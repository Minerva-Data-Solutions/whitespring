import { openApiDocument } from '../../contracts/openapi'

// Human-readable reference of /api/v1, rendered on the server from the OpenAPI document: no scripts, no CDN, no data of
// this installation (acces-api ticket 06). Machines read /api/v1/openapi.json.

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' })[c]!)
const code = (s: string) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>')

interface Op { operationId: string, summary?: string, description?: string, tags?: string[], parameters?: { name: string, in: string, required?: boolean, schema?: unknown }[], requestBody?: { content: Record<string, { schema: unknown }> }, security?: Record<string, unknown>[] }

export default defineEventHandler((event) => {
  const doc = openApiDocument(process.env.APP_URL ?? 'http://localhost:3000') as unknown as {
    info: { title: string, description: string }, servers: { url: string }[], paths: Record<string, Record<string, Op>>, components?: { schemas?: Record<string, unknown> }
  }
  const byTag = new Map<string, string[]>()
  for (const [path, item] of Object.entries(doc.paths)) {
    for (const [method, op] of Object.entries(item)) {
      const auth = !op.security?.length ? 'public' : op.security.some(s => 'bearer' in s) ? 'token or session' : 'session only'
      const params = (op.parameters ?? []).map(p => `<li><code>${esc(p.name)}</code> <span class="muted">${esc(p.in)}${p.required ? ', required' : ''}</span></li>`).join('')
      const body = op.requestBody ? Object.values(op.requestBody.content)[0]?.schema : undefined
      const html = `<article id="${esc(op.operationId)}">
  <h3><span class="m m-${esc(method)}">${esc(method.toUpperCase())}</span> <code>${esc(path)}</code> <span class="auth">${auth}</span></h3>
  <p>${code(op.summary ?? '')}</p>
  <p class="muted">${code(op.description ?? '')}</p>
  ${params ? `<ul>${params}</ul>` : ''}
  ${body ? `<details><summary>Request body</summary><pre>${esc(JSON.stringify(body, null, 2))}</pre></details>` : ''}
</article>`
      const tag = op.tags?.[0] ?? 'Other'
      byTag.set(tag, [...(byTag.get(tag) ?? []), html])
    }
  }
  const nav = [...byTag.keys()].map(t => `<a href="#tag-${esc(t)}">${esc(t)}</a>`).join(' · ')
  const sections = [...byTag.entries()].map(([t, ops]) => `<section id="tag-${esc(t)}"><h2>${esc(t)}</h2>${ops.join('\n')}</section>`).join('\n')
  const schemas = doc.components?.schemas
    ? `<section><h2>Schemas</h2>${Object.entries(doc.components.schemas).map(([n, s]) => `<details id="schema-${esc(n)}"><summary>${esc(n)}</summary><pre>${esc(JSON.stringify(s, null, 2))}</pre></details>`).join('')}</section>`
    : ''

  setHeader(event, 'Content-Type', 'text/html; charset=utf-8')
  setHeader(event, 'Content-Security-Policy', 'default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'')
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Whitespring API</title>
<style>
:root{--bg:#f2ece0;--fg:#342f2b;--muted:#6b635c;--card:#fbf8f2;--line:#ddd4c4;--accent:#4d5575}
@media (prefers-color-scheme:dark){:root{--bg:#1f1c1a;--fg:#ede6da;--muted:#a69c90;--card:#282421;--line:#3a3430;--accent:#9aa3c7}}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.55 system-ui,sans-serif}
main{max-width:960px;margin:0 auto;padding:24px 16px 64px}
h1{margin:0 0 4px}h2{margin-top:40px;border-bottom:1px solid var(--line);padding-bottom:6px}h3{font-size:15px;margin:0 0 4px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}
article{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px 14px;margin:10px 0}
code{font-family:ui-monospace,monospace;font-size:13px}pre{overflow:auto;font-size:12px;background:var(--bg);padding:10px;border-radius:8px}
.muted{color:var(--muted)}.auth{font-size:12px;color:var(--muted);margin-left:auto}
.m{font:600 11px ui-monospace,monospace;padding:2px 6px;border-radius:6px;border:1px solid var(--line)}
.m-get{color:var(--accent)}.m-delete{color:#c4502f}
a{color:var(--accent)}nav{margin:12px 0 0}
</style></head>
<body><main>
<h1>${esc(doc.info.title)}</h1>
<p class="muted">Base URL <code>${esc(doc.servers[0]?.url)}</code> · Machine-readable: <a href="/api/v1/openapi.json">openapi.json</a></p>
${doc.info.description.split('\n\n').map(p => `<p>${code(p)}</p>`).join('')}
<nav>${nav}</nav>
${sections}
${schemas}
</main></body></html>`
})
