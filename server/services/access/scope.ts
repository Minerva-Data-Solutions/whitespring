// Single owner of "what can this actor see". Every list, search, summary and export filters through these.
import { sql, type SQL, type SQLWrapper } from 'drizzle-orm'
import { projectMembers, projects, tasks, workAreaMembers, workAreas } from '../../database/schema'
import type { Actor } from './actor'

/** Areas whose CONTENT the actor sees: own personal area, business areas open to all, or business areas they belong to. Admin is not special. */
export function visibleAreaIds(actor: Actor): SQL {
  // Client users never see internal content; the portal has its own projections (services/portal).
  if (actor.role === 'client') return sql`select ${workAreas.id} from ${workAreas} where false`
  return areasSeenBy(actor.userId)
}

/** `userId`: of someone of the team, as a value or as the column a set query goes over. */
function areasSeenBy(userId: string | SQLWrapper): SQL {
  return sql`select ${workAreas.id} from ${workAreas} where
    (${workAreas.kind} = 'personal' and ${workAreas.ownerUserId} = ${userId})
    or (${workAreas.kind} = 'business' and (${workAreas.visibility} = 'all_internal'
      or exists (select 1 from ${workAreaMembers} where ${workAreaMembers.areaId} = ${workAreas.id} and ${workAreaMembers.userId} = ${userId})))`
}

/**
 * Condition on `projects`: in a visible area, or the actor is an explicit participant of a project in a BUSINESS area.
 * Participation never opens a personal area, even if stale rows survive a move.
 */
export function projectVisible(actor: Actor): SQL {
  if (actor.role === 'client') return sql`false`
  return projectSeenBy(actor.userId)
}

export function projectSeenBy(userId: string | SQLWrapper): SQL {
  return sql`(${projects.areaId} in (${areasSeenBy(userId)})
    or (exists (select 1 from ${projectMembers} where ${projectMembers.projectId} = ${projects.id} and ${projectMembers.userId} = ${userId})
      and exists (select 1 from ${workAreas} where ${workAreas.id} = ${projects.areaId} and ${workAreas.kind} = 'business')))`
}

export function visibleProjectIds(actor: Actor): SQL {
  return sql`select ${projects.id} from ${projects} where ${projectVisible(actor)}`
}

/**
 * Task id and labels for a row pointing at `taskId`, all redacted (null) when the actor can no longer see that task.
 * Callers must join `tasks` and `projects`.
 */
export function taskLabels(actor: Actor, taskId: SQLWrapper) {
  const visible = sql`${taskId} in (${visibleTaskIds(actor)})`
  return {
    taskId: sql<string | null>`case when ${visible} then ${taskId} end`,
    taskTitle: sql<string | null>`case when ${visible} then ${tasks.title} end`,
    projectId: sql<string | null>`case when ${visible} then ${tasks.projectId} end`,
    projectName: sql<string | null>`case when ${visible} then ${projects.name} end`,
  }
}

export function visibleTaskIds(actor: Actor): SQL {
  return sql`select ${tasks.id} from ${tasks} where ${tasks.projectId} in (${visibleProjectIds(actor)})`
}
