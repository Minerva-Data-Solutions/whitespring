# v0.39.0 · Factures recurrents · 2026-12-13

- A **Vendes → Factures recurrents** es poden programar manteniments i serveis per setmanes o mesos, amb fi per data, nombre de quotes o durada indefinida. La previsió mostra les dates de servei, la data de factura i els imports prorratejats.
- Cada contracte comença en esborrany. Una persona amb permís comptable pot autoritzar l’emissió automàtica i, opcionalment, l’enviament del PDF al destinatari confirmat. Per enviar cal SMTP.
- Un extra només afecta la quota següent i obliga a revisar-la. Les quotes endarrerides també es recuperen com a esborranys. Les bosses d’hores continuen al tancament mensual.
- El contracte permet editar, pausar, reprendre, saltar una quota i finalitzar. L’historial enllaça cada període amb la factura corresponent.
- La safata avisa persones i agents amb permís comptable de les properes quotes, generacions, incidències i finalitzacions. Les mateixes operacions estan disponibles per API i MCP, amb aprovació de les accions protegides.
- Migració additiva 0059. Cap variable nova ni activació automàtica sobre factures existents.
