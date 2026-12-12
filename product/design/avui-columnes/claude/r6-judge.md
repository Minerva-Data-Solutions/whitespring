SCORES: UI 7 · UX 6 · Clarity 7 · Readability 7 · Overall 6

La composició funciona. El problema és que obliga una persona amb pressa a descobrir què està amagat, què es pot desplaçar i de quin projecte és una tasca. La densitat està força resolta a escriptori; al mòbil encara es paga amb informació tallada i massa zones de desplaçament poc evidents.

**L’encàrrec del propietari no es compleix exactament.** Sí que es respecta l’ordre: dues llistes iguals, objectius a tota l’amplada i dos gràfics inferiors; al mòbil, tot apilat. Però plegar les vençudes substitueix la llista visible demanada per un resum. És una excepció explícita del dissenyador, no un compliment literal. Les captures tampoc acrediten el funcionament del desplaçament, la fixació dels grups ni l’accessibilitat descrita.

Defectes, per ordre d’impacte:

1. **Les vençudes desapareixen just el matí que més importen.** A les captures 7 i 8, cinc incidències queden reduïdes a un recompte i la data més antiga. No pots identificar cap tasca pendent sense intervenir. **Correcció:** si es manté l’excepció de plegar-les, cal confirmar-la amb el propietari. En desplegar-les, conserva visible «Avui» com a capçalera i ofereix un control inequívoc «Torna a les tasques d’avui». No venguis aquest comportament com a compliment exacte.

2. **La continuació de les llistes sembla un retall accidental.** A escriptori, el peu talla una tasca i un pas amb clients. A la dreta no hi ha cap indicador equivalent a «10 tasques més avall». **Correcció:** incorpora a totes dues llistes una vora de continuació clara i un control amb recompte: «↓ 10 tasques més» / «↓ 2 passos més». Ha de desplaçar la zona corresponent. El retall de text, tot sol, no és una indicació suficient.

3. **Al mòbil es perd el context necessari per triar una tasca.** «Vall Fosca · Estud…», «Fruites Serra · SEO i…» i «Intern · Administra…» competeixen amb el selector d’estat. La nota promet que el projecte baixarà de línia abans de desaparèixer; les captures no ho resolen. **Correcció:** posa client i projecte en una línia pròpia sota les dades i l’estat, amb amplada completa i possibilitat de dues línies.

4. **Els objectius no tenen una columna de progrés realment comparable.** «3 de 4», «1 / 3» i «4 de 7» barregen convencions; el booleà reparteix «Encara no» i «Fet» entre dues zones. **Correcció:** unifica els quantitatius com «3 de 4» i identifica la unitat quan no sigui evident. Al booleà, posa «Pendent» a progrés i «Marca com a fet» a l’acció.

5. **L’estat buit conserva un enorme contenidor sense feina.** La captura 6 compleix l’alçada fixa, però deixa els objectius fora del primer cop d’ull per mostrar aire. **Correcció:** proposa una excepció explícita: quan totes dues llistes siguin buides, mateixa alçada compacta per a totes dues. Sense aquesta autorització, és un cost de l’encàrrec, no un error d’implementació.

6. **El gràfic mòbil de l’equip acaba visualment massa comprimit.** Nom, barra i valor competeixen en tres columnes estretes. **Correcció:** nom i valor a la primera línia; barra a tota l’amplada a sota, mantenint una escala comuna.

**Estil:** no hi veig ornamentació d’IA innecessària dins de l’àmbit revisat. La paleta, els contorns i els estats textuals encaixen. No cal afegir-hi més decoració; cal fer visible la informació que ara queda amagada.