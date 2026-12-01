# Assistent en modal i barra ràpida

## Version

**v0.24.0** (CONFIRMAT pel propietari, 2026-12-01): una sola versió amb la revisió de Projectes i Avui
([ui-review-projects-today](ui-review-projects-today.md)). La salut dels projectes passa a la v0.26.0
(la v0.25.0 és l'app instal·lable, decidit el mateix dia).

## Plan

- Fast path del pathfinder (sense mapa): les decisions les va prendre el propietari al xat el 2026-12-01.
- Spec: [specs/assistant-modal.md](../specs/assistant-modal.md). Substitueix el panell lateral de
  [agent-chat 06](../plans/agent-chat/decisions/06-la-pantalla.md); la resta de l'assistent no canvia.

## Description

- **Barra ràpida (`Ctrl/⌘ + J`):** una barra al centre de la pantalla, tipus Spotlight. Hi escrius, la resposta surt a
  sota i queda desada com una conversa nova. «Obre la conversa» l'amplia al modal gran per continuar-la. Cada
  `Ctrl/⌘ + J` comença una conversa nova; l'última es pot recuperar amb un clic.
- **Modal gran:** el botó «Assistent» de la capçalera obre un modal centrat (uns 64rem d'ample i el 85 % de l'alçada)
  amb la llista de converses a l'esquerra i un botó «Nova conversa». Al mòbil ocupa tota la pantalla.

## Value

Una pregunta ràpida no hauria de tapar mitja pantalla ni barrejar-se amb l'última conversa. La barra ràpida respon i
desapareix, i el modal dona espai a una conversa llarga i a l'historial sense sortir de la pàgina.

## Primary User Stories

1. Com a la Mia, des de qualsevol pàgina faig `⌘ + J`, escric «quantes hores porto avui?» i llegeixo la resposta a la
   mateixa barra. Esc la tanca i torno on era.
2. Com a la Mia, la resposta em porta a demanar més coses: «Obre la conversa» la continua al modal gran.
3. Com a la Bo, l'endemà obro l'assistent des de la capçalera, trio la conversa d'ahir a la llista i la continuo, o en
   començo una de nova.

## Requirements

- R1 `Ctrl/⌘ + J` obre la barra ràpida des de qualsevol pàgina interna (i la tanca si ja és oberta); cada obertura
  comença una conversa nova amb la pàgina com a context.
- R2 La barra mostra la resposta en directe, les eines que fa servir i les targetes de confirmació (imports, client,
  destructives); res no s'executa sense confirmar, com fins ara.
- R3 «Obre la conversa» passa la conversa al modal gran; «Continua l'última» recupera l'última conversa.
- R4 El botó de la capçalera obre el modal gran: llista de converses (escriptori), «Nova conversa», enllaç a l'historial
  (`/assistant`); al mòbil, pantalla sencera amb la llista en un desplegable.
- R5 Tancar la barra o el modal no talla una resposta que s'està generant: es desa igual i surt a la conversa.
- R6 Compleix A19: diàlegs amb focus atrapat, Esc tanca i torna el focus on era, la resposta s'anuncia (`aria-live`),
  0 violacions d'axe a escriptori i 375 px, clar i fosc.

## Constraints

- Només canvia la interfície: les converses, els permisos, les confirmacions i l'API (`/api/v1/assistant/*`) són els
  de la v0.21–v0.22. La UI continua sent un client més.
- Sense assistent configurat o sense l'avís acceptat, la barra i el modal ho expliquen igual que el panell d'ara.

## Dependencies

- Xat amb l'assistent (v0.21.0) i transcripcions (v0.22.0).
