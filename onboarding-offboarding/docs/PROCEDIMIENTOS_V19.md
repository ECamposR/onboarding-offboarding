# Procedimientos configurables V1.9

## Situación y compatibilidad

Las tareas actuales se generan desde `Plantillas` al crear onboarding u offboarding y se materializan en `Tareas`. `ReglasResponsables` ya contiene reglas por `operacion_id` y `accion`; sus IDs y filas no se sustituyen. `Movimientos.perfil` ya representa `TECNICO`/`NO_TECNICO`, por lo que el perfil operativo nuevo usa un campo separado.

El nuevo modelo permanece apagado con `Configuracion.PROCEDIMIENTOS_V19_ACTIVO=NO`. En ese modo los generadores conservan el camino actual. Cuando un administrador habilite el modelo, los ajustes se evalúan solo durante la creación de un movimiento y las tareas resultantes quedan materializadas. No se releen ni regeneran tareas de movimientos existentes. El snapshot de configuración se escribe en el movimiento nuevo; la migración deja vacíos esos campos en movimientos anteriores.

## Esquema

La migración de procedimientos ya agregó tres hojas (21 a 24). Esta fase propone una cuarta hoja aditiva, `ContinuidadAccesos`, y el instalador declara versión de esquema `1.3.0` (25 hojas esperadas). La migración nueva no se ha ejecutado contra el Spreadsheet real.

| Hoja | Columnas | Uso |
| --- | --- | --- |
| `PerfilesProceso` | `perfil_proceso_id`, `codigo`, `nombre`, `descripcion`, `activo` | Registros editables que agrupan operaciones. |
| `AjustesPlantillas` | `ajuste_id`, `alcance_tipo`, `alcance_id`, `tipo_movimiento`, `accion`, `codigo_tarea`, `atributos_json`, `activo`, `comentario` | Ajustar, agregar o excluir tareas declarativamente. |
| `ReglasHitos` | `regla_hito_id`, `alcance_tipo`, `alcance_id`, `tipo_movimiento`, `hito_codigo`, `condicion_codigo`, `rol_aprobador`, `aprobacion_requerida`, `orden`, `activo`, `comentario` | Registrar reglas futuras de hitos y autorizaciones, con catálogos cerrados. |
| `ContinuidadAccesos` | `continuidad_id`, `movimiento_baja_id`, `acceso_id`, `persona_id`, `operacion_id`, `sistema_id`, snapshot de estado de origen, aseguramiento, autorización, solicitud, custodio, revisión, destino, auditoría de última transición | Ledger por cuenta y movimiento de baja; conserva el vínculo al `acceso_id` original sin actualizar la fila compartida de `Accesos`. |

Cambios aditivos:

- `Operaciones.perfil_proceso_id` enlaza operación y perfil.
- `Movimientos.perfil_proceso_id` y `Movimientos.procedimiento_snapshot_json` guardan el perfil y snapshot aplicados al crear un movimiento con el modelo activo.
- `Configuracion.PROCEDIMIENTOS_V19_ACTIVO` inicia en `NO`.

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

## Continuidad de cuentas: límites de esta fase

`ContinuidadAccesosV19.js` agrega servicios internos no publicados por la Web App. `continuidadV19ListarRecursos_()` es de solo lectura y obtiene una fila por `acceso_id`, incluso si una persona tiene varias cuentas del mismo sistema. Nunca copia `usuario_sistema` ni credenciales. No modifica `Accesos`, `Personas`, `Movimientos` ni `Tareas`.

Las mutaciones internas requieren offboarding abierto en `EN_BAJA`, acceso del ejecutor a la operación, una regla explícita en `ReglasResponsables`, `PROCEDIMIENTOS_V19_ACTIVO=SI` y, cuando aplique, una regla `CONTINUIDAD_CUENTA` en `ReglasHitos`. No se han creado reglas de responsable ni de hito por defecto. Con el valor actual `NO`, todos los servicios de escritura fallan de forma cerrada; el servicio no está conectado a endpoints ni a controles UI.

El ledger separa `estado_aseguramiento` de `estado_continuidad` y de `estado_autorizacion`. Los estados son: aseguramiento `PENDIENTE/ASEGURADO`; continuidad `NO_SOLICITADA/SOLICITADA/EN_CONTINUIDAD/RECHAZADA/LIBERADA`; autorización `NO_REQUERIDA/PENDIENTE/AUTORIZADA/RECHAZADA`. La solicitud puede preceder el aseguramiento, pero `EN_CONTINUIDAD` requiere aseguramiento explícito y autorización resuelta. La fuente original solo se lee; se admiten solicitudes para cuentas `HABILITADO` o `BAJA_SOLICITADA`, no para `REPORTADO`, `POR_VERIFICAR` o `REVOCADO`.

La autorización se resuelve desde `ReglasHitos` con precedencia OPERACIÓN, PERFIL y GENERAL. Se requiere una regla explícita para conservación, cambio de custodio y liberación, aunque indique `aprobacion_requerida=FALSE`; no se infiere una política de aprobación. Aprobaciones por lote mantienen filas y decisiones individuales. Las revisiones vencidas no ejecutan acciones automáticas. Liberar solo registra `destino_final_estado=PENDIENTE_RESOLUCION`; no afirma que una desactivación, transferencia o resolución administrativa haya ocurrido.

Cada transición efectiva escribe auditoría en `Auditoria`. Si el ledger se escribe y Auditoria falla, el registro guarda un marcador de recuperación; reintentar una operación permite completar el evento faltante sin duplicarlo. Sheets no ofrece transacciones ACID entre hojas: se informará el fallo y se deberá revisar la fila del ledger y auditoría antes de reintentar con otra decisión.

Siguen fuera de alcance la interfaz, integración con creación del offboarding, confirmación de acciones externas, cierre operativo/definitivo, excepciones, alertas/notificaciones y resolución posterior de los destinos.

## Migración aditiva pendiente

El Spreadsheet de desarrollo fue verificado anteriormente con 24 hojas y responsabilidades ya normalizadas. Esta fase no accedió a Sheets. El instalador espera añadir `ContinuidadAccesos` y actualizar `Configuracion.VERSION_DB` a `1.3.0`; no modifica filas de las tablas operativas ni crea seguimiento retroactivo. No repetir la normalización de responsabilidades.

Después de revisar este cambio, la migración futura autorizada debe ejecutarse desde Apps Script en este orden: (1) respaldo del archivo, (2) `instalarBaseDatos()` en `Instalador.js`, (3) `verificarInstalacion()` en `Instalador.js` y confirmar 25 hojas, la nueva tabla y cero errores, (4) `diagnosticarContinuidadAccesosV19()` en `ContinuidadAccesosV19.js` como ADMIN global. El diagnóstico debe mostrar `solo_lectura=true`, `modelo_activo=false`, schema disponible y cero filas nuevas. No activar el flag ni ejecutar servicios internos desde la consola.

La instalación no debe crear movimientos ni cambiar estado, fechas o tareas de movimientos existentes. El offboarding abierto `OFF-2026-0001` no se toca en esta implementación.
