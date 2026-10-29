# Diseño del piloto aislado de salida efectiva V1.9

## Propósito y límites

Este documento diseña un piloto sobre infraestructura real de Apps Script y Sheets, aislado de producción. No se creó el Spreadsheet ni el proyecto de staging, no se ejecutaron funciones, no se modificaron flags, no se instalaron triggers y no se desplegó la Web App.

El piloto solo podrá empezar después de revisar y aprobar este diseño. El estado productivo confirmado sigue siendo: `PROCEDIMIENTOS_V19_ACTIVO=NO`, `NOTIFICACIONES_V19_ACTIVAS=NO`, `SALIDA_EFECTIVA_V19_CIRCUITO_IT_LISTO_=false` y cero triggers V1.9.

## Revisión previa B2D7 — 2026-10-29

**Resultado: aprovisionamiento detenido antes de crear recursos.** La comprobación encontró dependencias que todavía no permiten demostrar aislamiento automático. No se creó el checkout staging, Spreadsheet ni proyecto Apps Script.

- El directorio de la aplicación está dentro del repositorio Git `/home/jcampos/Documentos/Repos/AppsScript`; el archivo `.clasp.json` activo está en esa raíz, un nivel por encima de `onboarding-offboarding`, y configura `rootDir` como `onboarding-offboarding`. El archivo local no está versionado, pero `clasp` lo descubre al subir desde la carpeta de la aplicación. Un checkout hermano bajo `AppsScript/` también lo heredaría al buscar hacia arriba, salvo que tenga su propio `.clasp.json` antes de cualquier llamada a `clasp`. El Script ID no se copia a esta documentación.
- El código de aplicación usa `SpreadsheetApp.getActiveSpreadsheet()`; no se encontró `SpreadsheetApp.openById()`, `DriveApp` ni `UrlFetchApp` en los módulos examinados. Eso reduce referencias explícitas a producción, pero no valida en runtime que el Spreadsheet activo coincida con el proyecto staging previsto.
- No existe actualmente un diagnóstico de aislamiento que compare `ScriptApp.getScriptId()` con el Spreadsheet ID esperado. Las propiedades de Script no sustituyen ese control. Una hoja activa incorrecta puede convertirse en destino de las rutas comunes de lectura/escritura.
- `SALIDA_EFECTIVA_V19_CIRCUITO_IT_LISTO_` sigue siendo una constante global `false`; tanto la confirmación como la materialización del evento de salida efectiva permanecen bloqueadas. No hay mecanismo de habilitación exclusivo de staging.
- `NOTIFICACIONES_V19_MODO=PRUEBA` no impide el envío si se llama al worker. `procesarNotificacionesManualV19()` puede invocar el transporte real cuando la configuración lo habilita; el worker interno acepta un callback, pero no hay un wrapper staging que garantice su uso ni un guard que falle si se alcanza `MailApp.sendEmail()`.
- La sesión Apps Script usa `Session.getActiveUser().getEmail()` para resolver al usuario contra `Usuarios`; no se debe asumir que una fila ficticia basta para autenticar una identidad en una ejecución real. Se necesitan cuentas de prueba controladas y permisos limitados.
- La creación de Spreadsheet está disponible mediante Drive, pero no se encontró en las herramientas conectadas una capacidad de creación/verificación de un proyecto Apps Script nuevo. Crear solo la hoja produciría un staging incompleto y no aceptable; por eso no se hizo.
- El manifiesto `appsscript.json` limita una futura Web App a dominio y ejecución como visitante, pero no existe una barrera que impida crear un deployment. La política de esta etapa sigue siendo cero deployments.

### Trabajo requerido antes de reanudar

