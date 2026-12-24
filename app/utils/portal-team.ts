// What the team's portal screen reads (GET /projects/{id}/portal and …/publications) and how it names things.
import { addDays } from '#shared/utils/tz'
import type { IconName } from '~/utils/icons'
import type { AskKind } from '~/utils/portal-asks'

export type PortalKind = 'info' | 'update' | 'version' | 'milestone' | 'contact' | 'ask' | 'link'
export interface PortalDraft {
  kind: PortalKind, id: string, revision: number, title: string, text: string | null, bodyHtml: string | null, previous: string | null
  number: number | null, replaces: number | null, shared: boolean | null
  file: VersionFile | null, askKind: AskKind | null, url: string | null, dueDate: string | null, newerPublished: number | null, nextNumber: number | null
  replacesId: string | null, needsReply: boolean, authorName: string | null, mine: boolean, updatedAt: string
}
/** Whoever is named to the client; `valid: false` = no longer active or in the project, so the portal shows nobody. */
export interface TeamContact { id: string, name: string, valid: boolean }
/** A fixed link as its form needs it; `revision` is the version the server checks. */
export interface LinkDraft { id: string, title: string, url: string, revision: number }
export interface VersionFile { id: string, name: string, type: string, size: number }
/** What withdrawing a published version would leave the client with. */
export interface Withdrawal { seen: number | null, answer: 'approved' | 'changes_requested' | 'pending' | 'none' }
export interface TeamVersion {
  id: string, number: number, note: string | null, url: string | null, approvalRequested: boolean, dueDate: string | null, revision: number
  status: 'draft' | 'published' | 'withdrawn', authorName: string, createdAt: string, publishedAt: string | null, lastRemindedAt: string | null, file: VersionFile | null
  decision: { state: 'pending' | 'approved' | 'changes_requested', decidedAt: string | null, decidedByName: string | null } | null
  newerPublished: number | null, nextNumber: number | null, withdrawal: Withdrawal | null
}
export interface TeamDeliverable { id: string, title: string, description: string | null, archivedAt: string | null, versions: TeamVersion[] }
/** Versions come newest first. */
export const nextNumber = (file?: TeamDeliverable) => (file?.versions[0]?.number ?? 0) + 1
export interface ProjectPortalView {
  eligible: boolean, state: 'not_open' | 'open' | 'paused', version: number
  readers: { name: string, email: string | null }[]
  pending: { email: string | null }[]
  mailConfigured: boolean
  info: { objective: string | null, status: string | null, publishedObjective: string | null }
  contact: { draft: TeamContact | null, published: TeamContact | null }
  contactChoices: { id: string, name: string }[]
  drafts: PortalDraft[]
  ours: TeamTurn[], waiting: WaitingTurn[], done: DoneItem[]
}
export type ThreadType = 'client_request' | 'deliverable'
/** «Ens toca», oldest first. */
export type TeamTurn = { id: string, title: string, by: string, at: string } & (
  | { kind: 'reply', type: ThreadType, gone: string | null }
  | { kind: 'undelivered', type: ThreadType, gone: string | null }
  | { kind: 'changes', number: number, draft: boolean }
  | { kind: 'answer', askId: string, askKind: AskKind, files: number }
  | { kind: 'documents', ids: string[] }
)
/** «Esperem el client». */
export interface WaitingTurn { kind: 'approval' | 'ask', id: string, title: string, deliverableId: string | null, number: number | null, dueDate: string | null, lastRemindedAt: string | null, revision: number }
/** «Ja fet», latest first. */
export type DoneItem = { id: string, title: string, at: string } & (
  | { kind: 'thread', state: 'replied' | 'handled' | 'resolved' | 'discarded' }
  | { kind: 'answer', askId: string, by: string }
  | { kind: 'document', by: string, archived: boolean }
  | { kind: 'file', number: number | null, state: 'approved' | 'shared' | 'withdrawn' | 'archived' | 'empty' }
)
export interface PortalEntry {
  publicationId: string, publishedAt: string, publishedByName: string, kind: PortalKind, id: string
  title: string | null, text: string | null, previous: string | null, number: number | null, shared: boolean | null
  state: 'published' | 'replaced' | 'withdrawn'
  link: { id: string, url: string, version: number } | null
  version: Pick<TeamVersion, 'url' | 'file' | 'approvalRequested' | 'dueDate' | 'revision' | 'withdrawal'> & { deliverableId: string } | null
}

/** Publications come a page at a time; `nextCursor` reads the older ones. */
export interface PortalHistory { items: PortalEntry[], nextCursor: string | null }

export const PORTAL_KIND_ICONS: Record<PortalKind, IconName> = { info: 'chat', update: 'bell', version: 'upload', milestone: 'check', contact: 'user', ask: 'inbox', link: 'link' }

/** Drafts with a form of their own; the rest are changed where they live. */
export const EDITABLE: PortalKind[] = ['info', 'update', 'version', 'ask', 'link']

/** The days a team member picks an answer by with one press: one, two and three weeks on. */
export const inWeeks = (today: string) => [1, 2, 3].map(weeks => ({ weeks, date: addDays(today, weeks * 7) }))

export const listNames = (names: string[]) => new Intl.ListFormat('ca', { type: 'conjunction' }).format(names)

/** What the team is told before taking a published version back (B11). */
export function withdrawalText(t: (key: string, named?: Record<string, unknown>) => string, number: number, left: Withdrawal) {
  const effect = left.seen === null ? t('portalTeam.withdrawal.gone')
    : left.seen > number ? t('portalTeam.withdrawal.older', { n: number, m: left.seen })
      : t(`portalTeam.withdrawal.${left.answer}`, { n: left.seen })
  return `${effect} ${t('portalTeam.withdrawal.kept')} ${t('portalTeam.noMailSent')}`
}
