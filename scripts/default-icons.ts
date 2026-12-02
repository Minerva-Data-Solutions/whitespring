// Draws the default app icons (public/icons/) from the neutral Whitespring mark (app/components/BrandMark.vue).
// Run once when the mark changes: `bun scripts/default-icons.ts` (uses the Chromium that Playwright installs).
import { chromium } from '@playwright/test'

const INK = '#342f2b', PAPER = '#f2ece0'
// `mark`: the W's share of the side. Maskable keeps it inside the safe circle (80 % of the side).
const icons = [
  { file: 'icon-512.png', size: 512, radius: 0.22, mark: 0.62 },
  { file: 'icon-192.png', size: 192, radius: 0.22, mark: 0.62 },
  { file: 'apple-touch-icon.png', size: 180, radius: 0, mark: 0.62 }, // iOS rounds it and fills transparency with black
  { file: 'maskable-512.png', size: 512, radius: 0, mark: 0.5 },
]
const svg = (i: typeof icons[number]) => {
  const pad = (24 * (1 - i.mark)) / (2 * i.mark)
  const box = 24 + 2 * pad
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${i.size}" height="${i.size}" viewBox="${-pad} ${-pad} ${box} ${box}">
    <rect x="${-pad}" y="${-pad}" width="${box}" height="${box}" rx="${box * i.radius}" fill="${INK}"/>
    <path d="M4 7l3.5 10L12 9l4.5 8L20 7" fill="none" stroke="${PAPER}" stroke-width="2.2" stroke-linecap="round"/></svg>`
}
const browser = await chromium.launch()
for (const i of icons) {
  const page = await browser.newPage({ viewport: { width: i.size, height: i.size }, deviceScaleFactor: 1 })
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block}</style>${svg(i)}`)
  await page.screenshot({ path: `public/icons/${i.file}`, omitBackground: true })
  await page.close()
}
await browser.close()
