# Procedimientos configurables V1.9

## Situación y compatibilidad

Las tareas actuales se generan desde `Plantillas` al crear onboarding u offboarding y se materializan en `Tareas`. `ReglasResponsables` ya contiene reglas por `operacion_id` y `accion`; sus IDs y filas no se sustituyen. `Movimientos.perfil` ya representa `TECNICO`/`NO_TECNICO`, por lo que el perfil operativo nuevo usa un campo separado.

El nuevo modelo permanece apagado con `Configuracion.PROCEDIMIENTOS_V19_ACTIVO=NO`. En ese modo los generadores conservan el camino actual. Cuando un administrador habilite el modelo, los ajustes se evalúan solo durante la creación de un movimiento y las tareas resultantes quedan materializadas. No se releen ni regeneran tareas de movimientos existentes. El snapshot de configuración se escribe en el movimiento nuevo; la migración deja vacíos esos campos en movimientos anteriores.

## Esquema

El usuario confirmó que el Spreadsheet de desarrollo ya tiene esquema `1.4.0`, 27 hojas y cero errores estructurales. Esta fase no agrega esquema ni modifica datos reales.

| Hoja | Columnas | Uso |
| --- | --- | --- |
| `PerfilesProceso` | `perfil_proceso_id`, `codigo`, `nombre`, `descripcion`, `activo` | Registros editables que agrupan operaciones. |
| `AjustesPlantillas` | `ajuste_id`, `alcance_tipo`, `alcance_id`, `tipo_movimiento`, `accion`, `codigo_tarea`, `atributos_json`, `activo`, `comentario` | Ajustar, agregar o excluir tareas declarativamente. |
| `ReglasHitos` | Columnas anteriores más `sistema_id` | Reglas de autorización por hito. Un sistema específico reemplaza al genérico en el mismo alcance; se evalúa primero OPERACIÓN, luego PERFIL y GENERAL. |
| `ContinuidadAccesos` | `continuidad_id`, `movimiento_baja_id`, `acceso_id`, `persona_id`, `operacion_id`, `sistema_id`, snapshot de estado de origen, aseguramiento, autorización, solicitud, custodio, revisión, destino, auditoría de última transición | Ledger por cuenta y movimiento de baja; conserva el vínculo al `acceso_id` original sin actualizar la fila compartida de `Accesos`. |
| `ReglasProveedor` | `regla_proveedor_id`, `alcance_tipo`, `alcance_id`, `proveedor_codigo`, `aplicable`, `sistemas_ids_json`, `activo`, `comentario` | Configura por OPERACIÓN/PERFIL/GENERAL la aplicabilidad del procedimiento conjunto y el grupo indivisible de sistemas. Sin reglas semilla. |
| `SolicitudesBajaExterna` | `solicitud_id`, `movimiento_id`, `persona_id`, `operacion_id`, proveedor/sistemas, estado y referencia de ticket, decisión/datos de redireccionamiento, confirmaciones separadas, snapshot de riesgos y auditoría | Un registro por solicitud/movimiento. No crea tickets por sistema ni invoca al proveedor. |

Cambios aditivos:

- `Operaciones.perfil_proceso_id` enlaza operación y perfil.
- `Movimientos.perfil_proceso_id` y `Movimientos.procedimiento_snapshot_json` guardan el perfil y snapshot aplicados al crear un movimiento con el modelo activo.
- `Configuracion.PROCEDIMIENTOS_V19_ACTIVO` inicia en `NO`.
- `ReglasHitos.sistema_id` se agrega al final del esquema 1.3; la migración no reescribe filas anteriores.
- `ReglasProveedor` y `SolicitudesBajaExterna` son hojas nuevas sin filas semilla; no generan seguimiento retroactivo.

Los perfiles iniciales son `PP-SV-SS`, `PP-SV-SA-SM` y `PP-MX`. El instalador vincula los siete IDs de operación aprobados; los registros se pueden editar luego en Sheets. Las filas de operaciones existentes se conservan y solo se rellena el vínculo nuevo cuando está vacío.

