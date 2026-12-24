// Draws the default icon files (public/icons/, public/favicon.ico) from the Whitespring logo (shared/utils/brand-mark.ts).
// Run once when the logo changes: `bun scripts/default-icons.ts` (uses the Chromium that Playwright installs).
import { writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { markSvg } from '../shared/utils/brand-mark'

// The logo as a file, for whoever needs it outside the app (README, a press page, another app).
await writeFile('public/icons/whitespring.svg', markSvg())

// The app icons. iOS and Android cut the corners themselves, so theirs fill the square; the maskable icon also keeps the
// coil inside the safe circle (80 % of the side).
const pngs = [
  { file: 'icon-512.png', size: 512 },
  { file: 'icon-192.png', size: 192 },
  { file: 'apple-touch-icon.png', size: 180, radius: 0 },
  { file: 'maskable-512.png', size: 512, radius: 0, scale: 0.82 },
]
const favicon = [16, 32, 48]

const browser = await chromium.launch()
const render = async (svg: string, size: number) => {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 })
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block}</style>${svg}`)
  const png = await page.screenshot({ omitBackground: true })
  await page.close()
  return png
}
for (const i of pngs) await writeFile(`public/icons/${i.file}`, await render(markSvg(i), i.size))
await writeFile('public/favicon.ico', ico(await Promise.all(favicon.map(size => render(markSvg({ size }), size))), favicon))
await browser.close()

/** An ICO file holding PNG images (every browser since IE 11 reads them). */
function ico(images: Buffer[], sizes: number[]) {
  const head = Buffer.alloc(6 + 16 * images.length)
  head.writeUInt16LE(1, 2) // type: icon
  head.writeUInt16LE(images.length, 4)
  let offset = head.length
  images.forEach((png, n) => {
    const at = 6 + 16 * n
    head.writeUInt8(sizes[n]! % 256, at) // width (0 means 256)
    head.writeUInt8(sizes[n]! % 256, at + 1)
    head.writeUInt16LE(1, at + 4) // colour planes
    head.writeUInt16LE(32, at + 6) // bits per pixel
    head.writeUInt32LE(png.length, at + 8)
    head.writeUInt32LE(offset, at + 12)
    offset += png.length
  })
  return Buffer.concat([head, ...images])
}
