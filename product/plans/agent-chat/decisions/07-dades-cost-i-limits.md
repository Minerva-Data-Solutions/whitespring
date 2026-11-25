## Question

Quines dades poden sortir cap al proveïdor del model (dades de client, imports, notes internes, àrea personal) i com
s'avisa la persona; qui activa el xat (administració, per instal·lació) i qui el pot fer servir; límits d'ús per
persona i de cost; retenció de les converses i de les crides d'eines; què queda als logs (mai contingut privat ni
claus).

## Done means

Estan decidits les dades que surten, l'activació, els límits i la retenció, amb el que cal elevar al propietari
(exposar dades a un tercer) ja resolt.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-24)

## Blocked by

- [On viu el model](./01-on-viu-el-model.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-24), inclosa l'elevació d'exposar dades a un tercer:

- **Dades:** el model rep tot el que llegeixen les eines amb els permisos de la persona (clients, projectes, imports
  si en té permís, notes internes, la seva àrea personal). El proveïdor fa de processador de dades de l'empresa
  operadora (RGPD); les crides van amb `store:false`. Avís clar en activar-lo (administració) i en obrir el xat per
  primer cop (persona), i al text legal.
- **Activació:** amb la clau configurada, l'administració l'activa a Configuració → Integracions per a tota la
  instal·lació; totes les persones internes el poden fer servir. Els usuaris de client, mai.
- **Cost:** límit mensual de cost estimat per a la instal·lació i, opcional, per persona, que posa l'administració.
  L'administració veu l'ús per persona (tokens i cost estimat, mai el contingut). En arribar al límit, el xat ho
  explica i s'atura fins al mes següent.
- **Retenció:** els fils es guarden fins que la persona els arxiva o els esborra de debò (privats, com la llista
  ràpida). L'administració pot posar una retenció màxima. Les accions fetes queden sempre a l'auditoria.

INICIAL (ajustable):

- **Avís:** diu el proveïdor configurat (nom i `baseURL`), que les dades que l'assistent llegeix hi surten, i que
  l'empresa necessita un acord de tractament amb ell. La persona l'accepta un cop (desat a les seves preferències).
- **Cost estimat:** tokens d'entrada i sortida que retorna el proveïdor × preus per milió configurables per variable
  d'entorn; sense preus configurats, es mostren tokens i el cost és «desconegut» (no 0), i el límit es pot posar en
  tokens.
- **Límit per torn:** màxim de crides d'eines per missatge i un temps màxim; en superar-lo, ho diu i s'atura.
- **Esborrar:** un fil esborrat desapareix de la BD (missatges i resultats d'eines); l'auditoria conserva les accions,
  sense el text de la conversa. Desactivar una persona arxiva els seus fils.
- **Logs:** mai el contingut dels missatges, les respostes de les eines, la clau ni la capçalera d'autorització; només
  codis d'error, temps i comptadors de tokens.
- **Apagar:** desactivar-lo a Configuració o treure la clau atura el xat al moment; els fils es conserven.
