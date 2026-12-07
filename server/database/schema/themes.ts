// Themes (v0.34.0, spec `themes`): a person's own colour themes, private or shared with the team. The presets live in
// code (`server/services/themes/presets.ts`); a person's choice is `user.theme` and the installation's
// `instance_settings.default_theme`, both a preset id or a theme uuid as text (checked by the service, not a FK).
import { sql } from 'drizzle-orm'
import { boolean, check, index, integer, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { stamps, ts } from './columns'

export const THEME_BASES = ['light', 'dark'] as const
export type ThemeBase = typeof THEME_BASES[number]
/** The closed list of colours a theme may set (spec decision 5); missing ones come from its base. */
export const THEME_COLOR_KEYS = [
  'background', 'surface', 'text', 'line', 'primary', 'primaryText', 'accent', 'success', 'warning', 'error', 'focus',
  'toneSky', 'toneSage', 'toneSand', 'toneRose', 'toneLilac', 'toneTeal',
] as const
export type ThemeColorKey = typeof THEME_COLOR_KEYS[number]
/** Normalised `#rrggbb` (lower case) per key. */
export type ThemeColors = Partial<Record<ThemeColorKey, string>>

export const themes = pgTable('themes', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  base: text('base', { enum: THEME_BASES }).notNull(),
  colors: jsonb('colors').$type<ThemeColors>().notNull(),
  ownerId: text('owner_id').notNull().references(() => user.id),
  shared: boolean('shared').notNull().default(false),
  archivedAt: ts('archived_at'),
  version: integer('version').notNull().default(1),
  ...stamps(),
}, t => [
  check('themes_base', sql`${t.base} in ('light', 'dark')`),
  index('themes_owner').on(t.ownerId),
])
