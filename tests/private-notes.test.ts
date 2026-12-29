// v0.49.0 OR-3 (well-done 01): the server's half of private notes. It keeps what it cannot read, for one person only.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import type { LockedKey } from '../shared/utils/well-done'
import { getDb } from '../server/database'
import { auditEvents, privateNotes, privateVaults } from '../server/database/schema'
import { loadActor } from '../server/services/access/actor'
import { createAgent } from '../server/services/agents'
import { dataExport } from '../server/services/export-data'
import { createNote, deleteNote, deleteVault, getVault, listNotes, saveVault, updateNote } from '../server/services/well-done/private-notes'
import { expectFail, givePassword, makeUser, resetDb } from './helpers'

beforeEach(resetDb)

const PASSWORD = 'contrasenya-llarga-1'
const locked = (name: string): LockedKey => ({ salt: 'c2FsdHNhbHRzYWx0c2FsdA==', iterations: 600_000, key: Buffer.from(`key locked with ${name}`).toString('base64') })
const vault = { password: PASSWORD, byPassword: locked('the password'), byRecovery: locked('the code') }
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
    await expectFail(saveVault(ana, { ...vault, password: 'una altra' }), 403, 'wrong_password')
    const created = await saveVault(ana, vault)
    expect(created).toMatchObject({ byPassword: vault.byPassword, byRecovery: vault.byRecovery, version: 1 })
    await expectFail(saveVault(ana, vault), 409, 'vault_exists')
    await expectFail(saveVault(ana, { ...vault, password: 'una altra', version: 1 }), 403, 'wrong_password')
    expect(await saveVault(ana, { ...vault, byRecovery: locked('a new code'), version: 1 })).toMatchObject({ id: created.id, version: 2, byRecovery: locked('a new code') })
    await expectFail(saveVault(ana, { ...vault, version: 1 }), 409, 'stale')
  })

  it('goes away with every note when starting again, and a tab with the old key can save nothing', async () => {
    const ana = await person('Ana'), old = await saveVault(ana, vault)
    await createNote(ana, { id: crypto.randomUUID(), vaultId: old.id, ciphertext: cipher('a') })
    await deleteVault(ana)
    expect(await getVault(ana)).toBeNull()
    expect(await getDb().select().from(privateNotes)).toEqual([])
    await saveVault(ana, vault)
    await expectFail(createNote(ana, { id: crypto.randomUUID(), vaultId: old.id, ciphertext: cipher('b') }), 409, 'vault_changed')
  })
})

describe('the notes', () => {
  it('are saved, changed and deleted by their person alone', async () => {
    const ana = await person('Ana'), admin = await person('Admin', 'admin')
    const { id: vaultId } = await saveVault(ana, vault)
    await saveVault(admin, vault)
    const id = crypto.randomUUID(), sent = { id, vaultId, ciphertext: cipher('a') }
    const note = await createNote(ana, sent)
    expect(await createNote(ana, sent), 'sent again').toEqual(note)
    await expectFail(createNote(admin, { ...sent, id: crypto.randomUUID() }), 409, 'vault_changed')
    expect(await listNotes(admin)).toEqual([])
    await expectFail(updateNote(admin, id, { ciphertext: cipher('x'), version: 1 }), 404)
    await expectFail(deleteNote(admin, id), 404)

    expect(await updateNote(ana, id, { ciphertext: cipher('b'), version: 1 })).toMatchObject({ ciphertext: cipher('b'), version: 2 })
    await expectFail(updateNote(ana, id, { ciphertext: cipher('c'), version: 1 }), 409, 'stale')
    expect(await listNotes(ana)).toMatchObject([{ id, ciphertext: cipher('b') }])
    await deleteNote(ana, id)
    expect(await listNotes(ana)).toEqual([])
    await expectFail(deleteNote(ana, id), 404)
  })

  it('leave no trace in the audit nor in the export, and agents have none', async () => {
    const admin = await person('Admin', 'admin'), { id: vaultId } = await saveVault(admin, vault)
    await createNote(admin, { id: crypto.randomUUID(), vaultId, ciphertext: cipher('secret') })
    expect(await getDb().select().from(auditEvents)).toEqual([])
    const exported = JSON.stringify(await dataExport(admin))
    for (const hidden of [cipher('secret'), vault.byPassword.key, vaultId]) expect(exported).not.toContain(hidden)

    const { agent } = await createAgent(admin, { name: 'Bot', tokenName: 't', scope: 'write', expiresInDays: 30 })
    const bot = await loadActor(agent.id)
    await expectFail(getVault(bot), 403)
    await expectFail(listNotes(bot), 403)
    expect(await getDb().select({ id: privateVaults.id }).from(privateVaults).where(eq(privateVaults.userId, bot.userId))).toEqual([])
  })
})
