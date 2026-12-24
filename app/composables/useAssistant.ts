// The assistant (assistant-modal): a quick bar (Ctrl/⌘ + J — a new conversation each time, kept in the history) and a
// large modal (the header button) with the conversations on the side. Both are the same dialog, so «Open the
// conversation» widens the quick bar without closing anything. The page it was opened on goes as context: a project,
// client, goal, or the task sheet open over the page.
export type AssistantContextType = 'project' | 'client' | 'task' | 'goal'
export interface AssistantContext { type: AssistantContextType, id: string }
export type AssistantMode = 'closed' | 'quick' | 'full'

export function useAssistant() {
  const mode = useState<AssistantMode>('assistant-mode', () => 'closed')
  const threadId = useState<string | null>('assistant-thread', () => null)
  const route = useRoute()
  const pageContext = computed<AssistantContext | null>(() => {
    if (typeof route.query.task === 'string' && route.query.task) return { type: 'task', id: route.query.task }
    const m = /^\/(projects|clients|goals)\/([0-9a-f-]{36})(?:\/|$)/.exec(route.path)
    if (!m) return null
    return { type: m[1] === 'projects' ? 'project' : m[1] === 'clients' ? 'client' : 'goal', id: m[2]! }
  })
  const open = computed(() => mode.value !== 'closed')
  /** The quick bar always starts a new conversation: the thread is created with the first message. */
  const quick = () => { threadId.value = null; mode.value = 'quick' }
  const full = () => { mode.value = 'full' }
  const close = () => { mode.value = 'closed' }
  /** Words a button elsewhere puts in the box of a new conversation; the person reads them and sends them. */
  const prompt = useState<string>('assistant-prompt', () => '')
  const ask = (text: string) => { quick(); prompt.value = text }
  return {
    mode, open, threadId, pageContext, quick, full, close, prompt, ask,
    /** Ctrl/⌘ + J: the quick bar, or close whatever is open. */
    toggleQuick: () => { if (open.value) close(); else quick() },
    /** The header button: the large modal with the conversation there was, or close it. */
    toggleFull: () => { if (mode.value === 'full') close(); else full() },
  }
}

export interface AssistantMessage {
  id: string, seq: number, role: 'user' | 'assistant' | 'tool', kind: 'text' | 'transcript', content: string, html: string | null,
  tool: { name: string, callId: string, status: string, resource: { type: string, id: string } | null } | null, createdAt: string
}
export interface AssistantAction {
  id: string, messageId: string | null, toolCallId: string, operation: string, args: Record<string, unknown>, kind: 'destructive' | 'approval',
  proposalId: string | null, status: 'pending' | 'executing' | 'confirmed' | 'rejected' | 'expired' | 'failed', result: unknown, decidedAt: string | null, expiresAt: string, labels?: Record<string, string>, proposalVersion?: number | null
}
export interface AssistantThread {
  id: string, title: string, via: 'api' | 'codex', context: (AssistantContext & { label: string }) | null, toolsets: string[], archived: boolean,
  lastActivityAt: string, createdAt: string, version: number, messages: AssistantMessage[], actions: AssistantAction[], changeSets: import('~/components/AssistantChangeSet.vue').ChangeSet[]
}
export interface AssistantThreadItem { id: string, title: string, via: 'api' | 'codex', context: AssistantContext | null, archived: boolean, lastActivityAt: string, version: number }
export interface AssistantStatus {
  enabled: boolean
  vias: { via: 'api' | 'codex', provider: string, baseUrl: string | null, model: string | null, connected: boolean }[]
  noticeAccepted: boolean
  usage: { month: string, unit: 'cost' | 'tokens', currency: string | null, used: string | null, limit: string | null, personUsed: string | null, personLimit: string | null }
}

/**
 * Send a message and read the streamed answer (server-sent events over a POST). Each event reaches `on`; the promise
 * ends with the stream. Refusals before the stream opens come back as an error with the API's code.
 */
export async function streamAssistant(threadId: string, body: { text: string, context?: AssistantContext | null }, key: string, on: (event: string, data: any) => void) {
  const res = await fetch(`/api/v1/assistant/threads/${threadId}/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'accept': 'text/event-stream', 'idempotency-key': key },
    body: JSON.stringify(body),
  })
  if (!res.ok || !res.body) {
    const json = await res.json().catch(() => null) as { data?: { code?: string } } | null
    throw Object.assign(new Error('assistant'), { data: { data: { code: json?.data?.code ?? 'generic' } }, statusCode: res.status })
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let end: number
    while ((end = buffer.indexOf('\n\n')) >= 0) {
      const block = buffer.slice(0, end)
      buffer = buffer.slice(end + 2)
      let event = 'message'
      let data = ''
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim()
        else if (line.startsWith('data:')) data += line.slice(5).trim()
      }
      if (!data) continue
      try { on(event, JSON.parse(data)) }
      catch { /* a malformed event is skipped */ }
    }
  }
}
