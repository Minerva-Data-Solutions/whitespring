# Redisseny visual: Projectes, Tasques, Avui, economia del projecte i Clients

## Destination

Brief + spec slim de **`visual-redesign`** (v0.38.0) amb maquetes validades per sobre del 9/10: vista «Línia de temps»
de Projectes i «Equip» de Tasques, Avui en dues columnes, economia i risc del projecte simplificats i molt visuals, i
l'apartat de Clients (Kanban, llista, propers passos i fitxa del client).

## Notes

- Demanat pel propietari el 2026-12-11. Separat de [`offer-to-project`](../offer-to-project/map.md) (v0.37.0) el
  mateix dia: «dividir en dues» (CONFIRMAT). Versió **v0.38.0**, slug `visual-redesign`.
- Procés de disseny (CONFIRMAT): Claude Opus 5.5 dissenya; Grok 4.7 i GPT 6.2 Astra critiquen cada versió (UI, UX,
  claredat, llegibilitat) fins que supera el 9/10; les decisions del propietari són fixes per als crítics.
- Invariants: el progrés mai surt de les hores; desconegut ≠ zero; imports només amb permís; tot per API i agents (les
  dades derivades, com l'avenç o el risc, les calcula el servidor); estats mai només per color; teclat i 390 px.
- Les fases i dependències de la v0.37.0 alimentaran la línia de temps quan existeixin, però la v0.38.0 no en depèn.

## Decisions so far

- [01](decisions/01-vista-visual-de-projectes-i-tasques.md) — Projectes › «Línia de temps» i Tasques › «Equip»; avenç dins la barra (fetes/total, mai hores); camp «revisor».
- [02](decisions/02-avui-en-dues-columnes.md) — Avui en dues columnes (Tasques · Propers passos), objectius a tota l'amplada, setmana i equip a baix.
- [03](decisions/03-economia-i-risc-del-projecte.md) — pressupost = hores × preu/h heretat (empresa → client → projecte), quatre senyals de risc, pestanya «Seguiment».
- [04](decisions/04-clients-kanban-i-fitxa.md) — Clients: Kanban amb proper pas, llista, propers passos i fitxa amb pestanyes.
- Extra (INICIAL, 2026-12-11): botó ✓ per marcar un avís com a llegit i, al mòbil, lliscar cap a l'esquerra (només l'app interna, no el portal).

## Not yet specified

<!-- buit: destinació assolida (2026-12-11). Ordre de construcció (INICIAL): economia i risc → Projectes/Tasques → Avui → avisos → Clients (Clients després de fusionar la v0.37.0, perquè fa servir l'«Oferta»). -->

Consolidat (2026-12-11): brief [features/visual-redesign.md](../../features/visual-redesign.md) i spec [specs/visual-redesign.md](../../specs/visual-redesign.md).

## Out of scope

- Plantilles de servei i oferta → projecte (v0.37.0).
