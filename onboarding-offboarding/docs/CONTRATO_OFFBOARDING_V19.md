# Contrato funcional futuro de Offboarding V1.9

Este documento registra decisiones aprobadas para etapas posteriores. Describe requisitos del producto; no afirma que esos flujos estén implementados ni habilitados en la aplicación actual.

## Baja laboral

- El fin laboral requiere confirmación explícita de un responsable configurado.
- La fecha prevista no confirma la salida. Una confirmación explícita futura habilitará la transición administrativa a `INACTIVO`; ni esa confirmación ni `INACTIVO` revocan accesos externos.
- El cierre del movimiento requiere confirmación real y las condiciones administrativas correspondientes. El comportamiento legacy actual aún recalcula por fecha y queda identificado para la Fase 2I-B2B.
- La responsabilidad podrá resolverse por la jerarquía GENERAL, PERFIL y OPERACIÓN, manteniendo la autorización backend del usuario.

## Salida efectiva — preparación 2I-B2A

El esquema propuesto es **1.7.0**, con cuatro columnas nuevas al final de `Movimientos`: `fecha_salida_real_confirmada`, `salida_efectiva_confirmada_por_usuario_id`, `salida_efectiva_confirmada_por_email` y `salida_efectiva_confirmada_at`. La primera registra la fecha real comunicada; las demás preservan la identidad nominativa autenticada y el momento de confirmación. No se infieren valores a partir de `fecha_efectiva`, estado laboral o cierre histórico.

La acción declarativa `CONFIRMAR_SALIDA_EFECTIVA` se propone con siete reglas explícitas de operación: RRHH para SV-SS y las cuatro operaciones mexicanas; GERENCIA para SV-SA y SV-SM. La responsabilidad efectiva y el permiso/alcance vigente son acumulativos. Ser ADMIN o conocer el movimiento no sustituye la autorización. Esta propuesta no habilita endpoints ni la Web App.

`previsualizarMigracionSalidaEfectivaV19()` y `previsualizarResponsabilidadSalidaEfectivaV19()` son diagnósticos ADMIN de solo lectura. `migrarEsquemaSalidaEfectivaV19()` e `instalarResponsabilidadesSalidaEfectivaV19()` son aplicadores separados, preparados pero no autorizados para ejecución. El segundo aplicador actualizaría la validación de `ReglasResponsables.accion` solo si el catálogo físico coincide exactamente con el catálogo previo conocido o con el nuevo, y luego agregaría solo las reglas faltantes. Requiere el esquema 1.7.0, motor apagado, validación completa y capacidad segura de filas semánticamente vacías. No modifica reglas previas. La migración preserva los campos anteriores y deja vacíos los cuatro campos nuevos en movimientos históricos.

Para mantener disponible la aplicación legacy mientras el código 1.7.0 se sincroniza antes de la migración, los lectores comunes admiten únicamente el prefijo exacto 1.6.0 de `Movimientos`. Los campos nuevos se leen vacíos; toda escritura no vacía en ellos se rechaza hasta migrar. Las demás tablas y cualquier otro encabezado parcial o distinto siguen sujetos a validación estricta. Esta compatibilidad temporal no cambia las reglas de negocio V1.8.

La política de salida real todavía no se ejecuta: el helper puro de 2I-B1 evalúa la confirmación, pero no persiste ni cambia estados. En 2I-B2B deberán separarse de la fecha prevista los efectos legacy de `apiCrearOffboarding()` y `offRecalcularMovimientoSinLock_()` en `BackendOffboarding.js`, además de `tareaRecalcularMovimientoSinLockInternoV18_()` en `BackendTareas.js` (incluidas sus rutas de recálculo manual y después de cambios de tareas). Esas rutas hoy pueden pasar la persona a `INACTIVO` por fecha y cerrar el movimiento al completarse tareas. No se modifican aquí.

La instalación no toca `ReglasHitos`, `ReglasProveedor`, tareas, accesos, personas, auditorías históricas ni cierres. El motor V1.9 permanece en `NO`; notificaciones, endpoint de confirmación y cambios de estado esperan la siguiente subfase.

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

