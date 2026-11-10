// v0.6.0 portal-client OR-3: strict types for client uploads, no macros, optional antivirus (fail-closed), quotas.
import { readdir } from 'node:fs/promises'
import { createServer, type Server } from 'node:net'
import { Readable } from 'node:stream'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents, files } from '../server/database/schema'
import { saveClient } from '../server/services/clients'
import { assertCanUpload, CLIENT_UPLOADS_PER_HOUR, getClientQuota, reserveQuota, setClientQuota } from '../server/services/client-quota'
import { storeFile, storeStream } from '../server/services/files'
import { updateSettings } from '../server/services/settings'
import { expectFail, makeUser, resetDb } from './helpers'

beforeEach(resetDb)
afterEach(() => { delete process.env.CLAMD_HOST; delete process.env.CLAMD_PORT; delete process.env.CLAMD_TIMEOUT_MS })

/** A ZIP local file header for `name`, followed by `data` (stored). Enough for content sniffing. */
const zipEntry = (name: string, data = '') => {
  const h = Buffer.alloc(30)
  h.write('PK\x03\x04', 0, 'latin1')
  h.writeUInt16LE(Buffer.byteLength(name), 26)
  return Buffer.concat([h, Buffer.from(name), Buffer.from(data)])
}
const docx = (extra: Buffer[] = []) => Buffer.concat([zipEntry('[Content_Types].xml', '<Types/>'), zipEntry('word/document.xml', '<w/>'), ...extra])
const odt = () => Buffer.concat([zipEntry('mimetype', 'application/vnd.oasis.opendocument.text'), zipEntry('content.xml', '<x/>')])
const EICAR = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'

describe('upload policies (portal-client 03/06)', () => {
  it('client uploads: real office documents, images, PDF and plain text only; no generic ZIP, no HTML-as-text', async () => {
    expect((await storeFile(docx(), 'brief.docx', { policy: 'client' })).mimeType).toContain('wordprocessingml')
    expect((await storeFile(odt(), 'brief.odt', { policy: 'client' })).mimeType).toBe('application/vnd.oasis.opendocument.text')
    expect((await storeFile(Buffer.from('a;b\n1;2\n'), 'data.csv', { policy: 'client' })).mimeType).toBe('text/csv')
    await expectFail(storeFile(zipEntry('anything.exe', 'MZ'), 'pack.zip', { policy: 'client' }), 400, 'file_type_not_allowed')
    await expectFail(storeFile(zipEntry('anything.exe', 'MZ'), 'fake.docx', { policy: 'client' }), 400, 'file_type_not_allowed')
    await expectFail(storeFile(Buffer.from('<script>alert(1)</script>'), 'page.html', { policy: 'client' }), 400, 'file_type_not_allowed')
    // The team keeps ZIP and any UTF-8 text (served as an attachment).
    expect((await storeFile(zipEntry('site/index.html', '<p/>'), 'site.zip')).mimeType).toBe('application/zip')
  })

  it('office files with macros are refused for everyone, also when the marker is split across chunks', async () => {
    const withVba = docx([zipEntry('word/vbaProject.bin', 'x')])
    await expectFail(storeFile(withVba, 'report.docx'), 400, 'file_type_not_allowed')
    await expectFail(storeFile(docx(), 'report.docm'), 400, 'file_type_not_allowed')
    await expectFail(storeFile(Buffer.concat([odt(), zipEntry('Basic/script-lc.xml', '<s/>')]), 'calc.ods', { policy: 'client' }), 400, 'file_type_not_allowed')
    const at = withVba.indexOf('vbaProject') + 4
    await expectFail(storeStream(Readable.from([withVba.subarray(0, at), withVba.subarray(at)]), 'split.docx'), 400, 'file_type_not_allowed')
    const left = (await readdir(process.env.FILES_DIR!, { recursive: true })).filter(f => String(f).endsWith('.part'))
    expect(left).toEqual([])
  })
})

