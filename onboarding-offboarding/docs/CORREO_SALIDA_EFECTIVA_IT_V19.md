# Correo de salida efectiva para IT (V1.9)

## Contenido y origen

El evento `SALIDA_EFECTIVA_CONFIRMADA` usa el renderer compartido de `NotificacionesV19.js`. Tanto el ciclo general como el envío dirigido llaman al mismo constructor y al transporte existente. El transporte conserva `body` como texto plano y agrega `htmlBody` para MailApp; los demás tipos de evento mantienen su contenido anterior.

El mensaje incluye el nombre disponible de la persona, código del movimiento, operación, tipo de movimiento, fecha real explícitamente confirmada, y puesto/departamento cuando sus códigos tienen una única etiqueta en `Catalogos`. La fecha prevista nunca sustituye a la fecha confirmada. La fecha almacenada como `YYYY-MM-DD` se presenta sin convertirla a UTC; la hora de consulta muestra día, mes, año, hora y zona IANA de la operación.

La acción requerida a IT aparece inmediatamente después del encabezado. Se presenta una sola vez: revisar accesos relacionados y registrar las medidas técnicas aplicables; la confirmación laboral no acredita que las cuentas estén desactivadas. El correo no declara completada ninguna medida técnica.

Los conteos de tareas y las tareas IT abiertas se consultan al construir el correo. El total por resolver incluye `PENDIENTE`, `EN_PROCESO` y `BLOQUEADA`, con desglose explícito y un conteo de completadas. Si la tabla de tareas contiene estados desconocidos o IDs repetidos, se omite ese bloque y el renderer reporta una advertencia; no se presenta un snapshot antiguo como estado actual. No se incluye el motivo del bloqueo.

En modo `PRUEBA`, asunto y cuerpo indican que el destinatario corresponde a la validación autorizada y no a la audiencia real de producción. El asunto es breve, no contiene nombre ni UUID, y elimina caracteres de control. Valores HTML dinámicos se escapan. Como no se encontró una URL estable/directa comprobable, el mensaje pide buscar el movimiento por código en la aplicación y no inventa un enlace.

No aparecen IDs internos de reglas/audiencias ni fuentes de resolución. La trazabilidad técnica permanece en los registros existentes.

## Previsualización

La única función pública manual preparada en esta fase es `previsualizarCorreoSalidaEfectivaV19()`, visible como `PrevisualizacionCorreoV19.gs`. Exige ADMIN global, localiza el movimiento sintético registrado `OFF-2026-0002`, exige un único evento de salida y verifica que la confirmación auditada y el payload del evento coincidan. Luego llama al mismo renderer que usa el transporte y registra un resumen con asunto, modo, campos incluidos, texto plano, tamaño HTML, estados de entrega existentes, advertencias y errores. No registra el HTML, no encola, no escribe auditoría y no llama a MailApp.

La muestra estática en [`docs/muestras/correo-salida-efectiva-v19.html`](muestras/correo-salida-efectiva-v19.html) se genera desde el mismo renderer y fixture de la suite local: caso `OFF-2026-0002`, San Salvador, salida 27/10/2026, una tarea IT bloqueada y cero completadas. El runner compara el archivo con el HTML generado y falla si se desincronizan. Para regenerarla deliberadamente se usa `ONB_WRITE_EMAIL_SAMPLE=1` en la suite focalizada.

## Límites

El recuento de tareas refleja el estado leído durante la generación del mensaje, no garantiza que continúe igual al abrirlo. La aceptación de `MailApp.sendEmail` tampoco confirma recepción. La allowlist de prueba y las protecciones del transporte no cambian. No se crean eventos, entregas ni correos como parte de esta fase.
