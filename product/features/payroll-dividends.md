# Nòmines i dividends — brief

## Version

**v0.41.0**: dues funcions noves del mòdul de comptabilitat. L'encàrrec deia «v0.37.0», però aquest número ja és de
la v0.37.0 publicada (plantilles de servei) i `main` és a la v0.40.0: és la versió menor següent.

## Plan

Fast path de pathfinder (sense mapa): l'encàrrec del 2026-12-15 deixa les decisions de producte a l'agent, amb criteri
comptable andorrà, i en Pol no valida el pla. Les decisions són a la [spec](../specs/payroll-dividends.md#decisions-locked)
i indexades a [docs/decisions.md](../../docs/decisions.md#nòmines-i-dividends-v0410).

## Description

Comptabilitat guanya una pàgina **Personal i socis** amb quatre pestanyes: nòmines, empleats, dividends i socis. Una
nòmina desa el brut, la CASS del treballador i de l'empresa, la retenció d'IRPF, altres deduccions i el net, i el
pagament des d'un compte; un dividend desa el soci, l'import brut, la retenció, el net i el compte o la targeta d'on
surt. Totes dues mouen la tresoreria; la nòmina és despesa de personal i el dividend no és despesa.

## Value

Avui Minerva apunta una nòmina com una despesa d'una categoria inventada i un dividend com un ajust de tresoreria. Els
informes ho barregen: la nòmina sembla una factura de proveïdor (i podria entrar al llibre de l'IGI) i el dividend no
diu a qui es va pagar. Amb registres propis, el cost de personal surt on toca, l'IGI queda net i el compte quadra.

## Primary User Stories

1. Com a comptable, registro la nòmina de desembre d'en Pol: brut 2.300 €, la CASS es proposa al 6,5 % i al 15,5 %,
   l'IRPF el poso a mà, i el net que surt és el que va sortir del banc el dia 15.
2. Com a comptable, veig a l'Inici de comptabilitat que les despeses del mes inclouen el cost de personal (brut + CASS
   empresa) i que el llibre de despeses i el resum per categories de l'IGI no el toquen.
3. Com a comptable, registro un dividend de 810 € pagat amb la targeta de l'empresa: la targeta baixa 810 €, però el
   resultat del període no.
4. Com a agent amb la marca de comptabilitat, registro una nòmina o un dividend per API o MCP i en llegeixo els totals.
5. Com a admin, canvio els percentatges de CASS que es proposen si la llei o el conveni canvien.

## Requirements

- R1 Registre d'**empleats** per societat: nom, NIA, document d'identitat, número d'afiliació a la CASS, IBAN, correu,
  alta i baixa, notes i, si cal, la persona de l'equip que és. S'arxiven, no s'esborren.
- R2 Registre de **socis** per societat: nom, NRT o document, percentatge opcional (la suma dels actius no passa del
  100 %), correu, notes i persona de l'equip opcional. S'arxiven, no s'esborren.
- R3 **Nòmina**: empleat, mes, tipus (ordinària, extra, liquidació), brut, base de la CASS (per defecte el brut), CASS
  treballador i empresa (percentatge i import), retenció d'IRPF, altres deduccions (import i concepte), net, i el
  pagament (data i compte), que pot quedar pendent.
- R4 El servidor calcula i valida: net = brut − CASS treballador − IRPF − altres; mai negatiu; un `net` enviat que no
  quadra és `400 net_mismatch`. Els imports de CASS surten de base × percentatge (arrodonit al cèntim) si no s'envien.
- R5 Percentatges de CASS **per defecte 6,5 % i 15,5 %** a cada societat, editables per l'admin i a cada nòmina.
- R6 Una nòmina pagada treu el **net** del compte el dia del pagament, com una despesa pagada.
- R7 El **cost per a l'empresa** (brut + CASS empresa) és despesa de personal: a l'Inici (meritació, pel mes de la
  nòmina; caixa, el net pagat), a la línia «Personal» de despeses per categoria i en un bloc propi del resum de
  despeses. Mai al llibre de despeses, a les retencions de proveïdors ni a res de l'IGI.
- R8 **Dividend o distribució**: soci, tipus (dividend, a compte, altra distribució), exercici opcional, data, brut,
  retenció opcional, net (= brut − retenció) i el compte o la targeta d'on surt el net.
- R9 Un dividend **mou la tresoreria** i surt a part a l'Inici («Distribucions a socis»), però **no** és despesa, ni
  resultat, ni categoria, ni IGI, en cap base.
- R10 API `/api/v1` amb contracte, eines MCP, permisos de comptabilitat (agents directes, esborrar confirmat), període
  tancat respectat, auditoria sense imports ni dades personals, UI en català i accessible (axe a escriptori i mòbil).

## Constraints

- Només amb la marca `canManageAccounting` (`403 accounting_forbidden`), com tota la comptabilitat. Configurar els
  percentatges: admin amb la marca, en persona.
- Diners en decimal exacte; una moneda: la de la societat. Desconegut ≠ zero.
- No és un càlcul de nòmines ni presenta res a la CASS o al Govern (fora del MVP): registra el que diu la nòmina.
- Cap dada de Minerva al codi ni al seed. No es migren els dos moviments existents (ho farà una persona a mà).

## Dependencies

- Tresoreria (v0.29.0): comptes, saldo i moviments. Despeses (v0.27.0): període tancat i resum. Inici (v0.29.0).