La aplicabilidad del ticket conjunto ya está configurada en Sheets mediante siete reglas por operación. El servicio interno aún no está conectado a la Web App. El conjunto indivisible incluye CORREO, PROKEY, PROCLOUD, ACADEMIA y SALESFORCE; la configuración puede asociar expresamente otros sistemas existentes del franquiciante, sin añadirlos por inferencia. El código permite preparar datos, elegir redireccionamiento SI/NO, registrar manualmente el envío y referencia, hacer seguimiento/incidencias y guardar confirmaciones independientes de baja y redireccionamiento. No contacta al proveedor ni modifica cuentas. La conservación solicitada o activa bloquea registrar el ticket como enviado; falta de aseguramiento se conserva como riesgo informativo y no se marca automáticamente.

La autorización de continuidad se resuelve por operación y sistema. En cada alcance se prefiere la regla específica del sistema y luego la genérica; la precedencia entre alcances sigue OPERACIÓN > PERFIL > GENERAL. Responsable administrativo, aprobador y custodio son conceptos separados. Existen siete autorizaciones instaladas para la solicitud inicial de conservación; el resto de reglas nuevas de la Fase 2H todavía está en código de previsualización.

El esquema confirmado por el usuario en el Spreadsheet de desarrollo es 1.6.0, con 27 hojas. Hay 72 reglas de responsabilidades (incluidas seis relaciones de herencia), siete reglas de proveedor y siete hitos iniciales de continuidad. `PROCEDIMIENTOS_V19_ACTIVO=NO`; la capa de continuidad no se conecta a endpoints operativos. `OFF-2026-0001` no se modificó.

Siguen pendientes la interfaz operativa de continuidad, el ledger por movimiento, la instalación de las 49 responsabilidades y 14 hitos propuestos por la Fase 2H, confirmaciones técnicas externas, excepciones, cierres operativo/definitivo e incidencias posteriores. La liberación solo registra el destino como `PENDIENTE_RESOLUCION`.

### Fase 2F — autorización nominativa y responsabilidades del ticket

El código de resolución admite el aprobador `JEFE_INMEDIATO` en reglas `ReglasHitos`. Antes de aceptar una autorización, comprueba la identidad estable autenticada, el snapshot verificado del movimiento, ausencia de discrepancia, cuenta activa y permisos vigentes para la operación. Ser gerente no sustituye esta identidad. La autorización inicial de conservación está instalada mediante siete reglas explícitas de operación. La Fase 2H propone 14 hitos adicionales para cambios de custodio y liberaciones, aún no instalados. El Salvador es definitivo y México provisional; el motor continúa apagado.

Para el ticket conjunto, las seis acciones se resolverán mediante relaciones declarativas en `ReglasResponsables.hereda_de_accion`, no mediante correspondencias fijas en código. La propuesta conecta PREPARAR/REGISTRAR/SEGUIR con SOLICITAR, CONFIRMAR_BAJA y CONFIRMAR_REDIRECCION con CONFIRMAR_BAJA_EXTERNA, y REGISTRAR_INCIDENCIA con SEGUIR. La propuesta está solo en código de previsualización: hasta completar la migración y aplicación administrativa, las acciones nuevas sin regla permanecen bloqueadas. Una relación resuelve responsables, no ejecuta ni confirma acciones externas.

En el estado actual previo a Fase 2G, las reglas existentes de MX-01/MX-02 conservan `VARIABLE` y selección manual. El movimiento no guarda una identidad estable elegida para esa decisión, por lo que las acciones nuevas no se desbloquean para cualquiera con rol RRHH o GERENCIA. La propuesta 2G cambia las futuras responsabilidades del ticket a RRHH de manera explícita en las reglas de operación; no completa tareas antiguas ni conserva decisiones ya registradas.

### Fase 2G — responsabilidades editables del ticket

La distribución actual aprobada es SV-SS RRHH; SV-SA y SV-SM GERENCIA; MX-AGS, MX-GPE, MX-01 y MX-02 RRHH. México podrá cambiar posteriormente por edición de Sheets. El plan compara cada acción fuente por separado: `SOLICITAR_BAJA_EXTERNA` y `CONFIRMAR_BAJA_EXTERNA`. En las cuatro operaciones mexicanas propone ocho cambios a reglas explícitas de operación; conserva intactas las 42 reglas legacy y las demás reglas explícitas. También propone seis relaciones generales de herencia declarativa. No propone cambios a las siete reglas de `ReglasProveedor` ni a las siete de `ReglasHitos`.

