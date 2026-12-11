# Redisseny visual: Projectes, Tasques, Avui, economia del projecte i Clients

## Version

**v0.38.0** (CONFIRMAT pel propietari, 2026-12-11), separada de l'oferta → projecte (v0.37.0) el mateix dia. Clients es
construeix l'últim, després de fusionar la v0.37.0, perquè fa servir l'«Oferta».

## Plan

- Mapa: [plans/visual-redesign/map.md](../plans/visual-redesign/map.md) (decisions 01–04 tancades, 2026-12-11). Forge: TBD.
- Maquetes validades: [vista-projectes](../design/vista-projectes/claude-final.html),
  [avui-columnes](../design/avui-columnes/claude-r6.html), [projecte-economia](../design/projecte-economia/claude-final.html),
  [clients](../design/clients/claude-final.html).
- Spec: [specs/visual-redesign.md](../specs/visual-redesign.md).

## Description

Quatre parts de l'app es tornen molt visuals i deixen fora el que no cal. El projecte té una sola pestanya
**Seguiment** amb un comptador d'hores (avís al 80 %, límit al 100 %), l'acumulat setmanal, qui hi ha posat hores i el
pressupost com a *hores × preu/hora = import*, amb el preu heretat de l'empresa o del client; el risc es redueix a
quatre senyals que s'entenen. Projectes té una **Línia de temps** (inici → entrega, amb l'avenç de tasques fetes a dins)
i Tasques una vista **Equip** (què li toca a cadascú, amb un revisor opcional). **Avui** passa a dues columnes (Tasques ·
Propers passos), objectius a tota l'amplada i la setmana i l'equip a baix. Els avisos es marquen com a llegits amb ✓ o
lliscant. Clients (Kanban, llista, propers passos i fitxa) tanca la versió.

## Value

Avui els projectes surten «en risc» sense estar-ho (pressupost per davant d'un avenç estimat, cost incomplet), el
pressupost s'escriu en tres pestanyes i no hi ha cap vista que digui d'un cop d'ull quins projectes van tard ni què fa
cadascú. Amb aquesta versió, una mirada a Projectes, a Tasques › Equip o al Seguiment d'un projecte respon «per on
anem?» sense calcular res de cap.

## Primary User Stories

1. Com a responsable d'un projecte, obro Seguiment i veig 31 h de 60 h (53 %), qui les ha posat i si passarem del
   pressupost; si canvio el pressupost, queda com a revisió amb motiu.
2. Com a admin, poso el preu per hora de l'empresa i el d'un client; els projectes nous l'hereten i els oberts no
   canvien.
3. Com a membre, a Projectes › Línia de temps veig quins projectes van per darrere d'avui i obro les seves tasques.
4. Com a admin, a Tasques › Equip veig què té per fer i en marxa cada persona, i què ha de revisar.
5. Com a agent, llegeixo el seguiment, la línia de temps i l'equip per API i proposo un canvi de pressupost.

## Requirements

- R1 Preu per hora de l'empresa i, opcional, per client, amb historial; el projecte l'hereta en crear-se i no es
  recalcula mai en silenci.
- R2 Pressupost = hores × preu/h (per hores) o import tancat + límit intern (preu tancat) o les condicions de la bossa;
  editable lliurement fins a la primera sessió, després revisions amb motiu; un pressupost idèntic no es desa.
- R3 Risc amb quatre senyals (hores vs pressupost 80/100 %, terminis, bloquejos i client, sense activitat 14 dies) i
  dos nivells visibles, «Avís» i «En risc», cadascun amb la seva acció i «Ho sé…» (data + nota opcional).
- R4 Pestanya Seguiment: comptador, acumulat setmanal, persones, pressupost, historial i sessions; calculat al servidor.
- R5 Projectes › Línia de temps (inici → entrega, avenç = fetes / total sense cancel·lades, mai hores) amb les tasques
  desplegables; Tasques › Equip per persona, amb el revisor opcional.
- R6 Avui: Tasques | Propers passos (vençudes → avui → 14 dies per dia), objectius a tota l'amplada, setmana | equip.
- R7 Avisos: ✓ per marcar-ne un com a llegit i lliscar a l'esquerra al mòbil (només l'app interna).
- R8 Clients: Kanban amb proper pas, llista, propers passos i fitxa amb pestanyes (després de la v0.37.0).
- R9 Tot per API, MCP i agents; imports i notes només amb permís d'economia.

## Constraints

- Permisos al servidor; imports, preus, motius de revisió i notes de «Ho sé…» només amb `canViewFinance`; res al portal.
- Desconegut ≠ zero (sense pressupost no hi ha percentatge; sense preu, import absent); diners en decimal exacte.
- Canviar una tarifa no recalcula projectes existents; les revisions de pressupost es conserven.
- Accessible (teclat, focus visible, 390 px, estats mai només per color); sense dependències noves.

## Dependencies

- Salut dels projectes (v0.30.0), Avui (v0.31.0), bossa d'hores (v0.18.0), preus dels projectes per hores (v0.17.0).
- Clients: l'«Oferta» de la v0.37.0 (offer-to-project).
