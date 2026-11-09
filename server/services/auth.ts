import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { eq } from 'drizzle-orm'
import { getDb } from '../database'
import * as schema from '../database/schema'

function build() {
  const baseURL = process.env.APP_URL ?? 'http://localhost:3000'
  return betterAuth({
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL,
    trustedOrigins: [baseURL],
    database: drizzleAdapter(getDb(), { provider: 'pg', schema, transaction: true }),
    // Invite-only: no public sign-up. Accounts are created by acceptInvitation().
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 10, revokeSessionsOnPasswordReset: true },
    disabledPaths: ['/sign-up/email'],
    // No admin plugin on purpose: its HTTP surface includes impersonation, which would expose personal areas.
    user: {
      additionalFields: {
        role: { type: 'string', required: false, input: false },
        banned: { type: 'boolean', required: false, input: false },
      },
    },
    rateLimit: { enabled: process.env.NODE_ENV === 'production', storage: 'database', modelName: 'rateLimit' },
    advanced: {
      useSecureCookies: baseURL.startsWith('https://'),
      ipAddress: { ipAddressHeaders: ['x-forwarded-for'] },
    },
    telemetry: { enabled: false },
    databaseHooks: {
      session: {
        create: {
          // Deactivated users cannot open new sessions.
          before: async (s) => {
            const [u] = await getDb().select({ banned: schema.user.banned }).from(schema.user).where(eq(schema.user.id, s.userId))
            return u?.banned ? false : undefined
          },
        },
      },
    },
  })
}

let auth: ReturnType<typeof build> | undefined
export function getAuth() {
  return (auth ??= build())
}

/** Creates a credential account the same way Better Auth's admin createUser does, without exposing an HTTP endpoint. */
export async function createAccount(input: { email: string, name: string, password: string, role: 'admin' | 'member' }) {
  const ctx = await getAuth().$context
  if (input.password.length < 10 || input.password.length > 128) return { error: 'weak_password' as const }
  const email = input.email.trim().toLowerCase()
  if (await ctx.internalAdapter.findUserByEmail(email)) return { error: 'email_taken' as const }
  const created = await ctx.internalAdapter.createUser({ email, name: input.name.trim(), role: input.role, emailVerified: true }, { method: 'admin' })
  if (!created) return { error: 'create_failed' as const }
  try {
    await ctx.internalAdapter.linkAccount({ providerId: 'credential', accountId: created.id, userId: created.id, password: await ctx.password.hash(input.password) })
  }
  catch (err) {
    // Never leave a user without credentials behind: it would block the email forever.
    console.error('[auth] linking credentials failed; removing the half-created user', err instanceof Error ? err.message : err)
    await getDb().delete(schema.user).where(eq(schema.user.id, created.id))
    throw err
  }
  return { userId: created.id }
}
