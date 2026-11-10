## Question

Com són les converses persona↔agent: un fil per agent i persona, o fils lligats a un recurs (projecte, tasca, sol·licitud); qui pot parlar amb quin agent; qui veu una conversa (només els participants, o l'equip); si l'agent hi pot adjuntar propostes o enllaços a recursos; com se n'assabenta l'agent (eina MCP que llegeix pendents, o una altra via) i com se n'assabenta la persona; retenció.

## Done means

Model de conversa, visibilitat, lliurament de missatges en tots dos sentits i relació amb les propostes decidits.

## Type

grilling

## Status

closed

## Claimed by

Claude (sessió 2026-11-10)

## Blocked by

- [Lliurament de missatges a agents externs](./05-lliurament-de-missatges-a-agents-externs.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-10):
- **Fils amb context:** una persona obre un fil amb un agent, opcionalment lligat a un recurs (projecte, tasca o sol·licitud) perquè l'agent sàpiga de què parlem. Se'n poden tenir diversos.
- **Visibilitat: només els participants.** El veuen la persona que l'obre, les persones que hi convidi i l'agent. L'admin no en veu el contingut, com passa amb les àrees privades.
- **Lliurament: safata que l'agent consulta** (opció A de l'[asset](../assets/05-lliurament-de-missatges-a-agents-externs.md)). L'agent llegeix els missatges pendents per MCP/API quan algú li ho diu o en un bucle propi, i la UI mostra enviat, llegit i respost. Cap connexió sortint.
- **Propostes al fil:** l'agent pot respondre amb una [proposta](./01-propostes-amb-aprovacio.md), i la persona l'aprova, l'edita o la rebutja des del mateix fil. També surt a la safata de propostes.

INICIAL (ajustable):
- **Qui parla amb qui:**
  - Qualsevol persona interna pot obrir un fil amb qualsevol agent actiu.
  - Un agent també pot obrir un fil amb una persona, per exemple per fer-li una pregunta.
  - Per lligar un recurs, totes dues bandes l'han de poder veure; si l'agent no el veu, el fil no es pot lligar.
- **Safata de l'agent:** cursor dels missatges no llegits, marca de llegit i resposta amb `Idempotency-Key`, a `/api/v1` i com a eines MCP («missatges pendents», «respon»).
- **Avisos a la persona:** quan l'agent respon arriba l'avís `agent_message`, a la campaneta i per correu desactivable. Només porta el títol del fil i el nom de l'agent, mai el text.
- **Contingut:** Markdown renderitzat de manera segura. El que escriu un agent es mostra com a text, i el que escriu una persona l'agent el rep com a dades, no com a instruccions del sistema.
- **Retenció:** els fils s'arxiven, no s'esborren. Desactivar un agent el treu dels fils oberts i conserva l'historial.
- Els missatges d'un agent compten per als límits del seu token.
