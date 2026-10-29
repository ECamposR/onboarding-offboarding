# Prueba integral aislada del circuito de salida efectiva V1.9

Fecha de ejecución local: 2026-10-29. El entorno usa Node.js, fixtures sintéticos y dobles de Apps Script. No se conectó a Google Sheets, no se usó `MailApp` real, no se instalaron triggers y no se cambiaron flags productivos.

## Recorrido auditado

```text
salidaEfectivaV19ConfirmarEnContexto_
  → persistencia de confirmación + transición laboral + auditorías deterministas
  → notificacionV19EncolarSalidaEfectivaSeguro_
      → notificacionV19EncolarSalidaEfectivaBajoLock_
        (en producción el wrapper cerrado salidaEfectivaV19ConfirmarInterno_ llama al seguro)
  → EventosNotificacion PENDIENTE
  → procesarCicloNotificacionesV19
      → notificacionV19OrdenarEventosCola_ (prioridad 3:1 antes de materializar)
      → notificacionV19MaterializarEvento_
      → Notificaciones PENDIENTE
      → procesarNotificacionesPendientesV19_
          → notificacionV19ReservarEntrega_ (prioridad 3:1 y reserva bajo lock)
          → callback de correo (MailApp solo en producción)
          → notificacionV19FinalizarEntrega_ (ENVIADA / ERROR / INCIERTA)
```

La reconciliación `notificacionV19ReconciliarOutboxSalidaEfectivaInterno_()` cubre la interrupción después de guardar confirmación y antes de crear el evento. La recuperación `notificacionV19RecuperarEventoErrorSalidaInterno_()` crea únicamente entregas pendientes faltantes o valida las existentes, y completa el estado/auditoría de materialización sin ejecutar el worker.

## Implementación probada y barreras

La prueba integrada nueva, `pruebaIntegracionCircuitoSalidaEfectivaV19Pura()` en `PruebasIntegracionSalidaEfectivaV19.js`, ejecuta el core de confirmación sobre tablas en memoria; comprueba la ausencia inicial de evento; reconcilia el outbox dos veces; invoca `procesarCicloNotificacionesV19()` para seleccionar y materializar; simula una interrupción después de escribir entregas; recupera el evento ERROR con el servicio interno real y vuelve a ejecutar el ciclo; resuelve la audiencia IT para las siete operaciones; y confirma que el worker usa el callback de correo simulado y el ciclo siguiente no vuelve a enviar.

La prueba cambia flags solo en su `Configuracion` sintética y sustituye `notificacionV19SalidaDespachoHabilitado_` dentro de un `try/finally`, restaurándolo al finalizar. La constante productiva `SALIDA_EFECTIVA_V19_CIRCUITO_IT_LISTO_` no se modifica. La recuperación se ejecuta con los flags sintéticos en `NO` y la barrera constante cerrada, igual que exige su contrato.

El wrapper `salidaEfectivaV19ConfirmarInterno_()` no se invoca: permanece cerrado por `PROCEDIMIENTOS_V19_ACTIVO`, por la constante del circuito IT y por ser una función privada. La prueba invoca su core testeable, que aplica las validaciones, permisos declarativos y persistencia. No se añadió endpoint ni segunda lógica de negocio.

## Prioridad y entregas

La prioridad no se limita al envío final: `procesarCicloNotificacionesV19()` ordena eventos elegibles antes de materializarlos. `notificacionV19ReservarEntrega_()` vuelve a aplicar la ponderación al reservar. En ambas etapas se permite un evento ordinario después de tres prioritarios cuando ambas clases están disponibles; el selector conserva equidad, orden estable y límite de lote. Las pruebas existentes verifican cola mixta, racha 3:1, lote máximo de 20, reserva sin doble toma y procesamiento de eventos ordinarios.

`PROCESADO` significa materialización, `ENVIADA` que el callback/proveedor retornó sin error, e `INCIERTA` que el resultado no puede confirmarse. La suite verifica que errores ambiguos pasan a `INCIERTA` y no se reenvían automáticamente; errores reconocidos pueden seguir la política de reintentos ya existente. No hay garantía de entrega exactamente una vez ni evidencia de recepción del correo.

## Resultados

Pasaron en orden de carga alfabético y en orden inverso:

- `pruebaIntegracionCircuitoSalidaEfectivaV19Pura()` — recorrido de integración aislada; 1 envío simulado exitoso, reconciliación idempotente, interrupción y recuperación ERROR, autorización IT resuelta para 7 operaciones y reintentos de envío conocidos/ambiguos.
- `pruebaNotificacionesV19Pura()` y `pruebaNotificacionesV19BPura()` — deduplicación, materialización, errores parciales, recuperación, reserva y política de envío.
- `pruebaSalidaEfectivaV19Pura()` y `pruebaSalidaEfectivaV19ServicioContextoPura()` — reglas, permisos, zonas horarias, auditoría, idempotencia y estados de salida.
- `pruebaSalidaEfectivaV19RecalculoOffboardingPura()` — separación del flujo legacy y sus transiciones.
- `pruebaSalidaEfectivaMigracionV19Pura()` — compatibilidad estructural de la versión instalada.

La prueba integrada termina con tres eventos y tres filas de entrega porque agrega dos eventos sintéticos para validar fallos conocidos y ambiguos; solo la entrega principal usa el callback exitoso. `MailApp.sendEmail` global está configurado para lanzar error si cualquier ruta intenta usarlo. La prueba integrada no incrementa ese mock; el worker recibió exclusivamente callbacks sintéticos.

Los casos de confirmación de fecha prevista alcanzada sin confirmación, usuario/rol/alcance inválido, fecha futura por zona horaria, movimiento no elegible, confirmación contradictoria, continuidad y compatibilidad legacy se verifican en las suites focalizadas de salida efectiva. Los errores de configuración de destinatarios, duplicados y errores/inciertos de envío se verifican en las suites de notificaciones. No se afirmó que todos los 34 escenarios estuvieran dentro de una única fixture: la cobertura combina pruebas unitarias focalizadas y el recorrido integrado mencionado.

## Límites y riesgos residuales

- La integración no invocó el wrapper operativo cerrado ni un trigger real. Su aislamiento es deliberado; tampoco valida la identidad real de sesión de Apps Script.
- Los mocks implementan el subconjunto utilizado de `SpreadsheetApp`, rangos, fórmulas, datos, locks, fechas y auditoría. No modelan latencia, cuotas, fallos de red, escritura parcial interna de Google Sheets ni semántica exacta de Apps Script.
- MailApp se sustituye por callback. La aceptación del proveedor, recepción, spam y rebotes no se pueden validar localmente.
- El trigger previsto opera cada cinco minutos una vez instalado; por tanto, no hay inmediatez garantizada. En el estado actual no hay triggers.
- Los tres sucesos (confirmación, transición laboral y outbox) no comparten transacción física; las auditorías deterministas y reconciliación reducen el riesgo, pero una ejecución operativa futura deberá empezar con el circuito cerrado y una prueba piloto autorizada.
- No se hizo prueba operativa real ni validación en producción.

## Clasificación de la evidencia

1. **Pruebas unitarias:** helpers, reglas, permisos, estados, prioridad, idempotencia y errores.
2. **Integración aislada:** recorrido real de funciones backend con Spreadsheet en memoria y correo simulado.
3. **Operación real:** no realizada; no se accedió a la hoja ni se enviaron mensajes.

No se requieren funciones manuales en Apps Script para esta fase.
