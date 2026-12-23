import { promisify } from 'node:util'
import { brotliCompress, constants, gzip } from 'node:zlib'

const brotli = promisify(brotliCompress)
const gz = promisify(gzip)
export type Encoding = 'br' | 'gzip'

/** Under this a compressed answer saves nothing: it already fits in the first packets. */
const MIN_BYTES = 1024

/** The encoding to answer with, from `Accept-Encoding`: brotli, then gzip, or none. */
export function encodingFor(accept: string | undefined): Encoding | null {
  const offered = (accept ?? '').toLowerCase().split(',').map(x => x.trim().split(/\s*;\s*q=/)).filter(([, q]) => q === undefined || Number(q) > 0).map(([name]) => name)
  return offered.includes('br') ? 'br' : offered.includes('gzip') ? 'gzip' : null
}

/**
 * What a handler returned as the text that would be sent, when it is worth compressing: a string (a page, a CSV) or
 * plain data (JSON). Null for streams, files, bytes and anything small.
 */
export function textOf(body: unknown): string | null {
  const text = typeof body === 'string' ? body : isPlainData(body) ? JSON.stringify(body) : null
  return text !== null && text.length >= MIN_BYTES ? text : null
}

function isPlainData(body: unknown): body is object {
  if (typeof body !== 'object' || body === null) return false
  const proto = Object.getPrototypeOf(body)
  return Array.isArray(body) || proto === Object.prototype || proto === null
}

export const compressBody = (text: string, encoding: Encoding, quality: number): Promise<Buffer> => encoding === 'br'
  ? brotli(text, { params: { [constants.BROTLI_PARAM_QUALITY]: quality, [constants.BROTLI_PARAM_SIZE_HINT]: Buffer.byteLength(text) } })
  : gz(text, { level: Math.min(quality + 2, 9) })
