# Resposta al cas 02

De les 24 troballes, 23 s'han corregit i una (F10) no.

| Troballa | Què s'ha fet |
|---|---|
| F1, F2, F3, F15 | El que es confirma és el que hi havia a la pantalla en preguntar-ho: la caixa (`id` i `version`), la nota i la carta es guarden abans d'obrir la confirmació, i el servidor ho comprova |
| F4, F5, F7, F8 | Quan es tanca la sessió o entra algú, les altres pestanyes es tornen a carregar. A més, desar una caixa diu de qui és (`userId`) i el servidor la refusa si la sessió ja és d'una altra persona |
| F6 | Un navegador que es nega a obrir IndexedDB ja no atura la sortida |
| F9 | Primer es bloqueja la carta i després es mira qui la pot veure |
| F10 | **No es corregeix.** Vegeu a sota |
| F11 | Descartar és definitiu: ni l'enllaç de l'avís la troba, i l'avís s'esborra |
| F12 | Un codi nou torna a tancar la clau també amb la contrasenya d'ara |
| F13, F14, F17 | El diàleg obert mostra la nota tal com és ara; una llista demanada abans d'un canvi es torna a demanar; la clau que ja és a la memòria serveix encara que no es pugui desar |
| F16 | Una mirada d'ahir que arriba tard no gasta el torn de cap carta |
| F18 | Un punt de continuació que no es pot llegir respon igual que un que no existeix |
| F19–F23 | El codi o contrasenya antiga es tapa, amb una casella per veure'l; error propi per a les pendents; «no n'hi ha cap» només quan ja s'ha mirat tot; cap instrucció per girar un arbre que no hi és; hora exacta al nom de cada tira |
| F24 | Proves amb dues pestanyes de debò i confirmacions obertes. Els resultats van a `docs/verification.md` |

**F10 (guardar → penjar → tornar a guardar, i una petició vella que la penja).** La petició surt en el moment del clic, sense
cap confirmació al mig. Caldria que trigués més que els dos clics de l'altra pestanya de la mateixa persona. L'estat que va
veure és el mateix que hi ha, i es desfà amb un clic. Evitar-ho vol un comptador nou a la base de dades que, a més, s'hauria
d'amagar a l'autor perquè no en dedueixi res.
