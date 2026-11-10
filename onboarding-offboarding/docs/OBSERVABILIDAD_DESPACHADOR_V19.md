# Observabilidad e idempotencia del despachador V1.9

## Resumen por ciclo

`procesarCicloNotificacionesV19()` conserva sus contadores anteriores y ahora devuelve `resumen_ciclo` y escribe una sola línea JSON compacta en `Logger`. El mismo envoltorio se usa en llamada manual y en trigger. Incluye correlación, inicio/fin UTC, duración, modo y flag, selección/materialización, motivos de omisión, reserva, intentos de transporte, resultados y muestras limitadas a tres IDs por categoría. Un error crítico se registra como `ERROR_CRITICO` y se vuelve a lanzar.

`materializados` significa llamadas exitosas al servicio de materialización; `materializaciones_nuevas` distingue las que crearon/terminaron una materialización de `ya_materializados`. La métrica `transporte_retorno_correcto` significa que el callback del transporte retornó sin excepción. `ENVIADA` requiere además que se haya persistido ese resultado. Ninguno de esos estados acredita recepción del correo. Si MailApp retorna pero no se puede persistir el estado final, se cuenta `finalizaciones_no_confirmadas`; la entrega queda para la recuperación existente como `INCIERTA` y no se reenvía automáticamente.

El resumen declara `verificacion_fisica_posterior: false`: el ciclo no añade una lectura completa posterior a Sheets solo para verificar. Los estados reportados proceden de los resultados de los servicios invocados. Se omiten cuerpos, correos y credenciales.

## Idempotencia existente

- **Creación de eventos:** `notificacionV19CrearEvento_()` toma `ScriptLock` y consulta `dedupe_key` de negocio antes de insertar. Si encuentra una coincidencia, devuelve el evento existente. No se usa el email como clave de negocio.
- **Materialización:** `notificacionV19MaterializarEvento_()` vuelve a leer bajo `ScriptLock`, retorna sin crear de nuevo si el evento ya está `PROCESADO`, y arma claves de entrega por `evento_id|EMAIL|modo|destinatario` en modo PRUEBA o `evento_id|EMAIL|destinatario` en PRODUCCION. Las claves ya presentes se excluyen de la inserción, lo que permite retomar una escritura parcial sin repetir entregas. Las entregas generales reciben UUID; la deduplicación lógica se hace por esa clave, no por UUID determinista.
- **Concurrencia de materialización:** varias ejecuciones pueden seleccionar el mismo evento antes del lock; la sección crítica vuelve a leer el estado. La primera completa la materialización y la siguiente observa `PROCESADO` bajo lock.
- **Reserva:** `notificacionV19ReservarEntrega_()` adquiere `ScriptLock`, reevalúa elegibilidad y actualiza una única entrega a `ENVIANDO` incrementando intentos. Las entregas `ENVIADA`, `ENVIANDO` y `INCIERTA` no son candidatas normales. Una reserva `ENVIANDO` antigua se convierte en `INCIERTA`, no se reenvía.
- **Resultado de transporte:** la finalización vuelve a tomar lock y solo cambia la entrega si sigue `ENVIANDO` con el mismo número de intento. Errores ambiguos terminan en `INCIERTA`; no se promete entrega exactamente una vez.

## Límite residual

Los locks hacen seriales las escrituras de este script, no son transacciones de Sheets. La deduplicación general evita crear una nueva entrega cuando existe una clave, pero no valida por sí sola que ya no haya múltiples filas físicas con esa misma clave; una duplicación preexistente se debe detectar con los diagnósticos de integridad y no repararse mediante un ciclo ordinario. De igual forma, un `dedupe_key` de evento ya duplicado debe tratarse como anomalía administrativa. No se cambió esta política en esta fase.

No se ejecutó el ciclo contra Sheets ni se enviaron correos en esta intervención.
