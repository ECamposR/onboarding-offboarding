# Habilitación controlada de salida efectiva V1.9

## Alcance

La constante `SALIDA_EFECTIVA_V19_CIRCUITO_IT_LISTO_` está abierta únicamente en el proyecto Apps Script actual de desarrollo. Es una barrera de código global para todos los movimientos OFFBOARDING V1.9 elegibles del proyecto; no se limita a `OFF-2026-0007`.

La interfaz solo ofrece la acción a una identidad autenticada que tenga usuario activo, permiso operativo y responsabilidad efectiva `CONFIRMAR_SALIDA_EFECTIVA`. El servicio vuelve a verificar estos requisitos en el backend bajo `ScriptLock`.

Una confirmación registra los cuatro campos explícitos, cambia el estado laboral de la persona a `INACTIVO`, conserva el movimiento en `EN_BAJA`, no completa tareas ni desactiva accesos, y crea o reconoce el evento determinista `SALIDA_EFECTIVA_CONFIRMADA`. Si la creación del outbox falla después de persistir la confirmación, el resultado reporta que requiere reconciliación; no se considera enviado.

## Notificaciones y correo

Abrir la barrera de confirmación no activa `NOTIFICACIONES_V19_ACTIVAS`, alertas ni triggers. Con notificaciones desactivadas, el productor puede dejar el evento pendiente en el outbox, pero el ciclo no lo materializa ni lo despacha. No se realiza un envío síncrono desde la confirmación.

La prioridad 3:1 y el envío a IT no se están validando en esta prueba. El intervalo configurado para el futuro procesamiento no equivale a entrega inmediata ni a confirmación de recepción.

## Revertir la barrera

Para volver a cerrar el circuito, cambiar en `SalidaEfectivaV19.js`:

```js
const SALIDA_EFECTIVA_V19_CIRCUITO_IT_LISTO_ = true;
```

a:

```js
const SALIDA_EFECTIVA_V19_CIRCUITO_IT_LISTO_ = false;
```

Después sincronizar con `clasp push` el mismo proyecto de desarrollo. El cambio bloquea nuevas confirmaciones desde la interfaz y el servicio; no revierte ni borra confirmaciones, auditorías u outbox ya persistidos.

La recuperación administrativa de materializaciones `ERROR` exige el circuito cerrado además de los demás preflight. Si una confirmación queda persistida sin outbox, diagnosticar primero; para reconciliar, cerrar la barrera, ejecutar el procedimiento administrativo autorizado y luego decidir explícitamente si vuelve a abrirse.

## Prueba manual autorizada para esta etapa

La única comprobación manual posterior a la sincronización es abrir `/dev` y comprobar visualmente el botón `Confirmar salida efectiva` en el detalle del movimiento. Esta comprobación no confirma la salida ni escribe datos. Revisar el diálogo antes de autorizar cualquier confirmación.

No dar por verificada la condición de persona activa ni la ausencia de una confirmación previa solo a partir de información local: el administrador debe comprobar ambas en el Sheet antes de una futura autorización de escritura.
