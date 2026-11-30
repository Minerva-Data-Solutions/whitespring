// Via 2 (agent-chat 08): each person's own ChatGPT through the Codex CLI fixed in the image, never a shared account.
// Codex runs closed — no shell, no files (read-only sandbox in an empty directory), no web, images or apps — with one
// MCP server: this installation's /mcp, reached with the turn token, so every tool is an /api/v1 route as the person.
// Destructive and outward calls are held for the person by /mcp itself (server/mcp/server.ts). The person's credential
// is stored encrypted (ENCRYPTION_KEY); it is written in clear only inside a private temporary CODEX_HOME for one turn
// or one login, and that directory is removed right after. Nothing Codex prints is logged.
// The CLI is called directly (`codex exec --json`, `codex login --device-auth`): no SDK in between. Each turn carries the
// thread's recent messages, so no Codex session is kept on disk.
import { spawn } from 'node:child_process'
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { and, asc, eq } from 'drizzle-orm'
import { getDb } from '../../database'
import { assistantActions, assistantCodexCredentials, assistantMessages, assistantThreads } from '../../database/schema'
import { assistantTools, SEARCH_TOOLS } from '../../assistant/tools'
import { searchToolsInThread } from './hold'
import { actorFromBearer, requirePerson, type Actor } from '../access/actor'
import { issueTurnToken } from '../access/tokens'
import { audit } from '../audit'
import { decryptSecret, encryptSecret } from '../calendar-sync/crypto'
import { fail } from '../errors'
import { codexAvailable } from './config'
import type { Append, Emit, TurnResult } from './loop'
import { contextData, LIMITS, systemPrompt } from './loop'
import { getThread, type resolveContext } from './threads'
import { recordTurn } from './usage'

const bin = () => process.env.CODEX_BIN || 'codex'
/** Codex runs next to the app: it reaches /mcp on the same machine. */
const mcpUrl = () => `http://127.0.0.1:${process.env.PORT ?? process.env.NITRO_PORT ?? 3000}/mcp?toolsets=all`
const DEVICE_TTL_MS = 15 * 60_000
const HISTORY = 20

/** TOML basic string (JSON escapes are valid TOML escapes). */
const tq = (s: string) => JSON.stringify(s)

/** The closed configuration of one turn (spec «Via 2»). */
export function codexConfig(opts: { tools: string[], instructions: string, url?: string, noMcp?: boolean }) {
  return [
    'approval_policy = "never"',
    'sandbox_mode = "read-only"',
    'web_search = "disabled"',
    `developer_instructions = ${tq(opts.instructions)}`,
    '',
    '[features]',
    'shell_tool = false',
    'view_image = false',
    'apps = false',
    '',
    '[history]',
    'persistence = "none"',
    '',
    ...(opts.noMcp ? [] : [
    '[mcp_servers.whitespring]',
    `url = ${tq(opts.url ?? mcpUrl())}`,
    'bearer_token_env_var = "WHITESPRING_TURN_TOKEN"',
    'required = true',
    'default_tools_approval_mode = "auto"',
    `enabled_tools = [${opts.tools.map(tq).join(', ')}]`,
    '']),
  ].join('\n')
}

/** A private, empty CODEX_HOME for one run; always removed by the caller. */
async function privateHome() {
  const home = await mkdtemp(join(tmpdir(), 'ws-codex-'))
  await chmod(home, 0o700)
  await mkdir(join(home, 'work'), { mode: 0o700 })
  return home
}
const baseEnv = (home: string) => ({ PATH: process.env.PATH ?? '/usr/local/bin:/usr/bin:/bin', HOME: home, CODEX_HOME: home, LANG: 'C.UTF-8' })

// ---- the person's credential

async function storeCredential(userId: string, kind: 'device' | 'access_token', plain: string) {
  const { value } = encryptSecret(plain, 'assistant')
  await getDb().insert(assistantCodexCredentials).values({ userId, kind, secret: value })
    .onConflictDoUpdate({ target: assistantCodexCredentials.userId, set: { kind, secret: value, connectedAt: new Date(), lastErrorCode: null, updatedAt: new Date() } })
}

interface Pending { verificationUri: string, userCode: string, expiresAt: Date, error: string | null, kill: () => void }
const logins = new Map<string, Pending>()

function requireCodex(actor: Actor) {
  requirePerson(actor)
  if (!codexAvailable()) fail(503, 'assistant_unavailable')
}

