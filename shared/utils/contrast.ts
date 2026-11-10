// WCAG 2.x contrast. Used to pick readable text on the installation's brand colour (Settings → primary colour), so
// any colour an admin picks keeps button text at the highest contrast available (A19).

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

/** Light or dark text for a background, whichever contrasts more (the theme's own two text colours). */
export function readableOn(bg: string, light = '#f8f5ef', dark = '#1b1917') {
  return contrastRatio(light, bg) >= contrastRatio(dark, bg) ? light : dark
}
