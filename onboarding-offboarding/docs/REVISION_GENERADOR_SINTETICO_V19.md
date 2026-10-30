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