1. Crear/seleccionar un proyecto Apps Script staging independiente y Spreadsheet vacío staging, ambos con ACL restringida, por un administrador que pueda verificar sus IDs; no vincularlos a recursos productivos.
2. Preparar un checkout aislado con un `.clasp.json` propio y `rootDir` del proyecto. Antes de subir, verificar ruta efectiva, configuración elegida, Script ID destino y manifiesto de archivos. Un ID faltante o aún no validado debe impedir `clasp push`.
3. En una rama exclusivamente staging, implementar y probar un guard fail-closed que compare Script ID runtime, Spreadsheet ID activo y propiedades de entorno aprobadas antes de cualquier lectura/mutación operativa. El guard debe rechazar IDs ausentes, mismatch y IDs productivos; no debe cambiar las constantes/flags productivos.
4. Implementar una ruta de transporte de prueba que no pueda llamar MailApp, con una comprobación negativa que falle si el proveedor real es alcanzado. No usar `procesarNotificacionesManualV19()` durante esas pruebas.
5. Añadir una habilitación de circuito que solo pueda resolverse como permitida cuando el proyecto y Spreadsheet coincidan con la pareja staging aprobada; no cambiar `SALIDA_EFECTIVA_V19_CIRCUITO_IT_LISTO_` en el código productivo ni habilitar confirmaciones mientras ese mecanismo no haya sido revisado.
6. Ejecutar diagnóstico de aislamiento en staging y probar deliberadamente mismatch/ID vacío antes de ejecutar cualquier escritura. Recién después de revisar la evidencia se podrá decidir la inicialización 1.7.0.

La revisión no demuestra que las barreras productivas hayan cambiado; no se leyó el Spreadsheet productivo. El estado de sus flags, triggers y datos se conserva como el confirmado al inicio de la tarea, no como una verificación nueva hecha por Codex.

## Hallazgos del código que condicionan el piloto

- `ctxCrearV18_()` en `BackendDBV18.js` obtiene la base con `SpreadsheetApp.getActiveSpreadsheet()` salvo que una prueba inyecte un `spreadsheetFactory`. No hay llamadas a `SpreadsheetApp.openById()` en los módulos de aplicación examinados. El enlace activo del proyecto determina, por tanto, qué base lee o escribe el código.
- El repositorio no contiene `.clasp.json`; existe configuración de `clasp` en el directorio padre y apunta a un proyecto Apps Script. Un `clasp push` desde este checkout puede afectar ese proyecto. Para staging se requiere una configuración `clasp` independiente, inequívocamente asociada al nuevo proyecto. No se debe reutilizar ni editar la configuración padre como atajo.
- `appsscript.json` usa V8, zona `America/El_Salvador` y configura la Web App para ejecutarse como el usuario visitante con acceso de dominio. Una copia de proyecto no debe publicarse como Web App durante las primeras fases. Un deployment futuro requiere revisar expresamente ejecutor, acceso y URL.
- `instalarBaseDatos()` en `Instalador.js` exige un Spreadsheet vinculado, adquiere `ScriptLock`, prepara las hojas del esquema actual (`DB_VERSION` 1.7.0), ejecuta migraciones reconocidas, carga operaciones, catálogos, sistemas, responsables, plantillas y configuración, configura validaciones y semillas de notificaciones. En un archivo vacío puede admitir una única pestaña inicial vacía. Es un instalador amplio, no una acción de diagnóstico; su uso solo se contempla más adelante sobre el Spreadsheet nuevo y vacío.
- El instalador no registra identidades de prueba ni concede permisos de usuarios. Las filas de `Usuarios`, `Permisos` y miembros de audiencia para el piloto deberán ser ficticias y añadidas mediante el proceso administrativo que se apruebe para el entorno nuevo. No copiar las identidades de producción.
- `salidaEfectivaV19ConfirmarInterno_()` en `SalidaEfectivaV19.js` exige `PROCEDIMIENTOS_V19_ACTIVO=SI` y además la constante `SALIDA_EFECTIVA_V19_CIRCUITO_IT_LISTO_ === true`; si no, rechaza. La constante está fijada en `false`. El código no ofrece una habilitación de staging existente.
- `notificacionV19MaterializarEvento_()` también bloquea el evento `SALIDA_EFECTIVA_CONFIRMADA` si no pasa la misma barrera de despacho. La materialización en modo `PRUEBA` crea entregas dirigidas a `NOTIFICACIONES_V19_EMAIL_PRUEBA`, pero no es una garantía de no envío si luego se ejecuta el worker.
- `procesarNotificacionesPendientesV19_()` sale sin actuar si `NOTIFICACIONES_V19_ACTIVAS` no es `SI`; cuando está habilitado usa `notificacionV19EnviarEmail_()`, que llama a `MailApp.sendEmail()`, salvo que el llamador inyecte el callback `enviarEmail`. El punto público `procesarNotificacionesManualV19()` no inyecta callback: no debe usarse en la fase sin correo.
- `instalarTriggersNotificacionesV19()` crea los triggers `procesarCicloNotificacionesV19` (cada cinco minutos) y `mantenimientoDiarioV19` (diario). `verificarTriggersNotificacionesV19()` solo consulta los triggers de ese proyecto; `desinstalarTriggersNotificacionesV19()` los borra. En el proyecto staging deben mantenerse cero triggers al inicio.
- `Session.getActiveUser().getEmail()` identifica la sesión autenticada y se vincula con un usuario activo de `Usuarios`; staging requiere cuentas de prueba controladas y permisos de operación explícitos. No se debe sustituir esta comprobación por un correo suministrado por la prueba o navegador.
- `PropertiesService` aparece en `PerfDiagnosticoV18.js` para un diagnóstico de rendimiento. No se encontró que sea el almacén central de configuración del flujo. Las barreras V1.9 y el modo/notificación se leen de la hoja `Configuracion`. Las propiedades de script son específicas del proyecto, pero por sí solas no constituyen barrera suficiente de aislamiento.
- `doGet()` en `WebApp.js` renderiza `Index.html`. No se encontró un endpoint UI para confirmar salida efectiva en esta fase. No desplegarlo para el piloto inicial.

