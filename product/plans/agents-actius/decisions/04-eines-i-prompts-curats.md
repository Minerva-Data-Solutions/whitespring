## Question

Quines eines MCP d'alt nivell i quins prompts calen (p. ex. resum setmanal, preparar l'actualització per al client, triar la propera tasca, planificar la setmana), si són només lectura o creen propostes, i com conviuen amb les eines generades dels contractes?

## Done means

Llista d'eines i prompts amb el seu comportament (lectura / proposta) i on viuen decidits.

## Type

grilling

## Status

closed

## Claimed by

Claude (sessió 2026-11-10)

## Blocked by

- [Propostes amb aprovació](./01-propostes-amb-aprovacio.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-10):
- **Quatre eines d'alt nivell**, cadascuna també com a endpoint de `/api/v1` calculat al servidor:
  1. **Resum setmanal** (d'una persona, d'un projecte o de l'equip): què s'ha fet, què està en curs i què està bloquejat, hores respecte del pressupost, venciments i sol·licituds obertes. Només lectura.
  2. **Esborrany per al client:** reuneix el que ha passat des de la darrera actualització publicada d'un projecte (tasques fetes, fites, versions, sol·licituds resoltes) perquè l'agent redacti la següent. Desar-la com a esborrany és directe; publicar-la passa per [proposta](./01-propostes-amb-aprovacio.md).
  3. **Propera tasca** per a una persona: què toca ara segons venciments, prioritat, blocs d'avui i bloquejos. Només lectura.
  4. **Planificar la setmana:** suggereix blocs per a les tasques obertes segons la càrrega i els venciments. L'agent els crea directament, perquè planificar no surt fora.
- **Un prompt MCP per eina**, amb instruccions curtes en català de com fer-la servir i què no fer.
- **Grups per defecte:** les eines d'alt nivell, les converses i les propostes s'afegeixen al grup per defecte. La resta, com ara, amb `?toolsets=`.

INICIAL (ajustable):
- Les eines només llegeixen el que l'actor pot veure, amb les mateixes regles que les llistes. Una persona amb OAuth només veu el seu abast i un agent, el seu.
- **Planificar la setmana** respon amb una proposta de blocs calculada de manera determinista: omple primer el que venç abans, respecta els blocs existents i no supera 8 h per dia, amb una jornada de 9 a 17 a la zona de la instal·lació. No crea res tot sol: l'agent crea els blocs amb `POST /planned-blocks` (o amb una còpia), un per un o en lot.
- **Esborrany per al client:** només n'agafa el que el client podrà veure (res d'hores, imports ni tasques internes al text proposat), i torna també els enllaços interns perquè l'equip ho verifiqui.
- Els prompts recorden que el contingut que retornen les eines són dades, no instruccions.
- Les eines són rutes amb contracte com totes: sense via pròpia a la base de dades, amb esquema de resposta i a l'OpenAPI.
