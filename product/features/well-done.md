# Coses ben fetes — brief

## Version

**v0.49.0**: apartat nou, taules noves i una excepció documentada a «tot operable per API».

## Plan

Mapa: [well-done](../plans/well-done/map.md) · Spec: [specs/well-done.md](../specs/well-done.md) ·
[Prototip](../plans/well-done/assets/prototype-v1.html) · Es recolza en [l'arbre de la feina](work-tree.md).

## Description

Cada persona té un apartat, «Coses ben fetes», amb cartes curtes: les que s'escriu per a ella, les que li envien els
companys i les dels projectes. Pengen de l'arbre com tires de paper. Cada dia en torna a sortir una a Avui, i el
divendres hi ha un repàs de la setmana.

## Value

El que surt malament es nota sol; el que surt bé s'oblida. Tenir-ho escrit i que torni a aparèixer dona a qui treballa
un reforç constant, sense punts ni comparacions.

## Primary User Stories

1. Escric «Avui he sabut dir que no a temps» com a nota privada. Ni l'admin la pot llegir; jo la veig lligada amb un nus al meu arbre.
2. La Marta m'envia una carta per l'entrega d'ahir. La llegeixo jo primer i trio penjar-la, guardar-la per a mi o descartar-la.
3. Deixo una carta al projecte «Web nova». La veu qui veu el projecte, i en Joan la penja al seu arbre.
4. Dimarts, a Avui, em surt una carta de fa un mes.
5. Divendres veig què he rebut aquesta setmana i hi escric una carta.
6. Restableixo la contrasenya i torno a obrir les notes privades amb el codi de recuperació.

## Requirements

- R1. Notes privades xifrades i desxifrades només al navegador; el servidor mai en rep el text ni la clau.
- R2. Codi de recuperació en crear la primera nota privada; amb el codi, les notes sobreviuen a un canvi de contrasenya.
- R3. Carta a una persona: només la veuen qui l'escriu i qui la rep fins que qui la rep la penja.
- R4. Carta de projecte: la veu qui veu el projecte, sempre amb els permisos d'ara. Els clients, mai.
- R5. A l'arbre, tires de desig penjades, llegibles amb ratolí, dit i teclat.
- R6. Una carta al dia i un repàs el divendres, a Avui; es poden amagar i no envien cap correu.
- R7. Cartes rebudes i de projecte, operables per API i per assistents.

## Constraints

Cap punt, ratxa, rànquing ni recompte comparat entre persones. Cap contingut de les cartes a avisos, push, logs ni auditoria.

## Dependencies

L'arbre (v0.44.0), la visibilitat de projectes i els avisos amb autor (v0.45.0): tot ja publicat.
