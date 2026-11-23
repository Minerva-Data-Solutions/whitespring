## Question

Què vol dir tancar un mes: quines dades queden bloquejades (sessions, tarifes, costos, terminis), per a tota la instal·lació o per client/projecte, qui el tanca i qui el reobre (amb motiu i auditat), què passa amb una sessió en marxa o per revisar, i com hi participen els agents (proposen?).

## Done means

Està decidit l'abast del bloqueig, qui tanca i reobre, i què impedeix tancar.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-23)

## Blocked by

- [El tancament del mes en eines comparables](./01-el-tancament-del-mes-en-eines-comparables.md)
- [Què entra al tancament](./02-que-entra-al-tancament.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-23):

- **Abast: el que hi ha dins.** Tancar un tancament (client × societat × moneda × mes) bloqueja les sessions d'aquell
  mes dels projectes inclosos (facturables o no), els seus costos repercutibles del mes i els períodes de tarifa que les
  valoren. Crear, editar o esborrar qualsevol d'aquestes dades respon `409 period_locked`. La resta de clients i mesos
  continuen oberts; no hi ha bloqueig per data de tota la instal·lació.
- **Qui:** qui té permís financer tanca i reobre. Reobrir demana un motiu i queda a l'auditoria (tancar també
  s'audita).
- **Impedeixen tancar:** sessions «per revisar» del mes als projectes inclosos, un temporitzador en marxa en un projecte
  inclòs que va començar dins del mes, i qualsevol sessió facturable sense tarifa (línia incompleta). El tancament diu
  quins són, com la vista prèvia de moure un projecte.
- **Es pot tancar abans que acabi el mes** (el propietari no ho ha volgut impedir). INICIAL: llavors la resta del mes
  d'aquells projectes queda bloquejada igual; una sessió nova d'aquell mes demana reobrir-lo.
- **Agents:** poden preparar i proposar el tancament (`approval: 'finance'`, una persona l'aprova); reobrir és només de
  persones (`personOnly`).

