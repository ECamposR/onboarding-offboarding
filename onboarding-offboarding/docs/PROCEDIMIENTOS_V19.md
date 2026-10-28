# Procedimientos configurables V1.9

## Situación y compatibilidad

Las tareas actuales se generan desde `Plantillas` al crear onboarding u offboarding y se materializan en `Tareas`. `ReglasResponsables` ya contiene reglas por `operacion_id` y `accion`; sus IDs y filas no se sustituyen. `Movimientos.perfil` ya representa `TECNICO`/`NO_TECNICO`, por lo que el perfil operativo nuevo usa un campo separado.

El nuevo modelo permanece apagado con `Configuracion.PROCEDIMIENTOS_V19_ACTIVO=NO`. En ese modo los generadores conservan el camino actual. Cuando un administrador habilite el modelo, los ajustes se evalúan solo durante la creación de un movimiento y las tareas resultantes quedan materializadas. No se releen ni regeneran tareas de movimientos existentes. El snapshot de configuración se escribe en el movimiento nuevo; la migración deja vacíos esos campos en movimientos anteriores.

## Esquema

El esquema confirmado por el usuario en el Spreadsheet de desarrollo es `1.5.0`, con 27 hojas y encabezados correctos. Las columnas de jefatura se instalaron aditivamente; no se crearon snapshots históricos de forma automática.

| Hoja | Columnas | Uso |
| --- | --- | --- |
| `PerfilesProceso` | `perfil_proceso_id`, `codigo`, `nombre`, `descripcion`, `activo` | Registros editables que agrupan operaciones. |
| `AjustesPlantillas` | `ajuste_id`, `alcance_tipo`, `alcance_id`, `tipo_movimiento`, `accion`, `codigo_tarea`, `atributos_json`, `activo`, `comentario` | Ajustar, agregar o excluir tareas declarativamente. |
| `ReglasHitos` | Columnas anteriores más `sistema_id` | Reglas de autorización por hito. Un sistema específico reemplaza al genérico en el mismo alcance; se evalúa primero OPERACIÓN, luego PERFIL y GENERAL. |
| `ContinuidadAccesos` | `continuidad_id`, `movimiento_baja_id`, `acceso_id`, `persona_id`, `operacion_id`, `sistema_id`, snapshot de estado de origen, aseguramiento, autorización, identidad esperada del aprobador, solicitud, custodio, revisión, destino, auditoría de última transición | Ledger por cuenta y movimiento de baja; conserva el vínculo al `acceso_id` original sin actualizar la fila compartida de `Accesos`. La extensión 1.5.0 agrega `aprobador_esperado_usuario_id` y `aprobador_esperado_email`. |
| `ReglasProveedor` | `regla_proveedor_id`, `alcance_tipo`, `alcance_id`, `proveedor_codigo`, `aplicable`, `sistemas_ids_json`, `activo`, `comentario` | Configura por OPERACIÓN/PERFIL/GENERAL la aplicabilidad del procedimiento conjunto y el grupo indivisible de sistemas. Sin reglas semilla. |
| `SolicitudesBajaExterna` | `solicitud_id`, `movimiento_id`, `persona_id`, `operacion_id`, proveedor/sistemas, estado y referencia de ticket, decisión/datos de redireccionamiento, confirmaciones separadas, snapshot de riesgos y auditoría | Un registro por solicitud/movimiento. No crea tickets por sistema ni invoca al proveedor. |

Cambios aditivos:

- `Operaciones.perfil_proceso_id` enlaza operación y perfil.
- `Movimientos.perfil_proceso_id` y `Movimientos.procedimiento_snapshot_json` guardan el perfil y snapshot aplicados al crear un movimiento con el modelo activo.
- `Configuracion.PROCEDIMIENTOS_V19_ACTIVO` inicia en `NO`.
- `ReglasHitos.sistema_id` se agrega al final del esquema 1.3; la migración no reescribe filas anteriores.
- `ReglasProveedor` y `SolicitudesBajaExterna` son hojas nuevas sin filas semilla; no generan seguimiento retroactivo.
- Fase 2D extiende `Usuarios` con `usuario_id`, `Personas` con la referencia y trazabilidad de jefatura actual, y `Movimientos` con identidad snapshot, estado de verificación, autoridad asignada y marcadores de auditoría de reasignación. Son columnas añadidas al final de hojas existentes; el preflight acepta solo prefijos de esquema enumerados y comprueba que las columnas destino estén vacías.
- Los movimientos históricos no reciben snapshots de jefatura. El instalador asigna IDs internos UUID únicamente a filas de `Usuarios` que aún no los tengan; conserva email, nombre, estado y permisos. Los IDs existentes se mantienen en reintentos.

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

