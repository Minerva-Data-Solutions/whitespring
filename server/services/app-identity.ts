// The installed app (installable-app 07, 08): one app per installation, the same for everyone who opens it. Name and
// icon come from the installation's settings; nothing here depends on who asks, so the manifest and the icons are public.
import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { eq } from 'drizzle-orm'
import ca from '../../i18n/locales/ca.json'
import { getDb, type DbOrTx } from '../database'
import { instanceSettings } from '../database/schema'
import { requireAdmin, type Actor } from './access/actor'
import { audit } from './audit'
import { fail } from './errors'
import { filesDir } from './files'

/**
 * The window and the status bar take the app's surface tone, not the brand colour (decision 07), so they blend with
 * the header. Keep in step with `--color-base-100` of both themes in app/assets/css/main.css.
 */
export const SURFACE = { light: '#fbf8f2', dark: '#24211e' } as const

/** Addresses of the four icon files: 512 and 192 (any purpose), 180 (iOS home screen) and the maskable 512. */
export interface AppIcons { png512: string, png192: string, png180: string, maskable512: string }
/** The neutral Whitespring mark (public/icons/, drawn by scripts/default-icons.ts). */
const DEFAULT_ICONS: AppIcons = { png512: '/icons/icon-512.png', png192: '/icons/icon-192.png', png180: '/icons/apple-touch-icon.png', maskable512: '/icons/maskable-512.png' }
/** Each file of an uploaded icon: the end of its name and the side it must have. */
const ICON_FILES = { png512: { suffix: '512', size: 512 }, png192: { suffix: '192', size: 192 }, png180: { suffix: '180', size: 180 }, maskable512: { suffix: 'maskable', size: 512 } } as const
const ICON_KEYS = Object.keys(ICON_FILES) as (keyof AppIcons)[]
/** An uploaded icon lives at an address that carries its content hash, so it can be cached for good. */
const iconUrls = (hash: string) => Object.fromEntries(ICON_KEYS.map(k => [k, `/app-icon/${hash}-${ICON_FILES[k].suffix}.png`])) as unknown as AppIcons

type IdentitySettings = Pick<typeof instanceSettings.$inferSelect, 'brandName' | 'appShortName' | 'appIconHash'>

/** Name under the icon and where the icons are. The short name falls back to the brand name, the icon to the neutral mark. */
export function appIdentity(s: IdentitySettings) {
  return { name: s.brandName, shortName: s.appShortName?.trim() || s.brandName, icons: s.appIconHash ? iconUrls(s.appIconHash) : DEFAULT_ICONS }
}

// Shortcuts of the app icon: the daily destinations, named as in the menu. Links only: none starts the timer.
const SHORTCUTS = [['today', '/today'], ['tasks', '/tasks'], ['planning', '/planning'], ['time', '/time']] as const

export function buildManifest(app: ReturnType<typeof appIdentity>) {
  const icon = (src: string, size: number, purpose: 'any' | 'maskable') => ({ src, sizes: `${size}x${size}`, type: 'image/png', purpose })
  return {
    // One app for the team and for clients: a client user opening `/today` is sent to `/portal` by the app itself.
    id: '/', scope: '/', start_url: '/today', display: 'standalone', lang: 'ca',
    name: app.name, short_name: app.shortName,
    theme_color: SURFACE.light, background_color: SURFACE.light,
    icons: [icon(app.icons.png192, 192, 'any'), icon(app.icons.png512, 512, 'any'), icon(app.icons.maskable512, 512, 'maskable')],
    shortcuts: SHORTCUTS.map(([key, url]) => ({ name: ca.nav[key], url })),
    // Opening the app again reuses its window instead of adding another (ignored where unsupported).
    launch_handler: { client_mode: 'navigate-existing' },
    categories: ['business', 'productivity'],
  }
}

const identityRow = async (db: DbOrTx = getDb()) => (await db.select({ brandName: instanceSettings.brandName, appShortName: instanceSettings.appShortName, appIconHash: instanceSettings.appIconHash, appIconUpdatedAt: instanceSettings.appIconUpdatedAt })
  .from(instanceSettings).where(eq(instanceSettings.id, 1)))[0]!

/** The web app manifest of this installation. Takes no actor on purpose: it is the same for whoever asks. */
export async function getManifest() {
  return buildManifest(appIdentity(await identityRow()))
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])

/** Width and height from a PNG's signature and IHDR chunk, or null when the bytes are not a PNG. No decoding. */
export function pngSize(bytes: Buffer) {
  if (bytes.length < 24 || !bytes.subarray(0, 8).equals(PNG_SIGNATURE) || bytes.toString('latin1', 12, 16) !== 'IHDR') return null
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
}

