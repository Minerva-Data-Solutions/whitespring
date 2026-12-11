## Question

Quina direcció visual tenen els elements del menú lateral (Grok 4.7, GPT 6.2 i Claude proposen en HTML; s'itera fins que agradi).

## Done means

El propietari ha triat una variant i els detalls d'estat (actual, hover, focus, plegat).

## Type

prototype

## Status

closed

## Claimed by

Claude amb el propietari (2026-12-11)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Ronda 1 (2026-12-11): 11 variants de Grok 4.7, GPT 6.2 i Claude ([index.html](../../../design/sidebar-botons/index.html)).
CONFIRMAT pel propietari (2026-12-11): direcció **«Fitxa»**: la pàgina actual com una fitxa amb vora de tinta i ombra
dura curta. Ronda 2 en marxa (`fitxa-*.html`): dues variants per dissenyador. Falta triar-ne una i els detalls (fosc,
hover, focus, plegat, mòbil).

CONFIRMAT pel propietari (2026-12-11): **claude-2 · «Fitxa de pàgina»** ([fitxa-claude.html](../../../design/sidebar-botons/fitxa-claude.html)).

- **Pàgina actual:** fitxa del color de la pàgina (`--nav-card-fill`, `base-200`), vora de tinta (`--edge-ink`) i ombra
  de 2 px recta cap avall (`--nav-card-ink`): «ets aquí», no «clica'm» (els botons la fan en diagonal i s'aixequen).
  No reacciona al ratolí. En fosc, l'ombra és un pas sòlid de la línia del tema (`base-300` al 55 %), no negra; els
  temes propis foscos el reben de `server/services/themes/css.ts`.
- **La resta:** sense caixa; icones en gris (`--muted`); el hover subratlla el nom i enfosqueix la icona. Al menú
  reduït, on no hi ha nom, el hover és un rentat. Focus: l'anella de sempre.
- **Comptadors i dreceres:** comptador rectangular (`--radius-selector`), drecera a 12 px.
- **Mòbil:** la barra inferior fa servir la mateixa fitxa (`.nav-tab-on`) en lloc del bloc de tinta.
- **Configuració:** el submenú (`.nav-sub`) conserva l'anella, sense la fitxa.

Aplicat a la branca `feature/sidebar-fitxa` (2026-12-11): `main.css`, `default.vue`, `themes/css.ts`.
