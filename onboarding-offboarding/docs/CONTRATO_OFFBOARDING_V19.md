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

El último esquema confirmado por el usuario en el Spreadsheet de desarrollo es 1.5.0, con 27 hojas. El código prepara la migración aditiva 1.6.0 de `ReglasResponsables`; no se ha ejecutado. `PROCEDIMIENTOS_V19_ACTIVO=NO`, no hay interfaz ni endpoints Web nuevos. `OFF-2026-0001` no se modificó.

Siguen pendientes la interfaz, integración con el offboarding, configuración empresarial de responsables/autorizaciones/aplicabilidad, confirmaciones técnicas externas, excepciones, cierres operativo/definitivo e incidencias posteriores. La liberación solo registra el destino como `PENDIENTE_RESOLUCION`.

### Fase 2F — autorización nominativa y responsabilidades del ticket

El código de resolución admite el aprobador `JEFE_INMEDIATO` en reglas `ReglasHitos`. Antes de aceptar una autorización, comprueba la identidad estable autenticada, el snapshot verificado del movimiento, ausencia de discrepancia, cuenta activa y permisos vigentes para la operación. Ser gerente no sustituye esta identidad. La propuesta inicial de política es una regla genérica por cada una de las siete operaciones, solo para `CONTINUIDAD_SOLICITADA`; El Salvador es definitivo y México provisional. No se propone quién ejecuta la solicitud de conservación, ni quién autoriza cambios de custodio o liberaciones. Las reglas de Fase 2F no se han aplicado y el motor continúa apagado.

Para el ticket conjunto, las seis acciones se resolverán mediante relaciones declarativas en `ReglasResponsables.hereda_de_accion`, no mediante correspondencias fijas en código. La propuesta conecta PREPARAR/REGISTRAR/SEGUIR con SOLICITAR, CONFIRMAR_BAJA y CONFIRMAR_REDIRECCION con CONFIRMAR_BAJA_EXTERNA, y REGISTRAR_INCIDENCIA con SEGUIR. La propuesta está solo en código de previsualización: hasta completar la migración y aplicación administrativa, las acciones nuevas sin regla permanecen bloqueadas. Una relación resuelve responsables, no ejecuta ni confirma acciones externas.

En el estado actual previo a Fase 2G, las reglas existentes de MX-01/MX-02 conservan `VARIABLE` y selección manual. El movimiento no guarda una identidad estable elegida para esa decisión, por lo que las acciones nuevas no se desbloquean para cualquiera con rol RRHH o GERENCIA. La propuesta 2G cambia las futuras responsabilidades del ticket a RRHH de manera explícita en las reglas de operación; no completa tareas antiguas ni conserva decisiones ya registradas.

### Fase 2G — responsabilidades editables del ticket

La distribución actual aprobada es SV-SS RRHH; SV-SA y SV-SM GERENCIA; MX-AGS, MX-GPE, MX-01 y MX-02 RRHH. México podrá cambiar posteriormente por edición de Sheets. El plan compara cada acción fuente por separado: `SOLICITAR_BAJA_EXTERNA` y `CONFIRMAR_BAJA_EXTERNA`. En las cuatro operaciones mexicanas propone ocho cambios a reglas explícitas de operación; conserva intactas las 42 reglas legacy y las demás reglas explícitas. También propone seis relaciones generales de herencia declarativa. No propone cambios a las siete reglas de `ReglasProveedor` ni a las siete de `ReglasHitos`.

El ticket de Argentina/franquiciante es indivisible entre CORREO, PROKEY, PROCLOUD, ACADEMIA y SALESFORCE. Las responsabilidades por sistema no son aplicables a las actuaciones de este ticket: no se puede repartir una solicitud única en bajas parciales. La configuración del proveedor sigue limitada a las siete operaciones explícitas existentes; la relación general de acciones no vuelve aplicable el proveedor a operaciones futuras.

`resumenResponsabilidadesTicketFase2GV19()` es un diagnóstico ADMIN global de solo lectura que presenta la matriz actual y la propuesta, los ocho cambios y seis relaciones, el estado de las 42 resoluciones, conflictos y el flag. `aplicarResponsabilidadesTicketFase2GV19()` es una función separada, preparada pero no ejecutada; requiere migración y encabezados verificados de esquema 1.6.0, ADMIN global, flag en NO, lock, validación/simulación y auditoría. La migración agrega únicamente `ReglasResponsables.hereda_de_accion` vacío para las filas existentes. El usuario aún debe revisar la previsualización real antes de autorizar cualquier escritura.

El resumen de responsabilidades admite de forma estricta una instalación 1.5.0 válida para facilitar la revisión previa a migración: la ausencia de `hereda_de_accion` se representa vacía solo en memoria. No se altera la hoja ni se relaja el lector global. Una versión/encabezados incongruentes o cualquier otro encabezado faltante se rechazan. La función de aplicación sigue exigiendo la versión y estructura física 1.6.0.

La migración aditiva específica está disponible mediante `previsualizarMigracionHerenciaResponsablesV19()` y `migrarHerenciaResponsablesV19()` en `Instalador.js`. Ambas requieren ADMIN global; la aplicación además usa `ScriptLock`, vuelve a comprobar la columna H y preserva las columnas A:G. Solo añade `ReglasResponsables.hereda_de_accion` y actualiza `Configuracion.VERSION_DB` como texto. El motor de procedimientos debe permanecer en NO. Los estados de ejecución parcial con encabezado 1.6.0 y versión 1.5.0 son recuperables si H2:H no contiene valores ni fórmulas. La previsualización debe revisarse antes de autorizar la función de escritura.

Los cambios de responsable afectan resoluciones futuras. No reescriben las tareas ya materializadas, las decisiones completadas ni los snapshots históricos. La configuración manual de Sheets no se incorpora automáticamente a `Auditoria`; las actuaciones administrativas realizadas por la función de aplicación sí generan eventos auditables. El proveedor sigue siendo quien ejecuta la baja técnica y la evidencia de confirmación permanece independiente del registro de que el ticket fue enviado.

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

La implementación 2G todavía requiere ejecutar y revisar en Apps Script la migración 1.6.0 antes de la aplicación administrativa; Codex no accedió al Spreadsheet ni aplicó cambios. Hasta completar esa secuencia, no debe suponerse que las seis relaciones o los nuevos roles mexicanos están instalados. La selección `VARIABLE` permanece en las filas actuales hasta la aplicación explícita de las ocho excepciones de operación.
