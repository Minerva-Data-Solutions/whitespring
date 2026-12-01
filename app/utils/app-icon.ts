// The four PNG files of the app icon, drawn in the browser from one square image (installable-app OR-2, decision 07):
// 512 and 192 as they are, 180 for iOS on the surface tone (iOS fills transparency with black) and a «maskable» 512
// with the image at 80 % on the surface tone, so a shape cut by Android never clips it. The server only checks them.
export type AppIconFiles = Record<'png512' | 'png192' | 'png180' | 'maskable512', string>
/** Why an image cannot be the icon; the page translates it (`settings.appIcon.<problem>`). */
export type AppIconProblem = 'type' | 'square' | 'small' | 'heavy'
export class AppIconError extends Error {
  constructor(public problem: AppIconProblem) { super(problem) }
}

/** `--color-base-100` of the light theme (main.css): the app's surface. */
const SURFACE = '#fbf8f2'
const MIN_SIDE = 512
/** Same limit as the server's (`icon_too_large`): the four files together. */
const MAX_BYTES = 1_000_000
const TYPES = ['image/png', 'image/jpeg', 'image/webp']

/** The four files as PNG data URLs (`data:image/png;base64,…`). Throws `AppIconError` when the image will not do. */
export async function drawAppIcons(file: Blob): Promise<AppIconFiles> {
  if (!TYPES.includes(file.type)) throw new AppIconError('type')
  const image = await createImageBitmap(file).catch(() => { throw new AppIconError('type') })
  try {
    if (image.width !== image.height) throw new AppIconError('square')
    if (image.width < MIN_SIDE) throw new AppIconError('small')
    const draw = (side: number, on?: { background: string, scale: number }) => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = side
      const ctx = canvas.getContext('2d')!
      ctx.imageSmoothingQuality = 'high'
      if (on) {
        ctx.fillStyle = on.background
        ctx.fillRect(0, 0, side, side)
      }
      const inner = side * (on?.scale ?? 1)
      ctx.drawImage(image, (side - inner) / 2, (side - inner) / 2, inner, inner)
      return canvas.toDataURL('image/png')
    }
    const files = { png512: draw(512), png192: draw(192), png180: draw(180, { background: SURFACE, scale: 1 }), maskable512: draw(512, { background: SURFACE, scale: 0.8 }) }
    if (Object.values(files).reduce((n, url) => n + base64Of(url).length * 0.75, 0) > MAX_BYTES) throw new AppIconError('heavy')
    return files
  }
  finally { image.close() }
}

/** What the API takes: the bytes as base64, without the data URL prefix. */
export const base64Of = (dataUrl: string) => dataUrl.slice(dataUrl.indexOf(',') + 1)
