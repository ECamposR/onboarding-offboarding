# Envío dirigido de prueba para salida efectiva V1.9

## Componentes y alcance

El flujo normal de `procesarCicloNotificacionesV19()` materializa una cola priorizada de hasta 20 eventos y luego invoca el worker global de entregas. `procesarNotificacionesManualV19()` también usa el worker global. Ninguno debe usarse para la prueba individual: podría tocar los otros 15 eventos pendientes.

`notificacionV19MaterializarEvento_()` admite un ID de evento concreto, reutiliza las reglas/audiencias/identidades IT existentes y deduplica entregas mediante `clave_deduplicacion`. La nueva preparación llama a ese materializador únicamente con el ID constante del evento `EV19:SALIDA_EFECTIVA:03eaf459-4750-43a6-888b-146d1763f2a5`. Su ruta dirigida exige explícitamente las barreras del motor y no llama al worker ni a MailApp.

El selector existente `notificacionV19ReservarEntrega_()` siempre toma una entrega elegible de toda la cola, así que no sirve para enviar una entrega escogida. El servicio privado preparado reserva la única entrega del evento objetivo bajo `ScriptLock`, construye el correo con `notificacionV19ConstruirEmail_()`, usa `notificacionV19EnviarEmail_()` y finaliza mediante `notificacionV19FinalizarEntrega_()`/`notificacionV19FinalizarFallo_()`. No usa el selector global ni procesa otra entrega.

## Barreras y límites

La previsualización proyecta la audiencia IT real mediante los resolvedores declarativos existentes y muestra el correo de prueba configurado como destino efectivo del modo `PRUEBA`. Actualmente el diagnóstico aportado indica `NOTIFICACIONES_V19_ACTIVAS=NO` y `NOTIFICACIONES_V19_DESDE` vacío, por lo que el resultado no puede quedar apto para materializar ni enviar. Para una fase posterior, el administrador deberá configurar deliberadamente el modo `PRUEBA`, el único correo de prueba autorizado, activar temporalmente el motor según su procedimiento y definir un corte válido anterior o igual a `creado_en` del evento. El circuito de salida efectiva y `PROCEDIMIENTOS_V19_ACTIVO` también deben seguir satisfechos. La operación de envío dirigida exige además cero triggers instalados.

No existe una allowlist independiente para `NOTIFICACIONES_V19_EMAIL_PRUEBA`; la configuración existente es la fuente explícita del destino de prueba. El servicio dirigido no acepta correo por parámetro. Si se requiere una autorización más fuerte que esa configuración, debe diseñarse antes de la fase de envío.

Los escritores quedan como servicios privados con sufijo `_`, sin wrapper público, y no se ejecutaron. No se deben invocar desde la consola. En particular, no se debe ejecutar `procesarNotificacionesManualV19()` ni `procesarCicloNotificacionesV19()` durante esta prueba: esos son despachadores globales.

## Entrega y estados inciertos

La materialización registra intención y resultado con IDs deterministas en `Auditoria` y usa un ID determinista para la entrega. Si la ejecución se interrumpe después de materializar físicamente, un reintento privado solo cierra la auditoría cuando encuentra el único evento `PROCESADO`, la única entrega con ID, clave y destinatario esperados y la intención coherente. No crea otra entrega. Estados parciales o contradictorios bloquean.

El envío registra intención antes de reservar la entrega. Solo admite el evento objetivo, una entrega `EMAIL/PRUEBA`, correo igual al configurado, estado `PENDIENTE`, intentos cero y cero triggers. `ENVIANDO`, `ENVIADA`, `ERROR` previo e `INCIERTA` no son reintentables por este camino. Si MailApp retorna y falla la escritura de resultado, se conserva el estado ambiguo y no se reenvía. `ENVIADA` significa que MailApp retornó; no acredita recepción.

Sheets y MailApp no comparten transacción. No existe garantía de entrega exactly-once. El flujo preparado evita reintentar automáticamente resultados ambiguos y requiere diagnóstico administrativo.

## Secuencia propuesta para una fase posterior

1. Ejecutar solo `previsualizarEnvioDirigidoSalidaV19()` y revisar evento, confirmación, regla, audiencia, destino PRUEBA, corte, flags, triggers y razones de bloqueo.
2. Tras autorización específica, configurar el entorno de prueba y volver a ejecutar la previsualización.
3. Habilitar entonces un wrapper administrativo de materialización para el evento constante; comprobar `PROCESADO` y una única entrega `PENDIENTE` de prueba. La implementación actual no proporciona ese wrapper ejecutable.
4. Revisar físicamente la entrega y el destinatario mediante un diagnóstico de solo lectura.
5. Tras autorización explícita de correo, añadir un wrapper de envío controlado, volver a validar cero triggers y un único destinatario, y ejecutar una sola vez.
6. Diagnosticar estado final y auditoría. No inferir recepción por el retorno de MailApp.

La preparación actual no autoriza los pasos 2–6. La única operación manual habilitada al terminar esta fase es la previsualización de solo lectura.
