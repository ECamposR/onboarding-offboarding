# Robustez del despachador V1.9

## Alcance y condiciones

Auditoría del procesamiento general con fixtures locales, hojas en memoria y transporte sustituido. No se accedió a Sheets, no se usó el MailApp real, no se cambiaron propiedades, no se instalaron triggers y no se ejecutó el worker sobre datos reales.

El recorrido observado es:

```text
procesarCicloNotificacionesV19
  ├─ lee configuración y eventos; selecciona hasta 20 pendientes elegibles (ponderación 3:1)
  ├─ notificacionV19MaterializarEvento_ (ScriptLock por evento)
  │    ├─ resuelve reglas/destinatarios
  │    ├─ inserta entregas con clave lógica
  │    └─ marca evento PROCESADO
  └─ procesarNotificacionesPendientesV19_
       ├─ resuelve ENVIANDO antiguos → INCIERTA (ScriptLock)
       └─ repite hasta 20 veces:
            reserva una entrega (ScriptLock) → valida y renderiza → MailApp
            → persiste ENVIADA / ERROR / INCIERTA (ScriptLock)
```

Sheets no comparte una transacción con MailApp ni ofrece atomicidad entre filas de evento, entrega y auditoría. Los locks serializan las secciones protegidas dentro del mismo proyecto Apps Script, pero no hacen atómicas las escrituras ni abarcan una llamada completa a MailApp.

## Matriz de fallos y resultados

| Punto o escenario | Resultado observado | Clasificación |
|---|---|---|
| Materialización, antes de insertar entregas | El evento queda pendiente si no se escribió estado posterior; una nueva ejecución puede seleccionar el mismo evento. El lock evita concurrencia simultánea en la sección crítica. | VALIDADO_CON_FIXTURE |
| Interrupción después de insertar entregas y antes de marcar PROCESADO | El catcher intenta marcar evento ERROR. Repetir manualmente la materialización general o recuperar una salida elegible reutiliza `clave_deduplicacion`; no crea una segunda entrega lógica. ERROR general no forma parte de la cola automática. | VALIDADO_CON_FIXTURE; recuperación automática limitada |
| Fallo al marcar PROCESADO o mientras se registra una auditoría | La escritura puede haber ocurrido aunque el cliente reciba una excepción. La materialización deduplica entregas; el evento podría quedar ERROR o PROCESADO según el punto y la escritura física. No se halló una auditoría por cada transición general de materialización/envío; los estados físicos y el resumen del ciclo son la evidencia disponible. | LIMITACION_CONOCIDA |
| Dos workers materializan/reservan el mismo registro | La relectura bajo ScriptLock y el cambio a ENVIANDO impiden una segunda reserva visible al siguiente proceso. La clave lógica protege la inserción de entrega durante materialización. | VALIDADO_CON_FIXTURE; la simultaneidad real queda pendiente |
| Lock no adquirido al reservar | Antes del cambio, `null` indistinguible de “cola vacía” podía hacer que el ciclo registrara SIN_TRABAJO con entrega pendiente. Ahora el reservador devuelve `lock_no_disponible`; el worker cuenta `bloqueos_lock` y el resumen marca COMPLETADO_CON_ERRORES. La entrega sigue PENDIENTE, intentos no aumentan y MailApp no se llama. | DEFECTO_CONFIRMADO, CORREGIDO |
| Rechazo por allowlist antes de reservar | La fila permanece PENDIENTE/ERROR sin transición a ENVIANDO ni incremento de intentos; se registra un rechazo auditable sin incluir la dirección. | VALIDADO_CON_FIXTURE |
| Allowlist cambia después de reservar, antes del transporte | Se revalida antes de MailApp. Se cancela el transporte; puede quedar ERROR con intento consumido, pero no queda ENVIANDO y el rechazo se audita. | VALIDADO_CON_FIXTURE |
| Error conocido antes o durante transporte | Se guarda ERROR y se permite reintento hasta el máximo configurado; agotado el máximo, se descarta. La clasificación del proveedor depende de una lista limitada de errores conocidos. | VALIDADO_CON_FIXTURE; cobertura real de cada error del proveedor pendiente |
| MailApp lanza error ambiguo | Estado INCIERTA; no se reintenta automáticamente. | VALIDADO_CON_FIXTURE |
| MailApp retorna y la escritura de ENVIADA falla antes de confirmarse | La fila permanece ENVIANDO. Al superar 20 minutos, mantenimiento cambia a INCIERTA; no se vuelve a enviar. | VALIDADO_CON_FIXTURE |
| Persistencia de ENVIADA ocurre y luego el cliente ve una excepción | La fila física ENVIADA se conserva; el siguiente ciclo no vuelve a llamar al transporte. | VALIDADO_CON_FIXTURE |
| Entrega ENVIADA o INCIERTA | No satisface el predicado de reserva automática. No existe reenvío automático de INCIERTA. | VALIDADO_CON_FIXTURE |
| Auditoría posterior a envío | El worker registra la transición en `Notificaciones`; no se encontró auditoría nominativa por transporte general. Una falla en el Logger del resumen puede hacer fallar la invocación tras los efectos, pero la entrega ENVIADA evita un envío repetido. | LIMITACION_CONOCIDA |
| Dos ejecuciones intentan adquirir el mismo ScriptLock | Prueba real en el proyecto Apps Script: una ejecución mantuvo el lock; una segunda ejecución solapada no pudo adquirirlo y no inició trabajo; una tercera ejecución posterior sí lo adquirió y liberó. Esto valida la exclusión mutua y la liberación del lock. | VALIDADO_EN_APPS_SCRIPT_REAL |
| Dos workers completos (manual y trigger) ejecutan simultáneamente el ciclo | La prueba real anterior no inició el despachador; tampoco verificó visibilidad concurrente de cambios en Sheets ni intercalaciones de materialización, reserva y transporte entre dos ciclos completos. | REQUIERE_PRUEBA_REAL |

