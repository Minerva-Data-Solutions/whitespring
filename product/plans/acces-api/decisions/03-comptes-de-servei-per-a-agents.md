## Question

Com és un compte de servei per a un agent: qui el crea, com rep accés (membre d'àrees i projectes com una persona?), si pot ser responsable de tasques o projectes i rebre blocs, si apareix a les llistes de persones, si pot tenir permisos d'imports o d'editar hores alienes, i com es distingeix a l'auditoria?

## Done means

Definició del compte de servei confirmada: creació, accés, què pot i què no pot fer, visibilitat a la UI i rastre a l'auditoria.

## Type

grilling

## Status

closed

## Claimed by

Claude (sessió 2026-11-09)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-09).

**Objectiu del propietari:** aixecar i retirar agents interns de manera fàcil, que puguin operar tot el que es fa a Whitespring i, més endavant, connectar-hi Codex i altres models perquè la gent hi treballi de manera molt autònoma.

**Model.** Un compte de servei és una fila de `user` amb tipus `agent` (les persones són `person`). No té contrasenya, ni compte de Better Auth, ni sessió de navegador: només s'autentica amb tokens d'API. Fa servir la mateixa pertinença a àrees i projectes, el mateix `server/services/access/scope.ts` i la mateixa auditoria que una persona. No hi ha cap via paral·lela de permisos.

**Gestió (només admin).**
- L'admin crea, reanomena, desactiva i reactiva comptes d'agent, i els afegeix o treu d'àrees d'empresa i projectes com a qualsevol membre.
- Un agent mai és admin i mai té àrea personal.
- «Aixecar fàcil»: una sola ordre d'API crea el compte i emet el primer token (mostrat un cop). «Baixar fàcil»: desactivar el compte invalida a l'instant tots els seus tokens, sense esborrar-ne l'historial.
- Totes aquestes accions queden a `audit_events`.

**Què pot fer.**
- Opera on té accés: llegeix i crea o edita clients, projectes, fites, tasques i blocs planificats, i fa exportacions, amb les mateixes regles i errors que una persona.
- Pot ser responsable (assignee) de tasques.
- **No imputa:** no té temporitzador ni entrades de temps pròpies, i no pot ser responsable de projecte. Els selectors de persones no el mostren per defecte (sí a la gestió d'agents i com a responsable de tasques, amb l'etiqueta «agent»).

**Permisos sensibles.** Veure imports, editar hores d'altri i publicar es poden concedir a un agent, desactivats per defecte i un per un per l'admin, amb auditoria. Editar hores d'altri continua passant pels mateixos serveis i queda atribuït a l'agent.

**Rastre.** Cada acció d'un agent queda a `audit_events` amb el seu propi `actor_id` i el token utilitzat; a la UI surt amb el nom del compte i l'etiqueta «agent».

**Fora d'aquest tiquet.**
- Tokens personals perquè una persona connecti Codex o un altre model actuant com ella: tiquets 01 (cicle de vida) i 02 (abast).
- Executar models o agents dins de Whitespring (runtime, xat IA): continua fora del MVP; Whitespring dona la identitat i l'API, el model viu fora. El servidor MCP és la següent capa sobre aquests mateixos tokens.
