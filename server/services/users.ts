import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm'
import type { TreeSpecies } from '../../shared/utils/work-tree'
import { getDb, type DbOrTx } from '../database'
import { instanceSettings, internalMemberships, session, user } from '../database/schema'
import { requireAdmin, requirePerson, type Actor } from './access/actor'
import { revokeAllTokens } from './access/tokens'
import { revokeRecurringAuthorizations } from './accounting/recurring-invoice-access'
import { audit } from './audit'
import { removeConnection } from './calendar-sync/connections'
import { archiveThreadsOf } from './assistant/threads'
import { fail, notFound } from './errors'
import { AUTO_THEME, assertChoosableTheme, resolveActiveTheme } from './themes/preference'

/**
 * Internal users. People by default; `kind: 'agent' | 'all'` includes agents (e.g. task assignee pickers). Admin gets
 * emails, flags and status; members get names for pickers.
 */
export async function listUsers(actor: Actor, f: { kind?: 'person' | 'agent' | 'all' } = {}) {
  const kind = f.kind ?? 'person'
  const rows = await getDb().select({
    id: user.id, name: user.name, email: user.email, role: user.role, kind: user.kind, banned: user.banned,
    canViewFinance: internalMemberships.canViewFinance, canPublish: internalMemberships.canPublish, canEditOthersTime: internalMemberships.canEditOthersTime,
    canManageAccounting: internalMemberships.canManageAccounting,
  }).from(user).leftJoin(internalMemberships, eq(internalMemberships.userId, user.id))
    .where(and(inArray(user.role, ['admin', 'member']), kind === 'all' ? undefined : eq(user.kind, kind))).orderBy(asc(user.name))
  if (actor.role === 'admin') return rows.map(r => (r.kind === 'agent' ? { ...r, email: null } : r))
  return rows.filter(r => !r.banned).map(r => ({ id: r.id, name: r.name, kind: r.kind }))
}

/** The current actor, as `/me` returns it. */
export async function getMe(actor: Actor, db: DbOrTx = getDb()) {
  const [u] = await db.select({ id: user.id, name: user.name, email: user.email, workdayStart: user.workdayStart, singleKeyShortcuts: user.singleKeyShortcuts, showWorkTree: user.showWorkTree, treeSpecies: user.treeSpecies, shareWorkTree: user.shareWorkTree, showWellDone: user.showWellDone, theme: user.theme, defaultTheme: instanceSettings.defaultTheme })
    .from(user).leftJoin(instanceSettings, eq(instanceSettings.id, 1)).where(eq(user.id, actor.userId))
  if (!u) notFound()
  const { defaultTheme, ...me } = u!
  // The theme the page is drawn with (themes, v0.34.0). Client users have none: the portal is always Whitespring.
  const internal = actor.role !== 'client'
  const activeTheme = internal ? await resolveActiveTheme(db, actor.userId, me.theme, defaultTheme) : AUTO_THEME
  return { ...me, theme: internal ? me.theme : null, activeTheme, role: actor.role, kind: actor.kind, canViewFinance: actor.canViewFinance, canPublish: actor.canPublish, canEditOthersTime: actor.canEditOthersTime, canManageAccounting: actor.canManageAccounting }
}

/**
 * A person's own preferences: their workday start (task-hours-by-day 07), whether single-key shortcuts are on
 * (keyboard-first 07), their theme (themes, v0.34.0: a preset id or a theme they can see; null = the installation's)
 * their work tree (whether it shows on Today, v0.42.0; its species and whether the team sees it, v0.44.0) and whether
 * the card of the day and Friday's recap show on Today (v0.49.0).
 * Agents have none.
 */
