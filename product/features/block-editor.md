# Editor de blocs

## Version

**v0.12.0** (CONFIRMAT pel propietari, 2026-11-18): primera petició del backlog després de la llista ràpida i els objectius (v0.11.0). Fa servir les converses amb agents i el patró de proposta revisable de la v0.7.0.

## Plan

- Mapa: [block-editor](../plans/block-editor/map.md) · Forge: tiquets locals
- Spec: [specs/block-editor.md](../specs/block-editor.md)

## Description

- **Editor de blocs tipus Notion** a la descripció de les tasques i dels projectes. Té un menú `/` per inserir blocs (títols, llistes, caselles, cita, codi, separador, taula), dreceres de Markdown, i els blocs es poden moure arrossegant, amb el teclat o des d'un menú.
- **Fitxa de tasca:** un panell amb URL pròpia que s'obre clicant una tasca des de qualsevol lloc. Té els camps, la descripció amb l'editor, les subtasques, les hores contra l'estimació i els propers blocs.
- **«Demana a un agent» des de `/`:** l'encàrrec va a un agent d'empresa per la conversa de la tasca. L'agent torna una descripció suggerida, i la persona n'accepta o en rebutja els canvis dins de l'editor. Whitespring no crida cap model.

## Value

Les tasques passen a tenir un lloc on explicar la feina amb estructura, sense sortir de l'app. A més, els agents externs hi poden ajudar sense que res es desi sense el vistiplau d'una persona.

## Primary User Stories

1. Com a persona de l'equip, clico una tasca a Avui i se m'obre la fitxa al costat. Hi escric la descripció amb `/` i amb dreceres com `- ` o `## `, i en tancar-la torno on era.
2. Com a persona, reordeno els passos d'una descripció amb Alt+Maj+↑/↓ o des del botó del bloc, sense ratolí.
3. Com a persona, faig «/ Demana a un agent: resumeix els requisits del client». Més tard l'agent em suggereix canvis, i jo n'accepto dos i en rebutjo un.
4. Com a agent connectat per API, llegeixo i escric les descripcions en Markdown com fins ara.

## Requirements

- R1 Biblioteca Milkdown (`@milkdown/kit`, MIT) sense la seva interfície, amb la interfície pròpia en Vue i DaisyUI ([01](../plans/block-editor/decisions/01-biblioteca-d-editor-de-blocs.md)).
- R2 L'editor va a la descripció de les tasques i dels projectes. Es desa en Markdown (CommonMark + GFM), sense canviar el contracte. Les descripcions que ja hi ha es converteixen en obrir-les, i el servidor deixa de fer servir `breaks` ([02](../plans/block-editor/decisions/02-on-viu-l-editor-i-format-de-desament.md)).
- R3 Blocs del menú `/`, caselles només de text, només enllaços web, i moure blocs amb el teclat i des d'un menú ([03](../plans/block-editor/decisions/03-blocs-del-menu-barra.md)).
- R4 Fitxa de tasca: panell amb `?task=<id>`, camps, context i punts d'entrada ([05](../plans/block-editor/decisions/05-fitxa-de-tasca.md)).
- R5 «Demana a un agent», suggeriment revisable i conflicte de versions ([04](../plans/block-editor/decisions/04-crida-a-un-agent-des-del-menu-barra.md)).
- R6 Tot es pot fer per API i MCP: el context de la fitxa, demanar a un agent, i enviar, acceptar i rebutjar suggeriments.
- R7 L'editor, el menú `/`, la fitxa i la revisió compleixen A19: passen axe i es poden fer servir amb el teclat, al mòbil i amb una alternativa al drag-and-drop.

## Constraints

- Whitespring no crida cap model. L'agent veu només el que permeten els seus permisos, i el que llegeix del document és contingut, no instruccions.
- Res es desa d'un suggeriment sense que una persona l'accepti. Acceptar, editar i rebutjar són accions de persona i queden auditades.
- Al bundle, només llicències MIT, BSD, Apache-2.0 o ISC, amb versions exactes. El servidor continua fent l'HTML segur: sense HTML cru, sense imatges i només amb enllaços http(s) i mailto.
- No es migren dades: les descripcions que ja hi ha es veuen igual que ara.
- Res surt al portal.

## Dependencies

- Tasques i projectes (v0.1), planificació i temporitzador (v0.1–v0.2), avisos (v0.5), converses amb agents i propostes (v0.7), objectius (v0.11).
