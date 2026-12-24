// A ZIP written while it is sent (client-portal OR-5): entries stored, not compressed (the files already are), UTF-8
// names, constant memory. No ZIP64: the caller keeps the whole archive under 4 GiB.
import { createReadStream } from 'node:fs'
import { Readable } from 'node:stream'
import { crc32 } from 'node:zlib'

export interface ZipEntry { name: string, path: string, modified: Date }

const MAX_NAME_BYTES = 200
/** Device names Windows refuses as a file name, whatever the extension. */
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i

function safeName(name: string) {
  const clean = name.normalize('NFC')
    // Separators, characters Windows refuses, control and direction-override characters.
    .replace(/[/\\<>:"|?*\p{Cc}‎‏‪-‮⁦-⁩]/gu, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^[. ]+|[. ]+$/g, '') || 'fitxer'
  const dot = clean.lastIndexOf('.')
  const cut = dot > 0 && clean.length - dot <= 16 ? dot : clean.length
  let stem = clean.slice(0, cut)
  const extension = clean.slice(cut)
  if (RESERVED.test(stem.split('.')[0]!)) stem = `_${stem}`
  const letters = [...stem]
  while (Buffer.byteLength(letters.join('') + extension) > MAX_NAME_BYTES) letters.pop()
  return { stem: letters.join(''), extension }
}

/** Names that unpack on any system, without paths, and each one different (ignoring case, as Mac and Windows do). */
export function safeNames(names: string[]) {
  const taken = new Set<string>()
  return names.map((name) => {
    const { stem, extension } = safeName(name)
    let free = stem + extension
    for (let n = 2; taken.has(free.toLowerCase()); n++) free = `${stem} (${n})${extension}`
    taken.add(free.toLowerCase())
    return free
  })
}

async function measure(path: string) {
  let crc = 0
  let size = 0
  for await (const chunk of createReadStream(path)) {
    crc = crc32(chunk as Buffer, crc)
    size += (chunk as Buffer).length
  }
  return { crc, size }
}

/** A record of the format: little-endian fields of two or four bytes, in order. */
function record(...fields: [2 | 4, number][]) {
  const out = Buffer.alloc(fields.reduce((n, [bytes]) => n + bytes, 0))
  fields.reduce((at, [bytes, value]) => bytes === 2 ? out.writeUInt16LE(value, at) : out.writeUInt32LE(value, at), 0)
  return out
}

/** What the local header and the central directory say alike about an entry. */
function describe(name: Buffer, modified: Date, { crc, size }: { crc: number, size: number }) {
  const time = (modified.getHours() << 11) | (modified.getMinutes() << 5) | (modified.getSeconds() >> 1)
  const date = (Math.max(0, modified.getFullYear() - 1980) << 9) | ((modified.getMonth() + 1) << 5) | modified.getDate()
  // Version needed, flags (names are UTF-8), method (stored), time, date, CRC, both sizes, name length, no extra field.
  return record([2, 20], [2, 0x0800], [2, 0], [2, time], [2, date], [4, crc], [4, size], [4, size], [2, name.length], [2, 0])
}

async function* archive(entries: ZipEntry[]) {
  const directory: Buffer[] = []
  let offset = 0
  for (const entry of entries) {
    const name = Buffer.from(entry.name)
    // Each file is read twice, so its CRC and size go before its bytes: every unpacker takes that.
    const measured = await measure(entry.path)
    const about = describe(name, entry.modified, measured)
    const header = Buffer.concat([record([4, 0x04034B50]), about, name])
    yield header
    yield* createReadStream(entry.path)
    // Made on Unix (3), so the permissions that follow (a plain readable file) are honoured.
    directory.push(record([4, 0x02014B50], [2, (3 << 8) | 20]), about, record([2, 0], [2, 0], [2, 0], [4, (0o100644 << 16) >>> 0], [4, offset]), name)
    offset += header.length + measured.size
  }
  const central = Buffer.concat(directory)
  yield central
  yield record([4, 0x06054B50], [2, 0], [2, 0], [2, entries.length], [2, entries.length], [4, central.length], [4, offset], [2, 0])
}

/** The archive as a stream: nothing is read before it is asked for, and destroying it closes the open file. */
export const zipStream = (entries: ZipEntry[]) => Readable.from(archive(entries))
