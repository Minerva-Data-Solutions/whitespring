import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// The database is recreated by `bun e2e/seed.ts` before Playwright starts (see the test:e2e script), so the server
// never sees its database dropped under it. Here we only check that it ran.
export default function globalSetup() {
  if (!existsSync('e2e/.state/creds.json')) throw new Error('run `bun e2e/seed.ts` first (bun run test:e2e does it)')
  checkBundle()
}

/**
 * The browser bundle carries no map or graph-layout code from the chart library (accounting-treasury OR-5a, research
 * 19): only the subpath imports of @unovis reach Vite. The one allowed trace is @unovis/vue's global stylesheet, which
 * names its map components in CSS selectors (`[data-vis-leaflet-map]`, `[data-vis-leaflet-flow-map]`).
 */
function checkBundle(dir = '.output/public/_nuxt') {
  if (!existsSync(dir)) throw new Error('no production build: run `bun run build` first')
  const found = readdirSync(dir, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => join(f.parentPath, f.name)).filter((path) => {
    const text = readFileSync(path, 'utf8').replace(/data-vis-leaflet-[a-z-]+/g, '')
    return /elkjs|maplibre|leaflet/i.test(text)
  })
  if (found.length) throw new Error(`the build carries map or graph-layout code (elkjs, MapLibre, Leaflet): ${found.join(', ')}`)
}
