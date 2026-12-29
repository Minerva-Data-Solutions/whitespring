// The cards of «Coses ben fetes» (well-done 01, 03). A card for someone is between its author and that person until
// they hang it; a card about a project, whoever sees the project now. Nobody else learns that one exists, admin included.
import { and, desc, eq, gte, inArray, isNotNull, isNull, lt, or, sql, type SQL } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { CardBox, CardPlace } from '../../../shared/utils/well-done'
import { getDb, type DbOrTx, type Tx } from '../../database'
import { notifications, projects, user, wellDoneCards as cards, wellDoneHangs as hangs } from '../../database/schema'
import { activePeople, requireTeamPerson, type Actor } from '../access/actor'
import { projectSeenBy, projectVisible } from '../access/scope'
import { audit } from '../audit'
import { fail, notFound } from '../errors'
import { onceByKey } from '../idempotency'
import { doneBy, notify } from '../notifications'
import { requireVisibleProject } from '../projects'
import { inTurn } from './turn'

export type CardInput = { body: string, recipientId?: string | null, projectId?: string | null }
/** `after`: the last card already read; the page starts with the next one. */
type CardPage = { after?: string, limit?: number }
export type CardFilter = CardPage & { box: CardBox }

const PAGE = 50
const author = alias(user, 'card_author')
const recipient = alias(user, 'card_recipient')
/** What the reader did with the card. */
const own = alias(hangs, 'own_hang')

/**
 * On the tree of someone who shares it: hiding a tree hides what hangs from it everywhere, also on a project's page.
 * `offset 0`: PostgreSQL looks up each card, instead of reading what the whole company has hung every time.
 */
const isHung = sql`exists (select 1 from ${hangs} join ${user} on ${user.id} = ${hangs.userId} where ${hangs.cardId} = ${cards.id} and ${hangs.shared} and ${user.shareWorkTree} offset 0)`

/** What anyone else may see of it: what was hung, or was never for anyone in particular, of a project they see now. */
const isOpenTo = (actor: Actor) => and(
  or(isNull(cards.recipientId), isHung),
  or(isNull(cards.projectId), projectVisible(actor)),
)!
/** One about a project alone belongs to the project: its author stops reading it too when they stop seeing the project. */
const isVisibleTo = (actor: Actor) => and(isNull(cards.withdrawnAt), or(
  and(eq(cards.authorId, actor.userId), isNotNull(cards.recipientId)),
  and(eq(cards.recipientId, actor.userId), isNull(cards.discardedAt)),
  isOpenTo(actor),
))!

const selectCards = (db: DbOrTx, actor: Actor) => db.select({
  id: cards.id, body: cards.body, version: cards.version, createdAt: cards.createdAt, takenAt: cards.takenAt,
  authorId: author.id, authorName: author.name, recipientId: recipient.id, recipientName: recipient.name,
  // The project's name only while the reader sees it: who received a card keeps it when they leave the project.
  projectId: sql<string | null>`case when ${projectVisible(actor)} then ${projects.id} end`,
  projectName: sql<string | null>`case when ${projectVisible(actor)} then ${projects.name} end`,
  isHung: sql<boolean>`${isHung}`, ownShared: own.shared, ownSince: own.createdAt, ownPlacedAt: own.updatedAt, ownShownOn: own.shownOn,
}).from(cards)
  .innerJoin(author, eq(author.id, cards.authorId))
  .leftJoin(recipient, eq(recipient.id, cards.recipientId))
  .leftJoin(projects, eq(projects.id, cards.projectId))
  .leftJoin(own, and(eq(own.cardId, cards.id), eq(own.userId, actor.userId)))
  .$dynamic()

type Row = Awaited<ReturnType<ReturnType<typeof selectCards>['execute']>>[number]

/** `isShared`: null when this person has not taken it. */
function placeOf(isShared: boolean | null, isWaiting: boolean): CardPlace | 'pending' {
  if (isShared !== null) return isShared ? 'tree' : 'mine'
  return isWaiting ? 'pending' : 'none'
}

function viewCard(actor: Actor, row: Row) {
  const isAuthor = row.authorId === actor.userId, isRecipient = row.recipientId === actor.userId
  return {
    id: row.id, body: row.body, version: row.version, createdAt: row.createdAt,
    author: { id: row.authorId, name: row.authorName },
    recipient: row.recipientId ? { id: row.recipientId, name: row.recipientName! } : null,
    project: row.projectId ? { id: row.projectId, name: row.projectName! } : null,
    place: row.recipientId && !isRecipient ? null : placeOf(row.ownShared, isRecipient),
    placedAt: row.ownPlacedAt,
    // The author learns that it was hung, never that it was put away or discarded.
    delivery: isAuthor && row.recipientId ? (row.isHung ? 'hung' as const : 'delivered' as const) : null,
    canEdit: isAuthor && !row.takenAt,
    canWithdraw: isAuthor && (!row.recipientId || !row.takenAt),
  }
}
export type Card = ReturnType<typeof viewCard>

