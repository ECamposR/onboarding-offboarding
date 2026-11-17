# Prueba real de contención de ScriptLock V1.9

## Resultado ejecutado

El 17/11/2026 se hicieron tres ejecuciones manuales independientes en el mismo proyecto Apps Script. Las dos primeras se solaparon; la tercera comenzó después de liberar el lock.

| Ejecución | Inicio UTC | Fin UTC | Duración | Resultado |
|---|---|---|---:|---|
| Retener ScriptLock | `2026-11-17T15:10:01.946Z` | `2026-11-17T15:10:17.098Z` | 15152 ms | `LOCK_ADQUIRIDO_Y_LIBERADO`; lock liberado: true |
| Consultar durante la retención | `2026-11-17T15:10:08.661Z` | `2026-11-17T15:10:10.720Z` | 2059 ms | `CONTENCION_CONFIRMADA`; lock adquirido: false; trabajo iniciado: false |
| Consultar después de la liberación | No se informó | No se informó | 313 ms | `INCONCLUSO_LOCK_LIBRE_AL_ADQUIRIR`; lock adquirido y liberado: true |

Las tres ejecuciones informaron cero escrituras en Sheets y cero llamadas a MailApp.

## Conclusión

La segunda ejecución no pudo adquirir el mismo `ScriptLock` mientras la primera lo mantenía; después, una ejecución secuencial sí pudo adquirirlo y liberarlo. Esto valida con Apps Script real la exclusión mutua del lock del proyecto y su disponibilidad posterior a la liberación.

La prueba no ejecutó el despachador y no equivale a dos workers ejecutando simultáneamente el ciclo completo de notificaciones. Tampoco demuestra atomicidad o visibilidad concurrente de escrituras en Sheets, idempotencia extremo a extremo, concurrencia entre trigger y ejecución manual, ni comportamiento del transporte MailApp. Esas garantías requieren sus propias pruebas; las rutas de fallos del worker cuentan además con pruebas locales mediante fixtures.

## Retiro de herramientas temporales

Una vez obtenida esta evidencia se retiraron las funciones públicas temporales `pruebaMantenerScriptLockV19()` y `pruebaConsultarContencionScriptLockV19()`, el archivo `DiagnosticoScriptLockV19.js` y su prueba pura temporal. No se requiere otra prueba manual de ScriptLock.
