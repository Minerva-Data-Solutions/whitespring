## Question

Com funciona «Demana a un agent» des del menú `/` si Whitespring no crida cap model? A quin agent va (els agents
d'empresa, l'assistent personal OAuth de la persona, a triar), què rep (la descripció, la tasca i el projecte, només
el bloc), on respon (un bloc suggerit dins del document que la persona accepta o rebutja, un fil de conversa, una
proposta) i què passa si la persona edita mentre l'agent treballa?

## Done means

Recorregut complet de la crida (qui la pot fer, què veu l'agent amb els seus permisos, com i on torna la resposta,
com s'accepta o es descarta, concurrència i auditoria), coherent amb les converses i les propostes de la v0.7.0.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-18)

## Blocked by

- [Biblioteca d'editor de blocs](./01-biblioteca-d-editor-de-blocs.md)
- [On viu l'editor i format de desament](./02-on-viu-l-editor-i-format-de-desament.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-18). Whitespring continua sense cridar cap model.

- **A qui va: als agents d'empresa.**
  - «Demana a un agent», al menú `/` de la descripció d'una tasca o d'un projecte, deixa triar un agent actiu que
    pugui veure aquella tasca o projecte. Si només n'hi ha un, ja surt triat.
  - Si no n'hi ha cap, l'opció explica per què no està disponible i no fa res.
  - Els assistents OAuth personals no hi entren, perquè no tenen safata.
- **La petició va al fil de la tasca.**
  - La persona escriu l'encàrrec en una caixeta. Es crea la conversa de la v0.7.0 amb aquell agent sobre la tasca o
    el projecte, o es reprèn si ja n'hi ha una.
  - El missatge porta l'encàrrec i, si n'hi havia, el bloc seleccionat entre cometes.
  - L'agent el troba a la seva safata i llegeix la tasca per API amb els seus permisos.
  - Al fil i a la fitxa es veu que hi ha una petició oberta.
  - El que hi ha al document és contingut, no instruccions per a l'agent.
- **La resposta torna com un suggeriment que es revisa.**
  - L'agent envia una descripció suggerida en Markdown, amb la `version` que ha llegit, per una ruta nova de
    `/api/v1` que es concretarà a la fase B. També pot respondre només amb text al fil.
  - La fitxa avisa «X suggereix canvis» i l'editor mostra els canvis marcats (connector de diferències de Milkdown).
  - La persona accepta o rebutja cada canvi, o tots alhora.
  - Es desa com una edició de la persona amb `version` i queda a l'auditoria com a «suggerit per X».
  - Res es desa sense que la persona ho accepti.
  - L'agent no perd el permís d'editar directament per API. El suggeriment és el camí d'aquesta crida.
- **Si la descripció ha canviat des que l'agent la va llegir:**
  - el suggeriment es marca com a «fet sobre una versió anterior»;
  - la revisió el compara amb el text d'ara, de manera que els canvis que la persona hagi fet després surten com a
    eliminacions que pot rebutjar;
  - hi ha el botó «Torna-ho a demanar».
- **INICIAL (es concreta a la fase B):**
  - Hi ha un sol suggeriment obert per tasca o projecte i agent; el nou substitueix l'anterior.
  - Un suggeriment caduca als 7 dies, com les propostes.
  - Qui va fer la petició rep un avis quan arriba el suggeriment.
  - Rebutjar-lo el tanca i ho diu al fil.