const readCard = async (db: DbOrTx, actor: Actor, id: string) => (await selectCards(db, actor).where(and(eq(cards.id, id), isVisibleTo(actor))))[0]

const newest = [desc(cards.createdAt), desc(cards.id)]
async function listCards(actor: Actor, where: SQL | undefined, { after, limit = PAGE }: CardPage = {}) {
  // Whoever cannot read the last card learns nothing from where it was.
  if (after && !await readCard(getDb(), actor, after)) fail(400, 'invalid_cursor')
  const last = alias(cards, 'last_read')
  const isNext = after && sql`(${cards.createdAt}, ${cards.id}) < (select ${last.createdAt}, ${last.id} from ${cards} ${sql.identifier('last_read')} where ${last.id} = ${after})`
  const rows = await selectCards(getDb(), actor).where(and(isVisibleTo(actor), where, isNext || undefined)).orderBy(...newest).limit(limit)
  return rows.map(row => viewCard(actor, row))
}

/** `pending`: waiting for me to read; `collection`: the ones I have; `written`: the ones I wrote. */
export async function listMyCards(actor: Actor, { box, ...page }: CardFilter) {
  requireTeamPerson(actor)
  const boxes: Record<CardBox, SQL | undefined> = {
    pending: and(eq(cards.recipientId, actor.userId), isNull(own.cardId)),
    collection: isNotNull(own.cardId),
    written: eq(cards.authorId, actor.userId),
  }
  return listCards(actor, boxes[box], page)
}

/** Sent to me since then, all of them, whatever I did with them but discarding them. */
export async function listReceivedSince(actor: Actor, since: Date) {
  const rows = await selectCards(getDb(), actor)
    .where(and(isVisibleTo(actor), eq(cards.recipientId, actor.userId), gte(cards.createdAt, since))).orderBy(...newest)
  return rows.map(row => viewCard(actor, row))
}

/** Of the cards I have had since before `keptBefore`, the one whose turn it is. */
export async function nextCardToShow(db: DbOrTx, actor: Actor, today: string, keptBefore: Date) {
  const [row] = await selectCards(db, actor).where(and(isVisibleTo(actor), lt(own.createdAt, keptBefore)))
    .orderBy(...inTurn(own, today), own.cardId).limit(1)
  return row ? { card: viewCard(actor, row), shownOn: row.ownShownOn, since: row.ownSince! } : null
}
export const markCardShown = (tx: Tx, actor: Actor, id: string, today: string) => tx.update(hangs).set({ shownOn: today }).where(and(eq(hangs.cardId, id), eq(hangs.userId, actor.userId)))

/** What a project's page shows: the cards about it that are open to whoever sees it. */
export async function listProjectCards(actor: Actor, projectId: string, page: CardPage = {}) {
  requireTeamPerson(actor)
  await requireVisibleProject(actor, projectId)
  return listCards(actor, and(eq(cards.projectId, projectId), isOpenTo(actor)), page)
}

/** What hangs from someone's tree for this reader; nothing when they do not share their tree with the team. */
export async function listTreeCards(actor: Actor, userId: string, page: CardPage = {}) {
  requireTeamPerson(actor)
  const [owner] = await getDb().select({ shares: user.shareWorkTree }).from(user).where(and(eq(user.id, userId), activePeople()))
  if (!owner) return notFound()
  const isMine = userId === actor.userId
  if (!owner.shares && !isMine) return []
  const hungByOwner = getDb().select({ id: hangs.cardId }).from(hangs).where(and(eq(hangs.userId, userId), eq(hangs.shared, true)))
  return listCards(actor, and(inArray(cards.id, hungByOwner), isMine ? undefined : isOpenTo(actor)), page)
}

export async function getCard(actor: Actor, id: string, db: DbOrTx = getDb()) {
  requireTeamPerson(actor)
  const row = await readCard(db, actor, id)
  return row ? viewCard(actor, row) : notFound()
}

/** Someone of the team other than the author, who also sees the project it is about. */
async function requireRecipient(db: DbOrTx, actor: Actor, recipientId: string, projectId?: string | null) {
  const [found] = await db.select({ id: user.id }).from(user).where(and(eq(user.id, recipientId), activePeople()))
  if (!found || recipientId === actor.userId) fail(400, 'invalid_recipient')
  if (!projectId) return
  const [seen] = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.id, projectId), projectSeenBy(recipientId)))
  if (!seen) fail(400, 'invalid_recipient')
}