`ReglasResponsables` conserva sus cuatro columnas originales y añade `alcance_tipo`, `alcance_id`, `activo` y, en el esquema objetivo 1.6.0, `hereda_de_accion`. Una fila es legacy únicamente cuando alcance e `hereda_de_accion` están vacíos; en esas filas `activo` no tiene semántica (incluidos blanco, casilla desmarcada o `FALSE`). Las filas explícitas requieren alcance completo `GENERAL`, `PERFIL` u `OPERACION` y `activo` booleano. La resolución sigue `OPERACION > PERFIL > GENERAL`; atributos directos explícitos más específicos sustituyen los heredados. Una regla explícita desactivada deja continuar la búsqueda en alcances inferiores. Las filas con `hereda_de_accion` no pueden declarar rol ni selección manual: toman esos atributos de la acción fuente en el mismo contexto de operación y aplican la misma jerarquía. El grafo de acciones se valida contra ciclos, acciones desconocidas y duplicados. Un tipo/alcance inválido o una relación sin responsable resoluble falla cerrado. El origen se conserva para distinguir reglas directas, legacy y heredadas. Ninguna regla concede permisos al usuario: el backend sigue verificando su rol, identidad y alcance.

En el esquema 1.6.0 la migración es aditiva: incorpora únicamente la columna `hereda_de_accion`, vacía para las 66 filas existentes. La función de instalación reconoce el encabezado exacto de 1.5.0, comprueba que la columna física de destino esté vacía, agrega el encabezado y actualiza `VERSION_DB` como texto. No reescribe reglas ni instala automáticamente relaciones de ticket. Los cambios ordinarios posteriores de responsables se hacen editando los campos de alcance/rol/selección/activo en Sheets; no requieren migración. Para el ticket indivisible de Argentina/franquiciante no hay excepciones por sistema: todas las actuaciones cubren un único conjunto de cinco sistemas y dividir la responsabilidad por sistema sería ambiguo.

La normalización de responsabilidades históricas quedó instalada y verificada. Antes de la Fase 2H, las acciones de continuidad no tenían responsables semilla: una operación sin regla explícita quedaba bloqueada. La Fase 2H prepara ahora reglas por operación para siete acciones; aún no las instala.

`diagnosticarResponsabilidadesV19()` es un diagnóstico administrativo de solo lectura que resume el flag, número de reglas, rol efectivo y procedencia por operación/acción, además de errores de validación. Con el flag en `NO`, las 42 filas legacy siguen siendo la fuente de resolución y la ausencia de reglas explícitas se informa como advertencia, no como error. Las reglas explícitas se validan aunque el motor esté apagado, pero no se aplican en ese modo.

El snapshot registra el perfil, los ajustes aplicados, tareas efectivas y reglas declarativas de hitos, sin datos personales. Las filas de `Tareas` conservan además la descripción, responsabilidad, fecha y obligatoriedad ya materializadas. Cambios futuros en Sheets no alteran esos movimientos.

### Autorización por sistema

La autorización de continuidad se resuelve por cada cuenta usando el `sistema_id` del acceso. En cada alcance se prefiere una regla con ese `sistema_id`; si no existe, se usa la regla genérica del mismo alcance; después se continúa de OPERACIÓN a PERFIL y GENERAL. Por ejemplo, una regla genérica de OPERACIÓN vence una regla específica de sistema en PERFIL; una regla de sistema en OPERACIÓN vence una genérica de OPERACIÓN. La regla determina si se exige autorización y el rol aprobador; el responsable que ejecuta la acción y el custodio son campos/conceptos separados. Configurar una regla no concede permiso al actor. Las solicitudes y decisiones en lote conservan una transición y una auditoría por cuenta.

### Autorizaciones y responsabilidades de Fase 2F

`diagnosticarConfiguracionFase2FV19()` (también accesible como `previsualizarAutorizacionesFase2FV19()`) fue el diagnóstico previo ADMIN global de solo lectura. Las siete reglas de `OFFBOARDING / CONTINUIDAD_CUENTA / CONTINUIDAD_SOLICITADA` por operación se instalaron y el usuario confirmó la configuración. Una regla específica por sistema dentro del mismo alcance prevalece sobre la genérica; la regla de operación no se extiende a operaciones nuevas.

La regla determina quién autoriza la conservación, no quién la solicita ni ejecuta. El backend acepta únicamente al jefe nominativo exacto del snapshot, con identidad activa, permisos vigentes, sin discrepancia y con movimiento verificado. Para México la decisión de política es provisional.