## Herencia y ajustes

Las plantillas existentes siguen siendo la base. Los ajustes se aplican en orden `GENERAL`, `PERFIL`, `OPERACION`. `MODIFICAR` fusiona solamente las propiedades presentes en `atributos_json`; una propiedad ausente conserva su valor heredado. `EXCLUIR` quita el código de tarea efectivo. `AGREGAR` crea una tarea con ese código y las propiedades mínimas requeridas.

Ejemplo de cambio de una sola propiedad:

```json
{"desfase_dias":-3}
```

Ejemplo de exclusión: `accion=EXCLUIR`, con `atributos_json` vacío y el `codigo_tarea` heredado. Ejemplo de alta: `accion=AGREGAR` y un objeto JSON con `descripcion`, `categoria`, `regla_responsable`, `momento`, `obligatoria` y `desfase_dias`; puede incluir también criticidad, dependencia, sistema y condición.

El evaluador valida tipos, campos permitidos, referencias de operación/perfil/sistema, duplicados, códigos de tarea, dependencias y responsables por operación. JSON se parsea como datos; no se interpreta ni ejecuta código. Las condiciones aceptadas son códigos reconocidos por los motores actuales.

## Responsabilidades y snapshots

Las responsabilidades por acción se resuelven en `ReglasResponsables`. Un ajuste de plantilla por perfil u operación puede sustituir `regla_responsable` en una tarea concreta; luego se resuelve la regla configurada para esa acción. La matriz de permisos del usuario y los responsables ya asignados a movimientos existentes no cambian.

### Responsabilidades configurables

`ReglasResponsables` conserva sus cuatro columnas originales y añade `alcance_tipo`, `alcance_id` y `activo`. Una fila es legacy únicamente cuando ambos campos de alcance están vacíos; en esas filas `activo` no tiene semántica (incluidos blanco, casilla desmarcada o `FALSE`) y no afecta su validez ni resolución. Las filas nuevas deben declarar un alcance completo `GENERAL`, `PERFIL` u `OPERACION`, y requieren `activo` booleano. Su resolución sigue `OPERACION > PERFIL > GENERAL` y fusiona los atributos definidos en cada nivel. En una fila explícita, un atributo vacío hereda su valor del nivel inferior; `activo=FALSE` desactiva esa regla y deja continuar la herencia. Una regla explícita incompleta o con alcance inválido no se trata como legacy: se diagnostica como error. Las reglas legacy sirven como valor base de compatibilidad y nunca alteran permisos del usuario. El diagnóstico identifica por separado el origen del rol y de la selección manual.

La fase de normalización propuso 24 filas para las seis acciones históricas; la normalización se ejecutó y verificó en el Spreadsheet por separado. La nueva hoja agrega acciones declarativas para asegurar, solicitar/revisar, cambiar custodio y liberar continuidad. Esas acciones no tienen responsables semilla: una operación que no tenga una regla explícita aplicable queda bloqueada.

`diagnosticarResponsabilidadesV19()` es un diagnóstico administrativo de solo lectura que resume el flag, número de reglas, rol efectivo y procedencia por operación/acción, además de errores de validación. Con el flag en `NO`, las 42 filas legacy siguen siendo la fuente de resolución y la ausencia de reglas explícitas se informa como advertencia, no como error. Las reglas explícitas se validan aunque el motor esté apagado, pero no se aplican en ese modo.

El snapshot registra el perfil, los ajustes aplicados, tareas efectivas y reglas declarativas de hitos, sin datos personales. Las filas de `Tareas` conservan además la descripción, responsabilidad, fecha y obligatoriedad ya materializadas. Cambios futuros en Sheets no alteran esos movimientos.

### Autorización por sistema

