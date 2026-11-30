## Question

Qui crea, edita, arxiva i fa servir plantilles (admins, qualsevol intern, per àrea), on viuen a la UI (Projectes, Configuració), si una plantilla d'un projecte d'àrea privada o personal és visible per a altres, què es conserva quan un projecte prové d'una plantilla (enllaç, versió), auditoria i agents (proposar o crear).

## Done means

Està decidit qui gestiona les plantilles, on es veuen i què fan els agents.

## Type

grilling

## Status

closed

## Claimed by

none

## Blocked by

- [Què desa una plantilla](./02-que-desa-una-plantilla.md)

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

CONFIRMAT pel propietari (2026-11-30):
- **Qui:** qualsevol persona interna crea plantilles; les edita i les arxiva qui l'ha creada o un admin. Els imports
  (pressupost, preus, condicions) només amb permís financer.
- **Visibilitat:** una plantilla **neix privada** (només la veu qui l'ha creat); «Comparteix amb l'equip» la fa de tota
  l'empresa (auditat). Així res d'una àrea privada o personal surt sense voler.
- **On:** a **Projectes**: una pestanya «Plantilles», «Desa com a plantilla» al menú d'un projecte i el selector al
  formulari de nou projecte.
- **Agents i assistent:** poden **crear projectes des d'una plantilla i desar-ne de noves**, amb els seus permisos; els
  imports, via proposta com ara.

INICIAL (detall per a l'spec): el projecte guarda de quina plantilla prové, només com a informació (cap sincronització);
arxivar abans d'esborrar; deixar de compartir la pot fer qui la va crear o un admin (els projectes creats no canvien);
auditoria de crear, editar, compartir, arxivar i usar.