export async function codexStatus(actor: Actor) {
  requirePerson(actor)
  const [c] = await getDb().select({ kind: assistantCodexCredentials.kind, connectedAt: assistantCodexCredentials.connectedAt, lastErrorCode: assistantCodexCredentials.lastErrorCode })
    .from(assistantCodexCredentials).where(eq(assistantCodexCredentials.userId, actor.userId))
  const p = logins.get(actor.userId)
  const live = p && p.expiresAt > new Date() && !p.error ? p : null
  return {
    available: codexAvailable(), connected: !!c, kind: c?.kind ?? null, connectedAt: c?.connectedAt.toISOString() ?? null,
    lastError: c?.lastErrorCode ?? p?.error ?? null,
    pending: live ? { verificationUri: live.verificationUri, userCode: live.userCode, expiresAt: live.expiresAt.toISOString() } : null,
  }
}

/**
 * Connect my ChatGPT: with an access token (Business/Enterprise) it is stored at once; otherwise a device-code login
 * starts — the answer carries OpenAI's address and the code to type there, and the login finishes in the background.
 */
export async function connectCodex(actor: Actor, input: { accessToken?: string | null }) {
  requireCodex(actor)
  // Any new connection cancels a login still waiting at OpenAI: only the latest attempt may ever be stored.
  logins.get(actor.userId)?.kill()
  logins.delete(actor.userId)
  if (input.accessToken) {
    await storeCredential(actor.userId, 'access_token', input.accessToken.trim())
    await audit(getDb(), actor, 'assistant.codex_connect', 'user', actor.userId, { kind: 'access_token' })
    return codexStatus(actor)
  }
  const home = await privateHome()
  const child = spawn(bin(), ['login', '--device-auth'], { cwd: join(home, 'work'), env: baseEnv(home), stdio: ['ignore', 'pipe', 'pipe'] })
  let out = ''
  const cleanup = () => rm(home, { recursive: true, force: true })
  const pending: Pending = { verificationUri: '', userCode: '', expiresAt: new Date(Date.now() + DEVICE_TTL_MS), error: null, kill: () => child.kill('SIGTERM') }
  const timer = setTimeout(() => { pending.error = 'assistant_codex_reauth'; child.kill('SIGTERM') }, DEVICE_TTL_MS)
  const shown = new Promise<void>((resolve) => {
    const read = (b: Buffer) => {
      out += b.toString()
      const url = /(https:\/\/[^\s"']+)/.exec(out)?.[1]
      const code = /\b([A-Z0-9]{4,}-[A-Z0-9]{4,})\b/.exec(out)?.[1]
      if (url && code && !pending.userCode) { pending.verificationUri = url; pending.userCode = code; resolve() }
    }
    child.stdout.on('data', read)
    child.stderr.on('data', read)
    child.on('error', () => { pending.error = 'assistant_unavailable'; resolve() })
    child.on('exit', () => resolve())
  })
  child.on('exit', (code) => {
    clearTimeout(timer)
    void (async () => {
      try {
        if (code === 0 && !pending.error && logins.get(actor.userId) === pending) {
          await storeCredential(actor.userId, 'device', await readFile(join(home, 'auth.json'), 'utf8'))
          await audit(getDb(), actor, 'assistant.codex_connect', 'user', actor.userId, { kind: 'device' })
          logins.delete(actor.userId)
        }
        else pending.error ??= 'assistant_codex_reauth'
      }
      catch { pending.error = 'assistant_codex_reauth' }
      finally { await cleanup() }
    })()
  })
  logins.set(actor.userId, pending)
  await Promise.race([shown, new Promise(r => setTimeout(r, 20_000))])
  if (!pending.userCode) {
    child.kill('SIGTERM')
    fail(502, pending.error ?? 'assistant_provider_error')
  }
  return codexStatus(actor)
}

export async function disconnectCodex(actor: Actor) {
  requirePerson(actor)
  logins.get(actor.userId)?.kill()
  logins.delete(actor.userId)
  const db = getDb()
  const gone = await db.delete(assistantCodexCredentials).where(eq(assistantCodexCredentials.userId, actor.userId)).returning({ userId: assistantCodexCredentials.userId })
  if (gone.length) await audit(db, actor, 'assistant.codex_disconnect', 'user', actor.userId)
  return { ok: true as const }
}

// ---- one turn

/** Problems the CLI reports, sorted into the API's codes: login gone, quota spent, or anything else. */
function classify(message: string) {
  if (/\b401\b|unauthori[sz]ed|log ?in|sign ?in|expired|refresh token|auth/i.test(message)) return 'assistant_codex_reauth'
  if (/quota|usage limit|rate limit|\b429\b|limit reached/i.test(message)) return 'assistant_codex_quota'
  return 'assistant_provider_error'
}

type CodexEvent = { type: string, item?: { type?: string, text?: string, tool?: string, server?: string, status?: string, result?: unknown, error?: { message?: string } }, error?: { message?: string }, message?: string }

/**
 * Run `codex exec --json` once in a private home: the prompt on stdin, each JSON event to `onEvent`, killed at the
 * turn's limit. Returns how it ended; stderr is kept (short) only to sort errors into codes, never logged.
 */
async function execCodex(home: string, env: Record<string, string>, prompt: string, extraArgs: string[], onEvent: (e: CodexEvent) => void) {
  const child = spawn(bin(), ['exec', '--json', '--skip-git-repo-check', ...extraArgs, '--cd', join(home, 'work'), '-'], { cwd: join(home, 'work'), env, stdio: ['pipe', 'pipe', 'pipe'] })
  child.stdin.end(prompt)
  let failure: string | null = null
  let timedOut = false
  const timer = setTimeout(() => { timedOut = true; child.kill('SIGTERM') }, LIMITS.turnMs)
  let buffer = ''
  child.stdout.on('data', (b: Buffer) => {
    buffer += b.toString()
    let nl: number
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).trim()
      buffer = buffer.slice(nl + 1)
      if (!line) continue
      let e: CodexEvent
      try { e = JSON.parse(line) as CodexEvent }
      catch { continue } // not an event line
      if (e.type === 'turn.failed' || e.type === 'error') failure = e.error?.message ?? e.message ?? 'error'
      onEvent(e)
    }
  })
  let stderr = ''
  child.stderr.on('data', (b: Buffer) => { if (stderr.length < 4000) stderr += b.toString() })
  const code = await new Promise<number | null>((resolve) => {
    child.on('error', () => { failure ??= 'spawn'; resolve(-1) })
    child.on('exit', c => resolve(c))
  })
  clearTimeout(timer)
  const error = timedOut ? 'assistant_timeout' : failure || code !== 0 ? (failure === 'spawn' ? 'assistant_unavailable' : classify(`${failure ?? ''} ${stderr}`)) : null
  return { error }
}

