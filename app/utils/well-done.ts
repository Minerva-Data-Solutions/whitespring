// «Coses ben fetes» (well-done, v0.49.0): what the pages share about cards and private notes.
import type { CardPlace } from '#shared/utils/well-done'
import type { PrivateNote } from '~/composables/usePrivateNotes'
import type { IconName } from './icons'

/** As the API returns it (`WellDoneCard`). */
export interface WellDoneCard {
  id: string, body: string, version: number, createdAt: string
  author: { id: string, name: string }
  recipient: { id: string, name: string } | null
  project: { id: string, name: string } | null
  place: CardPlace | 'pending' | null
  placedAt: string | null
  delivery: 'delivered' | 'hung' | null
  canEdit: boolean, canWithdraw: boolean
}

/** Anything of mine that hangs from the tree or is in the collection. */
export type Keepsake = { id: string, kind: StripKind, createdAt: string } & ({ card: WellDoneCard, note?: undefined } | { note: PrivateNote, card?: undefined })
export const cardKeepsake = (card: WellDoneCard): Keepsake => ({ id: card.id, kind: kindOfCard(card), createdAt: card.createdAt, card })
export const noteKeepsake = (note: PrivateNote): Keepsake => ({ id: note.id, kind: 'private', createdAt: note.createdAt, note })
export const newestFirst = (a: Keepsake, b: Keepsake) => b.createdAt.localeCompare(a.createdAt)

/** What the tree needs to know of one that hangs from it. */
export type HungStrip = { id: string, kind: StripKind, label: string }

/** The card of the day, as `GET /today` says it: the server cannot read a private note, so it only names it. */
export type DailyKeepsake = { card: WellDoneCard, noteId: null } | { card: null, noteId: string }

/** The three papers. Told apart by their icon and shape, not only by colour (well-done 02). */
export type StripKind = 'received' | 'project' | 'private'
export const STRIP_ICONS: Record<StripKind, IconName> = { received: 'heart', project: 'flag', private: 'lock' }
export const kindOfCard = (card: Pick<WellDoneCard, 'recipient'>): StripKind => (card.recipient ? 'received' : 'project')
