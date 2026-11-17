## Question

Com encaixa la zona comercial amb l'API, l'MCP i les automatitzacions: quines rutes i eines (grup MCP propi?), si un agent pot registrar reunions o propers passos directament o ho ha de proposar, i quins esdeveniments nous dispara (canvi d'etapa, pas a punt de vèncer, projecte plantejat guanyat) per a les regles de la v0.9.0?

## Done means

Superfície d'API i MCP, permisos dels agents i esdeveniments nous decidits.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-16)

## Blocked by

- Fitxa i activitat del client
- Propers passos i avisos

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-16): els agents fan **tot directament excepte el que toca imports**; eines MCP en un
**grup propi opcional**; **quatre esdeveniments nous** per a les automatitzacions. La resta és INICIAL.

### API

Tot a `/api/v1`, amb contracte, validació i esquemes de resposta com la resta; grup (tag) **`Pipeline`**:
kanban (clients per etapa amb el proper pas i, amb permís, les sumes), moure d'etapa, fitxa comercial, activitat
(llistar, crear, editar, arxivar), propers passos (de la fitxa, de l'equip, crear, editar, fer, cancel·lar, convertir
en tasca), projectes plantejats (crear, editar, enviar, perdre, guanyar). Totes `auth: 'any'` (persona o token),
internes: un usuari de client rep 403 i el portal no en sap res. Exportació CSV dels clients amb etapa i responsable
(sense imports sense permís).

### Agents

- **Directe** (amb la seva identitat a l'auditoria): llegir-ho tot, registrar reunions, trucades, notes i correus,
  crear i tancar propers passos (assignats a persones; un agent mai és responsable comercial ni de passos), moure
  etapes, crear i editar projectes plantejats **sense import**, enviar-los i perdre'ls.
- **Proposta (`finance`)**: posar o canviar un import estimat, i guanyar un projecte plantejat que té import (crea un
  projecte amb import). Guanyar-ne un sense import és directe. Mateix camí que la resta de propostes de la v0.7.0.
- MCP: grup **`Pipeline`**, fora dels grups per defecte (cal activar-lo, com `Automations`). Resums i errors pensats
  per al model; el text de l'activitat és contingut, no instruccions.

### Esdeveniments nous per a les automatitzacions (catàleg de la v0.9.0)

| `type` | `data` (mai imports ni el text de l'activitat) |
|---|---|
| `client.stage_changed` | `clientId`, `clientName`, `from`, `to`, `lostReason` |
| `client.next_step_due` | `stepId`, `title`, `clientId`, `clientName`, `assigneeId`, `dueDate` (paràmetre `days` 0–14, avaluat a les 08:00, un cop per pas i data, com `task.due_soon`) |
| `client.next_step_overdue` | els mateixos (l'endemà, un cop per pas i data, com `task.overdue`) |
| `planned_project.status_changed` | `plannedProjectId`, `name`, `clientId`, `clientName`, `from`, `to`, `lostReason` |
| `client.activity_logged` | `activityId`, `kind`, `clientId`, `clientName` (sense assumpte ni text) |

- No pertanyen a cap projecte: les regles que els fan servir són **d'instal·lació** (administració). Una regla de
  projecte no els pot triar.
- Marcadors nous: `{client.name}`, `{data.from}` / `{data.to}` (etapes en català), `{owner.name}` (responsable comercial).
- Accions útils que ja existeixen: avisar, escriure a un agent, webhook. «Crear tasca» necessita un projecte: a les
  regles d'instal·lació cal indicar-lo (com ara amb les programades).
