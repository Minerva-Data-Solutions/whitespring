// Emails to client users when something is published for them (us-diari 06). Only what the portal already shows:
// the project name and the published title, never internal content. Queued in the publish transaction (outbox), so
// a withdrawn-before-commit publication sends nothing; without SMTP nothing is queued.
import { and, eq, isNull, or, sql } from 'drizzle-orm'
import type { DbOrTx } from '../database'
import { clientAccess, clientProjectAccess, projects, user, workAreas } from '../database/schema'
import { enqueueMail } from './mail'

const appUrl = () => (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')

/** Active client users who can see this project in the portal right now (same rule as the portal). */
export async function portalRecipients(db: DbOrTx, projectId: string) {
  return db.selectDistinct({ email: user.email }).from(clientAccess)
    .innerJoin(user, eq(user.id, clientAccess.userId))
    .innerJoin(projects, eq(projects.clientId, clientAccess.clientAccountId))
    .innerJoin(workAreas, eq(workAreas.id, projects.areaId))
    .where(and(
      eq(projects.id, projectId), eq(projects.portalEnabled, true), eq(workAreas.kind, 'business'),
      isNull(clientAccess.revokedAt), sql`coalesce(${user.banned}, false) = false`, eq(user.role, 'client'),
      or(eq(clientAccess.allProjects, true), sql`exists (select 1 from ${clientProjectAccess} where ${clientProjectAccess.clientAccessId} = ${clientAccess.id} and ${clientProjectAccess.projectId} = ${projectId})`),
    ))
}

export async function mailClientsOnPublish(db: DbOrTx, projectId: string, what: { kind: 'update' | 'version', title: string }) {
  const [p] = await db.select({ name: projects.name }).from(projects).where(eq(projects.id, projectId))
  if (!p) return 0
  let n = 0
  for (const r of await portalRecipients(db, projectId)) {
    if (await enqueueMail(db, what.kind === 'update' ? 'clientUpdate' : 'clientVersion', r.email, { project: p.name, title: what.title, link: `${appUrl()}/portal/projects/${projectId}` })) n++
  }
  return n
}
