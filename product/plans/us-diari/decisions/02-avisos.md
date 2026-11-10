## Question

Quins avisos rep cada persona i per quin canal (correu, dins de l'app): tasca assignada, comentari del client, venciment proper, sessió massa llarga, publicació…? Hi ha preferències per persona?

## Done means

Llista d'esdeveniments que avisen, a qui, per quin canal i si es poden desactivar.

## Type

grilling

## Status

closed

## Claimed by

Claude (sessió 2026-11-10)

## Blocked by

- [correu i acces recuperable](./01-correu-i-acces-recuperable.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-10): **quatre avisos.**
- Tasca assignada (a qui l'assignen, mai si se l'assigna ell mateix).
- Comentari del client en un lliurable (a l'equip del projecte: responsable i persones amb accés que hi han participat).
- Venciments propers (resum diari de les meves tasques que vencen en 7 dies).
- Sessió massa llarga (temporitzador obert més del llindar de la instal·lació).
INICIAL: canal = safata d'avisos dins de l'app (sempre) + correu si hi ha SMTP; cada persona pot desactivar el correu de cada tipus. Els avisos mai inclouen imports ni contingut d'àrees que el destinatari no veu. Tot operable per API/MCP (llistar, marcar com a llegit, preferències).
