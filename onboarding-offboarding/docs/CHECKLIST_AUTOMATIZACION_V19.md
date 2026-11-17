# Checklist para futura automatización de notificaciones V1.9

**No ejecutar como autorización actual.** Este checklist prepara una fase posterior. La última información real comunicada era `NOTIFICACIONES_V19_ACTIVAS=NO`, `MODO=PRUEBA`, cero triggers y un outbox con 15 eventos históricos pendientes fuera del corte. Codex no volvió a leer Sheets.

## Significados que deben mantenerse separados

- **Motor habilitado manualmente:** `NOTIFICACIONES_V19_ACTIVAS=SI`; permite que una invocación del ciclo llegue al procesamiento. La ejecución manual del ciclo no es selectiva y puede enviar varias entregas elegibles.
- **Triggers instalados:** existe el trigger por tiempo en el inventario de la cuenta creadora. Su existencia no demuestra que el motor esté habilitado, que la configuración sea válida o que una ejecución haya terminado.
- **Automatización operativa:** flag/configuración/corte/destinatarios/triggers autorizados y correctos, permisos vigentes y ejecuciones saludables. No equivale a que haya trabajo en cada ciclo.
- **Transporte completado:** MailApp retornó y el resultado se persistió como `ENVIADA`.
- **Recepción confirmada:** evidencia externa del buzón/trazabilidad; no es inferible del estado `ENVIADA`.

Los triggers previstos por código son `procesarCicloNotificacionesV19` cada 5 minutos y `mantenimientoDiarioV19` diariamente a la hora 07:00 en `America/El_Salvador`. Apps Script puede ajustar la hora real de ejecución; no hay garantía de inmediatez.

## 1. Antes de instalar triggers

- [ ] Aprobar explícitamente que se habilitará automatización en el proyecto de desarrollo; todavía no se autoriza en este documento.
- [ ] Confirmar HEAD/rama/proyecto Apps Script y que no se trabaja contra otro proyecto.
- [ ] Designar una sola cuenta propietaria de ambos triggers; confirmar que esa cuenta puede autorizar los scopes necesarios y permanecer activa.
- [ ] Confirmar que la cuenta designada puede autenticarse como usuario activo y tiene permiso `ADMIN` global (`operacion_id='*'`). El instalador/desinstalador rechaza identidad ausente/no verificable, errores de resolución y cualquier permiso insuficiente antes de llamar a `ScriptApp`.
- [ ] Confirmar que `Session.getActiveUser().getEmail()` está disponible para la cuenta desde el editor. Si devuelve vacío, la operación debe fallar cerrada; no sustituir por `getEffectiveUser()` para autorizar al instalador.
- [ ] Revisar con `resumirPreflightDespachoAutomaticoV19()` y `previsualizarOutboxGeneralV19()` inmediatamente antes de la fase autorizada.
- [ ] Resolver toda inconsistencia, duplicado, evento `ERROR` inesperado, estado `PROCESANDO`, entrega `INCIERTA` o `ENVIANDO` antigua. No resetear esos estados para pasar el checklist.
- [ ] Entender el alcance completo del corte. Mantener excluidos los 15 históricos fuera de corte salvo decisión expresa; cambiar `NOTIFICACIONES_V19_DESDE` puede hacerlos elegibles.
- [ ] Verificar regla, audiencia, permisos operativos y destinatario efectivo para cada candidato. En PRUEBA, correo configurado debe corresponder a allowlist de código y ninguna entrega puede dirigir a destinatarios no autorizados.
- [ ] Confirmar modo, corte UTC válido y flags auxiliares `ALERTAS_V19_ACTIVAS` y `ESTADOS_LABORALES_V19_AUTO`. El trigger diario puede tener efectos propios aunque notificaciones estén apagadas.
- [ ] Confirmar si hay trabajo elegible. “Cero candidatos” es un ciclo válido sin trabajo, no falla de integridad; no ejecutar el worker solo para comprobar que funciona.
- [ ] Revisar UI de Triggers con la cuenta dueña y solicitar revisión de otras cuentas que tengan permiso de instalar triggers: el inventario de una cuenta no ve triggers de otra.
- [ ] Conservar export/captura de diagnósticos, fecha/hora UTC, commit, flags, corte, muestras de IDs e inventario de triggers.
- [ ] Obtener aprobación independiente para cualquier cambio del flag, destinatarios, corte o reglas y para cualquier correo real.

## 2. Durante una instalación controlada (fase futura autorizada)

- [ ] Mantener inicialmente `NOTIFICACIONES_V19_ACTIVAS=NO`.
- [ ] Usar únicamente la cuenta creadora designada.
- [ ] Ejecutar `instalarTriggersNotificacionesV19()` solo tras autorización específica. Es escritura sobre triggers: crea los dos handlers previstos y normaliza duplicados de esos nombres visibles para esa cuenta; no elimina otros handlers.
- [ ] Capturar `{antes, despues}` del log y la salida `verificarTriggersNotificacionesV19()`.
- [ ] En la UI confirmar handler, tipo temporal, intervalo/hora y cuenta creadora. La función de verificación no comprueba horario, solo cantidad por handler.
- [ ] Confirmar que la instalación repetida desde la misma cuenta no agrega duplicados. No repetir desde cuentas distintas: cada cuenta puede poseer triggers invisibles a las demás.
- [ ] No activar el flag como parte de la instalación de triggers.

