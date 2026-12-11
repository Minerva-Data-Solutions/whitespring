Scores: UI 9,1 · UX 8,2 · Claredat 8,6 · Llegibilitat 9,0 · Global 8,6

## Mantenir

- Al Kanban, el nom obre la fitxa i el pas urgent té una acció pròpia. És encertat reservar el clic del cos de la targeta: es pot seleccionar text sense perdre el tauler. Les columnes alineades i els dies amb etiqueta resolen dos problemes de la primera ronda.
- Conservar «Mou a», els noms accessibles i la navegació per etapes. En una comprovació nova a 390 px, «Perdut» ha quedat visible, a 44 px de l'esquerra i amb 330 px d'amplada. El valor antic «visible: false» del registre no reprodueix el resultat després d'estabilitzar el desplaçament.
- Conservar Comercial com a entrada, les dades de contacte etiquetades i la separació entre «Marca com a guanyada» i «Prepara el projecte». Les captures de Facturació separen els 120 € per vèncer dels 5.550 € vençuts.

## Defectes (per impacte)

1. **Es perd el resultat d'una conversa.** A la fitxa he completat un pas escrivint «Acord de seguiment». El pas ha desaparegut i el text que el formulari promet enviar a Activitat no hi ha arribat. La nota opcional de «Marca com a perdut» també es descarta. En confirmar, afegir al fil del client una entrada amb acció, autor, data i nota. Mostrar-la com a darrera activitat i conservar les anteriors sota «Mostra'n més».
2. **A 390 px es pot quedar un filtre aplicat i invisible.** Si es tria un servei a l'escriptori i s'estreny la finestra, el tauler continua filtrat, però desapareix el selector. «Més» només ofereix inactius i CSV. Posar el selector de servei dins «Més» al mòbil i mostrar el servei actiu amb una acció per treure'l. Recalcular també «Endarrerits» i «Sense proper pas» amb la cerca, el servei i «Els meus» aplicats: ara compten tota la cartera fins i tot quan la cerca no retorna cap client.
3. **«Ofertes obertes» té dos significats.** Després de guanyar una oferta, la fitxa encara la suma a «obertes» fins que tingui projecte. En tornar al Kanban, desapareix del recompte i del valor obert. Comptar només Idea i Enviada a totes dues vistes. Conservar la guanyada ben visible a Comercial sota «Pendent de preparar el projecte», amb l'acció que ja funciona.
4. **Propers passos pot posar dissabte a la setmana equivocada.** Amb avui fixat a divendres 11, un pas que es planifiqui per dissabte 12 cau a «Setmana vinent». Agrupar el cap de setmana a «Aquesta setmana», començar la setmana vinent dilluns 14 i ordenar cada grup per data i hora després de planificar.
5. **El retorn per teclat falla en cancel·lar una pèrdua de client.** «Mou a → Perdut» torna a dibuixar la vista abans de capturar el control que ha obert el diàleg. En cancel·lar, retornar el focus al botó «Mou a» del mateix client mitjançant el seu identificador. Comprovar tant Escape com «Cancel·la».
