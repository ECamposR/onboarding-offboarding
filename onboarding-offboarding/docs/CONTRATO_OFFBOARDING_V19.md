# Contrato funcional futuro de Offboarding V1.9

Este documento registra decisiones aprobadas para etapas posteriores. Describe requisitos del producto; no afirma que esos flujos estén implementados ni habilitados en la aplicación actual.

## Baja laboral

- El fin laboral requiere confirmación explícita de un responsable configurado.
- La fecha prevista por sí sola no cambia el estado laboral.
- La responsabilidad podrá resolverse por la jerarquía GENERAL, PERFIL y OPERACIÓN, manteniendo la autorización backend del usuario.

## Seguridad y continuidad de cuentas

- El acceso personal del exempleado y la existencia de una cuenta empresarial son conceptos distintos. Conservar la cuenta no autoriza al exempleado a acceder.
- La continuidad se autoriza por cuenta. El registro previsto incluirá custodio, justificación, fecha de próxima revisión y autorización aplicable; nunca contraseñas.
- Las revisiones requieren una acción humana y no provocan desactivaciones automáticas. No hay un máximo universal de días de conservación.
- La solicitud de baja al proveedor puede ser parte del aseguramiento; no se exige universalmente que todas las cuentas estén aseguradas antes de solicitarla. Una conservación solicitada o activa incompatible con la baja conjunta sí debe detectarse y resolverse explícitamente antes de registrar el ticket como enviado.
- Las excepciones a una baja externa necesitan autorización y evidencia documentada. Distinguen resolución administrativa de confirmación técnica del proveedor y nunca sustituyen el aseguramiento del acceso personal.

## Cierres

- **Cierre operativo:** se cumplen automáticamente las condiciones aplicables y un responsable autorizado confirma explícitamente el hito.
- **Cierre definitivo:** se cumplen las obligaciones finales y un responsable autorizado confirma explícitamente ese hito, independiente del cierre operativo.
- El 100 % de tareas no cierra por sí solo el movimiento. No se exige doble autorización universal.
- Se registran por separado fechas, responsables y auditoría de ambos cierres.

## Incidencias posteriores e historial

- Los problemas descubiertos después de un cierre se gestionan mediante incidencias independientes, visibles y auditadas.
- No se borran ni revierten cierres históricos de manera automática.
- Los cambios futuros de plantillas y reglas afectan movimientos nuevos; adaptar movimientos abiertos requiere una migración explícita y auditada.

## Estado de implementación

Está implementada una capa interna, aún no conectada a la Web App, para seguimiento de continuidad por cuenta. Registra aseguramiento explícito, solicitud y decisión individual, custodio, justificación, revisión, cambio de custodio y liberación hacia un destino futuro. Consume reglas explícitas de responsables y `ReglasHitos`; la falta de configuración bloquea cada mutación correspondiente. El servicio rechaza escrituras mientras `PROCEDIMIENTOS_V19_ACTIVO=NO`, que continúa siendo el valor actual.

La hoja `ContinuidadAccesos` es un ledger por par movimiento de baja/acceso original. No modifica `Accesos`, tareas, personas ni movimientos. La auditoría de cada transición queda en `Auditoria`.

Está implementada en código una segunda capa interna, aún no migrada a Sheets ni activada: configuración de aplicabilidad del procedimiento Argentina/franquiciante por OPERACIÓN > PERFIL > GENERAL y un registro único de ticket por movimiento. El conjunto indivisible incluye CORREO, PROKEY, PROCLOUD, ACADEMIA y SALESFORCE; la configuración puede asociar expresamente otros sistemas existentes del franquiciante, sin añadirlos por inferencia. Permite preparar datos, elegir redireccionamiento SI/NO, registrar manualmente el envío y referencia, hacer seguimiento/incidencias y guardar confirmaciones independientes de baja y redireccionamiento. No contacta al proveedor ni modifica cuentas. La conservación solicitada o activa bloquea registrar el ticket como enviado; falta de aseguramiento se conserva como riesgo informativo y no se marca automáticamente.

La autorización de continuidad se resuelve por operación y sistema. En cada alcance se prefiere la regla específica del sistema y luego la genérica; la precedencia entre alcances sigue OPERACIÓN > PERFIL > GENERAL. Responsable de ejecutar, aprobador y custodio son conceptos separados. No hay responsables, aprobaciones ni aplicabilidad predeterminados.

