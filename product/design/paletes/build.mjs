// Builds the palette proposal from palettes.json: palettes.css (to try each palette on the real app), a contrast
// report (WCAG 2.x) and index.html. No dependencies. Usage: node build.mjs [--check]
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const { palettes } = JSON.parse(readFileSync(join(here, 'palettes.json'), 'utf8'))
const TONES = ['sky', 'sage', 'sand', 'rose', 'lilac', 'teal']
/** The tones' names for people (the ids stay as the CSS variables are called). */
const TONE_NAME = { sky: 'blau', sage: 'sàlvia', sand: 'sorra', rose: 'rosa', lilac: 'lila', teal: 'turquesa' }
const pairName = pair => pair.split('/').map(t => TONE_NAME[t]).join(' i ')
const dec = (n, digits) => n.toFixed(digits).replace('.', ',')

const rgb = hex => [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16))
const hex = c => `#${c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`
const mix = (a, b, t) => hex(rgb(a).map((v, i) => v * t + rgb(b)[i] * (1 - t))) // t of a over b
const lum = h => { const [r, g, b] = rgb(h).map(v => v / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05) }
const readable = (bg, light, dark) => (ratio(light, bg) >= ratio(dark, bg) ? light : dark)
// OKLab (Björn Ottosson): a perceptual distance, used to check that two category tones do not look like the same one.
function oklab(h) {
  const [r, g, bl] = rgb(h).map(v => v / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * bl), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * bl), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * bl)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}
const apart = (a, b) => Math.hypot(...oklab(a).map((v, i) => v - oklab(b)[i]))
/** The two tones of a mode that look most alike, and how far apart they are. */
function closest(m) {
  let best = null
  for (let i = 0; i < TONES.length; i++) for (let j = i + 1; j < TONES.length; j++) {
    const d = apart(m.tones[TONES[i]], m.tones[TONES[j]])
    if (!best || d < best.d) best = { pair: `${TONES[i]}/${TONES[j]}`, d }
  }
  return best
}
/** Below this, two pastel categories read as one (the first proposals sat at 0.02–0.03 in the dark). */
const MIN_APART = 0.045

/** Fills in what a mode leaves out: dark tones are the light ones sunk into the dark paper; semantic text is chosen for contrast. */
function resolve(p, mode) {
  const m = { ...p[mode] }
  if (!m.tones) m.tones = Object.fromEntries(TONES.map(t => [t, mix(p.light.tones[t], m.paper, 0.22)]))
  m.now ??= p.light.now
  m.running ??= p.light.running
  const [lightText, darkText] = mode === 'light' ? [m.paper, m.ink] : [m.ink, m.canvas]
  for (const k of ['success', 'warning', 'error', 'info']) m[`on${k[0].toUpperCase()}${k.slice(1)}`] = readable(m[k], lightText, darkText)
  m.muted = { canvas: mix(m.ink, m.canvas, 0.76), paper: mix(m.ink, m.paper, 0.76) }
  m.fieldLine = mix(m.ink, m.paper, 0.62)
  if (mode === 'dark') m.outline = mix(m.ink, m.paper, 0.5)
  return m
}

/** [label, ratio, minimum] for every pair the interface relies on. */
function checks(m) {
  const out = [
    ['text / fons', ratio(m.ink, m.canvas), 7], ['text / paper', ratio(m.ink, m.paper), 7],
    ['text secundari / fons', ratio(m.muted.canvas, m.canvas), 4.5], ['text secundari / paper', ratio(m.muted.paper, m.paper), 4.5],
    ['text del botó principal', ratio(m.onAction, m.action), 4.5],
    ['focus / fons', ratio(m.focus, m.canvas), 3], ['focus / paper', ratio(m.focus, m.paper), 3],
    ['«vençuda» / paper', ratio(m.late, m.paper), 4.5], ['«vençuda» / fons', ratio(m.late, m.canvas), 4.5],
    ['contorn de camp / paper', ratio(m.fieldLine, m.paper), 3],
    ['contorn / paper', ratio(m.outline ?? m.ink, m.paper), 3],
    ...TONES.map(t => [`text / to ${t}`, ratio(m.ink, m.tones[t]), 4.5]),
    // Semantic fills that carry text in the app: the destructive button and the «overlap» mark. Info and success only
    // appear as tones with ink text (see .badge-* and .alert-* in main.css), so they are not text backgrounds.
    ...['warning', 'error'].map(k => [`text / ${k}`, ratio(m[`on${k[0].toUpperCase()}${k.slice(1)}`], m[k]), 4.5]),
  ]
  // The primary button is outlined in ink, so its fill only needs to be told apart from the page by that outline.
  return out.map(([label, r, min]) => ({ label, ratio: r, min, ok: r >= min }))
}

