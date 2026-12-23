// v0.46.0: pages and API answers leave compressed (server/utils/compress.ts).
import { Readable } from 'node:stream'
import { brotliDecompressSync, gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { compressBody, encodingFor, textOf } from '../server/utils/compress'

describe('response compression (v0.46.0)', () => {
  it('brotli when the browser takes it, then gzip, or nothing', () => {
    expect(encodingFor('gzip, deflate, br, zstd')).toBe('br')
    expect(encodingFor('gzip;q=1.0, br;q=0')).toBe('gzip')
    expect(encodingFor('identity')).toBeNull()
    expect(encodingFor(undefined)).toBeNull()
  })

  it('only text worth compressing: never streams, files or small answers', () => {
    const rows = Array.from({ length: 200 }, (_, i) => ({ id: i, title: 'Tasca' }))
    expect(textOf(rows)).toBe(JSON.stringify(rows))
    expect(textOf('x'.repeat(2000))).toHaveLength(2000)
    for (const body of [null, undefined, { ok: true }, 'short', Readable.from(['x'.repeat(5000)]), Buffer.alloc(5000), new Response('x'.repeat(5000))]) expect(textOf(body)).toBeNull()
  })

  it('comes back whole', async () => {
    const text = JSON.stringify({ title: 'Prova d\'accents: àéí·ç '.repeat(200) })
    expect(brotliDecompressSync(await compressBody(text, 'br', 4)).toString()).toBe(text)
    expect(gunzipSync(await compressBody(text, 'gzip', 4)).toString()).toBe(text)
  })
})
