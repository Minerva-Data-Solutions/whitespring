// Optional antivirus (v0.6.0, portal-client 03/04): a minimal clamd client speaking INSTREAM over TCP, with no new
// dependency. Enabled only when CLAMD_HOST is set; ClamAV (GPL-2.0) runs as a separate container, never in the
// bundle. Fail-closed: when enabled and clamd does not answer in time, the upload is refused (`scan_unavailable`).
import { createReadStream } from 'node:fs'
import { connect } from 'node:net'
import { fail } from './errors'

export interface ClamdConfig { host: string, port: number, timeoutMs: number }

export function clamdConfig(env: Record<string, string | undefined> = process.env): ClamdConfig | null {
  if (!env.CLAMD_HOST) return null
  return { host: env.CLAMD_HOST, port: Number(env.CLAMD_PORT ?? 3310), timeoutMs: Number(env.CLAMD_TIMEOUT_MS ?? 30_000) }
}

export type ScanVerdict = { status: 'clean' } | { status: 'infected', signature: string }

/**
 * Stream a file to clamd: `zINSTREAM\0`, then chunks prefixed with a 4-byte big-endian length, then a zero-length
 * chunk. Answers `stream: OK` or `stream: <name> FOUND`; anything else (size limit, error, timeout) throws
 * `scan_unavailable`.
 */
export async function scanFile(path: string, config: ClamdConfig): Promise<ScanVerdict> {
  const reply = await new Promise<string>((resolve, reject) => {
    const socket = connect({ host: config.host, port: config.port })
    const chunks: Buffer[] = []
    const timer = setTimeout(() => { socket.destroy(); reject(new Error('timeout')) }, config.timeoutMs)
    const done = (err?: Error) => { clearTimeout(timer); if (err) reject(err) }
    socket.on('error', done)
    socket.on('data', (c: Buffer | string) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)))
    socket.on('end', () => { clearTimeout(timer); resolve(Buffer.concat(chunks).toString('utf8').replace(/\0/g, '').trim()) })
    socket.on('connect', async () => {
      try {
        socket.write('zINSTREAM\0')
        for await (const chunk of createReadStream(path, { highWaterMark: 64 * 1024 }) as AsyncIterable<Buffer>) {
          const len = Buffer.alloc(4)
          len.writeUInt32BE(chunk.length)
          if (!socket.write(Buffer.concat([len, chunk]))) await new Promise(r => socket.once('drain', r))
        }
        // Zero-length chunk: end of stream. No half-close: clamd answers and closes, and some runtimes drop data
        // written together with end().
        socket.write(Buffer.alloc(4))
      }
      catch (err) { socket.destroy(); done(err as Error) }
    })
  }).catch(() => fail(503, 'scan_unavailable'))
  if (reply === 'stream: OK') return { status: 'clean' }
  const found = /^stream: (.+) FOUND$/.exec(reply)
  if (found) return { status: 'infected', signature: found[1]!.slice(0, 200) }
  // e.g. "INSTREAM size limit exceeded. ERROR": clamd's StreamMaxLength is below our upload limit.
  return fail(503, 'scan_unavailable')
}