El último esquema confirmado en el Spreadsheet de desarrollo es 1.4.0, con 27 hojas. El código prepara una migración aditiva a 1.5.0; no se ha ejecutado. `PROCEDIMIENTOS_V19_ACTIVO=NO`, no hay interfaz ni endpoints Web nuevos. `OFF-2026-0001` no se modificó.

Siguen pendientes la interfaz, integración con el offboarding, configuración empresarial de responsables/autorizaciones/aplicabilidad, confirmaciones técnicas externas, excepciones, cierres operativo/definitivo e incidencias posteriores. La liberación solo registra el destino como `PENDIENTE_RESOLUCION`.

### Fase 2F — autorización nominativa y responsabilidades del ticket

El código de resolución admite el aprobador `JEFE_INMEDIATO` en reglas `ReglasHitos`. Antes de aceptar una autorización, comprueba la identidad estable autenticada, el snapshot verificado del movimiento, ausencia de discrepancia, cuenta activa y permisos vigentes para la operación. Ser gerente no sustituye esta identidad. La propuesta inicial de política es una regla genérica por cada una de las siete operaciones, solo para `CONTINUIDAD_SOLICITADA`; El Salvador es definitivo y México provisional. No se propone quién ejecuta la solicitud de conservación, ni quién autoriza cambios de custodio o liberaciones. Las reglas de Fase 2F no se han aplicado y el motor continúa apagado.

Para el ticket conjunto, el código reconoce únicamente estas correspondencias de fallback: registrar que el ticket fue enviado usa la responsabilidad legacy `SOLICITAR_BAJA_EXTERNA`; confirmar la baja conjunta usa `CONFIRMAR_BAJA_EXTERNA`. Una regla explícita propia de la acción nueva tiene prioridad. Las demás acciones (`PREPARAR`, seguimiento, confirmación de redireccionamiento e incidencias) no tienen responsable aprobado y permanecen bloqueadas.

La matriz de MX-01/MX-02 conserva `VARIABLE` y selección manual en las reglas existentes. El movimiento actual no guarda la identidad estable seleccionada para esa decisión. Por tanto, las acciones nuevas correspondientes se bloquean en backend en vez de autorizar a cualquier usuario con rol RRHH o Gerencia. Resolverlo requiere un campo snapshot nominativo y su captura/validación en la creación del movimiento; no se modifica el esquema ni las filas legacy en esta fase.

`diagnosticarConfiguracionFase2FV19()` y su alias `previsualizarAutorizacionesFase2FV19()` informan reglas existentes/propuestas, efectivas por sistema y operación, acciones pendientes, bloqueos de identidad, conflictos, inventario de responsabilidades y estado del flag. Son ADMIN global y solo lectura. `aplicarAutorizacionJefeContinuidadFase2FV19()` es una función administrativa preparada con lock, auditoría, idempotencia y verificación; no se ejecutó y no debe ejecutarse hasta revisar primero la previsualización y autorizar expresamente la escritura. No cambia el esquema ni activa el motor.

La fase 2C propone siete reglas explícitas de alcance OPERACION para Argentina/franquiciante, una por cada operación aprobada, con el conjunto indivisible de cinco sistemas. No se permite herencia GENERAL o PERFIL en esta configuración inicial; las futuras operaciones requerirán su propia regla autorizada. La previsualización y aplicación administrativa están implementadas, pero la aplicación no se ha ejecutado. La aplicación solo agrega reglas faltantes y no define responsables ni aprobadores.

La jefatura vigente se administra en `Personas.jefe_inmediato_usuario_id`, que referencia el ID interno estable de `Usuarios`. El ID no depende del correo; la autenticación sigue resolviéndose desde el email verificado por `Session.getActiveUser()` hacia la fila activa del usuario. El modelo de Apps Script no aporta un subject inmutable de Google, así que cambios administrativos de correo deben preservar el `usuario_id` y tener control.

Cada movimiento nuevo captura identidad snapshot y estado de verificación de su jefatura. El email legacy `Movimientos.jefatura_email` no se usa para poblar movimientos existentes. Para una persona nueva solo se vincula si el email corresponde a una identidad única, activa y con permisos en la operación; si no, se conserva el comportamiento de creación previo y el snapshot queda pendiente de vinculación. No se crea una aprobación nominativa sin identidad verificable.

Una aprobación `JEFE_INMEDIATO` requiere coincidencia exacta con la identidad autenticada, cuenta activa y permisos actuales con alcance de operación. No se exige un rol GERENCIA para la identidad nominativa; un usuario distinto con rol GERENCIA no puede aprobar por ese rol. La regla de autoridad por jefe inmediato está aprobada para El Salvador y es provisional para México; no se incorporaron reglas nuevas de aprobación.