// ---- the installation's own icon (OR-2)

/** The four files weigh at most this together: they are icons, and the request carries them as base64. */
export const APP_ICON_MAX_BYTES = 1_000_000
/** PNG files as base64, made by whoever uploads (the settings page draws them from one square image). */
export type AppIconInput = Record<keyof AppIcons, string>
const iconDir = () => join(filesDir(), 'app-icon')
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/

const iconState = (s: Awaited<ReturnType<typeof identityRow>>) => ({ custom: !!s.appIconHash, icons: appIdentity(s).icons, updatedAt: s.appIconUpdatedAt })

/**
 * Replaces the app icon. Admin only (the route is session-only as well). Each file must be a PNG of its stated side:
 * the signature and the IHDR sizes are read, nothing is decoded. The files are written under the content hash that
 * becomes part of their address; the previous icon's files are removed.
 */
export async function setAppIcon(actor: Actor, input: AppIconInput) {
  requireAdmin(actor)
  const files = ICON_KEYS.map((key) => {
    const text = input[key]
    if (typeof text !== 'string' || text.length % 4 !== 0 || !BASE64.test(text)) fail(400, 'invalid_icon', { file: key })
    return { key, bytes: Buffer.from(text, 'base64') }
  })
  if (files.reduce((n, f) => n + f.bytes.length, 0) > APP_ICON_MAX_BYTES) fail(413, 'icon_too_large', { limitBytes: APP_ICON_MAX_BYTES })
  for (const f of files) {
    const size = pngSize(f.bytes)
    const side = ICON_FILES[f.key].size
    if (!size || size.width !== side || size.height !== side) fail(400, 'invalid_icon', { file: f.key })
  }
  const digest = createHash('sha256')
  for (const f of files) digest.update(f.bytes)
  const hash = digest.digest('hex').slice(0, 16)
  // One change at a time (the settings row is the lock): two uploads never leave one's address with the other's files.
  return getDb().transaction(async (tx) => {
    await tx.select({ id: instanceSettings.id }).from(instanceSettings).where(eq(instanceSettings.id, 1)).for('update')
    await mkdir(iconDir(), { recursive: true })
    for (const f of files) {
      const path = join(iconDir(), `${hash}-${ICON_FILES[f.key].suffix}.png`)
      await writeFile(`${path}.part`, f.bytes)
      await rename(`${path}.part`, path)
    }
    await tx.update(instanceSettings).set({ appIconHash: hash, appIconUpdatedAt: new Date(), updatedAt: new Date() }).where(eq(instanceSettings.id, 1))
    await audit(tx, actor, 'settings.app_icon.set', 'settings', '1', { hash })
    await removeIconFiles(name => !name.startsWith(`${hash}-`))
    return iconState(await identityRow(tx))
  })
}

/** Back to the neutral Whitespring mark. Admin only. */
export async function removeAppIcon(actor: Actor) {
  requireAdmin(actor)
  return getDb().transaction(async (tx) => {
    await tx.select({ id: instanceSettings.id }).from(instanceSettings).where(eq(instanceSettings.id, 1)).for('update')
    await tx.update(instanceSettings).set({ appIconHash: null, appIconUpdatedAt: null, updatedAt: new Date() }).where(eq(instanceSettings.id, 1))
    await audit(tx, actor, 'settings.app_icon.remove', 'settings', '1')
    await removeIconFiles(() => true)
    return iconState(await identityRow(tx))
  })
}

async function removeIconFiles(which: (name: string) => boolean) {
  const names = await readdir(iconDir()).catch(() => [] as string[])
  await Promise.all(names.filter(which).map(name => rm(join(iconDir(), name), { force: true })))
}

const ICON_NAME = /^([0-9a-f]{16})-(512|192|180|maskable)\.png$/

/**
 * What to answer for `/app-icon/{file}` (public): the bytes, or where the icon is now when that address is no longer
 * current (an app installed before the icon changed, or files missing after a restore), or null when the name is not
 * an icon file. Only names of that exact shape reach the disk.
 */
export async function resolveAppIcon(file: string): Promise<{ bytes: Buffer } | { redirect: string } | null> {
  const m = ICON_NAME.exec(file)
  if (!m) return null
  const bytes = await readFile(join(iconDir(), file)).catch(() => null)
  if (bytes) return { bytes }
  const key = ICON_KEYS.find(k => ICON_FILES[k].suffix === m[2])!
  const s = await identityRow()
  // The current icon's own file is missing (volume not restored): the neutral mark, never a redirect to itself.
  return { redirect: (s.appIconHash && s.appIconHash !== m[1] ? iconUrls(s.appIconHash) : DEFAULT_ICONS)[key] }
}
