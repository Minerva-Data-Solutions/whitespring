// A person's own ChatGPT credential for Codex (agent-chat 08, via 2). Stored encrypted; only its existence leaves here.
import { eq } from 'drizzle-orm'
import { getDb } from '../../database'
import { assistantCodexCredentials } from '../../database/schema'

export async function codexConnected(userId: string) {
  const [c] = await getDb().select({ userId: assistantCodexCredentials.userId }).from(assistantCodexCredentials).where(eq(assistantCodexCredentials.userId, userId))
  return !!c
}
