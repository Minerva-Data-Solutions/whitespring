# Factures recurrents · v0.39.0

Primera versió després de la v0.38.0. [Mapa i decisions locals](../plans/recurring-invoices/map.md) ·
[Especificació](../specs/recurring-invoices.md).

Qui porta comptabilitat pot preparar un manteniment mensual o un servei amb termini, veure les quotes abans de
comprometre’s i decidir quines factures sortiran soles. Evita tornar a copiar la factura i oblidar una renovació.

- Com a comptable vull crear un calendari per client i societat, veure les dates i ajustar preu i durada.
- Com a responsable vull aprovar l’enviament a un destinatari concret, aturar-lo i revisar els extres.
- Com a persona o agent vull detectar una incidència i trobar el document sense generar-ne un altre.

El contracte de vendes és independent de les fites i del tancament mensual. Depèn de facturació, avisos, permisos,
propostes i planificador existents. Mateixa via per API, MCP i UI, amb auditoria, decimals exactes i cap accés al
portal. SMTP només és necessari per enviar correus. Cap cobrament automàtic.