El ticket de Argentina/franquiciante es indivisible entre CORREO, PROKEY, PROCLOUD, ACADEMIA y SALESFORCE. Las responsabilidades por sistema no son aplicables a las actuaciones de este ticket: no se puede repartir una solicitud única en bajas parciales. La configuración del proveedor sigue limitada a las siete operaciones explícitas existentes; la relación general de acciones no vuelve aplicable el proveedor a operaciones futuras.

`resumenResponsabilidadesTicketFase2GV19()` es un diagnóstico ADMIN global de solo lectura que presentaba la matriz y la propuesta inicial. La migración y configuración de Fase 2G fueron completadas y validadas por el usuario en Apps Script; el estado confirmado es esquema 1.6.0, 72 reglas de responsabilidades con seis relaciones de herencia, siete reglas de proveedor y siete reglas iniciales de `ReglasHitos`. No repetir la aplicación 2G.

El resumen de responsabilidades admite de forma estricta una instalación 1.5.0 válida para facilitar la revisión previa a migración: la ausencia de `hereda_de_accion` se representa vacía solo en memoria. No se altera la hoja ni se relaja el lector global. Una versión/encabezados incongruentes o cualquier otro encabezado faltante se rechazan. La función de aplicación sigue exigiendo la versión y estructura física 1.6.0.

La migración aditiva específica está disponible mediante `previsualizarMigracionHerenciaResponsablesV19()` y `migrarHerenciaResponsablesV19()` en `Instalador.js`. Ambas requieren ADMIN global; la aplicación además usa `ScriptLock`, vuelve a comprobar la columna H y preserva las columnas A:G. Solo añade `ReglasResponsables.hereda_de_accion` y actualiza `Configuracion.VERSION_DB` como texto. El motor de procedimientos debe permanecer en NO. Los estados de ejecución parcial con encabezado 1.6.0 y versión 1.5.0 son recuperables si H2:H no contiene valores ni fórmulas. La previsualización debe revisarse antes de autorizar la función de escritura.

Los cambios de responsable afectan resoluciones futuras. No reescriben las tareas ya materializadas, las decisiones completadas ni los snapshots históricos. La configuración manual de Sheets no se incorpora automáticamente a `Auditoria`; las actuaciones administrativas realizadas por la función de aplicación sí generan eventos auditables. El proveedor sigue siendo quien ejecuta la baja técnica y la evidencia de confirmación permanece independiente del registro de que el ticket fue enviado.

`diagnosticarConfiguracionFase2FV19()` y su alias `previsualizarAutorizacionesFase2FV19()` son diagnósticos ADMIN global de solo lectura. Las siete reglas iniciales de autorización de continuidad fueron instaladas y validadas por el usuario; no deben volver a insertarse. La Fase 2H propone responsabilidades y aprobaciones adicionales para gestión de cuentas, cambio de custodio y liberación.

La fase 2C instaló siete reglas explícitas de alcance OPERACION para Argentina/franquiciante, una por operación, con el conjunto indivisible de cinco sistemas. No hay herencia GENERAL o PERFIL en esta configuración inicial; las futuras operaciones requieren su propia regla autorizada. La aplicación de Fase 2C fue validada por el usuario y no se repite en esta fase.

La jefatura vigente se administra en `Personas.jefe_inmediato_usuario_id`, que referencia el ID interno estable de `Usuarios`. El ID no depende del correo; la autenticación sigue resolviéndose desde el email verificado por `Session.getActiveUser()` hacia la fila activa del usuario. El modelo de Apps Script no aporta un subject inmutable de Google, así que cambios administrativos de correo deben preservar el `usuario_id` y tener control.

Cada movimiento nuevo captura identidad snapshot y estado de verificación de su jefatura. El email legacy `Movimientos.jefatura_email` no se usa para poblar movimientos existentes. Para una persona nueva solo se vincula si el email corresponde a una identidad única, activa y con permisos en la operación; si no, se conserva el comportamiento de creación previo y el snapshot queda pendiente de vinculación. No se crea una aprobación nominativa sin identidad verificable.

