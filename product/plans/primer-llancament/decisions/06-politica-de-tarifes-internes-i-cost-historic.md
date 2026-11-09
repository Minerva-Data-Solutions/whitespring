## Question

Com es fixa el cost d'una sessió: (a) es calcula sempre per la tarifa vigent a la data del treball (CostRate amb període de vigència), o (b) es desa la tarifa aplicada a cada sessió en tancar-la? Què fa l'operació explícita de recàlcul? I l'import acordat es registra net d'impostos, amb impostos, o tots dos?

## Done means

Política de cost confirmada (càlcul, traça, recàlcul explícit i auditoria) que satisfà A10 i A11, i semàntica de l'import acordat definida.

## Type

grilling

## Status

closed

## Claimed by

none

## Blocked by

- none

## Forge

- Gitea: TBD (sense repo)
- GitHub: TBD (sense repo)

## Answer

CONFIRMAT pel propietari (2026-11-09):

- **Períodes de vigència, sense snapshot.** Una tarifa (per persona o general) té `vigent des de`; no se sobreescriu mai. Canviar-la = crear un període nou des d'una data. El cost d'una sessió es calcula amb la tarifa vigent a la data de la sessió; corregir una sessió recalcula el seu cost amb la tarifa correcta.
- **Correcció retroactiva** (editar o crear un període que afecta sessions ja treballades) és una acció explícita, amb permís financer, motiu obligatori i auditoria, i la UI mostra abans quantes sessions i quin import canvien. Això satisfà A11.
- **Sense tarifa personal → tarifa general, etiquetada**: el resum mostra «X h valorades amb tarifa general». Sense personal ni general → cost **incomplet** (també per al fundador), mai 0.
- **Import acordat net d'impostos**, en un sol camp. Whitespring no calcula impostos; Akaunting continua sent qui en gestiona.

INICIAL (decidit aquí, ajustable):

- La data d'una sessió és la data local del seu inici a la zona horària de la instal·lació; una sessió que passa de mitjanit agafa la tarifa del dia d'inici.
- Una tarifa en moneda diferent de la del projecte no se suma: el cost queda incomplet amb el motiu indicat (no hi ha conversió al MVP).
- Els períodes d'una mateixa persona no es poden solapar (restricció de BD).
