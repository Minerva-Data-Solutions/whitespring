// The preset themes (v0.34.0, spec `themes` decision 3): stable ids, a base and every colour resolved. The values live
// in `shared/utils/theme-presets.ts` (the browser draws the «Aparença» swatches from them) and in
// `app/assets/css/main.css` (data-theme = id); tests/themes-presets.test.ts keeps the three in step and checks every
// preset against the contrast rules. Any colour changed from the official Dracula, Nord or Solarized palettes is said
// there, next to the value.
import type { ThemeBase, ThemeColorKey } from '../../database/schema/themes'
import {
  isThemePresetId, THEME_PRESET_IDS, THEME_PRESETS, themePreset, WHITESPRING_DARK_COLORS, WHITESPRING_LIGHT_COLORS,
  type ThemePreset, type ThemePresetColors, type ThemePresetId,
} from '../../../shared/utils/theme-presets'

export type ResolvedColors = Record<ThemeColorKey, string>
export type Preset = ThemePreset & { base: ThemeBase, colors: ResolvedColors }
export type PresetId = ThemePresetId

// The shared list and the schema's closed list of keys are the same (a compile error otherwise).
const _sameKeys: [ResolvedColors, ThemePresetColors] = [{} as ThemePresetColors, {} as ResolvedColors]
void _sameKeys

export const PRESET_IDS = THEME_PRESET_IDS
export const isPresetId = isThemePresetId
/** Mapping to the app: background = page (DaisyUI base-200), surface = cards and fields (base-100), line = outlines (base-300). */
export const WHITESPRING_LIGHT: ResolvedColors = WHITESPRING_LIGHT_COLORS
export const WHITESPRING_DARK: ResolvedColors = WHITESPRING_DARK_COLORS
export const PRESETS: readonly Preset[] = THEME_PRESETS
export const presetById = (id: string): Preset | null => themePreset(id)
