# Contrato funcional futuro de Offboarding V1.9

Este documento registra decisiones aprobadas para etapas posteriores. Describe requisitos del producto; no afirma que esos flujos estén implementados ni habilitados en la aplicación actual.

## Baja laboral

- El fin laboral requiere confirmación explícita de un responsable configurado.
- La fecha prevista por sí sola no cambia el estado laboral.
- La responsabilidad podrá resolverse por la jerarquía GENERAL, PERFIL y OPERACIÓN, manteniendo la autorización backend del usuario.

## Seguridad y continuidad de cuentas

- El acceso personal del exempleado y la existencia de una cuenta empresarial son conceptos distintos. Conservar la cuenta no autoriza al exempleado a acceder.
- La continuidad se autoriza por cuenta. El registro previsto incluirá custodio, justificación, fecha de próxima revisión y autorización aplicable; nunca contraseñas.
- Las revisiones requieren una acción humana y no provocan desactivaciones automáticas. No hay un máximo universal de días de conservación.
- La solicitud de baja al proveedor puede ser parte del aseguramiento; no se exige universalmente que todas las cuentas estén aseguradas antes de solicitarla. Una conservación solicitada o activa incompatible con la baja conjunta sí debe detectarse y resolverse explícitamente antes de registrar el ticket como enviado.
- Las excepciones a una baja externa necesitan autorización y evidencia documentada. Distinguen resolución administrativa de confirmación técnica del proveedor y nunca sustituyen el aseguramiento del acceso personal.

## Cierres

- **Cierre operativo:** se cumplen automáticamente las condiciones aplicables y un responsable autorizado confirma explícitamente el hito.
- **Cierre definitivo:** se cumplen las obligaciones finales y un responsable autorizado confirma explícitamente ese hito, independiente del cierre operativo.
- El 100 % de tareas no cierra por sí solo el movimiento. No se exige doble autorización universal.
- Se registran por separado fechas, responsables y auditoría de ambos cierres.

## Incidencias posteriores e historial

- Los problemas descubiertos después de un cierre se gestionan mediante incidencias independientes, visibles y auditadas.
- No se borran ni revierten cierres históricos de manera automática.
- Los cambios futuros de plantillas y reglas afectan movimientos nuevos; adaptar movimientos abiertos requiere una migración explícita y auditada.

## Estado de implementación

Está implementada una capa interna, aún no conectada a la Web App, para seguimiento de continuidad por cuenta. Registra aseguramiento explícito, solicitud y decisión individual, custodio, justificación, revisión, cambio de custodio y liberación hacia un destino futuro. Consume reglas explícitas de responsables y `ReglasHitos`; la falta de configuración bloquea cada mutación correspondiente. El servicio rechaza escrituras mientras `PROCEDIMIENTOS_V19_ACTIVO=NO`, que continúa siendo el valor actual.

La hoja `ContinuidadAccesos` es un ledger por par movimiento de baja/acceso original. No modifica `Accesos`, tareas, personas ni movimientos. La auditoría de cada transición queda en `Auditoria`.

Está implementada en código una segunda capa interna, aún no migrada a Sheets ni activada: configuración de aplicabilidad del procedimiento Argentina/franquiciante por OPERACIÓN > PERFIL > GENERAL y un registro único de ticket por movimiento. El conjunto indivisible incluye CORREO, PROKEY, PROCLOUD, ACADEMIA y SALESFORCE; la configuración puede asociar expresamente otros sistemas existentes del franquiciante, sin añadirlos por inferencia. Permite preparar datos, elegir redireccionamiento SI/NO, registrar manualmente el envío y referencia, hacer seguimiento/incidencias y guardar confirmaciones independientes de baja y redireccionamiento. No contacta al proveedor ni modifica cuentas. La conservación solicitada o activa bloquea registrar el ticket como enviado; falta de aseguramiento se conserva como riesgo informativo y no se marca automáticamente.