### Responsabilidades configurables del ticket (Fase 2G)

La relación entre acciones ya no reside en un mapa de JavaScript. `ReglasResponsables.hereda_de_accion` declara la relación, dentro del mismo alcance donde aparece la fila. La propuesta inicial crea seis relaciones GENERALES: preparación, registro y seguimiento heredan de `SOLICITAR_BAJA_EXTERNA`; confirmación de baja y confirmación de redireccionamiento heredan de `CONFIRMAR_BAJA_EXTERNA`; incidencias heredan de seguimiento, formando una cadena validada. El resolvedor continúa aplicando OPERACION > PERFIL > GENERAL, de modo que una fila directa más específica puede sobrescribir una relación general. La herencia identifica quién puede registrar la actuación; no ejecuta el ticket, no confirma una baja técnica y no amplía permisos.

La propuesta de responsables actualiza ocho reglas explícitas de operación en `ReglasResponsables`: `SOLICITAR_BAJA_EXTERNA` y `CONFIRMAR_BAJA_EXTERNA`, por separado, para MX-AGS, MX-GPE, MX-01 y MX-02. Los valores pasan de GERENCIA/VARIABLE a RRHH según la decisión actual; las filas legacy se conservan sin cambios. SV-SS permanece RRHH y SV-SA/SV-SM permanecen GERENCIA. No se altera `ReglasProveedor` ni `ReglasHitos`, ni las siete reglas de cada una. Las relaciones y los roles no se aplican desde el instalador.

La herencia propuesta cubre todas las operaciones solo cuando la acción fuente ya tiene una responsabilidad efectiva. La aplicabilidad del procedimiento externo sigue limitada por las siete reglas explícitas de `ReglasProveedor`; una operación futura sin configuración de proveedor no puede tramitar ticket por esta relación. Para el ticket único no aplica un responsable separado por sistema: no se permite dividir la solicitud indivisible entre CORREO, PROKEY, PROCLOUD, ACADEMIA y SALESFORCE. La gestión del ticket, la confirmación de baja por proveedor y la evidencia técnica siguen siendo hechos distintos.

`resumenResponsabilidadesTicketFase2GV19()` requiere ADMIN global y es de solo lectura. Muestra el esquema registrado y objetivo, matriz actual/propuesta por operación, ocho cambios, seis relaciones, 42 simulaciones, bloqueos actuales, errores/conflictos y si la aplicación es segura. Se ejecuta antes de instalar las relaciones y no escribe datos. El resumen compacto es el paso de revisión antes de cualquier aplicación.

El resumen admite lectura previa a migración sobre 1.5.0 únicamente cuando `VERSION_DB` y los siete encabezados físicos de `ReglasResponsables` coinciden exactamente; proyecta `hereda_de_accion=''` solo en memoria. Con ocho encabezados exactos, la configuración Fase 2G acepta 1.6.0 y 1.7.0 porque la ampliación 1.7 solo afecta `Movimientos`. La aplicación requiere el contrato completo de ocho columnas y rechaza 1.5.0; el cambio de esquema de movimientos no la bloquea ni altera reglas.

La migración específica 1.5.0 → 1.6.0 se ejecutó manualmente y el usuario confirmó posteriormente esquema 1.6.0 con encabezados correctos. `previsualizarMigracionHerenciaResponsablesV19()` y `migrarHerenciaResponsablesV19()` siguen disponibles para diagnóstico/revisión de estado, pero no se requiere repetir la migración en esta fase.

`aplicarResponsabilidadesTicketFase2GV19()` se ejecutó y la configuración quedó validada antes de la Fase 2H: 72 reglas de responsabilidades, incluidas las seis relaciones declarativas, permanecen instaladas. No repetir su aplicación como parte de esta fase.

El responsable seleccionado por configuración no se autentica por sí mismo. En MX-01/MX-02 la configuración del ticket ya se normalizó conforme a la matriz acordada; no se hacen asignaciones retrospectivas a tareas existentes. Cambiar luego una regla efectiva en Sheets modifica la resolución para actuaciones futuras; las acciones completadas conservan usuario, tiempo y evidencia, y snapshots materializados no se reescriben. La edición manual de Sheets no se registra automáticamente en `Auditoria`; las funciones de aplicación solo auditan los cambios que ellas mismas efectúan.

## Continuidad de cuentas: límites de esta fase

`ContinuidadAccesosV19.js` agrega servicios internos no publicados por la Web App. `continuidadV19ListarRecursos_()` es de solo lectura y obtiene una fila por `acceso_id`, incluso si una persona tiene varias cuentas del mismo sistema. Nunca copia `usuario_sistema` ni credenciales. No modifica `Accesos`, `Personas`, `Movimientos` ni `Tareas`.

