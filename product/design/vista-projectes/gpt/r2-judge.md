**Visualment coherent, però encara no resol la lectura instantània de durada, progrés i torn.** Bon contrast aparent en clar i fosc; massa esforç per comparar projectes i detectar què necessita acció.

| Criteri | Nota |
|---|---:|
| UI | 7/10 |
| UX | 5/10 |
| Claredat | 6/10 |
| Llegibilitat | 7/10 |
| Global | **6/10** |

Defectes, per ordre d’impacte:

1. **Al mòbil, el cronograma perd el significat temporal.** Barres petites, sense mesos ni indicador d’avui identificable: mostren longitud, però costa situar-la. **Solució:** escala temporal comuna etiquetada i línia d’avui contínua; dates textuals sempre visibles. Mateix domini temporal per a totes les files.

2. **«De qui és el torn» no queda resolt.** Agrupar per persona identifica l’assignació, però no qui ha d’actuar ara. «En revisió» tampoc identifica qui revisa. **Solució:** mostrar responsable de l’acció següent quan difereixi de l’assignat: «Revisió pendent · Pau». Separar «Bloquejades» d’«En curs i en revisió».

3. **El progrés és explícit, però visualment insignificant.** Les ratlles de tasques fetes semblen separadors; al mòbil el recompte es trenca en tres línies. **Solució:** barra de 6–8 px i etiqueta compacta «4/5 fetes» sense salts. Mantenir «Tasques fetes»: aquest recompte no equival necessàriament al percentatge de projecte completat.

4. **El cronograma associa massa significats a la mateixa barra.** Durada, retard i pausa competeixen amb el progrés situat a la dreta. **Solució:** barra temporal neutra; estat textual al costat del projecte; progrés sempre en una columna clarament separada.

5. **La navegació és poc evident.** Els petits «›» enganxats als noms i als estats tenen poca presència. **Solució:** tota la fila activable, chevron separat a la dreta, ressaltat en passar-hi i focus visible. Al modal, cada tasca ha de tenir un destí inequívoc.

6. **La vista de tasques prioritza persones abans que urgència operativa.** Targetes llargues amaguen Aina i Pau sota el primer plec; costa comparar la feina actual de tot l’equip. **Solució:** resum compacte per persona amb feina actual i bloquejada; pendents desplegables amb recompte. Fetes plegades, com ara.

7. **El modal desaprofita espai abans del contingut.** La franja superior reservada a «Tanca» allunya el títol. **Solució:** títol i tancament a la mateixa fila; conservar client, estat i llista de tasques immediatament a sota.

**Encerts:** sense diners ni soroll ornamental; estats textuals, dates concretes, «Sense dates» i tasques fetes plegades. No hi veig estilització artificial gratuïta.

**No verificable amb captures:** contrast mesurat, navegació amb teclat, focus, Escape i retorn del focus en tancar el modal. Cal provar-ho també a 390 px i en tots dos temes.