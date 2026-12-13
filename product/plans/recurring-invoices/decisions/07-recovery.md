# Quotes endarrerides, errors i reintents

## Question

El servidor torna a funcionar el 3 de gener i hi ha quotes de desembre pendents. Quines prepara, emet o envia
automàticament i quines deixa per revisar? Què passa amb la quota següent si l’anterior continua bloquejada?

- Considerar una sèrie amb [reinici anual](../../../v0.36.4/changelog.md), dades fiscals incompletes, impostos
  sense resoldre, client arxivat, PDF indisponible i SMTP sense configurar. Distingir una aturada d’una pausa pactada.
- Dues execucions o una acció manual simultània han de reconèixer la mateixa quota encara que es canviï la data de
  la factura. Separar crear, emetre i posar el correu a la cua. Si el PDF ja té número, recuperar la mateixa factura.
- Quina acció s’ofereix si el correu ha fallat o el resultat del lliurament és incert? Posar un correu a la cua no
  acredita que el client l’hagi rebut.

## Done means

Cada cas té un resultat visible, un responsable i una acció de recuperació. Repetir l’ordre després d’una fallada
o executar-la alhora des de la UI i l’API conserva una única factura per quota i no torna a ordenar l’enviament.

## Type

grilling

## Status

closed

## Claimed by

Codex · delegació del propietari, 2026-12-13

## Blocked by

- [Pausa, represa, baixa i renovació](./05-contract-lifecycle.md)
- [Autorització de l’emissió i de l’enviament](./06-approval-and-delivery.md)

## Forge

- Gitea: tiquet local
- GitHub: tiquet local

## Answer

**INICIAL** · El retard genera esborranys revisables, fins i tot al canvi d’any. Un problema previ a crear la factura bloqueja la quota i avisa. Si el correu falla es reprèn manualment des del mateix document. Clau única per període i bloqueig transaccional.