### Fase 2H — responsabilidades y aprobaciones

El esquema 1.6.0 confirmado para desarrollo ya incluye los campos requeridos; esta fase no agrega columnas ni hojas. Antes de instalar la propuesta existen 72 reglas de responsabilidad, siete reglas de proveedor y siete hitos de aprobación inicial `CONTINUIDAD_SOLICITADA`. La fase 2H conserva esos registros y propone únicamente reglas nuevas, todas con alcance `OPERACION`.

La matriz propuesta comprende 49 responsabilidades (siete acciones por cada una de las siete operaciones): IT registra `ASEGURAR_ACCESO_PERSONAL` y ejecuta técnicamente cambios de custodio/liberaciones; RRHH en SV-SS y México, y GERENCIA en SV-SA/SV-SM, registra solicitudes, revisiones y propuestas de cambio/liberación. Es configuración inicial editable en `ReglasResponsables`, no una constante del resolvedor. No se asigna alcance GENERAL/PERFIL para estas acciones, por lo que una operación nueva no recibe permisos implícitos. La configuración por sí misma no concede permisos: identidad, roles activos y permisos por operación siguen verificándose en backend.

`CONTINUIDAD_SOLICITADA` continúa usando las siete reglas ya instaladas y no se vuelve a sembrar. La propuesta agrega 14 filas en `ReglasHitos`, con `JEFE_INMEDIATO` nominativo y aprobación requerida para `CAMBIO_CUSTODIO_SOLICITADO` y `LIBERACION_CONTINUIDAD_SOLICITADA`. La autoridad se resuelve mediante el snapshot de jefatura verificado del movimiento y `Usuarios.usuario_id`; un gerente distinto no puede aprobar por su rol. México mantiene el carácter provisional acordado.

Las acciones de cambio de custodio y liberación tienen tres etapas: solicitud administrativa, decisión empresarial nominativa y ejecución técnica de IT. Aprobar no actualiza el custodio ni marca liberada la cuenta. La ejecución IT exige evidencia de hasta 500 caracteres (sin credenciales), y queda en `Auditoria` junto con la identidad y fecha. La liberación registra `destino_final_estado=PENDIENTE_RESOLUCION`; no equivale a baja externa o transferencia confirmada. Las revisiones periódicas pueden quedar pendientes por fecha, pero nunca revocan automáticamente una cuenta.

`resumenConfiguracionContinuidadFase2HV19()` es el resumen ADMIN global, compacto y de solo lectura. Simula las 49 responsabilidades y las autorizaciones por operación/sistema, detecta conflictos y advierte de identidades nominativas aún no verificadas o permisos operativos faltantes. La aplicación real fue intentada y se interrumpió al escribir en la validación física de `ReglasResponsables.accion`; el diagnóstico posterior encontró filas inválidas, pero aún no se ha determinado su ubicación ni contenido exactos.

`diagnosticarInterrupcionContinuidadFase2HV19()` realiza una lectura forense directa de `ReglasResponsables`, omite filas semánticamente vacías aunque sus casillas tengan `false`, y compara la lista de validación física, las intenciones de auditoría y el plan esperado. Las reglas con campos identificadores/configuración, fórmulas o booleanos `true` se inspeccionan; una fila parcial sin acción continúa siendo un bloqueo. El diagnóstico distingue filas lógicas, reglas válidas, huecos vacíos, filas incompletas, acciones desconocidas y duplicados, sin ejecutar el resolutor sobre datos corruptos. Las intenciones de auditoría no prueban que las escrituras se completaron.

La validación se puede previsualizar con `previsualizarReparacionValidacionContinuidadFase2HV19()` y corregir únicamente en `ReglasResponsables!B2:B` con `repararValidacionContinuidadFase2HV19()`. Esta última función exige ADMIN global, esquema 1.6.0 o 1.7.0, motor apagado y ScriptLock; conserva contenidos y no procesa las demás hojas. El catálogo canónico `PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_` es compartido por backend e instalador.

`previsualizarRecuperacionContinuidadFase2HV19()` muestra si el reintento puede identificarse sin ambigüedad. `recuperarEscrituraParcialContinuidadFase2HV19()` permite únicamente el reintento idempotente de una aplicación auditada sin filas inválidas, duplicados ni intenciones contradictorias; delega la revalidación bajo lock en el aplicador normal. `previsualizarLimpiezaResiduoContinuidadFase2HV19()` no escribe: compara cada fila anómala contra las reglas previstas y bloquea la limpieza si la intención no identifica una única fila. La fila reportada como 1032 coincide con varias acciones de SV-SS; para atribuirla se requiere comparar sus valores y fórmulas con un respaldo previo al intento y verificar que no hubo ediciones posteriores. Sin esa evidencia, no se preparará una función que borre o altere celdas. Para la siguiente comprobación manual, ejecutar exclusivamente `diagnosticarInterrupcionContinuidadFase2HV19()` y compartir su JSON.

