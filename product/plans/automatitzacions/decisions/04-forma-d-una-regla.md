## Question

Model de regla decidit (camps, condicions, accions, encadenament i prova), suficient per definir l'esquema i l'API.

## Done means



## Type

- Models de regles en eines comparables
- Catàleg d'esdeveniments

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-16)

## Blocked by

Com és una regla: àmbit (instal·lació o projecte), condicions (quins filtres), una o diverses accions, què fa una regla quan l'acció d'una altra la dispara (encadenament i límit), si es pot provar abans d'activar-la (dryRun) i com es versiona o es desactiva?

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-16): **cap regla en dispara una altra**; condicions = **filtres amb I**; si una
acció falla, **les següents s'aturen**; els textos admeten **marcadors amb camps** de l'esdeveniment. La resta és
INICIAL.

### Una regla

| Camp | Què és |
|---|---|
| `name`, `description` | Nom obligatori; descripció opcional |
| `scope` | `project` (amb `projectId`) o `installation`. Un responsable només en crea de `project` sobre els seus projectes; l'admin, de tots dos tipus |
| `createdBy` | Qui la va crear: és l'actor amb què s'executa (CONFIRMAT al mapa) |
| `status` | `disabled` (en néixer), `enabled`, `paused` (l'ha aturada el sistema, amb `pausedReason`), `archived` |
| `trigger` | Un `type` del [catàleg](./03-cataleg-d-esdeveniments.md) o una programació, amb els seus paràmetres (dies abans del venciment, percentatge del llindar, freqüència: tiquet 07) |
| `conditions` | Llista de filtres que s'han de complir **tots**. Cada filtre: un camp de l'esdeveniment (`data.status`, `data.priority`, `data.assigneeId`, `data.kind`, `data.to`, `actor.kind`…), `in` o `not_in` i una llista de valors. Sense O ni grups: per a «A o B», dues regles o un `in` amb tots dos valors |
| `actions` | De 1 a 5, en ordre (vegeu sota) |
| `version` | Concurrència optimista (409 `stale`), com la resta de recursos editables |

Els camps que pot fer servir un filtre o un marcador són una **llista tancada per tipus d'esdeveniment**: els del
catàleg. Desar una regla amb un camp, un valor o un tipus que no existeix respon 400 amb el camí exacte.

### Accions (v0.9.0)

| `kind` | Què fa | Paràmetres |
|---|---|---|
| `task.create` | Crea una tasca | `projectId` (per defecte el de l'esdeveniment), `title`, `description`, `assigneeId` o `assignee: event` (el responsable de la tasca de l'esdeveniment), `priority`, `dueInDays` |
| `task.update` | Canvia la tasca de l'esdeveniment (només en esdeveniments `task.*`) | `status`, `assigneeId`, `priority` |
| `notify` | Avís a l'app (i per correu segons les preferències de cada persona) | destinataris: persones concretes o rols de l'esdeveniment (`project_owner`, `task_assignee`, `actor`); `text` |
| `agent.message` | Escriu en una conversa amb un agent | `threadId` existent, o `agentId` + títol per obrir-ne una nova; `text` |
| `webhook` | Envia l'esdeveniment a una destinació signada | `destinationId` (tiquet 06) |

Cada acció passa pel servei de sempre amb l'actor de la regla (`via: automation`, `ruleId`) i n'hereta les
validacions i els permisos: si el creador no pot crear tasques en aquell projecte, l'acció falla amb el mateix codi
que a mà. Res del que veu el client es pot publicar des d'una regla (no hi ha cap acció de publicar).

### Encadenament

Mai. Tot el que fa una acció d'automatització porta `origin: automation` i **no dispara cap regla**, ni la mateixa ni
cap altra. Les escriptures sense canvi real no generen esdeveniment. Per fer dues coses amb el mateix esdeveniment, una
regla amb dues accions o dues regles.

### Fallades

Les accions s'executen en ordre; si una falla, **les següents no s'executen** i el registre marca la fallida i les
saltades (com les propostes). Les fetes abans no es desfan. Reintents, registre i aturada: tiquet 05.

### Marcadors

Els textos (`title`, `description`, `text`) admeten marcadors com `{data.title}`, `{project.name}`, `{client.name}`,
`{actor.name}` o `{data.dueDate}`, només amb els camps segurs del catàleg més els noms de projecte, client i persona.
Sense lògica, bucles ni format: substitució de text pla. Un marcador desconegut es rebutja en desar; un valor absent
queda buit. Als missatges en Markdown (agents) el valor s'escapa perquè no pugui injectar format ni enllaços.

### Provar i activar

- Una regla neix `disabled`.
- `POST /api/v1/automations/{id}/test` (o `dryRun` en desar) l'avalua contra un esdeveniment de mostra o contra
  l'últim esdeveniment real que encaixa, i respon quines condicions passen i què **faria** cada acció, amb els textos
  ja omplerts, sense cap efecte. Encaixa amb «proposar ≠ executar».
- Editar una regla activa és permès; cada execució desa la `version` de la regla que la va fer. Les edicions, l'activació
  i l'arxivat van a `audit_events`. Arxivar en lloc d'esborrar.
