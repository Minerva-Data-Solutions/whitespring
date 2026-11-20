## Question

Quan un projecte passa a una àrea on algunes persones ja no el veuen (una àrea tancada, o una àrea personal), què passa
amb les tasques assignades a aquestes persones, les seves hores i blocs, els participants, el client i el portal, les
automatitzacions i els vincles amb objectius? S'impedeix el canvi, s'avisa i es fa igualment, o es fa net (desassignar,
tancar el portal, pausar regles)? I en sentit contrari, quan un projecte personal passa a ser visible per a altres?

## Done means

Per a cada cosa afectada està decidit si bloqueja el canvi, s'avisa o es neteja, i què queda a l'auditoria.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (2026-11-20)

## Blocked by

- [Moure projectes entre espais en eines comparables](./01-moure-projectes-entre-espais-en-eines-comparables.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-20). «Qui perd l'accés» són les persones que veien el projecte i que, a l'àrea de destí,
ja no el veurien: no en són membres, ni l'àrea és visible per a tot l'equip, ni en són participants. Els participants
continuen sent-ho entre àrees d'empresa, i desapareixen en passar a una àrea personal (com ara).

**Bloquegen el canvi** (el diàleg i l'API diuen per què):
- algú que perdria l'accés té el **temporitzador en marxa** en una tasca del projecte; cal esperar que l'aturi;
- cap a la pròpia **àrea personal**: el **portal de client obert**, o **hores registrades per altres persones**. Primer
  cal tancar el portal. El client vinculat no impedeix res.

**Es fa net, i s'avisa abans:**
- les **tasques obertes** assignades a qui perd l'accés es **desassignen**;
- els seus **blocs planificats de dies que encara no han passat** s'esborren; els passats es queden;
- les **automatitzacions** del projecte creades per qui perd l'accés **es pausen** al moment, amb el motiu i l'avís de
  sempre; no s'esborren, i qui les vegi les pot reactivar;
- els vincles amb objectius d'empresa que ja no veu tot l'equip es treuen (com ara).

**Es queda:** les **hores registrades** de tothom (són historial; qui perd l'accés hi veu «sense accés», com ara) i el
client vinculat.

**Més visible** (de l'àrea personal, o d'una àrea tancada a una de més oberta): no es bloqueja res. El diàleg diu qui el
veurà de nou i es confirma, sense confirmació forta.

**Avisos:** qui perd tasques assignades rep un avís que el projecte ha canviat d'àrea i que ja no hi té accés, només amb
el nom del projecte, que ja coneixia. Mai diu a quina àrea ha anat.

**Auditoria:** el canvi queda registrat amb l'àrea d'origen i la de destí, i el que s'ha netejat (tasques
desassignades, blocs esborrats, regles pausades), sense noms de tasques.