export async function runCodexTurn(actor: Actor, thread: typeof assistantThreads.$inferSelect, ctx: Awaited<ReturnType<typeof resolveContext>>, opts: { emit: Emit, append: Append, text: string }): Promise<TurnResult> {
  const db = getDb()
  const [cred] = await db.select().from(assistantCodexCredentials).where(eq(assistantCodexCredentials.userId, actor.userId))
  if (!cred) fail(409, 'assistant_codex_reauth')
  const secret = decryptSecret(cred!.secret, 'assistant')
  const turn = await issueTurnToken(actor.userId, thread.id, 'codex')
  const home = await privateHome()
  let error: string | null = null
  try {
    const asAssistant = await actorFromBearer(`Bearer ${turn.token}`)
    // Codex only sees tools found mid-turn from the next message: search with this message first (assistant-transcripts 06).
    const offered = new Set(assistantTools(asAssistant, thread.extraTools, ctx?.type).map(t => t.name))
    const { extra } = await searchToolsInThread(asAssistant, thread.id, opts.text, offered)
    const tools = [...assistantTools(asAssistant, extra, ctx?.type).map(t => t.name), SEARCH_TOOLS]
    await writeFile(join(home, 'config.toml'), codexConfig({ tools, instructions: await systemPrompt(actor) }), { mode: 0o600 })
    if (cred!.kind === 'device') await writeFile(join(home, 'auth.json'), secret, { mode: 0o600 })
    const rows = await db.select({ role: assistantMessages.role, kind: assistantMessages.kind, content: assistantMessages.content }).from(assistantMessages)
      .where(eq(assistantMessages.threadId, thread.id)).orderBy(asc(assistantMessages.seq))
    // A pasted transcript is never replayed as something the person said: it was data, reviewed as a list of changes.
    const said = rows.filter(r => r.role !== 'tool' && r.content).map(r => (r.kind === 'transcript' ? { ...r, content: '[Transcripció enganxada: dades, revisades a part; no és cap petició]' } : r)).slice(-HISTORY)
    // What the person decided about what was asked earlier (confirmed, rejected…), so it is never asked again blindly.
    const decided = await db.select({ operation: assistantActions.operation, status: assistantActions.status }).from(assistantActions)
      .where(eq(assistantActions.threadId, thread.id)).orderBy(asc(assistantActions.createdAt))
    const STATUS: Record<string, string> = { pending: 'encara pendent de la persona', executing: 'en curs', confirmed: 'confirmada i feta', rejected: 'rebutjada per la persona', expired: 'caducada', failed: 'ha fallat' }
    const decisions = decided.length ? `Accions que vas demanar en aquest fil:\n${decided.map(d => `- ${d.operation}: ${STATUS[d.status] ?? d.status}`).join('\n')}\n\n` : ''
    const data = `${await contextData(actor, ctx)}\n\n`
    const prompt = data + (said.length > 1
      ? `${said.slice(0, -1).map(r => `${r.role === 'user' ? 'Persona' : 'Assistent'}: ${r.content}`).join('\n\n')}\n\n${decisions}---\nPersona: ${said.at(-1)!.content}`
      : `${decisions}${said.at(-1)?.content ?? ''}`)

    const env: Record<string, string> = { ...baseEnv(home), WHITESPRING_TURN_TOKEN: turn.token, ...(cred!.kind === 'access_token' ? { CODEX_ACCESS_TOKEN: secret } : {}) }
    let text = ''
    // One write at a time, in order: two events never race for the same message number.
    let writes: Promise<unknown> = Promise.resolve()
    const run = await execCodex(home, env, prompt, [], (e) => {
      if (e.type === 'item.completed' && e.item?.type === 'agent_message' && e.item.text) {
        text += (text ? '\n\n' : '') + e.item.text
        opts.emit({ event: 'delta', data: { text: e.item.text } })
      }
      else if (e.type === 'item.completed' && e.item?.type === 'mcp_tool_call' && e.item.tool) {
        const held = JSON.stringify(e.item.result ?? '').includes('waiting_for_confirmation')
        const status = e.item.status === 'completed' && !e.item.error ? (held ? 'pending' as const : 'done' as const) : 'error' as const
        writes = writes.then(() => opts.append({ role: 'tool', toolName: e.item!.tool, toolStatus: status }))
        opts.emit({ event: 'tool', data: { name: e.item.tool, status, resource: null } })
      }
    })
    await writes
    error = run.error
    if (text) await opts.append({ role: 'assistant', content: text })
    // The CLI may have renewed the login: keep the new one (encrypted) — only on the same connection. If the person
    // disconnected or connected again meanwhile, the old login is never written back.
    const sameConnection = and(eq(assistantCodexCredentials.userId, actor.userId), eq(assistantCodexCredentials.secret, cred!.secret))
    const renewed = cred!.kind === 'device' ? await readFile(join(home, 'auth.json'), 'utf8').catch(() => null) : null
    await db.update(assistantCodexCredentials).set({
      ...(renewed && renewed !== secret ? { secret: encryptSecret(renewed, 'assistant').value } : {}),
      lastErrorCode: error === 'assistant_codex_reauth' || error === 'assistant_codex_quota' ? error : null, updatedAt: new Date(),
    }).where(sameConnection)
    // Codes only: never the prompt, Codex's output or the token.
    if (error) console.error('[assistant] codex turn failed', error)
  }
  finally {
    // The login in clear goes first, whatever else fails afterwards.
    try { await rm(home, { recursive: true, force: true }) }
    finally {
      await turn.revoke()
      // The person's own subscription: a turn, no cost here.
      await recordTurn(db, actor.userId, 0, 0, null)
      await db.update(assistantThreads).set({ lastActivityAt: new Date() }).where(eq(assistantThreads.id, thread.id))
    }
  }
  if (error) opts.emit({ event: 'error', data: { code: error } })
  return { thread: await getThread(actor, thread.id), usage: { tokensIn: 0, tokensOut: 0, cost: null }, error }
}