La notificación prioritaria a IT posterior a la confirmación humana de salida efectiva queda pendiente. Todavía no se crea un evento de salida efectiva ni se activa MailApp, alertas o triggers. El comportamiento legacy por fecha que aún existe se describe a continuación.

#### Fase 2I-B1 — Hallazgo legacy y preparación sin activación

El código existente contradice la expectativa de que una fecha prevista nunca actualiza estados: `apiCrearOffboarding()` calcula `salidaYaEfectiva` comparando `fecha_salida_iso` con el día local y puede establecer `INACTIVO` durante la creación. `tareaPrepararRecalculoContextoV18_()` y `offRecalcularMovimientoSinLock_()` vuelven a usar esa comparación para poner la persona en `INACTIVO`; ambos recálculos pueden cerrar como `COMPLETADO` si las tareas obligatorias están resueltas y se alcanzó la fecha. Se invocan desde mutaciones de tareas, acciones de offboarding y reconciliación de tareas derivadas del equipo, además del recálculo manual. La sincronización temporal V1.9 está detrás de `ESTADOS_LABORALES_V19_AUTO` (predeterminado `NO`) y `EstadosFechaV19` solo selecciona movimientos ONBOARDING. Las lecturas de detalle e historial serializan/ordenan la fecha, pero no hacen estas escrituras.

`SalidaEfectivaV19.js` contiene solo validadores puros internos para el contrato propuesto; `PruebasSalidaEfectivaV19.js` cubre autorización prevalidada, estado/fecha, idempotencia y ausencia de mutación. No hay endpoint ni llamada desde rutas V1.8/V1.9. No se alteró `apiCrearOffboarding()`, los recálculos, `INACTIVO`, `EN_BAJA`, cierres o flags.

Persistir una confirmación requiere ampliar `Movimientos` aditivamente con cuatro campos explícitos, y añadir una acción declarativa configurable. La preparación de Fase 2I-B2A ya define el esquema 1.7.0 y reconoce `CONFIRMAR_SALIDA_EFECTIVA`, pero no ha migrado la base ni instalado las siete reglas. La escritura y cualquier cambio de semántica siguen pendientes de revisión y autorización. La fecha prevista mantiene el comportamiento legacy descrito arriba; no se debe presentar como si la semántica operativa ya hubiera cambiado.

Contrato posterior de evento: `SALIDA_EFECTIVA_CONFIRMADA`, clave deduplicada `NEGOCIO:SALIDA_EFECTIVA:<movimiento_id>`, autor, instante, operación y contexto de continuidad. Se deberá recuperar idempotentemente el caso de confirmación persistida pero evento faltante; no se encolará desde recálculos de tarea. Evento/outbox, entrega de aviso, ejecución IT y cierre permanecen independientes. No se definieron destinatarios ni se encola nada en esta fase.

Las mutaciones internas requieren offboarding abierto en `EN_BAJA`, acceso del ejecutor a la operación, una regla de responsabilidad resoluble, `PROCEDIMIENTOS_V19_ACTIVO=SI` y, cuando aplique, una regla `CONTINUIDAD_CUENTA` en `ReglasHitos`. Las reglas iniciales de `CONTINUIDAD_SOLICITADA` están instaladas; las 49 responsabilidades y 14 hitos adicionales de 2H están solo propuestos en código. Con el flag actual `NO`, todos los servicios de escritura fallan de forma cerrada; la continuidad no está conectada a endpoints o controles UI.

## Ticket conjunto Argentina/franquiciante

`BajasProveedorV19.js` implementa servicios internos sin endpoints Web. El motor conserva la resolución genérica OPERACIÓN > PERFIL > GENERAL, sin defaults. La configuración inicial aprobada se limita, mediante siete reglas explícitas OPERACION, a `SV-SS`, `SV-SA`, `SV-SM`, `MX-AGS`, `MX-GPE`, `MX-01` y `MX-02`; cada una incluye el grupo indivisible `CORREO`, `PROKEY`, `PROCLOUD`, `ACADEMIA` y `SALESFORCE`. La herramienta administrativa no crea reglas GENERAL ni PERFIL. Las operaciones futuras requieren configuración explícita antes de tramitar un ticket. Otros recursos del franquiciante, como `USUARIO-TEC` o `PROKEY-ROUTE`, no se incluyen por inferencia.

