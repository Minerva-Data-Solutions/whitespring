# Llista ràpida i objectius

## Destination

Brief + spec slim de la **v0.11.0 `quick-list-goals`**, sense decisions obertes: a Avui, una **llista ràpida** de coses
petites ordenades per dia, sense haver de penjar d'un projecte, on el que no s'ha fet passa sol al dia següent; i
**objectius** setmanals o mensuals (de l'empresa o d'una persona) que es desgranen en elements més petits i en
mostren el progrés. Tot operable per API i MCP.

## Notes

- Versió: **v0.11.0** (CONFIRMAT pel propietari, 2026-11-17).
- CONFIRMAT pel propietari (2026-11-17):
  - **Dues entitats separades:** els elements de la llista ràpida no són tasques de projecte (les tasques continuen
    vivint als projectes, amb venciment, hores i planificació).
  - La llista ràpida viu a **Avui**, ordenada per dies, i el que no s'ha fet **s'arrossega** al dia següent.
  - Objectius **setmanals o mensuals**, de l'empresa o de qui sigui, que es desgranen en tasques més petites.
  - **Convertir en tasca** entra a la v0.11.0: un element es converteix en tasca d'un projecte que la persona veu (com
    els propers passos); es crea la tasca i l'element queda fet. També hi entren la **recurrència** i un **resum de
    període** (tiquets 7 i 8).
  - Exemples: «revisar tots els correus», «enviar proposta X», «trobar tres clients aquest mes», «fer la declaració X»,
    «preparar la formació de tal aquesta setmana».
- Invariants que no canvien: tot passa per `server/services` i `/api/v1`; res surt al portal; l'**àrea personal és
  invisible** per a tothom excepte el seu propietari (si un element és personal, ni l'admin no el veu); venciment ≠
  bloc planificat ≠ sessió real; desconegut ≠ zero (un objectiu sense mesura no mostra 0 %); arxivar abans d'esborrar;
  accessibilitat (alternativa al drag-and-drop per reordenar o moure de dia).
- Base: Avui (v0.1), tasques i planificació (v0.1–v0.2), propers passos de clients (v0.10: també surten a Avui; cal
  decidir com hi conviuen), avisos (v0.5), automatitzacions (v0.9).
- Forge: tiquets locals (Gitea/GitHub TBD). Pla, no fer.
- Contracte (fase B, 2026-11-17): [brief](../../features/quick-list-goals.md) · [spec](../../specs/quick-list-goals.md) · [v0.11.0](../../v0.11.0/overview.md).

## Decisions so far

- [Llistes i objectius en eines comparables](./decisions/01-llistes-i-objectius-en-eines-comparables.md) ([asset](./assets/01-llistes-i-objectius-en-eines-comparables.md)) — recerca: dues famílies d'arrossegament (la data es queda i es marca endarrerit, o es mou sola amb comptador); la trampa és l'acumulació (Sunsama arxiva als 4 dies); ordre manual i llista personal arreu; objectius mesurats amb fet/no fet, comptador amb meta o elements fets/totals; cap eina jutja sola el final del període; reordenar amb botons i Alt+fletxes (APG). Proposta: arrossegament calculat en llegir Avui amb «arrossegat N dies», «Cal decidir» als 5 dies (mai arxivat sol), objectius de setmana ISO o mes amb tancament explícit.
- [Element de la llista ràpida](./decisions/02-element-de-la-llista-rapida.md) — privat de qui el crea (ni l'admin el veu), sense assignar-lo a altres; títol, dia opcional («sense dia») i nota; vincles opcionals a un objectiu, un client o un projecte que la persona veu (només enllaç); s'esborra de debò, i els fets es conserven amb el dia.
- [Dies, arrossegament i ordre](./decisions/03-dies-arrossegament-i-ordre.md) — l'obert d'un dia passat surt sol a avui amb «arrossegat N dies» (calculat en llegir, sense tasca nocturna); als 5 dies, «Cal decidir» (replanificar, sense dia o esborrar; mai sol); Avui + 7 dies plegats + «Sense dia»; arrossegar, Alt+↑↓ i menú «Mou…»; els fets es queden ratllats al seu dia i van a l'historial.
- [Objectius: període, propietari i progrés](./decisions/04-objectius-periode-propietari-i-progres.md) — d'empresa (visibles a l'equip, amb responsable) o personals (privats); setmana dl–dg o mes; mesura triada: comptador amb meta, elements fets/totals o fet/no fet (mai 0 % sense mesura); es desgranen en elements i tasques, i vincular un element a un objectiu d'empresa el comparteix; en acabar el període, tancament a mà (assolit, parcial, no assolit, descartat) amb «Porta'l al període següent».
- [Avui i on es veuen els objectius](./decisions/05-avui-i-on-es-veuen-els-objectius.md) — Avui: temporitzador → franja compacta d'objectius actius (+1, «Per tancar») → llista ràpida ampla → la graella actual; pàgina «Objectius» al menú amb setmana i mes, fletxes, filtre empresa/personals, fitxa i historial; els propers passos amb clients es queden a la seva targeta.
- [API, agents, avisos i automatitzacions](./decisions/06-api-agents-avisos-i-automatitzacions.md) — llista i objectius personals: només la persona i els seus assistents (tokens personals, OAuth), mai identitats d'agent ni l'admin; objectius d'empresa: els agents ho fan tot excepte tancar-los; avisos només d'objectius («Per tancar», tancat); dos esdeveniments d'objectius d'empresa (meta assolida, tancat) per a regles d'instal·lació.
- [Recurrència](./decisions/07-recurrencia.md) — sis patrons fixos (dia, laborables, setmana, mes, trimestre, any) amb «cada N»; una sola repetició oberta: la següent substitueix la no feta (queda «no feta», sense arrossegar); objectius recurrents setmanals o mensuals que neixen buits cada període.
- [Resum de període](./decisions/08-resum-de-periode.md) — dos resums: d'empresa (objectius d'empresa i resultat, per a tot l'equip) i personal (els meus objectius i elements fets, no fets i esborrats), sense barrejar-los; a la pàgina Objectius i, el dilluns i el dia 1, una targeta a Avui que es pot tancar; sense correu.

## Not yet specified

<!-- destinació assolida (2026-11-17): només queda l'editor de blocs, que és un pathfinder a part. -->

- La nota podria fer servir l'editor de blocs tipus Notion (amb `/` i crida a un agent) que el propietari vol per a les
  tasques: pathfinder separat després d'aquest (demanat 2026-11-17). Fins llavors, Markdown com la resta de l'app.

## Out of scope

- Fusionar la llista ràpida amb les tasques de projecte (decidit: entitats separades).
- OKR complets (key results ponderats, alineació en cascada, puntuacions).
