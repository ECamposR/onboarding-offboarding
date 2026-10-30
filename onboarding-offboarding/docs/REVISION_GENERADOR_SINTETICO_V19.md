# Revisión del generador sintético V1.9

## Responsable de baja externa

`offPreparar_()` en `BackendOffboarding.js` resuelve `SOLICITAR_BAJA_EXTERNA`. Con `PROCEDIMIENTOS_V19_ACTIVO=NO`, toma la regla legacy específica de operación; con el flag activo, llama a `procedimientosV19ResolverResponsableContexto_()`. Si la regla es `VARIABLE` o tiene selección manual, requiere `entrada.responsable_baja_externa_rol` y acepta únicamente los roles de `OFF_ROLES_BAJA_VARIABLE` (RRHH o GERENCIA). `Index.html` ya envía ese mismo campo desde el selector manual.

MX-01 y MX-02 fallaban en la previsualización porque sus reglas legacy requieren selección manual y `datosSinteticosV19Entrada_()` no incluía el campo. El generador ahora obtiene la regla por el mismo camino legacy/configurable que el servicio, valida que exista una identidad activa con permiso para la operación y pasa el rol en `responsable_baja_externa_rol`. Las reglas `VARIABLE` eligen RRHH primero y GERENCIA después, respetando el catálogo del backend. Las reglas fijas conservan su rol declarado. El resumen muestra requisito, rol y resultado de resolución; no muestra emails.

Si falta una identidad RRHH/IT/GERENCIA requerida por el propio movimiento, si la regla fija no tiene identidad autorizada o si una selección manual no tiene una identidad RRHH/GERENCIA elegible, el plan queda bloqueado. Un permiso de una operación no se reutiliza para otra.

## Flag de procedimientos y aislamiento de la prueba

`PROCEDIMIENTOS_V19_ACTIVO` se consulta en `BackendMovimientos.js` y `BackendOffboarding.js` para usar el resolvedor declarativo y capturar snapshots al generar tareas y movimientos. Los recálculos gestionados de offboarding conservan `EN_BAJA` y el estado laboral ante una fecha prevista vencida; las rutas legacy sin snapshot mantienen su transición V1.8. `EstadosFechaV19.js` utiliza el flag independiente `ESTADOS_LABORALES_V19_AUTO`.

El productor/despachador de notificaciones tiene barreras propias: `NOTIFICACIONES_V19_ACTIVAS`, la configuración del despacho y, para salida efectiva, `SALIDA_EFECTIVA_V19_CIRCUITO_IT_LISTO_`. La función generadora comprueba además que no haya triggers en el proyecto, y llama directamente a `apiCrearOnboardingContextoV18_()` y `apiCrearOffboarding()`, no a wrappers Web que generan eventos. Las verificaciones locales confirman que la ruta no invoca `MailApp`, no crea eventos de notificación ni confirma una salida efectiva.

Por tanto, en este proyecto de desarrollo es técnicamente viable habilitar `PROCEDIMIENTOS_V19_ACTIVO=SI` para que los movimientos del lote reciban snapshots V1.9, mientras se conservan `NOTIFICACIONES_V19_ACTIVAS=NO`, `ALERTAS_V19_ACTIVAS=NO`, `ESTADOS_LABORALES_V19_AUTO=NO`, la barrera de salida efectiva cerrada y cero triggers. El generador no cambia ninguna de esas condiciones. El flag es global al proyecto: durante su vigencia otras llamadas manuales a servicios que consultan el motor pueden usar reglas y plantillas V1.9; esta conclusión cubre el generador revisado, no una garantía general para cualquier función ejecutada mientras el flag esté activo.

No se habilitó el flag ni se ejecutó el generador durante esta revisión.

## Fechas y migraciones

Las fechas de casos se calculan respecto de `Operaciones.zona_horaria` (con la zona del script como respaldo si el registro no declara una). La fecha prevista no rellena los campos explícitos de confirmación. El servicio crea offboardings en `EN_BAJA`; el snapshot V1.9 evita que la fecha prevista los marque `INACTIVO`. No se crean eventos `SALIDA_EFECTIVA_CONFIRMADA` al crear el movimiento.

