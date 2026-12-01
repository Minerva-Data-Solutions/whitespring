## Question

Què és un pressupost, com es relaciona amb la proposta (el projecte plantejat), com passa a factura i què té a veure amb el tancament del mes i el portal?

## Done means

El pressupost té entitat, estats, revisions i camí cap a la factura (total i per fites), i queda clar on viu la proposta.

## Type

grilling

## Status

closed

## Claimed by

Claude amb el propietari (xat, 2026-12-01)

## Blocked by

- none

## Forge

- Gitea: TBD
- GitHub: TBD

## Answer

Respostes del propietari (xat, 2026-12-01), preguntes 9–13.

- **Entitat nova `quotes`** amb línies (CONFIRMAT), del client i, si es vol, vinculada a un projecte plantejat. Un
  plantejat pot tenir diversos pressupostos.
- **Estats:** esborrany → enviat → acceptat o rebutjat; «caducat» es deriva de la data de validesa. El número de la
  sèrie de pressupostos s'assigna en enviar-lo per primer cop (INICIAL).
- **Revisions** (CONFIRMAT): editar un pressupost enviat en crea una revisió nova amb el mateix número i conserva
  l'anterior, només de lectura.
- **Acceptar** el marca acceptat i, si està vinculat a un plantejat obert, ofereix guanyar-lo en el mateix pas
  (`winPlanned`, amb el net del pressupost com a import acordat).
- **La proposta** (CONFIRMAT: «només vull que estiguin vinculats»): continua sent la descripció Markdown del projecte
  plantejat, amb el document original adjunt si n'hi ha. El pressupost només s'hi vincula.
- **Facturació per fites** (CONFIRMAT que sigui amb fites; forma INICIAL): el pressupost pot portar un **pla de
  facturació**, una llista de fites amb etiqueta, percentatge o import i data prevista opcional, que ha de sumar el
  total. «Factura aquesta fita» crea un esborrany de factura amb una línia per cada impost del pressupost, pel
  percentatge de la fita i amb referència al pressupost. Sense pla, «Factura» copia totes les línies. El pressupost
  ensenya facturat i pendent (les rectificatives resten).
- **Tancament del mes** (CONFIRMAT): un tancament tancat genera l'esborrany de factura amb un clic; en emetre-la, el
  tancament queda «enviat» i enllaçat a la factura. Rectificar la factura no reobre el tancament (INICIAL).
- **Portal** (CONFIRMAT): el client no veu pressupostos ni factures al portal de moment. Rep el PDF per correu o per
  un enllaç.
- **Factures recurrents:** més endavant (pregunta 17).