## 3. Primera ejecución

- [ ] Confirmar en Apps Script → Ejecuciones la primera ejecución de cada handler y su cuenta.
- [ ] Con flag en `NO`, el trigger del ciclo debe informar desactivado y no procesar entregas; registrar resultado como validación de invocación, no como prueba de transporte.
- [ ] El mantenimiento diario se evalúa por separado: confirmar los flags de estados laborales y alertas antes de permitir su ejecución.
- [ ] Antes de habilitar notificaciones, repetir los diagnósticos de solo lectura y cotejar los candidatos, corte, reglas, allowlist y estados.
- [ ] Habilitar motor o hacer una ejecución de ciclo únicamente tras aprobación explícita que defina alcance y destinatario. Un ciclo general puede procesar hasta 20 eventos y hasta 20 entregas; no sirve como operación dirigida a un único evento.
- [ ] Revisar JSON del ciclo: `correlacion_id`, `resultado_final`, eventos seleccionados/materializados, reservas, transporte retornado correctamente, `ERROR`, `INCIERTA`, bloqueos de lock y descartes.
- [ ] No considerar `COMPLETADO_CON_ERRORES` un éxito completo ni `ENVIADA` prueba de recepción.

## 4. Monitoreo posterior

- [ ] En cada ventana de monitoreo revisar Apps Script → Ejecuciones y alertas de fallos dirigidas al creador del trigger.
- [ ] Revisar `resumirPreflightDespachoAutomaticoV19()` para configuración/preparación y `previsualizarOutboxGeneralV19()` para estados e integridad.
- [ ] Distinguir pendientes fuera de corte de pendientes elegibles; no elevar el corte para despejar conteos.
- [ ] Investigar cada `ERROR`, `INCIERTA`, `ENVIANDO` antigua, lock contention repetida, materialización fallida o resultado `COMPLETADO_CON_ERRORES`.
- [ ] No reenviar `ENVIADA`, `INCIERTA` o `DESCARTADA`; no iniciar recuperaciones con edición directa de Sheets.
- [ ] Revisar triggers desde cuenta creadora y verificar que no se hayan instalado desde otra cuenta del proyecto.
- [ ] Conservar IDs/correlaciones y evidencia externa de correo cuando sea necesaria.

## 5. Reversión y apagado

- [ ] Para frenar el envío, cambiar primero `NOTIFICACIONES_V19_ACTIVAS=NO` por el procedimiento administrativo autorizado. Los ciclos siguientes deben quedar desactivados; una ejecución ya en curso puede requerir observación.
- [ ] Confirmar flag apagado mediante diagnóstico de solo lectura.
- [ ] Si se requiere detener invocaciones, ejecutar `desinstalarTriggersNotificacionesV19()` desde la misma cuenta propietaria. Solo quita los handlers V1.9 visibles para esa cuenta; no elimina triggers ajenos ni de otra cuenta.
- [ ] Verificar con `verificarTriggersNotificacionesV19()` y la UI de la cuenta dueña; revisar otras cuentas si existe riesgo de instalación duplicada.
- [ ] Decidir por separado el destino de `mantenimientoDiarioV19`: desinstalar triggers detiene también su invocación por este par; si solo se apaga notificaciones, mantenimiento sigue ejecutándose y puede tener efectos por sus propios flags.
- [ ] Preservar auditorías/outbox y evidencias. Apagar el motor no revierte envíos ni cambia estados históricos.
- [ ] Verificar estado final, errores/INCIERTA y ejecuciones en curso. No borrar eventos/entregas para “limpiar” el tablero.

## Bloqueos pendientes para autorizar automatización

1. Ejecutar diagnóstico actual de Sheets: la evidencia de 18 eventos es previa y no debe tratarse como estado actual.
2. Resolver o aceptar formalmente el alcance de los 15 eventos históricos fuera del corte, sin modificarlos de manera implícita.
3. Verificar con la cuenta dueña que el guard ADMIN global de `instalarTriggersNotificacionesV19()` y `desinstalarTriggersNotificacionesV19()` resuelve su identidad activa y permiso correctamente.
4. Designar un único dueño y comprobar triggers de cuentas con permiso de instalación; `getProjectTriggers()` solo representa triggers de la cuenta actual.
5. Mantener como riesgo pendiente la ausencia de una prueba con dos despachadores completos concurrentes; la prueba real previa solo confirmó contención/liberación de `ScriptLock`.
6. Confirmar flags auxiliares del mantenimiento diario. `NOTIFICACIONES_V19_ACTIVAS=NO` no apaga por sí solo automatización de estados laborales ni evaluación de alertas.
7. Aprobar por separado cualquier habilitación del flag y cualquier alcance de correo. MailApp no acredita recepción final.

## Referencias oficiales

- [Installable triggers de Apps Script](https://developers.google.com/apps-script/guides/triggers/installable)
- [Autorización de servicios](https://developers.google.com/apps-script/guides/services/authorization)
- [OAuth scopes](https://developers.google.com/apps-script/concepts/scopes)