export async function createCard(actor: Actor, input: CardInput, key?: string) {
  requireTeamPerson(actor)
  const { recipientId = null, projectId = null } = input
  const id = await onceByKey(actor.userId, key, 'well-done.create', async (tx) => {
    if (projectId) await requireVisibleProject(actor, projectId, tx)
    if (recipientId) await requireRecipient(tx, actor, recipientId, projectId)
    const [card] = await tx.insert(cards).values({ authorId: actor.userId, recipientId, projectId, body: input.body.trim() }).returning({ id: cards.id })
    await audit(tx, actor, 'well_done.create', 'well_done_card', card!.id, { projectId })
    if (recipientId) {
      // Without the project's name: the notice stays when who receives it stops seeing the project.
      await notify(tx, {
        userId: recipientId, kind: 'well_done_received', title: '', resourceType: 'well_done_card', resourceId: card!.id,
        path: `/well-done?card=${card!.id}`, actorId: doneBy(actor),
      })
    }
    return card!.id
  })
  return getCard(actor, id)
}

/** The row, locked, and then what this person sees of it: while it waited, they may have stopped seeing the project. */
async function lockCard(tx: Tx, actor: Actor, id: string) {
  const [row] = await tx.select().from(cards).where(eq(cards.id, id)).for('update')
  return { ...row!, seen: await getCard(actor, id, tx) }
}

export async function updateCard(actor: Actor, id: string, input: { body: string, version: number }) {
  await getDb().transaction(async (tx) => {
    const card = await lockCard(tx, actor, id)
    if (card.authorId !== actor.userId) fail(403, 'forbidden')
    if (card.version !== input.version) fail(409, 'stale')
    if (card.takenAt) fail(409, 'card_closed')
    await tx.update(cards).set({ body: input.body.trim(), version: card.version + 1, updatedAt: new Date() }).where(eq(cards.id, id))
  })
  return getCard(actor, id)
}

const dropNotice = (tx: Tx, id: string) => tx.delete(notifications).where(and(eq(notifications.kind, 'well_done_received'), eq(notifications.resourceId, id)))

/**
 * Only the recipient decides about a card for someone; one about a project, anyone who sees it takes for themselves.
 * `placedAt`: as the card said when they decided. It changes every time, also when it comes back to the same place.
 */
export async function placeCard(actor: Actor, id: string, input: { place: CardPlace, placedAt: Date | string | null, version: number }) {
  const discarded = await getDb().transaction(async (tx) => {
    const card = await lockCard(tx, actor, id)
    if (card.recipientId && card.recipientId !== actor.userId) fail(403, 'forbidden')
    // Nobody shows the team a text that changed after they read it.
    if (card.version !== input.version) fail(409, 'stale')
    const mine = and(eq(hangs.cardId, id), eq(hangs.userId, actor.userId))
    const current = card.seen.place
    if (current === input.place) return null
    // Decided somewhere else meanwhile: an old screen neither shows the team what was just put away nor discards it.
    if (card.seen.placedAt?.getTime() !== (input.placedAt ? new Date(input.placedAt).getTime() : undefined)) fail(409, 'stale')
    const shared = input.place === 'tree', isLetGo = input.place === 'none', now = new Date()
    if (isLetGo) await tx.delete(hangs).where(mine)
    else await tx.insert(hangs).values({ cardId: id, userId: actor.userId, shared, updatedAt: now }).onConflictDoUpdate({ target: [hangs.cardId, hangs.userId], set: { shared, updatedAt: now } })
    await tx.update(cards).set({ takenAt: card.takenAt ?? (isLetGo ? null : now), discardedAt: card.recipientId && isLetGo ? now : null }).where(eq(cards.id, id))
    // Only what the team sees is traced: putting a card away or discarding it stays between the person and the app.
    if (shared !== (current === 'tree')) await audit(tx, actor, shared ? 'well_done.hang' : 'well_done.take_down', 'well_done_card', id)
    if (!card.recipientId || !isLetGo) return null
    // For good, as the screen says: neither they nor its notice find it any more.
    await dropNotice(tx, id)
    return { ...card.seen, place: 'none' as const }
  })
  return discarded ?? getCard(actor, id)
}

/** Only the text its author was looking at. */
export async function withdrawCard(actor: Actor, id: string, input: { version: number }) {
  await getDb().transaction(async (tx) => {
    const card = await lockCard(tx, actor, id)
    if (card.authorId !== actor.userId) fail(403, 'forbidden')
    if (card.recipientId && card.takenAt) fail(409, 'card_closed')
    if (card.version !== input.version) fail(409, 'stale')
    await tx.update(cards).set({ withdrawnAt: new Date(), updatedAt: new Date() }).where(eq(cards.id, id))
    await dropNotice(tx, id)
    await audit(tx, actor, 'well_done.withdraw', 'well_done_card', id)
  })
  return { ok: true as const }
}
