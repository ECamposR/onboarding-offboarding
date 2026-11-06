# Envío dirigido de prueba para salida efectiva V1.9

## Componentes y alcance

El flujo normal de `procesarCicloNotificacionesV19()` materializa una cola priorizada de hasta 20 eventos y luego invoca el worker global de entregas. `procesarNotificacionesManualV19()` también usa el worker global. Ninguno debe usarse para la prueba individual: podría tocar los otros 15 eventos pendientes.

`notificacionV19MaterializarEvento_()` admite un ID de evento concreto, reutiliza las reglas/audiencias/identidades IT existentes y deduplica entregas mediante `clave_deduplicacion`. La nueva preparación llama a ese materializador únicamente con el ID constante del evento `EV19:SALIDA_EFECTIVA:03eaf459-4750-43a6-888b-146d1763f2a5`. Su ruta dirigida exige explícitamente las barreras del motor y no llama al worker ni a MailApp.

El selector existente `notificacionV19ReservarEntrega_()` siempre toma una entrega elegible de toda la cola, así que no sirve para enviar una entrega escogida. El servicio privado preparado reserva la única entrega del evento objetivo bajo `ScriptLock`, construye el correo con `notificacionV19ConstruirEmail_()`, usa `notificacionV19EnviarEmail_()` y finaliza mediante `notificacionV19FinalizarEntrega_()`/`notificacionV19FinalizarFallo_()`. No usa el selector global ni procesa otra entrega.

## Barreras y límites

La previsualización proyecta la audiencia IT real mediante los resolvedores declarativos existentes y muestra el correo de prueba configurado como destino efectivo del modo `PRUEBA`. Actualmente el diagnóstico aportado indica `NOTIFICACIONES_V19_ACTIVAS=NO` y `NOTIFICACIONES_V19_DESDE` vacío, por lo que el resultado no puede quedar apto para materializar ni enviar. Para una fase posterior, el administrador deberá configurar deliberadamente el modo `PRUEBA`, el único correo de prueba autorizado, activar temporalmente el motor según su procedimiento y definir un corte válido anterior o igual a `creado_en` del evento. El circuito de salida efectiva y `PROCEDIMIENTOS_V19_ACTIVO` también deben seguir satisfechos. La operación de envío dirigida exige además cero triggers instalados.

No existe una allowlist independiente para `NOTIFICACIONES_V19_EMAIL_PRUEBA`; la configuración existente es la fuente explícita del destino de prueba. El servicio dirigido no acepta correo por parámetro. Si se requiere una autorización más fuerte que esa configuración, debe diseñarse antes de la fase de envío.

Los servicios privados tienen wrappers públicos de alcance fijo: `materializarSalidaDirigidaPruebaV19()` y `enviarSalidaDirigidaPruebaV19()`. Son operaciones de escritura preparadas; no se ejecutaron ni están autorizadas para esta fase. No se debe ejecutar `procesarNotificacionesManualV19()` ni `procesarCicloNotificacionesV19()` durante esta prueba: esos son despachadores globales.

## Fecha de corte

`NOTIFICACIONES_V19_DESDE` se interpreta como una fecha/hora parseable por `new Date(...)`. El selector incluye eventos cuyo `creado_en` es mayor o igual al corte (`evento.creado_en >= NOTIFICACIONES_V19_DESDE`). La previsualización dirigida devuelve `evento_creado_en_utc` y `valor_recomendado_NOTIFICACIONES_V19_DESDE` en ISO UTC. Para incluir este evento, el valor exacto recomendado será el timestamp del propio evento que aparezca en la nueva ejecución de la previsualización; no debe sustituirse por `fecha_salida_real` ni por la hora actual. La evidencia disponible para esta intervención no incluye el valor real de `EventosNotificacion.creado_en`, por lo que no se inventa aquí una fecha. No modificar `Configuracion` hasta revisar el timestamp emitido.

## Entrega y estados inciertos

La materialización registra intención y resultado con IDs deterministas en `Auditoria` y usa un ID determinista para la entrega. Si la ejecución se interrumpe después de materializar físicamente, un reintento privado solo cierra la auditoría cuando encuentra el único evento `PROCESADO`, la única entrega con ID, clave y destinatario esperados y la intención coherente. No crea otra entrega. Estados parciales o contradictorios bloquean.

El envío registra intención antes de reservar la entrega. Solo admite el evento objetivo, una entrega `EMAIL/PRUEBA`, correo igual al configurado, estado `PENDIENTE`, intentos cero y cero triggers. `ENVIANDO`, `ENVIADA`, `ERROR` previo e `INCIERTA` no son reintentables por este camino. Si MailApp retorna y falla la escritura de resultado, se conserva el estado ambiguo y no se reenvía. `ENVIADA` significa que MailApp retornó; no acredita recepción.

Sheets y MailApp no comparten transacción. No existe garantía de entrega exactly-once. El flujo preparado evita reintentar automáticamente resultados ambiguos y requiere diagnóstico administrativo.

## Secuencia propuesta para una fase posterior

1. Ejecutar solo `previsualizarEnvioDirigidoSalidaV19()` y revisar timestamp del evento, confirmación, regla, audiencia, destino PRUEBA, corte, flags y cero triggers.
2. En `Configuracion`, el administrador configuraría el modo `PRUEBA`, el correo de prueba autorizado, `NOTIFICACIONES_V19_ACTIVAS=SI` y `NOTIFICACIONES_V19_DESDE` con el valor exacto `valor_recomendado_NOTIFICACIONES_V19_DESDE` de la previsualización. Ambos wrappers vuelven a comprobar cero triggers y se bloquean si encuentran alguno.
3. Repetir la previsualización de solo lectura. Continuar solo si declara apta la materialización y apto el único destinatario configurado.
4. Tras autorización específica para escribir, ejecutar una vez `materializarSalidaDirigidaPruebaV19()`. Verificar que solo el evento objetivo pase a `PROCESADO` y tenga exactamente una entrega `EMAIL/PRUEBA` en `PENDIENTE`.
5. Repetir la previsualización para verificar estado, destinatario y elegibilidad; usar un diagnóstico de solo lectura para evidencia física adicional si se prepara.
6. Solo tras autorización explícita de correo, ejecutar una vez `enviarSalidaDirigidaPruebaV19()`. La función reserva únicamente la entrega determinista del evento objetivo. `ENVIADA` significa que MailApp retornó; no confirma recepción.
7. Diagnosticar estado y auditoría y, al terminar, restaurar `NOTIFICACIONES_V19_ACTIVAS=NO` en `Configuracion`; comprobarlo con otra previsualización.

La secuencia de configuración y escritura es futura y no autoriza esas acciones en esta fase. La única operación manual autorizada al terminarla es la previsualización de solo lectura.