La autorización de continuidad se resuelve por cada cuenta usando el `sistema_id` del acceso. En cada alcance se prefiere una regla con ese `sistema_id`; si no existe, se usa la regla genérica del mismo alcance; después se continúa de OPERACIÓN a PERFIL y GENERAL. Por ejemplo, una regla genérica de OPERACIÓN vence una regla específica de sistema en PERFIL; una regla de sistema en OPERACIÓN vence una genérica de OPERACIÓN. La regla determina si se exige autorización y el rol aprobador; el responsable que ejecuta la acción y el custodio son campos/conceptos separados. Configurar una regla no concede permiso al actor. Las solicitudes y decisiones en lote conservan una transición y una auditoría por cuenta.

## Continuidad de cuentas: límites de esta fase

`ContinuidadAccesosV19.js` agrega servicios internos no publicados por la Web App. `continuidadV19ListarRecursos_()` es de solo lectura y obtiene una fila por `acceso_id`, incluso si una persona tiene varias cuentas del mismo sistema. Nunca copia `usuario_sistema` ni credenciales. No modifica `Accesos`, `Personas`, `Movimientos` ni `Tareas`.

Las mutaciones internas requieren offboarding abierto en `EN_BAJA`, acceso del ejecutor a la operación, una regla explícita en `ReglasResponsables`, `PROCEDIMIENTOS_V19_ACTIVO=SI` y, cuando aplique, una regla `CONTINUIDAD_CUENTA` en `ReglasHitos`. No se han creado reglas de responsable ni de hito por defecto. Con el valor actual `NO`, todos los servicios de escritura fallan de forma cerrada; el servicio no está conectado a endpoints ni a controles UI.

## Ticket conjunto Argentina/franquiciante

`BajasProveedorV19.js` implementa servicios internos sin endpoints Web. El motor conserva la resolución genérica OPERACIÓN > PERFIL > GENERAL, sin defaults. La configuración inicial aprobada se limita, mediante siete reglas explícitas OPERACION, a `SV-SS`, `SV-SA`, `SV-SM`, `MX-AGS`, `MX-GPE`, `MX-01` y `MX-02`; cada una incluye el grupo indivisible `CORREO`, `PROKEY`, `PROCLOUD`, `ACADEMIA` y `SALESFORCE`. La herramienta administrativa no crea reglas GENERAL ni PERFIL. Las operaciones futuras requieren configuración explícita antes de tramitar un ticket. Otros recursos del franquiciante, como `USUARIO-TEC` o `PROKEY-ROUTE`, no se incluyen por inferencia.

`SolicitudesBajaExterna` mantiene una sola cabecera por movimiento. `PREPARACION` registra la decisión SI/NO de redireccionamiento; SI exige un destinatario usuario autorizado con alcance en la operación. `ENVIADA` solo se registra manualmente con referencia externa; no se llama al proveedor. Baja externa y redireccionamiento tienen estados/fechas/responsables de confirmación independientes. NO deja redireccionamiento como `NO_APLICA`. Una conservación `SOLICITADA` o `EN_CONTINUIDAD` en cualquier cuenta del grupo permite preparar borrador, pero bloquea registrar el ticket como enviado hasta resolver el conflicto explícitamente. Las cuentas no aseguradas se reportan como riesgo y no se marcan aseguradas automáticamente.

El servicio exige reglas explícitas de responsable para cada acción nueva y el flag activo. No hay responsables ni reglas de proveedor semilla. Las mutaciones se mantienen bloqueadas con `PROCEDIMIENTOS_V19_ACTIVO=NO`; no existe interfaz, envío automático, integración externa, cierre, modificación de `Accesos` ni notificación. `diagnosticarBajasProveedorV19()` es ADMIN global y solo lectura.

El ledger separa `estado_aseguramiento` de `estado_continuidad` y de `estado_autorizacion`. Los estados son: aseguramiento `PENDIENTE/ASEGURADO`; continuidad `NO_SOLICITADA/SOLICITADA/EN_CONTINUIDAD/RECHAZADA/LIBERADA`; autorización `NO_REQUERIDA/PENDIENTE/AUTORIZADA/RECHAZADA`. La solicitud puede preceder el aseguramiento, pero `EN_CONTINUIDAD` requiere aseguramiento explícito y autorización resuelta. La fuente original solo se lee; se admiten solicitudes para cuentas `HABILITADO` o `BAJA_SOLICITADA`, no para `REPORTADO`, `POR_VERIFICAR` o `REVOCADO`.

