# Preflight del despachador automático V1.9

## Herramienta

`previsualizarDespachoAutomaticoV19()` (`PreflightDespachoV19.gs`) requiere ADMIN global e imprime JSON compacto. Lee las tablas del esquema 1.7.0 y el inventario de triggers. No escribe, no crea auditorías ni reservas, no ejecuta el ciclo, no llama a MailApp y no cambia flags.

El análisis reutiliza el selector real de eventos `notificacionV19OrdenarEventosCola_()`, el predicado compartido `notificacionV19EventoCandidatoMaterializacion_()`, el selector de reservas `notificacionV19ElegirSiguienteEntregaCola_()` y el predicado de candidatas `notificacionV19EntregaEsCandidataReserva_()`. Las reglas, audiencias y destinatarios se consultan con los resolutores existentes. La evaluación de alertas usa el modo `dryRun` del evaluador.

## Lectura de los dos escenarios

- `configuracion_actual`: conserva cada valor leído. Con `NOTIFICACIONES_V19_ACTIVAS=NO`, el ciclo no comienza; por eso la lista seleccionada y la proyección de nuevas entregas quedan vacías, aunque se informan por separado eventos que cumplen estado, origen, corte y barreras.
- `activacion_hipotetica`: solo reemplaza en memoria el flag de notificaciones por `SI`. Mantiene el modo, el corte, destinatario de prueba, demás flags y triggers actuales. Proyecta el lote de hasta 20 eventos y las entregas candidatas posteriores. No implica que se haya habilitado ni ejecutado nada.

Los timestamps se leen del outbox y se convierten a UTC para mostrar. El corte se compara inclusivamente (`creado_en >= NOTIFICACIONES_V19_DESDE`). La regla de destinatarios en PRUEBA dirige la entrega proyectada al correo configurado como destinatario de prueba; no describe un envío futuro garantizado.

## Cola y primeros ciclos

La selección de eventos usa la cola ponderada: hasta tres eventos `SALIDA_EFECTIVA_CONFIRMADA` consecutivos y luego uno ordinario si ambos grupos tienen elementos. La cola ordinaria mantiene el orden físico leído; la urgente se ordena por `creado_en` y luego `evento_id`. El lote máximo del ciclo es 20.

La reserva de entregas usa otra racha 3:1, reiniciada al comenzar cada ejecución del worker, con tope de 20. La simulación primero muestra candidatas que existen ahora y, por separado, la cola hipotética después de materializar el lote. Una entrega `ENVIADA`, `ENVIANDO` o `INCIERTA` no es candidata a nueva reserva. El worker real también cambia reservas antiguas `ENVIANDO` a `INCIERTA`; el preflight solo cuenta las que alcanzarían el umbral y no las modifica.

El informe modela el primer lote y la primera cola de reservas. No predice ciclos posteriores: las respuestas de MailApp, fallos de escritura, nuevas alertas, cambios de reglas y reservas alteran el estado de entrada. Tampoco es una garantía de ejecución.

## Triggers y efectos adyacentes

El ciclo periódico está previsto cada cinco minutos, sin garantía de inmediatez. El trigger `mantenimientoDiarioV19` se programa a las 07:00 de `America/El_Salvador`; además del sistema de alertas, puede sincronizar estados laborales si `ESTADOS_LABORALES_V19_AUTO=SI`. El preflight informa estas banderas y no considera que una bandera deliberadamente apagada sea un error de integridad. Instalar triggers no es requisito para que un evento sea elegible, pero sí para que corra el ciclo automático.

El inventario reporta triggers del proyecto y los dos handlers V1.9. Cualquier trigger ajeno también se muestra en una muestra acotada; su comportamiento requiere revisión fuera de este preflight.

## Evidencia inicial informada por el administrador

Estado comunicado antes de ejecutar la herramienta: 16 eventos (15 `PENDIENTE`, 1 `PROCESADO`), 1 entrega `ENVIADA` con un intento, ninguna entrega pendiente, cero inconsistencias, notificaciones `NO`, modo `PRUEBA`, corte `2026-11-05T22:19:04.210Z`, procedimientos `SI` y cero triggers. El evento de `OFF-2026-0007` ya está `PROCESADO` y su entrega fue recibida en Gmail según la comprobación manual. El preflight debe volver a verificar los datos actuales; esta documentación no sustituye ese resultado.

## Límites y revisión antes de habilitar

- La inspección es una fotografía no transaccional de varias tablas; los datos pueden cambiar inmediatamente después.
- La salida puede incluir correos de destinatarios; compartir el JSON solo con administradores autorizados.
- La configuración de PRUEBA valida el formato del destinatario, pero no existe una allowlist de autorización en código. El preflight lo deja como bloqueo hasta confirmar administrativamente que esa dirección está autorizada para la prueba.
- `MailApp` solo permite inferir que la llamada retornó correctamente, no confirmar recepción. Un resultado ambiguo queda `INCIERTA` y no se reenvía automáticamente.
- Revisar los eventos históricos PENDIENTE y el corte antes de cualquier activación. Al habilitar el motor, todos los elegibles pueden entrar al ciclo; el preflight no fuerza exclusividad para un evento.
- Revisar el trigger diario y sus flags adyacentes antes de automatizar. No hay garantía de latencia inferior al intervalo previsto.
- No ejecutar `procesarCicloNotificacionesV19()` para probar esta simulación. La única operación manual autorizada para esta fase es `previsualizarDespachoAutomaticoV19()`.

## Pruebas locales

`pruebaPreflightDespachoAutomaticoV19Pura()` usa fixtures en memoria con 15 eventos pendientes, uno procesado y una entrega enviada. Comprueba el flag real `NO` frente a `SI` hipotético, el corte inclusivo, origen excluido, selección y reserva 3:1, límite de lote 20, evento sin reglas, salida sin destinatario, y cero escrituras/MailApp. No sustituye una ejecución manual del diagnóstico ni una prueba operativa del motor.
