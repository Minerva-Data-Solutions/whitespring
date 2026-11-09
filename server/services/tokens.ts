import { createHash, randomBytes } from 'node:crypto'

/** Bearer secrets (invitations, calendar feeds): 256 random bits, shown once, stored only as a SHA-256 hash. */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

export function newToken() {
  const token = randomBytes(32).toString('base64url')
  return { token, tokenHash: hashToken(token) }
}
