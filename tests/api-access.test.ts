// v0.2.0 acces-api: validation errors, API tokens, agent accounts (product/specs/acces-api.md).
import { createError } from 'h3'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { asValidationError } from '../server/services/validation'

describe('B17 stable validation errors', () => {
  const Body = z.object({ name: z.string().min(1), when: z.iso.date() })

  it('maps a raw ZodError to 400 validation_error with field paths', () => {
    const r = Body.safeParse({ name: '', when: 'nope' })
    const err = asValidationError(r.error) as { statusCode: number, data: { code: string, issues: { path: string, code: string }[] } }
    expect(err.statusCode).toBe(400)
    expect(err.data.code).toBe('validation_error')
    expect(err.data.issues.map(i => i.path).sort()).toEqual(['name', 'when'])
  })

  it('maps the h3 "Validation Error" wrapper (readValidatedBody / getValidatedQuery)', () => {
    const r = Body.safeParse({ name: 'x' })
    const wrapped = createError({ statusCode: 400, statusMessage: 'Validation Error', data: r.error })
    const err = asValidationError(wrapped) as { data: { code: string, issues: { path: string }[] } }
    expect(err.data.code).toBe('validation_error')
    expect(err.data.issues[0]!.path).toBe('when')
  })

  it('leaves other errors untouched', () => {
    const other = createError({ statusCode: 404, data: { code: 'not_found' } })
    expect(asValidationError(other)).toBe(other)
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// OR-2 personal API tokens
import { eq } from 'drizzle-orm'
import { beforeEach } from 'vitest'
import { getDb } from '../server/database'
import { apiTokens, auditEvents } from '../server/database/schema'
import { actorFromBearer } from '../server/services/access/actor'
import { authorize } from '../server/contracts/authorize'
import { routes } from '../server/contracts/routes'
import { createOwnToken, listOwnTokens, listUserTokens, revokeOwnToken, revokeUserToken } from '../server/services/access/tokens'
import { createArea, setAreaMember } from '../server/services/areas'
import { createProject } from '../server/services/projects'
import { createTask, listTasks } from '../server/services/tasks'
import { updateUser } from '../server/services/users'
import { expectFail, makeUser, resetDb } from './helpers'

describe('OR-2 personal tokens', () => {
  beforeEach(resetDb)

  async function team() {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
    await setAreaMember(admin, area.id, ana.userId, true)
    const project = await createProject(admin, { areaId: area.id, name: 'Web' })
    return { admin, ana, area, project }
  }

  it('B1 a token acts as its owner and sees exactly what the owner sees', async () => {
    const { admin, ana, project } = await team()
    const hidden = await createArea(admin, { name: 'Secret', visibility: 'members' })
    const secret = await createProject(admin, { areaId: hidden.id, name: 'Hidden' })
    await createTask(admin, project.id, { title: 'Visible' })
    await createTask(admin, secret.id, { title: 'Invisible' })
    const { token } = await createOwnToken(ana, { name: 'codex', scope: 'read', expiresInDays: 90 })
    const viaToken = await actorFromBearer(`Bearer ${token}`)
    expect(viaToken.userId).toBe(ana.userId)
    expect(viaToken.tokenId).toBeDefined()
    const titles = (await listTasks(viaToken, {})).map(t => t.title)
    expect(titles).toEqual(['Visible'])
  })

  it('B2 the secret is returned once and only its hash and prefix are stored', async () => {
    const { ana } = await team()
    const created = await createOwnToken(ana, { name: 'cli', scope: 'write', expiresInDays: 30 })
    expect(created.token).toMatch(/^ws_[A-Za-z0-9_-]{8}_[A-Za-z0-9_-]{43}$/)
    expect(created.token.startsWith(created.prefix)).toBe(true)
    const [row] = await getDb().select().from(apiTokens).where(eq(apiTokens.id, created.id))
    expect(JSON.stringify(row)).not.toContain(created.token.slice(-43)) // the secret (it may itself contain `_`)
    const listed = await listOwnTokens(ana)
    expect(listed).toHaveLength(1)
    expect(JSON.stringify(listed)).not.toContain(created.token)
    expect(listed[0]).not.toHaveProperty('tokenHash')
  })

  it('B3 expired, revoked, unknown or malformed tokens are 401 invalid_token', async () => {
    const { ana } = await team()
    const live = await createOwnToken(ana, { name: 'a', scope: 'read', expiresInDays: 1 })
    await getDb().update(apiTokens).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(apiTokens.id, live.id))
    await expectFail(actorFromBearer(`Bearer ${live.token}`), 401, 'invalid_token')
    const revoked = await createOwnToken(ana, { name: 'b', scope: 'read', expiresInDays: 1 })
    await revokeOwnToken(ana, revoked.id)
    await revokeOwnToken(ana, revoked.id) // idempotent
    await expectFail(actorFromBearer(`Bearer ${revoked.token}`), 401, 'invalid_token')
    await expectFail(actorFromBearer(`Bearer ws_AAAAAAAA_${'x'.repeat(43)}`), 401, 'invalid_token')
    await expectFail(actorFromBearer('Bearer nonsense'), 401, 'invalid_token')
  })

  it('B4 deactivating the owner revokes every token; reactivating does not bring them back', async () => {
    const { admin, ana } = await team()
    const t = await createOwnToken(ana, { name: 'a', scope: 'read', expiresInDays: 90 })
    await updateUser(admin, ana.userId, { active: false })
    await expectFail(actorFromBearer(`Bearer ${t.token}`), 401, 'invalid_token')
    await updateUser(admin, ana.userId, { active: true })
    await expectFail(actorFromBearer(`Bearer ${t.token}`), 401, 'invalid_token')
    const [row] = await getDb().select().from(apiTokens).where(eq(apiTokens.id, t.id))
    expect(row!.revokedAt).not.toBeNull()
  })

  it('B5 a read token cannot mutate; GET works', async () => {
    const { ana } = await team()
    const read = await actorFromBearer(`Bearer ${(await createOwnToken(ana, { name: 'r', scope: 'read', expiresInDays: 90 })).token}`)
    authorize(routes.listProjects, read)
    expect(() => authorize(routes.startTimer, read)).toThrow(expect.objectContaining({ data: { code: 'insufficient_scope' } }))
    const write = await actorFromBearer(`Bearer ${(await createOwnToken(ana, { name: 'w', scope: 'write', expiresInDays: 90 })).token}`)
    authorize(routes.startTimer, write)
    authorize(routes.startTimer, ana) // a browser session has no scope limit
  })

  it('B6 session-only routes refuse any token, even an admin write token', async () => {
    const { admin } = await team()
    const viaToken = await actorFromBearer(`Bearer ${(await createOwnToken(admin, { name: 'w', scope: 'write', expiresInDays: 90 })).token}`)
    const sessionOnly = Object.entries(routes).filter(([, c]) => c.auth === 'session').map(([n]) => n).sort()
    expect(sessionOnly).toEqual(['adminDisconnectCalendar', 'applyAssistantChangeSet', 'archiveWebhook', 'assistantUsage', 'confirmAssistantAction', 'connectCaldav', 'connectMyCodex', 'createAgent', 'createInvitation', 'createLegalEntity', 'createOwnToken', 'createPrivateNote', 'createPushSubscription', 'createResetLink', 'createWebhook', 'deletePrivateNote', 'disableWebhook', 'disconnectMyCalendar', 'disconnectMyCodex', 'enableWebhook', 'exportAssistantUsage', 'getAssistantSettings', 'getMyCodex', 'inviteClientUser', 'issueAgentToken', 'listAgents', 'listCalendarConnections', 'listInvitations', 'listOAuthGrants', 'listOwnTokens', 'listPrivateNotes', 'listUserTokens', 'listWebhookDeliveries', 'myPrivateVault', 'rejectAssistantAction', 'removeAppIcon', 'restartPrivateVault', 'revokeClientAccess', 'revokeClientInvitation', 'revokeFeed', 'revokeInvitation', 'revokeOAuthGrant', 'revokeOwnToken', 'revokeUserToken', 'rotateFeed', 'rotateWebhookSecret', 'savePrivateVault', 'setAppIcon', 'setCalendarTargets', 'setClientAccess', 'startGoogleCalendar', 'testWebhook', 'updateAgent', 'updateAssistantSettings', 'updateLegalEntity', 'updatePrivateNote', 'updateSettings', 'updateUser', 'updateWebhook'])
    for (const n of sessionOnly) {
      expect(() => authorize(routes[n as keyof typeof routes], viaToken), n).toThrow(expect.objectContaining({ data: { code: 'token_not_allowed' } }))
      authorize(routes[n as keyof typeof routes], admin)
    }
    authorize(routes.listUsers, viaToken)
    authorize(routes.getSettings, viaToken)
  })

  it('B7 personal tokens expire in 1..365 days; never without expiry', async () => {
    const { ana } = await team()
    const t = await createOwnToken(ana, { name: 'd', scope: 'read', expiresInDays: 365 })
    expect(t.expiresAt!.getTime()).toBeGreaterThan(Date.now() + 364 * 86400_000)
    await expectFail(createOwnToken(ana, { name: 'x', scope: 'read', expiresInDays: null }), 400, 'expiry_required')
    await expectFail(createOwnToken(ana, { name: 'x', scope: 'read', expiresInDays: 366 }), 400, 'validation_error')
    await expectFail(createOwnToken(ana, { name: 'x', scope: 'read', expiresInDays: 0 }), 400, 'validation_error')
  })

  it('B8 people only manage their own tokens; the admin can list and revoke anyone\'s, audited', async () => {
    const { admin, ana } = await team()
    const t = await createOwnToken(ana, { name: 'a', scope: 'read', expiresInDays: 90 })
    const bob = await makeUser('member', 'Bob')
    await expectFail(revokeOwnToken(bob, t.id), 404, 'not_found')
    await expectFail(listUserTokens(bob, ana.userId), 403, 'forbidden')
    expect((await listUserTokens(admin, ana.userId)).map(x => x.id)).toEqual([t.id])
    await revokeUserToken(admin, ana.userId, t.id)
    await expectFail(actorFromBearer(`Bearer ${t.token}`), 401, 'invalid_token')
    const trail = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'api_token.revoke'))
    expect(trail.map(e => [e.actorId, e.resourceId])).toContainEqual([admin.userId, t.id])
  })

  it('B9 a mutation made with a token records the token in audit_events', async () => {
    const { ana, area } = await team()
    const { token, id: tokenId } = await createOwnToken(ana, { name: 'w', scope: 'write', expiresInDays: 90 })
    const viaToken = await actorFromBearer(`Bearer ${token}`)
    const p = await createProject(viaToken, { areaId: area.id, name: 'By token' })
    const [e] = await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, p.id))
    expect(e!.actorId).toBe(ana.userId)
    expect(e!.tokenId).toBe(tokenId)
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// OR-3 agent accounts
import { user, workAreas } from '../server/database/schema'
import { createAgent, issueAgentToken, listAgents, updateAgent } from '../server/services/agents'
import { createBlock } from '../server/services/planning'
import { createEntry, startTimer } from '../server/services/time'
import { listUsers } from '../server/services/users'
import { loadActor } from '../server/services/access/actor'
import { updateTask } from '../server/services/tasks'

describe('OR-3 agent accounts', () => {
  beforeEach(resetDb)

  async function setup() {
    const admin = await makeUser('admin', 'Admin')
    const ana = await makeUser('member', 'Ana')
    const area = await createArea(admin, { name: 'Studio', visibility: 'members' })
    await setAreaMember(admin, area.id, ana.userId, true)
    const project = await createProject(admin, { areaId: area.id, name: 'Web' })
    const created = await createAgent(admin, { name: 'Triage bot', scope: 'write', expiresInDays: null })
    return { admin, ana, area, project, created }
  }

  it('B11 one call creates the agent and its first token; a replay with the same key creates nothing', async () => {
    const admin = await makeUser('admin', 'Admin')
    const first = await createAgent(admin, { name: 'Bot', scope: 'read', expiresInDays: 30 }, 'k-1')
    expect(first.agent.kind).toBe('agent')
    expect(first.token).toMatch(/^ws_/)
    const again = await createAgent(admin, { name: 'Bot', scope: 'read', expiresInDays: 30 }, 'k-1')
    expect(again.agent.id).toBe(first.agent.id)
    expect(again.token).toBeNull() // the secret is never stored, so a replay cannot return it
    expect((await listAgents(admin)).map(a => a.id)).toEqual([first.agent.id])
    const ana = await makeUser('member', 'Ana')
    await expectFail(createAgent(ana, { name: 'x', scope: 'read' }), 403, 'forbidden')
  })

  it('B12 an agent has no personal area, cannot be admin and has no browser login', async () => {
    const { admin, created } = await setup()
    const areas = await getDb().select().from(workAreas).where(eq(workAreas.ownerUserId, created.agent.id))
    expect(areas).toEqual([])
    await expectFail(updateUser(admin, created.agent.id, { role: 'admin' }), 404, 'not_found')
    await expect(getDb().update(user).set({ role: 'admin' }).where(eq(user.id, created.agent.id))).rejects.toThrow()
    const viaToken = await actorFromBearer(`Bearer ${created.token}`)
    expect(viaToken.kind).toBe('agent')
    await expectFail(createOwnToken(viaToken, { name: 'more', scope: 'write', expiresInDays: 30 }), 403, 'agent_not_allowed')
  })

  it('B13 an agent operates where it is a member and gets 404 elsewhere', async () => {
    const { admin, area, project, created } = await setup()
    const bot = await actorFromBearer(`Bearer ${created.token}`)
    await expectFail(createTask(bot, project.id, { title: 'Nope' }), 404)
    await setAreaMember(admin, area.id, created.agent.id, true)
    const task = await createTask(bot, project.id, { title: 'Triage inbox' })
    expect((await listTasks(bot, {})).map(t => t.title)).toEqual(['Triage inbox'])
    const [e] = await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, task.id))
    if (e) expect(e.tokenId).not.toBeNull()
  })

  it('B14 an agent can be a task assignee but never a project owner, block owner or time tracker', async () => {
    const { admin, ana, area, project, created } = await setup()
    await setAreaMember(admin, area.id, created.agent.id, true)
    const task = await createTask(admin, project.id, { title: 'Assign me', assigneeId: created.agent.id })
    expect(task.assigneeId).toBe(created.agent.id)
    await expectFail(createProject(admin, { areaId: area.id, name: 'Owned', ownerId: created.agent.id }), 400, 'invalid_user')
    const bot = await loadActor(created.agent.id)
    await expectFail(createProject(bot, { areaId: area.id, name: 'Mine' }), 400, 'invalid_user')
    const start = new Date(Date.now() + 86400_000)
    await expectFail(createBlock(admin, { taskId: task.id, userId: created.agent.id, startsAt: start, endsAt: new Date(start.getTime() + 3600_000) }), 400, 'invalid_user')
    await expectFail(createBlock(bot, { taskId: task.id, startsAt: start, endsAt: new Date(start.getTime() + 3600_000) }), 400, 'invalid_user')
    // Planning a person's week is allowed (same rules as a person).
    await createBlock(bot, { taskId: task.id, userId: ana.userId, startsAt: start, endsAt: new Date(start.getTime() + 3600_000) })
    await expectFail(startTimer(bot, task.id), 403, 'agent_not_allowed')
    const past = new Date(Date.now() - 7200_000)
    await expectFail(createEntry(bot, { taskId: task.id, startedAt: past, endedAt: new Date(past.getTime() + 600_000) }), 403, 'agent_not_allowed')
    await expectFail(createEntry(admin, { taskId: task.id, userId: created.agent.id, startedAt: past, endedAt: new Date(past.getTime() + 600_000), reason: 'x' }), 400, 'invalid_user')
    await updateTask(admin, task.id, task.version, { assigneeId: ana.userId })
  })

  it('B15 sensitive flags default to false and only the admin changes them, audited; deactivation kills tokens', async () => {
    const { admin, ana, created } = await setup()
    const [a] = await listAgents(admin)
    expect([a!.canViewFinance, a!.canPublish, a!.canEditOthersTime]).toEqual([false, false, false])
    await expectFail(updateAgent(ana, created.agent.id, { canViewFinance: true }), 403, 'forbidden')
    await updateAgent(admin, created.agent.id, { canViewFinance: true, name: 'Finance bot' })
    expect((await loadActor(created.agent.id)).canViewFinance).toBe(true)
    const trail = await getDb().select().from(auditEvents).where(eq(auditEvents.resourceId, created.agent.id))
    expect(trail.map(e => e.action)).toEqual(expect.arrayContaining(['agent.create', 'agent.update']))
    await updateAgent(admin, created.agent.id, { active: false })
    await expectFail(actorFromBearer(`Bearer ${created.token}`), 401, 'invalid_token')
    await updateAgent(admin, created.agent.id, { active: true })
    await expectFail(actorFromBearer(`Bearer ${created.token}`), 401, 'invalid_token')
    const fresh = await issueAgentToken(admin, created.agent.id, { name: 'v2', scope: 'read', expiresInDays: null })
    expect(fresh.expiresAt).toBeNull()
    await actorFromBearer(`Bearer ${fresh.token}`)
    await expectFail(issueAgentToken(admin, ana.userId, { name: 'x', scope: 'read' }), 400, 'not_agent')
  })

  it('B16 people lists exclude agents unless asked', async () => {
    const { admin, ana, created } = await setup()
    expect((await listUsers(ana)).map(u => u.id)).not.toContain(created.agent.id)
    const agents = await listUsers(ana, { kind: 'agent' })
    expect(agents.map(u => [u.id, u.kind])).toEqual([[created.agent.id, 'agent']])
    expect((await listUsers(admin, { kind: 'all' })).length).toBe(3)
  })
})

// ---------------------------------------------------------------------------------------------------------------------
// OR-4 OpenAPI contract
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { openApiDocument } from '../server/contracts/openapi'

const API_DIR = join(__dirname, '../server/api/v1')
const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f)
  return statSync(p).isDirectory() ? walk(p) : [p]
})
/** `projects/[id]/tasks/index.post.ts` → `post /projects/{id}/tasks`. */
function routeOf(file: string) {
  const rel = relative(API_DIR, file).replace(/\.ts$/, '')
  const m = rel.match(/^(.*)\.(get|post|put|patch|delete)$/)!
  const path = `/${m[1]!}`.replace(/\/index$/, '').replace(/\[(\w+)\]/g, '{$1}')
  return `${m[2]} ${path}`
}

