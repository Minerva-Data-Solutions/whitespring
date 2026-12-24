// Once a project has been in front of its client, or holds something of theirs, it stays that client's: with another
// account on it, the new one would read what the first one sent and was told.
import { sql } from 'drizzle-orm'
import type { DbOrTx } from '../../database'
import { clientAskAnswers, clientAsks, clientDocuments, clientRequests, comments, deliverables, portalPublications, projects } from '../../database/schema'

export async function hasClientHistory(db: DbOrTx, projectId: string) {
  const { rows } = await db.execute<{ held: boolean }>(sql`select (
    exists (select 1 from ${projects} where ${projects.id} = ${projectId} and (${projects.portalEnabled} or ${projects.portalOpenedAt} is not null))
    or exists (select 1 from ${portalPublications} where ${portalPublications.projectId} = ${projectId})
    or exists (select 1 from ${clientRequests} where ${clientRequests.projectId} = ${projectId})
    or exists (select 1 from ${clientDocuments} where ${clientDocuments.projectId} = ${projectId})
    or exists (select 1 from ${clientAskAnswers} inner join ${clientAsks} on ${clientAsks.id} = ${clientAskAnswers.askId} where ${clientAsks.projectId} = ${projectId})
    or exists (select 1 from ${comments} inner join ${deliverables} on ${deliverables.id} = ${comments.resourceId}
      where ${comments.resourceType} = 'deliverable' and ${comments.audience} = 'client' and ${deliverables.projectId} = ${projectId})
  ) as held`)
  return rows[0]!.held
}
