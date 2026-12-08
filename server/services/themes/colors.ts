// Colour values of a theme (v0.34.0, spec `themes` decisions 5 and 9): only `#rgb` or `#rrggbb`, kept as lower-case
// `#rrggbb`. Pure helpers: normalising, resolving missing colours from the base, and reading DaisyUI's `oklch(...)`.
import { THEME_COLOR_KEYS, type ThemeBase, type ThemeColors } from '../../database/schema/themes'
import { WHITESPRING_DARK, WHITESPRING_LIGHT, type ResolvedColors } from './presets'

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

export const isHex = (v: unknown): v is string => typeof v === 'string' && HEX.test(v.trim())

/** `#ABC` → `#aabbcc`; `#AABBCC` → `#aabbcc`. Callers check `isHex` first. */
export function normalizeHex(v: string) {
  const h = v.trim().toLowerCase()
  return h.length === 4 ? `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}` : h
}

/** The base's colours (Whitespring light or dark) with the theme's own on top. */
export function resolveColors(base: ThemeBase, own: ThemeColors): ResolvedColors {
  const from = base === 'dark' ? WHITESPRING_DARK : WHITESPRING_LIGHT
  return Object.fromEntries(THEME_COLOR_KEYS.map(k => [k, own[k] ?? from[k]])) as ResolvedColors
}

/** Only the keys of the closed list, in its order (a stable JSON for storage, export and comparisons). */
export const ownColors = (c: ThemeColors): ThemeColors =>
  Object.fromEntries(THEME_COLOR_KEYS.filter(k => c[k]).map(k => [k, c[k]!])) as ThemeColors

export const rgbOf = (hex: string): [number, number, number] => {
  const h = normalizeHex(hex)
  return [Number.parseInt(h.slice(1, 3), 16), Number.parseInt(h.slice(3, 5), 16), Number.parseInt(h.slice(5, 7), 16)]
}

const toHex = (rgb: number[]) => `#${rgb.map(c => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0')).join('')}`

const OKLCH = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)(%?)\s+([\d.]+|none)(?:deg)?\s*(?:\/\s*[\d.]+%?\s*)?\)$/i

/**
 * `oklch(L C H)` (DaisyUI 5's own notation) → `#rrggbb`, exact OKLab → linear sRGB → sRGB, clipped to the sRGB gamut.
 * L as 0–1 or a percentage, C as a number or a percentage (100 % = 0.4), H in degrees (`none` = 0). Alpha is dropped.
 * Anything else → null.
 */
export function oklchToHex(value: string): string | null {
  const m = OKLCH.exec(value.trim())
  if (!m) return null
  const L = Number(m[1]) / (m[2] ? 100 : 1)
  const C = Number(m[3]) * (m[4] ? 0.4 / 100 : 1)
  const H = m[5]!.toLowerCase() === 'none' ? 0 : Number(m[5]) * Math.PI / 180
  if (![L, C, H].every(Number.isFinite)) return null
  const a = C * Math.cos(H)
  const b = C * Math.sin(H)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const mm = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const linear = [
    4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s,
  ]
  return toHex(linear.map(c => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.max(c, 0) ** (1 / 2.4) - 0.055)))
}

/** A colour as DaisyUI writes it: hex (#rgb, #rrggbb) or oklch(...). Anything else (rgb(), names, alpha hex) → null. */
export const readColor = (value: string): string | null => (isHex(value) ? normalizeHex(value) : oklchToHex(value))
