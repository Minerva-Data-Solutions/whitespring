// Asks to the client (v0.48.0, client-portal B14–B17): what both sides of the screen read and how they name a kind.
import type { IconName } from '~/utils/icons'

export type AskKind = 'files' | 'photos' | 'text' | 'answer'
export const ASK_KINDS: AskKind[] = ['files', 'photos', 'text', 'answer']
export const ASK_ICONS: Record<AskKind, IconName> = { files: 'upload', photos: 'image', text: 'edit', answer: 'help' }
export const ASK_TONES: Record<AskKind, string> = { files: 'bg-(--tone-sand)', photos: 'bg-(--tone-teal)', text: 'bg-(--tone-lilac)', answer: 'bg-(--tone-sky)' }
export const takesFiles = (kind: AskKind) => kind === 'files' || kind === 'photos'

export interface SentFile { name: string, type: string, size: number }
/** GET /projects/{id}/asks (team). */
export interface TeamAsk {
  id: string, kind: AskKind, title: string, detail: string | null, dueDate: string | null, version: number, authorName: string
  state: 'draft' | 'waiting' | 'answered' | 'reviewed' | 'withdrawn', lastRemindedAt: string | null
  answer: { id: string, body: string | null, sentByName: string, sentAt: string, reviewedByName: string | null, files: (SentFile & { documentId: string, fileId: string })[] } | null
}
export type PortalFile = SentFile & { id: string, createdAt: string }
/** GET /portal/projects/{id}/asks (client). */
export interface PortalAsk {
  id: string, kind: AskKind, title: string, detail: string | null, dueDate: string | null
  state: 'waiting' | 'sent' | 'reviewed', canAnswer: boolean
  draft: { id: string, body: string | null, files: PortalFile[] } | null
  answer: { id: string, body: string | null, sentByName: string, sentAt: string, mine: boolean, canWithdraw: boolean, files: PortalFile[] } | null
}

/** A picture small enough to be shown on screen (`?view=1`). */
export const previewable = (f: { type: string, size: number }) => f.type.startsWith('image/') && f.size <= 10 * 1024 * 1024
