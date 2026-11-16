// What is waiting for this person, as counts: the same lists the pages show, counted on the server so that no screen
// (or agent) has to fetch three lists to draw three numbers. Visibility is whatever each list already enforces.
import type { Actor } from './access/actor'
import { listThreads } from './agent-threads'
import { listRequests } from './client-requests'
import { listProposals } from './proposals'

/** Each count stops here: a navigation badge reads «99+» long before, and nobody needs the exact figure beyond it. */
export const ATTENTION_CAP = 200

export async function attention(actor: Actor) {
  const [requests, proposals, threads] = await Promise.all([
    listRequests(actor, { status: ['new'], limit: ATTENTION_CAP }),
    listProposals(actor, { mine: 'to_approve', limit: ATTENTION_CAP }),
    listThreads(actor, { limit: ATTENTION_CAP }),
  ])
  return {
    /** New client requests in projects this person sees. */
    requests: requests.length,
    /** Pending proposals from others (or from this person's assistants) that wait for a decision. */
    proposals: proposals.length,
    /** Conversations with messages this person has not read. */
    conversations: threads.filter(t => t.unread > 0).length,
  }
}