La autorización se resuelve desde `ReglasHitos` con precedencia OPERACIÓN, PERFIL y GENERAL. Se requiere una regla explícita para conservación, cambio de custodio y liberación, aunque indique `aprobacion_requerida=FALSE`; no se infiere una política de aprobación. Aprobaciones por lote mantienen filas y decisiones individuales. Las revisiones vencidas no ejecutan acciones automáticas. Liberar solo registra `destino_final_estado=PENDIENTE_RESOLUCION`; no afirma que una desactivación, transferencia o resolución administrativa haya ocurrido.

Cada transición efectiva escribe auditoría en `Auditoria`. Si el ledger se escribe y Auditoria falla, el registro guarda un marcador de recuperación; reintentar una operación permite completar el evento faltante sin duplicarlo. Sheets no ofrece transacciones ACID entre hojas: se informará el fallo y se deberá revisar la fila del ledger y auditoría antes de reintentar con otra decisión.

Siguen fuera de alcance la interfaz, integración con creación del offboarding, confirmación de acciones externas, cierre operativo/definitivo, excepciones, alertas/notificaciones y resolución posterior de los destinos.

## Configuración de fase 2C

El diagnóstico propone siete filas explícitas `OPERACION`, una por cada operación aprobada, con `sistemas_ids_json=["CORREO","PROKEY","PROCLOUD","ACADEMIA","SALESFORCE"]`. Reglas GENERAL activas o reglas PERFIL activas que habiliten el procedimiento se consideran conflictos porque extenderían su alcance. La aplicación inicial también se bloquea si aparecen operaciones activas adicionales inesperadas. No se proponen reglas en `ReglasHitos` ni responsables de continuidad.

`Personas` no tiene un atributo de jefe inmediato. `Movimientos.jefatura_email` es un valor ingresado al crear el movimiento y validado como usuario activo con rol `GERENCIA` en la operación; no demuestra una relación laboral de jefatura. `ReglasHitos.rol_aprobador` admite roles, no una identidad nominativa. La autoridad del jefe inmediato queda bloqueada para configuración hasta disponer de una fuente autorizada y un snapshot verificable. No convertir GERENCIA en sustituto del jefe.

Los servicios de ticket usan seis acciones nuevas (`PREPARAR_BAJA_CONJUNTA`, `REGISTRAR_TICKET_BAJA_CONJUNTA`, `SEGUIR_TICKET_BAJA_CONJUNTA`, `CONFIRMAR_BAJA_CONJUNTA`, `CONFIRMAR_REDIRECCION_CORREO`, `REGISTRAR_INCIDENCIA_TICKET_BAJA`) y las requieren explícitas; no consumen actualmente la matriz legacy `SOLICITAR_BAJA_EXTERNA` / `CONFIRMAR_BAJA_EXTERNA`. La selección manual `VARIABLE` no está persistida como campo de movimiento. Esta compatibilidad requiere una decisión/implementación posterior, no se crean roles de forma automática.

`previsualizarConfiguracionFase2CV19()` es solo lectura y ADMIN global; separa reglas actuales de las propuestas y prueba la resolución efectiva por operación. `aplicarConfiguracionProveedorFase2CV19()` agrega únicamente las reglas OPERACION faltantes, con lock, comprobación de flag apagado, auditoría y recuperación idempotente de auditoría. No altera reglas existentes ni configura aprobaciones o responsabilidades. Una regla heredable existente, una regla por operación incompatible o cualquier referencia ambigua bloquea la aplicación. La previsualización puede repetirse sin escrituras; la aplicación requiere autorización expresa posterior a revisar el resultado. La base ya está en 1.4.0; no ejecutar `instalarBaseDatos()` por esta fase.
