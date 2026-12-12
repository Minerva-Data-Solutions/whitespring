**6/10. Té ordre visual, però encara exigeix massa interpretació per a una consulta de deu segons.** Veig incidències i responsables; no identifico prou ràpid quins projectes estan en curs, quant havien de durar ni de qui és realment el torn.

Defectes, per ordre d’impacte:

1. **El progrés sembla temps transcorregut.** Dins d’un Gantt, el final del tram ple es llegeix com una data. La línia d’avui reforça aquesta lectura. Necessitar «tram ple = tasques fetes» ja evidencia el problema.
   **Canvi exacte:** separa les dues representacions: barra temporal sense farciment per a inici–final previst i, al costat del nom, una barra de progrés independent amb «2/5 tasques fetes». Mantén avui només a la graella temporal.

2. **La durada prevista s’ha de calcular mentalment.** Els extrems sovint no mostren la data inicial; «26 oct» queda dins d’una barra retallada. Al mòbil hi ha intervals, però encara cal restar dates.
   **Canvi exacte:** mostra a cada projecte «26 oct – 4 des · 6 setmanes». Si l’inici queda fora de la finestra, indica continuació amb un extrem tallat explícit.

3. **Salut i estat estan barrejats.** «Va bé», «En risc» i «Fora de pla» no diuen si el projecte està en curs. «En espera» i «Esborrany» sí que són estats. Comparteixen posició i aparença com si fossin equivalents.
   **Canvi exacte:** obre per defecte els projectes «En curs». Separa «En espera» i «Esborranys» en grups plegables. Dins dels actius, mostra només incidències concretes: «Vençut», «1 bloquejada»; elimina «Va bé».

4. **«El seu torn» no explica el torn.** Apareix sobre tasques «En curs» i «En revisió». En aquesta última, no sabem si ha d’actuar Laia o si espera una altra persona. Les tasques preparades tampoc tenen una següent acció inequívoca.
   **Canvi exacte:** distingeix «Ara» i «Després» dins de cada persona. Reserva «Ara» per a la tasca que requereix la seva acció. En revisió, escriu «Revisa: Laia Puig» o «Espera revisió de: [nom]», segons correspongui.

5. **Els comptadors de tasques generen dubtes.** «20 Per fer», «5 En curs» i «2 Bloquejades» semblen categories excloents, però les bloquejades aparentment ja formen part de les 20. Les tasques «En revisió» no tenen resum propi.
   **Canvi exacte:** fes explícit el solapament: «20 per fer · 2 bloquejades» i «5 en curs o revisió». Mostra les bloquejades com a filtre d’incidències, no com un tercer total aparentment sumable.

6. **Al mòbil, veure l’equip exigeix recórrer totes les tasques de cada persona.** La primera persona ocupa gairebé tota la pantalla. No es pot captar què està fent cadascú en deu segons.
   **Canvi exacte:** mostra inicialment cada persona amb la seva tasca «Ara» i un botó «3 pendents». Desplega la resta en tocar-lo. Posa «Sense responsable · 2» abans de les persones.

7. **Els projectes amb dates incompletes encara suggereixen dates falses.** «Només venciment · 6 feb» té el diamant visualment a gener. «Inici 24 nov» també queda desplaçat respecte de la graella. «Sense dates» està ben expressat.
   **Canvi exacte:** ancora cada diamant a la data real i separa’n el text. Per als projectes sense final, mostra un marcador d’inici i «Sense data de fi», sense cap segment que sembli una durada.

8. **La paleta incompleix el criteri visual.** Botons i farciments foscos són lavanda; l’assistent utilitza espurnes. Hi ha massa colors semàntics competint: blau, verd, groc, turquesa i coral.
   **Canvi exacte:** substitueix lavanda per pissarra neutra i les espurnes per una bafarada. Unifica els estats ordinaris amb etiquetes neutres i paraules; reserva coral per a bloquejos i venciments.

9. **La graella pesa massa i el text útil queda petit.** Les línies verticals travessen també el farciment. Dates, clients i responsables tenen menys presència que els contorns.
   **Canvi exacte:** deixa divisions mensuals i setmanals molt discretes, darrere de les barres. Aplica contorns d’1,5 px als elements interactius; puja les metadades necessàries a 14 px amb més contrast.

10. **El desplegable repeteix informació i no prioritza l’acció.** Torna a mostrar «1 de 5 fetes», exposa primer una tasca acabada i dedica espai al botó d’obrir.
    **Canvi exacte:** ordena bloquejades, en curs/revisió i pendents; plega les acabades sota «1 feta». Elimina el recompte duplicat i fes del nom del projecte l’enllaç al detall.

UI: 6
UX: 6
Clarity: 5
Readability: 7
Overall: 6