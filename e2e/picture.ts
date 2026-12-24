// A small drawn web page as a PNG, for the file versions of the fixtures: flat blocks only, so it needs no asset file.
import { deflateSync } from 'node:zlib'

const WIDTH = 800
const HEIGHT = 900
type Rect = [x: number, y: number, w: number, h: number, colour: number]

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function chunk(type: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  let crc = 0xFFFFFFFF
  for (const byte of body) crc = CRC[(crc ^ byte) & 0xFF]! ^ (crc >>> 8)
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE((crc ^ 0xFFFFFFFF) >>> 0, body.length + 4)
  return out
}

/** Version 2 moves the three products to the top. */
export function picture(version: 1 | 2): Buffer {
  const shelf = version === 1 ? 620 : 120
  const hero = version === 1 ? 110 : 420
  const rects: Rect[] = [
    [0, 0, WIDTH, HEIGHT, 0xF7F1E6], [40, 40, 220, 30, 0x3A2D22], [0, hero, WIDTH, 440, 0xDFE5DC],
    [60, hero + 90, 300, 40, 0x3A2D22], [60, hero + 150, 240, 40, 0x3A2D22], [60, hero + 240, 200, 56, 0xB5673A],
    [420, hero + 230, 320, 26, 0xB5673A], [450, hero + 256, 18, 150, 0xB5673A], [690, hero + 256, 18, 150, 0xB5673A],
    ...[40, 290, 540].flatMap((x): Rect[] => [[x, shelf, 220, 200, 0xD5DBE3], [x + 30, shelf + 90, 160, 14, 0xB5673A], [x, shelf + 220, 150, 18, 0x3A2D22]]),
    [0, HEIGHT - 70, WIDTH, 70, 0x3A2D22],
  ]
  // One filter byte (0 = none) before each row of RGB pixels.
  const rows = Buffer.alloc((WIDTH * 3 + 1) * HEIGHT)
  for (const [x, y, w, h, colour] of rects) {
    for (let row = y; row < Math.min(y + h, HEIGHT); row++) {
      for (let col = x; col < Math.min(x + w, WIDTH); col++) rows.writeUIntBE(colour, row * (WIDTH * 3 + 1) + 1 + col * 3, 3)
    }
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(WIDTH, 0)
  header.writeUInt32BE(HEIGHT, 4)
  header.set([8, 2, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}
