// The preset themes (v0.34.0, spec `themes` decision 3), shared so the server (API, contrast, the person's theme) and
// the browser (the «Aparença» swatches, the window colour) read the same values. Ids are stable. `auto` follows the
// system between Whitespring light and dark and has no colours of its own. The CSS of each preset lives in
// `app/assets/css/main.css` (`data-theme` = id) with exactly these values (tests/themes-presets.test.ts checks both).
//
// Mapping to the app: background = the page (DaisyUI base-200), surface = cards and fields (base-100), line = outlines
// (base-300), text = base-content.
//
// Dracula (https://draculatheme.com), Nord (https://www.nordtheme.com) and Solarized (https://ethanschoonover.com/solarized)
// palettes are MIT (see NOTICE). Where an official colour misses the contrast rules (spec decision 8, plus the incident
// colour as text) the closest official tone that meets them is used; where no official tone does, the official colour
// is mixed with another official one until it does. Every such change is said next to the value. The six category
// tones of the three palettes are not official colours: they are tints of each palette's accents made for the tones'
// role (text on them at 4.5:1 or more).

/** The closed list of colours a theme sets (the same keys as `THEME_COLOR_KEYS` in the database schema). */
export interface ThemePresetColors {
  background: string, surface: string, text: string, line: string, primary: string, primaryText: string, accent: string,
  success: string, warning: string, error: string, focus: string,
  toneSky: string, toneSage: string, toneSand: string, toneRose: string, toneLilac: string, toneTeal: string,
}
export type ThemePresetBase = 'light' | 'dark'

export const THEME_PRESET_IDS = ['auto', 'whitespring-light', 'whitespring-dark', 'dracula', 'nord', 'solarized-light'] as const
export type ThemePresetId = typeof THEME_PRESET_IDS[number]
export const isThemePresetId = (v: string): v is ThemePresetId => (THEME_PRESET_IDS as readonly string[]).includes(v)

export const WHITESPRING_LIGHT_COLORS: ThemePresetColors = {
  background: '#f2ece0', surface: '#fbf8f2', text: '#342f2b', line: '#342f2b', primary: '#4d5575', primaryText: '#f8f5ef',
  accent: '#e56343', success: '#4f7a5a', warning: '#c98a2b', error: '#b8483a', focus: '#4d5575',
  toneSky: '#c9d4e6', toneSage: '#c6d9ba', toneSand: '#ecd8af', toneRose: '#edc6b8', toneLilac: '#e1c4e5', toneTeal: '#a7d7d3',
}
export const WHITESPRING_DARK_COLORS: ThemePresetColors = {
  background: '#1b1917', surface: '#24211e', text: '#ede6d9', line: '#8f887d', primary: '#8f98bd', primaryText: '#1b1917',
  accent: '#e56343', success: '#87b08f', warning: '#e0a94f', error: '#e07a6b', focus: '#a9b1d3',
  toneSky: '#324a63', toneSage: '#3c4e31', toneSand: '#5d4d2d', toneRose: '#603e33', toneLilac: '#553e58', toneTeal: '#205050',
}

export interface ThemePreset {
  id: ThemePresetId, name: string, base: ThemePresetBase, colors: ThemePresetColors
  /** Overdue, over budget, overlap: the incident colour as text (`--late`), 4.5:1 on background and surface. */
  late: string
}