## Idempotencia y estados

- El evento tiene identidad/clave de negocio deduplicada al crearse.
- La entrega general usa UUID para `notificacion_id`, pero evita duplicados lógicos mediante `clave_deduplicacion`: evento, canal, modo PRUEBA cuando aplica y destinatario normalizado. La inserción y lectura de duplicados ocurren bajo el lock de materialización. No depende de repetir el UUID.
- El evento se marca PROCESADO después de insertar las entregas. Una interrupción en medio puede dejar entregas y evento ERROR; la recuperación de salida efectiva está implementada y controlada, mientras que los errores de eventos generales no se reintentan automáticamente.
- Reservar incrementa `intentos` y cambia la entrega a ENVIANDO bajo lock. ENVIADA significa que MailApp retornó y se confirmó el estado; no confirma recepción.
- Un fallo ambiguo queda INCIERTA y requiere revisión. No se reenvía automáticamente.
- ENVIANDO antiguo se convierte a INCIERTA después de 20 minutos. Si el resolver no obtiene lock ahora se informa en `bloqueos_lock`; el próximo ciclo puede intentar la revisión de nuevo.
- Un fallo crítico de reserva (por ejemplo, escritura que lanza excepción) sale al wrapper del ciclo y genera `ERROR_CRITICO`; un fallo de lock esperado es un resultado parcial `COMPLETADO_CON_ERRORES`.

## Prioridad y lotes

La selección de eventos y la reserva de entregas son colas separadas. Cada una permite hasta tres elementos `SALIDA_EFECTIVA_CONFIRMADA` consecutivos cuando también hay ordinarios; después atiende uno ordinario. El máximo configurado por ciclo es 20, por lo que una mezcla sostenida permite progreso ordinario dentro de cada lote. Si solo hay prioritarios, se consumen prioritarios. Si solo hay ordinarios, se consumen ordinarios.

La racha vuelve a cero al iniciar cada ciclo. Con el lote del worker configurado en 20, el reinicio no crea inanición entre ciclos: cada lote mixto sirve ordinarios. Una llamada directa al worker con un límite menor que cuatro reiniciada repetidamente podría servir una proporción distinta entre llamadas; el ciclo general usa el límite fijo de 20. No se cambió la política 3:1.

Eventos fuera de `NOTIFICACIONES_V19_DESDE`, de origen no autorizado o no PENDIENTE no se seleccionan para materialización. Entregas ENVIANDO, ENVIADA, INCIERTA, DESCARTADA, fuera del corte, modo distinto o que superaron intentos no son candidatas de reserva.

## Prueba real del lock y límites de lo demostrado

El 17/11/2026 se validó la contención real de `LockService.getScriptLock()` en dos ejecuciones manuales del mismo proyecto. La ejecución que mantenía el lock comenzó a las `2026-11-17T15:10:01.946Z` y lo liberó a las `2026-11-17T15:10:17.098Z` (15152 ms). Una ejecución concurrente, iniciada a las `2026-11-17T15:10:08.661Z`, terminó a las `2026-11-17T15:10:10.720Z` (2059 ms) con `CONTENCION_CONFIRMADA`, sin adquirir el lock y sin iniciar trabajo. Después de la liberación, una tercera ejecución lo adquirió y liberó en 313 ms. Las tres informaron cero escrituras en Sheets y cero llamadas a MailApp. Los detalles constan en [PRUEBA_SCRIPTLOCK_REAL_V19.md](PRUEBA_SCRIPTLOCK_REAL_V19.md).

Esto confirma la exclusión mutua del lock del proyecto y que otra ejecución puede adquirirlo tras la liberación. No equivale a una prueba de dos workers ejecutando simultáneamente el ciclo completo de notificaciones: no se ejecutaron selección, materialización, reserva ni transporte concurrentes. Tampoco es una transacción distribuida sobre Sheets y MailApp. Los fixtures prueban orden y efectos de fallos inyectados, pero no prueban visibilidad de escrituras concurrentes en Sheets ni carreras reales entre ciclos completos manuales y por trigger.

No puede garantizarse exactamente una entrega de correo. Si MailApp acepta el mensaje y la persistencia posterior falla, el estado acaba INCIERTA para evitar duplicación automática; un administrador debe contrastar evidencia externa antes de decidir un reintento. Tampoco se garantiza recepción solo por el retorno normal de MailApp.

La selección de lotes y la revalidación de destinatario se probaron con las funciones reales y fixtures. Las cuotas, latencias, fallos de servicio y política de clasificación de excepciones deben verificarse en una prueba de integración controlada posterior.

## Recomendación para integración posterior

1. Mantener modo PRUEBA, allowlist mínima y un único evento/entrega elegible.
2. Revisar preflight y estados físicos antes de cada ejecución; no usar un ciclo global si hay trabajo ajeno al caso de prueba.
3. Ejecutar manualmente una sola vez, conservar el resumen estructurado y cotejar estado de entrega con Gmail.
4. Para cualquier ENVIANDO antiguo o INCIERTA, detener nuevos intentos y realizar conciliación administrativa; no reintentar hasta aclarar el resultado.
5. La contención del ScriptLock ya fue probada en Apps Script real. Si se requiere evidencia adicional, evaluar por separado una prueba controlada de dos ciclos completos y disponibilidad/cuotas; la prueba del lock por sí sola no cubre ese recorrido. No instalar triggers como parte de estas pruebas.

No se requiere ejecutar funciones reales adicionales para esta auditoría. Los estados productivos/de desarrollo y los tres envíos históricos indicados por el administrador no se modificaron.