export async function updateMyPreferences(actor: Actor, patch: { workdayStart?: string | null, singleKeyShortcuts?: boolean, showWorkTree?: boolean, treeSpecies?: TreeSpecies, shareWorkTree?: boolean, showWellDone?: boolean, theme?: string | null }) {
  requirePerson(actor)
  if (actor.role === 'client') fail(403, 'forbidden')
  // Theme ids are stored lower case, as archiving and un-sharing compare them (a uuid may arrive in capitals).
  if (patch.theme) patch = { ...patch, theme: patch.theme.toLowerCase() }
  const set = Object.fromEntries(Object.entries({ workdayStart: patch.workdayStart, singleKeyShortcuts: patch.singleKeyShortcuts, showWorkTree: patch.showWorkTree, treeSpecies: patch.treeSpecies, shareWorkTree: patch.shareWorkTree, showWellDone: patch.showWellDone, theme: patch.theme }).filter(([, v]) => v !== undefined))
  if (Object.keys(set).length) {
    await getDb().transaction(async (tx) => {
      // Checked and saved together, with the theme's row locked: archiving or un-sharing it at the same moment either
      // sees this choice (and clears it) or waits and makes it fail (themes, v0.34.0 review).
      if (patch.theme !== undefined) await assertChoosableTheme(patch.theme, actor.userId, tx)
      await tx.update(user).set({ ...set, updatedAt: new Date() }).where(eq(user.id, actor.userId))
    })
  }
  return getMe(actor)
}

async function otherActiveAdmins(db: DbOrTx, exceptId: string) {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(user)
    .where(and(eq(user.role, 'admin'), ne(user.id, exceptId), sql`coalesce(${user.banned}, false) = false`))
  return r?.n ?? 0
}

export interface UserPatch { role?: 'admin' | 'member', canViewFinance?: boolean, canPublish?: boolean, canEditOthersTime?: boolean, canManageAccounting?: boolean, active?: boolean }

export async function updateUser(actor: Actor, id: string, patch: UserPatch) {
  requireAdmin(actor)
  const db = getDb()
  await db.transaction(async (tx) => {
    // One lock for every role/status change: two concurrent demotions cannot both see "another admin remains".
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('whitespring.admins'))`)
    const [u] = await tx.select().from(user).where(eq(user.id, id))
    // Agents are managed through services/agents.ts (never admin).
    if (!u || (u.role !== 'admin' && u.role !== 'member') || u.kind !== 'person') notFound()
    const losesAdmin = u!.role === 'admin' && (patch.role === 'member' || patch.active === false)
    if (losesAdmin && await otherActiveAdmins(tx, id) === 0) fail(409, 'last_admin')
    if (patch.role || patch.active !== undefined) {
      await tx.update(user).set({ ...(patch.role ? { role: patch.role } : {}), ...(patch.active === undefined ? {} : { banned: !patch.active }), updatedAt: new Date() }).where(eq(user.id, id))
    }
    if (patch.active === false) {
      await tx.delete(session).where(eq(session.userId, id))
      await revokeAllTokens(tx, id, actor.userId)
      // Their calendar connection goes too (calendari-real 04): credentials deleted, nothing synced any more.
      await removeConnection(tx, id, actor, 'deactivated', { revoke: false })
      // Their assistant threads are archived (agent-chat): kept for them, nothing runs any more.
      await archiveThreadsOf(tx, id)
    }
    // A member promoted to admin gets the admin defaults (docs/permissions.md) unless the request sets them.
    const promoted = u!.role === 'member' && patch.role === 'admin'
    const flags = {
      canViewFinance: patch.canViewFinance ?? (promoted ? true : undefined),
      canPublish: patch.canPublish ?? (promoted ? true : undefined),
      canEditOthersTime: patch.canEditOthersTime ?? (promoted ? true : undefined),
      canManageAccounting: patch.canManageAccounting ?? (promoted ? true : undefined),
    }
    const set = Object.fromEntries(Object.entries(flags).filter(([, v]) => v !== undefined))
    const [before] = await tx.select({ accounting: internalMemberships.canManageAccounting }).from(internalMemberships).where(eq(internalMemberships.userId, id))
    if (Object.keys(set).length) await tx.update(internalMemberships).set({ ...set, updatedAt: new Date() }).where(eq(internalMemberships.userId, id))
    if (flags.canManageAccounting !== undefined && flags.canManageAccounting !== before?.accounting) {
      await audit(tx, actor, 'user.accounting_flag', 'user', id, { canManageAccounting: flags.canManageAccounting })
    }
    if (patch.active === false || flags.canManageAccounting === false) await revokeRecurringAuthorizations(tx, actor, id)
    await audit(tx, actor, patch.active === false ? 'user.deactivate' : 'user.update', 'user', id, { ...patch })
  })
}
