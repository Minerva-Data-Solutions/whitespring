import { readFile } from 'node:fs/promises'
import { beforeAll, describe, expect, it } from 'vitest'
import { getManifest, pngSize } from '../server/services/app-identity'
import { getPublicSettings, updateSettings } from '../server/services/settings'
import type { Actor } from '../server/services/access/actor'
import { makeUser, resetDb } from './helpers'

let admin: Actor

beforeAll(async () => {
  await resetDb()
  admin = await makeUser('admin', 'Admin')
})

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
