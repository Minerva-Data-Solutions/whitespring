## Question

Com funciona una proposta d'un agent: és una sola acció o un paquet d'operacions; quines rutes exactes la requereixen (les que veu el client i les d'imports); qui la pot aprovar (qualsevol persona amb el permís per fer-ho ella mateixa, o el responsable del recurs); si es pot editar abans d'aprovar; caducitat; què passa si el recurs ha canviat entre la proposta i l'aprovació (version); i amb quina identitat s'executa (l'agent, amb qui l'aprova registrat)?

## Done means

Model de proposta, llista de rutes que la requereixen, aprovadors, edició, caducitat, conflictes i identitat d'execució decidits.

## Type

grilling

## Status

closed

## Claimed by

Claude (sessió 2026-11-10)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-10):
- **Què passa per aprovació:** quan un agent vol fer quelcom que surt fora (tot el que veu el client i els imports), ho ha de proposar; la resta la continua fent directament, amb auditoria (agents-mcp 04).
- **Una proposta és un paquet ordenat:** una o més operacions (rutes de `/api/v1` amb els seus paràmetres i cos), amb un títol i un motiu. S'aprova o es rebutja sencera i s'executa en ordre.
- **Qui aprova:** qualsevol persona que podria fer aquelles accions ella mateixa i veu els recursos afectats («Publicació» per al que veu el client, «Imports» per als imports).
- **Edició:** abans d'aprovar es poden retocar els textos (resposta al client, actualització, nota, motiu); queda registrat què ha canviat. Per a la resta, es rebutja amb un comentari i l'agent en fa una de nova.
- **Caducitat:** 7 dies sense resposta → caducada, i no s'executa.

INICIAL (ajustable):
- **Rutes que la requereixen** (marca `approval: 'outward'` al contracte):
  - Publicar o retirar actualitzacions i versions.
  - Publicar la informació del projecte, activar o desactivar el portal i compartir fites.
  - Escriure al fil «client» (lliurables i sol·licituds), canviar l'estat d'una sol·licitud i registrar-ne una en nom del client.
  - Tot el que toca imports: pressupost, revisions, tarifes, preus per hora, facturació i costos directes.
  - Les rutes només de sessió (accés de client, invitacions) continuen sense cap token, tampoc per proposta.
- **Com es proposa:** `POST /api/v1/proposals` (i una eina MCP), amb el títol, el motiu i les operacions. Si un agent crida directament una d'aquestes rutes, rep `403 approval_required`, amb la indicació de proposar-la. Les persones (també amb token) les fan directament, com ara.
- **Validació:** en crear la proposta, cada operació es valida com un `dryRun` (esquema, ruta i visibilitat de l'agent). En aprovar-la, es torna a validar tot amb els permisos de qui aprova, i només llavors s'executa.
- **Identitat d'execució:** s'executa amb els permisos de qui aprova, en nom de l'agent. L'auditoria registra tots dos (l'agent que va proposar i la persona que va aprovar), i el resultat de cada operació queda a la proposta.
- **Conflictes:** si un recurs ha canviat (`version`) o una operació falla, l'execució s'atura en aquell pas. La proposta queda «fallida» amb el pas i l'error; els passos anteriors ja executats es mostren com a tals (no hi ha desfer automàtic).
- **Avisos:** en arribar una proposta, avís al responsable del projecte afectat si té el permís, i si no, als admins. El propietari humà de l'agent (qui el va crear) rep un avís quan s'aprova, es rebutja o falla. L'agent en veu l'estat per l'API.
- **Contingut, no instruccions:** el text que proposa un agent es mostra com a text, mai com a ordre ni HTML. La persona veu exactament què s'executarà (ruta, recurs i camps) abans d'aprovar.
