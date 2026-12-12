Scores: UI 9.2 · UX 8.4 · Claredat 8.9 · Llegibilitat 9.2 · Global 8.7

## Mantenir

- La revisió conserva els 48 €/h del projecte fins que es tria explícitament una altra tarifa. La bossa conserva el preu dels mesos tancats.
- Les dues causes visibles tenen accions i reconeixements independents. Amb dues files, rebutjar el desplegable és raonable perquè permet obrir directament la tasca bloquejada.
- La xifra d’hores tancades, els minuts en marxa i el saldo ara quadren. L’excés s’expressa en hores i el gràfic de la bossa reserva el color per a les hores consumides.

## Defectes (per impacte)

1. **El motiu d’una revisió revela imports a qui no té permís d’economia.** Comprovat en Chromium a 390 px al cas D. Després de programar gener amb el motiu «Pactat a 65 €/h», aquest text continua visible a l’historial sense permís. La franja del canvi programat també inclou el motiu. Reservar el text lliure dels pressupostos i bosses a qui té permís d’economia, tant a la franja com a l’historial. La resta de l’equip pot consultar les hores, l’autor i la data.
2. **Una tarifa escrita com a «48.50» es converteix en 4.850 €/h.** El lector d’imports elimina tots els punts, mentre que el camp d’hores accepta punt o coma decimals. Acceptar «48.50» i «48,50» com a 48,50 €, validar els separadors de milers i mostrar un error abans de desar qualsevol format ambigu. Aplicar el mateix criteri a imports tancats, quotes i tarifes.
3. **Dues revisions del mateix gener poden semblar igualment programades.** Cada canvi futur rep l’etiqueta «Programada» a l’historial, encara que una revisió posterior per al mateix mes ja l’hagi substituït. Reservar «Programada» a la darrera versió d’aquell mes i marcar l’anterior «Substituïda». Conservar les dues amb autor i motiu.
