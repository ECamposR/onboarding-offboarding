# Datos sintéticos V1.9

## Alcance

Las herramientas trabajan sobre el Spreadsheet vinculado al proyecto actual. No crean otra base, no instalan estructura y no modifican reglas, usuarios, permisos, audiencias ni flags. Requieren esquema 1.7.0 y ADMIN global.

`previsualizarDatosSinteticosV19()` es el primer paso y es solo lectura. La generación exige que `PROCEDIMIENTOS_V19_ACTIVO=SI` ya esté habilitado por el administrador para que los movimientos nuevos reciban el snapshot V1.9. La herramienta nunca cambia ese flag. `NOTIFICACIONES_V19_ACTIVAS`, `ALERTAS_V19_ACTIVAS` y `ESTADOS_LABORALES_V19_AUTO` deben permanecer en `NO`; la barrera de salida efectiva debe continuar cerrada y no debe haber triggers instalados. Si una condición difiere, la generación se bloquea.

## Lote y casos

Cada ejecución autorizada crea un `lote_id` UUID y 14 casos: un onboarding y un offboarding para cada operación activa de la matriz `SV-SS`, `SV-SA`, `SV-SM`, `MX-AGS`, `MX-GPE`, `MX-01` y `MX-02`. Las fechas se distribuyen entre pasadas, actuales y futuras con relación a la fecha local de cada operación (`Operaciones.zona_horaria`). Los servicios reales validan cada caso antes de permitir la generación. Las tareas empiezan pendientes; el lote cambia algunas a `EN_PROCESO` o `BLOQUEADA`, y completa tareas solamente si queda otra obligación pendiente.

Para las bajas, el plan usa la acción efectiva `SOLICITAR_BAJA_EXTERNA`. Si la regla fija un rol, comprueba que exista una identidad activa autorizada para esa operación. Si la regla requiere selección manual (`VARIABLE`), elige el primer rol permitido por el catálogo de offboarding que tenga identidad elegible (`RRHH`, luego `GERENCIA`) y lo pasa mediante el mismo campo `responsable_baja_externa_rol` que usa el formulario normal. La previsualización expone el requisito y el rol resuelto, sin correos. Si no existe una identidad dentro del alcance, el caso se bloquea.

Los nombres y observaciones llevan un marcador sintético exacto que incluye lote y caso. El manifiesto persistente se guarda como filas append-only en `Auditoria` (`entidad=LOTE_SINTETICO_V19`): registra inicio, intención de cada caso antes de invocar el servicio, IDs verificados después, estado completo e intervenciones de limpieza. Esto permite localizar escrituras parciales usando la intención, el marcador exacto y las relaciones del servicio; un prefijo de nombre por sí solo no es suficiente. Los manifiestos no se eliminan al limpiar el lote.

Las personas ficticias no reciben correo corporativo ni se crean usuarios Workspace. Los servicios existentes requieren responsables de RRHH, IT y GERENCIA; se resuelve una identidad real, activa y autorizada por rol y operación. En una persona sintética nueva, el servicio de jefatura puede vincular nominativamente al GERENCIA seleccionado desde el correo requerido por el movimiento. Esa relación pertenece al caso ficticio, no crea ni modifica la identidad real. La previsualización debe revisarse para aceptar las identidades y snapshots operativos actuales.

La generación llama directamente a `apiCrearOnboardingContextoV18_()` y `apiCrearOffboarding()`, no a wrappers Web que encolan eventos. No confirma salidas efectivas, no revoca accesos, no crea accesos o activos ficticios, no ejecuta servicios externos y no llama a `MailApp`.

## Diagnóstico y limpieza

`diagnosticarDatosSinteticosV19()` informa lotes, intenciones, IDs verificados, registros relacionados y bloqueos sin escribir. `previsualizarLimpiezaDatosSinteticosV19(lote_id)` examina un lote explícito (sin ID lista los lotes para revisión) y no escribe.

`limpiarDatosSinteticosV19(lote_id)` requiere el ID exacto. Bajo `ScriptLock` vuelve a calcular la membresía y las referencias, compara la fila inmediatamente antes de limpiar, rechaza fórmulas o datos modificados y usa `clearContent()` solo sobre las filas lógicas del lote, en orden de dependencias. No elimina ni desplaza filas; conserva formatos y validaciones. El orden es notificaciones, eventos, alertas, continuidad, tareas, accesos, activos, movimientos, personas y auditoría de negocio relacionada. Se conservan las filas del manifiesto y todas las tablas de configuración.

La limpieza bloquea referencias externas, IDs duplicados, fórmulas, estados de entrega desconocidos, y cualquier entrega `ENVIANDO`, `ENVIADA` o `INCIERTA`. También requiere notificaciones y alertas desactivadas y cero triggers. Las intenciones por fila permiten reanudar una interrupción después de limpiar contenido y antes de registrar su resultado; las filas ya ausentes sin intención previa bloquean la operación.

La persistencia de manifiesto e inserción de filas en Sheets no forma una transacción distribuida con los servicios de movimiento. Una interrupción puede dejar el lote `INCOMPLETO`; la generación de otro lote se bloquea hasta que el caso parcial se diagnostique y se limpie. Si el marcador, las auditorías o las relaciones no identifican los registros inequívocamente, la limpieza requiere investigación manual y no elimina esos datos.

## Semántica de fecha y flags

El generador no interpreta `fecha_efectiva` como confirmación. El servicio de offboarding crea movimientos en `EN_BAJA`; los movimientos nuevos con snapshot de procedimiento no activan la transición legacy a `INACTIVO` por alcanzar la fecha prevista. No se crean los cuatro campos de confirmación ni eventos `SALIDA_EFECTIVA_CONFIRMADA`. Los movimientos legacy sin snapshot conservan la semántica V1.8.

La creación requiere que un administrador habilite previamente `PROCEDIMIENTOS_V19_ACTIVO=SI`; esta herramienta no modifica flags. Para ejecutar solo este generador en desarrollo, mantener `NOTIFICACIONES_V19_ACTIVAS`, `ALERTAS_V19_ACTIVAS` y `ESTADOS_LABORALES_V19_AUTO` en `NO`, la barrera de salida efectiva cerrada y cero triggers. El flag de procedimientos cambia la selección de perfiles, snapshots, tareas y responsables para nuevas operaciones V1.9; no equivale por sí mismo a habilitar el despachador, cuyo flag y barreras son independientes. Aun así, mientras permanezca en `SI`, otras funciones que usan el motor pueden resolver responsabilidades o procedimientos configurables. Evitar ejecutar otras mutaciones administrativas u operativas durante esa prueba.

## Orden manual

1. Ejecutar `previsualizarDatosSinteticosV19()` y revisar esquema, flags, triggers, roles resueltos, operación y bloqueos.
2. Después de revisar la previsualización y habilitar manualmente el flag de procedimientos cuando corresponda, `crearDatosSinteticosV19()` crea el lote y devuelve su `lote_id`.
3. `diagnosticarDatosSinteticosV19()` permite inspeccionar el manifiesto. Para limpiar, ejecutar primero `previsualizarLimpiezaDatosSinteticosV19("<lote_id>")`.
4. `limpiarDatosSinteticosV19("<lote_id>")` es una escritura administrativa y requiere autorización expresa posterior. No forma parte de la primera prueba manual autorizada.

No ejecutar aquí la generación ni la limpieza sobre Sheets.
