## Question

Model d'execució i de registre decidit, amb els casos d'error i d'aturada, a punt per a l'spec.

## Done means



## Type

- Webhooks signats sortints
- Models de regles en eines comparables

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-16)

## Blocked by

Com s'executen les regles: en la mateixa transacció o en cua, ordre i idempotència, reintents, què veu la persona al registre d'execucions i quant temps es guarda, quan una regla s'atura sola (errors repetits, autor sense permisos o desactivat) i qui en rep l'avís?

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-16): registre de **90 dies**; pausa automàtica després de **10 fallades
seguides**; **només els webhooks es reintenten**; límit de **100 execucions per hora i regla**. La resta és INICIAL.

### Del fet a l'execució

1. **Esdeveniment a la mateixa transacció.** El servei que fa el canvi (crear tasca, decisió del client…) escriu
   l'esdeveniment en una bústia (`automation_events`) dins de la seva transacció: si el canvi es desfà, no hi ha
   esdeveniment; si es confirma, no es perd. Mai bloqueja ni fa fallar l'acció de l'usuari.
2. **Treballador en cua**, com `email_outbox` i `calendar_jobs` (PostgreSQL, `SKIP LOCKED`, cada pocs segons). Per a
   cada esdeveniment busca les regles `enabled` que hi encaixen i crea una execució (`automation_runs`) única per
   (`ruleId`, `eventId`): un esdeveniment mai executa dues vegades la mateixa regla, encara que el treballador caigui.
3. **Revalida el creador** abans d'executar: actiu, encara admin o responsable del projecte i encara veu el projecte.
   Si no, la regla passa a `paused` amb el motiu (`creator_inactive`, `creator_not_owner`, `project_not_visible`) i
   no s'executa res.
4. **Condicions.** Si no passen, no es desa cap execució (seria soroll); la prova en sec sí que les mostra.
5. **Accions en ordre**, cadascuna pel seu servei amb l'actor de la regla i una clau d'idempotència
   `run:<id>:<pas>`, de manera que repetir una execució interrompuda no duplica res. La primera que falla atura les
   següents (tiquet 04).

Latència: segons, sense garantia. Ordre: dins d'una regla, per ordre d'esdeveniment; entre regles, cap. Amb el
planificador apagat (`WHITESPRING_SCHEDULER=off`) no s'executa cap regla i la UI ho diu.

### Reintents

- **Accions internes** (`task.*`, `notify`, `agent.message`): **no** es reintenten. Fallen per permisos o validació,
  que no s'arreglen tornant-hi; la fallada queda al registre amb el codi d'error estable del servei.
- **Webhooks:** l'acció només posa el lliurament a la cua (compta com a feta); el lliurament es reintenta pel seu
  compte (~10 intents en ~3 dies, tiquet 01) i la salut de la destinació es gestiona al tiquet 06. Una destinació que
  falla no compta per a les fallades de la regla.

### Aturades automàtiques

| Causa | Què passa | Qui rep l'avís |
|---|---|---|
| El creador perd permisos, és desactivat o deixa de ser responsable | `paused` amb motiu, abans d'executar res | creador (si és actiu) i admins |
| 10 execucions seguides fallades | `paused` (`too_many_failures`) | creador i admins |
| Més de 100 execucions en una hora | les sobrants queden `throttled` al registre i la regla passa a `paused` (`rate_limited`) | creador i admins |

Una regla pausada es reactiva a mà (es comprova de nou el creador). Els esdeveniments que arriben mentre està pausada
o desactivada **no s'acumulen**: en reactivar-la no hi ha cap ràfega de feina endarrerida. Nou tipus d'avís:
`automation_paused`.

### Registre

- Per regla, per API i a la UI: instant, esdeveniment que la va disparar (tipus i enllaç), `version` de la regla,
  resultat (`succeeded`, `failed` amb pas i codi, `throttled`) i resultat de cada acció (`done` amb l'id creat,
  `failed`, `skipped`).
- Es guarda **90 dies**; una neteja diària n'esborra els més antics. Els esdeveniments processats es guarden 7 dies.
- L'auditoria (`audit_events`) guarda per sempre la creació, les edicions, l'activació, la pausa i l'arxivat de cada
  regla, i cada canvi fet per una acció porta `via: automation` i el `ruleId`.
- El registre segueix les mateixes regles de visibilitat que la regla: el veuen el creador, els admins i, en una regla
  de projecte, el responsable.