`SolicitudesBajaExterna` mantiene una sola cabecera por movimiento. `PREPARACION` registra la decisión SI/NO de redireccionamiento; SI exige un destinatario usuario autorizado con alcance en la operación. `ENVIADA` solo se registra manualmente con referencia externa; no se llama al proveedor. Baja externa y redireccionamiento tienen estados/fechas/responsables de confirmación independientes. NO deja redireccionamiento como `NO_APLICA`. Una conservación `SOLICITADA` o `EN_CONTINUIDAD` en cualquier cuenta del grupo permite preparar borrador, pero bloquea registrar el ticket como enviado hasta resolver el conflicto explícitamente. Las cuentas no aseguradas se reportan como riesgo y no se marcan aseguradas automáticamente.

El servicio exige una responsabilidad resoluble para cada acción nueva y el flag activo. No hay responsables ni reglas de proveedor semilla. Las dos equivalencias explícitas de Fase 2F para registrar el envío y confirmar la baja no activan el flujo mientras el flag esté en `NO`; las otras acciones siguen bloqueadas por falta de responsable. En MX-01/MX-02 la selección manual no se habilita hasta disponer de identidad nominativa persistida. No existe interfaz, envío automático, integración externa, cierre, modificación de `Accesos` ni notificación. `diagnosticarBajasProveedorV19()` es ADMIN global y solo lectura.

El ledger separa `estado_aseguramiento` de `estado_continuidad` y de `estado_autorizacion`. Los estados son: aseguramiento `PENDIENTE/ASEGURADO`; continuidad `NO_SOLICITADA/SOLICITADA/EN_CONTINUIDAD/RECHAZADA/LIBERADA`; autorización `NO_REQUERIDA/PENDIENTE/AUTORIZADA/RECHAZADA`. La solicitud puede preceder el aseguramiento, pero `EN_CONTINUIDAD` requiere aseguramiento explícito y autorización resuelta. La fuente original solo se lee; se admiten solicitudes para cuentas `HABILITADO` o `BAJA_SOLICITADA`, no para `REPORTADO`, `POR_VERIFICAR` o `REVOCADO`.

La autorización se resuelve desde `ReglasHitos` con precedencia OPERACIÓN, PERFIL y GENERAL. Se requiere una regla explícita para conservación, cambio de custodio y liberación, aunque indique `aprobacion_requerida=FALSE`; no se infiere una política de aprobación. Aprobaciones por lote mantienen filas y decisiones individuales. Las revisiones vencidas no ejecutan acciones automáticas. Liberar solo registra `destino_final_estado=PENDIENTE_RESOLUCION`; no afirma que una desactivación, transferencia o resolución administrativa haya ocurrido.

Cada transición efectiva escribe auditoría en `Auditoria`. Si el ledger se escribe y Auditoria falla, el registro guarda un marcador de recuperación; reintentar una operación permite completar el evento faltante sin duplicarlo. Sheets no ofrece transacciones ACID entre hojas: se informará el fallo y se deberá revisar la fila del ledger y auditoría antes de reintentar con otra decisión.

Siguen fuera de alcance la interfaz, integración con creación del offboarding, confirmación de acciones externas, cierre operativo/definitivo, excepciones, alertas/notificaciones y resolución posterior de los destinos.

## Configuración de fase 2C

El diagnóstico propone siete filas explícitas `OPERACION`, una por cada operación aprobada, con `sistemas_ids_json=["CORREO","PROKEY","PROCLOUD","ACADEMIA","SALESFORCE"]`. Reglas GENERAL activas o reglas PERFIL activas que habiliten el procedimiento se consideran conflictos porque extenderían su alcance. La aplicación inicial también se bloquea si aparecen operaciones activas adicionales inesperadas. No se proponen reglas en `ReglasHitos` ni responsables de continuidad.

### Jefatura nominativa, mantenimiento y reasignación (Fases 2D/2E)

La relación vigente se almacena en `Personas.jefe_inmediato_usuario_id`, con referencia a `Usuarios.usuario_id`. Este ID es estable dentro de la aplicación y no depende del correo, que puede cambiar por mantenimiento administrativo. Apps Script identifica a quien actúa con `Session.getActiveUser().getEmail()` y lo vincula a una fila activa de `Usuarios`; el modelo no recibe un subject inmutable de Google Workspace, por lo que editar emails sigue siendo una operación administrativa sensible.

