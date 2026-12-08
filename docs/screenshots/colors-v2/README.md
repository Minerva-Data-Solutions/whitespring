# Colors v2 — captures

Captures de la v0.36.1 (colors i moviment), fetes amb Playwright (Chromium) sobre les dades del seed e2e, amb
`prefers-reduced-motion: reduce` perquè no surtin animacions a mitges.

- `before/<tema>/` — abans (v0.36.0, `main` dfcd176).
- `after/<tema>/` — després (la branca, estat final).
- `after/motion/` — moviment a Dracula: `*-strip.png` (8 fotogrames, reproducció alentida 10×) i `*.webm` (velocitat
  real) d'obrir un diàleg, la fitxa de tasca, «Necessita atenció», afegir a la llista ràpida i canviar de tema.

Temes: `dracula`, `whitespring-light`, `whitespring-dark`, `nord`, `solarized-light`. Mides: `desktop-*` 1440×900 i
`mobile-*` 390×844. Pantalles: `today`, `tasks`, `board`, `projects`, `project` (seguiment), `task` (fitxa),
`planning`, `accounting` (Inici), `invoices` (Vendes), `settings` (Aparença), `dialog-new-task`, `dialog-plan`
(«Planifica»), `dialog-confirm`.

Al Whitespring clar, el primari és el color de marca de prova del seed e2e (un corall): a una instal·lació el tria
l'administrador.
