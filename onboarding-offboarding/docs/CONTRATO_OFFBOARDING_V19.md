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

El usuario confirmó el esquema 1.4.0 instalado, 27 hojas y sin reglas ni tickets nuevos. `PROCEDIMIENTOS_V19_ACTIVO=NO` bloquea mutaciones, no hay interfaz ni endpoints Web nuevos. `OFF-2026-0001` no se modificó.

Siguen pendientes la interfaz, integración con el offboarding, configuración empresarial de responsables/autorizaciones/aplicabilidad, confirmaciones técnicas externas, excepciones, cierres operativo/definitivo e incidencias posteriores. La liberación solo registra el destino como `PENDIENTE_RESOLUCION`.

La fase 2C propone siete reglas explícitas de alcance OPERACION para Argentina/franquiciante, una por cada operación aprobada, con el conjunto indivisible de cinco sistemas. No se permite herencia GENERAL o PERFIL en esta configuración inicial; las futuras operaciones requerirán su propia regla autorizada. La previsualización y aplicación administrativa están implementadas, pero la aplicación no se ha ejecutado. La aplicación solo agrega reglas faltantes y no define responsables ni aprobadores.

La aprobación de continuidad por jefe inmediato está aprobada funcionalmente (definitiva para El Salvador y provisional para México), pero no es representable de forma segura con el modelo actual: `Personas` carece de relación de jefatura; `Movimientos.jefatura_email` procede de entrada y solo valida que sea usuario GERENCIA de la operación; `ReglasHitos` configura roles, no una persona esperada. No debe usarse el rol GERENCIA como sustituto. Alternativa mínima: incorporar una fuente autoritativa `Personas.jefe_inmediato_email`, validar que se vincule a una identidad activa, capturar un snapshot de esa identidad en el movimiento de baja y resolver la aprobación por coincidencia exacta bajo lock; si no está disponible, bloquear la autorización con diagnóstico. Para jefes sin usuario de la herramienta se requiere definir una delegación autorizada explícita, no inferirla.

Las acciones nuevas de ticket todavía requieren reglas explícitas propias y no reutilizan automáticamente las acciones legacy de solicitar/confirmar baja. Además, la selección `VARIABLE` de México no se persiste en el movimiento. No configurar estas acciones hasta definir una compatibilidad que preserve la selección y el alcance actuales.
