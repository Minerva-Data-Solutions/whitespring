// A rule-based OpenAI-compatible model for the browser suite and local previews (agent-chat OR-4): it answers on
// 127.0.0.1 only, never calls anything, and plays one story — «crea'm el projecte X amb un pressupost de N €» from a
// client page: list the areas, create the project, propose the budget, then say the budget waits for confirmation.
// Anything else gets a short fixed answer. Run: `bun e2e/fake-model.ts` (FAKE_MODEL_PORT, default 38499).
import { createServer } from 'node:http'

type Msg = { role: string, content: string | null, tool_calls?: { id: string, function: { name: string, arguments: string } }[], tool_call_id?: string }
const port = Number(process.env.FAKE_MODEL_PORT ?? 38499)
let n = 0

function decide(messages: Msg[]): { text?: string, call?: { name: string, args: Record<string, unknown> } } {
  const user = [...messages].reverse().find(m => m.role === 'user')?.content ?? ''
  const last = messages[messages.length - 1]!
  const ask = /projecte\s+(.+?)(?:\s+per a\s+.+?)?(?:\s+amb (?:un )?pressupost de\s+([\d.,]+))?\s*€?\s*$/i.exec(user)
  if (last.role === 'user') {
    if (ask) return { call: { name: 'listAreas', args: {} } }
    return { text: 'Hola! Puc crear projectes, apuntar despeses i dir-te com van els clients.' }
  }
  if (last.role !== 'tool') return { text: 'Fet.' }
  const call = [...messages].reverse().find(m => m.tool_calls?.some(c => c.id === last.tool_call_id))?.tool_calls?.find(c => c.id === last.tool_call_id)
  const output = JSON.parse(last.content ?? 'null') as unknown
  const name = ask?.[1]?.trim() ?? 'Projecte'
  const amount = ask?.[2]?.replace(/\./g, '').replace(',', '.')
  if (call?.function.name === 'listAreas' && Array.isArray(output) && output[0]) {
    // The page comes in the «Context» message (data), never in the system prompt.
    const ctx = messages.find(m => m.role === 'user' && m.content?.startsWith('Context (dades'))?.content ?? ''
    const page = (JSON.parse(ctx.slice(ctx.indexOf('{')) || '{}') as { page?: { type: string, id: string } | null }).page
    const clientId = page?.type === 'client' ? page.id : null
    const area = (output as { id: string, kind: string }[]).find(a => a.kind === 'business') ?? output[0] as { id: string }
    return { call: { name: 'createProject', args: { name, areaId: area.id, ...(clientId ? { clientId } : {}) } } }
  }
  if (call?.function.name === 'createProject' && output && typeof output === 'object' && 'id' in output && amount) {
    const p = output as { id: string, version: number }
    return { call: { name: 'reviseBudget', args: { id: p.id, version: p.version, agreedAmount: Number(amount).toFixed(2), reason: 'Pressupost inicial' } } }
  }
  if (JSON.stringify(output).includes('waiting_for_confirmation')) return { text: `He creat el projecte **${name}**. El pressupost de ${amount} € queda pendent: confirma'l a la targeta.` }
  return { text: `Fet: ${call?.function.name ?? 'cap acció'}.` }
}

createServer((req, res) => {
  let raw = ''
  req.on('data', (c: Buffer) => { raw += c.toString() })
  req.on('end', () => {
    if (req.url === '/health') { res.writeHead(200).end('ok'); return }
    if (req.method !== 'POST' || !req.url?.endsWith('/chat/completions')) { res.writeHead(404).end(); return }
    const parsed = JSON.parse(raw) as { messages: Msg[], stream?: boolean, response_format?: unknown }
    const { messages } = parsed
    // A transcript (Structured Outputs, not streamed): one change per line that says something we know how to take.
    if (parsed.stream === false) {
      const last = messages[messages.length - 1]?.content ?? ''
      const text = last.slice(last.indexOf('<<<') + 3, last.lastIndexOf('>>>'))
      const lines = text.split('\n').map(l => l.replace(/^[^:]{1,30}:\s*/, '').trim()).filter(l => l.length > 10)
      const base = { targetType: 'client', targetName: null, group: null, title: null, body: null, date: null, stage: null, amount: null, assignee: null }
      const changes: Record<string, unknown>[] = []
      for (const l of lines) {
        if (/proposta/i.test(l)) changes.push({ ...base, kind: 'stage', quote: l, stage: 'proposal_sent' })
        else if (/trucar/i.test(l)) changes.push({ ...base, kind: 'nextStep', quote: l, title: 'Trucar per tancar dates', date: '2027-01-15' })
        else if (!changes.some(c => c.kind === 'meeting')) changes.push({ ...base, kind: 'meeting', quote: l, title: 'Reunió de seguiment', body: l })
      }
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ choices: [{ index: 0, message: { role: 'assistant', content: JSON.stringify({ changes }) }, finish_reason: 'stop' }], usage: { prompt_tokens: 800, completion_tokens: 120 } }))
      return
    }
    const step = decide(messages)
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    const send = (o: unknown) => res.write(`data: ${JSON.stringify(o)}\n\n`)
    if (step.text) for (const word of step.text.split(/(?<= )/)) send({ choices: [{ index: 0, delta: { content: word } }] })
    if (step.call) send({ choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: `call_${++n}`, type: 'function', function: { name: step.call.name, arguments: JSON.stringify(step.call.args) } }] } }] })
    send({ choices: [], usage: { prompt_tokens: 500, completion_tokens: 40 } })
    res.end('data: [DONE]\n\n')
  })
}).listen(port, '127.0.0.1', () => console.log(`[fake-model] http://127.0.0.1:${port}/v1`))
