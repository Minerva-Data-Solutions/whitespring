// The Whitespring mark, «Biaix» (owner's design, 2026-12-07): a W folded on a bias. One silhouette and two folds on a
// 128 × 128 grid; the geometry never changes, only the colours do. Drawn by app/components/BrandMark.vue (in the app,
// no background) and by scripts/default-icons.ts (the icon files in public/icons/).

/** The W, the fold that turns back under it («retorn», shaded) and the face that shows its back («revers», lit). */
export const MARK_POLYGONS = {
  silhouette: '16,39 32,39 44,69 56,39 72,39 84,69 96,39 112,39 92,89 76,89 64,59 52,89 36,89',
  retorn: '36,89 56,39 64,59 52,89',
  revers: '56,39 74,44 84,69 76,89',
} as const

/**
 * The mark's colours, all from the app's two themes (app/assets/css/main.css): paper and stone surfaces, the slate
 * indigo of the primary colour and the ink of the text. In the dark the indigo turns to its light tint, the shaded fold
 * to the deep indigo (the ink would sink into the dark surface) and the lit face to the dark theme's text colour.
 */
export const MARK_COLORS = {
  light: { background: '#fbf8f2', silhouette: '#4d5575', retorn: '#342f2b', revers: '#8f98bd' },
  dark: { background: '#24211e', silhouette: '#8f98bd', retorn: '#4d5575', revers: '#ede6d9' },
} as const

export type MarkTheme = keyof typeof MARK_COLORS

/**
 * The mark as an SVG document. `background: false` leaves it transparent; `scale` shrinks the W around the centre (a
 * maskable icon keeps it inside its safe circle); `radius` rounds the background (a share of the side).
 */
export function markSvg(theme: MarkTheme, opts: { size?: number, background?: boolean, scale?: number, radius?: number, title?: string } = {}) {
  const c = MARK_COLORS[theme]
  const { size = 512, background = true, scale = 1, radius = 0, title = 'Whitespring' } = opts
  const bg = background ? `\n  <rect width="128" height="128"${radius ? ` rx="${+(128 * radius).toFixed(2)}"` : ''} fill="${c.background}"/>` : ''
  const shape = (Object.keys(MARK_POLYGONS) as (keyof typeof MARK_POLYGONS)[])
    .map(k => `<polygon id="${k}" fill="${c[k]}" points="${MARK_POLYGONS[k]}"/>`)
  const body = scale === 1
    ? shape.map(s => `\n  ${s}`).join('')
    : `\n  <g transform="translate(64 64) scale(${scale}) translate(-64 -64)">${shape.map(s => `\n    ${s}`).join('')}\n  </g>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 128 128" role="img" aria-labelledby="title">\n  <title id="title">${title}</title>${bg}${body}\n</svg>\n`
}