RR. HH. con alcance operativo mantiene la jefatura actual de la persona. Cambiarla no modifica snapshots ni aprobaciones completadas. Los movimientos abiertos con discrepancia bloquean aprobaciones pendientes hasta que RR. HH. previsualice y confirme la reasignación. La confirmación actualiza el aprobador esperado solo en solicitudes pendientes, conserva decisiones históricas y registra auditoría. Los movimientos terminales no se reasignan.

Fase 2D agregó columnas aditivas en `Usuarios`, `Personas`, `Movimientos` y `ContinuidadAccesos`; el usuario confirmó esquema 1.5.0 instalado con 27 hojas y estructura correcta. No agregó hojas ni asignó jefaturas a movimientos históricos. `diagnosticarJefaturasV19()` es de solo lectura y requiere ADMIN global.

### Administración de jefaturas (Fase 2E)

La administración de jefaturas se integra en un modal del dashboard para RR. HH. con alcance de operación y ADMIN global conforme a la autorización existente. Las listas son compactas y expanden un solo empleado o movimiento abierto a la vez; los movimientos terminales aparecen en una sección histórica contraída y de consulta. No agrega hojas ni columnas. Permite consultar personas y auditoría de cambios, seleccionar únicamente usuarios activos, con `usuario_id` único, email único y permisos de operación, y previsualizar antes de confirmar un cambio. Si no hay usuarios elegibles, no se propone ni asigna una identidad automáticamente. No se crean usuarios ni permisos.

Cambiar la jefatura actual solo actualiza `Personas.jefe_inmediato_usuario_id`. Los movimientos abiertos conservan su snapshot y quedan identificados para revisión; las aprobaciones pendientes continúan bloqueadas por discrepancia hasta que RR. HH. confirma la reasignación por movimiento. Las aprobaciones resueltas no se reescriben. Las mutaciones se validan de nuevo en el servidor bajo `ScriptLock` y quedan auditadas.

Los movimientos abiertos con `PENDIENTE_VINCULACION` pueden recibir una identidad nominativa inicial tras revisión expresa de RR. HH.; `jefatura_email` se presenta únicamente como pista histórica no verificada. Un movimiento abierto con `PENDIENTE_VERIFICACION` solo puede verificarse contra el mismo `usuario_id` de su snapshot, nunca reemplazarse mediante ese flujo. Los movimientos terminales son de consulta para las operaciones ordinarias de esta interfaz: el backend rechaza previsualización y mutación de vínculo, verificación o reasignación. Una futura corrección excepcional de historia requeriría un flujo separado y explícito.

La Web App expone los wrappers `apiWebJefaturasAdministracionV19`, `apiWebPrevisualizarAsignacionJefaturaV19`, `apiWebAsignarJefaturaV19`, `apiWebPrevisualizarVinculacionJefaturaV19`, `apiWebVincularJefaturaMovimientoV19`, `apiWebPrevisualizarReasignacionJefaturaV19` y `apiWebConfirmarReasignacionJefaturaV19`. Todos reconstruyen identidad desde la sesión y vuelven a verificar RR. HH./ADMIN y alcance en backend. Esta capacidad administrativa de identidad no activa el motor `PROCEDIMIENTOS_V19_ACTIVO`; continuidad, tickets, aprobaciones de cuentas y cierres siguen sin habilitarse desde la interfaz.

El modelo de autenticación conserva `usuario_id` si cambia el correo, pero Apps Script identifica la sesión mediante el email de Google; por ello, el mantenimiento del correo y de sus filas de permisos debe conservarse coordinado. No existe un subject inmutable de Workspace en el esquema actual.

### VERSION_DB como texto

`instaladorActualizarVersionDB_()` fija el formato de la celda de valor de `VERSION_DB` a texto (`@`) antes de escribir `DB_VERSION`, tanto al actualizar una fila existente como al crearla. Esto corrige también una celda heredada con formato de fecha sin alterar otras configuraciones. No se ha ejecutado el instalador real desde esta fase.

Las acciones nuevas de ticket todavía requieren reglas explícitas propias y no reutilizan automáticamente las acciones legacy de solicitar/confirmar baja. Además, la selección `VARIABLE` de México no se persiste en el movimiento. No configurar estas acciones hasta definir una compatibilidad que preserve la selección y el alcance actuales.
