# Administración de jefaturas V1.9

## Alcance

La sección **Administrar jefaturas** aparece en el dashboard para cuentas que tienen RR. HH. o ADMIN. El servidor vuelve a validar el rol y alcance de cada persona o movimiento; la visibilidad del botón no es un control de autorización. El panel mantiene identidades nominativas, snapshots históricos y revisiones de discrepancias. No administra usuarios, permisos, continuidad de cuentas, tickets externos ni cierres.

## Jefatura vigente

1. Buscar el empleado y comprobar operación y jefe actual.
2. Elegir una cuenta existente en la lista de identidades elegibles. El sistema valida `usuario_id`, cuenta activa, email único y permisos de operación.
3. Escribir el motivo y solicitar **Previsualizar**.
4. Revisar los movimientos abiertos que requerirán revisión. La jefatura nueva no se propaga a esos movimientos.
5. Confirmar expresamente. El servidor vuelve a validar bajo lock y audita el cambio en `Auditoria`.

No se asigna automáticamente al único usuario disponible. Si no hay candidatos válidos, hay que registrar la cuenta y sus permisos por el procedimiento administrativo existente antes de volver a intentar.

## Movimientos por revisar

- **PENDIENTE_VINCULACION:** RR. HH. elige explícitamente una identidad después de revisar evidencia; el email histórico es solo una pista no verificada. La operación no cambia `Personas` ni los datos laborales del movimiento.
- **PENDIENTE_VERIFICACION:** se puede verificar solamente el ID nominativo que ya está en el snapshot. No se permite sustituirlo desde este flujo.
- **Discrepancia de jefatura:** se previsualiza la jefatura actual y las aprobaciones pendientes; después RR. HH. confirma su reasignación. Solo las autorizaciones pendientes cambian. Las ya decididas conservan aprobador, fecha y resultado.
- **Movimiento terminal:** aparece únicamente en el apartado histórico contraído y es de consulta. Los endpoints ordinarios rechazan vinculación, verificación y reasignación; una eventual corrección excepcional requerirá un flujo separado.

Todas las mutaciones validan sesión, permiso RR. HH./ADMIN con alcance, estado actual y usuario elegible en backend. Los reintentos recuperan el registro de auditoría faltante cuando el marcador duradero indica que la escritura principal ya quedó persistida.

## Identidad y límites

`Usuarios.usuario_id` es el identificador estable de la aplicación; `email` sirve para enlazar la sesión de Apps Script con la fila de usuario. Un cambio de email debe conservar `usuario_id` y coordinar las filas de `Permisos`. Apps Script no entrega aquí un subject inmutable de Google Workspace.

La instalación real de esquema 1.5.0 fue confirmada previamente por el usuario. Esta fase no requiere una migración ni una función administrativa de escritura en el editor. El flag `PROCEDIMIENTOS_V19_ACTIVO` se mantiene apagado; el panel administrativo no habilita continuidad, tickets o aprobaciones operativas.

## VERSION_DB

`instaladorActualizarVersionDB_()` establece formato de texto antes de escribir `DB_VERSION` en la celda correspondiente. No ejecutar `instalarBaseDatos()` solo para probar esta corrección en la base compartida; validarla con la suite local o durante una instalación futura expresamente planificada.
