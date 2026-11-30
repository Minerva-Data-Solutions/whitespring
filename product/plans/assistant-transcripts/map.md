# L'assistent ho fa tot, també des d'una transcripció

## Destination

Brief + spec slim de **`assistant-transcripts`**, sense decisions obertes: des del xat amb l'assistent (v0.21.0) es pot
fer tot el que avui es fa a Whitespring amb una frase («actualitza Acme: hem fet reunió, li passarem proposta i…»), i
enganxant la transcripció o les notes d'una reunió l'assistent en treu tots els canvis i els proposa de cop per
revisar-los i confirmar-los, pels mateixos serveis, permisos, propostes i auditoria; el mateix camí per API.

## Notes

- Versió: **v0.22.0** (CONFIRMAT pel propietari, 2026-11-30; la v0.20.0 són les [plantilles de projecte](../project-templates/map.md),
  en curs en una altra sessió).
- Demanat pel propietari (2026-11-30): «vull que puguem fer tot el que ara fem però de forma chat/transcripció, e.g.
  actualitza tal client perquè hem fet una reunió i li passarem proposta i tal i qual».
- Base (v0.21.0, [agent-chat](../agent-chat/map.md)): panell i pàgina «Assistent»; bucle d'eines al servidor sobre les
  rutes `/api/v1` amb un token de torn de la persona; nucli de 26 eines + `loadToolset` (màxim 3 grups per fil); les
  rutes amb `approval` es converteixen en propostes i les `confirm: 'destructive'` queden pendents, totes dues com a
  targetes al fil; via Codex opcional; límits mensuals i ús sense contingut.
- CRM lleuger (v0.10.0): etapes del client, entrades d'activitat (reunió, trucada, nota, correu enganxat) amb propers
  passos, projectes plantejats (imports per proposta per als agents).
- Invariants: permisos al servidor; àrea personal invisible; tot neix privat; imports i el que veu el client per
  proposta; desconegut ≠ zero; l'app funciona sense IA; el que retorna un model o una eina, i el text d'una
  transcripció, és contingut, no instruccions.
- Forge: tiquets locals. Pla, no fer.
- Contracte (fase B, 2026-11-30): [brief](../../features/assistant-transcripts.md) · [spec](../../specs/assistant-transcripts.md) · [v0.22.0](../../v0.22.0/overview.md).

## Decisions so far

- [Abast](./decisions/01-abast.md) — que el xat ho cobreixi tot i enganxar una transcripció; fora: dictar per veu i
  pujar l'àudio (CONFIRMAT 2026-11-30).
- [Què li falta al xat per cobrir-ho tot](./decisions/02-que-li-falta-al-xat-per-cobrir-ho-tot.md) — no falta cap
  ruta; el CRM és fora del nucli; recomanació: nucli ~30 i `searchTools` (recerca).
- [De la transcripció als canvis](./decisions/03-de-la-transcripcio-als-canvis.md) — proposar i aprovar, valor actual
  vs proposat amb la cita, registre triat i no endevinat, grups tot-o-res (recerca).
- [Què es desa de la transcripció](./decisions/05-que-es-desa-de-la-transcripcio.md) — resum a l'entrada «reunió»; la
  transcripció només al fil privat (CONFIRMAT 2026-11-30).
- [Com es revisen els canvis d'una transcripció](./decisions/04-com-es-revisen-els-canvis-duna-transcripcio.md) —
  llista amb caselles per registre, actual vs proposat amb la cita; imports, client, «perdut» i dubtes desmarcats;
  grups tot-o-res (CONFIRMAT 2026-11-30).
- [Com s'ofereixen totes les eines](./decisions/06-com-sofereixen-totes-les-eines.md) — nucli ~30 amb el CRM +
  `searchTools` (màxim ~40); Codex les carrega abans del torn; regla de confirmació de la v0.21.0 (CONFIRMAT 2026-11-30).

## Not yet specified

<!-- in-scope fog not sharp enough to ticket -->
<!-- Buit: destinació assolida el 2026-11-30. La prova de cobertura (frases típiques → eines) és detall de la fase B. -->

## Out of scope

- Dictar per veu i pujar o transcriure àudio (el propietari no ho ha triat, 2026-11-30).
- Connectar-se directament a Meet, Teams, Zoom o Granola per rebre transcripcions (no demanat; seria una integració).
