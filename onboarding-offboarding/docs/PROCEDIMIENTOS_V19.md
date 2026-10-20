# Procedimientos configurables V1.9

## Situación y compatibilidad

Las tareas actuales se generan desde `Plantillas` al crear onboarding u offboarding y se materializan en `Tareas`. `ReglasResponsables` ya contiene reglas por `operacion_id` y `accion`; sus IDs y filas no se sustituyen. `Movimientos.perfil` ya representa `TECNICO`/`NO_TECNICO`, por lo que el perfil operativo nuevo usa un campo separado.

El nuevo modelo permanece apagado con `Configuracion.PROCEDIMIENTOS_V19_ACTIVO=NO`. En ese modo los generadores conservan el camino actual. Cuando un administrador habilite el modelo, los ajustes se evalúan solo durante la creación de un movimiento y las tareas resultantes quedan materializadas. No se releen ni regeneran tareas de movimientos existentes. El snapshot de configuración se escribe en el movimiento nuevo; la migración deja vacíos esos campos en movimientos anteriores.

## Esquema

La base pasa de 21 a 24 hojas. Se agregan:

| Hoja | Columnas | Uso |
| --- | --- | --- |
| `PerfilesProceso` | `perfil_proceso_id`, `codigo`, `nombre`, `descripcion`, `activo` | Registros editables que agrupan operaciones. |
| `AjustesPlantillas` | `ajuste_id`, `alcance_tipo`, `alcance_id`, `tipo_movimiento`, `accion`, `codigo_tarea`, `atributos_json`, `activo`, `comentario` | Ajustar, agregar o excluir tareas declarativamente. |
| `ReglasHitos` | `regla_hito_id`, `alcance_tipo`, `alcance_id`, `tipo_movimiento`, `hito_codigo`, `condicion_codigo`, `rol_aprobador`, `aprobacion_requerida`, `orden`, `activo`, `comentario` | Registrar reglas futuras de hitos y autorizaciones, con catálogos cerrados. |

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

La fase no convierte automáticamente las 42 filas existentes. `previsualizarNormalizacionResponsablesV19()` propone filas explícitas sin escrituras. Agrupa bajo perfil solo cuando todas las operaciones del perfil tienen la misma combinación rol/selección manual; cuando difieren, propone una fila por operación. Para las seis reglas por perfil actualmente la propuesta pura resulta en 24 filas: seis para San Salvador, seis para Santa Ana/San Miguel, cuatro reglas mexicanas comunes y las ocho filas de las dos acciones mexicanas que tienen grupos 2/2 sin un valor base aprobado. No se infiere un valor por mayoría en ese empate. `aplicarNormalizacionResponsablesV19()` es una acción manual, exclusiva de ADMIN global, que exige el flag apagado, adquiere `ScriptLock`, relee la configuración bajo el lock, recalcula el plan, comprueba referencias y conflictos y compara las 42 responsabilidades efectivas antes y después. Agrega solo las reglas explícitas faltantes con `activo=TRUE`; no modifica las 42 legacy. Una ejecución repetida agrega cero filas. Si Sheets deja una escritura parcial, no se revierte: al revisar y reintentar, las filas equivalentes presentes se reconocen y solo se proponen las faltantes; una fila incompatible bloquea el intento. La verificación posterior relee Sheets y confirma las 42 legacy, 24 objetivos explícitos, ausencia de duplicados, equivalencia y el flag apagado. No se debe habilitar el flag nuevo hasta revisar el diagnóstico y autorizar por separado la normalización. Las únicas acciones configurables en esta fase son las seis acciones históricas; no se inventan reglas para los hitos futuros.

`diagnosticarResponsabilidadesV19()` es un diagnóstico administrativo de solo lectura que resume el flag, número de reglas, rol efectivo y procedencia por operación/acción, además de errores de validación. Con el flag en `NO`, las 42 filas legacy siguen siendo la fuente de resolución y la ausencia de reglas explícitas se informa como advertencia, no como error. Las reglas explícitas se validan aunque el motor esté apagado, pero no se aplican en ese modo.

El snapshot registra el perfil, los ajustes aplicados, tareas efectivas y reglas declarativas de hitos, sin datos personales. Las filas de `Tareas` conservan además la descripción, responsabilidad, fecha y obligatoriedad ya materializadas. Cambios futuros en Sheets no alteran esos movimientos.

## Límite del flujo de offboarding

El cierre de offboarding existente no cambia. `ReglasHitos` se valida y puede consultarse, pero todavía no gobierna aprobaciones ni cierres. Tampoco se agrega `ContinuidadAccesos`: esa hoja sería un ledger operativo y requiere acciones de custodia, motivo, revisión, liberación, auditoría y permisos completas. No se declara implementado el seguimiento externo de cuentas, la secuencia de respaldos/liberación, el cierre operativo ni el cierre definitivo.

La siguiente integración debe implementar esas etapas de extremo a extremo antes de habilitar reglas de hitos. El catálogo incluye condiciones para representar explícitamente respaldos y continuidad liberada antes de solicitar una baja al franquiciante; todavía no ejecuta esas barreras.

## Migración e instalación futura

El Spreadsheet de desarrollo ya fue migrado y verificado con 24 hojas; `ReglasResponsables` tiene las siete columnas y conserva sus 42 filas legacy. Este hotfix no ejecutó una migración ni accedió a Sheets. Para otras instalaciones, el preflight reconoce el esquema anterior de `Operaciones`, el esquema V1.9-E de `Movimientos` y el estado intermedio verificable donde ya se agregó `perfil_proceso_id`. Las migraciones agregan columnas al final, no infieren snapshots históricos y conservan los demás valores; las estructuras desconocidas bloquean la instalación antes de escribir.

Cuando se autorice la instalación en el Spreadsheet de desarrollo:

1. Crear una copia de respaldo del Spreadsheet.
2. Ejecutar `instalarBaseDatos()` desde el editor de Apps Script.
3. Confirmar que se reportan 24 hojas y ejecutar `verificarInstalacion()`; verificar cero errores.
4. Ejecutar `diagnosticarConfiguracionProcedimientosV19()` como ADMIN global. Debe mostrar perfiles y vínculos válidos, y advertir que hitos y continuidad aún no forman parte del cierre.
5. Ejecutar `diagnosticarResponsabilidadesV19()` como ADMIN global. Con las 42 reglas legacy debe informar 42 responsabilidades efectivas y cero errores; la falta de las 24 filas explícitas es una advertencia normal antes de normalizar.
6. Ejecutar `previsualizarNormalizacionResponsablesV19()` y revisar que propone 24 filas, sin errores ni conflictos. Esta función es de solo lectura.
7. Solo después de revisar la previsualización y recibir autorización expresa, ejecutar manualmente `aplicarNormalizacionResponsablesV19()` como ADMIN global. Verificar `filas_agregadas=24`, 42 legacy conservadas, 42 responsabilidades equivalentes, duplicados cero y flag apagado. Si se interrumpe parcialmente, inspeccionar el error y el estado antes de reintentar; el helper es idempotente y no borra ni revierte filas.
8. Confirmar que `PROCEDIMIENTOS_V19_ACTIVO` permanece `NO`. No habilitarlo hasta revisar ajustes y validar el flujo completo en `/dev`.

La instalación no debe crear movimientos ni cambiar estado, fechas o tareas de movimientos existentes. El offboarding abierto `OFF-2026-0001` no se toca en esta implementación.