/**
 * One Codex run that only answers with JSON matching `schema` (assistant-transcripts OR-5): the same closed
 * configuration, no MCP server and no tools at all, `--output-schema` for the answer. The person's credential lives
 * only in the private home of this run. Returns the parsed object.
 */
export async function extractWithCodex(actor: Actor, prompt: string, instructions: string, schema: Record<string, unknown>) {
  const db = getDb()
  const [cred] = await db.select().from(assistantCodexCredentials).where(eq(assistantCodexCredentials.userId, actor.userId))
  if (!cred) fail(409, 'assistant_codex_reauth')
  const secret = decryptSecret(cred!.secret, 'assistant')
  const home = await privateHome()
  try {
    await writeFile(join(home, 'config.toml'), codexConfig({ tools: [], instructions, noMcp: true }), { mode: 0o600 })
    await writeFile(join(home, 'schema.json'), JSON.stringify(schema), { mode: 0o600 })
    if (cred!.kind === 'device') await writeFile(join(home, 'auth.json'), secret, { mode: 0o600 })
    const env: Record<string, string> = { ...baseEnv(home), ...(cred!.kind === 'access_token' ? { CODEX_ACCESS_TOKEN: secret } : {}) }
    let last = ''
    const run = await execCodex(home, env, prompt, ['--output-schema', join(home, 'schema.json')], (e) => {
      if (e.type === 'item.completed' && e.item?.type === 'agent_message' && e.item.text) last = e.item.text
    })
    if (run.error) {
      console.error('[assistant] codex extraction failed', run.error)
      fail(502, run.error)
    }
    try { return JSON.parse(last) as unknown }
    catch { fail(502, 'assistant_provider_error') }
  }
  finally {
    await rm(home, { recursive: true, force: true })
    await recordTurn(db, actor.userId, 0, 0, null)
  }
}