// `outline` is the colour of borders: the ink itself in light mode, a quieter step in the dark (still 3:1 on paper).
const vars = (m, outline = m.ink) => `
  --color-base-100: ${m.paper}; --color-base-200: ${m.canvas}; --color-base-300: ${outline}; --color-base-content: ${m.ink};
  --color-primary: ${m.action}; --color-primary-content: ${m.onAction};
  --color-secondary: ${mix(m.ink, m.paper, 0.7)}; --color-secondary-content: ${m.paper};
  --color-accent: ${m.signal}; --color-accent-content: ${readable(m.signal, m.paper, m.ink)};
  --color-neutral: ${m.ink}; --color-neutral-content: ${m.canvas};
  --color-info: ${m.info}; --color-info-content: ${m.onInfo}; --color-success: ${m.success}; --color-success-content: ${m.onSuccess};
  --color-warning: ${m.warning}; --color-warning-content: ${m.onWarning}; --color-error: ${m.error}; --color-error-content: ${m.onError};
  --focus: ${m.focus}; --late: ${m.late};
  ${TONES.map(t => `--tone-${t}: ${m.tones[t]};`).join(' ')}
  --tone-now: var(--tone-${m.now}); --tone-running: var(--tone-${m.running});`

const css = `/* Generated by build.mjs from palettes.json — do not edit. Set <html data-palette="…"> to try a palette on the app. */\n${palettes.map((p) => {
  const l = resolve(p, 'light'), d = resolve(p, 'dark')
  return `:root[data-palette="${p.id}"] {${vars(l)}\n  --shadow-ink: ${l.ink};\n}
@media (prefers-color-scheme: dark) { :root[data-palette="${p.id}"]:not([data-theme="whitespring"]) {${vars(d, mix(d.ink, d.paper, 0.5))}\n  --shadow-ink: ${mix(d.ink, d.canvas, 0.32)};\n} }
:root[data-palette="${p.id}"][data-theme="whitespring-dark"] {${vars(d, mix(d.ink, d.paper, 0.5))}\n  --shadow-ink: ${mix(d.ink, d.canvas, 0.32)};\n}`
}).join('\n')}\n`
writeFileSync(join(here, 'palettes.css'), css)

let failed = 0
const report = palettes.map(p => ({ p, modes: ['light', 'dark'].map(mode => ({ mode, m: resolve(p, mode), list: checks(resolve(p, mode)) })) }))
for (const { p, modes } of report) for (const { mode, list } of modes) {
  const bad = list.filter(c => !c.ok)
  const near = closest(resolve(p, mode))
  // The current palette is the reference: its weak pair is reported in the page, not treated as a failure of the proposal.
  if (near.d < MIN_APART && p.id !== 'minerva') bad.push({ label: `tons ${near.pair} massa semblants`, ratio: near.d, min: MIN_APART })
  failed += bad.length
  console.log(`${p.id.padEnd(9)} ${mode.padEnd(5)} ${bad.length ? 'FAIL ' + bad.map(c => `${c.label} ${c.ratio.toFixed(3)} < ${c.min}`).join('; ') : `ok (contrast mín. ${Math.min(...list.map(c => c.ratio / c.min * 1)).toFixed(2)}× el llindar; tons més propers ${near.pair} a ${near.d.toFixed(3)})`}`)
}
if (process.argv.includes('--check')) process.exit(failed ? 1 : 0)

