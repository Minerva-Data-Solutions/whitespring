## Question

Com es redissenya l'apartat de Clients (Kanban, llista, propers passos; sobretot el Kanban) i la fitxa del client
(seguiment comercial, propers passos, ofertes, pressupostos, facturació), avui repartida en graelles arbitràries?

## Done means

El propietari ha validat una maqueta per sobre del 9/10 segons els crítics.

## Type

prototype

## Status

closed

## Claimed by

Claude amb el propietari (2026-12-11)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Encàrrec del propietari (2026-12-11). Claude dissenya, Grok 4.7 i GPT 6.2 Astra critiquen. Ronda 1 en marxa a
`product/design/clients/`. «Projecte plantejat» es diu «Oferta» ([offer-to-project 02](../../offer-to-project/decisions/02-que-es-una-oferta-i-com-es-diu.md)).

Tancat (2026-12-11). Maqueta validada: [clients/claude-final.html](../../../design/clients/claude-final.html)
(5 rondes + final; crítics GPT 9,2 i Grok 9,2). Valors per defecte (INICIAL):

- Kanban: «Perdut» plegat; dies a l'etapa sempre; sense imports a les targetes; valor de columna = ofertes obertes
  (Idea + Enviada), només amb permís; «Projecte per preparar» per a una oferta guanyada sense projecte.
- Fitxa: s'obre a «Comercial»; pestanyes Comercial · Projectes · Facturació · Dades («Dades i accés» → «Dades»; l'accés
  al portal hi és, només admins); ofertes en dues piles «Per preparar» i «Obertes».
- Mòbil: paginador d'etapes («‹ Potencial 3 · 1 de 6 ▾ ›»).
- Passos: hora opcional en un desplegable de 24 h (07:00–21:45, quarts); sense data no es pot planificar; completar,
  moure, guanyar/perdre deixen línia a Activitat amb «Desfés».
