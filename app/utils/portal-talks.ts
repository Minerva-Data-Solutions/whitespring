// What the client's conversations and files screens read and send (v0.48.0, client-portal OR-5).

/** GET /portal/projects/{id}/conversations. */
export interface PortalTalk {
  type: 'client_request' | 'deliverable', id: string, title: string, status: 'new' | 'in_progress' | 'resolved' | 'discarded' | null
  at: string, excerpt: string, last: { name: string, fromTeam: boolean, mine: boolean }, unread: number
  /** Of a file: an answer without words, newer than its latest message. */
  decision?: { state: 'approved' | 'changes_requested', versionNumber: number, withdrawn: boolean } | null
}
/** One entry of a thread: a message, or a decision on a version (with its comment, if it has one). */
export interface PortalMessage {
  id: string, authorName: string, fromTeam: boolean, mine: boolean, bodyHtml: string, createdAt: string
  versionNumber?: number | null, decision?: { state: 'approved' | 'changes_requested', replaced: boolean, withdrawn: boolean } | null
}
export const talkKey = (c: { type: string, id: string }) => `${c.type}:${c.id}`

// The limits of what a client sends; the server is who checks them.
export const UPLOAD_ACCEPT = '.pdf,.png,.jpg,.jpeg,.gif,.webp,.docx,.xlsx,.pptx,.odt,.ods,.odp,.txt,.md,.csv'
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024

/** Uploads one by one, so limits are met in order. Returns what did not arrive, each with why. */
export async function sendDocuments(projectId: string, files: File[], requestId?: string) {
  const failed: { file: File, error: unknown }[] = []
  for (const file of files) {
    const body = new FormData()
    body.append('file', file)
    try { await $fetch<unknown>(`/api/v1/portal/projects/${projectId}/documents` as string, { method: 'POST', query: requestId ? { requestId } : {}, body }) }
    catch (error) { failed.push({ file, error }) }
  }
  return failed
}
