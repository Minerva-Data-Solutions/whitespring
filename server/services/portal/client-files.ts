// Recording a file a client brought: on its own, attached to a request, or as part of a response to an ask.
import type { Tx } from '../../database'
import { clientDocuments, files } from '../../database/schema'
import type { Actor } from '../access/actor'
import { audit } from '../audit'
import { reserveQuota } from '../client-quota'
import type { StoredFile } from '../files'

interface Destination { projectId: string, clientAccountId: string, requestId?: string | null, askAnswerId?: string }

/** Inside the caller's transaction: within the account's quota, the document, its file and the audit entry. */
export async function recordClientFile(tx: Tx, actor: Actor, to: Destination, stored: StoredFile) {
  await reserveQuota(tx, to.clientAccountId, stored.sizeBytes)
  const [d] = await tx.insert(clientDocuments).values({ projectId: to.projectId, requestId: to.requestId ?? null, askAnswerId: to.askAnswerId ?? null, uploadedBy: actor.userId })
    .returning({ id: clientDocuments.id, createdAt: clientDocuments.createdAt })
  await tx.insert(files).values({ ...stored, ownerType: 'client_document', ownerId: d!.id, createdBy: actor.userId, clientAccountId: to.clientAccountId })
  await audit(tx, actor, 'client_document.upload', 'client_document', d!.id, { projectId: to.projectId, requestId: to.requestId ?? null, type: stored.mimeType, size: stored.sizeBytes, scan: stored.scanStatus })
  return d!
}
