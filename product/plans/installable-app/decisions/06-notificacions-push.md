## Question

L'app envia notificacions push? Si sí: quins avisos (dels que ja existeixen), què diu el text a la pantalla de bloqueig, com s'activen i es desactiven per dispositiu, i s'accepta que passin xifrades pels servidors d'Apple, Google, Mozilla i Microsoft?

Context: el push necessita el service worker, que a la v0.25.0 només entra si obrir l'app al mòbil no és més de
100 ms més lent ([Què funciona sense connexió](./05-que-funciona-sense-connexio.md)).

## Done means

Està decidit si hi ha push a la v0.25.0 i, si n'hi ha, quins avisos, amb quin text i amb quin consentiment del propietari sobre el pas per tercers.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-12-01)

## Blocked by

- [Web Push sense serveis externs](./03-web-push-sense-serveis-externs.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-12-01):

- **Hi ha push a la v0.25.0**, opcional: apagat fins que la instal·lació hi posa les seves claus (VAPID). Sense claus
  no surt cap petició cap a tercers i la UI ho diu.
- **Pas per tercers, acceptat:** cada avís surt del servidor cap al servei de push del fabricant del navegador de cada
  persona (Apple, Google, Mozilla o Microsoft). El text hi va xifrat d'extrem a extrem; veuen que el servidor avisa un
  dispositiu, quan i de quina mida. Cap compte ni pagament. És una dependència externa opcional.
- **El push mana sobre el llindar de rendiment:** amb push, el service worker entra encara que obrir l'app al mòbil
  sigui més de 100 ms més lent. Canvia el que deia [Què funciona sense connexió](./05-que-funciona-sense-connexio.md).
- **Text:** el mateix titular que la campaneta i el correu, amb el nom del recurs (tasca, projecte, client) i mai el
  contingut. Es veu a la pantalla de bloqueig.
- **Quins avisos:** un interruptor per tipus, com els del correu. Venen activats els que demanen acció aviat: tasca
  assignada, comentari del client, sol·licitud nova i resposta del client, versió aprovada i canvis demanats, propostes
  per aprovar, respostes dels agents i sessió massa llarga. La resta, apagats d'entrada.

INICIAL (ajustable):

- **Apagats d'entrada:** `due_soon`, `client_files`, `proposal_resolved`, `calendar_reauth`, `calendar_rejected_move`,
  `automation`, `automation_paused`, `webhook_disabled`, `next_step`, `next_step_overdue`, `goal_to_close`,
  `goal_closed`, `description_suggestion`, `project_moved`, `month_close_due`, `month_close_review`,
  `hour_bank_threshold` i `capacity_overload`. La campaneta els continua mostrant tots.
- **Activar i desactivar:** a Configuració → Avisos, «Activa les notificacions en aquest dispositiu». El permís només
  es demana quan la persona prem el botó, mai en carregar. La mateixa pantalla llista els seus dispositius, en pot
  treure qualsevol i enviar una notificació de prova. A l'iPhone i l'iPad explica que primer cal afegir l'app a la
  pantalla d'inici.
- **On es registra el service worker:** si la mesura passa el llindar de 100 ms, a tot arreu (dona també la pàgina
  «Sense connexió»). Si no el passa, només als dispositius on la persona ha activat el push; la resta veuen la pàgina
  del navegador quan no hi ha xarxa.
- **Claus VAPID:** variables d'entorn, generades amb una ordre de CLI que també és a la imatge. Canviar-les trenca totes
  les subscripcions, i la guia de desplegament ho diu.
- **Cicle de vida:** una subscripció és d'una persona i d'un dispositiu; tancar la sessió en aquell dispositiu la
  treu, desactivar el compte les treu totes, i una resposta `404` o `410` del servei de push l'esborra. A iOS l'app
  comprova la subscripció cada cop que s'obre.
- **Servidor:** codi propi amb `node:crypto` (sense dependència nova), cua a PostgreSQL com la del correu, llista
  tancada d'amfitrions abans de `safeFetch`, i l'`endpoint` mai als logs ni a les respostes
  ([recerca 03](./03-web-push-sense-serveis-externs.md)).
- **Insígnia:** el push porta el nombre d'avisos sense llegir on la plataforma ho admet (no a Android ni a Linux).
- **API i agents:** llistar i treure dispositius i canviar els interruptors, per `/api/v1` també amb token; registrar un
  dispositiu, només una persona des del seu navegador (`personOnly`). Altes i baixes de dispositius, a l'auditoria.
- **Lliurament:** de millor esforç; la campaneta continua sent la referència.

PENDENT:

- **Push per als clients del portal:** es decideix a
  [El portal de client també s'instal·la?](./08-el-portal-de-client-tambe-s-instal-la.md). Fins llavors, només l'equip.
