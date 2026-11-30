// Chat Completions client for any OpenAI-compatible provider (agent-chat 02, 08), streamed. Own small client instead of
// the `openai` package: no automatic retries (a write must never run twice) and every byte goes through the guarded
// fetch of server/services/net.ts — HTTPS, public addresses, no redirects — unless the operator set
// AI_ALLOW_PRIVATE_ADDRESS=on for a model inside the network. The key travels only in the Authorization header.
import { fetch as undiciFetch } from 'undici'
import { safeFetch } from '../net'
import type { ApiVia } from './config'
import type { ModelTool } from '../../assistant/tools'

export type ChatMessage =
  | { role: 'system' | 'user', content: string }
  | { role: 'assistant', content: string | null, tool_calls?: ToolCall[] }
  | { role: 'tool', tool_call_id: string, content: string }
export interface ToolCall { id: string, type: 'function', function: { name: string, arguments: string } }
/** `estimated`: the provider sent no usage, so the tokens are estimated (≈ 4 characters each) — never counted as 0. */
export interface ModelReply { text: string, toolCalls: ToolCall[], tokensIn: number, tokensOut: number, estimated: boolean }

export class ProviderError extends Error {
  /** `partial`: tokens already used (estimated) when the stream broke — they still count, a broken turn is not free. */
  constructor(public code: 'assistant_provider_error' | 'assistant_timeout', public reason: string, public partial?: { tokensIn: number, tokensOut: number }) { super(code) }
}

async function post(via: ApiVia, body: unknown, signal: AbortSignal): Promise<Response> {
  const init = {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'accept': 'text/event-stream', 'authorization': `Bearer ${via.apiKey}` },
    body: JSON.stringify(body),
    signal,
  }
  const url = `${via.baseUrl}/chat/completions`
  if (via.allowPrivate) return await undiciFetch(url, { ...init, redirect: 'manual' } as never) as unknown as Response
  return safeFetch(url, init, { maxRedirects: 0 })
}

/** One model call: streams text deltas to `onDelta`, returns the whole reply with the tool calls and token counts. */
export async function chat(via: ApiVia, messages: ChatMessage[], tools: ModelTool[], opts: { signal: AbortSignal, onDelta: (text: string) => void }): Promise<ModelReply> {
  let res: Response
  const body = {
    model: via.model, messages, tools, stream: true, stream_options: { include_usage: true },
    // OpenAI keeps nothing of the conversation when told so (decision 02); other providers do not take the field.
    ...(via.isOpenAI ? { store: false } : {}),
  }
  try {
    res = await post(via, body, opts.signal)
  }
  catch (err) {
    if (opts.signal.aborted) throw new ProviderError('assistant_timeout', 'timeout')
    throw new ProviderError('assistant_provider_error', (err as Error).message === 'private_address' || (err as Error).message === 'https_only' ? (err as Error).message : 'network')
  }
  if (!res.ok || !res.body) {
    await res.body?.cancel().catch(() => undefined)
    throw new ProviderError('assistant_provider_error', `http_${res.status}`)
  }
  const reply: ModelReply = { text: '', toolCalls: [], tokensIn: 0, tokensOut: 0, estimated: true }
  const decoder = new TextDecoder()
  let buffer = ''
  const handle = (line: string) => {
    if (!line.startsWith('data:')) return
    const data = line.slice(5).trim()
    if (!data || data === '[DONE]') return
    let chunk: { choices?: { delta?: { content?: string | null, tool_calls?: { index: number, id?: string, function?: { name?: string, arguments?: string } }[] } }[], usage?: { prompt_tokens?: number, completion_tokens?: number } }
    try { chunk = JSON.parse(data) }
    catch { return }
    if (chunk.usage && Number.isInteger(chunk.usage.prompt_tokens) && Number.isInteger(chunk.usage.completion_tokens)) {
      reply.tokensIn = Math.max(0, chunk.usage.prompt_tokens!)
      reply.tokensOut = Math.max(0, chunk.usage.completion_tokens!)
      reply.estimated = false
    }
    const delta = chunk.choices?.[0]?.delta
    if (delta?.content) {
      reply.text += delta.content
      opts.onDelta(delta.content)
    }
    for (const tc of delta?.tool_calls ?? []) {
      const cur = reply.toolCalls[tc.index] ??= { id: '', type: 'function', function: { name: '', arguments: '' } }
      if (tc.id) cur.id = tc.id
      if (tc.function?.name) cur.function.name += tc.function.name
      if (tc.function?.arguments) cur.function.arguments += tc.function.arguments
    }
  }
  try {
    for await (const part of res.body as unknown as AsyncIterable<Uint8Array>) {
      buffer += decoder.decode(part, { stream: true })
      let nl: number
      while ((nl = buffer.indexOf('\n')) >= 0) {
        handle(buffer.slice(0, nl).replace(/\r$/, ''))
        buffer = buffer.slice(nl + 1)
      }
    }
    handle(buffer)
  }
  catch {
    const partial = reply.estimated
      ? { tokensIn: Math.ceil(JSON.stringify(body).length / 4), tokensOut: Math.ceil((reply.text.length + JSON.stringify(reply.toolCalls).length) / 4) }
      : { tokensIn: reply.tokensIn, tokensOut: reply.tokensOut }
    throw new ProviderError(opts.signal.aborted ? 'assistant_timeout' : 'assistant_provider_error', opts.signal.aborted ? 'timeout' : 'stream', partial)
  }
  reply.toolCalls = reply.toolCalls.filter(Boolean).map((t, i) => ({ ...t, id: t.id || `call_${i}` }))
  if (reply.estimated) {
    reply.tokensIn = Math.ceil(JSON.stringify(body).length / 4)
    reply.tokensOut = Math.ceil((reply.text.length + JSON.stringify(reply.toolCalls).length) / 4)
  }
  return reply
}

