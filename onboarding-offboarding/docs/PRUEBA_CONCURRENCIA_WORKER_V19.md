# Preparación de prueba concurrente del worker V1.9

## Estado de esta preparación

**La prueba no se ejecutó.** No se modificaron Sheets, configuración, triggers, entregas ni transporte. El último estado real comunicado antes de esta preparación era 18 eventos, 3 entregas `ENVIADA`, notificaciones `NO` y cero triggers; no se volvió a leer el Spreadsheet.

Conclusión de auditoría: no es seguro ejecutar dos veces `procesarCicloNotificacionesV19()` en el proyecto de desarrollo actual para probar concurrencia. Con el código actual, un ciclo activo llega al worker general y el transporte por defecto invoca `MailApp`. Aunque el worker privado permite inyectar `enviarEmail`, la orquestación del ciclo no propaga esa opción al worker. Por tanto, no existe ahora una ruta completa del ciclo que simultáneamente use el código real, LockService real, Spreadsheet compartido y un transporte garantizado como falso.

La alternativa reproducible requiere un **proyecto Apps Script y Spreadsheet desechables e independientes**, más una modificación temporal exclusiva de ese proyecto para inyectar el transporte y coordinar la barrera. No es una modificación del proyecto actual ni se debe sincronizar a su Script ID.

## Locks y secuencia reales

`procesarCicloNotificacionesV19()` no mantiene un lock durante todo el ciclo. `procesarCicloNotificacionesV19Interno_()` lee/selecciona eventos sin un lock global, selecciona hasta 20 candidatos con orden 3:1, y procesa cada evento. Después llama al worker de entregas.

| Etapa | Implementación y sección crítica | Resultado de competencia |
|---|---|---|
| Selección | `procesarCicloNotificacionesV19Interno_()` filtra eventos `PENDIENTE` y calcula la cola sin adquirir ScriptLock. | Dos ciclos pueden observar el mismo evento como candidato. No hay exclusión mutua en esta lectura. |
| Materialización | `notificacionV19MaterializarEvento_()` hace validaciones preliminares; luego toma `LockService.getScriptLock()`, espera hasta 30 s, invalida y vuelve a leer eventos/entregas y realiza inserción/actualización bajo lock; libera en `finally`. | Dos ciclos que ya seleccionaron el mismo evento se serializan aquí. El segundo vuelve a leer el evento y, si está `PROCESADO`, reutiliza las entregas existentes. La deduplicación usa `clave_deduplicacion`; la segunda ejecución no debe crear una segunda entrega lógica. |
| Recuperar `ENVIANDO` antiguos | `notificacionV19ResolverEnviosAntiguos_()` toma el mismo ScriptLock hasta 30 s, busca reservas de al menos 20 min y las cambia a `INCIERTA`; libera en `finally`. | Sección protegida separada. Un lock fallido se reporta, no significa que el ciclo no examinó otros elementos. |
| Reserva | `notificacionV19ReservarEntrega_()` toma ScriptLock hasta 30 s, refresca entregas/eventos/configuración, selecciona una candidata y escribe `ENVIANDO` más incremento de intento bajo lock; libera antes del transporte. | Dos workers no deben reservar simultáneamente la misma entrega: el segundo relee el estado y ya no la encuentra `PENDIENTE` elegible. Pueden reservar entregas distintas. |
| Transporte | `procesarNotificacionesPendientesV19_()` construye/revalida y llama al callback recibido; el valor predeterminado es `notificacionV19EnviarEmail_()` → `MailApp.sendEmail()`. No hay ScriptLock durante la llamada. | La exclusión depende de que la reserva persistida esté correcta, no de un lock mantenido durante MailApp. |
| Finalización | `notificacionV19FinalizarEntrega_()` toma otro ScriptLock, comprueba que la misma fila siga `ENVIANDO` con el mismo número de intento, persiste `ENVIADA`/`ERROR`/`INCIERTA`, y libera en `finally`. | Evita que una finalización vieja sobrescriba una reserva distinta. MailApp y Sheets no son una transacción: fallo tras retorno deja `ENVIANDO`, que luego se vuelve `INCIERTA`, sin reenvío automático. |
| Resumen | Cada invocación produce `RESUMEN_CICLO_NOTIFICACIONES_V19`, con correlación UTC, eventos, materialización, reservas, intentos, errores e `bloqueos_lock`. | Cada ejecución tiene su propio resumen. `SIN_TRABAJO` solo es adecuado si no hubo contención/errores; el sumario incluye bloqueos del reservador y la condición de ciclo con errores. |