Una aprobación `JEFE_INMEDIATO` requiere coincidencia exacta con la identidad autenticada, cuenta activa y permisos actuales con alcance de operación. No se exige un rol GERENCIA para la identidad nominativa; un usuario distinto con rol GERENCIA no puede aprobar por ese rol. La autoridad está aprobada para El Salvador y es provisional para México; las reglas iniciales de conservación se instalaron en fase anterior.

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

La migración 1.6.0 se ejecutó manualmente y la configuración de Fase 2G fue validada en Apps Script. El usuario confirmó que las 72 reglas de responsabilidades incluyen seis relaciones de herencia; la matriz del ticket y sus excepciones mexicanas se consideran instaladas. La Fase 2H no modifica esa configuración.

### Fase 2H — responsabilidades y autorizaciones de continuidad

El usuario confirmó el esquema 1.6.0 y la configuración existente de 72 responsabilidades, siete reglas de proveedor y siete autorizaciones iniciales. La fase 2H no modifica esa configuración ni requiere una migración. El código prepara un diagnóstico y una función de aplicación separada; la matriz de continuidad todavía no se ha instalado y el motor continúa apagado.

La propuesta contiene 49 reglas explícitas por operación (siete acciones para cada una de las siete operaciones). IT registra el aseguramiento del acceso personal y ejecuta técnicamente los cambios de custodio/liberaciones. Las gestiones administrativas —solicitar continuidad, administrar revisiones, solicitar cambio de custodio y solicitar finalización— corresponden inicialmente a RRHH en SV-SS y las operaciones mexicanas, y a GERENCIA en SV-SA/SV-SM. La matriz es editable en `ReglasResponsables`; México es provisional según la política empresarial. Una regla no otorga permisos y una operación futura no hereda estos responsables.

La autorización inicial para conservar cuentas permanece en las siete reglas instaladas de `CONTINUIDAD_SOLICITADA`. Se proponen 14 reglas nominativas adicionales en `ReglasHitos`: jefe inmediato verificado autoriza cambios de custodio y liberaciones, por cuenta y operación. El rol GERENCIA no sustituye la identidad nominal. Las solicitudes y decisiones quedan diferenciadas de la ejecución técnica IT, que exige evidencia auditada. Una revisión vencida queda pendiente y no causa revocación automática. Una liberación ejecutada no certifica que el proveedor desactivó o transfirió la cuenta; mantiene el destino como `PENDIENTE_RESOLUCION`.

`resumenConfiguracionContinuidadFase2HV19()` es ADMIN global y de solo lectura; simula la configuración y separa errores, conflictos y pendientes operativos. La ejecución real de aplicación se interrumpió por la validación de Sheets en `ReglasResponsables.accion`, que no admitía las dos acciones técnicas nuevas. El diagnóstico confirmó una regla válida en la fila 1031 y una fila parcial en 1032; también contó como incompletas filas vacías con checkboxes `false`. El código ahora las clasifica como huecos semánticos, pero conserva como anomalía una fila con `operacion_id` y acción vacía. El contenido actual y las 63 intenciones auditadas no identifican qué acción llegó a esa fila: no reintentar ni limpiar hasta repetir el diagnóstico y contrastar la fila con un respaldo anterior al intento.

El diagnóstico forense lee la tabla física de responsabilidades, identifica reglas válidas, huecos semánticamente vacíos, incompletas, acciones desconocidas y duplicados; verifica la lista desplegable y compara filas con las intenciones auditadas, sin escribir. Las casillas `false` por sí solas no convierten una fila en regla. Una intención auditada describe el plan, no certifica la escritura. Para el residuo observado, `previsualizarLimpiezaResiduoContinuidadFase2HV19()` informa las acciones candidatas y bloquea la limpieza automática: la fila 1032 coincide con varias reglas de SV-SS y no hay una asignación de número de fila en la auditoría. La comprobación necesaria es comparar A:H y fórmulas de esa fila con un respaldo anterior al intento y confirmar que no hubo edición posterior; sin esa evidencia no se debe limpiar. `previsualizarReparacionValidacionContinuidadFase2HV19()` y `repararValidacionContinuidadFase2HV19()` cubren por separado la reparación de la validación exclusiva `ReglasResponsables!B2:B`; la función de escritura requiere ADMIN global, motor apagado, esquema 1.6.0 y lock, y no altera valores. `recuperarEscrituraParcialContinuidadFase2HV19()` solo permite un reintento idempotente cuando las filas y las intenciones son inequívocas. Ninguna función de reparación se ha ejecutado desde Codex.

