import { randomBytes } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'
import { eq } from 'drizzle-orm'
import { beforeAll, describe, expect, it } from 'vitest'
import { getDb } from '../server/database'
import { auditEvents } from '../server/database/schema'
import { getManifest, pngSize, removeAppIcon, resolveAppIcon, setAppIcon } from '../server/services/app-identity'
import { getPublicSettings, getSettings, settingsView, updateSettings } from '../server/services/settings'
import type { Actor } from '../server/services/access/actor'
import { expectFail, makeUser, resetDb } from './helpers'

let admin: Actor
let member: Actor

beforeAll(async () => {
  await resetDb()
  admin = await makeUser('admin', 'Admin')
  member = await makeUser('member', 'Mia')
})

/** A real greyscale PNG of `size`×`size`; `pad` adds an ancillary chunk of that many random bytes (weight only). */
function png(size: number, grey = 0x80, pad = 0) {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
    const len = Buffer.alloc(4), crc = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    crc.writeUInt32BE(crc32(body))
    return Buffer.concat([len, body, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth; colour type 0 (greyscale) and the rest stay 0
  const rows = Buffer.concat(Array.from({ length: size }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(size, grey)])))
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), ...(pad ? [chunk('juNk', randomBytes(pad))] : []), chunk('IEND', Buffer.alloc(0))])
}
const b64 = (b: Buffer) => b.toString('base64')
/** The four files the browser makes from one square image. */
const icon = (grey: number) => ({ png512: b64(png(512, grey)), png192: b64(png(192, grey)), png180: b64(png(180, grey)), maskable512: b64(png(512, grey + 1)) })
const audited = async (action: string) => (await getDb().select().from(auditEvents).where(eq(auditEvents.action, action))).length
const stored = () => readdir(join(process.env.FILES_DIR!, 'app-icon')).then(f => f.sort(), () => [] as string[])

