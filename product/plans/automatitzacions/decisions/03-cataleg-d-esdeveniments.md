## Question

Llista tancada d'esdeveniments amb el seu contingut i les regles de visibilitat, a punt per a l'spec.

## Done means



## Type

- Models de regles en eines comparables

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-16)

## Blocked by

Quins esdeveniments exactes ofereix la v0.9.0 dins dels quatre grups confirmats, quines dades porta cadascun (i quines no: imports, hores detallades, text privat) i com es protegeix la privacitat (àrea personal, permís financer, contingut del client) quan l'esdeveniment acaba en una acció o en un webhook?

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-16): la base, més **comentari del client**, **canvi d'estat de sol·licitud** i
**proposta resolta**; dades = **ids + camps segurs**; llindar **només d'hores**; les regles de l'admin actuen **només
sobre el que l'admin veu**. La resta (noms dels tipus i camps exactes) és INICIAL i l'spec la pot ajustar.

### Sobre comú

Cada esdeveniment porta: `id` (únic, serveix d'idempotència per a regles i webhooks), `type`, `occurredAt` (UTC),
`actor` (`id`, `kind`: `person` | `agent` | `client`), `origin` (`user` | `automation`, amb `ruleId` si ve d'una
regla), `projectId` i `clientId` (null si no n'hi ha) i un objecte `data` amb els camps del tipus.

### Catàleg (v0.9.0)

| Grup | `type` | `data` |
|---|---|---|
| Portal | `deliverable.version.approved` · `deliverable.version.changes_requested` | `deliverableId`, `deliverableTitle`, `versionId`, `versionNumber` |
| Portal | `client_request.created` | `requestId`, `kind`, `title`, `status`, `createdByTeam` |
| Portal | `client_request.status_changed` | `requestId`, `kind`, `title`, `from`, `to` |
| Portal | `client_document.uploaded` | `documentId`, `requestId` (o null) |
| Portal | `client_comment.created` | `resourceType` (`deliverable` \| `client_request`), `resourceId`, `commentId` |
| Tasques | `task.created` | `taskId`, `title`, `status`, `priority`, `assigneeId`, `dueDate`, `milestoneId` |
| Tasques | `task.status_changed` | els de `task.created` + `from`, `to` |
| Tasques | `task.assignee_changed` | els de `task.created` + `from`, `to` |
| Temps i venciments | `task.due_soon` · `task.overdue` | `taskId`, `title`, `status`, `assigneeId`, `dueDate` |
| Temps i venciments | `project.hours_threshold_crossed` | `percent` (el llindar creuat), `budgetMinutes` (pressupost revisat vigent), `closedMinutes` (total del projecte) |
| Agents | `proposal.resolved` | `proposalId`, `title`, `status` (`approved` \| `rejected` \| `failed` \| `expired`), `proposedBy` |
| Programades | `schedule.fired` | `ruleId`, `scheduledFor` (la data i hora local que tocava) |

### Què no porta mai un esdeveniment

- Text escrit pel client: cos de sol·licituds, comentaris, notes de decisió, noms de fitxers pujats.
- Comentaris interns, descripcions de tasques, notes de blocs o de sessions.
- Imports de cap mena (pressupost en diners, tarifes, costos, marges) ni hores per persona o per sessió.

Qui en necessiti més (una regla que vol el text, un agent, un webhook) ho llegeix per `/api/v1` amb els seus
permisos. Els títols de tasques, sol·licituds i entregables i els noms de projecte i client sí que hi són: els veu
qualsevol persona amb accés al projecte.

### Privacitat i abast

- Una regla només rep els esdeveniments de projectes que **el seu creador veu en aquell moment** (revalidat a cada
  execució): una regla de l'admin no veu àrees privades d'empresa on no és membre ni cap àrea personal; un projecte de
  l'àrea personal només pot disparar regles del seu propietari.
- `project.hours_threshold_crossed` fa servir només hores (pressupost en hores de la revisió vigent): no cal permís
  d'imports. Sense pressupost en hores no hi ha percentatge i no dispara mai (desconegut ≠ zero). Dispara un cop per
  llindar en creuar-lo, no a cada sessió (detall al tiquet 07).
- `task.due_soon` i `task.overdue` són avaluats pel planificador un cop al dia per tasca i llindar, no per cada canvi
  (finestra i hora al tiquet 07). Les tasques fetes o cancel·lades no disparen.
- `client_comment.created` només per comentaris de l'audiència `client` escrits per un usuari de client; els
  comentaris interns no són esdeveniments.
- Si un esdeveniment acaba en un webhook, surt el mateix sobre; si cal filtrar-lo més per a destinacions externes, es
  decideix al tiquet 06.