describe('optional antivirus (INSTREAM, fail-closed)', () => {
  let server: Server | undefined
  const sockets = new Set<import('node:net').Socket>()
  const track = (sock: import('node:net').Socket) => { sockets.add(sock); sock.on('close', () => sockets.delete(sock)) }
  const stop = () => new Promise<void>((r) => { for (const s of sockets) s.destroy(); server ? server.close(() => r()) : r(); server = undefined })
  const fakeClamd = (reply?: string) => new Promise<number>((resolve) => {
    server = createServer((sock) => {
      track(sock)
      let buf = Buffer.alloc(0)
      sock.on('data', (c) => {
        buf = Buffer.concat([buf, c])
        if (buf.subarray(-4).equals(Buffer.alloc(4))) {
          let data = Buffer.alloc(0)
          let i = 'zINSTREAM\0'.length
          while (i + 4 <= buf.length) {
            const n = buf.readUInt32BE(i)
            if (!n) break
            data = Buffer.concat([data, buf.subarray(i + 4, i + 4 + n)])
            i += 4 + n
          }
          sock.end(`${reply ?? (data.includes(EICAR) ? 'stream: Eicar-Test-Signature FOUND' : 'stream: OK')}\0`)
        }
      })
    }).listen(0, '127.0.0.1', () => resolve((server!.address() as { port: number }).port))
  })
  afterEach(stop)

  it('without CLAMD_HOST nothing is scanned and the file says so', async () => {
    expect((await storeFile(Buffer.from('hola'), 'a.txt')).scanStatus).toBe('not_scanned')
  })

  it('clean files are stored as clean; infected ones are refused, audited and leave nothing on disk', async () => {
    process.env.CLAMD_HOST = '127.0.0.1'
    process.env.CLAMD_PORT = String(await fakeClamd())
    const admin = await makeUser('admin')
    expect((await storeFile(Buffer.from('hola, net'), 'ok.txt', { actor: admin })).scanStatus).toBe('clean')
    const stored = async () => (await readdir(process.env.FILES_DIR!, { recursive: true })).filter(f => /[0-9a-f]{32}(\.part)?$/.test(String(f))).length
    const before = await stored()
    await expectFail(storeFile(Buffer.from(EICAR), 'eicar.txt', { actor: admin }), 400, 'file_infected')
    expect(await stored()).toBe(before)
    const [a] = await getDb().select().from(auditEvents).where(eq(auditEvents.action, 'file.infected'))
    expect(a!.changes).toMatchObject({ name: 'eicar.txt', signature: 'Eicar-Test-Signature' })
  })

  it('fail-closed: clamd down, too slow or refusing the size → 503 scan_unavailable', async () => {
    process.env.CLAMD_HOST = '127.0.0.1'
    process.env.CLAMD_PORT = '1' // nothing listens there
    await expectFail(storeFile(Buffer.from('x'), 'a.txt'), 503, 'scan_unavailable')
    process.env.CLAMD_PORT = String(await fakeClamd('INSTREAM size limit exceeded. ERROR'))
    await expectFail(storeFile(Buffer.from('x'), 'a.txt'), 503, 'scan_unavailable')
    await stop()
    server = createServer(track) // accepts and never answers
    await new Promise<void>(r => server!.listen(0, '127.0.0.1', () => r()))
    process.env.CLAMD_PORT = String((server.address() as { port: number }).port)
    process.env.CLAMD_TIMEOUT_MS = '200'
    await expectFail(storeFile(Buffer.from('x'), 'a.txt'), 503, 'scan_unavailable')
  })
})

describe('client quota and upload rate (portal-client 03)', () => {
  async function seed() {
    const admin = await makeUser('admin')
    const member = await makeUser('member')
    const acme = await saveClient(admin, { name: 'Acme', locale: 'ca', status: 'active' })
    const add = (bytes: number, by = admin.userId) => getDb().insert(files).values({
      storageKey: crypto.randomUUID().replace(/-/g, ''), originalName: 'f', mimeType: 'application/pdf', sizeBytes: bytes, sha256: '0'.repeat(64),
      ownerType: 'deliverable_version', ownerId: crypto.randomUUID(), createdBy: by, clientAccountId: acme.id,
    })
    return { admin, member, acme, add }
  }

  it('the default is 1 GB per account, an admin can override it per client, and usage counts every client file', async () => {
    const { admin, member, acme, add } = await seed()
    expect(await getClientQuota(member, acme.id)).toEqual({ limitBytes: 1_000_000_000, usedBytes: 0, overridden: false })
    await add(400)
    await expectFail(setClientQuota(member, acme.id, 500), 403)
    expect(await setClientQuota(admin, acme.id, 500)).toEqual({ limitBytes: 500, usedBytes: 400, overridden: true })
    await expectFail(assertCanUpload(admin, acme.id, 200), 413, 'quota_exceeded')
    await expectFail(getDb().transaction(tx => reserveQuota(tx, acme.id, 101)), 413, 'quota_exceeded')
    await getDb().transaction(tx => reserveQuota(tx, acme.id, 100))
    await setClientQuota(admin, acme.id, null)
    await updateSettings(admin, { clientFileQuotaBytes: 450 })
    expect(await getClientQuota(admin, acme.id)).toEqual({ limitBytes: 450, usedBytes: 400, overridden: false })
  })

  it(`at most ${CLIENT_UPLOADS_PER_HOUR} client uploads per user and hour`, async () => {
    const { member, acme, add } = await seed()
    for (let i = 0; i < CLIENT_UPLOADS_PER_HOUR; i++) await add(1, member.userId)
    await expectFail(assertCanUpload(member, acme.id), 429, 'upload_rate_limited')
  })
})
