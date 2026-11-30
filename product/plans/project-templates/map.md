# Plantilles de projecte

## Destination

Brief + spec slim de **`project-templates`**, sense decisions obertes: desar un projecte com a plantilla (estructura de
tasques, estimacions, fites amb dates relatives i, si cal, pressupost i condicions) i crear-ne de nous des d'aquí, també
en guanyar un projecte plantejat del pipeline; el mateix per API i agents.

## Notes

- Versió: **v0.23.0** (CONFIRMAT pel propietari, 2026-11-30; planificada com a v0.20.0, es publica després de la v0.22.0).
- Demanat pel propietari (`product/backlog.md`, punt 10, 2026-11-23): «desar un projecte com a plantilla (tasques,
  estimacions, fites amb dates relatives, pressupost) i crear-ne de nous des d'aquí o en guanyar un plantejat del
  pipeline».
- Base (v0.19.0):
  - projectes amb àrea, client, societat, moneda, tipus de contracte (`fixed_price`, `hourly`, `hour_bank`), increment
    de facturació, dates d'inici i venciment, descripció Markdown;
  - pressupost amb revisions (`budget_revisions`: import acordat, minuts), preus per hora (`project_hourly_rates`),
    condicions de bossa (`hour_bank_terms`), costos directes;
  - fites (`milestones`: títol, venciment, ordre, compartida amb el client) i tasques amb subtasques (`parent_id`), fita,
    prioritat, responsable, estimació, venciment, descripció;
  - membres del projecte, automatitzacions per projecte, portal i seguiment publicat;
  - guanyar un plantejat (`winPlanned`) crea un projecte esborrany amb el nom, la descripció, la moneda i l'estimació com
    a pressupost inicial (l'import només amb permís financer);
  - **cap plantilla ni cap forma de duplicar un projecte.**
- Invariants: permisos al servidor; àrea personal invisible; tot neix privat (res de portal ni de publicacions es copia
  sense decisió); imports només amb permís financer i, per als agents, via proposta; desconegut ≠ zero; tot per API i
  agents.
- Forge: tiquets locals (Gitea/GitHub TBD). Pla, no fer.
- Contracte (fase B, 2026-11-30): [brief](../../features/project-templates.md) · [spec](../../specs/project-templates.md) · [v0.23.0](../../v0.23.0/overview.md).

## Decisions so far

- [Les plantilles en eines comparables](./decisions/01-les-plantilles-en-eines-comparables.md) ([asset](./assets/01-les-plantilles-en-eines-comparables.md)) — recerca: es copia l'estructura i mai l'historial; rols amb nom que es resolen en crear; dates relatives a l'inici; pressupost a part o amb permís; projecte independent de la plantilla; en guanyar una venda s'ofereix triar plantilla.
- [Què desa una plantilla](./decisions/02-que-desa-una-plantilla.md) — fites, tasques, subtasques, ordre, prioritat, estimacions, descripcions, pressupost i contracte (imports amb permís financer) i automatitzacions (en pausa); rols amb nom; dies des de l'inici, saltant dies no laborables; des d'un projecte o de zero, editable i independent dels projectes creats.
- [Gestió i permisos](./decisions/04-gestio-i-permisos.md) — qualsevol intern en crea (l'edita qui la crea o un admin; imports amb permís financer); neix privada i «Comparteix amb l'equip» la fa de tothom; viu a Projectes → «Plantilles»; agents i assistent les fan servir i en creen (imports via proposta) (CONFIRMAT 2026-11-30).
- [Crear des d'una plantilla](./decisions/03-crear-des-d-una-plantilla.md) — selector «Plantilla» al formulari de nou projecte amb data d'inici, rols i vista prèvia; imports copiats i editables amb permís financer (agents, via proposta); només en crear; opcional en guanyar un plantejat, amb el pressupost del plantejat.

## Not yet specified

<!-- Buit: destinació assolida el 2026-11-30. -->

## Out of scope

- Plantilles de tasques soltes o llistes de comprovació dins d'una tasca (una funcionalitat a part; 2026-11-30).
- Aplicar una plantilla a un projecte que ja existeix ([03](./decisions/03-crear-des-d-una-plantilla.md)).
- Marketplace o plantilles compartides entre instal·lacions.
- Plantilles de client, de proposta o de pressupost comercial (documents).
