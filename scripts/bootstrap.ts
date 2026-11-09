// First-admin bootstrap. Prints a one-hour, single-use admin invitation link; refuses once an admin exists.
// Usage (in the image, any folder): whitespring-bootstrap [--email=admin@example.com] [--replace]
// Same as: node /app/dist/bootstrap.mjs …
// With --email the link only accepts that address; the password is always chosen by the person in the browser.
import { closeDb } from '../server/database'
import { createBootstrapInvitation } from '../server/services/invitations'

const baseUrl = (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')
try {
  const emailArg = process.argv.find(a => a.startsWith('--email='))?.slice('--email='.length)
  if (emailArg !== undefined && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailArg)) throw new Error('invalid --email')
  const { token } = await createBootstrapInvitation({ replace: process.argv.includes('--replace'), email: emailArg })
  console.log(`Open this link within 1 hour to create the first administrator:\n${baseUrl}/invite/${token}`)
}
catch (err) {
  const code = (err as { data?: { code?: string } }).data?.code
  const messages: Record<string, string> = {
    admin_exists: 'An administrator already exists. Bootstrap is disabled.',
    bootstrap_pending: 'A bootstrap link is already pending. Run again with --replace to revoke it and create a new one.',
  }
  console.error(messages[code ?? ''] ?? `Bootstrap failed: ${err instanceof Error ? err.message : String(err)}`)
  process.exitCode = 1
}
finally {
  await closeDb()
}
