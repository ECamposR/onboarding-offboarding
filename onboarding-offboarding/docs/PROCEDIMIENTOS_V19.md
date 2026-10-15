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

Las filas actuales de `ReglasResponsables` siguen resolviendo las acciones por operación. Un ajuste por perfil u operación puede sustituir `regla_responsable` en una tarea concreta; después se resuelve con las reglas existentes de la operación. La matriz de roles, las autorizaciones y los responsables asignados al movimiento no cambian.

El snapshot registra el perfil, los ajustes aplicados, tareas efectivas y reglas declarativas de hitos, sin datos personales. Las filas de `Tareas` conservan además la descripción, responsabilidad, fecha y obligatoriedad ya materializadas. Cambios futuros en Sheets no alteran esos movimientos.

## Límite del flujo de offboarding

El cierre de offboarding existente no cambia. `ReglasHitos` se valida y puede consultarse, pero todavía no gobierna aprobaciones ni cierres. Tampoco se agrega `ContinuidadAccesos`: esa hoja sería un ledger operativo y requiere acciones de custodia, motivo, revisión, liberación, auditoría y permisos completas. No se declara implementado el seguimiento externo de cuentas, la secuencia de respaldos/liberación, el cierre operativo ni el cierre definitivo.

La siguiente integración debe implementar esas etapas de extremo a extremo antes de habilitar reglas de hitos. El catálogo incluye condiciones para representar explícitamente respaldos y continuidad liberada antes de solicitar una baja al franquiciante; todavía no ejecuta esas barreras.

## Migración e instalación futura

No se ha ejecutado ninguna migración sobre Google Sheets. El preflight reconoce el esquema anterior de `Operaciones`, el esquema V1.9-E de `Movimientos` y el estado intermedio verificable donde ya se agregó `perfil_proceso_id`. Agrega columnas al final, no infiere snapshots históricos y conserva los demás valores. Las estructuras desconocidas bloquean la instalación antes de escribir.

Cuando se autorice la instalación en el Spreadsheet de desarrollo:

1. Crear una copia de respaldo del Spreadsheet.
2. Ejecutar `instalarBaseDatos()` desde el editor de Apps Script.
3. Confirmar que se reportan 24 hojas y ejecutar `verificarInstalacion()`; verificar cero errores.
4. Ejecutar `diagnosticarConfiguracionProcedimientosV19()` como ADMIN global. Debe mostrar perfiles y vínculos válidos, y advertir que hitos y continuidad aún no forman parte del cierre.
5. Confirmar que `PROCEDIMIENTOS_V19_ACTIVO` permanece `NO`. No habilitarlo hasta revisar ajustes y validar el flujo completo en `/dev`.

La instalación no debe crear movimientos ni cambiar estado, fechas o tareas de movimientos existentes. El offboarding abierto `OFF-2026-0001` no se toca en esta implementación.
