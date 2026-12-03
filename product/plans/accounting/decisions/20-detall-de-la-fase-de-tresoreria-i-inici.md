## Question

Amb la forma general ja decidida ([tresoreria, gràfics i exportacions](./13-tresoreria-grafics-i-exportacions.md)) i
la recerca de la [pàgina d'inici d'Akaunting](../assets/19-la-pagina-d-inici-d-akaunting.md) i de la
[biblioteca de gràfics al build](../assets/19-biblioteca-de-grafics-al-build.md), quin és el detall de la fase de
tresoreria que l'spec necessita: versió, navegació, què ensenya l'inici i com es calcula, comptes i moviments,
exportacions, agents i UI?

## Done means

Cada pregunta de la llista té resposta del propietari o una proposta marcada INICIAL, i l'spec `accounting-treasury`
es pot escriure sense tornar a obrir cap pregunta de producte.

## Type

grilling

## Status

closed

## Claimed by

Claude per encàrrec del propietari (xat, 2026-12-03: «escullis segons esculliria jo»)

## Blocked by

- [Biblioteca de gràfics al build i pàgina d'inici d'Akaunting](./19-biblioteca-de-grafics-i-inici-d-akaunting.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Encàrrec del propietari (xat, 2026-12-03)

CONFIRMAT: «l'apartat on es pugui veure un resum de tota la comptabilitat: ingressos, despeses, despeses per tipologia,
factures pendents de cobrar, etc... tot el que es veu a akaunting quan entres a la home»; «un apartat al sidebar que
sigui de "Comptabilitat" i a sota els tres o quatre menus principals (Home o algo així, factures, despeses i
configuració)», «fàcil de treballar i intuitiu». Les respostes de sota les ha pres Claude pensant com el propietari, que
ho ha delegat: són **INICIALS** fins que ell les miri.

## Preguntes (2026-12-03, cada una amb la resposta)

1. **Versió** → **v0.29.0 `accounting-treasury`**: inici de la comptabilitat, navegació nova, comptes de tresoreria i
   exportacions de vendes. La salut dels projectes passa a v0.30.0; les nòmines, després.
2. **Navegació** → al menú lateral, un grup nou «Comptabilitat» (només amb la marca), amb quatre entrades: **Inici**
   (`/accounting`), **Vendes** (`/accounting/sales`: Factures, Pressupostos i Catàleg), **Despeses**
   (`/accounting/expenses`: Despeses, Proveïdors, Recurrents i Actius) i **Configuració** (`/accounting/settings`). Les
   pestanyes de cada entrada es queden a l'adreça (`?tab=`). L'enllaç antic `/accounting?tab=…` porta a l'entrada que
   toca, també amb `clientId`. «Vendes» i no «Factures», perquè hi viuen també els pressupostos i el catàleg.
3. **Comptes a la navegació** → sense entrada pròpia: els saldos són a l'Inici, la fitxa d'un compte
   (`/accounting/accounts/{id}`) en té els moviments, i crear o editar comptes és a Configuració, on ja hi ha els
   comptes bancaris. Així queden les quatre entrades que demana el propietari.
4. **Què ensenya l'Inici** (com Akaunting, sense personalitzar per persona) → selector de societat, període i moneda; tres
   xifres (ingressos, despeses, resultat); per cobrar i per pagar (obert i vençut); flux de caixa per mes; ingressos i
   despeses per mes amb el resultat; despeses per categoria; ingressos per client; saldo de cada compte; últimes
   factures, últimes despeses i últims cobraments. Cada xifra porta a la llista filtrada que la explica.
5. **Període** → «Aquest any» per defecte; també aquest mes, aquest trimestre, el trimestre passat, els últims 12 mesos,
   l'any passat i un interval lliure (de mes a mes, com a molt 36 mesos). Els gràfics són per mes.
6. **Criteri** → commutador **Meritació | Caixa**, per defecte meritació, i es recorda per persona en aquest dispositiu.
   - Meritació: ingressos = base de les factures emeses per data de factura (menys les rectificatives, anul·lades fora);
     despeses = cost de les despeses registrades per data de document (sense la part convertida en actius) + amortització
     del període; resultat = ingressos − despeses.
   - Caixa: ingressos = cobraments per data de cobrament; despeses = despeses pagades per data de pagament (el carregat si
     n'hi ha, si no l'import a pagar) + ajustos negatius dels comptes; els ajustos positius sumen als ingressos; les
     transferències entre comptes no compten.
7. **Moneda** → un sol import per moneda, mai convertit. El selector ofereix les monedes amb moviment; per defecte la de
   la societat. Les despeses ja són a la moneda de la societat; les incompletes (sense canvi) no sumen i es compten
   apart, amb enllaç. Una factura en una altra moneda només surt amb aquella moneda triada.
8. **Per cobrar i per pagar** → foto d'avui, no del període: per cobrar = pendent de les factures emeses (obert i, a
   part, vençut, amb quantes són); per pagar = import a pagar de les despeses registrades sense pagar (obert i vençut per
   la data de venciment). Una despesa sense venciment és oberta, no vençuda. Com Akaunting, el vençut es desglossa per
   antiguitat: 1–30, 31–60, 61–90 i més de 90 dies.
