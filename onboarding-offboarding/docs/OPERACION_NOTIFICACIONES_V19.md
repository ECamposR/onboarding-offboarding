# Operación administrativa de notificaciones V1.9

## Alcance y estado conocido

Este documento describe el código de `v1.9-notifications`; no constituye evidencia de una lectura actual de Sheets. El último estado comunicado por el administrador fue: 18 eventos (15 `PENDIENTE` históricos fuera del corte y 3 `PROCESADO`), 3 entregas `ENVIADA`, cero inconsistencias, `NOTIFICACIONES_V19_ACTIVAS=NO`, modo `PRUEBA` y cero triggers. Confirmar el estado de nuevo antes de cualquier activación.

La prioridad de diagnóstico es conservar evidencia y no tocar estados. `PROCESADO` significa que el evento fue materializado; `ENVIADA` significa que `MailApp.sendEmail()` retornó y el estado se persistió. Ninguno de esos estados demuestra por sí solo que una persona recibió o leyó el correo.

## Inventario de funciones

“ADMIN” indica una comprobación explícita mediante `authExigirAdminGlobal_()`. La protección de permisos de Google Apps Script (por ejemplo, ser editor del proyecto) es distinta y no sustituye esa comprobación.

| Función | Permiso/caller | Inspecciona o modifica | ¿MailApp? | ¿Cambia estado? | ¿Diagnóstico seguro con notificaciones NO? |
|---|---|---|---:|---:|---:|
| `previsualizarOutboxGeneralV19()` | ADMIN global | Esquema, eventos, entregas, reglas, destinatarios, integridad y configuración; lectura | No | No | Sí |
| `resumirPreflightDespachoAutomaticoV19()` | ADMIN global | Elegibilidad, corte, proyección, allowlist, flags y triggers; lectura | No | No | Sí |
| `previsualizarDespachoAutomaticoV19()` | ADMIN global | Preflight detallado de escenarios actual e hipotético; lectura | No | No | Sí |
| `diagnosticarOutboxSalidaEfectivaV19()` | ADMIN global | Integridad del flujo de salida efectiva; lectura | No | No | Sí, limitado a ese evento |
| `diagnosticarIntegridadCircuitoSalidaEfectivaV19()` | ADMIN global | Integridad de configuración y auditoría del circuito de salida; lectura | No | No | Sí, limitado a ese circuito |
| `previsualizarRecuperacionEventosErrorSalidaEfectivaV19()` | ADMIN global | Elegibilidad de recuperación de eventos ERROR de salida efectiva; lectura | No | No | Sí |
| `diagnosticarNotificacionesManualV19()` | Sin guard ADMIN explícito | Resumen de diagnóstico interno; lectura | No | No | Técnicamente sí; preferir funciones protegidas ADMIN para operación |
| `diagnosticarActivacionNotificacionesV19(opciones)` | Sin guard ADMIN explícito; `opciones.ctx` es uso interno de pruebas | Configuración, alertas, reconciliación en modo preview y triggers; lectura | No | No | Sí como lectura, pero no usar como frontera de autorización |
| `verificarTriggersNotificacionesV19()` | Sin guard ADMIN explícito | Cuenta los dos handlers V1.9 visibles para la cuenta actual; lectura | No | No | Sí, pero solo visibilidad de esa cuenta |
| `procesarCicloNotificacionesV19(opciones)` | No exige ADMIN global | Con flag SI materializa eventos y ejecuta worker; si flag NO, devuelve desactivado | **Sí, si llega al worker** | **Sí** | Solo devuelve desactivado cuando flag NO; no es diagnóstico |
| `procesarNotificacionesManualV19()` | No exige ADMIN global | Ejecuta worker global, hasta el límite del motor | **Sí** | **Sí** | No ejecutar como diagnóstico |
| `materializarEventosPendientesManualV19(opciones)` | No exige ADMIN global; exige flag y configuración PRUEBA | Materializa lote elegible, sin worker | No | **Sí** | No |
| `mantenimientoDiarioV19(opciones)` | Trigger/editor; no exige ADMIN global | Sincroniza estados laborales si su flag está SI; evalúa alertas | No | **Puede escribir** estados, auditorías, alertas y eventos según flags | No asumir que es inocuo por `NOTIFICACIONES=NO` |
| `instalarTriggersNotificacionesV19()` | ADMIN global autenticado por `Session.getActiveUser()` | Crea o normaliza los triggers exactos de V1.9 | No directamente | **Sí: modifica triggers** | No |
| `desinstalarTriggersNotificacionesV19()` | ADMIN global autenticado por `Session.getActiveUser()` | Elimina los triggers V1.9 visibles para la cuenta actual | No | **Sí: modifica triggers** | No |
| `notificacionV19RecuperarEventoErrorSalidaInterno_()` | Privada; exige ADMIN y lock | Recuperación individual de evento ERROR `SALIDA_EFECTIVA_CONFIRMADA` | No; no ejecuta worker | **Sí** | No; no hay wrapper público de escritura autorizado |

