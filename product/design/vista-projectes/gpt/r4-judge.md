**Veredicte: net i sobri, però massa feina de lectura per respondre «quant dura, com va i a qui li toca».**

| Àmbit | Nota |
|---|---:|
| UI | 7/10 |
| UX | 5/10 |
| Claredat | 6/10 |
| Llegibilitat | 7/10 |
| Global | **6/10** |

Defectes, per ordre d’impacte:

1. **Al mòbil, la durada deixa de ser immediata.** Barres primes i desconnectades d’una escala que desapareix en desplaçar-se. **Solució:** capçalera temporal fixa, guies mensuals contínues i barres de 16–20 px. Dates sempre visibles a cada projecte.

2. **«A qui li toca» no queda resolt.** Agrupar per persona mostra assignació, però no qui ha de desbloquejar una tasca o revisar-la. **Solució:** mostrar «Torn de: [persona]» en tasques bloquejades o en revisió, amb l’acció pendent. No confondre responsable amb següent actor.

3. **La feina pendent queda amagada massa aviat.** «Veure les altres» obliga a desplegar diverses targetes per entendre el conjunt. Les fetes ocupen atenció en una vista operativa. **Solució:** vista inicial amb bloquejades, en curs, en revisió i pendents visibles; fetes sota un únic control secundari.

4. **El progrés és correcte, però poc llegible d’un cop d’ull.** Les barres petites fan difícils de comparar 1/5 i 1/4. **Solució:** ampliar-les i escriure «2 de 5 tasques fetes». Mantenir aquesta mètrica explícita: no representa percentatge d’abast ni hores consumides.

5. **Els clics estan insinuats amb un `›` minúscul.** A més, la modal afegeix un pas abans d’arribar a la fitxa. **Solució:** nom del projecte com a enllaç directe; control separat «Tasques · 2/5» per obrir el resum. Files de tasca clicables senceres, amb hover i focus visibles.

6. **«Endarrerit» barreja situació temporal i estat.** Substitueix «Actiu», mentre altres files sí que mostren l’estat operatiu. **Solució:** «Actiu · Endarrerit»; conservar sempre el text, també en fosc.

7. **La modal desaprofita context útil.** Repeteix nom, client i estat, però no mostra la durada del projecte seleccionat. **Solució:** afegir una línia compacta amb dates i durada; mantenir tasques obertes primer i fetes plegades.

8. **Accessibilitat sense demostrar.** Les captures no acrediten teclat, focus, tancament amb Escape ni retorn del focus. **Solució:** verificar aquests recorreguts, focus atrapat a la modal i objectius tàctils de 44 px a 390 px.

**A conservar:** paleta continguda, absència d’estètica IA ornamental, estats textuals, «Sense dates» explícit, cap dada econòmica i coherència entre clar i fosc.