describe('installed app identity (installable-app OR-1)', () => {
  it('the manifest is one app for everyone: brand name, surface colours, «Avui» and four shortcuts', async () => {
    await updateSettings(admin, { brandName: 'Studio Nord', primaryColor: '#ff8800' })
    const m = await getManifest()
    expect(m).toMatchObject({
      id: '/', scope: '/', start_url: '/today', display: 'standalone', lang: 'ca',
      name: 'Studio Nord', short_name: 'Studio Nord',
      // The window takes the app's surface tone, never the brand colour (decision 07).
      theme_color: '#fbf8f2', background_color: '#fbf8f2',
    })
    expect(m.shortcuts.map(s => [s.name, s.url])).toEqual([['Avui', '/today'], ['Tasques', '/tasks'], ['Planificació', '/planning'], ['Temps', '/time']])
    expect(m.icons).toEqual([
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ])
    // Public and the same for whoever asks: it is built from the installation's settings alone.
    expect(getManifest).toHaveLength(0)
    expect(JSON.stringify(m)).not.toContain('#ff8800')
  })

  it('the default icons are PNG files of the size the manifest says', async () => {
    for (const [file, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['maskable-512.png', 512], ['apple-touch-icon.png', 180]] as const) {
      expect(pngSize(await readFile(`public/icons/${file}`)), file).toEqual({ width: size, height: size })
    }
    expect(pngSize(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull()
  })

  it('the sign-in page gets the same icons and short name before anyone signs in', async () => {
    expect(await getPublicSettings()).toMatchObject({
      brandName: 'Studio Nord', appShortName: 'Studio Nord',
      appIcons: { png512: '/icons/icon-512.png', png192: '/icons/icon-192.png', png180: '/icons/apple-touch-icon.png', maskable512: '/icons/maskable-512.png' },
    })
  })
})

describe('the installation\'s own icon and short name (installable-app OR-2)', () => {
  it('only the administration changes the icon', async () => {
    await expectFail(setAppIcon(member, icon(0x40)), 403)
    await expectFail(removeAppIcon(member), 403)
    expect(await stored()).toEqual([])
  })

  it('refuses what is not a PNG of the stated size, and anything too heavy, without storing it', async () => {
    const good = icon(0x40)
    const jpeg = b64(Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), randomBytes(64)]))
    await expectFail(setAppIcon(admin, { ...good, png512: jpeg }), 400, 'invalid_icon')
    await expectFail(setAppIcon(admin, { ...good, png512: b64(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')) }), 400, 'invalid_icon')
    await expectFail(setAppIcon(admin, { ...good, png192: good.png180 }), 400, 'invalid_icon') // 180 px where 192 px was said
    await expectFail(setAppIcon(admin, { ...good, maskable512: 'not base64 at all!' }), 400, 'invalid_icon')
    await expectFail(setAppIcon(admin, { ...good, png512: b64(png(512, 0x40, 1_000_000)) }), 413, 'icon_too_large')
    expect(await stored()).toEqual([])
    expect((await getManifest()).icons[0]!.src).toBe('/icons/icon-192.png')
  })

  it('an uploaded icon is what the manifest, the favicon and iOS get, at an address of its own', async () => {
    const first = icon(0x40)
    const res = await setAppIcon(admin, first)
    expect(res.custom).toBe(true)
    const hash = /^\/app-icon\/([0-9a-f]{16})-512\.png$/.exec(res.icons.png512)![1]!
    expect(res.icons).toEqual({ png512: `/app-icon/${hash}-512.png`, png192: `/app-icon/${hash}-192.png`, png180: `/app-icon/${hash}-180.png`, maskable512: `/app-icon/${hash}-maskable.png` })
    expect((await getManifest()).icons.map(i => i.src)).toEqual([res.icons.png192, res.icons.png512, res.icons.maskable512])
    expect((await getPublicSettings()).appIcons).toEqual(res.icons)
    // The bytes served are the bytes uploaded.
    expect(await resolveAppIcon(`${hash}-192.png`)).toEqual({ bytes: Buffer.from(first.png192, 'base64') })
    expect(await resolveAppIcon(`${hash}-maskable.png`)).toEqual({ bytes: Buffer.from(first.maskable512, 'base64') })
    expect(await audited('settings.app_icon.set')).toBe(1)
    // The settings say there is an icon of its own, never where it is stored.
    const view = settingsView(await getSettings())
    expect(view.appIconUpdatedAt).toBeInstanceOf(Date)
    expect(view).not.toHaveProperty('appIconHash')
  })

  it('changing the icon changes its address; the old address leads to the new icon and the old files are gone', async () => {
    const before = (await getPublicSettings()).appIcons
    const res = await setAppIcon(admin, icon(0x90))
    expect(res.icons.png512).not.toBe(before.png512)
    expect(await resolveAppIcon(before.png192.replace('/app-icon/', ''))).toEqual({ redirect: res.icons.png192 })
    const hash = res.icons.png512.slice('/app-icon/'.length, -'-512.png'.length)
    expect(await stored()).toEqual([`${hash}-180.png`, `${hash}-192.png`, `${hash}-512.png`, `${hash}-maskable.png`])
    // The same image again is the same address (nothing to re-download).
    expect((await setAppIcon(admin, icon(0x90))).icons).toEqual(res.icons)
  })

  it('names that are not an icon file are not found, whatever they try to reach', async () => {
    for (const name of ['', 'x.png', '../../etc/passwd', '0123456789abcdef-512.png/../x', '0123456789abcdef-64.png', '0123456789ABCDEF-512.png']) expect(await resolveAppIcon(name), name).toBeNull()
  })

  it('removing the icon brings back the Whitespring mark, also for addresses already handed out', async () => {
    const before = (await getPublicSettings()).appIcons
    const res = await removeAppIcon(admin)
    expect(res).toMatchObject({ custom: false, updatedAt: null, icons: { png512: '/icons/icon-512.png' } })
    expect((await getManifest()).icons.map(i => i.src)).toEqual(['/icons/icon-192.png', '/icons/icon-512.png', '/icons/maskable-512.png'])
    expect(await resolveAppIcon(before.png180.replace('/app-icon/', ''))).toEqual({ redirect: '/icons/apple-touch-icon.png' })
    expect(await stored()).toEqual([])
    expect(await audited('settings.app_icon.remove')).toBe(1)
    expect(settingsView(await getSettings()).appIconUpdatedAt).toBeNull()
  })

  it('a short name goes under the icon; without one, the brand name does', async () => {
    await expectFail(updateSettings(member, { appShortName: 'Nord' }), 403)
    expect(settingsView(await updateSettings(admin, { appShortName: ' Nord ' })).appShortName).toBe('Nord')
    expect(await getManifest()).toMatchObject({ name: 'Studio Nord', short_name: 'Nord' })
    expect((await getPublicSettings()).appShortName).toBe('Nord')
    expect(settingsView(await updateSettings(admin, { appShortName: '  ' })).appShortName).toBeNull()
    expect((await getManifest()).short_name).toBe('Studio Nord')
  })
})
