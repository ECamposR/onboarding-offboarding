# Prueba controlada de ScriptLock real V1.9

## Propósito

Comprobar que dos ejecuciones independientes del mismo proyecto Apps Script compiten por el mismo `LockService.getScriptLock()` que utiliza el worker. Las funciones de prueba no llaman al worker, no leen ni escriben las hojas de negocio, no crean auditorías, no usan propiedades y no llaman MailApp. La comprobación de ADMIN usa el mecanismo existente de autenticación/autorización global, que consulta la identidad y sus permisos.

El materializador y el reservador reales también usan `getScriptLock()`, `tryLock(30000)` y liberación en `finally`. El reservador ahora informa un lock ocupado al worker; esta prueba se limita a verificar el bloqueo de Apps Script, no esa lógica del worker.

## Funciones temporales

Las dos funciones públicas están en `DiagnosticoScriptLockV19.gs`:

- `pruebaMantenerScriptLockV19()`: exige ADMIN, espera hasta 1 s para adquirir el ScriptLock y lo retiene por 15 s con `Utilities.sleep`. Registra un JSON compacto después de liberarlo. Si no consigue el lock, registra `LOCK_NO_ADQUIRIDO`.
- `pruebaConsultarContencionScriptLockV19()`: exige ADMIN e intenta el mismo lock durante 2 s. Si no lo consigue, registra `CONTENCION_CONFIRMADA`; no inicia ningún trabajo. Si lo adquiere, lo libera y devuelve `INCONCLUSO_LOCK_LIBRE_AL_ADQUIRIR`, porque el holder pudo haber terminado antes de la consulta.

Ambas usan `try/finally` para liberar cualquier lock adquirido. En caso de excepción al esperar, el holder intenta liberar y registra `ERROR`. El JSON declara cero escrituras Sheets y llamadas MailApp; esos campos describen el contrato del código, no una inspección externa del servicio.

## Procedimiento para la prueba real

Después de revisar este código y autorizar la ejecución, abrir el mismo proyecto Apps Script en dos sesiones independientes del editor, ambas autenticadas como ADMIN global. No hace falta publicar/deployar ni cambiar configuración.

1. En la primera sesión, seleccionar y ejecutar `pruebaMantenerScriptLockV19()`.
2. Inmediatamente después de iniciar esa ejecución, en la segunda sesión ejecutar `pruebaConsultarContencionScriptLockV19()`; hacerlo antes de que transcurran 15 s.
3. Revisar el registro de ambas ejecuciones. Se espera que la segunda devuelva `CONTENCION_CONFIRMADA` y `trabajo_iniciado:false`, y que la primera termine con `LOCK_ADQUIRIDO_Y_LIBERADO` y `lock_liberado:true`.
4. Ejecutar luego `pruebaConsultarContencionScriptLockV19()` sin otra prueba en curso. Se espera `INCONCLUSO_LOCK_LIBRE_AL_ADQUIRIR` y `lock_liberado:true`; este resultado valida adquisición y liberación normal.

Si la primera función devuelve `LOCK_NO_ADQUIRIDO`, otra ejecución del proyecto pudo tener el lock o Apps Script no lo concedió. Esperar a que termine cualquier ejecución y repetir solo la pareja concurrente. Si la segunda devuelve `INCONCLUSO_LOCK_LIBRE_AL_ADQUIRIR` durante la pareja, la ventana de 15 s pudo vencerse antes de que comenzara: el caso concurrente no quedó probado y se repite.

## Qué demuestra y qué no

Un resultado concurrente `CONTENCION_CONFIRMADA`, junto con el log final del holder, demuestra que dos ejecuciones manuales del mismo proyecto compartieron el ámbito de ScriptLock durante esa prueba. La ejecución secuencial demuestra adquisición y liberación normales.

No demuestra la visibilidad/atomicidad de escrituras en Sheets, que un trigger concurrente se comporta igual en todas las condiciones, la lógica completa de idempotencia del despachador, ni la política de recuperación de entregas. Esos estados se cubren con fixtures y transporte simulado; no se afirma concurrencia real del worker.

## Retiro

Después de revisar el resultado real, retirar `DiagnosticoScriptLockV19.js`, este documento y la suite temporal `PruebasScriptLockV19.js` junto con su registro en `tests/run_onboarding_v18_suites.js`, salvo que se decida conservar el diagnóstico por una necesidad administrativa específica. No instalar triggers ni habilitar notificaciones para esta prueba.
