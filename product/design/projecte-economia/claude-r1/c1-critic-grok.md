Scores: UI 7.3 · UX 6.9 · Claredat 6.5 · Llegibilitat 8.1 · Global 6.9

He llegit la maqueta, les captures i el codi, i l'he oberta en un Chromium sense cap (1440 i 390, clar i fosc): fletxes del gràfic, «Ho sé», el preu de Configuració i els botons que no fan res.

## Mantenir

- Una sola pestanya Seguiment: la xifra gran («31 h de 60 h · 52 %»), la barra amb les dues marques (80 % i 100 %), el acumulat setmanal i qui hi ha posat hores. Les sessions, plegades. Això és la pantalla.
- El pressupost per hores com a tres caselles: hores × preu/hora = import, amb «heretat de Forn Sant Pere». En editar, l'import es recalcula i es veu la diferència («abans 3.300 € · +220 €») i el motiu es desa com a revisió. No ho desmuntis.
- «Ho sé» en un pas: tres dates, nota opcional, la frase «Torna a avisar abans si arriba al 100 %», i després la franja discontínua amb qui, fins quan i «Retira».
- Sense permís d'economia no hi ha cap import ni cap forat: el pressupost són només les hores, i «Resum econòmic» desapareix del menú. «Sense pressupost» no és 0 %.
- El gràfic de la bossa, mes a mes, amb el que sobra del mes anterior i el «+2 h» d'octubre. La carcassa (vora de tinta, DM Sans, píndoles de to, ombra només al que s'acciona). Al mòbil (390) no hi ha scroll horitzontal. El contrast del text secundari sobre la targeta és 5,9:1 en clar i 9,4:1 en fosc.

## Defectes (per impacte)

1. **El gràfic crida risc en un projecte que va bé, i «En risc» no està dibuixat.** A «Web i botiga» (52 %, píndola «Va bé») tot el que queda per sobre de 48 h és sorra i tot el que queda per sobre de 60 h és rosa, setmanes futures incloses. L'ull llegeix el color abans que la línia. En fosc la barra passa a lila (`--bar: var(--primary)`, #8f98bd) i la zona d'avís és un degradat sobre transparent: gairebé no es separa del paper. No hi ha cap cas amb les hores al 100 % o amb l'entrega passada i feina pendent: «En risc» només existeix dins la frase de la franja. **Fix:** al gràfic, dues ratlles (contínua al límit, discontínua a l'avís) i les etiquetes; cap rectangle de color fins que la línia hi entra, i llavors només el tros de línia que hi és. La barra pot tenir la zona 80–100, però en fosc ha de ser tinta clara, no el primari, i la sorra ha de llegir-se sobre #24211e. Afegeix dos casos: hores passades del límit (rosa només al tros de més) i entrega vençuda amb tasques obertes. Esborra «L'avís salta al 80 %; al 100 % passa a «En risc»».

2. **El preu tancat es llegeix com una tarifa que ningú cobra.** «2.400 € ÷ 40 h = 60 €/h» i a sota «l'empresa cobra 50 €/h». El que es factura és 2.400 €; les 40 h són el límit intern. La bossa repeteix la mateixa gramàtica amb punts volats (20 h · 900 € · 50 €/h) que no són una operació. **Fix:** al preu tancat, dues caselles sense ÷ ni =: «Import tancat 2.400 €» i «Límit intern 40 h». Treu «Equival a», «les hores que hi caben» i «surt sol». A la bossa, tres fets en fila, sense operador: hores al mes, quota, preu de les hores de més.

3. **Tres «Avís» i, un cop reconegut, la pàgina es contradiu.** Mesurat al cas b: la píndola, la franja i el comptador diuen «Avís». Després de «Desa», la capçalera passa a «Va bé», la franja diu «Reconegut… fins al 18 de des.» i el comptador segueix amb la píndola «Avís / queden 6 h». A la bossa la capçalera diu «Va bé» i el comptador «Avís», i una frase ho ha d'explicar («La bossa avisa aquí… no canvia l'estat»). **Fix:** una paraula d'estat per fet. La franja porta «Avís» i el fet («34 h de 40 h. Queden 6 h.»), sense la norma. El comptador només diu «queden 6 h», sense píndola. Si està reconegut, el comptador tampoc no porta píndola. La bossa no fa servir la paraula «Avís»: «queden 4 h 30 min» i la zona de la barra. Esborra la frase de la bossa.

