// Who a reply of the team in a client thread can reach at the moment it is written (client-portal B32, `comment_deliveries`).
import type { Tx } from '../../database'
import { commentDeliveries } from '../../database/schema'
import { portalRecipients } from './readers'

/**
 * No project (the client does not see where it was written) or a paused portal: saved, not delivered. Returns who it
 * was delivered to.
 */
export async function recordDelivery(tx: Tx, commentId: string, projectId: string | undefined) {
  const readerIds = projectId ? (await portalRecipients(tx, projectId)).map(r => r.id) : []
  await tx.insert(commentDeliveries).values({ commentId, readerIds, deliveredAt: readerIds.length ? new Date() : null })
  return readerIds
}
