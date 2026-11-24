// Capacity forecast (v0.19.0, capacity 02): what a person can work — a weekly schedule, the company's holidays and
// absences. Planning data, never attendance: nothing here compares it with the hours really worked.
import { sql } from 'drizzle-orm'
import { check, date, integer, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { stamps } from './columns'

/**
 * A weekly schedule from a date on: minutes per weekday, Monday first. `user_id` null = the company's. A person's day
 * uses their row with the greatest `valid_from` ≤ that day, else the company's, else it is unknown.
 */
export const workSchedules = pgTable('work_schedules', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
  validFrom: date('valid_from', { mode: 'string' }).notNull(),
  minutes: integer('minutes').array().notNull(),
  version: integer('version').notNull().default(1),
  createdBy: text('created_by').notNull().references(() => user.id),
  ...stamps(),
}, t => [
  unique('work_schedules_user_from').on(t.userId, t.validFrom).nullsNotDistinct(),
  check('work_schedules_week', sql`cardinality(${t.minutes}) = 7 and 0 <= all(${t.minutes}) and 1440 >= all(${t.minutes})`),
])

/** The company's holidays: nobody is available that day. */
export const holidays = pgTable('holidays', {
  id: uuid('id').primaryKey().defaultRandom(),
  date: date('date', { mode: 'string' }).notNull().unique(),
  name: text('name').notNull(),
  createdBy: text('created_by').notNull().references(() => user.id),
  ...stamps(),
})

/**
 * «Not available»: whole days (`minutes_per_day` null) or some minutes each day, from `starts_on` to `ends_on`
 * (inclusive). No type, no balance, no approval. The note is the person's own: nobody else reads it.
 */
export const absences = pgTable('absences', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  startsOn: date('starts_on', { mode: 'string' }).notNull(),
  endsOn: date('ends_on', { mode: 'string' }).notNull(),
  minutesPerDay: integer('minutes_per_day'),
  note: text('note'),
  version: integer('version').notNull().default(1),
  createdBy: text('created_by').notNull().references(() => user.id),
  ...stamps(),
}, t => [
  check('absences_interval', sql`${t.endsOn} >= ${t.startsOn}`),
  check('absences_minutes', sql`${t.minutesPerDay} is null or ${t.minutesPerDay} between 1 and 1440`),
])
