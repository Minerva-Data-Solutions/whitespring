// A local OpenAI-compatible Chat Completions server for the assistant tests (agent-chat): scripted replies streamed as
// server-sent events on 127.0.0.1. Nothing ever leaves the machine.
import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'

export interface Scripted {
  text?: string
  tools?: { name: string, args: Record<string, unknown> }[]
  usage?: { input: number, output: number }
  status?: number
  delayMs?: number
  /** Send no usage chunk (some compatible providers do not). */
  noUsage?: boolean
  /** For a non-streamed Structured Outputs call: the object the model answers with. */
  json?: unknown
}
export interface SeenRequest { headers: IncomingMessage['headers'], body: { response_format?: { type: string, json_schema: { strict: boolean } }, model: string, messages: { role: string, content: string | null, tool_calls?: unknown[], tool_call_id?: string }[], tools: { function: { name: string } }[], store?: boolean, stream: boolean } }

export async function fakeModel(script: Scripted[]) {
  const requests: SeenRequest[] = []
  const queue = [...script]
  const server = createServer((req, res) => {
    let raw = ''
    req.on('data', (c: Buffer) => { raw += c.toString() })
    req.on('end', async () => {
      requests.push({ headers: req.headers, body: JSON.parse(raw) })
      const step = queue.shift() ?? { text: '(sense guió)' }
      if (step.delayMs) await new Promise(r => setTimeout(r, step.delayMs))
      if (res.destroyed) return
      if (step.status && step.status >= 300) {
        res.writeHead(step.status, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { message: 'scripted failure' } }))
        return
      }
      if (requests.at(-1)!.body.stream === false) {
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
          choices: [{ index: 0, message: { role: 'assistant', content: JSON.stringify(step.json ?? { changes: [] }) }, finish_reason: 'stop' }],
          usage: { prompt_tokens: step.usage?.input ?? 300, completion_tokens: step.usage?.output ?? 80 },
        }))
        return
      }
      res.writeHead(200, { 'content-type': 'text/event-stream' })
      const send = (o: unknown) => res.write(`data: ${JSON.stringify(o)}\n\n`)
      if (step.text) {
        const half = Math.ceil(step.text.length / 2)
        for (const part of [step.text.slice(0, half), step.text.slice(half)]) send({ choices: [{ index: 0, delta: { content: part } }] })
      }
      for (const [i, t] of (step.tools ?? []).entries()) {
        const args = JSON.stringify(t.args)
        send({ choices: [{ index: 0, delta: { tool_calls: [{ index: i, id: `call_${requests.length}_${i}`, type: 'function', function: { name: t.name, arguments: args.slice(0, 5) } }] } }] })
        send({ choices: [{ index: 0, delta: { tool_calls: [{ index: i, function: { arguments: args.slice(5) } }] } }] })
      }
      send({ choices: [{ index: 0, delta: {}, finish_reason: step.tools?.length ? 'tool_calls' : 'stop' }] })
      if (!step.noUsage) send({ choices: [], usage: { prompt_tokens: step.usage?.input ?? 100, completion_tokens: step.usage?.output ?? 20 } })
      res.end('data: [DONE]\n\n')
    })
  })
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r))
  const { port } = server.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${port}/v1`,
    requests,
    close: () => new Promise<void>(r => { server.closeAllConnections(); server.close(() => r()) }),
  }
}
