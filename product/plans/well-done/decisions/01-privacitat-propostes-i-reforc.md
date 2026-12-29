# 01 — Privacitat, propostes i reforç

## Question

Qui pot llegir cada carta, què passa quan algú en proposa una, com es veuen a l'arbre i com tornen a sortir?

## Done means

El propietari ha triat com s'obren les notes privades, què passa amb una proposta, com surten a l'arbre i quan es
tornen a ensenyar.

## Type

grilling

## Status

closed (2026-12-29)

## Claimed by

none

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Del propietari, CONFIRMAT (xat, 2026-12-29):

- **Notes privades:** xifrades perquè només les pugui llegir qui les escriu, ni l'admin. S'obren amb la **contrasenya
  d'entrar**, no amb una frase a part.
- **Clau recordada al navegador** fins que es tanca la sessió: les notes s'obren soles.
- **Propostes:** qui la rep la llegeix primer, i només qui la rep. Tria si la penja a la vista de l'equip, si se la guarda o si la descarta.
- **A l'arbre:** cartes de paper penjades de les branques. Les privades es veuen tancades i només les veu qui les ha escrites.
- **Reforç:** cada dia, una carta d'abans a Avui; el divendres, un repàs de la setmana. Sense correus ni ratxes, i es
  pot amagar.

### Conseqüències que la spec ha de resoldre

- **Límit de la contrasenya d'entrar:** avui el servidor la rep en iniciar sessió. L'admin no veu les notes ni a l'app ni
  a la base de dades, però qui controlés el servidor podria capturar la contrasenya. Es va dir al propietari en triar.
- **Restablir la contrasenya** sense la d'abans deixa les notes il·legibles si no hi ha un codi de recuperació.
- **Canviar la contrasenya** ha de tornar a protegir la clau al mateix navegador.
- **Excepció a «tot operable per API»:** l'API només pot desar i tornar text xifrat; ni agents ni assistents el llegeixen.
- **Excepció a «cap dada privada al dispositiu»:** hi queda la clau, mai les notes. Cal esborrar-la en tancar la sessió.
- **El servidor sí que sap** que hi ha una nota i de quin dia és; el text, no.
