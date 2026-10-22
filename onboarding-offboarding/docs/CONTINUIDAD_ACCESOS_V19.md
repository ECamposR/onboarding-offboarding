# Continuidad de accesos V1.9 — capa de negocio

## Estado

**Implementado en código y pruebas locales; no migrado ni activado en el Spreadsheet.** No hay interfaz, endpoint RPC, acción automática al crear offboarding ni conexión con sistemas externos. `PROCEDIMIENTOS_V19_ACTIVO` sigue `NO`; por ello las mutaciones internas se bloquean en el entorno actual.

## Relación con el esquema existente

`Accesos` representa el estado compartido actual de la cuenta por persona y sistema; puede contener varias cuentas del mismo sistema. La continuidad no actualiza esa fila. Cada registro nuevo se enlaza por `movimiento_baja_id` y `acceso_id`, con unicidad lógica por ese par. `persona_id`, `operacion_id`, `sistema_id`, `movimiento_alta_origen_id` y el estado de origen se guardan como claves/snapshot para comprobar alcance y mantener trazabilidad. No se copia `usuario_sistema`, contraseña, token ni secreto. `Auditoria` conserva cada decisión histórica; el ledger guarda un marcador de última auditoría para completar un registro interrumpido.

La hoja aditiva `ContinuidadAccesos` contiene, en orden:

`continuidad_id`, `movimiento_baja_id`, `acceso_id`, `persona_id`, `operacion_id`, `sistema_id`, `estado_acceso_origen`, `movimiento_alta_origen_id`, `estado_aseguramiento`, `actuacion_seguridad`, `asegurado_por`, `asegurado_at`, `estado_continuidad`, `autorizacion_requerida`, `rol_aprobador`, `regla_hito_id`, `alcance_regla_tipo`, `alcance_regla_id`, `estado_autorizacion`, `solicitud_tipo`, `custodio_email`, `custodio_propuesto_email`, `justificacion`, `proxima_revision`, `proxima_revision_propuesta`, `solicitada_por`, `solicitada_at`, `decidida_por`, `decidida_at`, `motivo_decision`, `liberada_por`, `liberada_at`, `destino_final`, `destino_final_propuesto`, `destino_final_estado`, `creado_por`, `creado_at`, `actualizado_por`, `actualizado_at`, `ultima_accion`, `ultimo_estado_anterior`, `ultima_auditoria_id`, `ultima_auditoria_accion`, `ultima_auditoria_anterior_json`, `ultima_auditoria_nuevo_json`, `ultima_auditoria_motivo`.

El Spreadsheet de desarrollo fue confirmado posteriormente por el usuario en esquema 1.6.0 y 27 hojas. La Fase 2H no requiere una migración de esquema. El código de configuración está preparado, pero no se ha aplicado a Google Sheets ni se ha activado el motor.

## Estados y reglas

- Aseguramiento personal: `PENDIENTE` → `ASEGURADO`, con actuación declarada, actor y fecha explícitos. El sistema no infiere aseguramiento desde `Accesos.estado`.
- Continuidad: `NO_SOLICITADA` → `SOLICITADA` → `EN_CONTINUIDAD`; una solicitud puede esperar aseguramiento o autorización. También puede terminar en `RECHAZADA` o pasar a `LIBERADA` después de aprobación y ejecución técnica explícitas. `LIBERADA` no afirma que el proveedor haya desactivado o transferido el recurso.
- Autorización: `NO_REQUERIDA`, `PENDIENTE`, `AUTORIZADA` o `RECHAZADA`, capturada por cuenta incluso en lote.
- `EN_CONTINUIDAD` requiere aseguramiento explícito y que la regla indique aprobación no requerida o que conste aprobada.
- Se requiere custodio de usuario activo con alcance en la operación, justificación y fecha de próxima revisión no anterior al día local de la operación.
- Renovar revisión no realiza acciones automáticas. Con autorización pendiente se conserva la continuidad vigente hasta decidir.
- Cambios de custodio pendientes mantienen al custodio actual; liberación pendiente mantiene la cuenta en continuidad. La liberación autorizada registra el destino como `PENDIENTE_RESOLUCION`; no confirma desactivación técnica o transferencia.

Solo se admiten solicitudes para estados actuales `HABILITADO` o `BAJA_SOLICITADA`. `REPORTADO`, `POR_VERIFICAR` y `REVOCADO` requieren primero resolver el estado real de la cuenta fuera de este servicio.

