## Question

On es canvia l'àrea a la fitxa (un camp a «Edita», o una acció «Mou a una altra àrea…»), i què diu el diàleg abans de
confirmar: qui el deixarà de veure, qui el veurà de nou, què es netejarà? Aquest resum el calcula el servidor (una vista
prèvia per API, també per als agents) i cal una confirmació forta (escriure el nom) en algun cas?

## Done means

Està decidit on viu el canvi a la UI, què diu l'avís, d'on surt (servidor o pàgina) i com es confirma.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-20)

## Blocked by

- [Qui pot canviar l'àrea i cap a on](./02-qui-pot-canviar-l-area-i-cap-a-on.md)
- [Què passa amb el que deixa de ser visible](./03-que-passa-amb-el-que-deixa-de-ser-visible.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-20):

- **On:** una acció «Mou a una altra àrea…» a la pestanya «Edita», al costat de l'àrea actual. No es barreja amb desar
  els altres camps, perquè té conseqüències.
- **Resum:** el calcula el servidor amb una **vista prèvia** (`preview` a l'spec), que no canvia res. La fan servir la UI i els
  agents. Diu:
  - qui deixarà de veure el projecte i qui el veurà de nou;
  - què es netejarà: tasques que quedaran sense assignar, blocs futurs, regles que es pausaran, participants;
  - què ho impedeix, si n'hi ha res: temporitzador en marxa, portal obert, hores d'altres.

  Moure de debò ho torna a comprovar tot.
- **Confirmació:** el diàleg mostra el resum i el botó «Mou el projecte». Si alguna cosa ho impedeix, el botó queda
  desactivat i el diàleg diu per què i què cal fer. No cal escriure el nom.
- **Sense prototip:** el diàleg es comprova al navegador durant la construcció.

Per a l'spec, INICIAL: una ruta nova `POST /projects/{id}/move` (`areaId`, `version`, `preview`, `Idempotency-Key`,
`approval: 'publish'`). `PATCH /projects/{id}` amb `areaId` passa pel mateix servei i les mateixes regles, perquè no
quedi cap via que se les salti.

