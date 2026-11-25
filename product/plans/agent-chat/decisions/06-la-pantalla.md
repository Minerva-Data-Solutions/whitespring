## Question

Com és la pantalla: una entrada nova al menú («Assistent») o Converses millorades; fils desats o una sola conversa per
persona; resposta en directe (streaming) o en acabar; com es mostren les accions que l'agent fa (crides d'eines,
enllaços al projecte creat, desfer) i les propostes per confirmar dins del fil; què es veu quan no hi ha cap model
connectat (l'app funciona sense IA: s'explica, no es simula).

## Done means

Està decidit on viu la pantalla, el model de fils i com es mostren respostes, accions, propostes i l'estat «sense
agent».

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

CONFIRMAT pel propietari (2026-11-24):

- **Panell lateral des de qualsevol pàgina:** un botó fix a la capçalera l'obre al costat de la pàgina, que es
  continua fent servir mentre l'assistent respon. L'assistent sap des d'on l'obres (el projecte, el client, la tasca
  que tens oberta). A més, una pàgina «Assistent» amb l'historial de converses.
- **Fils desats:** cada conversa és un fil privat de la persona, amb títol, que es pot reprendre i arxivar.
- **Resposta en directe:** el text apareix a mesura que s'escriu, i cada acció surt al moment com una línia amb
  enllaç («He creat el projecte X»).

INICIAL (ajustable):

- **Context de pàgina:** el panell envia el recurs de la pàgina (tipus i id); el servidor comprova que la persona el
  veu abans de donar-lo al model. Es pot treure amb un clic («sense context»).
- **Privadesa dels fils:** només els veu la persona (ni l'administració, ni altres), com la llista ràpida; esborrar
  i retenció, al tiquet [Dades, cost i límits](./07-dades-cost-i-limits.md). Separats de «Converses», que són amb
  agents externs que actuen com ells mateixos.
- **Accions:** cada crida d'eina és una línia plegable (què ha fet, amb enllaç al recurs); un error es mostra amb el
  codi traduït. Les propostes (imports, client) surten com a targeta «Confirma / Edita / Rebutja» dins del fil
  ([tiquet 05](./05-identitat-i-permisos-de-l-agent.md)).
- **Sense model connectat:** el botó continua visible per a l'administració i el panell explica que cal configurar
  un proveïdor (variable d'entorn) i enllaça la guia; per a la resta, el botó no surt. Mai una resposta simulada.
- **API:** enviar un missatge és un endpoint de `/api/v1` que respon en streaming (SSE) i també en JSON sencer, de
  manera que la UI és un client més; els fils es llisten, es llegeixen i s'arxiven per API.
- **Accessibilitat:** drecera de teclat per obrir i tancar, focus al camp en obrir i retorn al botó en tancar,
  respostes anunciades amb `aria-live` educat (no cada fragment), Esc tanca; al mòbil el panell ocupa la pantalla.
