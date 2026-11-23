# Tancament del mes

## Version

**v0.17.0** (CONFIRMAT pel propietari, 2026-11-23): punt 7 del backlog, el primer de cinc. Tanca el cicle econòmic:
avui les hores i els imports d'un mes es treuen a mà per facturar-los a Akaunting.

## Plan

- Mapa: [month-close](../plans/month-close/map.md) · Forge: tiquets locals
- Spec: [specs/month-close.md](../specs/month-close.md) · Recerca: [01](../plans/month-close/assets/01-el-tancament-del-mes-en-eines-comparables.md)

## Description

- **A punt per facturar:** a Economia → «Tancament», per a cada mes, un tancament per client × societat × moneda amb
  el que s'hauria de facturar: hores facturables valorades, l'import del mes dels projectes de preu tancat i els costos
  repercutibles.
- **Tancar perquè no canviï:** tancar-lo bloqueja les sessions, els costos i les tarifes que hi entren; reobrir-lo
  demana un motiu i queda a l'auditoria. Després es marca «enviat», amb la referència de la factura externa si es vol.
- **Exportar sense facturar:** CSV i JSON, sense impostos ni número de factura. La factura es fa a Akaunting.

## Value

Final de mes sense fulls de càlcul: què s'ha de facturar a cada client surt de les dades que ja hi ha, no canvia després
d'enviar-ho i es pot justificar sessió per sessió.

## Primary User Stories

1. Com a persona amb permís financer, el dia 1 obro «Tancament» de novembre i veig, per a Acme (societat Minerva, EUR),
   32 h a 60 €/h, 1.500 € del projecte de preu tancat i 120 € de llicències repercutibles.
2. Com a persona amb permís financer, veig que no puc tancar Acme perquè hi ha dues sessions per revisar; quan la Mia
   les revisa, el tanco i exporto el CSV per fer la factura a Akaunting.
3. Com a la Mia, intento allargar una sessió d'un mes tancat i l'app em diu que el període és tancat i a qui ho he de
   demanar.
4. Com a persona amb permís financer, quan la factura ja és feta, marco el tancament «enviat» amb el número de factura
   d'Akaunting.
5. Com a agent, preparo el tancament de novembre i el proposo; una persona l'aprova.

## Requirements

- R1 Per hores: sessions tancades i facturables del mes (data local d'inici), arrodonides a l'increment del projecte i
  valorades amb la tarifa del dia; sense tarifa, línia incompleta ([02](../plans/month-close/decisions/02-que-entra-al-tancament.md)).
- R2 Preu tancat: acordat, ja enviat i pendent a la vista; l'import del mes el posa una persona amb motiu
  ([02](../plans/month-close/decisions/02-que-entra-al-tancament.md)).
- R3 Costos directes amb marca «repercutible» (per defecte no); entren al seu mes, sense recàrrec
  ([02](../plans/month-close/decisions/02-que-entra-al-tancament.md)).
- R4 Un tancament per client × societat × moneda × mes ([02](../plans/month-close/decisions/02-que-entra-al-tancament.md)).
- R5 Tancar bloqueja el que hi ha dins (`409 period_locked`); impedeixen tancar les sessions per revisar, un
  temporitzador en marxa i la falta de tarifa; es pot tancar abans de final de mes
  ([03](../plans/month-close/decisions/03-tancar-i-reobrir-el-periode.md)).
- R6 Tanca i reobre qui té permís financer; reobrir amb motiu; tot auditat; els agents proposen tancar i no reobren
  ([03](../plans/month-close/decisions/03-tancar-i-reobrir-el-periode.md)).
- R7 Esborrany → tancat → enviat, amb referència i data externes opcionals; enviat es pot desfer, auditat
  ([04](../plans/month-close/decisions/04-facturat-i-exportacio.md)).
- R8 Exportació CSV (per concepte i projecte, i detall per tasca i sessió) i JSON per API; el client no en veu res
  ([04](../plans/month-close/decisions/04-facturat-i-exportacio.md)).
- R9 Pestanya «Tancament» a Economia; qui no té permís financer veu «Període tancat» sense imports; avisos de final de
  mes, de sessions per revisar i de propostes d'agent ([05](../plans/month-close/decisions/05-la-pantalla-del-tancament.md)).
- R10 Compleix A19: la pestanya, els diàlegs i el recorregut, també només amb el teclat.

## Constraints

- No és facturació: cap número de factura, impost, cobrament ni integració amb l'API d'Akaunting.
- Diners en decimal exacte; desconegut ≠ zero; canviar una tarifa no recalcula un tancament tancat.
- Imports només amb permís financer, a l'API, al CSV i als avisos. Res al portal.
- Cap dependència nova.

## Dependencies

- Economia operativa i tarifes (v0.3.0), projectes per hores (v0.5.0), propostes amb aprovació (v0.7.0).
