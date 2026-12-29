// v0.49.0 OR-3 (well-done 01): the server's half of private notes. It keeps what it cannot read, for one person only.
import { eq, sql } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import type { LockedKey } from '../shared/utils/well-done'
import { getDb } from '../server/database'
import { account, auditEvents, privateNotes, privateVaults } from '../server/database/schema'
import { loadActor, type Actor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { dataExport } from '../server/services/export-data'
import { createNote, deleteNote, getVault, listNotes, restartVault, saveVault, updateNote } from '../server/services/well-done/private-notes'
import { expectFail, givePassword, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

const PASSWORD = 'contrasenya-llarga-1'
const locked = (name: string): LockedKey => ({ salt: 'c2FsdHNhbHRzYWx0c2FsdA==', iterations: 600_000, key: Buffer.from(`key locked with ${name}`).toString('base64') })
const vault = { password: PASSWORD, byPassword: locked('the password'), byRecovery: locked('the code') }
/** From that person's own page. */
const save = (actor: Actor, input: Omit<Parameters<typeof saveVault>[1], 'userId'>) => saveVault(actor, { ...input, userId: actor.userId })
/** Until someone waits for a row another transaction holds. */
const waitForLock = () => expect.poll(async () => (await getDb().execute(sql`select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`)).rows.length).toBeGreaterThan(0)
const cipher = (text: string) => Buffer.from(`sealed ${text}`).toString('base64')

async function person(name: string, role: 'admin' | 'member' = 'member') {
  const actor = await makeUser(role, name)
  await givePassword(actor, PASSWORD)
  return actor
}

describe('the vault', () => {
  it('is created once, with the right password, and locked again with its version', async () => {
    const ana = await person('Ana')
    expect(await getVault(ana)).toBeNull()
    await expectFail(save(ana, { ...vault, password: 'una altra' }), 403, 'wrong_password')
    const created = await save(ana, vault)
    expect(created).toMatchObject({ byPassword: vault.byPassword, byRecovery: vault.byRecovery, version: 1 })
    await expectFail(save(ana, vault), 409, 'vault_exists')
    await expectFail(save(ana, { ...vault, password: 'una altra', known: created }), 403, 'wrong_password')
    expect(await save(ana, { ...vault, byRecovery: locked('a new code'), known: created })).toMatchObject({ id: created.id, version: 2, byRecovery: locked('a new code') })
    await expectFail(save(ana, { ...vault, known: created }), 409, 'stale')
  })

  it('goes away with every note when starting again, and a tab with the old key can save nothing', async () => {
    const ana = await person('Ana'), old = await save(ana, vault)
    await createNote(ana, { id: crypto.randomUUID(), vaultId: old.id, ciphertext: cipher('a') })
    await expectFail(restartVault(ana, { password: 'una altra', known: old }), 403, 'wrong_password')
    expect(await getVault(ana)).toMatchObject({ id: old.id })
    await restartVault(ana, { password: PASSWORD, known: (await getVault(ana))! })
    expect(await getVault(ana)).toBeNull()
    expect(await getDb().select().from(privateNotes)).toEqual([])
    const current = await save(ana, vault)
    await expectFail(createNote(ana, { id: crypto.randomUUID(), vaultId: old.id, ciphertext: cipher('b') }), 409, 'vault_changed')
    // Both count from 1: only their ids tell them apart.
    expect(current.version).toBe(old.version)
    await expectFail(save(ana, { ...vault, byPassword: locked('the old one'), known: old }), 409, 'vault_changed')
    await expectFail(restartVault(ana, { password: PASSWORD, known: old }), 409, 'vault_changed')
    expect(await getVault(ana)).toEqual(current)
  })
})

describe('a page from before', () => {
  it('cannot delete a vault recovered meanwhile, nor lock one for whoever signed in after', async () => {
    const ana = await person('Ana'), biel = await person('Biel'), old = await save(ana, vault)
    const recovered = await save(ana, { ...vault, byPassword: locked('the new password'), known: old })
    await expectFail(restartVault(ana, { password: PASSWORD, known: old }), 409, 'stale')
    expect(await getVault(ana)).toEqual(recovered)
    await expectFail(saveVault(biel, { ...vault, userId: ana.userId }), 403, 'forbidden')
    expect(await getVault(biel)).toBeNull()
  })

  it('cannot start again over a note written, changed or deleted since', async () => {
    const ana = await person('Ana'), { id: vaultId } = await save(ana, vault), id = crypto.randomUUID()
    const changes = [
      () => createNote(ana, { id, vaultId, ciphertext: cipher('a') }),
      () => updateNote(ana, id, { vaultId, ciphertext: cipher('b'), version: 1 }),
      () => deleteNote(ana, id, { vaultId, version: 2 }),
    ]
    for (const change of changes) {
      const seen = (await getVault(ana))!
      await change()
      await expectFail(restartVault(ana, { password: PASSWORD, known: seen }), 409, 'stale')
    }
    await restartVault(ana, { password: PASSWORD, known: (await getVault(ana))! })
    expect(await getVault(ana)).toBeNull()
  })

  it('is not given the notes of another vault than the one it has the key of', async () => {
    const ana = await person('Ana'), old = await save(ana, vault)
    expect(await listNotes(ana, old.id)).toEqual([])
    await restartVault(ana, { password: PASSWORD, known: old })
    await expectFail(listNotes(ana, old.id), 409, 'vault_changed')
    const current = await save(ana, vault)
    await createNote(ana, { id: crypto.randomUUID(), vaultId: current.id, ciphertext: cipher('new') })
    await expectFail(listNotes(ana, old.id), 409, 'vault_changed')
    expect(await listNotes(ana, current.id)).toHaveLength(1)
    const [note] = await listNotes(ana, current.id)
    await expectFail(updateNote(ana, note!.id, { vaultId: old.id, ciphertext: cipher('old key'), version: 1 }), 409, 'vault_changed')
    await expectFail(deleteNote(ana, note!.id, { vaultId: old.id, version: 1 }), 409, 'vault_changed')
    expect(await listNotes(ana, current.id)).toEqual([note])
  })

  it('does nothing with a password changed while it was being checked', async () => {
    const ana = await person('Ana'), old = await save(ana, vault)
    // The new password is being saved: the check reads the one from before, and its turn comes once the new one is there.
    const restarting = await getDb().transaction(async (tx) => {
      await tx.update(account).set({ password: 'the hash of another one' }).where(eq(account.userId, ana.userId))
      const running = expectFail(restartVault(ana, { password: PASSWORD, known: old }), 403, 'wrong_password')
      await waitForLock()
      return { running }
    })
    await restarting.running
    expect(await getVault(ana)).toEqual(old)
  })
})

describe('the notes', () => {
  it('are saved, changed and deleted by their person alone', async () => {
    const ana = await person('Ana'), admin = await person('Admin', 'admin')
    const { id: vaultId } = await save(ana, vault)
    const theirs = await save(admin, vault)
    const id = crypto.randomUUID(), sent = { id, vaultId, ciphertext: cipher('a') }
    const note = await createNote(ana, sent)
    expect(await createNote(ana, sent), 'sent again').toEqual(note)
    await expectFail(createNote(admin, { ...sent, id: crypto.randomUUID() }), 409, 'vault_changed')
    expect(await listNotes(admin, theirs.id)).toEqual([])
    await expectFail(listNotes(admin, vaultId), 409, 'vault_changed')
    await expectFail(updateNote(admin, id, { vaultId: theirs.id, ciphertext: cipher('x'), version: 1 }), 404)
    await expectFail(updateNote(admin, id, { vaultId, ciphertext: cipher('x'), version: 1 }), 409, 'vault_changed')
    await expectFail(deleteNote(admin, id, { vaultId: theirs.id, version: 1 }), 404)

    expect(await updateNote(ana, id, { vaultId, ciphertext: cipher('b'), version: 1 })).toMatchObject({ ciphertext: cipher('b'), version: 2 })
    await expectFail(updateNote(ana, id, { vaultId, ciphertext: cipher('c'), version: 1 }), 409, 'stale')
    expect(await listNotes(ana, vaultId)).toMatchObject([{ id, ciphertext: cipher('b') }])
    await expectFail(deleteNote(ana, id, { vaultId, version: 1 }), 409, 'stale')
    await deleteNote(ana, id, { vaultId, version: 2 })
    expect(await listNotes(ana, vaultId)).toEqual([])
    await expectFail(deleteNote(ana, id, { vaultId, version: 2 }), 404)
  })

  it('leave no trace in the audit nor in the export, and agents have none', async () => {
    const admin = await person('Admin', 'admin'), { id: vaultId } = await save(admin, vault)
    await createNote(admin, { id: crypto.randomUUID(), vaultId, ciphertext: cipher('secret') })
    expect(await getDb().select().from(auditEvents)).toEqual([])
    const exported = JSON.stringify(await dataExport(admin))
    for (const hidden of [cipher('secret'), vault.byPassword.key, vaultId]) expect(exported).not.toContain(hidden)

    const { agent } = await createAgent(admin, { name: 'Bot', tokenName: 't', scope: 'write', expiresInDays: 30 })
    const bot = await loadActor(agent.id)
    await expectFail(getVault(bot), 403)
    await expectFail(listNotes(bot, vaultId), 403)
    expect(await getDb().select({ id: privateVaults.id }).from(privateVaults).where(eq(privateVaults.userId, bot.userId))).toEqual([])
  })
})
