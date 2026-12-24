// The ZIP the portal hands out (client-portal OR-5): stored, streamed, safe names, opened by the system's unzip.
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Writable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { once } from 'node:events'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { safeNames, zipStream } from '../server/services/zip'

let dir: string
beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'zip-')) })
afterAll(() => rm(dir, { recursive: true, force: true }))

const stored = async (name: string, data: Buffer) => {
  const path = join(dir, `${Math.random().toString(36).slice(2)}.bin`)
  await writeFile(path, data)
  return { name, path, modified: new Date('2026-12-24T10:30:00Z') }
}
async function written(entries: Awaited<ReturnType<typeof stored>>[]) {
  const chunks: Buffer[] = []
  await pipeline(zipStream(entries), new Writable({ write(chunk, _e, done) { chunks.push(chunk); done() } }))
  const zip = join(dir, `${chunks.length}-${Math.random().toString(36).slice(2)}.zip`)
  await writeFile(zip, Buffer.concat(chunks))
  return { zip, chunks }
}

describe('zip', () => {
  it('is opened by the system unzip with every byte and name intact, UTF-8 included', async () => {
    const big = randomBytes(3 * 1024 * 1024)
    const { zip, chunks } = await written([await stored('Portada núvol · «final».png', big), await stored('buit.txt', Buffer.alloc(0)), await stored('notes.txt', Buffer.from('hola'))])
    expect(execFileSync('unzip', ['-t', zip]).toString()).toContain('No errors detected')
    const out = join(dir, 'out')
    execFileSync('unzip', ['-q', zip, '-d', out])
    expect((await readdir(out)).map(n => n.normalize('NFC')).sort()).toEqual(['Portada núvol · «final».png', 'buit.txt', 'notes.txt'])
    expect(await readFile(join(out, 'notes.txt'), 'utf8')).toBe('hola')
    expect((await readFile(join(out, (await readdir(out)).find(n => n.startsWith('Portada'))!))).equals(big)).toBe(true)
    // Read and written in pieces, never a whole file at once.
    expect(Math.max(...chunks.map(c => c.length))).toBeLessThanOrEqual(64 * 1024)
  })

  it('closes its files when the reader goes away', async () => {
    const entries = await Promise.all([1, 2, 3].map(async n => stored(`${n}.bin`, randomBytes(1024 * 1024))))
    const open = () => readdirSync('/dev/fd').length
    const before = open()
    const stream = zipStream(entries)
    await once(stream, 'readable')
    stream.read()
    await once(stream, 'readable')
    stream.destroy()
    await once(stream, 'close')
    await expect.poll(open).toBeLessThanOrEqual(before)
  })

  it('makes names safe and unique, keeping the extension', () => {
    expect(safeNames(['Portada.png', 'portada.png', 'Portada.png'])).toEqual(['Portada.png', 'portada (2).png', 'Portada (3).png'])
    expect(safeNames(['../../etc/passwd', '..\\boot.ini', '.env', 'a\u0000b\nc.txt', 'what?<now>:"x"|*.pdf'])).toEqual(['_._etc_passwd', '_boot.ini', 'env', 'a_b_c.txt', 'what__now___x___.pdf'])
    expect(safeNames(['CON', 'nul.txt', 'com1.png', 'console.txt'])).toEqual(['_CON', '_nul.txt', '_com1.png', 'console.txt'])
    expect(safeNames(['', '...', ' . ', 'fin. ', 'rtl\u202Egpj.exe'])).toEqual(['fitxer', 'fitxer (2)', 'fitxer (3)', 'fin', 'rtl_gpj.exe'])
    const [long] = safeNames([`${'à'.repeat(300)}.docx`])
    expect(long!.endsWith('.docx')).toBe(true)
    expect(Buffer.byteLength(long!)).toBeLessThanOrEqual(200)
  })
})
