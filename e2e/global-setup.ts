import { existsSync } from 'node:fs'

// The database is recreated by `bun e2e/seed.ts` before Playwright starts (see the test:e2e script), so the server
// never sees its database dropped under it. Here we only check that it ran.
export default function globalSetup() {
  if (!existsSync('e2e/.state/creds.json')) throw new Error('run `bun e2e/seed.ts` first (bun run test:e2e does it)')
}
