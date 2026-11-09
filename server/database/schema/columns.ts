import { timestamp } from 'drizzle-orm/pg-core'

/** Instants are always timestamptz (UTC). */
export const ts = (name: string) => timestamp(name, { withTimezone: true })

export const stamps = () => ({
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
})