## Configuración y permisos

Acciones responsables aceptadas para esta capa:

- `ASEGURAR_ACCESO_PERSONAL`
- `SOLICITAR_CONTINUIDAD_ACCESO`
- `REVISAR_CONTINUIDAD_ACCESO`
- `CAMBIAR_CUSTODIO_CONTINUIDAD`
- `LIBERAR_CONTINUIDAD_ACCESO`
- `EJECUTAR_CAMBIO_CUSTODIO_CONTINUIDAD`
- `EJECUTAR_LIBERACION_CONTINUIDAD`

La Fase 2H prepara 49 reglas explícitas por operación: IT para aseguramiento personal y para ejecución técnica de cambio de custodio/liberación; RRHH o GERENCIA, según la matriz aprobada, para solicitar continuidad, administrar revisiones, registrar cambios de custodio y registrar liberaciones. No modifica las 72 reglas actuales. La aplicación administrativa todavía no se ejecutó. El servicio rechaza fallback legacy para acciones nuevas. La autorización de conservación usa las siete reglas existentes de `CONTINUIDAD_SOLICITADA`; no se duplican. La propuesta agrega 14 reglas `ReglasHitos` nominativas para cambio de custodio y liberación, siete por condición. La resolución por cuenta prefiere `sistema_id` exacto y después la regla genérica del mismo alcance; entre alcances mantiene OPERACION > PERFIL > GENERAL. Una regla determina autoridad, pero no concede permisos backend. Responsable administrativo, autorizador nominativo, ejecutor técnico y custodio son funciones separadas. Si falta una regla, hay duplicidad o rol inválido, la mutación se bloquea.

El actor también necesita permiso backend para el rol configurado y la operación. ADMIN global conserva exactamente la excepción existente de `authTienePermisoContextoV18_`; configurar responsables no concede permisos. La autenticación del custodio exige un usuario activo de la app con alcance a esa operación. No hay regla global TI+Gerencia: el hito configura si requiere aprobación y qué rol aprueba.

## Servicios internos disponibles

Declarados con sufijo `_` y no publicables mediante `google.script.run`:

- `continuidadV19ListarRecursos_(ctx, movimientoId)` — solo lectura, verifica acceso por operación, devuelve una fila por cuenta y no crea ledger.
- `continuidadV19AsegurarAcceso_(movimientoId, accesoId, actuacion, evidencia)`.
- `continuidadV19SolicitarLote_(movimientoId, solicitudes)` — cada elemento `{acceso_id, custodio_email, justificacion, proxima_revision}`.
- `continuidadV19AutorizarLote_(movimientoId, decisiones)` — cada elemento `{acceso_id, decision: 'AUTORIZAR'|'RECHAZAR', motivo}`; rechazo exige motivo.
- `continuidadV19Revisar_(movimientoId, accesoId, {proxima_revision})`.
- `continuidadV19CambiarCustodio_(movimientoId, accesoId, email, justificacion)`.
- `continuidadV19Liberar_(movimientoId, accesoId, destino, justificacion)`.
- `continuidadV19EjecutarCambioCustodio_(movimientoId, accesoId, evidencia)`.
- `continuidadV19EjecutarLiberacion_(movimientoId, accesoId, evidencia)`.

Todas las mutaciones usan `ScriptLock`, validan movimiento OFFBOARDING en `EN_BAJA`, flags, rol y alcance, leen el estado bajo lock y validan un lote completo antes de escribir. Un lote mantiene resultado individual por cuenta; si hay error de validación, no escribe ninguna fila. Aseguramiento y ejecución técnica requieren evidencia textual acotada, sin secretos. La aprobación de un cambio de custodio o liberación solo registra la decisión; no muta el custodio efectivo ni libera la continuidad. La acción técnica separada de IT requiere decisión empresarial aprobada (o regla válida `NO_REQUERIDA`) y registra actor y evidencia en `Auditoria`. El cambio de custodio efectivo sucede al ejecutar IT. La liberación deja `destino_final_estado=PENDIENTE_RESOLUCION`, y no declara desactivación externa confirmada. La consulta no muta. No hay llamada a MailApp ni creación de eventos de notificación.

## Recuperación