`ScriptLock` se comparte entre ejecuciones del mismo proyecto, sin importar el usuario, pero solo protege las secciones entre `tryLock()` y `releaseLock()`; no vuelve atómico el ciclo completo ni coordina proyectos distintos. ([Documentación LockService](https://developers.google.com/apps-script/reference/lock/lock-service), [Lock](https://developers.google.com/apps-script/reference/lock/lock))

### Resultado esperado de dos ciclos con un evento

Si ambos ciclos llegan a seleccionar el evento antes de que el otro lo materialice, cada uno puede informar que vio el candidato. El primero que entra a materialización escribe una entrega y marca `PROCESADO`; el siguiente, ya bajo lock, debe reconocer ese evento procesado y no insertar otra entrega. Luego ambos pasan al worker: una sola reserva cambia la entrega a `ENVIANDO`; el otro worker ya no puede reservar esa misma fila. La llamada al callback falso debe registrarse una vez para el mismo `notificacion_id`.

No debe esperarse necesariamente que el segundo ciclo reporte `bloqueos_lock`: si espera menos de 30 s y adquiere el lock después, puede continuar normalmente. `bloqueos_lock` representa timeout real al adquirir, no todo caso en que otro ciclo estuvo usando el lock. Si un materializador agota 30 s, su evento aparece como error de materialización; si falla un reservador, el worker informa bloqueo y el resumen del ciclo debe ser `COMPLETADO_CON_ERRORES`, no `SIN_TRABAJO`.

## Aislamiento requerido para una prueba futura

La prueba integral con LockService real y cero MailApp requiere separar tanto el Spreadsheet como el Script ID:

1. Crear un Spreadsheet temporal vacío, exclusivamente con fixture sintético de esquema 1.7.0. No copiar filas, personas, audiencias, usuarios, destinatarios, propiedades ni historial del documento de desarrollo.
2. Crear un proyecto Apps Script **distinto** y vincularlo al Spreadsheet temporal. Confirmar que `SpreadsheetApp.getActiveSpreadsheet()` identifica ese documento. El backend usa el Spreadsheet activo; el código productivo no tiene llamadas de aplicación a `SpreadsheetApp.openById()` que redirijan al documento actual.
3. Sincronizar una copia revisada del código de commit `5dd6d5d` con un `.clasp.json` exclusivo que apunte al nuevo Script ID. Verificar destino y archivos antes del push. No cambiar `.clasp.json` del checkout actual.
4. Mantener desactivados todos los triggers en el proyecto temporal; las dos llamadas serán manuales desde el mismo proyecto y por la misma cuenta. `ScriptLock` no coordina proyectos separados.
5. Crear un único evento, una regla, una audiencia/permiso ficticios, una configuración/corte de prueba y una entrega esperada. Usar códigos/IDs sintéticos; no insertar datos reales.
6. En la copia temporal solamente, introducir un seam de prueba **fail-closed** para que la orquestación requiera una función de transporte simulada y la pase a `procesarNotificacionesPendientesV19_()`. Si el callback falta, debe abortar antes de llegar al transporte por defecto. No agregar este seam a la rama de desarrollo ni al proyecto habitual.
7. En esa misma copia, añadir una barrera temporal después de tomar la instantánea/selección de eventos y antes de materializar. Cada invocación registra llegada con ID de ciclo en un recurso de coordinación de prueba, libera el lock inmediatamente y espera que existan dos participantes; no debe esperar mientras mantiene ScriptLock. La barrera se limita a esta prueba y falla cerrada por timeout.
8. El callback falso registra por Logger el `notificacion_id`/`evento_id` sintéticos y devuelve en la copia temporal. En esa copia puede quedar una entrega `ENVIADA` según el retorno del callback, pero se elimina con todo el Spreadsheet temporal al terminar; no debe confundirse con envío real. El único significado comprobado será “el adaptador falso retornó”.
9. Revisar el diff temporal para confirmar que no hay ruta a `MailApp.sendEmail()` en la invocación de prueba. Correr una búsqueda estática del transporte y hacer que el callback falle si es invocado más de una vez para el mismo ID.
10. Ejecutar manualmente dos veces la función temporal `ejecutarCicloConcurrenteWorkerV19()` desde dos pestañas de ejecución del mismo proyecto, casi simultáneamente. No usar triggers. Verificar inicio/fin y correlaciones de ambos registros.

El wrapper propuesto `ejecutarCicloConcurrenteWorkerV19()` **no existe en este repositorio**. Es temporal y solo debe añadirse a la copia aislada en una fase posterior autorizada. El paso 7 es necesario para probar que ambas invocaciones seleccionaron el mismo elemento; sin él, dos ejecuciones “casi simultáneas” pueden solaparse después de que una ya haya cambiado el evento, y no se habrá probado ese intercalado.

### Por qué no usar el proyecto actual

- Ejecutar el ciclo actual con flag SI puede alcanzar la única llamada MailApp del sistema. Modo `PRUEBA` y allowlist reducen destinatarios, pero no sustituyen el requisito de cero llamadas a MailApp.
- La inyección de transporte existe en el worker privado, pero el ciclo no la propaga. Modificar o monkey-patchear servicios en el proyecto compartido para una prueba es difícil de verificar y deja riesgo de contaminación del outbox.
- No hay un Spreadsheet de integración independiente en esta fase y Codex no tiene acceso directo para crearlo/configurarlo.
- Dos contexts mock no comparten Sheet real ni LockService real; no prueban contención del despachador.
- Dos proyectos distintos no comparten ScriptLock; no sirven para competir por el lock que se quiere medir.

Por ello la preparación se detiene antes de crear funciones o seam temporal. La alternativa propuesta es reproducible una vez autorizado y creado el par Spreadsheet/proyecto aislado; no es una autorización para aprovisionarlos o ejecutar la prueba ahora.

## Escenarios y criterios de aceptación

| Escenario | Preparación | Evidencia exigida | Criterio |
|---|---|---|---|
| Un evento/una entrega, dos ciclos intercalados tras selección | Barrera de test temporal; callback falso fail-closed | Dos inicios con intervalos solapados; ambos resúmenes muestran candidato seleccionado; tabla final del sandbox | Exactamente un evento `PROCESADO`, una entrega por `clave_deduplicacion`, un solo intento/reserva y un solo log del callback para el ID |
| Competencia solo en reserva | Una entrega `PENDIENTE` ya creada, dos workers | Logs de reserva y callback, estado final aislado | Un worker reserva; el otro no obtiene esa misma entrega; callback una vez |
| Materialización parcial/interrupción | Inyección de excepción solo en sandbox entre insert y marcar evento | Filas físicas/auditoría y resumen | No duplicar clave; documentar evento `ERROR` y luego recuperación/reintento conforme al servicio existente; no inferir transacción atómica |
| Lock timeout | Mantener el lock más de la espera del punto bajo prueba en sandbox | JSON de ambos ciclos y marcas UTC | Bloqueo contado; no confundir con cola vacía; lock liberado en `finally`/al terminar ejecución |
| Ciclo posterior | Después del caso exitoso | Segundo resumen y tabla | No hay nueva materialización, reserva ni llamada simulada para la entrega terminada |
| Dos o más eventos / lote | Fixtures exclusivamente sintéticos | Conteos y filas finales | Máximo 20 por lote, prioridad 3:1 y deduplicación por evento/regla/canal/destinatario conforme a las claves reales |

La materialización parcial, timeout y competencia de ciclos no son equivalentes y deben probarse por separado. No se deben simular ramas que el orden de los locks haga imposibles.

## Salidas que se esperan

Para cada llamada, guardar por separado el JSON `RESUMEN_CICLO_NOTIFICACIONES_V19` con `correlacion_id`, `inicio_utc`, `fin_utc`, `duracion_ms`, eventos examinados/candidatos/seleccionados, materializaciones, `ya_materializados`, entregas creadas, reservas, intentos de transporte, errores y bloqueos de lock. Los registros de transporte falso deben identificar expresamente el adaptador de prueba y no afirmar que `MailApp` retornó.

La tabla final del Spreadsheet temporal es evidencia primaria: una fila de evento, una entrega lógica, estado compatible, `intentos=1` y una sola marca del callback. Los resúmenes por sí solos no prueban deduplicación física.

## Limpieza y cierre del futuro ensayo

1. No instalar triggers en la prueba.
2. Guardar los JSON y una exportación acotada de tablas sintéticas.
3. Confirmar que el Script ID aislado es distinto del proyecto de desarrollo y que el Spreadsheet ID es el temporal.
4. Retirar el seam y wrapper temporal del proyecto aislado o desechar ese proyecto y su Spreadsheet completos.
5. Confirmar que el checkout normal no contiene cambios de instrumentación y el proyecto de desarrollo no fue sincronizado durante el ensayo.
6. No trasladar estados `ENVIADA`, `ERROR` o `INCIERTA` de la copia temporal al outbox habitual.

## Pruebas ya existentes y límites

La suite local incluye pruebas de idempotencia, fallo parcial, error de persistencia después del transporte, INCIERTA, reservas y selección 3:1 usando mocks. La prueba real previa de B2D20B comprobó contención/liberación de ScriptLock con funciones dedicadas. Ninguna de esas pruebas constituye una ejecución concurrente real de dos ciclos completos.

Esta propuesta no demuestra aún concurrencia de Apps Script ni el comportamiento futuro de un callback temporal. Al ejecutarse en un proyecto aislado, probaría LockService y Google Sheets auténticos para la copia del código, con una pequeña instrumentación de transporte/coordination que debe inspeccionarse y retirarse; no equivaldría a probar dos workers simultáneos en producción ni garantiza comportamiento de red/MailApp.

