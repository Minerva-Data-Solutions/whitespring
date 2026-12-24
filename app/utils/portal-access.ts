// What the access screens read (GET /clients/{id}/access and /clients/{id}/portal) and how they say who sees what.
import type { PortalKind } from '~/utils/portal-team'
import type { AskKind } from '~/utils/portal-asks'
import { listNames } from '~/utils/portal-team'

export interface ProjectRef { id: string, name: string }
export interface ClientPerson { userId: string, name: string, email: string, allProjects: boolean, projects: ProjectRef[], revokedAt: string | null }
export interface ClientInvite { id: string, email: string | null, allProjects: boolean, projectCount: number | null, projectIds: string[] | null, expiresAt: string }
export interface ClientAccessData { users: ClientPerson[], invitations: ClientInvite[] }

export interface ClientPortalProject extends ProjectRef {
  status: string, closed: boolean, state: 'not_open' | 'open' | 'paused', ownerName: string | null, readers: string[], pending: number, drafts: number
  ours: number, firstOurs: { kind: 'reply' | 'undelivered' | 'changes' | 'answer' | 'documents' | PortalKind | AskKind, title: string, by: string } | null
  waiting: number, firstWaiting: { kind: 'approval' | 'ask', title: string, dueDate: string | null } | null
  milestones: boolean[], currentMilestone: string | null
}
export interface ClientPortalData { name: string, projects: ClientPortalProject[] }

/** What an access or an invitation is about to cover; `all: null` while nothing has been chosen. */
export interface Scope { all: boolean | null, ids: string[] }
export const scopeChosen = (s: Scope) => s.all === true || (s.all === false && s.ids.length > 0)
export const scopeBody = (s: Scope) => ({ allProjects: !!s.all, ...(s.all ? {} : { projectIds: s.ids }) })

export const covers = (who: ClientPerson, projectId: string) => who.allProjects || who.projects.some(p => p.id === projectId)
export const inviteCovers = (i: ClientInvite, projectId: string) => i.allProjects || !!i.projectIds?.includes(projectId)

/** «Tots els projectes» or «Només X i Y»; someone may only see projects the reader cannot. */
export function scopeText(t: (key: string, named?: Record<string, unknown>) => string, all: boolean, names: string[]) {
  if (all) return t('portalAccess.all')
  return names.length ? t('portalAccess.only', { names: listNames(names) }) : t('portalAccess.onlyHidden')
}
