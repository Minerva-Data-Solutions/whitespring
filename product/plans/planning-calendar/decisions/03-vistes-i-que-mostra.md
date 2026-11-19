## Question

Quines vistes té (dia, setmana, setmana laboral, mes, diverses persones una al costat de l'altra) i què hi surt a més dels blocs: les sessions reals (temps registrat), l'ocupació del calendari connectat, els venciments, la línia d'ara, l'horari visible (00–24 o la jornada) i la càrrega per dia?

## Done means

Hi ha decidit la llista de vistes, què mostra cadascuna i com es distingeixen els blocs, les sessions, l'ocupació i els venciments (no només amb color).

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-19)

## Blocked by

- [Calendaris lliures i patrons de planificació](./01-calendaris-lliures-i-patrons-de-planificacio.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-19):

- **Vistes:** setmana (la d'ara, d'una persona) i dia, també a escriptori; al mòbil continua sent un dia alhora. Ni
  equip en columnes ni setmana laboral a la v0.15.0.
- **A més dels blocs, l'ocupació i la càrrega:**
  - les **sessions reals** (temps registrat), amb un altre estil, per comparar el pla amb el que s'ha fet;
  - els **venciments** del dia, a dalt de la columna, sense hora;
  - la **línia d'ara** al dia d'avui.
- **Horari:** s'obre a l'inici de jornada (el de la persona o el de l'empresa, v0.14.0) i es pot desplaçar per les 24
  h; les hores de fora de la jornada es veuen més apagades.

INICIAL (proposta, ajustable):

- Les sessions van en una franja estreta al costat dret de la columna, ratllada i amb el text «fet» per a lectors de
  pantalla; mai es poden arrossegar des del calendari (es corregeixen a Temps). Es veuen amb els permisos de la llista
  de Temps: d'una altra persona, només les de tasques que qui mira veu.
- Els venciments són fitxes petites amb el títol (obren la fitxa de tasca) i un comptador si n'hi ha més de tres; un
  venciment no és un bloc i no compta a la càrrega.
- La línia d'ara diu l'hora en text per als lectors de pantalla i es mou cada minut.
- Només hi ha inici de jornada: «fora de jornada» és abans de l'inici. Una hora de final seria una decisió nova.
- La vista (setmana o dia) queda a l'adreça i es recorda al navegador.

