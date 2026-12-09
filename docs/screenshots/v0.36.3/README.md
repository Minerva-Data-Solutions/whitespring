# Captures de la v0.36.3

Dades fictícies del seed e2e, amb moviment reduït, fetes amb Playwright (Chromium) a 390×844 (mòbil) i 1440×900
(escriptori). `before/` és la build de la v0.36.2 i `after/` la d'aquesta versió, totes dues sobre la mateixa base de
dades. Un «toc» és un `click` sense focus, que és el que fa Safari a l'iPhone.

| Què | Abans | Després |
|---|---|---|
| Toc a la campana al mòbil | `before/mobile-bell-tap.png`: la campana marca avisos i `aria-expanded="true"`, però el panell és `display: none` | `after/mobile-bell-tap.png` (i `-dark`): el full dels avisos, sota la capçalera i per sobre de la barra de pestanyes |
| Selector «No llegits primer» | (no existia) | `after/mobile-bell-unread-first.png` (i `-dark`), `after/desktop-bell-unread-first.png`: no llegits a dalt, «Ja llegits» a sota |
| Menú «Més» | `before/mobile-menu.png`: cap entrada d'avisos; la campana queda sota el vel | `after/mobile-menu.png`: «Avisos» amb el nombre de no llegits; `after/mobile-menu-avisos.png`: el menú tancat i el panell obert |
| Campana oberta a l'escriptori | `before/desktop-bell-open.png` | `after/desktop-bell-open.png` |
| Clicar fora i tornar a obrir (escriptori) | `before/desktop-bell-reopen.png`: un clic no l'obre (en calien dos) | `after/desktop-bell-reopen.png`: un clic l'obre |
