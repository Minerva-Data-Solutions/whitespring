## Question

Com funcionen els propers passos: camps (què, responsable, data, potser hora), estats, avisos (quan, a qui, per correu o només a l'app), com surten a Avui, què passa quan vencen, com es converteixen en tasca i si una reunió pot crear-ne directament?

## Done means

Propers passos i avisos decidits, incloent-hi la relació amb Avui i amb les tasques.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-16)

## Blocked by

- Fitxa i activitat del client

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-16): **data i hora opcional**; avís **el dia** (al matí o a l'hora) i **l'endemà si
encara és obert**; es veuen a **Avui, a la targeta del client i en una llista de tot l'equip**; en fer-lo, **nota
opcional** que queda com a activitat. La resta és INICIAL.

### Un proper pas

| Camp | Notes |
|---|---|
| `title` | Què cal fer (obligatori) |
| `clientId` | El client; `plannedProjectId` opcional si és d'un projecte plantejat |
| `assigneeId` | Una persona de l'equip (mai un agent); per defecte, el responsable comercial del client |
| `dueDate` | Data civil (obligatòria) |
| `dueTime` | Hora local `HH:MM` opcional, en el fus de la instal·lació |
| `status` | `open` · `done` · `cancelled` |
| `doneAt`, `doneBy`, `activityId`, `taskId` | En tancar-lo: qui i quan, l'entrada d'activitat de la nota i la tasca si s'ha convertit |
| `version` | Concurrència optimista |

- Qualsevol persona de l'equip en crea i n'edita; canviar el responsable o la data queda a l'auditoria.
- Es creen des de la fitxa, des del formulari d'una reunió o trucada («i ara què?»), en tancar-ne un altre («crea el
  següent») i en posar un client «En pausa» amb data per reprendre (tiquet 02).

### Avisos (tipus nou `next_step`, a l'app i per correu segons les preferències)

- **El dia:** sense hora, a les 08:00 del fus de la instal·lació; amb hora, a aquella hora. Al responsable.
- **Si venç:** si l'endemà al matí encara és obert, un avís «Endarrerit». Un sol cop per pas i data (si la data canvia,
  torna a avisar).
- Ho fa el planificador de sempre (amb el planificador apagat no hi ha avisos, i Avui ho continua mostrant).

### On es veuen

- **Avui:** una targeta «Propers passos» amb els meus endarrerits, els d'avui i els dels pròxims 7 dies.
- **Targeta del client al kanban:** el proper pas obert més proper (què i data) amb estat **Endarrerit**, **Avui** o, si
  no en té cap, **Sense proper pas** (amb text i icona, no només color). «Sense proper pas» només a Potencial, En
  conversa, Proposta enviada i Client actiu; a En pausa es mostra la data per reprendre si n'hi ha; a Perdut, res.
- **Llista de l'equip** dins la zona de clients: tots els passos oberts, filtrables per persona, client i interval de
  dates (endarrerits primer).

### Tancar-lo

- **Fet**, amb una nota opcional («com ha anat») que es desa com a entrada d'activitat (`note`) del client, i l'opció de
  crear el següent pas al mateix formulari.
- **Cancel·lar**, amb motiu opcional (queda a l'auditoria).
- **Convertir en tasca:** crea una tasca a un projecte del client (o al que triï la persona) amb el mateix títol,
  responsable i venciment, i el pas queda fet amb l'enllaç a la tasca.
