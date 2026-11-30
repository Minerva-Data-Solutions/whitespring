## Question

Com resolen les plantilles de projecte Productive, Teamwork, Asana, ClickUp, Monday, Basecamp, Kantata, Accelo, Harvest/Forecast i similars: què copien (tasques, subtasques, estimacions, responsables o rols, fites, dependències, pressupost, tarifes, membres, automatitzacions, documents), com es calculen les dates (relatives a l'inici o al final, dies laborables), si una plantilla es crea des d'un projecte o des de zero, si queda vinculada als projectes creats, i com s'integren amb una venda guanyada (CRM)?

## Done means

Hi ha un asset amb fonts primàries que respon les preguntes i una proposta per a Whitespring.

## Type

research

## Status

closed

## Claimed by

Claude (recerca, 2026-11-24)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Recerca feta (2026-11-24): [asset](../assets/01-les-plantilles-en-eines-comparables.md). ClickUp, monday, Harvest i
part d'Asana: pàgines no llegibles automàticament, marcades «(fragment)»; les API de creació de Teamwork, Kantata i
Accelo, UNVERIFIED.

- **Què es copia:** estructura (tasques, subtasques, fites, dependències, estimacions), mai historial (temps,
  pressupostos executats, factures, comentaris).
- **Persones:** rols amb nom a la plantilla (placeholders) que es resolen en crear el projecte; un rol sense persona
  deixa la tasca sense responsable.
- **Dates:** relatives a una àncora (inici o final), amb opció de saltar caps de setmana; cap eina compta festius.
- **Pressupost:** a part o amb permís (Productive el separa; Kantata, només el responsable); les tarifes personalitzades
  no sempre es copien.
- **Origen i vincle:** des d'un projecte o de zero; el projecte creat queda independent (només monday propaga canvis).
- **CRM:** en guanyar una venda s'ofereix triar plantilla (Productive); cap eina la tria sola.
- **Proposta INICIAL:** taula pròpia `project_templates` (no un projecte marcat); desplaçaments en dies des de l'inici;
  rols amb nom; bloc d'imports només amb permís financer; mai temps, blocs, comentaris, fitxers, client, portal ni
  publicacions; data d'inici en crear, amb dies no laborables (jornada i festius de la v0.19.0) moguts al següent;
  `dryRun` com a vista prèvia; «Desa com a plantilla» o de zero; `template_id` només de procedència; `winPlanned` amb
  `templateId`, i l'estimació del plantejat mana sobre el pressupost de la plantilla.