### Riesgos al duplicar

Duplicar una hoja puede copiar sus datos, fórmulas, validaciones, protecciones, enlaces y scripts vinculados. No se debe copiar la hoja productiva como fuente del staging. Duplicar código o cambiar el archivo no garantiza que `clasp`, deployments, IDs guardados en propiedades ni accesos queden aislados. La copia del proyecto y la copia del Spreadsheet deben tratarse como recursos nuevos, con IDs y permisos revisados manualmente.

## Arquitectura propuesta

Crear, en una etapa posterior y con aprobación, dos recursos nuevos:

1. **Spreadsheet staging independiente**, en blanco y con acceso limitado al equipo piloto.
2. **Proyecto Apps Script independiente**, sin deployment Web App y sin triggers; enlazado únicamente al Spreadsheet staging. Su configuración `clasp` se guardará fuera de la configuración productiva y se verificará antes de cada push.

No importar filas de producción. Preparar la base 1.7.0 desde la estructura canónica del código en el Spreadsheet staging nuevo. La ruta existente para preparar esa estructura es `instalarBaseDatos()`; por su amplitud debe revisarse su previsualización/efectos en un fixture antes de ejecutarla en staging. El archivo debe estar vacío, salvo una pestaña inicial sin datos que el preflight admite. La función instala semillas de operación/configuración y reglas desactivadas; no crea por sí sola los usuarios ni permisos del piloto. La verificación posterior disponible es `verificarEstructuraInstalacionV19()` y la lectura administrativa `diagnosticarIntegridadCircuitoSalidaEfectivaV19()`; ninguna debe ejecutarse ahora.

Poblar solo datos sintéticos: personas ficticias, movimientos con IDs/códigos de prueba, cuentas controladas y una audiencia IT de prueba. Usar las siete claves de operación necesarias para probar la matriz, pero sin nombres personales reales, correos productivos, snapshots históricos ni movimiento `OFF-2026-0001`. No copiar `Auditoria`, `Movimientos`, `Personas`, eventos, entregas ni continuidad de producción.

## Barreras obligatorias de aislamiento

Antes de que exista un piloto ejecutable, preparar un control de entorno *fail-closed* específico de staging. El control debe exigir simultáneamente:

- ID del proyecto obtenido en ejecución (`ScriptApp.getScriptId()`) igual al ID staging aprobado.
- ID del Spreadsheet vinculado igual al ID staging aprobado.
- Propiedades de entorno del proyecto staging presentes y coherentes con esos dos IDs.
- IDs de producción conocidos por los administradores incluidos en una lista de denegación, sin exponerlos en logs.
- Cuenta autenticada registrada como usuario sintético/controlado y permisos mínimos por operación.
- Destinatarios resueltos únicamente a una audiencia de prueba con dirección controlada/allowlist; cualquier destinatario no permitido bloquea.
- Flags de staging explícitos, independientes de la configuración productiva, con expiración o revisión controlada.
- Cero triggers, verificados antes y después de cada prueba inicial.
- Transporte de correo reemplazado por un mock que falle cerrado si se intenta llamar al proveedor.

La falta de cualquiera de estos datos, una lectura fallida o una discrepancia entre IDs debe detener la acción antes de leer o escribir datos. Nunca debe existir fallback desde un ID staging ausente al Spreadsheet activo de producción. No se debe debilitar `SALIDA_EFECTIVA_V19_CIRCUITO_IT_LISTO_` globalmente. La habilitación futura, si se aprueba, debe vivir en una rama/artefacto exclusivo y en el proyecto staging, protegida por la verificación de IDs; no se subirá ese artefacto al proyecto productivo.

