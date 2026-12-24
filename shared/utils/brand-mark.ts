// The Whitespring logo, «Molla» (owner's choice, 2026-12-24): a white coil, squeezed at the bottom and released at the
// top, on a lilac tile. The drawing and its colours are the same everywhere and in every theme. Drawn by
// app/components/BrandMark.vue (in the app) and by scripts/default-icons.ts (the icon files in public/icons/).

/** The tile's corner on the 128 × 128 grid. */
export const MARK_RADIUS = 28

/** The coil, drawn as round-ended strokes: the strands that pass behind first, the ones in front over them. */
export const MARK_STROKE = 11.5
export const MARK_STRANDS = {
  back: 'M91 98L37 97.5M91 83.5L37 79.6M91 65.6L37 58.3M91 44.3L37 33.6',
  front: 'M37 112L91 98M37 97.5L91 83.5M37 79.6L91 65.6M37 58.3L91 44.3M37 33.6L91 19.6',
} as const

export const MARK_COLORS = { tile: '#bd93f9', back: '#282a36', front: '#f8f8f2' } as const

/**
 * The logo as an SVG document. `radius: 0` fills the square to its corners (iOS and Android cut their own); `scale`
 * shrinks the coil around the centre, so a maskable icon keeps it inside its safe circle.
 */
export function markSvg({ size = 512, scale = 1, radius = MARK_RADIUS }: { size?: number, scale?: number, radius?: number } = {}) {
  const { tile, back, front } = MARK_COLORS
  const about = scale === 1 ? '' : ` transform="translate(64 64) scale(${scale}) translate(-64 -64)"`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 128 128" role="img" aria-labelledby="title">
  <title id="title">Whitespring</title>
  <rect width="128" height="128"${radius ? ` rx="${radius}"` : ''} fill="${tile}"/>
  <g fill="none" stroke-linecap="round" stroke-width="${MARK_STROKE}"${about}>
    <path stroke="${back}" d="${MARK_STRANDS.back}"/>
    <path stroke="${front}" d="${MARK_STRANDS.front}"/>
  </g>
</svg>
`
}