Los movimientos nuevos guardan identidad y email snapshot de la jefatura. `Movimientos.jefatura_email` queda por compatibilidad y no es fuente para reconstruir movimientos históricos. En altas nuevas, ese email legacy solo se vincula si el backend encuentra una identidad única, activa y con permisos de operación; en otro caso el movimiento queda `PENDIENTE_VINCULACION`, sin bloquear la creación legacy ni crear una aprobación nominativa.

El aprobador `JEFE_INMEDIATO` se valida por igualdad exacta entre el `usuario_id` autenticado y `ContinuidadAccesos.aprobador_esperado_usuario_id`, identidad activa, permisos actuales con alcance de operación y ausencia de discrepancia actual. No se exige que la identidad nominativa tenga un rol GERENCIA: el rol GERENCIA por sí solo tampoco autoriza. Para solicitar una aprobación por jefe, `ReglasHitos` debe contener una regla aplicable y el movimiento debe tener una jefatura verificada. La decisión es definitiva para El Salvador y provisional para México; no se han sembrado reglas nuevas.

RR. HH. con permiso en la operación mantiene la jefatura de `Personas`. Un cambio no altera snapshots de movimientos ni decisiones ya completadas. En movimientos abiertos se calcula una discrepancia; las decisiones pendientes quedan bloqueadas hasta revisión. `jefaturaV19PrevisualizarReasignacion_()` es de solo lectura. `jefaturaV19ConfirmarReasignacion_()` bajo `ScriptLock` reasigna solo aprobaciones pendientes y actualiza la autoridad del movimiento; conserva las aprobaciones resueltas y registra Auditoria. Los marcadores de auditoría permiten completar un evento ausente en un reintento después de una escritura parcial. Los movimientos terminales no pueden reasignarse.

`diagnosticarJefaturasV19()` requiere ADMIN global, es de solo lectura y resume identidades, vínculos pendientes, discrepancias y aprobaciones nominativas. La Fase 2E conecta el mantenimiento administrativo al dashboard mediante un modal, no agrega hojas ni columnas y permanece disponible con el motor de procedimientos apagado. Los wrappers consultan identidades/personas solo dentro del alcance autorizado y verifican de nuevo RR. HH./ADMIN en el backend. Las personas elegibles para jefe deben tener `usuario_id` y email únicos, cuenta activa y permisos en la operación; una lista vacía se informa sin asignaciones automáticas.

El panel permite previsualizar y confirmar cambios de jefatura actual, consultar auditoría, vincular snapshots históricos vacíos y verificar snapshots nominativos pendientes contra el mismo ID únicamente en movimientos abiertos. `jefatura_email` se muestra solo como dato informativo no verificado. Un cambio de `Personas` no reescribe movimientos; RR. HH. debe revisar cada discrepancia y confirmar reasignación por movimiento. Solo se actualizan autorizaciones nominativas pendientes; las decisiones completadas quedan intactas. Los movimientos terminales aparecen en una sección histórica contraída y son de consulta: tanto el endpoint de previsualización como el de mutación rechazan vínculos, verificaciones y reasignaciones ordinarias. Las mutaciones usan lock, revalidación e idempotencia con recuperación de auditoría.

Los servicios de ticket usan seis acciones nuevas (`PREPARAR_BAJA_CONJUNTA`, `REGISTRAR_TICKET_BAJA_CONJUNTA`, `SEGUIR_TICKET_BAJA_CONJUNTA`, `CONFIRMAR_BAJA_CONJUNTA`, `CONFIRMAR_REDIRECCION_CORREO`, `REGISTRAR_INCIDENCIA_TICKET_BAJA`). Su relación con acciones existentes se declara en `ReglasResponsables.hereda_de_accion`, no en el backend. La configuración de Fase 2G está instalada y validada: seis relaciones declarativas y ocho cambios explícitos por operación para las responsabilidades de solicitud y confirmación en México, con 72 reglas totales y las 42 filas legacy preservadas. Las actuaciones independientes (enviar, confirmar baja técnica, confirmar redireccionamiento) no se completan por heredar un mismo responsable.

Para editar después un rol sin cambiar código, el administrador modifica la fila de responsabilidad directa correspondiente en Sheets (por ejemplo, `alcance_tipo=OPERACION`, `alcance_id=MX-AGS`, `accion=SOLICITAR_BAJA_EXTERNA`, rol y `seleccion_manual`; conserva `activo=TRUE` y deja `hereda_de_accion` vacío). Las acciones relacionadas heredan dinámicamente en la misma ejecución/contexto de la solicitud. Una regla directa más específica sustituye una relación de alcance inferior. No hay caché permanente de reglas. Las relaciones específicas por sistema no se aplican a este ticket indivisible: una solicitud cubre los cinco sistemas como una unidad, no es una baja parcial por sistema.

