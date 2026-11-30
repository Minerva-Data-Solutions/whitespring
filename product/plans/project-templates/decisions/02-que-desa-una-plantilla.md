## Question

Què desa una plantilla: estructura (tasques, subtasques, fites, ordre), estimacions, descripcions, responsables (persona concreta, cap, o un rol), dates relatives (a què), pressupost i tipus de contracte (import, hores, preus per hora, condicions de bossa), membres, automatitzacions; què no es copia mai (hores, client, portal, publicacions, comentaris, fitxers). D'on surt (desar un projecte i/o de zero) i si es pot editar després.

## Done means

Està decidit el contingut d'una plantilla, d'on surt i com es manté.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-24)

## Blocked by

- [Les plantilles en eines comparables](./01-les-plantilles-en-eines-comparables.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-24):

- **Contingut:** fites i tasques amb subtasques, ordre, prioritat, estimacions i descripcions; **pressupost i contracte**
  (tipus de contracte, increment de facturació, import acordat i hores, preus per hora, condicions de bossa: els imports
  només es veuen i es desen amb permís financer; sense permís, la plantilla es desa sense imports, mai amb 0); i les
  **automatitzacions** del projecte, que es creen **en pausa** i amb qui crea el projecte com a creador.
- **No es copia mai:** membres concrets, client, temps, blocs, comentaris, fitxers, portal, seguiment publicat, costos
  directes, vincles de CRM ni objectius. Les fites neixen sense compartir amb el client.
- **Responsables:** rols amb nom a la plantilla («Disseny», «Desenvolupament»); en crear el projecte es tria una persona
  per a cada rol; un rol buit deixa la tasca sense responsable.
- **Dates:** dies naturals des de la data d'inici que es demana en crear el projecte; una data que cau en dia no laborable
  (jornada i festius de la v0.19.0) passa al dia laborable següent.
- **Origen:** desar un projecte com a plantilla (triant què s'hi inclou) o crear-ne una de zero; s'edita a part amb
  `version`, s'arxiva abans d'esborrar-la, i els projectes creats no canvien quan s'edita.
