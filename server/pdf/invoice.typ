// Whitespring document template: invoice, credit note and quote (accounting-invoicing OR-5, accounting 09).
//
// Everything printed comes from `data.json`, written by server/services/accounting/pdf.ts: texts, labels (already
// translated, with the optional second language in `alt`), and amounts already formatted by the server. User text is
// only ever placed as a string value (`#value`), never evaluated as Typst markup, and this file reads nothing else
// besides the optional logo inside the compilation root. The binary runs with --root, --ignore-system-fonts and the
// repository fonts only (DM Sans), without network or packages.

#let d = json("data.json")

#let ink = rgb("#342f2b")
#let muted = rgb("#6b635c")
#let faint = rgb("#9a9189")
#let rule = rgb("#d9d2c5")
#let wash = rgb("#f6f2ea")
#let accent = rgb(d.accent)

#set document(title: d.documentTitle, author: d.issuer.name)
// Sizes for reading at 100 %: body 10 pt, labels 9 pt, the second language and the footer never under 8 pt. A long
// document takes more pages rather than smaller type.
#set text(font: "DM Sans 9pt", size: 10pt, fill: ink, lang: d.lang, number-width: "tabular")
#set par(leading: 0.55em, spacing: 0.9em)

// A string with line breaks, as text (never as markup).
#let lines-of(s) = s.split("\n").map(l => [#l]).join(linebreak())

// A label in the main language with the second one (if any) under it: one point smaller (8 pt at least), in italics.
#let lbl(l, size: 9pt, fill: muted, weight: "regular") = {
  text(size: size, fill: fill, weight: weight)[#l.t]
  if l.alt != none {
    linebreak()
    text(size: calc.max(size - 1pt, 8pt), fill: muted, style: "italic")[#l.alt]
  }
}

#let page-footer = context {
  let here-n = counter(page).get().first()
  let total = counter(page).final().first()
  let fill-in(s) = s.replace("{page}", str(here-n)).replace("{pages}", str(total))
  set text(size: 8pt, fill: muted)
  line(length: 100%, stroke: 0.4pt + rule)
  v(-1pt)
  grid(
    columns: (1fr, auto),
    column-gutter: 12pt,
    align(left, {
      if d.footer != none { lines-of(d.footer) }
      if d.footer != none and d.registry != none { linebreak() }
      if d.registry != none { d.registry }
    }),
    // The page number once, in the main language: the second one adds nothing here.
    align(right, fill-in(d.pageOf.t)),
  )
}