`previsualizarConfiguracionFase2CV19()` es solo lectura y ADMIN global; separa reglas actuales de las propuestas y prueba la resolución efectiva por operación. `aplicarConfiguracionProveedorFase2CV19()` agrega únicamente las reglas OPERACION faltantes, con lock, comprobación de flag apagado, auditoría y recuperación idempotente de auditoría. No altera reglas existentes ni configura aprobaciones o responsabilidades. Una regla heredable existente, una regla por operación incompatible o cualquier referencia ambigua bloquea la aplicación. La previsualización puede repetirse sin escrituras; la aplicación requiere autorización expresa posterior a revisar el resultado.

### Persistencia de VERSION_DB

El instalador fija únicamente la celda `Configuracion.valor` correspondiente a `VERSION_DB` con formato de texto antes de escribir la versión. Esto evita que Google Sheets convierta una cadena como `1.5.0` en fecha y corrige de forma segura una celda existente con formato de fecha. Las demás claves y valores de Configuracion se conservan.

### Preparación de salida efectiva (Fase 2I-B2A)

La versión de esquema propuesta es 1.7.0. `Movimientos` añade al final `fecha_salida_real_confirmada`, `salida_efectiva_confirmada_por_usuario_id`, `salida_efectiva_confirmada_por_email` y `salida_efectiva_confirmada_at`. Son snapshots explícitos; nunca se calculan desde `fecha_efectiva` ni desde el estado laboral. La migración directa puede recuperarse después de insertar columnas o encabezados y antes de cambiar `VERSION_DB`, siempre que las nuevas celdas de datos sigan vacías y las cabeceras sean el prefijo reconocido. Cambios de datos o fórmulas en las columnas reservadas bloquean la operación.

`previsualizarMigracionSalidaEfectivaV19()` informa si el estado 1.6.0 está listo, si hay una migración parcial recuperable o si ya quedó en 1.7.0. `migrarEsquemaSalidaEfectivaV19()` requiere ADMIN global, `ScriptLock`, motor apagado y revalidación bajo lock. Modifica únicamente columnas nuevas de `Movimientos`, formatos de esas columnas y la celda `Configuracion.VERSION_DB` escrita como texto literal. No reescribe las filas antiguas.

La acción `CONFIRMAR_SALIDA_EFECTIVA` forma parte del catálogo declarativo. La propuesta de siete reglas es por alcance OPERACION: SV-SS RRHH; SV-SA/SV-SM GERENCIA; MX-AGS/MX-GPE/MX-01/MX-02 RRHH. Son reglas de responsabilidad, no un permiso paralelo ni un evento de salida. `previsualizarResponsabilidadSalidaEfectivaV19()` valida la resolución declarativa, conflictos, reglas previas, validación física y capacidad contigua. `instalarResponsabilidadesSalidaEfectivaV19()` está preparada, no autorizada: requiere esquema 1.7.0, ADMIN, motor apagado y `ScriptLock`; puede ampliar la validación física de `accion` desde uno de los dos catálogos exactos reconocidos y agrega únicamente reglas faltantes en filas semánticamente vacías. Si la validación se actualiza pero falla la escritura posterior, queda ampliada sin conceder permisos; la intención se conserva y el siguiente paso es volver a previsualizar. Una fila de regla parcialmente escrita bloquea la repetición y requiere inspección, no limpieza automática. Los cuatro campos históricos originales quedan intactos. El total esperado después de una futura aplicación es 128 reglas válidas.

La capa legacy conserva compatibilidad temporal con `Movimientos` 1.6.0 mientras no se migre: lee el prefijo exacto y proyecta las cuatro columnas nuevas como vacías; rechaza escrituras de valores no vacíos a esos campos. Esto no relaja la validación de otras hojas ni acepta encabezados parciales de `Movimientos`.

La fecha prevista sigue siendo informativa para el futuro contrato. La confirmación humana podrá habilitar `INACTIVO`; ni la confirmación ni el estado `INACTIVO` revocarán accesos externos. El cierre necesitará confirmación real y condiciones administrativas. La política legacy por fecha sigue vigente en esta fase y se revisará en 2I-B2B, en `apiCrearOffboarding()` y `offRecalcularMovimientoSinLock_()` (`BackendOffboarding.js`) y `tareaRecalcularMovimientoSinLockInternoV18_()` (`BackendTareas.js`). No ejecutar funciones de escritura hasta que se revise la previsualización; la primera revisión manual permitida es `previsualizarMigracionSalidaEfectivaV19()`.
