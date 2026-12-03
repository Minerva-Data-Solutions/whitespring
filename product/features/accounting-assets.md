# Comptabilitat 4a: actius i amortitzacions

## Version

**v0.28.0** (CONFIRMAT pel propietari, 2026-12-03): la meitat d'actius de la fase 4 del mòdul de comptabilitat, que el
propietari demana abans de la tresoreria. Les nòmines i les tarifes de cost queden per a una fase posterior
([actius i nòmines](./accounting-assets-payroll.md)). La salut dels projectes passa a la v0.29.0.

## Plan

- Mapa: [accounting](../plans/accounting/map.md) · Forge: tiquets locals
- Spec: [specs/accounting-assets.md](../specs/accounting-assets.md)
- Recerca: [actius i amortitzacions a Andorra i Espanya](../plans/accounting/assets/17-actius-i-amortitzacions-a-andorra-i-espanya.md)
- Decisions: [actius, amortitzacions i nòmines](../plans/accounting/decisions/12-actius-amortitzacions-i-nomines.md) ·
  [detall de la fase d'actius](../plans/accounting/decisions/18-detall-de-la-fase-d-actius.md)

## Description

- **Actius des d'una despesa o a mà:** un portàtil, una cadira o una llicència es registra amb la seva categoria, el
  cost, la data de posada en funcionament i la vida útil. Des de la despesa, el servidor proposa el cost (base + impost
  no deduïble) i una factura pot donar diversos actius.
- **Quadre d'amortització lineal i informatiu**, mensual, calculat pel servidor en cèntims exactes, amb el primer i
  l'últim mes per dies (o sencers, si la societat ho prefereix).
- **Canvis cap endavant i baixa:** canviar la vida útil o el valor residual no toca el passat; la baixa (venda, rebuig,
  pèrdua, donació) calcula el resultat.
- **Per al gestor:** registre d'actius per any i quadre mensual, en CSV i JSON (també per MCP); al resum de despeses,
  les inversions apart i l'amortització del període.

## Value

El cost dels equips es reparteix en el temps en lloc de pesar tot el mes de la compra, i el gestor rep el registre
d'actius fet: sabem què tenim, qui ho té, quant val avui i quant n'amortitzem cada mes.

## Primary User Stories

1. Com a propietari, registro la factura de tres portàtils i, des de la despesa, en faig tres actius «Equips
   informàtics» assignats a tres persones; cadascun mostra la quota mensual i el valor net.
2. Com a comptable, entro els actius que ja teníem abans de Whitespring amb l'amortització acumulada a 31/12/2026.
3. Com a propietari, venc un portàtil vell: el dono de baixa amb l'import i la factura emesa, i en veig el resultat.
4. Com a comptable, a final d'any baixo el registre d'actius en CSV per al gestor i tanco el període.
5. Com a agent amb la marca, quan registro una factura d'un equip de 1.200 €, la converteixo en actiu per MCP.

## Requirements

- R1 Categories d'actiu compartides (material o intangible, vida per defecte, anys mínim i màxim opcionals), amb un
  joc inicial editable; avís, no error, fora de rang (preg. 7–8).
- R2 Actiu amb número d'inventari per societat, dates d'adquisició i de posada en funcionament, cost, valor residual,
  vida útil, persona assignada, número de sèrie, ubicació, notes i fitxers propis (preg. 9, 12, 19).
- R3 Convertir una despesa en un o més actius, amb el cost proposat i el límit del cost de la despesa; mai amb
  projecte ni sense tipus de canvi (preg. 2–4, 6).
- R4 Quadre mensual lineal calculat pel servidor, prorrata per dies o mes sencer per societat, arrodonit al cèntim i
  exacte al total (preg. 10–11, 13, 16).
- R5 Revisions de vida útil i valor residual cap endavant, amb motiu i auditoria (preg. 14).
- R6 Baixa amb tipus, import i factura opcionals i resultat; desfer-la; arxivar un error (preg. 17).
- R7 Actius anteriors amb amortització acumulada a una data de tall (preg. 18).
- R8 Període tancat de la societat també per als actius (preg. 15).
- R9 Resum de despeses amb inversions apart i amortització del període; llindar opcional per suggerir un actiu
  (preg. 5 i 13).
- R10 Marca «bé d'inversió» amb la data de fi de la regularització, sense calcular-la (preg. 20).
- R11 Registre d'actius per any i quadre mensual en CSV i JSON, també com a eines MCP (preg. 21).
- R12 Agents amb la marca, tot directe; l'assistent ho troba per text i demana confirmació per a la baixa i arxivar
  (preg. 22).
- R13 Cap avís nou; estat «amortitzat del tot» (preg. 23).
- R14 Compleix A19: pàgines, diàlegs i conversió al mòbil, també només amb el teclat (preg. 24).

## Constraints

- Només amb la marca de comptabilitat; cap ruta retorna contingut de projectes.
- Amortització informativa: ni taula legal al codi ni al seed, ni altres mètodes, ni deteriorament, ni revaloració, ni
  quadre fiscal apart, ni regularització de l'IVA calculada.
- Diners en decimal exacte; desconegut ≠ zero; un actiu és sempre a la moneda de la seva societat.
- Res s'esborra: els actius s'arxiven o es donen de baixa.

## Dependencies

- `accounting-expenses` v0.27.0 (despeses, cost i període tancat), `accounting-invoicing` v0.26.0 (societats, sèries,
  factures emeses) i v0.27.1 (exportacions com a eines MCP).