El primer piloto no necesita Web App ni deployment. La confirmación se invocaría únicamente mediante una función de prueba staging revisada, con usuario autenticado controlado y movimiento sintético. Antes de implementar esa función falta preparar una ruta de habilitación staging aislada y un transporte simulado; no existen hoy en el código.

## Estrategia de correo por etapas

### Etapa 1 — Sin correo real

Probar en staging identidad/permisos, confirmación, auditoría, evento, materialización y resolución del destinatario IT. `MailApp` no se invoca. No ejecutar `procesarNotificacionesManualV19()` ni `procesarCicloNotificacionesV19()` mientras no exista un worker de simulación seguro. La materialización actual bloquea salida efectiva con la constante de circuito en `false`; se requiere una habilitación exclusivamente staging y una función de prueba controlada revisada. Aun con `NOTIFICACIONES_V19_MODO=PRUEBA`, el worker puede llamar `MailApp` al destino de prueba, por lo que PRUEBA no equivale a dry-run.

### Etapa 2 — Transporte de prueba instrumentado

Después de verificar Etapa 1, habilitar un adaptador que inyecte un transporte simulado a la ruta real de reserva y finalización. Debe capturar destinatario, cuerpo y resultado dentro del entorno de test, fallar si se intenta usar el `MailApp` real y probar éxito, fallo conocido e incertidumbre. La única ruta actualmente preparada para recibir `enviarEmail` es el worker interno `procesarNotificacionesPendientesV19_({ctx, enviarEmail})`; no se debe exponer directamente ni llamar al wrapper manual que usa MailApp. Hace falta una entrada de pruebas limitada a staging, con guardas de IDs antes y durante el ciclo.

### Etapa 3 — Correo real autorizado

Fuera del alcance de esta fase y requiere aprobación expresa separada. Usar solo destinatarios de prueba autorizados y verificados, enviar el mínimo necesario, registrar aceptación de MailApp como `ENVIADA` sin afirmar recepción, revisar cuotas y procedimiento manual para `INCIERTA`. No activar ni ejecutar esta etapa ahora.

## Latencia y confiabilidad

La configuración/diagnóstico del circuito declara un intervalo de trigger de cinco minutos, lote máximo de 20 y prioridad 3:1 entre eventos urgentes y ordinarios. El selector de eventos aplica prioridad antes de materializar y el selector de entregas la aplica durante reserva. Eso no garantiza inmediatez: una confirmación puede esperar hasta el siguiente ciclo (~0–5 minutos nominales), más duración del ciclo, cola, errores, límites/cuotas de Apps Script y ciclos posteriores si hay más trabajo que el lote. El trigger es instalable y está ausente; por tanto hoy no hay despacho automático.

No enviar sincrónicamente desde la confirmación: acoplaría la respuesta administrativa a cuotas/latencia del proveedor, ampliaría la sección de riesgo y dificultaría distinguir confirmación persistida de notificación aceptada. Mantener outbox idempotente, prioridad justa, estado `INCIERTA` sin reenvío automático y reconciliación administrativa/manual. Una alternativa de emergencia debe ser un procedimiento operacional explícito en otra fase, no una garantía de envío inmediato.

## Preparación y orden futuro

1. Aprobar este diseño y nombrar responsable técnico/administrativo del piloto.
2. Crear Spreadsheet staging vacío con ACL restringida; anotar su ID en registro de control fuera de la hoja productiva.
3. Crear proyecto Apps Script nuevo e independiente, vinculado al Spreadsheet staging; confirmar ID de proyecto y ausencia de deployments/triggers.
4. Crear una configuración `clasp` staging aislada. Verificar ruta y script ID antes de cualquier push; el checkout actual hereda configuración del directorio padre y no es seguro usarla para stage.
5. Revisar el commit/código que se copiaría y proponer la guarda staging + adaptador de MailApp bloqueado. No copiar propiedades ni guardar tokens/IDs productivos.
6. Validar con mocks locales que el guard rechaza IDs ausentes/incorrectos y que el transporte no llama MailApp.
7. Preparar las cuentas de prueba, filas sintéticas y audiencia IT de staging; no usar usuarios ni permisos reales.
8. Solo tras revisión de cambios, ejecutar `instalarBaseDatos()` en el Spreadsheet staging vacío; inspeccionar la estructura 1.7.0 y registrar el resultado.
9. Configurar usuarios/permisos/audiencia sintéticos y confirmar que ninguna identidad o destinatario real está presente.
10. Ejecutar primero escenarios de Etapa 1 con cero triggers y cero envíos. Revisar evidencia y limpiar únicamente datos de prueba mediante procedimiento específico.
11. Aprobar por separado Etapa 2; mantener MailApp bloqueado y probar transporte falso.
12. No pasar a correo real ni producción como consecuencia automática de superar el piloto.