9. **Comptes de tresoreria** → els comptes bancaris de la societat passen a ser comptes de tresoreria amb tipus
   **banc**, **caixa** o **targeta**; l'IBAN només és obligatori per a un banc; cada compte té un saldo inicial a una
   data (per defecte el dia que es crea, saldo 0). Els que ja existeixen passen a «banc» amb saldo inicial 0 a la data
   de creació.
10. **Moviments** → els d'un compte surten sols dels cobraments i de les despeses pagades que hi apunten; a mà, només
    **transferències** entre dos comptes de la mateixa societat i moneda i **ajustos** (comissions, aportacions,
    impostos pagats, correccions) amb un import amb signe i un concepte. Res abans de la data del saldo inicial compta;
    si n'hi ha, el compte ho diu. Un cobrament o una despesa pagada sense compte no mou cap saldo, i l'Inici diu quants
    n'hi ha.
11. **Saldo** → saldo inicial + moviments fins avui; la fitxa del compte el dona moviment a moviment (saldo corrent) i a
    qualsevol data. Mai negatiu prohibit: una targeta pot quedar en negatiu.
12. **Esborrar i període tancat** → una transferència o un ajust s'esborra (amb confirmació, auditat); els cobraments i
    les despeses es corregeixen a la seva fitxa. El període tancat de les despeses no aplica als moviments de tresoreria:
    no són el registre fiscal.
13. **Conciliació bancària i extractes** → fora d'aquesta fase (FUTUR, com ja deia el mapa).
14. **Exportacions** → registre de factures emeses (factures i rectificatives d'un període, amb base, impost per tipus,
    total i estat de cobrament), registre de cobraments d'un període i moviments d'un compte; CSV i JSON, per a
    qualsevol interval de dates (com a molt 366 dies), igual que el registre de despeses.
15. **Gràfics** → la biblioteca que surti de la recerca segons l'ordre CONFIRMAT (Unovis si `elkjs` no entra al
    bundle; si no, Chart.js; si no, SVG propi). Cada gràfic porta la seva taula de dades i un text que el resumeix.
16. **Agents** → l'Inici és una eina MCP de lectura (`accountingDashboard`), igual que els comptes, els moviments i les
    exportacions en JSON. Crear una transferència o un ajust és directe per als agents (no mou diners: anota un
    moviment), amb auditoria; esborrar-lo és `confirm: 'destructive'`. Crear o editar un compte continua sent
    d'administrador i persona.
17. **Permisos** → tot amb la marca de comptabilitat; `canViewFinance` no hi dona accés. Res al portal.
18. **Mòbil** → les xifres en columna, els gràfics a l'amplada de la pantalla sense scroll horitzontal i les taules de
    dades sota demanda; el grup del menú és dins el calaix com la resta.
19. **Nòmines** → no existeixen encara: l'Inici no en diu res fins que arribin.

## Answer

Les 19 respostes de dalt, INICIALS per encàrrec del propietari (2026-12-03). La 15 queda fixada per la recerca 19.