La notificación prioritaria a IT posterior a una confirmación humana de salida efectiva no está implementada ni activada. El código legacy todavía puede ejecutar transiciones por alcanzar la fecha prevista; la confirmación explícita y la semántica nueva no están operativas. Tampoco hay envíos, triggers ni cambios externos.

### Fase 2I-B1 — Contrato puro de salida efectiva (preparación)

El código legacy utiliza `Movimientos.fecha_efectiva` como fecha prevista y como umbral de transiciones: si la fecha ya llegó al crear un offboarding legacy, puede marcar `Personas.estado_laboral=INACTIVO`; los recálculos legacy también pueden hacerlo y cerrar el movimiento al completarse las tareas obligatorias. `PROCEDIMIENTOS_V19_ACTIVO=NO` no bloquea esas rutas legacy. Para movimientos nuevos con snapshot de procedimiento V1.9, la creación y los recálculos preservan el estado laboral y el estado del movimiento ante la fecha prevista; los registros sin marcador conservan el comportamiento V1.8. No se reinterpretan movimientos históricos sin snapshot.

`SalidaEfectivaV19.js` contiene el helper puro y el servicio privado `salidaEfectivaV19ConfirmarInterno_()`. El servicio usa la identidad de sesión del backend, valida usuario activo/ID estable, resuelve `CONFIRMAR_SALIDA_EFECTIVA` desde `ReglasResponsables` y requiere una concesión explícita de ese rol con alcance a la operación. Solo admite snapshots V1.9 válidos y movimientos OFFBOARDING abiertos en `EN_BAJA`; la fecha se valida contra el día local de la operación. Persiste únicamente las cuatro columnas nominativas de `Movimientos`; después cambia `Personas.estado_laboral` de `ACTIVO` a `INACTIVO` y audita esa transición por separado. Si ya estaba `INACTIVO`, no inventa un cambio. La intención determinista permite recuperar una interrupción entre ambas hojas. Repeticiones idénticas son idempotentes; confirmaciones parciales o contradictorias quedan bloqueadas para diagnóstico.

El servicio no tiene endpoint ni se llama desde WebApp.js. Está cerrado con `PROCEDIMIENTOS_V19_ACTIVO=NO` y también mientras el evento `SALIDA_EFECTIVA_CONFIRMADA` y el productor seguro de outbox de IT no estén implementados. No modifica tareas, accesos ni cierre. Sheets no brinda una transacción ACID entre `Movimientos`, `Personas` y `Auditoria`: una intención previa y las escrituras verificadas permiten reintentar la transición laboral/auditoría faltante después de una confirmación completa; una escritura parcial de los cuatro campos requiere diagnóstico y no se sobrescribe. 2I-B2C debe completar el outbox antes de habilitar una confirmación operativa. No se accedió ni escribió el Spreadsheet real.

El esquema 1.7.0 y las siete reglas `CONFIRMAR_SALIDA_EFECTIVA` ya están instalados, según el estado confirmado por el usuario. El servicio sigue inaccesible desde la Web App y cerrado hasta completar el evento/outbox B2C y activar el procedimiento de forma separada. No existen confirmaciones operativas nuevas ni cambios de movimientos históricos.

El contrato de outbox `SALIDA_EFECTIVA_CONFIRMADA` y su productor/reconciliación interna se prepararon en 2I-B2C, descritos a continuación. No se han creado eventos reales ni se definieron destinatarios/reglas IT. La confirmación, el evento pendiente, el aviso enviado, la actuación técnica y el cierre administrativo son acontecimientos distintos.

No se requiere ejecutar funciones manuales en Apps Script: las pruebas locales usan fixtures y el servicio operativo permanece cerrado.
### Fase 2I-B2C — Outbox de salida efectiva