// From the second page on, a compact line says which document the page belongs to («Factura F-2026-0400 · client»), so a
// loose page is still identified; the first page has the full header. The page number stays in the footer.
#let page-header = context {
  if counter(page).get().first() > 1 {
    set text(size: 8pt, fill: muted)
    set par(leading: 0.4em)
    block(width: 100%, {
      text(weight: "bold", fill: ink)[#d.title.t #d.number]
      [ · ]
      [#d.client.name]
    })
    v(-3pt)
    line(length: 100%, stroke: 0.4pt + rule)
  }
}

#set page(
  paper: "a4",
  margin: (top: 18mm, bottom: 24mm, left: 18mm, right: 18mm),
  header: page-header,
  header-ascent: 35%,
  footer: page-footer,
  footer-descent: 30%,
  background: if d.watermark != none {
    rotate(-35deg, text(size: 92pt, weight: "bold", fill: rgb(52, 47, 43, 20))[#d.watermark])
  },
)

// ---- header: logo and issuer, document title and number

#let party(p) = {
  text(weight: "bold", size: 11pt)[#p.name]
  for l in p.lines {
    linebreak()
    text(fill: muted)[#l]
  }
}

#grid(
  columns: (1fr, auto),
  column-gutter: 16pt,
  align(left + top, {
    if d.logo != none {
      image(d.logo, height: 14mm, alt: d.logoAlt)
      v(4mm)
    }
    party(d.issuer)
  }),
  align(right + top, {
    text(size: 22pt, weight: "bold", fill: accent)[#d.title.t]
    if d.title.alt != none {
      linebreak()
      text(size: 11pt, fill: muted, style: "italic")[#d.title.alt]
    }
    v(2mm)
    text(size: 13pt, weight: "bold")[#d.number]
  }),
)

#v(6mm)
#line(length: 100%, stroke: 1.2pt + accent)
#v(5mm)

// ---- client and dates

#grid(
  columns: (1fr, auto),
  column-gutter: 24pt,
  align(left + top, {
    lbl(d.labels.client)
    v(1.5mm)
    party(d.client)
  }),
  align(left + top, grid(
    columns: (auto, auto),
    column-gutter: 14pt,
    row-gutter: 7pt,
    ..d.meta.map(m => (lbl(m.label), align(right + horizon, text(weight: "medium")[#m.value]))).flatten(),
  )),
)

#if d.rectifies != none {
  v(5mm)
  block(width: 100%, fill: wash, inset: (x: 10pt, y: 8pt), radius: 3pt, {
    grid(
      columns: (auto, 1fr),
      column-gutter: 14pt,
      row-gutter: 6pt,
      lbl(d.rectifies.label), text(weight: "medium")[#d.rectifies.value],
      lbl(d.rectifies.reasonLabel), lines-of(d.rectifies.reason),
    )
  })
}

#v(7mm)

// ---- lines: the header repeats on every page. The unit goes under the price («/ hora»: what the price is for), so the
// concept keeps most of the width; the tax column wraps a «no tax» word instead of widening.

#let head(l, end: false) = align(if end { right + bottom } else { left + bottom }, lbl(l, fill: muted, weight: "medium"))
#let tax-col = 4.6em
#let cols = if d.showDiscount { (1fr, auto, auto, auto, tax-col, auto) } else { (1fr, auto, auto, tax-col, auto) }
#let header-cells = (
  head(d.labels.description),
  head(d.labels.quantity, end: true),
  head(d.labels.price, end: true),
  ..if d.showDiscount { (head(d.labels.discount, end: true),) } else { () },
  head(d.labels.tax, end: true),
  head(d.labels.amount, end: true),
)
#let tax-cell(l) = if l.taxRef != none { [#l.tax#super[#l.taxRef]] } else { [#l.tax] }

#table(
  columns: cols,
  stroke: (x, y) => if y == 0 { (bottom: 0.8pt + ink) } else { (bottom: 0.4pt + rule) },
  inset: (x: 5pt, y: 6pt),
  align: (x, y) => if x == 0 { left + top } else { right + top },
  table.header(repeat: true, ..header-cells),
  ..d.lines.map(l => (
    lines-of(l.description),
    [#l.quantity],
    if l.unit != none { [#l.price] + linebreak() + text(size: 8.5pt, fill: muted, "/ " + l.unit) } else { [#l.price] },
    ..if d.showDiscount { ([#l.discount],) } else { () },
    tax-cell(l),
    text(weight: "medium")[#l.amount],
  )).flatten(),
)

#v(5mm)

// ---- tax summary and totals: kept together

#block(breakable: false, grid(
  columns: (1fr, 7.4cm),
  column-gutter: 22pt,
  align(left + top, if d.taxGroups.len() > 0 {
    lbl(d.labels.taxSummary, weight: "medium")
    v(1mm)
    table(
      columns: (1fr, auto, auto),
      stroke: (x, y) => if y == 0 { (bottom: 0.6pt + ink) } else { (bottom: 0.4pt + rule) },
      inset: (x: 6pt, y: 5pt),
      align: (x, y) => if x == 0 { left + top } else { right + top },
      table.header(repeat: false, head(d.labels.taxName), head(d.labels.base, end: true), head(d.labels.taxAmount, end: true)),
      ..d.taxGroups.map(g => (
        if g.ref != none { [#g.name#super[#g.ref]] } else { [#g.name] },
        [#g.base],
        [#g.amount],
      )).flatten(),
    )
  }),
  align(right + top, {
    table(
      columns: (1fr, auto),
      stroke: none,
      inset: (x: 4pt, y: 4.5pt),
      align: (x, y) => if x == 0 { left + horizon } else { right + horizon },
      ..d.totals.map(r => if r.strong {
        (
          table.cell(fill: wash, lbl(r.label, size: 10pt, fill: ink, weight: "bold")),
          table.cell(fill: wash, text(size: 13pt, weight: "bold", fill: accent)[#r.value]),
        )
      } else {
        (lbl(r.label), [#r.value])
      }).flatten(),
    )
  }),
))

// ---- «no tax» reasons: label and legal text

#if d.exemptions.len() > 0 {
  v(4mm)
  for e in d.exemptions {
    block(spacing: 6pt, text(size: 9pt, fill: muted, {
      super[#e.ref]
      [ ]
      text(weight: "medium", fill: ink)[#e.label]
      [ — ]
      lines-of(e.legalText)
    }))
  }
}

// ---- payment details and notes

#if d.bank != none or d.notes != none {
  v(7mm)
  block(breakable: false, grid(
    columns: (1fr, 1fr),
    column-gutter: 22pt,
    align(left + top, if d.bank != none {
      lbl(d.labels.bank, weight: "medium")
      v(1.5mm)
      grid(
        columns: (auto, 1fr),
        column-gutter: 10pt,
        row-gutter: 5pt,
        ..d.bank.map(r => (lbl(r.label), text(weight: "medium")[#r.value])).flatten(),
      )
    }),
    align(left + top, if d.notes != none {
      lbl(d.labels.notes, weight: "medium")
      v(1.5mm)
      lines-of(d.notes)
    }),
  ))
}
