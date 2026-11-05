# Previsualización general del outbox V1.9

`previsualizarOutboxGeneralV19()` es una función ADMIN de solo lectura. Muestra conteos por tipo/estado, inconsistencias con una muestra máxima de 20, el evento de `OFF-2026-0007`, el lote de hasta 20 eventos que el selector actual elegiría, las reglas y audiencias aplicables, destinatarios resueltos con una muestra acotada y entregas pendientes que podrían reservarse. Distingue eventos pendientes de materialización de entregas pendientes de envío. No crea entregas, no cambia estados, no escribe auditoría y no llama MailApp.

Los destinatarios resueltos aparecen en el registro de ejecución para que el administrador pueda comprobar la configuración. El registro debe tratarse como información administrativa sensible y compartirse con cuidado. En modo `PRUEBA`, la audiencia/reglas se muestran como resolución configurada, mientras que la entrega real proyectada apunta al correo de prueba configurado; en modo `PRODUCCION`, se proyectan los destinatarios resueltos por las reglas.

## Futuro envío único de prueba

No ejecutar `procesarNotificacionesManualV19()` ni `procesarCicloNotificacionesV19()` para probar un único correo: ambos pueden seleccionar eventos y entregas pendientes de todo el proyecto, hasta el límite configurado. El primero es invocable manualmente; la ausencia de triggers solo evita el procesamiento automático, no convierte esos handlers en seguros para una prueba individual.

Antes de un envío real debe diseñarse una operación administrativa aparte, limitada a un `evento_id` exacto y a una única entrega nueva. El procedimiento futuro debe:

1. Requerir ADMIN global y un identificador de evento explícito; no aceptar un email o permiso del cliente como autoridad.
2. Revalidar bajo `ScriptLock` evento, confirmación, auditoría, regla, audiencia/miembro IT activo, permisos por operación y destinatario exacto.
3. Verificar que no existan otras entregas candidatas, duplicados ni estados `ENVIANDO`, `ENVIADA` o `INCIERTA` para el evento.
4. Exigir que el destinatario coincida con un destinatario de prueba autorizado expresamente antes del envío y dejar constancia del modo y dirección prevista en una previsualización previa.
5. Reservar y procesar únicamente esa entrega. No drenar la cola global ni alterar otros eventos.
6. Conservar `INCIERTA` sin reenvío automático. `ENVIADA` solo acredita que MailApp retornó; no demuestra recepción.

Esa operación y cualquier envío real requieren una autorización posterior independiente. Esta fase no activa notificaciones, no instala triggers y no ejecuta el despachador.
