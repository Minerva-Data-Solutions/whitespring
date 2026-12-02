// An MCP client for the tests: one token and its toolsets, talking JSON-RPC to the real MCP server
// (server/mcp/server.ts) as server/routes/mcp.ts mounts it. Each tool call then goes through the same contract pipeline
// and services as the HTTP routes (tests/route-runner.ts), with that token.
import { createMcpHandler } from '@modelcontextprotocol/server'
import { buildServer } from '../server/mcp/server'
import { parseToolsets } from '../server/mcp/tools'
import { actorFromBearer } from '../server/services/access/actor'
import { serviceRunner } from './route-runner'

export interface McpTool { name: string, description: string, inputSchema: { properties: Record<string, { description?: string }> } }

export async function connect(token: string, toolsets: string) {
  const actor = await actorFromBearer(`Bearer ${token}`)
  const fetch = async (path: string, init: { method: string, headers: Record<string, string>, body?: string }) => {
    const headers = Object.fromEntries(Object.entries(init.headers).map(([k, v]) => [k.toLowerCase(), v]))
    const r = await serviceRunner({ method: init.method, path, body: init.body ? JSON.parse(init.body) : undefined, headers }, token)
    return new Response(JSON.stringify(r.json), { status: r.status, headers: { 'content-type': 'application/json' } })
  }
  const handler = createMcpHandler(() => buildServer({ actor, token, toolsets: parseToolsets(toolsets), fetch }), { legacy: 'stateless' })
  let id = 0
  async function rpc(method: string, params: Record<string, unknown> = {}) {
    const res = await handler.fetch(new Request('http://localhost/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'accept': 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18' },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }),
    }), { authInfo: { token, clientId: actor.userId, scopes: ['write'] } } as never)
    const text = await res.text()
    const data = text.split('\n').find(l => l.startsWith('data: '))
    const msg = JSON.parse(data ? data.slice(6) : text) as { result?: Record<string, unknown>, error?: unknown }
    if (msg.error) throw new Error(JSON.stringify(msg.error))
    return msg.result!
  }
  return {
    rpc,
    tools: async () => ((await rpc('tools/list')).tools as McpTool[]),
    call: async (name: string, args: Record<string, unknown> = {}) => {
      const r = await rpc('tools/call', { name, arguments: args }) as { isError?: boolean, content: { text: string }[], structuredContent?: Record<string, unknown> }
      const text = r.content[0]!.text
      let out: any
      try { out = JSON.parse(text) }
      catch { out = { error: { message: text } } } // the SDK's own errors (e.g. an unknown tool) are plain text
      return r.isError ? { error: out.error as Record<string, any> } : { ok: out }
    },
  }
}
