Scores: UI 9.3 · UX 8.8 · Claredat 9.2 · Llegibilitat 9.2 · Global 9.1

## Mantenir

- Les dues columnes iguals i la reserva de «Demà». Assentar la roda a la fila sencera més propera és un ajust raonable perquè evita retrocedir mitja fila després del gest. Mantindria els sostres d’escriptori i mòbil.
- La tasca feta surt del recompte pendent i conserva la casella per desfer. He executat en Chromium les proves de la ronda sobre completar, reobrir i reservar hores. També passen les de progrés, cancel·lació i tancament d’objectius.
- L’escala comuna de l’equip i les jornades individuals emmarcades permeten distingir una jornada curta d’una sobrecàrrega. Mantindria la xifra al costat de cada barra.

## Defectes (per impacte)

1. **Les confirmacions descarten text que la persona acaba d’escriure.** A «Completa…», el formulari recull «Com ha anat» però el gestor només conserva el proper pas. A «Tanca l’objectiu…», conserva el resultat i perd «Nota». Desa aquests textos al registre de mostra i fes-los consultables després de confirmar. Aplica el mateix criteri al motiu de cancel·lació.
2. **Quan s’esgoten les hores, «Programa» encara sembla disponible a les altres tasques.** El missatge es decideix fila per fila després d’intentar reservar. Calcula la disponibilitat compartida després de cada reserva i actualitza totes les files afectades. Ofereix «Planifica un altre dia» també a la vista, on ara només apareix el missatge sense sortida.
3. **Els accessos per sortir de la finestra de 14 dies porten al capdamunt.** Els enllaços dels peus de Tasques i Passos tenen com a destinació `#`. Es nota especialment després de baixar amb el mòbil. Connecta’ls a la llista completa corresponent de la mostra i comprova que tornar a «Avui» conserva el punt de lectura.
