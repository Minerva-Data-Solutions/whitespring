# 01 — Requisits legals de factures i pressupostos a Andorra

> Recerca per al pla `accounting`, tiquet 01. Data: 2026-12-01. **No és assessorament legal ni fiscal**: és una lectura de les normes per dissenyar el producte, i el gestor del propietari ha de confirmar tots els punts marcats **UNVERIFIED** abans de fer-ne dependre res.
>
> Fonts primàries llegides senceres o per articles: el Reglament que regula les obligacions de facturació (Decret 296/2024), la Llei 11/2012 de l'IGI i el seu Reglament, la Llei 21/2014 de bases de l'ordenament tributari, el Reglament d'aplicació dels tributs, la Llei 95/2010 de l'impost sobre societats i el seu Reglament, la Llei 30/2007 de la comptabilitat dels empresaris, la Llei 6/2024 de la llengua i la Llei 13/2013 de protecció del consumidor. Per a Espanya i la UE, la Llei 37/1992 de l'IVA (BOE) i la Directiva 2006/112/CE (EUR-Lex, text consolidat a 01-01-2025).
>
> Límits de les fonts: `bopa.ad` és una aplicació JavaScript i **no s'ha pogut llegir de manera automàtica**, de manera que els textos andorrans surten del [Portal jurídic del Principat d'Andorra](https://www.portaljuridicandorra.ad/) (portal del BOPA, fruit d'un conveni entre el Govern i el Consell General), on els textos refosos són «sense caràcter oficial»: el text oficial és el del BOPA. `impostos.ad` redirigeix a `govern.ad`, i les pàgines de normativa de `govern.ad` no s'han pogut llegir (massa llargues, tallades al menú). El Decret 296/2024 s'ha llegit sencer a la còpia en PDF de la Cambra de Comerç (hi consta «BOPA núm. 84, 31.07.2024»), perquè la pàgina del portal es talla a les disposicions transitòries. Les guies de proveïdors (Sovos, B2Brouter) només s'han fet servir per a la pregunta de la factura electrònica i es marquen **(secundària)**.

## Resum

- **Norma clau:** el Reglament que regula les obligacions de facturació, aprovat pel **Decret 296/2024, del 24-7-2024** (deroga els de 2013 i 2019). El Decret 459/2025 només n'ha canviat la disposició final (calendari de la factura electrònica per als comuns). Tres documents possibles: factura completa, factura simplificada i tiquet (art. 2).
- **A un client empresa sempre factura completa** (art. 4.a), i també si l'operació no es localitza a Andorra (art. 4.d). Contingut obligatori (art. 7.1): número i sèrie, data d'emissió, data de l'operació si cau en un altre període de liquidació, nom o raó social i domicili d'emissor i destinatari, **NRT** (o número d'identificació del país de residència) de tots dos, descripció, base de tributació, tipus, quota d'IGI, import total i, si no merita IGI, **el precepte que empara la no tributació**.
- **Tipus d'IGI vigents** (Llei 11/2012, arts. 57 a 60 ter): general **4,5%**, reduït **1%**, superreduït **0%**, especial **2,5%**, específic **3,5%** (un sol cas immobiliari) i incrementat **9,5%** (serveis bancaris i financers). El programari i la consultoria van al **4,5%**: no surten a cap llista de tipus especials.
- **Numeració consecutiva dins de cada sèrie** (art. 7.1.a). Sèrie pròpia obligatòria per a les **rectificatives** i per a les factures expedides per tercers. El Reglament no diu res de reiniciar cada any ni de què passa amb els salts.
- **Una factura emesa no es corregeix editant-la:** cal una **factura rectificativa**, que és una factura nova que identifica la rectificada (art. 13), tan aviat com es conegui l'error i dins dels tres anys des de la meritació.
- **Termini d'emissió:** en el moment de l'operació. Si el destinatari és empresari o professional, **abans del dia 20 del mes següent** (art. 14.1).
- **Conservació:** el termini de prescripció tributària, **3 anys** (Llei 21/2014, art. 54), però la Llei 30/2007 de comptabilitat obliga a guardar documents i justificants **6 anys** des de l'últim tancament anual (art. 7). A la pràctica, 6 anys.
- **Factura electrònica:** **voluntària** entre privats i condicionada al consentiment del destinatari (art. 16). Només és obligatòria per facturar al Govern (art. 22.1) i, progressivament, a la resta del sector públic. No hi ha cap obligació de programari de facturació certificat al Reglament.
- **Serveis a una empresa de fora d'Andorra** (Espanya, UE o tercer país, la Llei no distingeix): **no es localitzen a Andorra** (Llei 11/2012, art. 43.1.a, a contrario), no porten IGI, i la factura ha de ser completa i citar el precepte. El client espanyol autoliquida l'IVA per inversió del subjecte passiu (Llei 37/1992, arts. 69.Uno.1.º i 84.Uno.2.º.a).
- **Moneda i llengua:** qualsevol moneda (art. 10.1), però la comptabilitat és en euros (Llei 30/2007, art. 6). Les factures **i els pressupostos** s'han de redactar **en català** (Reglament de facturació, art. 10.2, i Llei 6/2024, art. 23.4).
- **Pressupostos:** cap contingut obligatori a la normativa fiscal. Només la llengua (català) i, amb consumidors, que el pressupost vincula l'empresari (Llei 13/2013, art. 31.1).
- **Amortització:** taula oficial a l'annex I de la Llei 95/2010. Equip informàtic entre 2 i 5 anys, mobiliari entre 4 i 6, elements de transport entre 5 i 8. Aplicacions informàtiques: màxim una cinquena part per any (Reglament de l'IS, art. 16.8).

## 1. Contingut obligatori d'una factura

Obligació general: tot empresari o professional ha d'expedir i lliurar factura o document substitutiu de totes les operacions i conservar-ne còpia, **també si no arriba al llindar de 40.000 euros** de l'article 5.4 de la Llei de l'IGI ([Reglament de facturació](https://www.portaljuridicandorra.ad/R20240724A), art. 1). La Llei 11/2012 ho recull als arts. 55.2 (el trasllat de l'impost es fa per factura, amb la quota separada de la base i el tipus indicat) i 76.1.c ([Llei 11/2012](https://www.portaljuridicandorra.ad/L2012011)).

**Quan cal factura completa** (art. 4): si el destinatari és empresari o professional, si el destinatari la demana, si l'operació és una exempció dels arts. 14 a 17 de la Llei de l'IGI (exportacions i assimilades) o si no es localitza a Andorra pels arts. 42 a 44. A la resta de casos n'hi ha prou amb una factura simplificada (art. 3).

**Contingut de la factura completa** (art. 7.1):

| Lletra | Dada |
|---|---|
| a | Número i, si escau, sèrie |
| b | Data d'emissió |
| c | Data de l'operació, si es merita en un període de liquidació diferent del de la data d'emissió |
| d | Nom i cognoms o raó o denominació social **completa** de l'emissor i del destinatari |
| e | Domicili de l'emissor i del destinatari (i el lloc fix de negoci afectat, si en tenen diversos i és rellevant per a la tributació) |
| f | **NRT** assignat per l'Administració andorrana o, si escau, el número d'identificació assignat pel país de residència, **de l'emissor i del destinatari** |
| g | Descripció de l'operació |
| h | Base de tributació, tipus de gravamen, quota d'IGI repercutida i import total |
| i | Si l'operació no merita IGI, **indicació del precepte que empara la no tributació** |

- **Desglossament obligatori de la base** (art. 7.3) quan una mateixa factura barreja operacions exemptes o no subjectes amb d'altres que sí que tributen, operacions localitzades fora d'Andorra amb d'altres de dins, o tipus diferents.
- **Còpies en paper:** han de dir que són còpies (art. 7.2). Un duplicat en paper només es pot fer si hi ha diversos destinataris o si s'ha perdut l'original, i ha de dir «Duplicat» (art. 12).
- El Reglament de l'IGI repeteix la mateixa llista a l'art. 37.5 ([Reglament de l'IGI](https://www.portaljuridicandorra.ad/R20140702A)).

**NRT.** Tothom que tingui relacions amb transcendència tributària n'ha de tenir un (Llei 21/2014, disposició addicional tercera, i [Reglament d'aplicació dels tributs](https://www.portaljuridicandorra.ad/R20150211G), art. 13) i l'ha d'incloure a tots els documents amb transcendència tributària que expedeixi (art. 20). Composició:

- Persones físiques residents: el número d'identificació administrativa (NIA) precedit de la lletra **«F»** (art. 14).
- Persones físiques no residents censades: el NIA precedit de la lletra **«E»** (art. 15.1).
- Persones jurídiques i entitats: un número que inclou informació sobre la forma jurídica (o el caràcter d'entitat estrangera o d'establiment permanent) i **un caràcter de verificació** (art. 16.1). El Reglament no en publica el patró. El format habitual «lletra, sis dígits, lletra» (per exemple `L-123456-X`) i el significat de cada lletra inicial són **UNVERIFIED**.
- No fer servir ni comunicar l'NRT és una infracció simple amb multa fixa de 1.500 euros (Llei 21/2014, arts. 127 i 128).

**Altres mencions.** No s'ha trobat cap norma que obligui a posar a la factura el número d'inscripció al Registre de Societats: la cerca per paraules a la [Llei 20/2007](https://www.portaljuridicandorra.ad/L2007020) no en dona cap. **UNVERIFIED** que no n'hi hagi en una altra norma.

**Sancions.** Incomplir les obligacions de facturació és una infracció simple: multa del 2% de l'import de les operacions afectades o, si no es pot conèixer, 200 euros per operació sense factura i 100 euros si la factura s'ha emès de manera incorrecta ([Llei 21/2014](https://www.portaljuridicandorra.ad/L2014021), arts. 127 i 128).

## 2. Tipus d'IGI i exempcions

Text consolidat de la [Llei 11/2012](https://www.portaljuridicandorra.ad/L2012011), amb modificacions anotades fins a la Llei 10/2025:

| Tipus | % | Article | A què s'aplica |
|---|---|---|---|
| General | 4,5% | 57 | Tot el que no tingui un altre tipus previst expressament |
| Reduït | 1% | 58 | Aliments i begudes no alcohòliques, aigua, llibres, diaris i revistes, productes d'higiene menstrual i bolquers |
| Superreduït | 0% | 59 | Sanitat i assistència social en els termes de l'article, educació, lloguer d'habitatge, medicaments reemborsables, certes activitats culturals d'entitats públiques o sense lucre, entre d'altres |
| Especial | 2,5% | 60 bis | Transport de persones (excepte per cable), activitats culturals de privats, objectes d'art, de col·lecció o d'antiguitat |
| Específic | 3,5% | 60 ter | Adquisició d'immobles destinats a lloguer residencial permanent per no empresaris |
| Incrementat | 9,5% | 60 | Serveis bancaris i financers |

- **Programari, consultoria, anàlisi de dades, manteniment, formació a empreses:** tipus general del 4,5%. No apareixen a cap dels articles 58 a 60 ter. La formació només va al 0% si la fa una entitat autoritzada per a l'ensenyament (art. 59.4).
- **Exempcions:** l'IGI no té una llista d'exempcions interiors com l'IVA. El que en altres països és exempt aquí va al 0% (art. 59) o és **no subjecte** (art. 6: transmissió d'una unitat econòmica, mostres gratuïtes, serveis en règim de dependència laboral, transmissió d'accions, activitat asseguradora, entre d'altres). Les exempcions pròpiament dites són les d'exportació i assimilades (arts. 14 a 17) i les d'importació (arts. 18 a 41).
- **Llindar de 40.000 euros** (art. 5.4): qui no supera aquesta xifra anual de lliuraments i serveis no és empresari o professional a efectes de l'IGI, llevat que hi opti expressament. Continua obligat a facturar (Reglament de facturació, art. 1).
- **Règim especial simplificat** (arts. 74 i 75): voluntari fins a 100.000 euros anuals. La quota suportada s'estima en un 3% dels ingressos en activitats comercials i un 1,5% a la resta.
- **Meritació** (art. 45): en els serveis, quan es presten. En les operacions de tracte successiu, quan és exigible cada part del preu. Els **pagaments a compte** meriten l'impost en el moment del cobrament, per l'import cobrat (art. 45.2), i també s'han de facturar (Reglament de facturació, art. 3).
- **Suplerts:** queden fora de la base si són sumes pagades en nom i per compte del client, amb factura a nom del client i per mandat exprés (Reglament de l'IGI, art. 13).
- **Períodes de liquidació** (art. 78.1): semestral si la xifra de negocis de l'any anterior és inferior a 250.000 euros, trimestral si és inferior a 3.600.000 euros i mensual per sobre.

## 3. Numeració i terminis

- **Consecutiva dins de cada sèrie** (Reglament de facturació, art. 7.1.a, i Reglament de l'IGI, art. 37.9).
- **Sèries separades:** es permeten «quan hi hagi raons que ho justifiquin», per exemple diversos establiments o operacions de naturalesa diferent. Són **obligatòries** per a les factures expedides per tercers (una sèrie per tercer) i per a les **rectificatives** (art. 7.1.a.1 i a.2). Qui en un mateix any natural emet factures simplificades i completes ha de tenir-les en sèries diferents (art. 8.1.a.3), i el mateix amb tiquets i factures (art. 9.1.a).
- **Per any i salts:** el Reglament no diu si la numeració es reinicia cada any ni com es tracta un salt. Reiniciar per any amb l'any dins de la sèrie és la pràctica habitual, però és **UNVERIFIED** com a regla.
- **Quan s'assigna el número:** el Reglament no ho diu de manera expressa. El número és una dada de la factura expedida, i la numeració consecutiva només es pot garantir si s'assigna en emetre-la, no en crear l'esborrany (inferència).
- **Termini** (art. 14): en el moment de fer l'operació. Si el destinatari és empresari o professional, abans del dia 20 del mes següent. L'operació s'entén feta a la data de meritació de l'IGI (art. 14.2).
- **Factura recapitulativa** (arts. 11 i 14.3): diverses operacions del mateix mes natural per a un mateix destinatari. S'ha d'expedir com a màxim l'últim dia del mes o, si el destinatari és empresari, abans del dia 20 del mes següent.
- **Facturació per part del client o d'un tercer** (art. 6): calen un acord previ, un procediment d'acceptació de cada factura i una sèrie pròpia.
- **Llibres registre** ([Reglament de l'IGI](https://www.portaljuridicandorra.ad/R20140702A), arts. 26 a 29): llibre de factures emeses (número, data, nom i NRT del destinatari, base, tipus, quota, una línia per tipus) i llibre de factures rebudes (número, data, nom i NRT del proveïdor, base, tipus, quota). Es poden portar en format electrònic. Les rectificatives també s'hi anoten (art. 27.5).

## 4. Rectificació, factura simplificada i tiquet

**Factura rectificativa** (Reglament de facturació, art. 13; Llei 11/2012, arts. 49 i 56; Reglament de l'IGI, art. 14):

- **Quan és obligatòria:** si la factura original no compleix els requisits de contingut (art. 13.1), si la quota s'ha calculat malament o si es modifica la base per descomptes posteriors, operacions que queden sense efecte, alteració del preu o crèdits incobrables (art. 13.2 i Llei, art. 49).
- **Com es fa:** amb **una factura nova** que identifica la factura rectificada. Una sola rectificativa pot corregir diverses factures si les identifica totes. Per a descomptes per volum n'hi ha prou amb indicar el període (art. 13.4).
- **Contingut:** el mateix d'una factura. La base, el tipus, la quota i el total han d'expressar **la rectificació efectuada, amb el signe que tingui** (art. 13.5). És a dir, imports per diferència, que poden ser negatius.
- **Termini:** tan aviat com es coneguin les circumstàncies i sempre que no hagin passat **tres anys** des de la meritació o des de les circumstàncies de l'art. 49 (art. 13.3 i Llei, art. 56.1).
- **Sèrie pròpia** (art. 7.1.a.2).
- **Substituir una simplificada per una completa** no és una rectificació (art. 13.6).
- **Efecte per al client:** només pot ajustar la seva deducció quan rep el document rectificatiu (Reglament de l'IGI, art. 14, i Llei, art. 65.2).

**Es pot editar o esborrar una factura emesa?** Cap article diu literalment «no es pot esborrar», però tot el sistema ho exclou: la correcció es fa «mitjançant l'emissió d'una nova factura» (art. 13.4), la numeració és consecutiva (art. 7.1.a), s'ha de garantir «la integritat del contingut» des de l'expedició i durant tot el període de conservació (art. 15.1), els documents s'han de conservar «amb el seu contingut original» (art. 18.2) i els documents comptables es porten «sense espais en blanc ni interpolacions», amb els errors salvats a continuació (Llei 30/2007, art. 4). Conclusió per al producte: una factura emesa és immutable i una anul·lació és una rectificativa pel total en negatiu.

**Factura simplificada** (art. 8): número i sèrie, data, nom o raó social i domicili de l'emissor, NRT de l'emissor, descripció, tipus aplicat **o la menció «IGI inclòs»**, i import total. No identifica el destinatari.

**Tiquet** (arts. 5 i 9): només el pot fer servir qui no superi **40.000 euros anuals** de lliuraments i serveis. Porta número i sèrie, data, nom de l'emissor, NRT, tipus o «IGI inclòs» o «IGI no aplicable», i import total.

Per a Whitespring, que factura a empreses, el document rellevant és la factura completa. La simplificada i el tiquet importen sobretot com a **justificants de despesa rebuts** (secció 7).

## 5. Conservació i factura electrònica

- **Què es conserva** (Reglament de facturació, art. 18.1): les factures rebudes, les còpies de les emeses, el document duaner de les importacions i les escriptures notarials que documentin operacions.
- **Quant de temps:** «durant el termini que preveu la Llei de bases de l'ordenament tributari» (art. 18.1) i durant el termini de prescripció de l'impost (Llei 11/2012, art. 77.1). La prescripció és de **3 anys** (Llei 21/2014, art. 54.1), ampliable com a màxim un any si s'interromp (art. 54.5), i de **6 anys** per comprovar bases negatives i deduccions pendents (art. 54.6). A part, la Llei 30/2007 obliga a guardar «tots els documents comptables i la correspondència, documentació i justificants» durant **6 anys** des de l'últim tancament anual ([Llei 30/2007](https://www.portaljuridicandorra.ad/L2007030), art. 7), i la Llei 21/2014 hi remet per a la documentació comptable (art. 77.4). Quin termini mana per a cada document és **UNVERIFIED**. El prudent són 6 anys complets després del tancament.
- **Format:** paper o electrònic, sempre que es garanteixin l'autenticitat de l'origen, la integritat del contingut i la llegibilitat durant tot el període (art. 15.1). Es poden garantir amb «els controls de gestió usuals» que creïn «una pista d'auditoria fiable» entre la factura i el servei (art. 15.3 i 17.1). La signatura o el segell electrònic qualificats donen presumpció legal, però no són obligatoris (art. 17.2).
- **Conservació electrònica** (art. 19): s'ha de poder llegir en el format original, amb accés en línia, cerca selectiva, còpia o descàrrega i impressió per part del ministeri. Un tercer la pot fer en nom de l'empresa. **Fora d'Andorra** només és vàlida amb mitjans electrònics que garanteixin l'accés en línia del ministeri (art. 20.2).
- **Factura electrònica** (art. 16): és la factura emesa, transmesa i rebuda en un **format electrònic estructurat**. Expedir-la és **voluntari** i cal el consentiment del destinatari. Un PDF enviat per correu no és una «factura electrònica» en aquest sentit, però sí una factura expedida per mitjans electrònics vàlida (art. 15.1).
- **Sector públic** (arts. 22 a 24 i disposicions transitòries): qui factura al Govern ha d'expedir factura en format electrònic (art. 22.1) pel Portal de factures electròniques, en funcionament des de l'1 d'octubre del 2024 per a l'Administració general. Per als comuns i la resta d'entitats públiques la data era l'1 de gener del 2026, i el [Decret 459/2025](https://www.portaljuridicandorra.ad/R20251210B) els dona fins a l'**1 de gener del 2027** per adherir-s'hi. Mentre no hi hagi format estructurat, s'admet **PDF signat** amb certificat qualificat (disposició transitòria segona). Cal estar registrat a la Plataforma de contractació i autenticar-s'hi amb certificat (art. 23.6 i 23.7).
- **Obligació de factura electrònica entre privats o de programari certificat:** el Reglament no en preveu cap, ni cap equivalent a Veri\*factu. No s'ha trobat cap anunci oficial d'una obligació futura. Les guies de Sovos i B2Brouter diuen que no n'hi ha cap de prevista **(secundària)**. **UNVERIFIED** que no hi hagi cap projecte en tramitació.
- **Nota sobre el text:** el Decret conserva dues remissions internes que no quadren amb la numeració actual (l'art. 6.3 remet a un «article 15 ter» i l'art. 24.2 a «l'article 22» per a la presumpció que avui és a l'art. 17.2). No afecten el contingut.

## 6. Serveis a clients de fora d'Andorra

**Regla de localització** (Llei 11/2012, art. 43). Un servei es fa a Andorra en dos casos: quan el destinatari és un empresari o professional establert a Andorra (43.1.a), o quan el destinatari no és empresari i el prestador està establert a Andorra (43.1.b). La Llei parla només de «fora del Principat d'Andorra»: **no distingeix Espanya, la resta de la UE i tercers països**.

| Client | Localització | IGI | Factura |
|---|---|---|---|
| Empresa o professional establert a Andorra | Andorra (43.1.a) | 4,5% | Completa |
| Empresa o professional establert fora d'Andorra | Fora (43.1.a, a contrario) | No | Completa (Reglament de facturació, art. 4.d), amb el precepte (art. 7.1.i) i el número d'identificació fiscal del client al seu país (art. 7.1.f) |
| Particular de fora d'Andorra, serveis de la llista de l'art. 43.2 | Fora, llevat que l'ús efectiu sigui a Andorra | No | Completa, amb el precepte |
| Particular de fora d'Andorra, altres serveis | Andorra (43.1.b) | 4,5% | Simplificada o completa |

- **La llista de l'art. 43.2** inclou, entre d'altres, les cessions de drets d'autor i llicències (a), la publicitat (c), l'assessorament, l'enginyeria i la consultoria (d), el **tractament de dades i el subministrament d'informacions** (e), la cessió de personal (h) i els **serveis prestats per via electrònica** (l), que comprenen l'allotjament de llocs web, el manteniment a distància de programes i el subministrament de programari i les seves actualitzacions (art. 43.3.d).
- **Regles especials** (art. 44) que passen per davant: serveis relatius a immobles situats a Andorra, restauració prestada materialment a Andorra, accés a esdeveniments, entre d'altres. Cap afecta el programari ni la consultoria.
- **Menció a la factura:** el Reglament demana la «indicació del precepte que empara la no tributació» (art. 7.1.i). Per a un servei a una empresa estrangera, el precepte és l'art. 43 de la Llei 11/2012. La redacció exacta de la frase és lliure. Si la factura barreja serveis localitzats dins i fora, cal desglossar la base (art. 7.3.b).
- **Prova que el client és empresari:** la Llei no diu quina prova cal. Guardar el número d'IVA o d'identificació fiscal del client és el mínim raonable. **UNVERIFIED** quina prova accepta l'Administració.
- **Dret a deduir:** l'empresa andorrana pot deduir l'IGI suportat relacionat amb activitat feta fora del territori si hauria donat dret a deducció feta a dins (art. 63.1).

**El que ha de fer el client espanyol** (només en la mesura que afecta la factura). El servei a un empresari establert a Espanya es localitza a Espanya «con independencia de dónde se encuentre establecido el prestador» ([Llei 37/1992](https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740), art. 69.Uno.1.º), i el subjecte passiu és el destinatari quan el prestador no hi està establert (art. 84.Uno.2.º.a). El client autoliquida l'IVA espanyol. La factura andorrana surt **sense IGI i sense IVA**. Afegir-hi una frase com «Inversión del sujeto pasivo (art. 84.Uno.2.º LIVA)» ajuda el client, però cap norma andorrana ho exigeix: **UNVERIFIED** com a requisit, recomanable com a pràctica.

**Altres països de la UE.** La regla és la mateixa a tota la Unió: el servei a un subjecte passiu es localitza on aquest té la seu ([Directiva 2006/112/CE](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02006L0112-20250101), art. 44) i el deu el destinatari quan el prestador no està establert a l'Estat membre (art. 196).

**Particulars de la UE i serveis electrònics.** Els serveis prestats per via electrònica a particulars es localitzen on resideix el consumidor (Directiva, art. 58), i un prestador de fora de la Unió ha de declarar aquest IVA, amb l'opció del règim especial dels arts. 358 bis i següents. Si Whitespring o un operador ven programari com a servei a consumidors europeus, això genera obligacions fora d'Andorra. Queda fora d'aquest tiquet i és **UNVERIFIED** com es gestiona a la pràctica.

**Tercers països.** A Andorra la regla és la mateixa (no localitzat, sense IGI, amb el precepte). El que hagi de fer el client depèn de la seva llei i no s'ha revisat.

## 7. Despeses: què ha de tenir un justificant

**Per deduir l'IGI suportat** (Llei 11/2012):

- Només amb el document justificatiu: la **factura original** que compleixi els requisits reglamentaris, el document duaner o l'escriptura notarial (art. 65.1). El Reglament de facturació precisa que, a aquest efecte, la factura ha de tenir **totes les dades de l'art. 7**, és a dir, ha de ser una factura completa (art. 7.4).
- Només es dedueixen les quotes «expressament i separadament consignades» (art. 65.2). **Un tiquet o una factura simplificada amb «IGI inclòs» no dona dret a deduir.**
- Un document amb defectes no justifica la deducció fins que es rectifica (art. 65.2).
- El dret es pot exercir en el període en què se suporta la quota o en els següents, fins a **tres anys** (art. 67.3).
- **Exclusions** (art. 64.1): joies; aliments, begudes i tabac; espectacles i serveis recreatius; béns i serveis destinats a **atencions a clients, assalariats o tercers**; i els serveis de **desplaçament, viatges, hoteleria i restauració, excepte quan siguin deduïbles en l'impost sobre societats**.
- **Vehicles** (art. 63.2.b): els automòbils de turisme, ciclomotors i motocicletes es presumeixen afectes a l'activitat en un **50%**. La presumpció és del 100% per a vehicles mixtos de transport de mercaderies, transport de viatgers, autoescoles, proves i demostracions, representants o agents comercials i vigilància. La mateixa proporció s'aplica a recanvis, carburant, aparcament, peatges i reparacions (art. 63.3). Qui discuteixi el percentatge l'ha de provar.
- **Béns i serveis no afectes de manera exclusiva** a l'activitat: no deduïbles si són béns corrents o serveis (art. 63.1). Els béns d'inversió es dedueixen segons l'ús previsible (art. 63.2.a).
- **Serveis de proveïdors no establerts a Andorra** (programari, núvol, subscripcions): es localitzen a Andorra (art. 43.1.a) i l'obligat tributari és l'empresa andorrana que els rep (art. 52.1.b). Ha d'autoliquidar l'IGI i anotar l'operació al llibre de factures emeses i al de rebudes (Reglament de l'IGI, arts. 27.5 i 28.4). La factura del proveïdor arriba sense IGI.

**Per deduir la despesa a l'impost sobre societats** ([Llei 95/2010](https://www.portaljuridicandorra.ad/L2010095)):

- La base parteix del resultat comptable (art. 9.3). Una despesa que no s'ha comptabilitzat no és deduïble (art. 19.2), i s'imputa al període en què es merita (art. 19.1).
- Com a regla general, les despeses i les quotes deduïbles «s'han de demostrar mitjançant factura» (Llei 21/2014, art. 77.3). La Llei no enumera el contingut mínim d'un rebut per a l'impost sobre societats: per a una despesa sense IGI deduïble, una factura simplificada o un tiquet identifiquen l'emissor, la data i l'import, però si n'hi ha prou en cada cas és **UNVERIFIED**.
- **No deduïbles** (art. 13.1): retribució de fons propis, el mateix impost, multes i sancions, pèrdues del joc, **donatius i liberalitats** i despeses contràries a l'ordenament.
- **Relacions públiques i atencions** (art. 13.1.f): les despeses de relacions públiques amb clients o proveïdors, les atencions al personal segons usos i costums i les de promoció no són liberalitats, però en conjunt **no poden superar l'1% de la base de tributació positiva mitjana** de l'exercici i dels dos anteriors. Els donatius a entitats sense ànim de lucre reconegudes són deduïbles fins al 10% del resultat comptable.
- **Restaurants i vehicles:** la Llei 95/2010 i el seu Reglament **no tenen cap regla específica** per a restauració ni per a vehicles (cerca al text consolidat). Un àpat amb un client encaixa a les relacions públiques de l'art. 13.1.f, amb el límit de l'1%. Com es tracten a la pràctica les dietes pròpies i l'ús mixt d'un vehicle és **UNVERIFIED**.

## 8. Pressupostos

- El Reglament de facturació regula factures, factures simplificades i tiquets (art. 2). **No diu res dels pressupostos ni de les factures proforma**: no tenen contingut fiscal obligatori ni numeració legal, i no substitueixen la factura.
- **Llengua:** «Tothom ha de redactar i té dret a rebre en català les comandes, les factures, els pressupostos, els rebuts, els projectes i, en general, la documentació pròpia de la contractació mercantil» ([Llei 6/2024](https://www.portaljuridicandorra.ad/L2024006), art. 23.4).
- **Consumidors:** el bé o servei ha de ser conforme, com a mínim, amb el que consta «al contracte, al pressupost, a la publicitat» ([Llei 13/2013](https://www.portaljuridicandorra.ad/L2013013), art. 31.1). El pressupost vincula l'empresari. Entre empreses, el seu valor és el d'una oferta contractual.
- Un cop contractat, l'empresari ha de lliurar al consumidor factura, tiquet o justificant «amb els conceptes previstos en la normativa en matèria fiscal i de facturació» (Llei 13/2013, art. 26.4).
- Si un pressupost acceptat genera un **pagament a compte**, aquest cobrament sí que s'ha de facturar i merita IGI (secció 2).

## 9. Moneda i llengua

- **Moneda:** els imports de la factura «es poden expressar en qualsevol moneda». Per calcular la quota, el tipus de canvi és «el canvi fixat per la Duana vigent en el moment de la meritació» (Reglament de facturació, art. 10.1). On publica la Duana aquest canvi és **UNVERIFIED**.
- **Comptabilitat:** els assentaments i els comptes anuals s'han d'expressar «necessàriament en euros» (Llei 30/2007, art. 6).
- **Llengua:** les factures s'han d'expedir **en català** si l'empresari està establert a Andorra (Reglament de facturació, art. 10.2, i Llei 6/2024, art. 23.4). Incomplir l'art. 23.4 és una infracció lleu: reprensió escrita la primera vegada o multa de 600 a 1.200 euros (Llei 6/2024, arts. 43.3 i 45.1.a).
- **Altres llengües:** l'art. 23.4 no diu si la factura pot portar, a més, una segona llengua, cosa que la mateixa Llei sí que preveu expressament per a la publicitat o les cartes de restaurant. Una factura bilingüe amb el català present és el camí prudent per a clients estrangers, però és **UNVERIFIED**.
- El ministeri pot exigir la **traducció al català** de les factures emeses i rebudes (Llei 11/2012, art. 76.4).

## 10. Amortització d'actius fixos

La depreciació és efectiva, i per tant deduïble, quan resulta d'aplicar els coeficients lineals que es deriven de la taula de l'**annex I de la Llei 95/2010** (art. 10.1). La taula dona **períodes en anys**. Els coeficients de la dreta els hem calculat nosaltres (1 dividit pel període):

| Element (annex I) | Període d'amortització | Coeficient màxim | Coeficient mínim |
|---|---|---|---|
| Edificis i altres construccions | Entre 30 i 40 anys | 3,33% | 2,5% |
| Instal·lacions tècniques | Entre 8 i 12 anys | 12,5% | 8,33% |
| Maquinària | Entre 6 i 8 anys | 16,67% | 12,5% |
| Utillatge i altres instal·lacions | Entre 3 i 5 anys | 33,33% | 20% |
| **Mobiliari** | Entre 4 i 6 anys | 25% | 16,67% |
| **Equip informàtic** | Entre 2 i 5 anys | 50% | 20% |
| **Elements de transport** | Entre 5 i 8 anys | 20% | 12,5% |

- **Programari:** el preu d'adquisició de les aplicacions informàtiques es dedueix amb el límit anual d'**una cinquena part** (20%) ([Reglament de l'IS](https://www.portaljuridicandorra.ad/R20231229C), art. 16.8). La resta d'intangibles s'amortitza segons la vida útil (Llei, art. 10.2), i els de vida útil indefinida i el fons de comerç, com a màxim una vintena part per any (art. 10.3 i 10.4).
- **Telèfons:** la taula no els esmenta. Si van a «equip informàtic» o a «utillatge i altres instal·lacions» és **UNVERIFIED**.
- **Regles comunes** (Reglament de l'IS, art. 16): s'amortitza el preu d'adquisició menys el valor residual, element per element, des que el bé està en condicions de funcionar. Es pot amortitzar per grups d'elements anàlegs si es pot conèixer l'amortització acumulada de cadascun.
- **Fora de la taula:** es pot aplicar una vida útil diferent si es pot acreditar que respon a la depreciació efectiva (art. 16.11), o demanar un pla especial d'amortització abans d'acabar el període impositiu (Llei, art. 10.1, i Reglament, art. 17).
- **IGI:** per a les regles de deducció de quotes suportades abans d'iniciar l'activitat, la vida útil dels béns mobles és de cinc anys i la dels immobles de deu (Llei 11/2012, art. 67.5). No és una taula d'amortització.

## Proposta per a Whitespring

Conseqüències mínimes per al model de dades. Tot el que és percentatge, llindar o text legal ha de ser **configuració de la instal·lació**, no codi: cap dada d'Andorra ni de Minerva al producte.

**Emissor (dades de l'empresa operadora)**

- Raó o denominació social completa, domicili i **NRT** (text lliure amb validació configurable: no fixar el patró mentre sigui UNVERIFIED).
- Règim d'IGI: general, simplificat o per sota del llindar de l'art. 5.4. Per sota del llindar, les factures surten sense IGI i amb el precepte.
- Moneda base (EUR) i llengua dels documents (català per defecte, segona llengua opcional al mateix document).

**Client**

- Raó social completa, domicili, país i **número d'identificació fiscal** (NRT o el del seu país). Obligatoris per poder emetre una factura completa.
- Indicador «és empresari o professional» i país d'establiment: d'aquí surt la localització del servei. Guardar-ne la prova (el número) i la data.

**Factura**

- Estats: `esborrany` (editable, sense número) i `emesa` (immutable, amb número). El número s'assigna en emetre, en una transacció amb bloqueig per sèrie, perquè no hi hagi salts ni duplicats sota concurrència.
- Camps: sèrie i número, data d'emissió, **data de l'operació** (opcional, obligatòria si cau en un altre període de liquidació), còpia congelada de les dades d'emissor i client en el moment d'emetre, línies amb descripció, base, tipus i quota, totals per tipus, import total, moneda i, si no és EUR, tipus de canvi i quota en EUR.
- **Motiu de no tributació** per línia o per factura: codi i text legal configurables («no localitzat, art. 43», «exempt, art. 14», «no subjecte, art. 5.4», entre d'altres). Obligatori quan el tipus és «sense IGI». Desglossament de bases quan es barregen règims.
- Classe de document: completa per defecte. Simplificada i tiquet, només si un operador ho necessita (sèrie pròpia).
- Venciment i condicions de pagament: no són obligatoris per llei, però sí útils.
- Data límit d'emissió calculada (dia 20 del mes següent a la meritació per a clients empresa), com a avís, no com a bloqueig.

**Taula d'impostos**

- Tipus configurables amb codi, nom, percentatge en decimal exacte i **vigència** (des de, fins a): un canvi de tipus no ha de recalcular factures emeses. Valors inicials de la instal·lació andorrana: 4,5 / 1 / 0 / 2,5 / 3,5 / 9,5.
- Distingir **0%** (tipus superreduït, tributa) de **sense IGI** (no subjecte, exempt o no localitzat, amb precepte). «Desconegut ≠ zero».

**Numeració i sèries**

- Sèries configurables amb prefix i comptador propi. Una sèrie **obligatòria i separada per a rectificatives**. Proposta INICIAL: sèrie per any amb l'any al prefix (`2026-0001`, `R2026-0001`), que és única tant si la numeració s'ha de reiniciar com si no.
- Comptador consecutiu sense forats: no es pot esborrar una factura emesa ni reutilitzar un número.

**Rectificació en lloc d'edició**

- Una factura emesa no es modifica ni s'esborra. Accions possibles: «rectificar» (crea una factura a la sèrie de rectificatives, enllaçada a una o diverses factures originals, amb imports per diferència i signe) i «anul·lar» (rectificativa pel total en negatiu).
- Motiu de rectificació obligatori i avís si han passat tres anys des de la meritació.
- Auditoria de qui emet i qui rectifica (`audit_events`), i còpia del PDF emès desada amb el seu hash: és la «pista d'auditoria» de l'art. 15.3.

**Pressupostos**

- Sense numeració legal: numeració pròpia i lliure, editables fins que s'accepten, en la llengua de la instal·lació. Convertir un pressupost acceptat en factura crea un esborrany, no una factura emesa. Una bestreta cobrada genera la seva pròpia factura.

**Despeses i proveïdors**

- Proveïdor: nom, NRT o identificador fiscal, país, establert a Andorra o no.
- Despesa: tipus de justificant (factura completa, simplificada, tiquet, document duaner, sense justificant), número i data del document, base, tipus i quota suportada **només si consta separada**, fitxer adjunt.
- **IGI deduïble** com a dada derivada pel servei: només amb factura completa, amb percentatge d'afectació (100% per defecte, 50% per a vehicles de turisme) i categoria fiscal (general, restauració i viatges, atencions, vehicle, no deduïble). Si falta informació, l'estat és «incomplet», no zero.
- Marca d'**inversió del subjecte passiu** per a serveis de proveïdors no establerts, amb la quota autoliquidada calculada.
- Límit de l'1% de relacions públiques: només informar-ne el total acumulat. No calcular l'impost sobre societats.

**Actius fixos**

- Categories configurables amb període mínim i màxim en anys (valors inicials de l'annex I) i amortització lineal anual dins d'aquest rang. Programari: màxim 20% anual.

**Conservació i exportació**

- Res que sigui una factura emesa, una rectificativa o un justificant de despesa s'esborra: només s'arxiva. Període de conservació configurable, **6 anys** complets després del tancament de l'exercici com a valor inicial, i cap esborrat automàtic.
- Exportació per API dels **llibres registre** de factures emeses i rebudes amb les columnes dels arts. 27 i 28 del Reglament de l'IGI (CSV i JSON), i descàrrega dels PDF originals: és el que demanarà el gestor i el que exigeix l'accés del ministeri (art. 19.3).
- Còpies i restauració han d'incloure els PDF emesos i els adjunts de despesa.

**Fora d'abast (no construir ara):** factura electrònica estructurada i enviament al portal del sector públic, signatura electrònica qualificada, declaracions d'IGI, càlcul de l'impost sobre societats, IVA d'altres països. El model no les ha d'impedir.

**Punts UNVERIFIED que ha de confirmar el gestor**

1. Patró exacte de l'NRT de persones jurídiques i significat de la lletra inicial.
2. Si la numeració es pot reiniciar cada any i com es justifica un salt.
3. Si la factura pot ser bilingüe (català més una altra llengua) per a clients estrangers.
4. Redacció recomanada de la menció de no tributació (art. 43) i si convé afegir la menció d'inversió del subjecte passiu per a clients espanyols.
5. Quina prova de la condició d'empresari del client estranger accepta l'Administració.
6. Termini de conservació que mana a la pràctica (3 anys tributaris o 6 anys comptables).
7. Tractament a l'impost sobre societats de restaurants, dietes i vehicles d'ús mixt, i si un tiquet és prou justificant.
8. Categoria d'amortització dels telèfons.
9. On es publica el tipus de canvi de la Duana.
10. Si hi ha cap projecte d'obligació de factura electrònica entre privats o de programari certificat.
11. Obligacions d'IVA a la UE si es venen serveis electrònics a consumidors europeus.
12. Si cap altra norma obliga a posar dades registrals a la factura.

## Fonts

Normes andorranes (Portal jurídic del Principat d'Andorra, textos refosos sense caràcter oficial):

- Reglament que regula les obligacions de facturació, Decret 296/2024, del 24-7-2024: <https://www.portaljuridicandorra.ad/R20240724A>
- Còpia en PDF del Decret 296/2024 tal com es va publicar (BOPA núm. 84, 31.07.2024), Cambra de Comerç: <https://www.ccis.ad/wp-content/uploads/2024/07/Decret-296-2024-del-24-7-2024-del-Reglament-que-regula-les-obligacions-de-facturacio-1.pdf>
- Decret 459/2025, del 10-12-2025, de modificació del Decret 296/2024: <https://www.portaljuridicandorra.ad/R20251210B>
- Llei 11/2012, del 21 de juny, de l'impost general indirecte: <https://www.portaljuridicandorra.ad/L2012011>
- Text refós oficial de la Llei 11/2012 (Decret legislatiu del 23-7-2014, BOPA núm. 45, 30.7.2014), per contrastar: <https://www.consellgeneral.ad/ca/arxiu/arxiu-de-lleis-i-textos-aprovats-en-legislatures-anteriors/vi-legislatura-2011-2015/copy_of_lleis-aprovades/decret-legislatiu-del-23-07-2014-de-publicacio-del-text-refos-de-la-llei-11-2012-del-21-de-juny-de-l2019impost-general-indirecte/at_download/PDF>
- Reglament, del 2 de juliol del 2014, d'aplicació de la Llei 11/2012 de l'IGI: <https://www.portaljuridicandorra.ad/R20140702A>
- Llei 21/2014, del 16 d'octubre, de bases de l'ordenament tributari: <https://www.portaljuridicandorra.ad/L2014021>
- Reglament, de l'11 de febrer del 2015, d'aplicació dels tributs (NRT, arts. 13 a 20): <https://www.portaljuridicandorra.ad/R20150211G>
- Llei 95/2010, del 29 de desembre, de l'impost sobre societats (annex I): <https://www.portaljuridicandorra.ad/L2010095>
- Reglament, del 29 de desembre del 2023, de l'impost sobre societats: <https://www.portaljuridicandorra.ad/R20231229C>
- Llei 30/2007, del 20 de desembre, de la comptabilitat dels empresaris: <https://www.portaljuridicandorra.ad/L2007030>
- Llei 6/2024, del 25 d'abril, de la llengua pròpia i oficial: <https://www.portaljuridicandorra.ad/L2024006>
- Llei 13/2013, del 13 de juny, de competència efectiva i protecció del consumidor: <https://www.portaljuridicandorra.ad/L2013013>
- Llei 20/2007, del 18 d'octubre, de societats anònimes i de responsabilitat limitada: <https://www.portaljuridicandorra.ad/L2007020>
- Objecte i contingut del Portal jurídic (qui el gestiona i valor dels textos): <https://www.portaljuridicandorra.ad/Objecte>

Espanya i Unió Europea:

- Ley 37/1992, del Impuesto sobre el Valor Añadido, text consolidat (arts. 69 i 84): <https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740>
- Directiva 2006/112/CE, text consolidat a 01-01-2025 (arts. 44, 45, 58, 196, 358 bis i 359): <https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02006L0112-20250101>

Secundàries (només per a la pregunta de la factura electrònica obligatòria):

- Sovos, «Facturación electrónica en Andorra»: <https://sovos.com/es-es/iva/reglas-de-impuestos/facturacion-electronica-en-andorra/>
- B2Brouter, «Facturació electrònica a Andorra»: <https://www.b2brouter.net/es/ca/international/andorra/>

No llegides: `bopa.ad` (aplicació JavaScript), `impostos.ad` (redirigeix a `govern.ad`) i les pàgines de normativa del Ministeri de Finances a `govern.ad` (tallades abans del contingut).
