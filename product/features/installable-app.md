# App instal·lable (escriptori i mòbil)

## Version

**v0.25.0** (CONFIRMAT pel propietari, 2026-12-01). Va després de la v0.24.0; la salut dels projectes, que tenia aquest
número, passa a la v0.26.0.

## Plan

- Mapa: [installable-app](../plans/installable-app/map.md) · Forge: tiquets locals
- Spec: [specs/installable-app.md](../specs/installable-app.md) · Recerca:
  [01 plataformes](../plans/installable-app/assets/01-que-pot-fer-una-pwa-a-cada-plataforma.md),
  [02 service worker i manifest](../plans/installable-app/assets/02-service-worker-i-manifest-amb-nuxt.md),
  [03 Web Push](../plans/installable-app/assets/03-web-push-sense-serveis-externs.md),
  [04 widgets i natives](../plans/installable-app/assets/04-widgets-i-apps-natives.md)

## Description

- **S'instal·la des del navegador** a Mac, Windows, iPhone, iPad i Android, amb finestra, icona i nom propis de cada
  instal·lació. És la mateixa app web (PWA): un sol codi, cap botiga.
- **Sense connexió ho diu:** una pàgina pròpia en obrir l'app i una franja quan la xarxa cau amb l'app oberta. No desa
  cap dada al dispositiu.
- **Notificacions push opcionals** per a l'equip, amb les claus de la mateixa instal·lació i un interruptor per tipus
  d'avís.

## Value

Es pot treballar des de qualsevol lloc amb l'app a un toc, al mòbil i a l'escriptori, i assabentar-se del que demana
acció sense tenir-la oberta. Tot sense afegir pes: cap dependència nova i cap dada privada fora del servidor.

## Primary User Stories

1. Com a la Mia, afegeixo Whitespring a la pantalla d'inici de l'iPhone seguint els passos que m'explica l'app, i
   s'obre a «Avui» en una finestra pròpia amb la icona de l'empresa.
2. Com a la Bo, al Mac premo «Instal·la» i tinc l'app al Dock, amb dreceres a Avui, Tasques, Planificació i Temps.
3. Com a administradora, pujo la icona quadrada de l'empresa i un nom curt a Configuració, i les instal·lacions noves
   els porten.
4. Com a la Mia, activo les notificacions en aquest dispositiu i, quan un client comenta una tasca, m'arriba l'avís
   amb el nom de la tasca; el toco i s'obre.
5. Com a la Bo, al tren sense cobertura l'app em diu «Sense connexió» en lloc d'una pàgina en blanc, i es recupera
   sola quan torna la xarxa.

## Requirements

- R1 **Manifest per instal·lació**, servit pel servidor amb el nom, el nom curt, la icona i els colors de la
  configuració; una sola app per a tothom (`id` i `scope` `/`, `start_url` `/today`), públic i igual per a qui sigui
  ([01](../plans/installable-app/decisions/01-que-pot-fer-una-pwa-a-cada-plataforma.md),
  [08](../plans/installable-app/decisions/08-el-portal-de-client-tambe-s-instal-la.md)).
- R2 **Identitat:** la icona la puja l'administració (imatge quadrada); sense icona, la marca neutra de Whitespring;
  «nom curt» opcional; la finestra pren el to de la superfície de l'app; la mateixa icona fa de favicon
  ([07](../plans/installable-app/decisions/07-identitat-de-l-app-instal-lada.md)).
- R3 **Instal·lació explicada dins l'app:** botó «Instal·la» on el navegador el permet i passos escrits a iOS i a
  Safari de Mac; no es mostra si l'app ja corre instal·lada.
- R4 **Dreceres i insígnia:** dreceres de la icona a Avui, Tasques, Planificació i Temps; la insígnia mostra els avisos
  sense llegir on la plataforma ho admet.
- R5 **Sense connexió:** pàgina pròpia «Sense connexió» en obrir o navegar sense xarxa (service worker mínim) i, amb
  l'app oberta, una franja a dalt i recàrrega sola en tornar; cap dada al dispositiu, res de llegir ni d'escriure
  sense connexió ([05](../plans/installable-app/decisions/05-que-funciona-sense-connexio.md)).
- R6 **Avís de versió nova** amb un botó per recarregar; mai recarrega sola amb canvis sense desar.
- R7 **Rendiment mesurat:** el cost del service worker es mesura en un mòbil real; si obrir l'app és més de 100 ms més
  lent, el worker només es registra als dispositius amb el push activat
  ([05](../plans/installable-app/decisions/05-que-funciona-sense-connexio.md),
  [06](../plans/installable-app/decisions/06-notificacions-push.md)).
- R8 **Push opcional per a l'equip:** apagat sense claus VAPID; activació per dispositiu des de Configuració → Avisos;
  mateix titular que la campaneta (nom del recurs, mai el contingut); un interruptor per tipus, amb els que demanen
  acció activats d'entrada; llista de dispositius i notificació de prova
  ([06](../plans/installable-app/decisions/06-notificacions-push.md)).
- R9 **Tot per API:** icona, estat del push, dispositius i preferències a `/api/v1`, amb contracte i auditoria; compleix
  A19.

## Constraints

- **Cap dada privada al dispositiu:** el service worker només desa la pàgina «Sense connexió»; mai HTML, respostes de
  l'API ni fitxers del build.
- **Dependència externa opcional, acceptada pel propietari:** amb el push activat, els avisos passen xifrats pels
  servidors d'Apple, Google, Mozilla o Microsoft. Sense claus no surt cap petició i l'app funciona igual.
- **Sense dependències noves:** manifest, service worker i criptografia del push amb codi propi (`web-push` és MPL-2.0).
- **Res d'una empresa concreta al codi:** nom, icona i colors surten de la configuració.
- **El servidor mana en el temps:** sense xarxa no canvia res en local; el comptador pinta marques del servidor.
- L'`endpoint` d'una subscripció és una credencial: ni als logs ni a les respostes. Crides sortints només cap a una
  llista tancada d'amfitrions.

## Dependencies

- Avisos i preferències per persona (v0.5.0), configuració de marca, fitxers en volum privat, el planificador de
  tasques del servidor i `server/services/net.ts` (v0.8.2).
- `useUnsaved` de la v0.24.0 per a l'avís de versió nova.

## Fora d'aquesta versió

- Apps natives, botigues i widgets: es torna a mirar amb ús real unes quatre setmanes després
  ([09](../plans/installable-app/decisions/09-apps-natives-i-widgets-despres-de-la-pwa.md)).
- Push per als clients del portal ([backlog](../backlog.md), punt 12).
