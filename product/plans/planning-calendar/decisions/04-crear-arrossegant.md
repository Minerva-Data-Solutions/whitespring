## Question

Com es crea un bloc arrossegant sobre una franja buida: què passa en deixar anar (triar la tasca en un selector ràpid al mateix lloc, un diàleg, o un bloc provisional), per a qui és el bloc (la persona que es mira), què es fa si se solapa o toca ocupació del calendari, i quina és l'alternativa de teclat i tàctil (WCAG 2.5.7)? El propietari parla de «bloc o esdeveniment»: cal un esdeveniment sense tasca o sempre és un bloc d'una tasca?

## Done means

Hi ha decidit el flux de crear arrossegant de principi a fi, què es pot crear (només blocs de tasca o també una altra cosa), i l'alternativa sense arrossegar.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-19)

## Blocked by

- [Biblioteca o graella pròpia](./02-biblioteca-o-graella-propia.md)
- [Vistes i què mostra](./03-vistes-i-que-mostra.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-19):

- **En deixar anar:** al costat del bloc provisional surt una finestreta amb un cercador de tasques i «Desa»; «Més
  opcions» obre el formulari complet, i Esc ho cancel·la sense crear res. Com a Google Calendar.
- **Sempre és un bloc d'una tasca.** No hi ha esdeveniments sense tasca. Si la tasca no existeix, des de la finestreta
  se'n pot crear una al moment (títol i projecte).
- **Solapaments:** si el bloc nou se solapa amb un altre bloc o amb l'ocupació del calendari connectat, es crea igual i
  un avís ho diu (com ara amb el formulari).
- **Sense arrossegar:**
  - un clic a una franja buida obre la mateixa finestreta, amb 1 h a partir d'aquella hora (WCAG 2.5.7);
  - amb el teclat, un cursor de franja: les fletxes recorren les franges, Maj+↓ allarga la selecció i Retorn obre la
    finestreta;
  - al tàctil, mantenir premut i arrossegar crea; un toc obre la finestreta.

INICIAL (proposta, ajustable):

- Trams de 15 minuts, com moure i redimensionar. Un arrossegament de menys de 15 minuts compta com un clic.
- El bloc és per a la persona que es mira (el selector de persona), amb els permisos de crear blocs d'ara.
- El cercador mostra primer les tasques obertes de la persona i després la resta que qui mira veu; amb el teclat:
  escriure, fletxes, Retorn desa. El focus torna al bloc creat (o, si es cancel·la, a la franja).
- Crear una tasca des de la finestreta la crea al projecte triat, assignada a la persona del bloc, i després crea el
  bloc; es fa en dues crides a l'API (crear tasca, crear bloc), cadascuna amb els seus permisos.
- El botó «Nou bloc» de la capçalera es queda: serveix per crear un bloc en un altre dia sense buscar-lo a la graella.
- El cursor de franja i les fletxes dels blocs no xoquen: el cursor només viu a les franges buides de la graella (una
  sola parada de Tab), i un bloc amb el focus manté les seves tecles d'ara.