El fallo de `pruebaMigracionEsquemaResponsablesV19Pura()` era una aserción del test: la migración 1.5.0 → 1.6.0 comparaba su versión objetivo 1.6.0 con `DB_VERSION` (1.7.0). Se corrigió el test para comparar con la constante objetivo de esa migración. La migración 1.6.0 → 1.7.0 se verifica aparte mediante `pruebaSalidaEfectivaMigracionV19Pura()`.

## Incidente de creación de lote (octubre de 2026)

`apiCrearOnboardingContextoV18_()` crea la variable local `persona`. En la rama para una persona nueva con jefe inmediato verificado, el bloque previo a las escrituras preparaba la auditoría `ASIGNAR_JEFE_INMEDIATO`, pero se refería a `person` (variable inexistente) en vez de `persona`. El `ReferenceError` ocurría antes de la primera llamada a `ctxEscribirRangoV18_()` del servicio. La corrección usa `persona` para guardar los campos de seguimiento de la asignación y construir el motivo de auditoría. La misma función de servicio atiende la creación normal desde Web y el generador; por tanto, el defecto afectaba esa rama de onboarding en ambas rutas, no las bajas.

La prueba focalizada ejecuta `apiCrearOnboardingContextoV18_()` real hasta las llamadas de escritura, con lock, servicios de datos y escritura simulados. Verifica persona, movimiento, tareas, snapshot V1.9 y ambas auditorías. No usa el Spreadsheet real, correo ni productor de eventos.

El limpiador existente `limpiarDatosSinteticosV19(lote_id)` puede cerrar un lote `INCOMPLETO` con una intención y cero registros detectados: el plan de limpieza verifica marcadores, IDs y referencias; con cero filas objetivo registra `INTENCION_LIMPIEZA` y, tras verificar de nuevo, `LIMPIEZA_COMPLETA`. No elimina la intención ni las auditorías del manifiesto. Se agregó `previsualizarCierreLoteIncompletoDatosSinteticosV19()`, que exige ADMIN, selecciona solamente el único lote incompleto y bloquea si el manifiesto, las referencias, el plan o la selección son ambiguos.

La previsualización informa `NO_DETECTADA_POR_MARCADORES_Y_REFERENCIAS`, no una garantía absoluta de ausencia: inspecciona el nombre sintético exacto, el marcador del movimiento y dependencias rastreables por IDs. La lectura no puede descartar un registro ajeno o huérfano que carezca del marcador esperado y no tenga una relación detectable. Para este incidente concreto, el stack trace ubica el error antes de cualquier escritura de persona, movimiento o tareas dentro del servicio; el diagnóstico posterior no encontró esas filas ni auditorías funcionales relacionadas. Esta evidencia permite revisar el cierre del manifiesto, sujeto al resultado de la previsualización real.

La previsualización y las suites locales no sustituyen una lectura manual de ese resultado. No se ejecutó el generador ni la limpieza real.

## Duración observada

La lentitud no identifica por sí sola una regresión. `crearDatosSinteticosV19()` planifica antes del lock y repite el preflight dentro del lock; cada planificación previsualiza los 14 casos. Después crea cada caso mediante su servicio normal, registra intención y resultado, relee filas para capturar membresía y, cuando corresponde, diversifica el estado de una tarea mediante otro servicio. El servicio de onboarding también adquiere su propio `ScriptLock`, relee movimientos, prepara tareas y valida límites antes de escribir persona, movimiento, tareas y auditoría. Esa secuencia produce bastantes accesos seriales a Sheets; el error observado ocurrió en el primer onboarding, antes de que dicho servicio escribiera sus filas. No hay una medición de duración por etapa en el reporte del lote, así que no se atribuye el tiempo de 115/120 segundos a una llamada concreta. No se redujeron lecturas ni controles de seguridad en este cambio.
