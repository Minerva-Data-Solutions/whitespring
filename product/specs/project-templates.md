# Plantilles de projecte — spec

## Version & scope

**v0.20.0** · brief [features/project-templates.md](../features/project-templates.md) · mapa
[project-templates](../plans/project-templates/map.md).

**Dins:** R1–R7 del brief. **Fora** (mapa): marketplace o plantilles entre instal·lacions; plantilles de client, de
proposta o de document; aplicar una plantilla a un projecte existent; plantilles de tasques soltes o llistes de
comprovació (funcionalitat a part).

## Decisions locked

Tiquets:
- [01 Plantilles en eines comparables](../plans/project-templates/decisions/01-les-plantilles-en-eines-comparables.md) ([asset](../plans/project-templates/assets/01-les-plantilles-en-eines-comparables.md)): es copia l'estructura i mai l'historial; rols; dates relatives; projecte independent de la plantilla.
- [02 Què desa una plantilla](../plans/project-templates/decisions/02-que-desa-una-plantilla.md): estructura, pressupost i contracte (imports amb permís financer), automatitzacions en pausa, rols; dies des de l'inici saltant dies no laborables; des d'un projecte o de zero.
- [03 Crear des d'una plantilla](../plans/project-templates/decisions/03-crear-des-d-una-plantilla.md): selector al formulari de nou projecte amb data d'inici, rols i vista prèvia; imports editables amb permís (agents, proposta); només en crear; també en guanyar un plantejat.
- [04 Gestió i permisos](../plans/project-templates/decisions/04-gestio-i-permisos.md): qualsevol intern en crea; l'edita i arxiva qui la crea o un admin; neix privada i es comparteix; a Projectes; agents en creen i en fan servir.

Decisions de spec, INICIALS:
- **Dies laborables:** la jornada de l'empresa (`work_schedules` sense persona) i els festius (v0.19.0); un dia sense
  minuts a la jornada o festiu no és laborable. Sense cap jornada definida, tots els dies ho són excepte els festius
  (s'avisa a la vista prèvia). L'`offset` 0 és la data d'inici; una data cau en dies naturals i, si no és laborable,
  passa al laborable següent (com a molt 60 dies).
- **Crear des d'una plantilla** (OR-3, INICIAL): sense permís financer els imports de la plantilla no es copien (avís
  `amounts_not_copied`); amb una moneda diferent de la de la plantilla, tampoc. Un rol sense persona deixa les seves
  tasques sense responsable i les accions de regla cap a aquest rol s'ometen. Les regles les crea una persona: un agent
  crea el projecte sense regles (avís `automations_need_person`). Avisos: `no_schedule`, `no_start_date`,
  `moved_to_workday`, `amounts_not_copied`, `hour_bank_without_fee`, `role_unassigned`, `automations_need_person`,
  `automation_omitted`, `automation_action_omitted`.
- **Guanyar un plantejat amb plantilla** (OR-4, INICIAL): del plantejat surten el nom, el client, la moneda, la
  descripció (si en té; si no, la de la plantilla) i el pressupost; les hores i l'import estimats del plantejat manen, i
  el que el plantejat no diu (sense hores o sense import) surt de la plantilla. El projecte neix en esborrany, com sempre
  que es guanya. La resposta continua sent el plantejat (sense avisos): la vista prèvia es demana a
  `instantiate` amb `preview: true`. Amb imports al plantejat o a la plantilla, un agent ho proposa.
- **Interfície** (OR-5, INICIAL): Projectes té dues pestanyes, «Projectes» i «Plantilles» (`?tab=templates`). La fitxa
  de la plantilla (`/projects/templates/{id}`) n'és també l'editor: fites, tasques i rols en llistes, amb botons per
  pujar i baixar en lloc d'arrossegar. Reanomenar un rol el canvia també a les tasques i a les regles (`role:<rol>`).
  Les regles només es poden treure des d'aquí: per canviar-les, es desa de nou des d'un projecte. Al formulari de nou
  projecte, triar una plantilla amaga els camps de contracte, pressupost i venciment, que surten de la plantilla.
  «Crea un projecte amb aquesta plantilla» obre aquest formulari amb la plantilla triada (`/projects?template={id}`).
  «Desa com a plantilla» és a la pestanya «Detalls» del projecte.
- **Estructura:** fites (`key`, títol, dia relatiu, ordre) i tasques (`key`, `parentKey`, `milestoneKey`, títol,
  descripció Markdown, prioritat, estimació en minuts, dia relatiu de venciment, rol, ordre). Màxim 200 tasques i 50
  fites per plantilla; subtasques d'un sol nivell, com als projectes.
- **Contracte i imports:** tipus de contracte, increment de facturació, moneda, i (només amb permís financer) import
  acordat, preu per hora i condicions de bossa (hores incloses, quota). Les hores pressupostades no són un import i es
  desen sempre. Una persona sense permís financer no veu ni desa imports; si edita una plantilla que en té, es
  conserven (no s'esborren en silenci).
- **Automatitzacions:** es desen les regles de projecte (activador, condicions, accions) sense estat; en crear el
  projecte es creen `disabled`, amb qui crea com a creador. Accions que apunten a persones concretes passen a un rol si
  la persona tenia rol a l'origen; si no, s'ometen i la vista prèvia ho diu.
- **Desar des d'un projecte:** el formulari tria què s'hi inclou (descripcions, pressupost i contracte,
  automatitzacions) i proposa un rol per a cada responsable de les tasques (el nom de la persona, editable); les dates
  passen a dies relatius des de la data d'inici del projecte (o la primera data, si no en té). Només el que la persona
  veu del projecte (les regles, només les que pot llegir). Les tasques cancel·lades no es copien. Una persona amb `null`
  al mapa de rols queda sense rol.
- **Persones a les regles d'una plantilla** (OR-2): s'escriuen `role:<rol>` (`assigneeId`, `userIds`, condicions sobre
  una persona) i el rol ha d'existir a la plantilla; mai una persona concreta, un `projectId` ni una conversa
  (`threadId`). En desar, una acció cap a algú sense rol s'omet (i la regla si no li queda cap acció); una condició sobre
  algú sense rol omet la regla sencera, perquè treure-la l'eixamplaria. La resposta en diu les omeses (`omitted`).
- **Visibilitat:** privada (només el creador) o compartida (`shared_at`) amb tot l'equip intern; els clients mai.
  Compartir i deixar de compartir: el creador o un admin, auditats. Arxivar abans d'esborrar; no hi ha esborrat.
- **Origen:** `projects.template_id` (informació, sense sincronització; `set null` no cal perquè no s'esborra).
- **Auditoria:** `template.create`, `template.update`, `template.share`, `template.unshare`, `template.archive`,
  `template.use` (amb el projecte creat).

## User stories & flows

1. **Desar:** menú del projecte → «Desa com a plantilla» → nom, què s'inclou, rols per persona → es crea privada i
   s'obre a Projectes → «Plantilles».
2. **Plantilles:** pestanya amb les meves i les compartides (cerca, arxivades); fitxa d'una plantilla amb l'estructura
   editable (fites i tasques en llista, dies relatius, rols), «Comparteix amb l'equip», «Arxiva».
3. **Crear:** «Nou projecte» → selector «Plantilla» → data d'inici, persona per rol, imports (amb permís) → «Vista
   prèvia» (dates calculades, avisos) → «Crea».
4. **Guanyar un plantejat:** el diàleg de guanyar ofereix el mateix selector, amb el pressupost del plantejat.

## Architecture touchpoints

- Servei nou `server/services/templates/` (`templates.ts` CRUD i permisos, `snapshot.ts` desar des d'un projecte,
  `instantiate.ts` crear un projecte, `workdays.ts` dies laborables).
- `winPlanned` (`server/services/pipeline/planned-projects.ts`) accepta una plantilla.
- Contractes a `routes.ts` (grup `Projects`), respostes a `responses.ts`; `confirm: 'destructive'` a arxivar i deixar
  de compartir; `approval: 'finance'` a crear des d'una plantilla amb imports (`approvalIf`).
- UI: pestanya a `app/pages/projects/index.vue`, `app/pages/projects/templates/[id].vue`, `SaveAsTemplate.vue`,
  `TemplatePicker.vue` (formulari de nou projecte i diàleg de guanyar).

## API

- `GET /api/v1/project-templates?archived&q` · `POST /api/v1/project-templates` (de zero) ·
  `GET|PUT /api/v1/project-templates/{id}` (`version`) · `POST …/{id}/share` · `POST …/{id}/unshare` ·
  `POST …/{id}/archive` (`{ archived }`).
- `POST /api/v1/projects/{id}/save-as-template` (`{ name, include: { descriptions, budget, automations }, roles: { userId: role } }`).
- `POST /api/v1/project-templates/{id}/instantiate` (`Idempotency-Key`; `{ name, areaId, clientId?, ownerId?, currency?,
  startDate?, roles: { role: userId | null }, amounts?, preview? }`) → `{ project, preview, warnings }`: el projecte, o
  amb `preview: true` la vista prèvia (fites i tasques amb dates i responsables, automatitzacions) sense escriure res.
  `approval: 'finance'` quan porta imports o la plantilla en té (mai per a la vista prèvia). INICIAL (OR-3): el camp es
  diu `preview` i no `dryRun` perquè `dryRun` ja és el paràmetre genèric de l'MCP (validar sense executar).
- `POST /api/v1/planned-projects/{id}/win` accepta `template?: { id, startDate?, roles? }` (OR-4).
- Errors nous: `template_not_found` (no visible), `template_archived`, `template_too_large`, `role_unknown`.

## Schema

Migració nova, no destructiva:
- `project_templates`: `id`, `name`, `description`, `created_by`, `shared_at`, `shared_by`, `archived_at`, `currency`,
  `contract_type`, `billing_increment_minutes`, `budget_minutes`, `agreed_amount`, `hourly_amount`, `hour_bank`
  (jsonb: hores incloses, quota), `roles text[]`, `version`, timestamps.
- `project_template_milestones`: `template_id`, `key`, `title`, `offset_days`, `position`.
- `project_template_tasks`: `template_id`, `key`, `parent_key`, `milestone_key`, `title`, `description`, `priority`,
  `estimate_minutes`, `due_offset_days`, `role`, `position`.
- `project_template_automations`: `template_id`, `name`, `rule jsonb` (activador, condicions, accions amb rols).
- `projects.template_id` (nul·lable).

## Behaviors

Per ordre de risc:
1. **Permisos:** només es desa el que es veu; plantilles privades invisibles per als altres (404); clients mai.
2. **Imports:** sense permís financer ni es veuen ni es desen, i mai com a 0; els agents creen amb imports per proposta.
3. **Atomicitat:** crear un projecte des d'una plantilla és tot o res, amb `Idempotency-Key`.
4. **Dates:** dies relatius des de l'inici, saltant no laborables; sense inici, sense dates.
5. **Independència:** editar o arxivar una plantilla no toca cap projecte creat.
6. **Automatitzacions:** sempre en pausa, amb qui crea com a creador.
7. **Accessibilitat:** editor de plantilla i selector per teclat; 375 px.

## Build tickets

### OR-1 — Plantilles: model, permisos i API

- **Goal:** tenir plantilles privades i compartides per API.
- **Scope:** migració; CRUD amb `version`; compartir i deixar de compartir; arxivar; permisos (creador o admin);
  imports amb permís financer; límits de mida; auditoria; contractes.
- **Deps:** cap.
- **Done means:** per API una persona crea una plantilla privada, la comparteix, una altra la veu i no la pot editar,
  i sense permís financer els imports no es veuen ni es desen.
- **Checklist:** `tests/templates.test.ts`, `contracts.test`, `api-access`; tipus.

### OR-2 — Desar un projecte com a plantilla

- **Goal:** convertir un projecte bo en plantilla.
- **Scope:** `save-as-template`; dies relatius; rols per responsable; què s'inclou; només el que es veu.
- **Deps:** OR-1.
- **Done means:** desar «Web Acme» produeix una plantilla amb les seves fites i tasques en dies relatius, els rols
  proposats i sense res que no s'hagi de copiar.
- **Checklist:** proves (estructura, rols, imports amb i sense permís, àrea privada, automatitzacions); tipus.

### OR-3 — Crear un projecte des d'una plantilla

- **Goal:** muntar un projecte nou en un pas.
- **Scope:** `instantiate` amb `dryRun`; dies laborables; rols → persones; imports; automatitzacions en pausa;
  transacció i idempotència; `approval: 'finance'` per a agents; `template_id`.
- **Deps:** OR-1.
- **Done means:** des d'una plantilla es crea el projecte sencer amb dates laborables i responsables, en una sola
  transacció, i un agent amb imports el proposa.
- **Checklist:** proves (dates i festius, sense inici, rols buits, imports, automatitzacions en pausa, idempotència,
  agent); tipus.

### OR-4 — Guanyar un plantejat amb plantilla

- **Goal:** que el pipeline faci servir plantilles.
- **Scope:** `win` amb `template`; pressupost del plantejat sobre el de la plantilla; moneda diferent sense preus.
- **Deps:** OR-3.
- **Done means:** guanyar «Botiga Beta» amb una plantilla crea el projecte amb el pressupost del plantejat i
  l'estructura de la plantilla.
- **Checklist:** proves; tipus.

### OR-5 — Interfície

- **Goal:** fer-ho tot des de Projectes.
- **Scope:** pestanya «Plantilles», fitxa i editor de plantilla, «Desa com a plantilla», selector al formulari de nou
  projecte i al diàleg de guanyar, vista prèvia.
- **Deps:** OR-2, OR-3, OR-4.
- **Done means:** des de la UI es desa un projecte com a plantilla, es comparteix i se'n crea un de nou amb vista
  prèvia.
- **Checklist:** e2e (escriptori i 375 px); navegador; tipus.

### OR-6 — Accessibilitat

- **Goal:** complir A19.
- **Scope:** axe a les vistes noves (clar i fosc, escriptori i 375 px); recorregut només amb teclat (desar, crear).
- **Deps:** OR-5.
- **Done means:** 0 violacions i el recorregut es fa amb teclat.
- **Checklist:** `e2e/a11y.spec.ts`, `e2e/templates.spec.ts › keyboard only`.

### OR-7 — Docs i verificació

- **Goal:** `docs/` al dia.
- **Scope:** `product-spec.md`, `permissions.md`, `data-model.md`, `decisions.md`, `deployment.md`, `verification.md`.
- **Deps:** OR-1–OR-6.
- **Done means:** els docs descriuen les plantilles tal com funcionen.
- **Checklist:** `bun run test`, `bun run typecheck`.