`EventosNotificacion` se reutiliza sin columnas ni migración de esquema. `SALIDA_EFECTIVA_CONFIRMADA` usa el ID `EV19:SALIDA_EFECTIVA:<movimiento_id>` y la clave `NEGOCIO:SALIDA_EFECTIVA:<movimiento_id>`. El payload se reconstruye solo desde los cuatro campos explícitos de Movimientos y la auditoría determinista coincidente; nunca desde la fecha prevista ni `Personas.estado_laboral`. Incluye fecha real, timestamp, identidad auditada y un resumen de estados existentes de ContinuidadAccesos.

El productor específico se llama bajo el `ScriptLock` del servicio de confirmación. La reconciliación administrativa privada adquiere su propio lock y solo agrega eventos `PENDIENTE`; no materializa ni envía. Si existe una clave duplicada, un ID colisionado o contenido contradictorio, bloquea sin escoger ni sobrescribir. Un fallo posterior a una escritura aceptada se recupera por el ID y dedupe deterministas. Las auditorías deterministas de B2B no se duplican.

La función visible `diagnosticarOutboxSalidaEfectivaV19()` requiere ADMIN global y solo lee; su resumen omite nombres y correos. El flag `PROCEDIMIENTOS_V19_ACTIVO` continúa en NO y una barrera interna adicional mantiene cerrada la confirmación hasta que se implemente y valide la entrega prioritaria a IT. El evento pendiente no es una notificación enviada, la transición laboral puede requerir reconciliación, y ninguna de ambas acciones ejecuta una baja técnica.

La cola prioriza `SALIDA_EFECTIVA_CONFIRMADA` con orden determinista y servicio ordinario después de un máximo de tres eventos prioritarios consecutivos cuando ambos grupos están elegibles. El orden de llegada de eventos ordinarios se conserva; los prioritarios se ordenan por fecha de creación e ID. Esta política reduce la espera, pero no garantiza inmediatez: el ciclo de despacho existente tiene intervalo de cinco minutos cuando los triggers estén instalados. No se crean ni activan triggers.

Los destinatarios se resolverán mediante `ReglasNotificacion` y una audiencia de `Audiencias`/`MiembrosAudiencia`, nunca desde el snapshot `Movimientos.it_email`. Cada miembro debe corresponder a un único usuario activo con `usuario_id` y permiso IT explícito para la operación. El rol ADMIN por sí solo no habilita como destinatario IT. Regla específica de operación prevalece sobre regla general; falta de audiencia, ambigüedad, duplicados, usuario inactivo, permiso ausente o alcance incorrecto bloquea el evento. La elegibilidad se vuelve a validar al reservar cada entrega, por lo que una entrega pendiente no sale a una dirección que dejó de estar autorizada. No hay fallback a direcciones no verificadas.

La validación física de `EventosNotificacion.evento_codigo` tiene una vista ADMIN de solo lectura (`previsualizarValidacionSalidaEfectivaV19()`) y una reparación acotada preparada (`repararValidacionSalidaEfectivaV19()`) que actualiza solo validaciones en esa columna y conserva valores, fórmulas y reglas existentes. La reparación NO está autorizada ni se ejecutó; carece de auditoría de aplicación y su evidencia queda en el historial de versiones de Sheets. El resumen de preparación (`previsualizarDespachoSalidaEfectivaV19()`) también es solo lectura y no expone correos.

El mensaje utiliza `fecha_salida_real` confirmada y advierte que no acredita la ejecución técnica. `PROCESADO` no significa envío; `ENVIADA` solo refleja que MailApp retornó, no confirma recepción; `INCIERTA` no se reintenta automáticamente. Los errores recuperables siguen la política existente. No se promete entrega exactamente una vez ni inmediatez. La audiencia y sus hojas deben tener protección administrativa adecuada en Sheets: las reglas de destinatarios no otorgan autorización para editarlas.

El circuito sigue cerrado: `SALIDA_EFECTIVA_V19_CIRCUITO_IT_LISTO_` continúa falso y `PROCEDIMIENTOS_V19_ACTIVO=NO`; no hay endpoint de confirmación, envío, trigger nuevo ni evento real creado. Las funciones manuales disponibles son diagnósticos de lectura. La reparación física es una operación de escritura PREPARADA, NO AUTORIZADA.
