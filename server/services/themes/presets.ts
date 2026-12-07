// The preset themes (v0.34.0, spec `themes` decision 3): stable ids, a base and every colour resolved. `auto` follows
// the system between Whitespring light and dark and has no colours of its own. The CSS of each preset lives in
// `app/assets/css/main.css` (data-theme = id); these values are the same ones, for the API, the editor's bases and the
// contrast checks. Dracula, Nord and Solarized palettes are MIT (see NOTICE); where an official colour misses the
// contrast rules the closest official tone that meets them is used, and said here.
import type { ThemeBase, ThemeColorKey } from '../../database/schema/themes'

export type ResolvedColors = Record<ThemeColorKey, string>
export interface Preset { id: PresetId, name: string, base: ThemeBase, colors: ResolvedColors }

export const PRESET_IDS = ['auto', 'whitespring-light', 'whitespring-dark', 'dracula', 'nord', 'solarized-light'] as const
export type PresetId = typeof PRESET_IDS[number]
export const isPresetId = (v: string): v is PresetId => (PRESET_IDS as readonly string[]).includes(v)

/** Mapping to the app: background = page (DaisyUI base-200), surface = cards and fields (base-100), line = outlines (base-300). */
export const WHITESPRING_LIGHT: ResolvedColors = {
  background: '#f2ece0', surface: '#fbf8f2', text: '#342f2b', line: '#342f2b', primary: '#4d5575', primaryText: '#f8f5ef',
  accent: '#e56343', success: '#4f7a5a', warning: '#c98a2b', error: '#b8483a', focus: '#4d5575',
  toneSky: '#c9d4e6', toneSage: '#c6d9ba', toneSand: '#ecd8af', toneRose: '#edc6b8', toneLilac: '#e1c4e5', toneTeal: '#a7d7d3',
}
export const WHITESPRING_DARK: ResolvedColors = {
  background: '#1b1917', surface: '#24211e', text: '#ede6d9', line: '#8f887d', primary: '#8f98bd', primaryText: '#1b1917',
  accent: '#e56343', success: '#87b08f', warning: '#e0a94f', error: '#e07a6b', focus: '#a9b1d3',
  toneSky: '#324a63', toneSage: '#3c4e31', toneSand: '#5d4d2d', toneRose: '#603e33', toneLilac: '#553e58', toneTeal: '#205050',
}

// Starting values: OR-1 checks them against the contrast rules and adjusts (documenting any change from the official palette).
export const PRESETS: Preset[] = [
  { id: 'auto', name: 'Automàtic', base: 'light', colors: WHITESPRING_LIGHT },
  { id: 'whitespring-light', name: 'Whitespring clar', base: 'light', colors: WHITESPRING_LIGHT },
  { id: 'whitespring-dark', name: 'Whitespring fosc', base: 'dark', colors: WHITESPRING_DARK },
  { id: 'dracula', name: 'Dracula', base: 'dark', colors: {
    background: '#21222c', surface: '#282a36', text: '#f8f8f2', line: '#6272a4', primary: '#bd93f9', primaryText: '#282a36',
    accent: '#ff79c6', success: '#50fa7b', warning: '#f1fa8c', error: '#ff5555', focus: '#8be9fd',
    toneSky: '#2e4a5c', toneSage: '#2f4a36', toneSand: '#4d4a2e', toneRose: '#5a2f3a', toneLilac: '#46385e', toneTeal: '#2a4a4a',
  } },
  { id: 'nord', name: 'Nord', base: 'dark', colors: {
    background: '#2e3440', surface: '#3b4252', text: '#eceff4', line: '#7b88a1', primary: '#88c0d0', primaryText: '#2e3440',
    accent: '#d08770', success: '#a3be8c', warning: '#ebcb8b', error: '#bf616a', focus: '#88c0d0',
    toneSky: '#3b4c66', toneSage: '#3e4d3c', toneSand: '#54503a', toneRose: '#553a41', toneLilac: '#4b3f55', toneTeal: '#2f4f52',
  } },
  { id: 'solarized-light', name: 'Solarized clar', base: 'light', colors: {
    background: '#eee8d5', surface: '#fdf6e3', text: '#586e75', line: '#657b83', primary: '#268bd2', primaryText: '#002b36',
    accent: '#cb4b16', success: '#859900', warning: '#b58900', error: '#dc322f', focus: '#6c71c4',
    toneSky: '#d5e3ea', toneSage: '#e1e5c4', toneSand: '#efe0b8', toneRose: '#f2d5c8', toneLilac: '#e3dcee', toneTeal: '#cfe8e2',
  } },
]

export const presetById = (id: string) => PRESETS.find(p => p.id === id) ?? null