## Reutilización, faltantes y aprobaciones

**Reutilizable:** `ctxCrearV18_()` y lectores/escritores de contexto, `instalarBaseDatos()`, `verificarEstructuraInstalacionV19()`, `salidaEfectivaV19ConfirmarInterno_()`, `notificacionV19MaterializarEvento_()`, `notificacionV19ResolverDestinatarios_()`, prioridad de eventos/entregas, reconciliación y recuperación de errores, bajo sus contratos actuales y después de aislar el runtime.

**Falta para staging seguro:** guard fail-closed que compare IDs de proyecto/Spreadsheet; mecanismo de configuración staging separada; wrapper de pruebas controlado que habilite solo el proyecto staging; adaptador de transporte que no pueda alcanzar MailApp; pruebas de integración del guard en runtime GAS. No se implementó nada de esto en esta fase.

**Aprobación administrativa posterior:** creación de recursos, asignación de ACL, ejecución del instalador en staging, alta de usuarios/audiencia sintéticos, activación exclusiva de staging, instalación de triggers de staging (si se justifica, después de modo manual), y cualquier correo real. Son decisiones independientes.

## Checklist de autorización, ejecución y cierre

### Antes

- [ ] Diseño revisado y piloto autorizado por responsables designados.
- [ ] Spreadsheet y proyecto staging tienen IDs independientes, registrados y verificados por dos personas.
- [ ] No existe vínculo, fórmula, importación ni acceso de staging a archivos productivos.
- [ ] `.clasp.json` apunta únicamente al proyecto staging; el archivo productivo padre no se modifica.
- [ ] Guard de IDs probado con casos positivos y negativos; error/ID faltante bloquea.
- [ ] MailApp está bloqueado en el runtime de prueba; cero triggers y cero deployments.
- [ ] Usuarios, personas, movimientos y destinatarios son sintéticos/controlados.
- [ ] Flags productivos siguen NO y gate productivo sigue false.

### Durante

- [ ] Registrar commit/código y operador de cada ejecución.
- [ ] Verificar IDs de proyecto y Spreadsheet al inicio de cada sesión y función mutante.
- [ ] Empezar con consultas/previsualizaciones y luego pruebas de Etapa 1 autorizadas.
- [ ] Verificar eventos, entregas, auditoría e idempotencia después de cada escenario.
- [ ] No ejecutar wrappers manuales de correo ni instalar triggers.
- [ ] Detenerse ante discrepancia, destinatario no allowlisted, estado `INCIERTA`, duplicado o anomalía.

### Cierre

- [ ] Confirmar cero triggers y cero deployments públicos.
- [ ] Confirmar que no se llamó MailApp ni se contactó proveedor externo.
- [ ] Conciliar IDs de prueba, eventos, entregas y auditoría.
- [ ] Exportar/guardar evidencia sintética sin datos personales.
- [ ] Retirar flags temporales staging y permisos piloto; archivar o borrar el Spreadsheet de test según aprobación.
- [ ] Confirmar que no hubo cambios en recursos productivos.
- [ ] Documentar defectos y solicitar decisión independiente antes de cualquier siguiente fase.

## Riesgos abiertos tras un piloto satisfactorio

El runtime local no reproduce totalmente las cuotas, latencias, semántica de identidad, permisos, triggers y comportamiento de SpreadsheetApp/MailApp de Google. La aceptación de `MailApp.sendEmail()` no acredita entrega. Un trigger cada cinco minutos no equivale a tiempo real. Un usuario con ACL productiva podría seguir accediendo a producción desde otro proyecto si el código/config se apunta mal; por eso se requiere doble control de IDs y permisos mínimos. El diseño actual aún carece de guard y transporte staging, así que no debe crearse ni ejecutarse el entorno hasta que esos cambios se revisen y aprueben.