describe('OR-4 OpenAPI', () => {
  const files = walk(API_DIR)
  const declared = Object.values(routes).map(c => `${c.method} ${c.path}`)

  it('B19 every file in server/api/v1 has exactly one contract, and every contract has a file', () => {
    expect(new Set(declared).size).toBe(declared.length)
    expect(files.map(routeOf).sort()).toEqual([...declared].sort())
  })

  it('B19 every handler validates through its contract (defineApi)', () => {
    const missing = files.filter(f => !/defineApi\(routes\.\w+/.test(readFileSync(f, 'utf8'))).map(f => relative(API_DIR, f))
    expect(missing).toEqual([])
  })

  it('B18 the document is OpenAPI 3.1 with bearer + session security and no installation data', () => {
    const doc = openApiDocument('https://ops.example.test') as { openapi: string, servers: { url: string }[], paths: Record<string, Record<string, { parameters?: { name: string, schema?: { pattern?: string } }[], security?: unknown[] }>>, components: { securitySchemes: Record<string, unknown> } }
    expect(doc.openapi).toBe('3.1.0')
    expect(doc.servers[0]!.url).toBe('https://ops.example.test/api/v1')
    expect(Object.keys(doc.components.securitySchemes).sort()).toEqual(['bearer', 'session'])
    expect(doc.paths['/me/tokens']!.post!.security).toEqual([{ session: [] }])
    expect(doc.paths['/tasks']!.get!.security).toEqual([{ bearer: [] }, { session: [] }])
    const status = doc.paths['/tasks']!.get!.parameters!.find(p => p.name === 'status')!
    expect(status.schema!.pattern).toContain('in_progress') // csvList keeps its allowed values
    const text = JSON.stringify(doc)
    expect(text).not.toMatch(/Minerva|DATABASE_URL|password":"[^"]/)
  })
})
