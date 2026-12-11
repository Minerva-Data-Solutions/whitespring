**UI: 6/10 · UX: 4/10 · Claredat: 6/10 · Llegibilitat: 7/10 · Global: 5/10.**

L’estructura és adequada, però el recorregut de planificació encara és superficial. Verificat el CSS i els gestors d’interacció de `../gpt.html`.

Defectes, per impacte:

1. **«Programa» no completa la planificació.** Només demana hora i afegeix text; no permet escollir dia ni durada, no actualitza la cronologia i elimina el botó. **Correcció:** dia, inici i final; actualització visual del bloc i acció «Reprograma». Tot demostrable en memòria, sense integració de producció.

2. **La cronologia menteix a mòbil.** El CSS desplaça el segon bloc del 42% al 56% i eixampla durades per encabir text. **Correcció:** conservar posicions i amplades temporals entre dispositius; mostrar el detall amb toc o focus.

3. **L’alçada obligatòria s’incompleix a mòbil:** `.panel` passa de 520 a 535 px. **Correcció:** 520 px també a 390 px, mantenint cada columna completa seguida de l’altra. Vençudes i avui estan separats del futur, però `.pin` també pot desplaçar-se: cal comprovar l’estat amb moltes vençudes.

4. **Els estats perden coherència.** Completar un pas no actualitza el recompte; desmarcar una tasca sempre la torna a «Pendent». «Apunta» i «Nou bloc» són text inert. **Correcció:** recomptar, restaurar l’estat anterior i donar resposta interactiva a les accions del recorregut.

5. **El futur queda massa amagat.** A Tasques només es veuen demà i una capçalera tallada; el degradat del peu sembla un retall accidental. **Correcció:** identificar la zona amb «Properes dues setmanes» i un indicador visible de continuació, conservant vençudes i avui fixos.

6. **Massa uniformitat i controls petits.** Targetes, títols i files competeixen amb el mateix pes; controls de 26 px dificulten el tacte. **Correcció:** reduir el pes visual dels contenidors secundaris i ampliar les àrees tàctils a 44 px, conservant prioritat i controls.

**A conservar:** shell recognoscible, objectius en taula ampla, setmana i equip en paral·lel i ordre mòbil correcte. «Proposta de GPT 6.2 Astra», registre desplegable i canvi de tema són obligatoris i estan presents; no sobren.