// ---- index.html
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const shots = id => ['avui', 'tasques', 'planificacio', 'projecte', 'avui-fosc', 'planificacio-fosc', 'avui-mobil'].filter(n => existsSync(join(here, 'captures', `${id}-${n}.png`)))
const swatch = (label, value, on) => `<div class="sw" style="background:${value};color:${on}"><span>${label}</span><code>${value.toUpperCase()}</code></div>`
const specimen = m => `<div class="spec" style="background:${m.canvas};color:${m.ink};--ink:${m.ink};--paper:${m.paper}">
  <div class="spec-card" style="background:${m.tones[m.now]}"><small>Ara · en marxa des de les 09:27</small><strong>Disseny visual de la botiga</strong><span class="pill" style="background:${m.paper}">Web i botiga en línia</span></div>
  <div class="spec-row"><button style="background:${m.action};color:${m.onAction}" class="primary">Afegeix una sessió</button><button style="background:${m.paper}">Exporta CSV</button>
    <span class="pill" style="background:${m.tones.rose}">Bloquejada</span><span class="pill" style="background:${m.tones.sage}">En curs</span><span class="pill" style="background:${m.tones.sand}">En revisió</span><span class="pill" style="background:${m.tones.sky}">Preparada</span><span class="pill" style="background:${m.tones.teal}">Feta</span><span class="pill" style="background:${m.tones.lilac}">Projecte 5</span>
    <span class="late" style="color:${m.late}">⚠ ds., 14 de nov.</span></div>
  <div class="spec-table" style="background:${m.paper}"><div><b>Textos de les categories</b><i style="color:${m.muted.paper}">Web i botiga en línia</i></div><div><b>API de disponibilitat</b><i style="color:${m.muted.paper}">App de reserves</i></div></div>
</div>`
const section = ({ p, modes }, i) => {
  const [L, D] = modes
  const worst = Math.min(...[...L.list, ...D.list].map(c => c.ratio / c.min))
  return `<section id="${p.id}">
  <header><p class="num">${i === 0 ? 'Referència' : `Proposta ${i}`}</p><h2>${esc(p.name)} <span>${esc(p.tag)}</span></h2><p class="ref">${esc(p.ref)}</p><p>${esc(p.why)}</p></header>
  <div class="swatches">${swatch('Fons', L.m.canvas, L.m.ink)}${swatch('Paper', L.m.paper, L.m.ink)}${swatch('Tinta', L.m.ink, L.m.paper)}${swatch('Acció', L.m.action, L.m.onAction)}${swatch('Senyal', L.m.signal, readable(L.m.signal, L.m.paper, L.m.ink))}${TONES.map(t => swatch(TONE_NAME[t], L.m.tones[t], L.m.ink)).join('')}</div>
  <div class="pair">${specimen(L.m)}${specimen(D.m)}</div>
  <p class="contrast">Tons de categoria: els dos que més s'assemblen són ${pairName(closest(L.m).pair)} en clar (${dec(closest(L.m).d, 3)}) i ${pairName(closest(D.m).pair)} en fosc (${dec(closest(D.m).d, 3)}); per sota de ${dec(MIN_APART, 3)} dues categories es confonen${Math.min(closest(L.m).d, closest(D.m).d) < MIN_APART ? ' — <b>aquesta no hi arriba</b>' : ''}.</p>
  <p class="contrast">Contrast (WCAG 2.x): ${[...L.list, ...D.list].every(c => c.ok) ? `totes les ${L.list.length * 2} parelles comprovades passen` : '<b>alguna parella no passa</b>'}; la més justa queda a ${dec(worst, 2)}× el seu llindar. Text sobre fons ${dec(L.list[0].ratio, 1)}:1, text secundari ${dec(L.list[2].ratio, 1)}:1, botó principal ${dec(L.list[4].ratio, 1)}:1.</p>
  ${shots(p.id).length ? `<div class="shots">${shots(p.id).map(n => `<a href="captures/${p.id}-${n}.png"><img loading="lazy" src="captures/${p.id}-${n}.png" alt="${esc(p.name)}: ${n} a l'app real"></a>`).join('')}</div>` : ''}
</section>`
}
const intro = existsSync(join(here, 'intro.html')) ? readFileSync(join(here, 'intro.html'), 'utf8') : ''
const outro = existsSync(join(here, 'veredicte.html')) ? readFileSync(join(here, 'veredicte.html'), 'utf8') : ''
writeFileSync(join(here, 'index.html'), `<!doctype html>
<html lang="ca"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Whitespring · proposta de paletes</title>
<style>
  :root { color-scheme: light; --bg: #f4f4f1; --fg: #1c1c1a; --line: #1c1c1a22; }
  * { box-sizing: border-box; } body { margin: 0; background: var(--bg); color: var(--fg); font: 16px/1.55 "DM Sans", ui-sans-serif, system-ui, sans-serif; }
  main { max-width: 1180px; margin: 0 auto; padding: 48px 20px 96px; } h1 { font-size: 2.4rem; line-height: 1.1; letter-spacing: -0.02em; margin: 0 0 12px; }
  .lead { max-width: 62ch; font-size: 1.1rem; } nav { display: flex; flex-wrap: wrap; gap: 8px; margin: 24px 0 8px; } nav a { color: inherit; border: 1.5px solid var(--fg); border-radius: 999px; padding: 4px 14px; text-decoration: none; font-weight: 600; }
  section { margin-top: 64px; padding-top: 32px; border-top: 1.5px solid var(--fg); } section header { max-width: 70ch; } .num { margin: 0; font-weight: 700; font-size: .85rem; }
  h2 { font-size: 1.9rem; letter-spacing: -0.02em; margin: 4px 0 6px; } h2 span { font-weight: 400; font-size: 1.1rem; opacity: .75; margin-left: 8px; } .ref { font-style: italic; margin: 0 0 8px; }
  .swatches { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 8px; margin: 20px 0; }
  .sw { border: 1.5px solid #0003; border-radius: 10px; padding: 34px 10px 8px; display: flex; flex-direction: column; font-size: .8rem; font-weight: 600; } .sw code { font: 500 .72rem ui-monospace, monospace; opacity: .85; }
  .pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; }
  .spec { border: 1.5px solid var(--ink); border-radius: 14px; padding: 18px; display: flex; flex-direction: column; gap: 14px; }
  .spec-card { border: 1.5px solid var(--ink); border-radius: 14px; padding: 16px; box-shadow: 4px 4px 0 var(--ink); display: flex; flex-direction: column; gap: 4px; align-items: flex-start; } .spec-card strong { font-size: 1.35rem; font-weight: 800; letter-spacing: -0.02em; } .spec-card small { font-weight: 600; }
  .spec-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; } .spec button { font: inherit; font-size: .875rem; font-weight: 600; color: inherit; border: 1.5px solid var(--ink); border-radius: 8px; padding: 7px 14px; } .spec .primary { box-shadow: 2px 2px 0 var(--ink); }
  .pill { border: 1.5px solid var(--ink); border-radius: 999px; padding: 1px 10px; font-size: .78rem; font-weight: 600; } .late { font-weight: 700; font-size: .85rem; }
  .spec-table { border: 1.5px solid var(--ink); border-radius: 14px; } .spec-table div { padding: 10px 14px; display: flex; flex-direction: column; } .spec-table div + div { border-top: 1px solid color-mix(in oklab, var(--ink) 14%, transparent); } .spec-table i { font-style: normal; font-size: .82rem; }
  .contrast { font-size: .9rem; margin: 14px 0 0; } .shots { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; margin-top: 18px; } .shots img { width: 100%; display: block; border: 1.5px solid var(--fg); border-radius: 10px; }
  table { border-collapse: collapse; width: 100%; margin-top: 12px; } th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--line); vertical-align: top; } th { font-size: .85rem; }
  .verdict { margin-top: 64px; padding: 28px; border: 1.5px solid var(--fg); border-radius: 14px; background: #fff; box-shadow: 6px 6px 0 var(--fg); }
</style></head><body><main>
<h1>Proposta de paletes</h1>
${intro}
<nav>${report.map(({ p }) => `<a href="#${p.id}">${esc(p.name)}</a>`).join('')}<a href="#veredicte">Veredicte</a></nav>
${report.map(section).join('\n')}
${outro}
</main></body></html>
`)
