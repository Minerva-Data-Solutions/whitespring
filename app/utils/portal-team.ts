// What the team's portal screen reads (GET /projects/{id}/portal and …/publications) and how it names things.
import type { IconName } from '~/utils/icons'

export type PortalKind = 'info' | 'update' | 'version' | 'milestone' | 'contact'
export interface PortalDraft {
  kind: PortalKind, id: string, revision: number, title: string, text: string | null, previous: string | null
  number: number | null, replaces: number | null, shared: boolean | null
  file: { id: string, name: string, type: string, size: number } | null
  needsReply: boolean, authorName: string | null, mine: boolean, updatedAt: string
}
export interface ProjectPortalView {
  eligible: boolean, state: 'not_open' | 'open' | 'paused', version: number
  readers: { name: string, email: string | null }[]
  pending: { email: string | null }[]
  mailConfigured: boolean
  info: { objective: string | null, status: string | null, publishedObjective: string | null }
  drafts: PortalDraft[]
}
export interface PortalEntry {
  publicationId: string, publishedAt: string, publishedByName: string, kind: PortalKind, id: string
  title: string | null, text: string | null, previous: string | null, number: number | null, shared: boolean | null
  state: 'published' | 'replaced' | 'withdrawn'
}

export const PORTAL_KIND_ICONS: Record<PortalKind, IconName> = { info: 'chat', update: 'bell', version: 'upload', milestone: 'check', contact: 'user' }

export const listNames = (names: string[]) => new Intl.ListFormat('ca', { type: 'conjunction' }).format(names)
