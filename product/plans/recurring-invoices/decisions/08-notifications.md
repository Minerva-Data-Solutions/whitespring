# Avisos per a persones i agents

## Question

De quins fets cal avisar, amb quina antelació i a qui? Considerar quota propera, extra per revisar, factura emesa,
enviament pendent o fallit, bloqueig, final de contracte i renovació.

- Avui [els avisos comptables](../../../../server/services/accounting/overdue-notices.ts) seleccionen només persones.
  Els agents també han de poder rebre aquests nous avisos, amb identitat i permís de comptabilitat propis.
- **INICIAL.** Per a persones, safata i preferències de correu i push. Per a agents, avisos consultables per
  API i MCP amb identificador estable, lectura incremental i confirmació de lectura. Decidir subscripció per
  contracte o equip, i com es recuperen avisos si s’acumulen més dels que caben en una pàgina.
- Minimitzar el titular i tornar a comprovar permisos en consultar el detall. Què es veu després de perdre l’accés?
  Llegir un avís no aprova una acció ni implica enviar res al client.

## Done means

Es coneixen els destinataris, el canal, el contingut i la deduplicació per esdeveniment. Una persona i un agent
poden detectar una incidència i obrir la mateixa quota, i la revocació de permisos impedeix accedir a dades privades.

## Type

grilling

## Status

closed

## Claimed by

Codex · delegació del propietari, 2026-12-13

## Blocked by

- [Quotes endarrerides, errors i reintents](./07-recovery.md)

## Forge

- Gitea: tiquet local
- GitHub: tiquet local

## Answer

**INICIAL** · Avisos de proximitat, resultat i error a persones i agents comptables actius, per safata pròpia, sense imports ni client. Les persones també tenen preferències. Detall sempre protegit. El recurs i l’historial són la referència per recuperar pendents.