No se debe ejecutar `procesarCicloNotificacionesV19`, `procesarNotificacionesManualV19`, materializadores, mantenimiento, instaladores ni desinstaladores para “ver qué pasaría”. El preflight y el diagnóstico del outbox son las lecturas adecuadas.

### Diagnóstico recomendado

Para inspección administrativa, ejecutar en este orden:

1. `resumirPreflightDespachoAutomaticoV19()` — resumen compacto de flags, corte, preparación y triggers visibles.
2. `previsualizarOutboxGeneralV19()` — estados físicos, relaciones, destinatarios y anomalías.
3. Si el problema es específicamente una baja, `diagnosticarOutboxSalidaEfectivaV19()` o `previsualizarRecuperacionEventosErrorSalidaEfectivaV19()` según corresponda.

Las dos primeras funciones son de solo lectura y no llaman a MailApp. No hay una función existente que persista un historial propio del último ciclo; para eso se consulta **Apps Script → Ejecuciones** y el JSON emitido por Logger. No inferir el último ciclo únicamente del estado actual del outbox.

## Semántica de estados y actuación

La tabla indica el comportamiento de código conocido. Las ejecuciones reales pueden fallar entre escrituras porque Sheets no ofrece una transacción que abarque todo el ciclo.

### Eventos

| Estado | Significado / cómo se alcanza | Recuperación automática | Acción segura |
|---|---|---|---|
| `PENDIENTE` | Evento creado y aún no materializado. El ciclo selecciona candidatos de origen permitido, posteriores al corte y elegibles por barreras; máximo 20 por ciclo, con cola prioritaria 3:1. | Sí, cuando flag/config/corte permitan el ciclo. Los históricos fuera del corte permanecen pendientes. | Revisar outbox y preflight. No adelantar el corte para “desatascar” históricos sin autorización y análisis de alcance. |
| `PROCESANDO` | Estado reconocido por el catálogo, pero no se encontró una transición normal que lo asigne en el flujo actual. | No se ha demostrado recuperación automática. | Tratar como estado inesperado/atascado: preservar IDs, inspeccionar entrega/auditoría y escalar. No reiniciar a `PENDIENTE`. |
| `PROCESADO` | La materialización terminó según el evento; puede no significar que haya correo o incluso que se haya creado una entrega si la resolución no generó destinatarios. | No se rematerializa normalmente. | Revisar entregas relacionadas. Nunca presentarlo como correo entregado. |
| `ERROR` | Materialización fallida; el ciclo automático solo selecciona eventos `PENDIENTE`, no vuelve a intentar estos eventos. | No para eventos ERROR en general. Existe lógica privada y específica para salida efectiva, no una función manual pública. | Ejecutar `previsualizarRecuperacionEventosErrorSalidaEfectivaV19()` para el tipo admitido. Otros tipos requieren análisis/desarrollo; no cambiar estado manualmente. |
| `DESCARTADO` | Descartado por una condición de negocio/configuración o por alerta obsoleta/no aplicable. | No. | Revisar causa registrada y estado de origen. No reactivar por edición manual. |

### Entregas