export const THEME_PRESETS: readonly ThemePreset[] = [
  { id: 'auto', name: 'Automàtic', base: 'light', colors: WHITESPRING_LIGHT_COLORS, late: '#a23a1f' },
  { id: 'whitespring-light', name: 'Whitespring clar', base: 'light', colors: WHITESPRING_LIGHT_COLORS, late: '#a23a1f' },
  { id: 'whitespring-dark', name: 'Whitespring fosc', base: 'dark', colors: WHITESPRING_DARK_COLORS, late: '#f0906f' },
  // Dracula: page = the darker background of Dracula's own UI kit (#21222c), cards = Background, outlines =
  // Comment lifted (below). Incidents as text: Red mixed 80/20 with Foreground (#fe7674, 5.5:1 on the cards), calmer than pure Red for
  // dates and amounts that stay on screen for hours; Red itself stays the error colour. Tones (colors v2): each official
  // accent mixed with Background (sky = Cyan 70 % + Purple 30 % at 32 %, sage = Green 20 %, sand = Orange 32 %, rose = Red
  // 34 %, lilac = Purple 32 %, teal = Cyan 60 % + Green 40 % at 32 %): three hues apart for sky, sage and teal, text
  // 5.8–8.3:1, at least 0.049 apart in OKLab. Outlines: Comment lifted with 15 %
  // Foreground (#7886b0: 3.9:1 on the cards, Comment itself is 3.0:1). Focus: Cyan 75 % over Current Line (#72b9cb,
  // 5.3:1 on dialogs): clear, but no longer the loudest thing next to the primary button.
  { id: 'dracula', name: 'Dracula', base: 'dark', late: '#fe7674', colors: {
    background: '#21222c', surface: '#282a36', text: '#f8f8f2', line: '#7886b0', primary: '#bd93f9', primaryText: '#282a36',
    accent: '#ff79c6', success: '#50fa7b', warning: '#f1fa8c', error: '#ff5555', focus: '#72b9cb',
    toneSky: '#4c5f75', toneSage: '#305444', toneSand: '#6d5747', toneRose: '#713941', toneLilac: '#584c74', toneTeal: '#406965',
  } },
  // Nord: page = nord0, cards = nord1, text = nord6, primary = nord8. Outlines: nord3 (#4c566a) is 1.7:1 on nord0, so
  // nord9 (#81a1c1, 4.6:1), the closest official tone that reaches 3:1. Focus: nord4 (#d8dee9), apart from the primary
  // and from «now» (nord13). Error and incidents: nord11 (#bf616a) is 3.1:1 on nord0 and 2.5:1 on nord1, and no
  // official red or orange reaches 4.5:1 on nord1, so nord11 mixed half and half with nord6 (#d6a8af, 4.8:1 on nord1).
  { id: 'nord', name: 'Nord', base: 'dark', late: '#d6a8af', colors: {
    background: '#2e3440', surface: '#3b4252', text: '#eceff4', line: '#81a1c1', primary: '#88c0d0', primaryText: '#2e3440',
    accent: '#d08770', success: '#a3be8c', warning: '#ebcb8b', error: '#d6a8af', focus: '#d8dee9',
    toneSky: '#3b4c66', toneSage: '#3e4d3c', toneSand: '#54503a', toneRose: '#553a41', toneLilac: '#4b3f55', toneTeal: '#2f4f52',
  } },
  // Solarized light: page = base2, cards = base3. Text: base00 (#657b83) is 3.6:1 on base2 and base01 (#586e75) 4.4:1,
  // so base02 (#073642), the closest official tone that reaches 4.5:1 on both. Primary: no accent reaches 4.5:1 with any
  // official text colour (blue #268bd2 with base03: 4.1:1), so base01 (#586e75) with base3 (5.0:1). Outlines: base00
  // (3.6:1). Error and incidents: red #dc322f is 3.8:1 on base2 and no official accent reaches 4.5:1, so red mixed
  // 80/20 with base03 (#b03130, 5.2:1 on base2).
  { id: 'solarized-light', name: 'Solarized clar', base: 'light', late: '#b03130', colors: {
    background: '#eee8d5', surface: '#fdf6e3', text: '#073642', line: '#657b83', primary: '#586e75', primaryText: '#fdf6e3',
    accent: '#cb4b16', success: '#859900', warning: '#b58900', error: '#b03130', focus: '#6c71c4',
    toneSky: '#d5e3ea', toneSage: '#e1e5c4', toneSand: '#efe0b8', toneRose: '#f2d5c8', toneLilac: '#e3dcee', toneTeal: '#cfe8e2',
  } },
]

export const themePreset = (id: string) => THEME_PRESETS.find(p => p.id === id) ?? null
