# Auditoria d'UI/UX i estil recomanat

Feta el 2026-11-16 sobre la v0.8.1 amb dades fictícies (7 projectes, 14 tasques, portal, sol·licituds, una proposta i una conversa), a 1440 px, a 375 px i en mode fosc.

## Diagnòstic: per què es veia atapeïda

Nota de partida: **5,5/10**.

| # | Problema | On |
|---|---|---|
| 1 | Text de 12 px a taules, botons i camps (`table-sm`, `btn-sm`, `input-sm` de DaisyUI). | Totes les llistes i formularis |
| 2 | Vora de tinta de 2 px **i** ombra dura a cada element (targetes, botons, camps, insígnies, files): tot crida igual, no hi ha jerarquia. | Tema |
| 3 | Controls incrustats a cada fila (selector d'estat, responsable i data amb marc gruixut) i «Parla amb un agent» escrit a cada tasca. | Tasques, detall de projecte |
| 4 | Dates ISO (`2026-11-14`) i imports crus (`14400.00`, `— EUR`). | Arreu |
| 5 | Capçaleres de pàgina diferents a cada pantalla; ajudes llargues en text petit sota el títol. | Totes |
| 6 | Estats buits = «Encara no hi ha res.» dins d'una taula. | Llistes |
| 7 | Taules que es tallen al mòbil; deu pestanyes que salten de línia. | Tasques, projectes |
| 8 | `confirm()` i `prompt()` del navegador per eliminar. | Temps, planificació, fites, contactes |
| 9 | Detall de projecte sense resum: calia obrir «Hores» per saber com anava. | Projecte |
| 10 | Formularis sense seccions i amb 8 px entre camps. | Configuració, nou projecte |

## Estil recomanat: brutalisme suau

Evolució del neobrutalisme calmat aprovat (no un estil nou): mateixa paleta, mateixa tipografia i mateixa tinta, però l'estructura deixa respirar.

- **Tinta sobre paper**: les superfícies tenen contorn de tinta d'1,5 px i cantonades de 14 px, sense ombra.
- **L'ombra dura vol dir «actua aquí»**: només la porten el botó primari, la targeta «Ara», els formularis de creació oberts, els diàlegs i els menús. La resta s'aixeca en passar-hi el ratolí.
- **Línies fines a dins**: files separades per una línia d'1 px al 14 %; els camps tenen un contorn més suau que les targetes.
- **Estat = to**: cada estat de tasca i de projecte té un to pastel i el text el diu sempre (mai només color).
- **Escala de densitat**: controls de 36 px amb text de 14 px; res per sota de 12 px; 24 px d'aire dins les targetes i entre blocs.
- **Jerarquia de text**: títol de pàgina 30 px/800, títol de secció 17 px/700, línia secundària 13 px.

## Què s'ha canviat

1. Tema nou (`app/assets/css/main.css`): fitxes d'estructura, rols de text, escala de controls, taules, pestanyes que es desplacen, botons desactivats i avisos en tons.
2. Carcassa: menú en tres grups amb títol, més marge, targeta d'usuari compacta, barra de progrés en navegar.
3. Peces compartides: `PageHeader`, `EmptyState`, `DueDate`, `StatusSelect`, `ProjectStatusBadge`, `ConfirmDialog` (+ `useConfirm`), `useFormat` i `utils/format.ts`.
4. Dates humanes («avui», «demà», «dv., 20 nov.», vençudes amb icona i text) i imports en notació local («4.800,00 €») a tota l'app.
5. Tasques: una fila = títol + projecte, estat com a píndola editable, accions amb icona; al mòbil cap sense desplaçament lateral.
6. Projecte: capçalera amb estat i client, resum (hores sobre pressupost, tasques obertes, pendents), alta ràpida d'una línia, tauler amb columnes per to.
7. Temps: resum setmanal amb una barra per dia, sessions amb durada alineada i accions amb icona.
8. Economia: totals per moneda com a xifres grans, avís d'incomplet en to sorra.
9. Converses i sol·licituds: fil amb avatars; redacció dins d'una targeta.
10. Configuració → General en seccions; diàlegs de confirmació propis.

11. Planificació al mòbil: un dia cada cop a tota l'amplada, amb selector de dia; a l'escriptori, la setmana sencera com abans.
12. Errors de càrrega: cada llista, targeta o xifra que falla ho diu i ofereix «Torna-ho a provar»; mai «no hi ha res» ni «0 h».
13. Economia: les xifres incompletes ho diuen al costat del número («conegut», «com a màxim»).

14. Quan una operació falla, la feina es conserva: els formularis i diàlegs mantenen el que s'ha escrit, un canvi rebutjat no té conseqüències i el control torna al valor real, i els controls en línia indiquen que estan desant.
15. Al mòbil, un bloc de Planificació només es mou si es manté premut; lliscar desplaça la pàgina.

16. Formularis: un enviament cada cop a tots (`v-submit`), amb el contingut bloquejat i anunciat mentre viatja; cap doble alta ni text perdut.
17. Blocs que travessen la mitjanit dibuixats a cada dia que toquen; imports acceptats amb coma; cerca que distingeix «cercant», «ha fallat» i «cap resultat».

Cap canvi de regles ni de permisos. Un sol afegit a l'API, compatible: `GET /api/v1/projects/{id}/summary` retorna `tasks.open` i `tasks.blocked`, perquè la pàgina no compti res.

## Notes per ronda

5,5 (partida) → jutge: 6,9 → 7,9 → 8,5 → 8,8 → 9,0 (commit `676c4fc`) → reavaluació completa: 8,6 → 8,9 → 9,0 → 9,1 → 9,1 → **9,2**. Detall al tiquet [01](../decisions/01-estil-visual.md). Captures de l'abans i el després a [`captures/`](./captures/).