| Estado | Significado / cómo se alcanza | Reintento automático | Acción segura |
|---|---|---|---|
| `PENDIENTE` | Entrega materializada que espera reserva. Necesita evento `PROCESADO`, configuración válida, corte, modo y destinatario elegible; PRUEBA requiere allowlist. | Sí, si es elegible y no agotó el máximo de 3 intentos. | Diagnosticar primero regla, destinatario, corte, intento y evento. El worker general puede procesar otras entregas; no usarlo como envío selectivo. |
| `ENVIANDO` | Reserva durable previa a MailApp; incrementa el intento bajo `ScriptLock`. | No mientras conserva la reserva. Si el worker luego la observa con edad ≥20 minutos, la convierte a `INCIERTA`. | No resetear. Revisar hora `procesando_at`, intentos y ejecuciones. Un estado reciente puede indicar worker en curso. |
| `ENVIADA` | MailApp retornó normalmente y el resultado se persistió. | No. | No reenviar. Verificar recepción aparte (buzón o trazabilidad externa); el estado no la confirma. |
| `ERROR` | Fallo clasificado como conocido, por ejemplo email/formato, cuota o rechazo de dirección; máximo 3 intentos antes de descarte. | Puede reintentarse en ciclos ordinarios mientras conserve intentos y siga elegible. | Corregir causa de configuración y usar diagnósticos. No editar intentos/estado ni forzar reenvíos manuales. |
| `INCIERTA` | No se pudo determinar el resultado; incluye fallo al persistir después de MailApp o reserva ENVIANDO antigua. | **No**. | No convertir a `PENDIENTE` ni `ERROR`. Buscar evidencia externa y escalar; no hay operación pública segura para reenvío. |
| `DESCARTADA` | Terminal operativo, por ejemplo intentos agotados o evento de alerta obsoleto. | No. | Conservar historia y causa; recuperación requiere decisión/desarrollo específico. |

Distinciones que no deben mezclarse:

1. Evento `PENDIENTE`: falta materializar reglas/destinatarios en entregas.
2. Evento `PROCESADO` + entrega `PENDIENTE`: materialización hecha; falta transporte.
3. Entrega `ENVIANDO`: reserva tomada, resultado aún no confirmado.
4. Entrega `INCIERTA`: resultado ambiguo, sin reenvío automático.
5. Entrega `ENVIADA`: MailApp retornó y el estado se guardó; no equivale a recepción confirmada.

## Runbook A–I

### A. Inspección diaria de salud

1. Ejecutar `resumirPreflightDespachoAutomaticoV19()`.
2. Ejecutar `previsualizarOutboxGeneralV19()` y revisar conteos, conflictos, ejemplos `ERROR`/`INCIERTA`/`ENVIANDO`, duplicados y corte.
3. Ejecutar `verificarTriggersNotificacionesV19()` solo como inventario de la cuenta actual; comparar además con Apps Script → Triggers.
4. Revisar Apps Script → Ejecuciones para hora/resultado del ciclo y el JSON `RESUMEN_CICLO_NOTIFICACIONES_V19`.
5. No invocar el ciclo o mantenimiento como sustituto del diagnóstico.

### B. No salen notificaciones

Revisar en este orden: flag, modo, corte válido, origen/estado/fecha del evento, integridad, regla, audiencia/permisos, allowlist, estado e intentos de entrega. El modo `PRUEBA` permite transporte solo al correo permitido en código y compatible con el configurado. Que el flag esté `NO` es desactivación intencional, no corrupción. Los 15 eventos históricos fuera del corte del último diagnóstico comunicado no deben incluirse cambiando el corte sin revisión explícita.

### C. Ciclos con errores

Buscar el correlativo y `resultado_final` del JSON del ciclo en Ejecuciones/Logger. `COMPLETADO_CON_ERRORES` puede ser una ejecución de Apps Script técnicamente completada; no significa que todas las etapas estén bien. Revisar `bloqueos_lock`, materializaciones, errores, inciertas y finalizaciones no confirmadas. Un fallo de auditoría no autoriza un nuevo envío. El mantenimiento captura ciertos errores de componentes en su JSON y puede no terminar como excepción de plataforma.

### D. Entregas `INCIERTA`

No volver a ejecutar el worker para esa entrega esperando un reenvío: el estado no es elegible para transporte. Guardar ID de entrega/evento, intento, timestamp, error saneado y correlación de ciclo. Buscar el mensaje en el buzón receptor o evidencia de transporte administrada externamente. Si no puede determinarse si llegó, mantener `INCIERTA` y solicitar decisión/desarrollo. No hay una función pública para reintentarla.

### E. Recuperación según estado