Sheets no brinda transacciones multihoja. El servicio escribe ledger con un ID de auditoría y luego agrega eventos a `Auditoria`. Si falla la segunda etapa, el error identifica la recuperación; el próximo intento primero completa los eventos cuyo ID quedó marcado y después revalida la solicitud. Los IDs de auditoría evitan duplicados. No se hace rollback automático. Tras un error de escritura parcial, revisar la fila de `ContinuidadAccesos` y su `ultima_auditoria_id` antes de decidir una operación distinta.

## Integración pendiente

Antes de habilitar el servicio deben instalarse y revisarse las reglas de la Fase 2H en Sheets, integrarse una interfaz y permisos específicos para RRHH, IT y Gerencia, e inicializar el ledger al crear o asociar el offboarding. El usuario confirmó esquema 1.6.0; Fase 2H no requiere migración. Esta fase no cambia `OFF-2026-0001` ni adapta movimientos abiertos. Continúan fuera de alcance confirmación de baja laboral, acciones externas, cierres operativo/definitivo, excepciones e incidencias.

## Ticket conjunto de baja externa

`BajasProveedorV19.js` mantiene un servicio interno aún no conectado a la Web App. `ReglasProveedor` configura aplicabilidad por OPERACIÓN > PERFIL > GENERAL, sin defaults. El conjunto indivisible incluye como mínimo `CORREO`, `PROKEY`, `PROCLOUD`, `ACADEMIA` y `SALESFORCE`; sistemas adicionales administrados por el franquiciante solo se incluyen mediante una asociación explícita válida en Sheets. La cabecera por movimiento conserva la lista resuelta, decisión SI/NO de redireccionamiento, referencia manual del ticket y confirmaciones independientes. SI exige destinatario autorizado dentro del alcance; NO queda `NO_APLICA`. Conservación solicitada/activa bloquea marcar el ticket como enviado. Accesos no asegurados se informan como riesgo y no se marcan automáticamente. No se envía nada al proveedor ni se modifica `Accesos`.

## Verificación manual futura

El usuario confirmó posteriormente siete reglas de proveedor ya instaladas, esquema 1.6.0 y siete reglas de autorización inicial `CONTINUIDAD_SOLICITADA`. `resumenConfiguracionContinuidadFase2HV19()` (ADMIN global) es el diagnóstico propuesto, compacto y de solo lectura. `aplicarConfiguracionContinuidadFase2HV19()` está preparada para agregar las reglas de responsabilidad faltantes y 14 hitos, bajo lock, auditoría e idempotencia; no se ha ejecutado. No llamar a la función de aplicación hasta revisar el resumen real y autorizar expresamente la escritura.

## Fase 2H — configuración preparada, aún no instalada

La propuesta agrega 49 reglas `OPERACION`: siete acciones por cada una de las siete operaciones. `ASEGURAR_ACCESO_PERSONAL`, `EJECUTAR_CAMBIO_CUSTODIO_CONTINUIDAD` y `EJECUTAR_LIBERACION_CONTINUIDAD` corresponden a IT. Las cuatro acciones administrativas corresponden a RRHH en SV-SS y las operaciones mexicanas; GERENCIA corresponde a SV-SA y SV-SM. México conserva el carácter provisional de la política empresarial. No hay regla GENERAL/PERFIL que otorgue responsabilidad a operaciones futuras.

Las siete reglas existentes para conservación permanecen intactas. Se proponen 14 hitos adicionales, jefe inmediato nominativo para `CAMBIO_CUSTODIO_SOLICITADO` y `LIBERACION_CONTINUIDAD_SOLICITADA`. La nueva responsabilidad técnica de IT no se confunde con aprobación empresarial. El motor continúa desactivado; por tanto, ningún servicio está habilitado para la operación real.

La notificación prioritaria a IT tras confirmar una salida efectiva no está implementada. La fecha programada no genera confirmación ni evento automático. La siguiente integración deberá introducir una actuación humana/evento explícito, destinatarios basados en permisos y una notificación no sensible; esta fase no envía ni programa mensajes.

La autoridad nominativa de jefatura está implementada mediante `Personas.jefe_inmediato_usuario_id`, snapshot verificado del movimiento y `Usuarios.usuario_id`. Las siete reglas de `CONTINUIDAD_SOLICITADA` fueron instaladas antes de esta fase. El código de Fase 2H prepara otras 14 reglas para cambio de custodio/liberación; todavía no se instalaron. Un movimiento sin identidad verificada o con discrepancia no puede originar una aprobación de jefe.
