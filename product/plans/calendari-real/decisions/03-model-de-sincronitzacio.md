## Question

Com se sincronitzen Whitespring i el calendari de la persona: cadència (consulta periòdica o avisos del proveïdor),
què guanya en un conflicte, què fa un esborrat fet al calendari i si els esdeveniments provisionals compten com a
ocupats?

## Done means

Cadència, regla de conflicte, semàntica dels esborrats i tractament dels provisionals decidits.

## Type

grilling

## Status

closed

## Claimed by

Claude (sessió 2026-11-10)

## Blocked by

- [Capacitats de Google Calendar i CalDAV](./01-capacitats-de-google-calendar-i-caldav.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-10):
- **Cadència:** avisos de Google (`events.watch`) per als canvis al calendari de Whitespring, i consulta cada 5 minuts
  per a iCloud/CalDAV. Els canvis fets a Whitespring es publiquen tan aviat com es fan.
- **Conflictes:** si el mateix bloc s'ha mogut als dos costats entre dues sincronitzacions, guanya el canvi més recent
  (per l'hora del canvi a cada costat). L'altre queda a l'historial.
- **Esborrats:** esborrar al calendari un esdeveniment publicat per Whitespring esborra el bloc planificat. Mai les
  hores reals ni el venciment. Queda a l'auditoria.
- **Provisionals:** els esdeveniments provisionals compten com a ocupats.

INICIAL (ajustable):
- Els avisos de Google demanen HTTPS públic: si la instal·lació no és pública o un canal falla, Google també es
  consulta periòdicament (cada 15 minuts, com a xarxa de seguretat), i els canals es renoven abans de caducar.
- Els avisos de Google no porten dades: només disparen una consulta incremental (`syncToken`), validada amb el token
  del canal. Un avís amb un token desconegut s'ignora.
- Del calendari cap a Whitespring només tornen l'inici, el final i l'esborrat d'un esdeveniment publicat per
  Whitespring. El títol i la descripció els mana Whitespring: si la persona els edita al calendari, es tornen a escriure.
- Un bloc mogut des del calendari passa per les mateixes regles que un mogut a Whitespring (interval vàlid, màxim
  24 h, solapaments permesos i avisats). Si no les compleix, es torna a escriure el bloc al calendari i la persona en
  rep un avís.
- La feina de sincronització va per una cua a PostgreSQL (com la bústia de correu), amb reintents i sense bloquejar
  cap acció de l'usuari.
- L'ocupació aliena es llegeix per a una finestra de les 2 setmanes anteriors fins a 8 setmanes endavant.
