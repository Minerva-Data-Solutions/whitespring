// Assistant switch, limits and notices (agent-chat 07): the admin turns it on for the internal team after accepting the
// data notice; each person accepts it once before the first message. Client users never reach it (route audience).
import { eq, sql } from 'drizzle-orm'
import { getDb, type DbOrTx } from '../../database'
import { assistantSettings, user } from '../../database/schema'
import { requireAdmin, type Actor } from '../access/actor'
import { audit } from '../audit'
import { fail } from '../errors'
import { apiVia, codexAvailable, priced } from './config'
import { codexConnected } from './codex-credentials'
import { usageStatus } from './usage'

export type AssistantSettings = typeof assistantSettings.$inferSelect

const DEFAULTS = { enabled: false, codexEnabled: false, monthlyLimit: null, personLimit: null, retentionDays: null, noticeAcceptedAt: null, noticeAcceptedBy: null, version: 1 }

export async function readSettings(db: DbOrTx = getDb()) {
  const [s] = await db.select().from(assistantSettings).where(eq(assistantSettings.id, 1))
  return s ?? { id: 1, ...DEFAULTS, createdAt: new Date(0), updatedAt: new Date(0) } as AssistantSettings
}

/** The ways this installation can talk to a model right now (environment and switches together). */
export function availableVias(s: Pick<AssistantSettings, 'enabled' | 'codexEnabled'>) {
  const api = apiVia()
  return {
    api: s.enabled ? api : null,
    codex: s.enabled && s.codexEnabled && codexAvailable(),
  }
}

function environment() {
  const api = apiVia()
  return {
    api: api ? { provider: api.provider, baseUrl: api.baseUrl, model: api.model, priced: priced(api), currency: api.currency } : null,
    codex: codexAvailable(),
  }
}

const view = (s: AssistantSettings) => ({
  enabled: s.enabled, codexEnabled: s.codexEnabled, monthlyLimit: s.monthlyLimit, personLimit: s.personLimit,
  retentionDays: s.retentionDays, noticeAcceptedAt: s.noticeAcceptedAt?.toISOString() ?? null, version: s.version,
  environment: environment(),
})

export async function getAssistantSettings(actor: Actor) {
  requireAdmin(actor)
  return view(await readSettings())
}

export interface SettingsInput {
  version: number
  enabled?: boolean
  codexEnabled?: boolean
  monthlyLimit?: string | null
  personLimit?: string | null
  retentionDays?: number | null
  /** The admin read and accepts the data notice (required to turn it on). */
  acceptNotice?: boolean
}

export async function updateAssistantSettings(actor: Actor, input: SettingsInput) {
  requireAdmin(actor)
  const db = getDb()
  return db.transaction(async (tx) => {
    await tx.insert(assistantSettings).values({ id: 1 }).onConflictDoNothing()
    const [cur] = await tx.select().from(assistantSettings).where(eq(assistantSettings.id, 1)).for('update')
    if (cur!.version !== input.version) fail(409, 'stale')
    const turningOn = input.enabled === true && !cur!.enabled
    if (turningOn) {
      if (!input.acceptNotice) fail(400, 'assistant_notice_required')
      if (!apiVia() && !codexAvailable()) fail(409, 'assistant_unavailable')
    }
    const { version: _v, acceptNotice, ...patch } = input
    const [row] = await tx.update(assistantSettings).set({
      ...patch,
      ...(acceptNotice ? { noticeAcceptedAt: new Date(), noticeAcceptedBy: actor.userId } : {}),
      version: sql`${assistantSettings.version} + 1`, updatedAt: new Date(),
    }).where(eq(assistantSettings.id, 1)).returning()
    const api = apiVia()
    // The provider and its URL are recorded, never the key.
    if (turningOn) await audit(tx, actor, 'assistant.enable', 'assistant_settings', '1', { provider: api?.provider ?? null, baseUrl: api?.baseUrl ?? null, codex: !!row!.codexEnabled })
    else if (input.enabled === false && cur!.enabled) await audit(tx, actor, 'assistant.disable', 'assistant_settings', '1')
    const fields = Object.keys(patch).filter(k => k !== 'enabled')
    if (fields.length) await audit(tx, actor, 'assistant.settings', 'assistant_settings', '1', { fields })
    return view(row!)
  })
}

/** What a person sees before talking to the assistant: switch, ways in, their notice and this month's usage. */
export async function assistantStatus(actor: Actor) {
  const s = await readSettings()
  const vias = availableVias(s)
  const [u] = await getDb().select({ noticeAt: user.assistantNoticeAt }).from(user).where(eq(user.id, actor.userId))
  return {
    enabled: s.enabled && (!!vias.api || vias.codex),
    vias: [
      ...(vias.api ? [{ via: 'api' as const, provider: vias.api.provider, baseUrl: vias.api.baseUrl, model: vias.api.model, connected: true }] : []),
      ...(vias.codex ? [{ via: 'codex' as const, provider: 'ChatGPT', baseUrl: null, model: null, connected: await codexConnected(actor.userId) }] : []),
    ],
    noticeAccepted: !!u?.noticeAt,
    usage: await usageStatus(actor.userId, s),
  }
}

/** For the integrations list: on, possible (a way is configured, still off) or not configured. */
export async function assistantIntegration() {
  const s = await readSettings()
  const vias = availableVias(s)
  if (s.enabled && (vias.api || vias.codex)) return 'configured_assistant'
  return apiVia() || codexAvailable() ? 'available_assistant' : 'not_configured_assistant'
}

export async function acceptNotice(actor: Actor) {
  const db = getDb()
  await db.update(user).set({ assistantNoticeAt: new Date() }).where(eq(user.id, actor.userId))
  await audit(db, actor, 'assistant.notice', 'user', actor.userId)
  return assistantStatus(actor)
}

/** The assistant is on, has a way in, and this person accepted the notice. */
export async function requireReady(actor: Actor, via: 'api' | 'codex') {
  const s = await readSettings()
  if (!s.enabled) fail(409, 'assistant_disabled')
  const vias = availableVias(s)
  if (via === 'api' ? !vias.api : !vias.codex) fail(503, 'assistant_unavailable')
  const [u] = await getDb().select({ noticeAt: user.assistantNoticeAt }).from(user).where(eq(user.id, actor.userId))
  if (!u?.noticeAt) fail(409, 'assistant_notice_required')
  return s
}
