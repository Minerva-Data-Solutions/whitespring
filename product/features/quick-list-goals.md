# Llista ràpida i objectius

## Version

**v0.11.0** (CONFIRMAT pel propietari, 2026-11-17): ve després del CRM lleuger (v0.10.0) i comparteix Avui amb els propers passos de clients. Reaprofita els avisos (v0.5), els assistents OAuth (v0.7) i les automatitzacions (v0.9).

## Plan

- Mapa: [quick-list-goals](../plans/quick-list-goals/map.md) · Forge: tiquets locals
- Spec: [specs/quick-list-goals.md](../specs/quick-list-goals.md)

## Description

- **Llista ràpida a Avui:** coses petites que no han de penjar d'un projecte («revisar els correus», «enviar la proposta X»), privades de cada persona, ordenades per dia. El que no s'ha fet passa sol a avui amb «arrossegat N dies», i als 5 dies demana una decisió. Es repeteixen si cal, s'enllacen a un client, un projecte o un objectiu i es poden convertir en tasca.
- **Objectius setmanals o mensuals:** d'empresa (els veu tot l'equip) o personals (privats), amb una mesura triada —comptador amb meta, elements fets o fet / no fet—, desglossats en elements de la llista i tasques de projecte, i tancats a mà en acabar el període.
- **Resum de cada període:** un d'empresa i un de personal, a la pàgina Objectius i, el primer dia, a Avui.

## Value

La feina petita i els propòsits de la setmana o del mes deixen de viure en una llibreta o una altra app: es veuen a Avui al costat dels blocs, els venciments i els propers passos, sense convertir-ho tot en tasques de projecte, i l'empresa veu cap on va cada setmana i cada mes.

## Primary User Stories

1. Com a persona de l'equip, apunto «revisar tots els correus» per a avui amb una línia i Retorn; si no el faig, demà el trobo a dalt amb «arrossegat 1 dia».
2. Com a persona, tinc «revisar correus» cada dia laborable sense que s'apilin les còpies dels dies que no l'he fet.
3. Com a responsable, creo l'objectiu d'empresa «Trobar 3 clients» per a aquest mes, hi sumo +1 cada cop i, a final de mes, el tanco com a assolit o parcial.
4. Com a persona, desgrano «Preparar la formació» d'aquesta setmana en elements de la meva llista i en veig el progrés a Avui.
5. Com a persona, el meu assistent (Claude, ChatGPT…) connectat amb OAuth m'afegeix coses a la llista; cap agent de l'empresa ni l'admin no la veu.

## Requirements

- R1 Element de la llista ràpida: privat, camps, vincles i esborrar ([02](../plans/quick-list-goals/decisions/02-element-de-la-llista-rapida.md)).
- R2 Dies, arrossegament, «Cal decidir», ordre i fets ([03](../plans/quick-list-goals/decisions/03-dies-arrossegament-i-ordre.md), [01](../plans/quick-list-goals/decisions/01-llistes-i-objectius-en-eines-comparables.md)).
- R3 Recurrència d'elements i d'objectius ([07](../plans/quick-list-goals/decisions/07-recurrencia.md)).
- R4 Objectius: tipus, període, mesura, desglossament, tancament i «Porta'l» ([04](../plans/quick-list-goals/decisions/04-objectius-periode-propietari-i-progres.md)).
- R5 Avui i pàgina Objectius ([05](../plans/quick-list-goals/decisions/05-avui-i-on-es-veuen-els-objectius.md)).
- R6 Convertir un element en tasca ([mapa](../plans/quick-list-goals/map.md), Notes).
- R7 Resum de període ([08](../plans/quick-list-goals/decisions/08-resum-de-periode.md)).
- R8 API, assistents, agents, avisos i automatitzacions ([06](../plans/quick-list-goals/decisions/06-api-agents-avisos-i-automatitzacions.md)).
- R9 Les vistes noves compleixen A19 (axe, teclat, alternativa al drag-and-drop), i tot és operable per API i MCP.

## Constraints

- Privat vol dir privat: la llista ràpida i els objectius personals són invisibles per a tothom excepte el seu propietari i els seus assistents —admin, agents de l'empresa, exportacions d'admin i esdeveniments inclosos—, com l'àrea personal. Un id aliè respon igual que un inexistent.
- Vincular un element a un objectiu d'empresa el comparteix (títol i fet) només dins d'aquell objectiu; res de l'àrea personal s'hi pot vincular.
- Desconegut ≠ zero: un objectiu sense res per mesurar no mostra 0 %. Cap veredicte automàtic en acabar el període.
- Els elements s'esborren de debò (excepció conscient); els objectius s'arxiven. Res surt al portal.
- Dates civils a la zona horària de l'empresa; l'arrossegament i les repeticions es calculen en llegir, sense tasca nocturna.

## Dependencies

- Avui i tasques (v0.1), àrees i visibilitat (v0.1), avisos (v0.5), assistents OAuth i MCP (v0.7), automatitzacions (v0.9), propers passos (v0.10, patró de «convertir en tasca»).