4. **Falten els altres senyals, amb la mateixa franja d'una línia.** Bloqueig, sol·licitud sense resposta i sense activitat no hi són. Si no es dibuixen, tornaran a ser targetes. **Fix:** tres estats, mateix component, una línia i un verb: «Tasca «Logotip» bloquejada.» + «Obre la tasca»; «Sol·licitud de l'11 de des. sense resposta.» + «Obre la sol·licitud»; «Cap hora des del 28 de nov.» + «Obre l'última sessió». Si n'hi ha dos, el pitjor a la franja i el segon al final de la mateixa frase («i la fita «Material del curs» vençuda»).

5. **«Sense pressupost» és un formulari obert, i salta la revisió.** Al cas c ja hi ha 12 h 30 min de sessions. La decisió és: lliure fins a la primera sessió; després, cada canvi és una revisió amb motiu. El formulari ja és obert (el botó «Posa pressupost» i el formulari diuen el mateix) i no demana «Per què». La frase «les hores no compten per a l'estat» és un manual. **Fix:** píndola «Sense pressupost» i el botó; el formulari s'obre en clicar. Si ja hi ha sessions, motiu obligatori i «Desa la revisió 1». Treu el paràgraf.

6. **Controls que no fan el que diuen.** «Canvia el preu de les hores de més» i «Canvia des d'un mes» no canvien res. A Configuració, escriure 70 deixa el text i el botó en «52 €/h» (el valor està clavat al codi). «Va bé» apunta a `#health` i aquest id no existeix quan l'estat és bo. Dins «Canvia el pressupost», «Bossa d'hores» acaba en un avís de maqueta. El «canvia» del preu diu que canvia el preu i obre tota la revisió. **Fix:** treu els botons que no tenen pantalla. El requadre «Què passa en desar» i «Desa … €/h» han de fer servir el número escrit. «Va bé» no és un enllaç. El segment de la bossa no hi és fins que hi hagi els camps (hores al mes, quota, preu de més, des de quin mes). El «canvia» del costat del preu obre el mateix editor i es diu igual que el botó: «Canvia el pressupost».

7. **Les hores en marxa no són al número.** El temporitzador de dalt marca 0:42 en aquest projecte; la xifra gran diu 31 h; la ratlla de la barra fa 12 px a l'escriptori (1,2 % de 1.054 px) i al mòbil queda en uns 4 px. A la fila d'en Marc, «13 h 30 min» i «en marxa 42 min» no diuen si els 42 ja hi són. **Fix:** a la xifra gran, «31 h» i, al costat, «+ 42 min en marxa». Treu la ratlla i la llegenda «En marxa». A la fila, les 13 h 30 min són les tancades i la insígnia diu «en marxa», sense un segon minut.

8. **L'avís de tarifa heretada no és a la pantalla on es necessita, i a Configuració es diu dues vegades.** Cap projecte ensenya «el del client ara és X; aquest segueix a Y». A Preus per hora, el requadre permanent i el de «Què passa en desar» repeteixen el mateix invariant. **Fix:** treu el requadre de dalt. Sota el preu de l'empresa, una línia: «Els projectes nous sense preu de client. Els oberts no canvien.» Al projecte, només si la font s'ha mogut, una línia en gris a la casella del preu, sense franja.

9. **Informació que aquesta pantalla no necessita.** «Despeses directes del projecte: 89 €» és una tercera xifra al costat de l'operació; el marge i el cost intern ja viuen al Resum. «net» i «neta» no diuen nets de què. Al preu tancat, la línia «Preu tancat 2.400 € · 40 h de límit intern» repeteix la targeta de sota. **Fix:** treu les despeses d'aquesta targeta. Treu «net» i «neta». Al preu tancat, treu aquesta línia de sota la xifra gran; a per hores, deixa «1.705 € de 3.300 €» (això és el consumat, i la barra no ho diu).

10. **Les barres de persona es comparen amb qui més n'ha fet, no amb el límit.** La d'en Marc és plena amb 13 h 30 min d'un pressupost de 60 h. **Fix:** la barra arriba al 100 % quan aquella persona arriba al límit (o a les hores del mes, a la bossa). 13 h 30 min ha de ser una barra curta.

11. **Al mòbil, les etiquetes del llindar neixen dins el gràfic, a 12 px de les de l'eix.** A 390 px, «40 h · límit intern» (x 79–177) queda a 12 px de «40 h» de l'eix (acaba a x 67). No se solapen, però es llegeixen com una sola taca. **Fix:** les etiquetes del llindar, a la dreta de la ratlla, alineades a la vora; l'eix es queda a l'esquerra. «Avui» i «Entrega» només al marge de dalt.

12. **La pestanya «Salut dels projectes» promet una configuració que la decisió no té.** El 80 % i el 100 % no es configuren. **Fix:** treu aquesta pestanya de la maqueta.

## Preguntes per al propietari

Cap.
