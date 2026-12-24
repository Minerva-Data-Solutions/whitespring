// What a client has actually sent. Files of a response to an ask stay the uploader's own until the group is sent: every
// list, count and download that is not the uploader's composer filters with these.
import { and, isNotNull, isNull, sql, type AnyColumn, type SQL } from 'drizzle-orm'
import { clientAskAnswers, clientDocuments, user } from '../../database/schema'

/** A response the other side can see: sent and not taken back. */
export const isSent = and(isNotNull(clientAskAnswers.submittedAt), isNull(clientAskAnswers.withdrawnAt))!

/** A `client_documents` row that is a loose upload or part of a sent response. */
export const sentDocument = () => sql`(${clientDocuments.askAnswerId} is null or exists (select 1 from ${clientAskAnswers}
  where ${clientAskAnswers.id} = ${clientDocuments.askAnswerId} and ${clientAskAnswers.submittedAt} is not null))`

/**
 * A `client_documents` row its sender took back, alone or with the whole response. It never returns to the client's
 * side and the team can neither restore nor review it.
 */
export const takenBack = (): SQL<boolean> => sql<boolean>`(
  exists (select 1 from ${clientAskAnswers} where ${clientAskAnswers.id} = ${clientDocuments.askAnswerId} and ${clientAskAnswers.withdrawnAt} is not null)
  or exists (select 1 from ${user} where ${user.id} = ${clientDocuments.archivedBy} and ${user.role} = 'client'))`

/** The team has looked at this response or at one of its files, so the client can no longer take it back (B16). */
export const answerLooked = (answerId: AnyColumn | string): SQL<boolean> => sql<boolean>`(
  exists (select 1 from client_ask_answers a where a.id = ${answerId} and a.reviewed_at is not null)
  or exists (select 1 from client_documents d where d.ask_answer_id = ${answerId} and d.review_status = 'reviewed'))`
