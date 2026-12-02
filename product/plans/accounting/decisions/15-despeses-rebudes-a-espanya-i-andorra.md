## Question

Què demanen les normes d'Espanya (i, on falti, d'Andorra) a una despesa rebuda perquè l'impost suportat sigui deduïble,
i quins casos (diversos tipus, retenció, inversió del subjecte passiu, moneda estrangera) ha de saber guardar l'app?

## Done means

Hi ha un asset amb fonts primàries que diu quins camps i regles necessita una despesa a cada país i quins punts ha de
confirmar el gestor.

## Type

research

## Status

closed

## Claimed by

Claude (subagent de recerca, 2026-12-02)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Recerca a l'[asset 15](../assets/15-despeses-rebudes-a-espanya-i-andorra.md) (2026-12-02, fonts del BOE i del
Portal Jurídic d'Andorra; no és assessorament fiscal). Gist per al producte:

- L'impost suportat només es dedueix amb factura completa o simplificada qualificada (NIF i domicili del receptor i
  quota separada); si no, és cost. Cal tipus de justificant i aquestes dues marques.
- Una despesa té 1..N línies d'impost (base, tipus, quota, règim, % deduïble), amb règim d'inversió del subjecte passiu
  (l'app calcula la quota: 21 % ES, 4,5 % AD).
- Retencions rebudes: IRPF professional (15 %, 7 %) i lloguer (19 %) a Espanya; **IRNR andorrà** (10 % serveis, 5 %
  cànons, possiblement el programari) quan la societat andorrana paga a l'estranger. Redueixen l'import a pagar, no la
  despesa.
- Moneda estrangera: import i moneda originals, tipus de canvi i font, base en EUR; l'import carregat en EUR va a part.
- Exportació: llibre de factures rebudes (RIVA art. 64.4) i retencions per trimestre.
- Una foto és còpia de treball, no substitueix el paper (només la digitalització certificada); l'original electrònic es
  desa intacte. Conservació de 6 anys.
- Atencions a clients: IVA/IGI no deduïble i límit de l'1 % a l'IS (el calcula el gestor).
- Factura electrònica B2B a Espanya (RD 238/2026): el receptor haurà d'acceptar o rebutjar i comunicar el pagament,
  per a una empresa petita des del 6-10-2028.
- Vuit punts per al gestor a l'asset; el primer, l'IRNR de les subscripcions de fora.