/**
 * One call with Structured Outputs (assistant-transcripts 03): no tools, the answer must match `schema` (strict JSON
 * Schema). Returns the parsed object and the tokens used; a refusal, a cut-off answer or invalid JSON is a provider error.
 */
export async function extract(via: ApiVia, messages: ChatMessage[], schema: { name: string, schema: Record<string, unknown> }, signal: AbortSignal) {
  const body = {
    model: via.model, messages, stream: false,
    response_format: { type: 'json_schema', json_schema: { name: schema.name, strict: true, schema: schema.schema } },
    ...(via.isOpenAI ? { store: false } : {}),
  }
  let res: Response
  try { res = await post(via, body, signal) }
  catch (err) {
    if (signal.aborted) throw new ProviderError('assistant_timeout', 'timeout')
    throw new ProviderError('assistant_provider_error', (err as Error).message === 'private_address' || (err as Error).message === 'https_only' ? (err as Error).message : 'network')
  }
  const estimate = { tokensIn: Math.ceil(JSON.stringify(body).length / 4), tokensOut: 0 }
  if (!res.ok) {
    await res.body?.cancel().catch(() => undefined)
    throw new ProviderError('assistant_provider_error', `http_${res.status}`, estimate)
  }
  let json: { choices?: { message?: { content?: string | null, refusal?: string | null }, finish_reason?: string }[], usage?: { prompt_tokens?: number, completion_tokens?: number } }
  try { json = await res.json() as typeof json }
  catch { throw new ProviderError('assistant_provider_error', 'invalid_json', estimate) }
  const choice = json.choices?.[0]
  const content = choice?.message?.content ?? ''
  const usage = Number.isInteger(json.usage?.prompt_tokens) && Number.isInteger(json.usage?.completion_tokens)
    ? { tokensIn: json.usage!.prompt_tokens!, tokensOut: json.usage!.completion_tokens! }
    : { tokensIn: estimate.tokensIn, tokensOut: Math.ceil(content.length / 4) }
  if (choice?.message?.refusal || choice?.finish_reason === 'length' || !content) throw new ProviderError('assistant_provider_error', choice?.message?.refusal ? 'refusal' : 'incomplete', usage)
  try { return { value: JSON.parse(content) as unknown, ...usage } }
  catch { throw new ProviderError('assistant_provider_error', 'invalid_json', usage) }
}
