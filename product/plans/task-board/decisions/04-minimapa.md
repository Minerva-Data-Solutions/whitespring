## Question

Què és el minimapa: què hi surt (columnes amb comptador, targetes en miniatura, la finestra visible), com es fa servir (arrossegar la finestra, clicar per saltar, teclat amb fletxes) i com s'anuncia; on es veu (sempre, només quan el tauler no hi cap, també al mòbil).

## Done means

Hi ha decidit el comportament del minimapa amb ratolí, teclat i lector de pantalla, quan surt, i el seu patró ARIA.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-18)

## Blocked by

- [Taulers per estat en eines comparables](./01-taulers-per-estat-en-eines-comparables.md)
- [On viu el tauler i què mostra](./02-on-viu-el-tauler-i-que-mostra.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-18). El model és el minimapa de VS Code (Jira no en té cap, segons la
[recerca](./01-taulers-per-estat-en-eines-comparables.md)):

- **Què mostra:** una franja sota el tauler amb cada columna en miniatura. De cada columna surten:
  - el nom i el comptador;
  - les targetes com a ratlletes, i les vençudes amb un altre color i també amb una marca, no només amb color.

  A sobre, un rectangle marca la part del tauler que es veu.
- **Com es fa servir:**
  - Amb el ratolí: arrossegant el rectangle es desplaça el tauler, i clicant una columna s'hi salta.
  - Amb el teclat i el lector de pantalla: cada columna del minimapa és un botó, d'almenys 24 px, dins d'un `nav`
    («Minimapa del tauler»), per exemple «Ves a En revisió, 4 tasques». En prémer-lo, el tauler es desplaça fins a la
    columna i el focus passa a la seva capçalera.
  - El rectangle només és per al ratolí (`aria-hidden`).
  - El tauler conserva la barra de desplaçament i és una regió que rep el focus, de manera que també es desplaça amb
    les fletxes.
- **Quan surt:**
  - A l'escriptori, només quan el tauler és més ample que la pantalla. Queda enganxat a sota, amb `scroll-padding`
    perquè mai tapi l'element amb el focus (WCAG 2.4.11).
  - Al mòbil, el tauler mostra una columna alhora i el minimapa es converteix en pestanyes d'estat amb el comptador.
