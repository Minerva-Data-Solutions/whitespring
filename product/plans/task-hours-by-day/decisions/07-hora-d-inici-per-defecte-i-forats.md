## Question

Com es tria l'hora d'inici de cada tros: al final de l'última sessió del dia, al primer forat prou gran, a una hora d'inici de jornada (configurable? per persona?) si el dia és buit; què passa si el tros no hi cap d'una tirada (es parteix en diversos forats, es demana, s'avisa) o si arriba a l'hora actual o a mitjanit; i es pot canviar a mà cada hora?

## Done means

Hi ha decidit la regla de l'hora per defecte (dia amb temps i dia buit), què es fa quan no hi cap i com s'edita a mà.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-19)

## Blocked by

- [Registre de temps oblidat en eines comparables](./05-registre-de-temps-oblidat-en-eines-comparables.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-19):

- **Dia amb temps:** el tros comença on acaba l'última sessió del dia (temps fins a les 10:00 → de 10:00 a 12:00). Si
  allà no hi cap, va al primer forat del dia on hi càpiga.
- **Dia buit:** comença a l'hora d'inici de jornada de la persona, que és al seu perfil. Per defecte, la de la
  instal·lació: 09:00, configurable per l'admin.
- **Si no hi cap en cap forat:** la vista prèvia marca la fila («no hi cap: el forat més gran és d'1 h») i no es desa
  fins que es canvia (menys durada, una altra hora o un altre dia). Mai no es parteix sol en trossos.
- **Límits:** avui mai passa de l'hora actual; si al final de l'última no hi cap, prova d'acabar just ara. Cap tros
  travessa mitjanit.

INICIAL (proposta, ajustable):

- Ordre de cerca: (1) al final de l'última sessió del dia; (2) avui, acabant ara; (3) el primer forat del dia,
  començant per l'hora d'inici de jornada. En un dia buit, (3) és l'inici de jornada.
- Diverses files del mateix dia s'encadenen: la segona comença on acaba la primera. Les sessions obertes (temporitzador
  en marxa) compten com a ocupades fins ara.
- Una hora escrita a mà es respecta tal qual: si se solapa o és futura, la fila surt amb l'error (`overlap`,
  `future_interval`) i no es mou.
- Els dies i les hores són en la zona horària de la instal·lació, com `dailyTotals`.
- L'hora d'inici de jornada és un camp nou: a la configuració de la instal·lació (`workdayStart`, 09:00) i, opcional, al
  perfil de cada persona. Només serveix per proposar hores; no és un horari ni controla la presència.