- Evento `ERROR` de salida efectiva: lectura mediante `previsualizarRecuperacionEventosErrorSalidaEfectivaV19()`. La recuperación está encapsulada en servicio privado y no hay wrapper público autorizado; no ejecutar internamente desde el editor.
- Evento `ERROR` de otros códigos: no hay recuperación general segura. Conservar estado y solicitar análisis técnico.
- Entrega `ERROR`: corregir causa demostrable; el ciclo solo reintentará dentro de sus reglas actuales y hasta 3 intentos. No editar directamente.
- `ENVIANDO` con menos de 20 min: esperar/inspeccionar ejecución activa. Con ≥20 min, la siguiente pasada del worker puede marcarla `INCIERTA`; esto no es reenvío. Si flag está `NO`, el ciclo retorna desactivado antes del worker y no se debe asumir que resolverá estas reservas.
- Entrega `INCIERTA`, `ENVIADA` o `DESCARTADA`: no resetear/reabrir.
- Materialización parcial: previsualizar outbox. Para salida efectiva ERROR, usar la previsualización específica; los demás casos carecen de recuperación pública. No duplicar eventos/entregas manualmente.
- Ciclo `COMPLETADO_CON_ERRORES`: revisar desglose; no repetir de forma ciega.
- Lock ocupado una vez: registrar correlación/hora; el ciclo debe indicar bloqueo y no fingir que procesó trabajo. Contención repetida requiere revisar solapamientos y ejecuciones. La prueba real de B2D20B validó exclusión del lock solamente, no dos workers completos.
- Fallo diario: consultar salida JSON y Ejecuciones. No repetir `mantenimientoDiarioV19()` sin analizar efectos de flags laborales/alertas.
- Rechazo allowlist: corregir configuración/código autorizado y repetir preflight; el rechazo previo a reserva no debe dejar `ENVIANDO`. Antes de transporte existe revalidación. No ampliar allowlist para resolver un caso sin autorización.
- Regla/destinatario faltante: diagnosticar reglas/audiencia; el evento puede quedar `ERROR`, y cambiar la regla no vuelve a hacer candidato al evento automáticamente.
- Flag apagado inesperadamente: mantener apagado mientras se investiga; no activar desde el diagnóstico.

### F. Suspender procesamiento

1. La acción más rápida para parar el worker es fijar `NOTIFICACIONES_V19_ACTIVAS=NO` en Configuracion mediante el procedimiento administrativo autorizado. El siguiente ciclo no llama al worker.
2. Para detener las invocaciones periódicas, ejecutar `desinstalarTriggersNotificacionesV19()` desde el editor con la cuenta dueña designada, después de confirmar que se pretende retirar ambos triggers V1.9.
3. Confirmar desde la cuenta dueña con `verificarTriggersNotificacionesV19()` y la UI.
4. Revisar por separado `ALERTAS_V19_ACTIVAS` y `ESTADOS_LABORALES_V19_AUTO`: apagar notificaciones no desactiva las funciones del trigger diario.

No se ejecutó ni se autoriza esta secuencia en esta fase.

### G. Preparar reactivación

Seguir `CHECKLIST_AUTOMATIZACION_V19.md`. Empezar por lecturas; resolver errores, inciertas, configuración/corte, allowlist y propiedad de triggers antes de cambiar flag. No llamar a `procesarCicloNotificacionesV19()` para una prueba genérica si existen otros candidatos; el ciclo no es selectivo.

### H. Triggers faltantes o duplicados

`verificarTriggersNotificacionesV19()` cuenta los handlers exactos visibles para la cuenta invocante. Si detecta duplicados propios, el instalador normaliza eliminando extras de esos nombres; si falta un handler, lo crea. Pero el instalador no verifica la periodicidad de triggers ya existentes. La desinstalación elimina solo esos dos nombres visibles a esa cuenta y deja handlers ajenos.

Apps Script no permite que una cuenta vea los triggers instalables creados por otra. Elegir un único dueño, revisar UI → Triggers con las cuentas que tengan capacidad de instalación y no ejecutar desde otra cuenta para “completar” el conteo. Si el horario no coincide, inspección administrativa antes de instalar/desinstalar.

