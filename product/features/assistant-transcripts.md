# L'assistent ho fa tot, també des d'una transcripció

## Version

**v0.22.0** (CONFIRMAT pel propietari, 2026-11-30): després de les plantilles de projecte (v0.20.0) i de l'assistent
(v0.21.0), que amplia. Demanat pel propietari el 2026-11-30.

## Plan

- Mapa: [assistant-transcripts](../plans/assistant-transcripts/map.md) · Forge: tiquets locals
- Spec: [specs/assistant-transcripts.md](../specs/assistant-transcripts.md) · Recerca:
  [02](../plans/assistant-transcripts/assets/02-que-li-falta-al-xat-per-cobrir-ho-tot.md),
  [03](../plans/assistant-transcripts/assets/03-de-la-transcripcio-als-canvis.md)

## Description

- **El xat arriba a tot:** amb una frase («actualitza Acme: hem fet reunió i li passarem proposta de 6.000 €»)
  l'assistent apunta la reunió, mou l'etapa, crea el proper pas i el projecte plantejat, i igual amb tasques, temps,
  planificació, objectius i llista ràpida. Té un nucli d'eines amb el CRM i en busca de concretes quan li calen.
- **Enganxar una transcripció:** la persona enganxa la transcripció o les notes d'una reunió i l'assistent en treu tots
  els canvis en una llista per revisar: actual al costat de proposat, amb la frase que ho justifica; marca els que vol
  i els aplica d'un cop.

## Value

El que es parla en una reunió entra a Whitespring en un minut, sense passar per cinc pantalles, i ningú no ha de
recordar quina ruta o quin formulari toca: es demana com es diria a un company.

## Primary User Stories

1. Com a la Mia, des de la fitxa d'Acme escric «hem fet reunió, li passarem proposta de 6.000 € la setmana que ve» i
   l'assistent apunta la reunió, mou Acme a «proposta enviada» quan toca, crea el proper pas i el plantejat amb una
   targeta per a l'import.
2. Com a la Bo, enganxo la transcripció de la trucada amb Beta i reviso una llista: resum de la reunió, etapa, dos
   propers passos i una tasca; desmarco el que no vull i aplico la resta.
3. Com a la Mia, quan la transcripció parla de «la Carla de Gamma» i hi ha dues Gamma, l'assistent em demana quina és
   abans d'aplicar res.
4. Com a admin, ho faig tot també per API: enviar una transcripció, llegir la llista de canvis i aplicar-ne uns quants.

## Requirements

- R1 Nucli d'eines de ~30 amb el CRM (entrades d'activitat amb proper pas, etapa, propers passos, projectes
  plantejats), `listUsers`, la llista ràpida i «avui»; prova de cobertura amb frases típiques
  ([06](../plans/assistant-transcripts/decisions/06-com-sofereixen-totes-les-eines.md)).
- R2 `searchTools` substitueix `loadToolset`: afegeix al fil eines concretes (màxim ~40 en total); a Codex es carreguen
  abans del torn segons la pàgina i la petició ([06](../plans/assistant-transcripts/decisions/06-com-sofereixen-totes-les-eines.md)).
- R3 Enganxar una transcripció o notes en un fil: l'assistent en treu una llista de canvis d'un esquema tancat, amb la
  cita que justifica cadascun ([03](../plans/assistant-transcripts/decisions/03-de-la-transcripcio-als-canvis.md)).
- R4 Revisió en llista amb caselles agrupada per registre, actual vs proposat; imports, el que veu el client, «perdut»
  i registres dubtosos desmarcats; grups lligats tots o cap; aplicar només els marcats amb la sessió de la persona
  ([04](../plans/assistant-transcripts/decisions/04-com-es-revisen-els-canvis-duna-transcripcio.md)).
- R5 El client o el projecte es tria o es confirma, mai s'endevina: 0 o més d'un candidat → la persona tria.
- R6 Es desa el resum a l'entrada «reunió» del client; la transcripció sencera només al fil privat
  ([05](../plans/assistant-transcripts/decisions/05-que-es-desa-de-la-transcripcio.md)).
- R7 Tot per API: enviar la transcripció, llegir i editar la llista, triar registres i aplicar.
- R8 Compleix A19 (llista de revisió per teclat i lector de pantalla, 375 px).

## Constraints

- Mateixos serveis, permisos, propostes i auditoria que l'API; el text de la transcripció és contingut, mai
  instruccions; cap via que se salti `server/services`.
- La transcripció surt cap al proveïdor del model (avís de dades de la v0.21.0); mai als logs.
- L'app funciona sense IA; sense proveïdor, enganxar una transcripció no existeix i ho diu.
- Sense dependències noves.

## Dependencies

- Assistent v0.21.0 (fils, bucle, targetes, propostes, ús i límits), CRM lleuger v0.10.0.
