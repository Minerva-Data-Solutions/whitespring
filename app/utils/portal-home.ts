// What the client's home reads (v0.48.0, client-portal OR-4): GET /portal/home, one project and its news.
import type { PortalAsk } from './portal-asks'

export interface PathStep { id: string, title: string, dueDate: string | null, done: boolean }
export type Waiting =
  | { type: 'ask', projectId: string, ask: PortalAsk }
  | { type: 'version', projectId: string, deliverableId: string, versionId: string, title: string, number: number, dueDate: string | null, url: string | null, view: 'image' | 'pdf' | null }
export interface HomeProject {
  id: string, name: string, objective: string | null, closed: boolean, milestones: PathStep[], currentMilestoneId: string | null
  preparing: { deliverableId: string, title: string, number: number }[]
}
export interface PortalHome { waiting: Waiting[], projects: HomeProject[] }
export interface ProjectHome {
  id: string, name: string, objective: string | null, publishedAt: string | null, closed: boolean, milestones: PathStep[], currentMilestoneId: string | null
  contact: { name: string } | null, contactEmail: string | null, links: { id: string, title: string, url: string }[]
}
export type NewsItem = { id: string, title: string | null, bodyHtml: string | null, publishedAt: string } & (
  | { kind: 'update' }
  | { kind: 'version', deliverableId: string, number: number, latest: boolean }
)
/** GET /portal/projects/{id}/deliverables, as far as the cards of the files need it. */
export interface SharedFile {
  id: string, title: string
  versions: { id: string, number: number, publishedAt: string, url: string | null, view: 'image' | 'pdf' | null, file: { name: string } | null, approvalRequested: boolean, canDecide: boolean, decision: { state: 'pending' | 'approved' | 'changes_requested' } }[]
}
