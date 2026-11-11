// Real calendar (v0.8.0, calendari-real): each person connects their own Google Calendar or CalDAV (iCloud) account.
// Credentials are stored only encrypted (AES-256-GCM, CALENDAR_ENCRYPTION_KEY). Other people's events are kept as busy
// intervals only, never their text. Blocks are published to a calendar of their own ("Whitespring").
import { sql } from 'drizzle-orm'
import { boolean, check, index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { user } from './auth'
import { stamps, ts } from './columns'
import { plannedBlocks } from './time'

export const CALENDAR_PROVIDERS = ['google', 'caldav'] as const
export const CALENDAR_STATUSES = ['ok', 'syncing', 'reauth', 'error'] as const

export const calendarConnections = pgTable('calendar_connections', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull().references(() => user.id),
  provider: text('provider', { enum: CALENDAR_PROVIDERS }).notNull(),
  /** CalDAV server (https) and username; Google: the account email when known. */
  serverUrl: text('server_url'),
  username: text('username'),
  /** Google refresh token or CalDAV app password, encrypted: `v1:<keyId>:<iv>:<ciphertext>:<tag>` (base64url). */
  secretEnc: text('secret_enc').notNull(),
  secretKeyId: text('secret_key_id').notNull(),
  /** The calendar Whitespring writes to: Google calendar id or CalDAV collection URL. */
  calendarId: text('calendar_id'),
  /** CalDAV calendars found when connecting (url, name): to choose where blocks go and what counts as busy. */
  calendars: jsonb('calendars').$type<{ url: string, name: string }[] | null>(),
  /** CalDAV calendars that count as busy (URLs); null = all but Whitespring's own. */
  busyCalendars: jsonb('busy_calendars').$type<string[] | null>(),
  syncCursor: text('sync_cursor'),
  channelId: text('channel_id'),
  channelTokenHash: text('channel_token_hash'),
  channelResourceId: text('channel_resource_id'),
  channelExpiresAt: ts('channel_expires_at'),
  status: text('status', { enum: CALENDAR_STATUSES }).notNull().default('ok'),
  lastErrorCode: text('last_error_code'),
  lastSyncedAt: ts('last_synced_at'),
  ...stamps(),
}, t => [
  uniqueIndex('calendar_connections_user').on(t.userId),
  check('calendar_connections_provider', sql`${t.provider} in ('google', 'caldav')`),
  check('calendar_connections_status', sql`${t.status} in ('ok', 'syncing', 'reauth', 'error')`),
])

/** One planned block ↔ one event in the person's Whitespring calendar. */
export const calendarEventLinks = pgTable('calendar_event_links', {
  blockId: uuid('block_id').primaryKey().references(() => plannedBlocks.id, { onDelete: 'cascade' }),
  connectionId: uuid('connection_id').notNull().references(() => calendarConnections.id, { onDelete: 'cascade' }),
  /** Google event id or CalDAV object URL. */
  eventRef: text('event_ref').notNull(),
  etag: text('etag'),
  /** Block `version` last written to the calendar: an unchanged block is not published again (no echo). */
  publishedVersion: integer('published_version').notNull(),
  remoteUpdatedAt: ts('remote_updated_at'),
  ...stamps(),
}, t => [index('calendar_event_links_connection').on(t.connectionId)])

/** Busy intervals read from the person's calendars: no title, no attendees, nothing else. */
export const calendarBusy = pgTable('calendar_busy', {
  id: uuid('id').primaryKey().defaultRandom(),
  connectionId: uuid('connection_id').notNull().references(() => calendarConnections.id, { onDelete: 'cascade' }),
  startsAt: ts('starts_at').notNull(),
  endsAt: ts('ends_at').notNull(),
  tentative: boolean('tentative').notNull().default(false),
}, t => [
  index('calendar_busy_connection').on(t.connectionId, t.startsAt),
  check('calendar_busy_positive', sql`${t.endsAt} > ${t.startsAt}`),
])

export const CALENDAR_JOB_KINDS = ['publish_block', 'delete_event', 'pull_changes', 'refresh_busy', 'renew_channel', 'initial_publish'] as const

/** Sync work queue on PostgreSQL (like email_outbox): retried with backoff, never blocks a user action. */
export const calendarJobs = pgTable('calendar_jobs', {
  id: uuid('id').primaryKey().defaultRandom(),
  connectionId: uuid('connection_id').notNull().references(() => calendarConnections.id, { onDelete: 'cascade' }),
  kind: text('kind', { enum: CALENDAR_JOB_KINDS }).notNull(),
  /** Block id (publish) or event ref (delete); null for connection-wide jobs. */
  target: text('target'),
  runAfter: ts('run_after').notNull().defaultNow(),
  attempts: integer('attempts').notNull().default(0),
  lastErrorCode: text('last_error_code'),
  doneAt: ts('done_at'),
  createdAt: ts('created_at').notNull().defaultNow(),
}, t => [index('calendar_jobs_pending').on(t.runAfter).where(sql`done_at is null`)])