Ambas funciones llaman a `authExigirAdminGlobal_()` antes de consultar o modificar `ScriptApp`. El helper identifica al operador con `Session.getActiveUser().getEmail()` vía `authEmailActual_()`; si el correo está vacío/no verificable, el usuario no existe o está inactivo, falla la resolución de permisos, o no hay permiso `ADMIN` con alcance `*`, la operación se rechaza antes de cualquier llamada a `ScriptApp`. No se usa `Session.getEffectiveUser()` para autorizar al operador porque esa identidad puede ser la cuenta que ejecuta bajo el trigger, no quien inició una operación manual.

En Apps Script, la disponibilidad de `getActiveUser().getEmail()` depende del contexto y de las políticas del dominio. La documentación indica que generalmente está disponible cuando el desarrollador ejecuta el script o los usuarios pertenecen al mismo dominio; no es una garantía universal. Si el editor devuelve identidad vacía, el comportamiento deliberado es denegar. El administrador debe ejecutar estas operaciones desde una cuenta Workspace reconocida por la aplicación y con permiso ADMIN global.

Los handlers `procesarCicloNotificacionesV19` y `mantenimientoDiarioV19` no llaman a `authExigirAdminGlobal_()`: son entradas automáticas y no deben depender de una sesión interactiva. Apps Script ejecuta un trigger instalable bajo la autorización de quien lo creó. La cuenta dueña debe autorizar scopes y conservar acceso. Esto es distinto del permiso ADMIN que se exige al instalar o retirar triggers.

### I. Evidencias a conservar

Guardar JSON de preflight y outbox con fecha UTC, versión/commit, correlaciones de ciclo, IDs de eventos/entregas afectados, estados antes/después, intento, error saneado, captura o exportación del panel Ejecuciones, inventario de triggers por cuenta y evidencia externa de recepción si existe. No almacenar cuerpos de correo, tokens ni datos personales no necesarios.

## Mantenimiento diario

`mantenimientoDiarioV19()` no es un diagnóstico: según `ESTADOS_LABORALES_V19_AUTO`, puede actualizar estado laboral/movimientos y auditoría; además evalúa alertas, y `ALERTAS_V19_ACTIVAS` determina su actividad. Con ambas funciones desactivadas, el efecto esperado es limitado, pero hay que mirar esos flags; `NOTIFICACIONES_V19_ACTIVAS=NO` no garantiza por sí mismo que el mantenimiento carezca de escrituras.

En el worker, `notificacionV19ResolverEnviosAntiguos_()` aplica el umbral de 20 minutos a `ENVIANDO` y mueve la entrega a `INCIERTA`; no reenvía. La ruta normal del ciclo invoca esa resolución como parte del worker, por lo que con notificaciones apagadas no debe asumirse que una reserva antigua se convertirá durante ese ciclo desactivado. Repetir mantenimiento es idempotente respecto de las entregas terminales y de una entrega que ya pasó a `INCIERTA`, pero puede ejecutar otras tareas según flags.

## Límites conocidos antes de automatizar

- Falta la prueba de dos despachadores completos concurrentes; la exclusión mutua real de `ScriptLock` sí se comprobó por separado.
- El historial del último ciclo reside en ejecuciones/logs de Apps Script, no en una tabla durable consultada por los diagnósticos.
- `getProjectTriggers()` no ofrece vista global de triggers de otras cuentas.
- Las funciones de instalación/desinstalación no validan rol ADMIN de aplicación.
- El ciclo procesa hasta 20 eventos y hasta 20 entregas por pasada; 3:1 prioriza, no garantiza inmediatez ni orden temporal absoluto.
- `MailApp` no confirma entrega al buzón; revisar evidencia externa.
- Los 15 eventos históricos fuera de corte comunicados deben revisarse en preflight antes de cualquier cambio de corte.

## Fuentes oficiales sobre triggers y permisos

- [Installable triggers](https://developers.google.com/apps-script/guides/triggers/installable): los triggers ejecutan como la cuenta creadora; cada cuenta mantiene sus propios triggers; frecuencia horaria puede ajustarse; errores y logs se revisan en Ejecuciones.
- [Session](https://developers.google.com/apps-script/reference/base/session): `getActiveUser()` identifica al usuario actual cuando la política lo permite; `getEffectiveUser()` devuelve la identidad bajo cuya autorización se ejecuta el script (en un trigger, su creador).
- [Autorización de Apps Script](https://developers.google.com/apps-script/guides/services/authorization) y [scopes](https://developers.google.com/apps-script/concepts/scopes): revisar autorización/scopes de la cuenta que instalaría los triggers.
