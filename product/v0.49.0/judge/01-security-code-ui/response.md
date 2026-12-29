# Resposta al cas 01

Les 26 troballes s'han mirat al codi una per una. Totes eren certes; en dues la solució no és la que demanava l'informe.
Commit de les correccions: 94ae8ee.

| Troballa | Què s'ha fet |
|---|---|
| F1, F7, F9 | Canviar o esborrar la caixa diu quina és (`id` i `version`); si no és l'actual, `409 vault_changed`. Al navegador, clau i caixa canvien alhora |
| F2, F3 | En sortir, les altres pestanyes també tanquen notes, esborranys i diàlegs. Cada espera mira si la persona encara hi és |
| F4 | El text privat i el que s'envia són dos esborranys; el privat mai passa a l'altre |
| F5, F6 | Amagar l'arbre treu les cartes de tot arreu; l'autor d'una carta de projecte la perd si deixa de veure el projecte |
| F8 | L'avís no desa el nom del projecte |
| F10, F11 | Moure una carta diu d'on surt (`from`), i treure-la demana confirmació a l'assistent |
| F12, F13 | La carta del dia es tria amb un bloqueig per persona i no torna enrere; el repàs porta totes les de la setmana |
| F14, F15 | Pàgines per a les pendents, `GET /well-done/{id}` per als avisos, i continuació per data i id |
| F16 | **En part.** No es tornen a llegir si ja són obertes i fa menys de cinc minuts. Es continuen llegint totes de cop: són textos de 280 caràcters i cent notes pesen uns 50 kB. Si algú n'arriba a tenir milers, caldrà paginar |
| F17, F18 | Sense WebGL, una llista. Les tires de darrere es poden tocar on es veuen: es mira si el dibuix tapa aquell punt |
| F19, F20 | Identificadors propis i contingut abans d'obrir; el focus segueix el que apareix |
| F21 | La clau no es crea fins que es confirma que el codi s'ha desat. Un codi nou no anul·la l'anterior fins llavors |
| F22 | S'espera que l'emmagatzematge acabi de debò; si no pot esborrar la clau, esborra la base local sencera. **No s'avisa la persona** si també falla: queda al registre del navegador, i la clau sola no llegeix res sense la seva sessió |
| F23 | Esborrar una nota diu quina versió |
| F24, F25, F26 | Textos i documentació corregits; proves de navegador amb dues pestanyes i dues persones |

De passada: la fitxa d'una tasca a «Els pròxims dies» no arribava a 24 px d'alt (`today-member`, anterior a aquesta versió).
