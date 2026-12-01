// The installed app (installable-app 07, 08): one app per installation, the same for everyone who opens it. Name and
// icon come from the installation's settings; nothing here depends on who asks, so the manifest and the icons are public.
import { eq } from 'drizzle-orm'
import ca from '../../i18n/locales/ca.json'
import { getDb } from '../database'
import { instanceSettings } from '../database/schema'

/**
 * The window and the status bar take the app's surface tone, not the brand colour (decision 07), so they blend with
 * the header. Keep in step with `--color-base-100` of both themes in app/assets/css/main.css.
 */
export const SURFACE = { light: '#fbf8f2', dark: '#24211e' } as const

/** Addresses of the four icon files: 512 and 192 (any purpose), 180 (iOS home screen) and the maskable 512. */
export interface AppIcons { png512: string, png192: string, png180: string, maskable512: string }
/** The neutral Whitespring mark (public/icons/, drawn by scripts/default-icons.ts). */
const DEFAULT_ICONS: AppIcons = { png512: '/icons/icon-512.png', png192: '/icons/icon-192.png', png180: '/icons/apple-touch-icon.png', maskable512: '/icons/maskable-512.png' }

type IdentitySettings = Pick<typeof instanceSettings.$inferSelect, 'brandName' | 'appShortName' | 'appIconHash'>

/** Name under the icon and where the icons are. The short name falls back to the brand name. */
export function appIdentity(s: IdentitySettings) {
  return { name: s.brandName, shortName: s.appShortName?.trim() || s.brandName, icons: DEFAULT_ICONS }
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

/** The web app manifest of this installation. Takes no actor on purpose: it is the same for whoever asks. */
export async function getManifest() {
  const [s] = await getDb().select({ brandName: instanceSettings.brandName, appShortName: instanceSettings.appShortName, appIconHash: instanceSettings.appIconHash })
    .from(instanceSettings).where(eq(instanceSettings.id, 1))
  return buildManifest(appIdentity(s!))
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])

/** Width and height from a PNG's signature and IHDR chunk, or null when the bytes are not a PNG. No decoding. */
export function pngSize(bytes: Buffer) {
  if (bytes.length < 24 || !bytes.subarray(0, 8).equals(PNG_SIGNATURE) || bytes.toString('latin1', 12, 16) !== 'IHDR') return null
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
}