La autorización de continuidad se resuelve por operación y sistema. En cada alcance se prefiere la regla específica del sistema y luego la genérica; la precedencia entre alcances sigue OPERACIÓN > PERFIL > GENERAL. Responsable de ejecutar, aprobador y custodio son conceptos separados. No hay responsables, aprobaciones ni aplicabilidad predeterminados.

El último esquema confirmado en el Spreadsheet de desarrollo es 1.4.0, con 27 hojas. El código prepara una migración aditiva a 1.5.0; no se ha ejecutado. `PROCEDIMIENTOS_V19_ACTIVO=NO`, no hay interfaz ni endpoints Web nuevos. `OFF-2026-0001` no se modificó.

Siguen pendientes la interfaz, integración con el offboarding, configuración empresarial de responsables/autorizaciones/aplicabilidad, confirmaciones técnicas externas, excepciones, cierres operativo/definitivo e incidencias posteriores. La liberación solo registra el destino como `PENDIENTE_RESOLUCION`.

La fase 2C propone siete reglas explícitas de alcance OPERACION para Argentina/franquiciante, una por cada operación aprobada, con el conjunto indivisible de cinco sistemas. No se permite herencia GENERAL o PERFIL en esta configuración inicial; las futuras operaciones requerirán su propia regla autorizada. La previsualización y aplicación administrativa están implementadas, pero la aplicación no se ha ejecutado. La aplicación solo agrega reglas faltantes y no define responsables ni aprobadores.

La jefatura vigente se administra en `Personas.jefe_inmediato_usuario_id`, que referencia el ID interno estable de `Usuarios`. El ID no depende del correo; la autenticación sigue resolviéndose desde el email verificado por `Session.getActiveUser()` hacia la fila activa del usuario. El modelo de Apps Script no aporta un subject inmutable de Google, así que cambios administrativos de correo deben preservar el `usuario_id` y tener control.

Cada movimiento nuevo captura identidad snapshot y estado de verificación de su jefatura. El email legacy `Movimientos.jefatura_email` no se usa para poblar movimientos existentes. Para una persona nueva solo se vincula si el email corresponde a una identidad única, activa y con permisos en la operación; si no, se conserva el comportamiento de creación previo y el snapshot queda pendiente de vinculación. No se crea una aprobación nominativa sin identidad verificable.

Una aprobación `JEFE_INMEDIATO` requiere coincidencia exacta con la identidad autenticada, cuenta activa y permisos actuales con alcance de operación. No se exige un rol GERENCIA para la identidad nominativa; un usuario distinto con rol GERENCIA no puede aprobar por ese rol. La regla de autoridad por jefe inmediato está aprobada para El Salvador y es provisional para México; no se incorporaron reglas nuevas de aprobación.

RR. HH. con alcance operativo mantiene la jefatura actual de la persona. Cambiarla no modifica snapshots ni aprobaciones completadas. Los movimientos abiertos con discrepancia bloquean aprobaciones pendientes hasta que RR. HH. previsualice y confirme la reasignación. La confirmación actualiza el aprobador esperado solo en solicitudes pendientes, conserva decisiones históricas y registra auditoría. Los movimientos terminales no se reasignan.

Fase 2D está implementada en código interno, aún no migrada a Sheets ni conectada a la Web App. La extensión objetivo 1.5.0 agrega columnas al final de `Usuarios`, `Personas`, `Movimientos` y `ContinuidadAccesos`; no agrega hojas y no asigna jefaturas a movimientos históricos. `diagnosticarJefaturasV19()` es de solo lectura y requiere ADMIN global. No se debe ejecutar `instalarBaseDatos()` ni funciones de reasignación hasta revisar y autorizar la migración.

Las acciones nuevas de ticket todavía requieren reglas explícitas propias y no reutilizan automáticamente las acciones legacy de solicitar/confirmar baja. Además, la selección `VARIABLE` de México no se persiste en el movimiento. No configurar estas acciones hasta definir una compatibilidad que preserve la selección y el alcance actuales.
