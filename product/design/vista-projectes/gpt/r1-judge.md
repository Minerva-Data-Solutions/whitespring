**5/10 global.** Visualment coherent, però no resol la lectura instantània de durada, progrés i de qui és el torn. Sembla més acabat del que és funcionalment.

| Àmbit | Nota |
|---|---:|
| UI | 7/10 |
| UX | 4/10 |
| Claredat | 5/10 |
| Llegibilitat | 7/10 |
| Global | 5/10 |

**Defectes, per ordre d’impacte:**

1. **El progrés no es veu: s’ha de calcular.** Les barres mostren durada; «2 / 5» exigeix interpretació i queda lluny del projecte. **Correcció:** mantenir la barra temporal i afegir al costat del nom un indicador separat amb «2 de 5 tasques fetes». Mai omplir el cronograma d’una manera que confongui temps transcorregut amb feina completada.

2. **A 390 px desapareix la durada visual.** «Cronograma» continua seleccionat, però només hi ha dates escrites. **Correcció:** cada projecte ha de conservar una minilínia temporal amb escala comuna i dates llegibles. «Sense dates» explícit, sense barra inventada.

3. **«Ara» no explica de qui és el torn.** Agrupar per responsable no diferencia qui té assignada una tasca de qui ha d’actuar per desbloquejar-la. **Correcció:** mostrar «En curs», «Pendent» i «Bloquejada» amb text; a les bloquejades, «Espera: [persona o dependència]» quan es conegui. No atribuir el torn per deducció.

4. **La interacció és ambigua.** Noms sense aparença interactiva, chevrons minúsculs i tasques bloquejades que perden el chevron. **Correcció:** nom del projecte com a botó de detall; cada tasca com a enllaç consistent, també bloquejada. Focus visible i àrees tàctils d’almenys 44 px.

5. **La vista de tasques amaga justament els pendents.** En canvi, dedica espai a «Fetes» i a targetes amb molt buit. **Correcció:** mostrar les tasques en curs i les pròximes pendents; relegar les fetes a un desplegable secundari. Compactar les targetes segons contingut.

6. **El cronograma comunica poc sobre els terminis.** «Avui» només s’identifica al peu; les dates dins les barres són petites. **Correcció:** etiquetar la línia «Avui · 15 nov.» a la capçalera i augmentar els textos de dates. Mantenir «Endarrerit» escrit, com ara.

7. **El modal desaprofita jerarquia.** «Whitespring» és redundant i «Bloquejada» es repeteix a la mateixa fila. **Correcció:** començar pel títol del projecte, eliminar duplicacions i donar més presència a «Obre el projecte».

**A favor:** paleta continguda, sense ornamentació típica d’IA, estats textuals, cap dada econòmica i dates desconegudes reconegudes a escriptori. Clar i fosc mantenen una jerarquia semblant.

**No verificable amb captures:** teclat, ordre de focus, tancament i retorn de focus del modal, i contrast mesurat. No els donaria per aprovats.