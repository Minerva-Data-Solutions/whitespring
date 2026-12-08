# Changelog — v0.35.0

Format: [Keep a Changelog](https://keepachangelog.com/). Estat: **construïda, pendent de publicar**.

## [0.35.0] — sense publicar

### Changed

- **Inici de comptabilitat** ([brief](../features/accounting-home-glance.md), [spec](../specs/accounting-home-glance.md)),
  a partir de l'inici d'Akaunting i amb l'estil de Whitespring:
  - A dalt, «Avui · 7 de desembre — Sigui quin sigui el període»: **Per cobrar** i **Per pagar** costat a costat, cada
    un amb el total pendent, una barra única (no vençut en sorra, vençut en coral ratllat, amb una osca si una part és
    massa petita per veure-la), «No vençut» i «Vençut ▾» amb imports i documents; «Vençut ▾» desplega els dies de
    retard (1–30, 31–60, 61–90, més de 90).
  - A sota, el **Flux de caixa**: entrades amunt, sortides avall i la «Variació de caixa» com a línia al mateix eix; a la
    dreta, «Totals del període: Entrades − Sortides = Variació». Substitueix els dos gràfics de la v0.29.0 (barres
    costat a costat i variació a part).
  - El commutador **Facturat | Cobrat i pagat** passa al costat de «Resultat del període», el primer bloc que canvia.
  - **Ingressos i despeses** (Facturat), al detall: en parelles des del zero, les despeses cap avall amb vora
    discontínua, i una nota quan un mes té més rectificatives que factures (ingressos negatius).
  - Gràfics: un mes triat amb el nom sencer sempre visible, «‹ ›» i un clic a tota la columna del mes; els seus valors
    en una frase o en tres valors amb nom, i una sola regió `polite` per al lector de pantalla; l'escala va del valor més
    baix al més alt amb el 0 marcat i és la de tot el període; sense tooltips; la línia en pissarra pròpia del tema.
  - Text gran: les targetes, les xifres del resultat, els totals i les files de l'activitat recent es reorganitzen per
    l'espai en unitats de text; el gràfic creix amb el text i mostra 12, 6 o 3 mesos segons l'amplada útil, amb el rang
    visible (i anunciat quan la finestra es mou). Sense desplaçament lateral a 320 px ni al 200 %.

### Added

- API: `cashTotals { in, out, net }` a `GET /api/v1/accounting/dashboard`, els totals de caixa del període (additiu).
