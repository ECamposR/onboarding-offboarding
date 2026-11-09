# Preflight del despachador automático V1.9

## Herramienta

`previsualizarDespachoAutomaticoV19()` (`PreflightDespachoV19.gs`) requiere ADMIN global e imprime JSON compacto. Lee las tablas del esquema 1.7.0 y el inventario de triggers. No escribe, no crea auditorías ni reservas, no ejecuta el ciclo, no llama a MailApp y no cambia flags.

`resumirPreflightDespachoAutomaticoV19()` (`PreflightDespachoV19.gs`) ofrece la salida administrativa compacta para revisión desde el registro. Reutiliza una sola evaluación y la misma captura de contexto, limita cada muestra a tres elementos y comprueba el tamaño del JSON registrado (objetivo menor de 6.000 caracteres). Resume configuración real, escenarios actual e hipotético, corte, eventos/entregas por estado, proyección 3:1, condiciones manuales/automáticas, riesgos y dictamen. El escenario hipotético solo cambia `NOTIFICACIONES_V19_ACTIVAS` en memoria.

Los contadores de resolución se calculan solo para eventos seleccionados en el escenario. Los eventos fuera de corte muestran `resolucion_estado=OMITIDA` y causa `FUERA_DEL_CORTE`; no se llaman los resolvedores y sus reglas históricas quedan como “no evaluadas”, sin inferir que falte una regla. `sin_regla` y `sin_destinatario` son categorías distintas: una regla inexistente no se cuenta también como destinatario ausente. En el escenario real con notificaciones apagadas, la resolución omitida por el flag se muestra aparte.

El análisis reutiliza el selector real de eventos `notificacionV19OrdenarEventosCola_()`, el predicado compartido `notificacionV19EventoCandidatoMaterializacion_()`, el selector de reservas `notificacionV19ElegirSiguienteEntregaCola_()` y el predicado de candidatas `notificacionV19EntregaEsCandidataReserva_()`. Las reglas, audiencias y destinatarios se consultan con los resolutores existentes. La evaluación de alertas usa el modo `dryRun` del evaluador.

## Allowlist de correo PRUEBA

La lista autorizada del proyecto se centraliza en `NotificacionesV19.js`, constante `NOTIFICACION_V19_EMAIL_PRUEBA_ALLOWLIST_`. Inicialmente contiene únicamente `jaime.campos@prohygiene.com`. Para autorizar otra dirección hace falta un cambio revisado en código y sincronizarlo; editar `Configuracion.NOTIFICACIONES_V19_EMAIL_PRUEBA` no amplía la lista.

La comparación convierte el correo a minúsculas y elimina espacios externos. Solo acepta una dirección completa: se rechazan listas con coma o punto y coma, espacios internos y destinatarios adicionales en campos `to`, `cc` o `bcc`. En modo PRUEBA, el reservador valida antes de pasar la entrega a `ENVIANDO`; si la rechaza, deja el estado e intentos sin cambio y escribe una auditoría determinista sin almacenar el correo. El worker y el envío dirigido vuelven a comprobar la autorización antes del transporte. El transporte central también revalida antes de llamar a `MailApp`. En modo PRODUCCIÓN esta allowlist no modifica el comportamiento existente.

## Lectura de preparación

El preflight separa autorización/configuración, estado real del flag, existencia de trabajo y triggers. `manual_si_se_habilita_flag` indica si un ciclo manual pasaría las comprobaciones de seguridad bajo la hipótesis de activar solo ese flag; no habilita nada. `manual_actual` permanece falso mientras `NOTIFICACIONES_V19_ACTIVAS=NO`. Cero eventos elegibles se informa como ausencia de trabajo, no como error de seguridad ni de configuración: un ciclo autorizado puede ejecutarse sin procesar filas. La automatización requiere, además, inventario verificable y ambos triggers. El dictamen `PREPARADO_SIN_TRABAJO_ELEGIBLE` significa que no se observan bloqueos para la ruta manual hipotética, pero la fotografía actual no contiene trabajo elegible; no autoriza una ejecución.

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

El inventario reporta triggers del proyecto y los dos handlers V1.9. Cualquier trigger ajeno también se muestra en una muestra acotada; su comportamiento requiere revisión fuera de este preflight. La falta de triggers bloquea la preparación automática periódica, pero no es una falla de integridad del outbox y por sí sola no bloquea una ejecución manual controlada. La preparación manual también requiere el flag activo, trabajo elegible, configuración íntegra y transporte PRUEBA autorizado.

## Evidencia inicial informada por el administrador

Estado comunicado antes de ejecutar la herramienta: 16 eventos (15 `PENDIENTE`, 1 `PROCESADO`), 1 entrega `ENVIADA` con un intento, ninguna entrega pendiente, cero inconsistencias, notificaciones `NO`, modo `PRUEBA`, corte `2026-11-05T22:19:04.210Z`, procedimientos `SI` y cero triggers. El evento de `OFF-2026-0007` ya está `PROCESADO` y su entrega fue recibida en Gmail según la comprobación manual. El preflight debe volver a verificar los datos actuales; esta documentación no sustituye ese resultado.

## Límites y revisión antes de habilitar

- La inspección es una fotografía no transaccional de varias tablas; los datos pueden cambiar inmediatamente después.
- La salida puede incluir correos de destinatarios; compartir el JSON solo con administradores autorizados.
- El preflight reporta la cantidad de direcciones permitidas, si el correo configurado está autorizado y cuántas entregas PRUEBA existentes no cumplen la política. No imprime la allowlist completa. Una entrega no autorizada no se reserva ni se envía.
- `MailApp` solo permite inferir que la llamada retornó correctamente, no confirmar recepción. Un resultado ambiguo queda `INCIERTA` y no se reenvía automáticamente.
- Revisar los eventos históricos PENDIENTE y el corte antes de cualquier activación. Al habilitar el motor, todos los elegibles pueden entrar al ciclo; el preflight no fuerza exclusividad para un evento.
- Revisar el trigger diario y sus flags adyacentes antes de automatizar. No hay garantía de latencia inferior al intervalo previsto.
- No ejecutar `procesarCicloNotificacionesV19()` para probar esta simulación. La única operación manual autorizada para esta fase es `resumirPreflightDespachoAutomaticoV19()`.

## Pruebas locales

`pruebaPreflightDespachoAutomaticoV19Pura()` usa fixtures en memoria con 15 eventos históricos fuera del corte, uno procesado/enviado y eventos elegibles representativos. Comprueba categorías de resolución, ambos escenarios, selección y reserva 3:1, límite de lote 20, autorización de la allowlist, estado manual frente a automatización, muestras acotadas, un único contexto leído por el resumen, JSON menor de 6.000 caracteres y cero escrituras/MailApp. Las pruebas de notificaciones ejercitan además el bloqueo previo a reserva y la revalidación inmediatamente anterior al transporte. No sustituye una ejecución manual del diagnóstico ni una prueba operativa del motor.

La siguiente función manual autorizada para esta fase es `resumirPreflightDespachoAutomaticoV19()` (solo lectura, ADMIN global). El diagnóstico detallado se conserva para una investigación posterior.
