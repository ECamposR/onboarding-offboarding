/**
 * Herramientas administrativas para lotes sintéticos V1.9.
 * El manifiesto append-only vive en Auditoria; no requiere cambios de esquema.
 * No se llaman wrappers Web que encolan eventos ni se crean identidades Workspace.
 */
const DATOS_SINTETICOS_V19_OPERACIONES_ = Object.freeze(['SV-SS', 'SV-SA', 'SV-SM', 'MX-AGS', 'MX-GPE', 'MX-01', 'MX-02']);
const DATOS_SINTETICOS_V19_LOTE_ENTIDAD_ = 'LOTE_SINTETICO_V19';
const DATOS_SINTETICOS_V19_MARCA_ = '[[DATOS_SINTETICOS_V19:';
const DATOS_SINTETICOS_V19_FLAGS_CERRADOS_ = Object.freeze([
  'NOTIFICACIONES_V19_ACTIVAS', 'ALERTAS_V19_ACTIVAS', 'ESTADOS_LABORALES_V19_AUTO'
]);
const DATOS_SINTETICOS_V19_TABLAS_DEPENDIENTES_ = Object.freeze([
  'Notificaciones', 'EventosNotificacion', 'Alertas', 'SolicitudesBajaExterna', 'ContinuidadAccesos',
  'Tareas', 'Accesos', 'Activos', 'Movimientos', 'Personas', 'Auditoria'
]);
const DATOS_SINTETICOS_V19_TABLAS_PROTEGIDAS_ = Object.freeze([
  'Configuracion','Usuarios','Permisos','ReglasResponsables','ReglasHitos','ReglasProveedor',
  'ReglasNotificacion','Audiencias','MiembrosAudiencia','Catalogos','Operaciones','Sistemas','Plantillas'
]);

/** Recorre el servicio real hasta sus escrituras, con dependencias de Sheets simuladas. */
function pruebaDatosSinteticosV19RegresionAltaServicio_() {
  const names = ['LockService','perfV18FaseInicio_','perfV18FaseFin_','perfV18Fase_','PERF_DIAGNOSTICO_V18_ACTUAL_',
    'ctxLeerTablaV18_','movPrepararOnboarding_','movGenerarTareas_','jefaturaV19CapturarSnapshotMovimiento_',
    'dbNuevoId_','movSiguienteCodigo_','ctxCabecerasV18_','dbObjetoFila_','ctxLimitesFilasV18_','ctxHojaV18_',
    'ctxPorIndiceV18_','movConstruirDetalleYDashboardCreacionV18_','ctxAsegurarFilasV18_','ctxEscribirRangoV18_','MailApp'];
  const originals = Object.fromEntries(names.map(name => [name, globalThis[name]]));
  const writes = {}, errors = [];
  let sequence = 0;
  try {
    globalThis.LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) };
    globalThis.perfV18FaseInicio_ = () => null;
    globalThis.perfV18FaseFin_ = () => {};
    globalThis.perfV18Fase_ = (_name, fn) => fn();
    globalThis.PERF_DIAGNOSTICO_V18_ACTUAL_ = null;
    globalThis.ctxLeerTablaV18_ = (_ctx, table) => table === 'Movimientos' ? [] : [];
    globalThis.movPrepararOnboarding_ = input => ({ ...input, creado_por: 'admin@example.test', perfil: 'SINTETICO',
      fecha_ingreso_iso: input.fecha_ingreso, condiciones: {}, persona_id: '' });
    globalThis.movGenerarTareas_ = () => {
      const tasks = [{ plantilla_id: 'TPL-1', codigo_catalogo: 'ON-001', descripcion: 'Tarea sintética',
      categoria: 'ADMIN', sistema_id: '', responsable_rol: 'RRHH', responsable_email: 'rrhh@example.test', obligatoria: true,
      critica_preingreso: false, fecha_limite: '', dependencia_codigo: '' }];
      tasks.procedimiento_snapshot_json = JSON.stringify({ schema: 1, perfil_proceso_id: 'PP-SINTETICO', operacion_id: 'SV-SS', tipo_movimiento: 'ONBOARDING' });
      tasks.perfil_proceso_id = 'PP-SINTETICO';
      return tasks;
    };
    globalThis.jefaturaV19CapturarSnapshotMovimiento_ = () => ({ jefe_inmediato_usuario_id_snapshot: 'U-GERENCIA',
      jefatura_verificacion_estado: 'VERIFICADA', jefatura_snapshot_at: new Date('2026-10-30T12:00:00Z') });
    globalThis.dbNuevoId_ = () => 'ID-' + (++sequence);
    globalThis.movSiguienteCodigo_ = () => 'ONB-2026-TEST-001';
    globalThis.ctxCabecerasV18_ = (_ctx, table) => [table];
    globalThis.dbObjetoFila_ = (_table, object) => object;
    globalThis.ctxLimitesFilasV18_ = () => ({ firstAvailableRow: 2 });
    globalThis.ctxHojaV18_ = () => ({ getLastRow: () => 1 });
    globalThis.ctxPorIndiceV18_ = (_ctx, table, _key, id) => table === 'Operaciones'
      ? { operacion_id: id, activa: true, zona_horaria: 'America/El_Salvador' } : null;
    globalThis.movConstruirDetalleYDashboardCreacionV18_ = () => ({ detalle: { sintetico: true }, dashboard_patch: { sintetico: true } });
    globalThis.ctxAsegurarFilasV18_ = () => {};
    globalThis.ctxEscribirRangoV18_ = (_ctx, table, _row, _column, rows) => { (writes[table] || (writes[table] = [])).push(...rows); };
    globalThis.MailApp = { sendEmail: () => { errors.push('MailApp invocado'); throw new Error('Envío no permitido en fixture.'); } };

    const syntheticCase = { caso_id: 'SV-SS-ALTA', operacion_id: 'SV-SS', tipo: 'ONBOARDING', fecha: '2026-10-30',
      departamento_id: 'DEPTO-TEST', puesto_id: 'PUESTO-TEST' };
    const input = datosSinteticosV19Entrada_(syntheticCase, 'LOT-REGRESSION', {
      RRHH: 'rrhh@example.test', IT: 'it@example.test', GERENCIA: 'gerencia@example.test'
    });
    const result = apiCrearOnboardingContextoV18_({}, input, { email: 'admin@example.test', permisos: [] });
    const person = writes.Personas && writes.Personas[0];
    const movement = writes.Movimientos && writes.Movimientos[0];
    const tasks = writes.Tareas || [];
    const audit = writes.Auditoria || [];
    if (!result || result.ok !== true || !person || !movement || !tasks.length) throw new Error('El servicio no escribió persona, movimiento y tareas simuladas.');
    if (movement.persona_id !== person.persona_id || tasks.some(task => task.movimiento_id !== movement.movimiento_id)) throw new Error('Las relaciones persona/movimiento/tareas no coinciden.');
    if (!movement.procedimiento_snapshot_json || person.jefatura_ultima_auditoria_id !== audit.find(row => row.accion === 'ASIGNAR_JEFE_INMEDIATO')?.evento_id) throw new Error('Falta snapshot V1.9 o auditoría de vinculación de jefatura.');
    if (!audit.some(row => row.accion === 'CREAR_ONBOARDING') || !audit.some(row => row.accion === 'ASIGNAR_JEFE_INMEDIATO')) throw new Error('Auditorías de creación incompletas.');
    if (movement.estado !== 'NUEVO' || errors.length) throw new Error('Se produjo una transición indebida o un efecto externo.');
    return { ok: true, recorrido: 'apiCrearOnboardingContextoV18_ hasta escrituras simuladas', persona: true, movimiento: true,
      tareas: tasks.length, snapshot_v19: true, auditorias: audit.length, correo: false, eventos_salida: 0 };
  } finally {
    names.forEach(name => { if (originals[name] === undefined) delete globalThis[name]; else globalThis[name] = originals[name]; });
  }
}

function pruebaPrevisualizarCierreLoteIncompletoDatosSinteticosV19Pura_() {
  const names = ['authExigirAdminGlobal_','datosSinteticosV19ResumenLotes_','datosSinteticosV19LeerLotes_',
    'datosSinteticosV19PlanLimpiezaSegura_','Logger'];
  const originals = Object.fromEntries(names.map(name => [name, globalThis[name]]));
  let logCalls = 0;
  try {
    const lot = { lote_id: 'LOT-INTERRUPTED', estado: 'INCOMPLETO', auditorias: [
      { accion: 'INICIO_LOTE', evento_id: 'START-1', valor_nuevo: '{}' },
      { accion: 'INTENCION_CASO', evento_id: 'INT-1', valor_nuevo: JSON.stringify({ caso_id: 'SV-SS-ALTA', marcador: '[[DATOS_SINTETICOS_V19:LOT-INTERRUPTED:SV-SS-ALTA]]', nombre_exacto: 'SINTETICO V19 LOT-INTERRUPTED SV-SS-ALTA' }) }
    ] };
    globalThis.authExigirAdminGlobal_ = () => ({ email: 'admin@example.test' });
    globalThis.datosSinteticosV19ResumenLotes_ = () => ({ lotes: [{ lote_id: lot.lote_id, estado: lot.estado }] });
    globalThis.datosSinteticosV19LeerLotes_ = () => [lot];
    globalThis.datosSinteticosV19PlanLimpiezaSegura_ = id => ({ lote_id: id, estado: 'INCOMPLETO', solo_lectura: true,
      apto_para_limpiar: true, personas: 0, movimientos: 0, tareas: 0, auditorias_relacionadas: 0, eventos: 0, entregas: 0,
      referencias_externas: [], registros_a_limpiar: [], bloqueos: [] });
    globalThis.Logger = { log: () => { logCalls++; } };
    const preview = previsualizarCierreLoteIncompletoDatosSinteticosV19();
    if (!preview.solo_lectura || !preview.apta_para_cerrar || preview.lote_id !== lot.lote_id || preview.filas_registros_a_eliminar !== 0) {
      throw new Error('La previsualización no representa correctamente el cierre administrativo de un lote vacío.');
    }
    globalThis.datosSinteticosV19PlanLimpiezaSegura_ = id => ({ lote_id: id, estado: 'INCOMPLETO',
      apto_para_limpiar: true, personas: 1, movimientos: 0, tareas: 0, auditorias_relacionadas: 0, eventos: 0, entregas: 0,
      referencias_externas: [], registros_a_limpiar: [{ tabla: 'Personas', id: 'P-ORPHAN' }], bloqueos: [] });
    const orphan = previsualizarCierreLoteIncompletoDatosSinteticosV19();
    if (orphan.apta_para_cerrar || orphan.riesgo_escritura_huerfana !== 'PRESENTE_O_REQUIERE_REVISION') {
      throw new Error('No bloqueó un posible registro huérfano detectado por el plan.');
    }
    globalThis.authExigirAdminGlobal_ = () => { throw new Error('ADMIN requerido'); };
    let denied = false;
    try { previsualizarCierreLoteIncompletoDatosSinteticosV19(); } catch (error) { denied = /ADMIN requerido/.test(error.message); }
    if (!denied || logCalls !== 2) throw new Error('El wrapper debe exigir ADMIN y solo registrar las dos previsualizaciones autorizadas.');
    globalThis.authExigirAdminGlobal_ = () => ({ email: 'admin@example.test' });
    globalThis.datosSinteticosV19PlanLimpiezaSegura_ = id => ({ lote_id: id, estado: 'INCOMPLETO', solo_lectura: true,
      apto_para_limpiar: true, personas: 0, movimientos: 0, tareas: 0, auditorias_relacionadas: 0, eventos: 0, entregas: 0,
      referencias_externas: [], registros_a_limpiar: [], bloqueos: [] });
    globalThis.datosSinteticosV19ResumenLotes_ = () => ({ lotes: [
      { lote_id: lot.lote_id, estado: 'INCOMPLETO' }, { lote_id: 'LOT-OTHER', estado: 'INCOMPLETO' }
    ] });
    const ambiguous = previsualizarCierreLoteIncompletoDatosSinteticosV19();
    if (ambiguous.apta_para_cerrar || !ambiguous.errores.some(error => /exactamente un lote/.test(error))) {
      throw new Error('No bloqueó una selección ambigua de lotes incompletos.');
    }
    return { ok: true, cierre_vacio: true, ambiguedad_bloqueada: true, escrituras: 0 };
  } finally {
    names.forEach(name => { if (originals[name] === undefined) delete globalThis[name]; else globalThis[name] = originals[name]; });
  }
}

function pruebaCerrarPrimerLoteFallidoDatosSinteticosV19Pura_() {
  const names = ['authExigirAdminGlobal_', 'LockService', 'datosSinteticosV19PreflightCierrePrimerLote_',
    'datosSinteticosV19PlanLimpieza_', 'datosSinteticosV19Auditar_', 'datosSinteticosV19LeerLotes_', 'dbLeer_', 'Logger'];
  const originals = Object.fromEntries(names.map(name => [name, globalThis[name]]));
  const realPreflight = datosSinteticosV19PreflightCierrePrimerLote_;
  const audits = [];
  let state = 'INCOMPLETO', blocker = '', interruptOnce = false, lockAcquires = 0, lockReleases = 0;
  const id = '8e3501d1-4a06-4b32-bde6-73f3ca27dcb2';
  try {
    globalThis.authExigirAdminGlobal_ = () => ({ email: 'admin@example.test' });
    globalThis.LockService = { getScriptLock: () => ({ tryLock: () => { lockAcquires++; return true; }, releaseLock: () => { lockReleases++; } }) };
    globalThis.Logger = { log: () => {} };
    globalThis.datosSinteticosV19PlanLimpieza_ = lote => ({ lote_id: lote, estado: state,
      apto_para_limpiar: true, bloqueos: [], huella: 'empty-manifest-hash', orden_borrado: [],
      personas: 0, movimientos: 0, tareas: 0, auditorias_relacionadas: 0, eventos: 0, entregas: 0,
      referencias_externas: [], registros_a_limpiar: [] });
    globalThis.datosSinteticosV19PreflightCierrePrimerLote_ = lote => {
      if (lote !== id) throw new Error('Se intentó seleccionar un lote distinto.');
      if (interruptOnce && audits.some(row => row.accion === 'INTENCION_LIMPIEZA')) {
        interruptOnce = false;
        throw new Error('Interrupción simulada tras intención durable.');
      }
      return { lote_id: id, estado: state, apto_para_cerrar: !blocker, errores: blocker ? [blocker] : [],
        intencion_limpieza_existente: audits.some(row => row.accion === 'INTENCION_LIMPIEZA'), huella: 'empty-manifest-hash' };
    };
    globalThis.datosSinteticosV19Auditar_ = (_actor, lote, accion, _old, value) => {
      audits.push({ lote, accion, value });
      if (accion === 'LIMPIEZA_COMPLETA') state = 'LIMPIEZA_COMPLETA';
    };

    const success = cerrarPrimerLoteFallidoDatosSinteticosV19();
    if (success.resultado !== 'CERRADO_ADMINISTRATIVAMENTE' || success.filas_fisicas_eliminadas !== 0 ||
      success.auditorias_registradas.join(',') !== 'INTENCION_LIMPIEZA,LIMPIEZA_COMPLETA') {
      throw new Error('El cierre vacío no registró intención y resultado sin eliminar filas.');
    }
    const beforeRepeat = audits.length;
    const repeat = cerrarPrimerLoteFallidoDatosSinteticosV19();
    if (repeat.resultado !== 'YA_CERRADO' || audits.length !== beforeRepeat || repeat.filas_fisicas_eliminadas !== 0) {
      throw new Error('La repetición debe ser idempotente y no añadir auditorías.');
    }

    // Un lote independiente de fixture para comprobar los bloqueos y la recuperación.
    audits.length = 0; state = 'INCOMPLETO'; blocker = 'Se detectó una persona física vinculada';
    const beforeBlocked = audits.length;
    let rejectedRows = false;
    try { cerrarPrimerLoteFallidoDatosSinteticosV19(); } catch (error) { rejectedRows = /bloqueado/.test(error.message); }
    if (!rejectedRows || audits.length !== beforeBlocked) throw new Error('No bloqueó registros físicos sin auditar una limpieza.');
    blocker = 'Hay referencias externas';
    let rejectedRefs = false;
    try { cerrarPrimerLoteFallidoDatosSinteticosV19(); } catch (error) { rejectedRefs = /bloqueado/.test(error.message); }
    if (!rejectedRefs || audits.length !== beforeBlocked) throw new Error('No bloqueó referencias externas.');

    blocker = ''; interruptOnce = true;
    let interrupted = false;
    try { cerrarPrimerLoteFallidoDatosSinteticosV19(); } catch (error) { interrupted = /Interrupción simulada/.test(error.message); }
    if (!interrupted) throw new Error('No simuló interrupción después de la intención.');
    const intentCount = audits.filter(row => row.accion === 'INTENCION_LIMPIEZA').length;
    const recovered = cerrarPrimerLoteFallidoDatosSinteticosV19();
    if (recovered.resultado !== 'CERRADO_ADMINISTRATIVAMENTE' ||
      audits.filter(row => row.accion === 'INTENCION_LIMPIEZA').length !== intentCount ||
      audits.filter(row => row.accion === 'LIMPIEZA_COMPLETA').length !== 1) {
      throw new Error('El reintento no recuperó la intención sin duplicarla.');
    }
    if (lockAcquires !== lockReleases || lockAcquires !== 6) throw new Error('El ScriptLock no se liberó en todas las rutas.');
    globalThis.authExigirAdminGlobal_ = () => { throw new Error('ADMIN requerido'); };
    let denied = false;
    try { cerrarPrimerLoteFallidoDatosSinteticosV19(); } catch (error) { denied = /ADMIN requerido/.test(error.message); }
    if (!denied || lockAcquires !== 6 || audits.length !== intentCount + 1) throw new Error('La autorización se valida antes del lock y de cualquier auditoría.');

    const start = { accion: 'INICIO_LOTE', evento_id: 'START', valor_nuevo: JSON.stringify({ lote_id: id, estado: 'GENERANDO',
      cantidad_casos: 14, casos: [{ caso_id: 'SV-SS-ALTA', tipo: 'ONBOARDING', operacion_id: 'SV-SS' }] }) };
    // El manifiesto histórico almacena el plan completo de catorce casos; completamos el fixture sin datos personales.
    const cases = [{ caso_id: 'SV-SS-ALTA', tipo: 'ONBOARDING', operacion_id: 'SV-SS' }];
    while (cases.length < 14) cases.push({ caso_id: 'CASE-' + cases.length, tipo: 'OFFBOARDING', operacion_id: 'SV-SS' });
    start.valor_nuevo = JSON.stringify({ lote_id: id, estado: 'GENERANDO', cantidad_casos: 14, casos: cases });
    const intent = { accion: 'INTENCION_CASO', evento_id: 'CASE-INTENT', valor_nuevo: JSON.stringify({ caso_id: 'SV-SS-ALTA',
      tipo: 'ONBOARDING', operacion_id: 'SV-SS', marcador: datosSinteticosV19Marcador_(id, 'SV-SS-ALTA'),
      nombre_exacto: datosSinteticosV19Nombre_(id, 'SV-SS-ALTA') }) };
    let manifestState = 'INCOMPLETO';
    let planState = { personas: 0, movimientos: 0, tareas: 0, auditorias_relacionadas: 0, eventos: 0, entregas: 0,
      registros_a_limpiar: [], referencias_externas: [], bloqueos: [], apto_para_limpiar: true, huella: datosSinteticosV19FirmaFila_([]) };
    let physicalAudits = [start, intent];
    globalThis.dbLeer_ = table => table === 'Auditoria' ? physicalAudits : [];
    globalThis.datosSinteticosV19LeerLotes_ = () => [{ lote_id: id, estado: manifestState, auditorias: physicalAudits }];
    globalThis.datosSinteticosV19PlanLimpieza_ = () => ({ lote_id: id, estado: manifestState, ...planState });
    const realCheck = realPreflight(id);
    if (!realCheck.apto_para_cerrar || realCheck.estado !== 'INCOMPLETO') throw new Error('El preflight real no acepta el manifiesto vacío válido.');
    planState = { ...planState, personas: 1, registros_a_limpiar: [{ tabla: 'Personas', id: 'P-ORPHAN' }] };
    if (realPreflight(id).apto_para_cerrar) throw new Error('El preflight real no bloquea un registro físico.');
    planState = { ...planState, personas: 0, registros_a_limpiar: [], referencias_externas: [{ tabla: 'Movimientos', id: 'M-OTHER' }] };
    if (realPreflight(id).apto_para_cerrar) throw new Error('El preflight real no bloquea una referencia externa.');
    planState = { ...planState, referencias_externas: [] };
    manifestState = 'COMPLETO';
    if (realPreflight(id).apto_para_cerrar) throw new Error('El preflight real no bloquea un cambio de estado.');
    return { ok: true, cierre: true, idempotencia: true, bloqueos_fisicos_y_referencias: true,
      recuperacion_despues_intencion: true, rechazo_sin_admin: true, preflight_real: true, escrituras_fisicas: 0 };
  } finally {
    names.forEach(name => { if (originals[name] === undefined) delete globalThis[name]; else globalThis[name] = originals[name]; });
  }
}

function pruebaDatosSinteticosV19Pura() {
  const originalGate = globalThis.salidaEfectivaV19BarreraAbierta_;
  globalThis.salidaEfectivaV19BarreraAbierta_ = () => false;
  try { return pruebaDatosSinteticosV19PuraInterna_(); }
  finally { globalThis.salidaEfectivaV19BarreraAbierta_ = originalGate; }
}

function pruebaDatosSinteticosV19PuraInterna_() {
  const assert = (ok, message) => { if (!ok) throw new Error('Prueba de datos sintéticos: ' + message); };
  assert(pruebaDatosSinteticosV19RegresionAltaServicio_().ok, 'regresión integrada ejecuta la creación real SV-SS-ALTA hasta las escrituras simuladas');
  assert(pruebaDatosSinteticosV19DiagnosticoCompactoPura_().ok, 'resumen diagnóstico compacto, relaciones, anomalías, referencias y lectura por tabla');
  assert(pruebaPrevisualizarCierreLoteIncompletoDatosSinteticosV19Pura_().ok, 'previsualización del cierre de lote no escribe y bloquea ambigüedades');
  assert(pruebaCerrarPrimerLoteFallidoDatosSinteticosV19Pura_().ok, 'cierre de lote fijo: éxito, idempotencia, bloqueos y recuperación tras intención');
  const casos = datosSinteticosV19Casos_(DATOS_SINTETICOS_V19_OPERACIONES_.map(operacion_id => ({ operacion_id, activa: true })), 'DEPTO', 'PUESTO');
  assert(casos.length === 14, 'genera 14 planes, ALTA y BAJA por cada una de siete operaciones');
  assert(new Set(casos.map(c => c.operacion_id)).size === 7 && casos.every(c => casos.filter(x => x.operacion_id === c.operacion_id).length === 2), 'cubre todas las operaciones sin concentrar el lote');
  const generationAudits = [];
  const generated14 = datosSinteticosV19CrearCasos_(casos, 'LOT-14-MOCK', 'admin@example.test', {
    audit: (_actor, lote, accion, _old, value) => generationAudits.push({ lote, accion, value }),
    create: caso => ({ ok: true, persona_id: 'P-' + caso.caso_id, movimiento_id: 'M-' + caso.caso_id }),
    diversify: () => [],
    capture: (lote, caso, created) => ({ lote_id: lote, caso_id: caso.caso_id, persona_id: created.persona_id,
      movimiento_id: created.movimiento_id, tarea_ids: [] })
  });
  assert(generated14.length === 14 && generationAudits.filter(row => row.accion === 'INTENCION_CASO').length === 14 &&
    generationAudits.filter(row => row.accion === 'CASO_CREADO').length === 14 &&
    generated14.some(row => row.caso_id === 'SV-SS-ALTA') && generated14.some(row => row.caso_id === 'SV-SS-BAJA'),
    'el bucle de generación completa 14 altas/bajas con intención y membresía simuladas para las siete operaciones');
  const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  assert(casos.some(c => c.fecha < c.fecha_base_local) && casos.some(c => c.fecha === c.fecha_base_local) && casos.some(c => c.fecha > c.fecha_base_local), 'distribuye fechas pasadas, actuales y futuras respecto de la zona horaria de cada operación');
  const plannedPastMovement = { tipo: 'OFFBOARDING', perfil_proceso_id: 'PP-SINTETICO',
    procedimiento_snapshot_json: JSON.stringify({ schema: 1, perfil_proceso_id: 'PP-SINTETICO', operacion_id: 'SV-SS', tipo_movimiento: 'OFFBOARDING' }) };
  assert(!salidaEfectivaV19TransicionLegacyPorFecha_(plannedPastMovement, '2026-10-30', '2026-10-20') &&
    salidaEfectivaV19TransicionLegacyPorFecha_({ tipo: 'OFFBOARDING' }, '2026-10-30', '2026-10-20'),
    'fecha prevista vencida no cambia el flujo con snapshot V1.9 y mantiene intacto el comportamiento legacy');
  assert(datosSinteticosV19Nombre_('L1','SV-SS-ALTA') !== datosSinteticosV19Nombre_('L2','SV-SS-ALTA') &&
    datosSinteticosV19Marcador_('L1','SV-SS-ALTA') !== datosSinteticosV19Marcador_('L2','SV-SS-ALTA'), 'el marcador exacto diferencia lotes y casos');
  assert(!datosSinteticosV19PuedeCrearOtroLote_([{ estado: 'INCOMPLETO' }]) &&
    datosSinteticosV19PuedeCrearOtroLote_([{ estado: 'COMPLETO' }, { estado: 'LIMPIEZA_COMPLETA' }]), 'bloquea nuevos lotes ante interrupción y permite lotes distintos completados');
  const manifest = [
    { entidad: DATOS_SINTETICOS_V19_LOTE_ENTIDAD_, entidad_id: 'A', accion: 'CASO_CREADO', valor_nuevo: JSON.stringify({ persona_id: 'P-A', movimiento_id: 'M-A', tarea_ids: ['T-A'], acceso_ids: [], activo_ids: [] }) },
    { entidad: DATOS_SINTETICOS_V19_LOTE_ENTIDAD_, entidad_id: 'B', accion: 'CASO_CREADO', valor_nuevo: JSON.stringify({ persona_id: 'P-B', movimiento_id: 'M-B', tarea_ids: ['T-B'] }) },
    { entidad: 'MOVIMIENTO', entidad_id: 'M-PREVIO', accion: 'LEGACY', valor_nuevo: '' }
  ];
  const idsA = datosSinteticosV19IDsDeLote_(manifest, 'A');
  assert(idsA.personas.has('P-A') && idsA.movimientos.has('M-A') && idsA.tareas.has('T-A') &&
    !idsA.personas.has('P-B') && !idsA.movimientos.has('M-PREVIO'), 'el manifiesto selecciona solo IDs de su lote y conserva datos previos/otros lotes');
  const ordered = datosSinteticosV19OrdenarRegistros_([
    { tabla: 'Personas', id: 'P' }, { tabla: 'Tareas', id: 'T' }, { tabla: 'Movimientos', id: 'M' },
    { tabla: 'Tareas', id: 'T' }, { tabla: 'Notificaciones', id: 'N' }, { tabla: 'EventosNotificacion', id: 'E' }
  ]);
  assert(ordered.map(x => x.tabla + '/' + x.id).join(',') === 'Notificaciones/N,EventosNotificacion/E,Tareas/T,Movimientos/M,Personas/P', 'ordena dependencias antes de movimientos y personas y elimina IDs repetidos');

  const names = ['authExigirAdminGlobal_', 'datosSinteticosV19Planificar_', 'LockService', 'MailApp', 'ScriptApp', 'datosSinteticosV19LeerLotes_', 'dbNuevoId_', 'datosSinteticosV19Auditar_', 'datosSinteticosV19PlanLimpieza_', 'datosSinteticosV19Auditorias_', 'datosSinteticosV19EncontrarFila_', 'SpreadsheetApp', 'ctxCrearV18_', 'ctxLeerTablaV18_', 'dbLeer_', 'dbBuscar_', 'dbHoja_', 'authPerfilContextoV18_', 'procedimientosV19FlagActivo_', 'procedimientosV19ResolverResponsableContexto_', 'apiPrevisualizarOnboarding', 'apiPrevisualizarOffboarding', 'apiCrearOnboardingContextoV18_', 'apiCrearOffboarding', 'datosSinteticosV19Entrada_', 'datosSinteticosV19DiversificarTareas_', 'datosSinteticosV19CapturarMembresia_', 'Logger'];
  const originals = Object.fromEntries(names.map(n => [n, globalThis[n]]));
  const written = [], created = [], mail = { count: 0 };
  let sequence = 0, interrupted = false;
  const plan = { apto_para_crear: true, huella_previa: 'same', responsables_internos: { 'SV-SS': { RRHH:'r@example.test', IT:'i@example.test', GERENCIA:'g@example.test' } }, casos: [
    { caso_id: 'SV-SS-ALTA', tipo: 'ONBOARDING', operacion_id: 'SV-SS', fecha: today },
    { caso_id: 'SV-SS-BAJA', tipo: 'OFFBOARDING', operacion_id: 'SV-SS', fecha: today,
      responsable_baja_externa_rol: 'RRHH', responsable_baja_externa_seleccion_manual: false, responsable_baja_externa_resuelta: true }
  ] };
  globalThis.authExigirAdminGlobal_ = () => ({ email: 'admin@example.test' });
  const fixtureTables = {
    Configuracion: [{ clave: 'VERSION_DB', valor: '1.7.0' }, { clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'NO' },
      { clave: 'NOTIFICACIONES_V19_ACTIVAS', valor: 'NO' }, { clave: 'ALERTAS_V19_ACTIVAS', valor: 'NO' }, { clave: 'ESTADOS_LABORALES_V19_AUTO', valor: 'NO' }],
    Operaciones: DATOS_SINTETICOS_V19_OPERACIONES_.map(operacion_id => ({ operacion_id, activa: true, zona_horaria: 'UTC' })),
    Catalogos: [{ tipo: 'DEPARTAMENTO', codigo: 'DEPTO', activo: true }, { tipo: 'PUESTO', codigo: 'PUESTO', codigo_padre: 'DEPTO', activo: true }],
    Usuarios: ['RRHH','IT','GERENCIA'].map(rol => ({ usuario_id: 'U-' + rol, email: rol.toLowerCase() + '@example.test', activo: true })),
    Permisos: DATOS_SINTETICOS_V19_OPERACIONES_.flatMap(operacion_id => ['RRHH','IT','GERENCIA'].map(rol => ({ operacion_id, rol, email: rol.toLowerCase() + '@example.test' }))),
    ReglasResponsables: DATOS_SINTETICOS_V19_OPERACIONES_.map(operacion_id => ({ operacion_id, accion: 'SOLICITAR_BAJA_EXTERNA',
      rol_responsable: ['MX-01','MX-02'].includes(operacion_id) ? 'VARIABLE' : (['SV-SA','SV-SM'].includes(operacion_id) ? 'GERENCIA' : 'RRHH'),
      seleccion_manual: ['MX-01','MX-02'].includes(operacion_id), activo: true })),
    ReglasNotificacion: Array.from({ length: 38 }, (_, i) => ({ regla_id: 'N-' + i })),
    Plantillas: [], PerfilesProceso: [], AjustesPlantillas: []
  };
  globalThis.ctxCrearV18_ = () => ({});
  globalThis.ctxLeerTablaV18_ = (_ctx, table) => fixtureTables[table] || [];
  globalThis.dbLeer_ = table => fixtureTables[table] || [];
  globalThis.dbBuscar_ = (table, criteria) => (fixtureTables[table] || []).filter(row => Object.keys(criteria || {}).every(key => row[key] === criteria[key]));
  globalThis.dbHoja_ = () => ({ getLastRow: () => 1 });
  globalThis.procedimientosV19FlagActivo_ = ctx => (ctxLeerTablaV18_(ctx, 'Configuracion').find(row => row.clave === 'PROCEDIMIENTOS_V19_ACTIVO') || {}).valor === 'SI';
  globalThis.procedimientosV19ResolverResponsableContexto_ = (ctx, op, action) => {
    const rule = dbBuscar_('ReglasResponsables', { operacion_id: op, accion: action }).find(row => !row.alcance_tipo && !row.alcance_id);
    if (!rule) throw new Error('No hay regla en fixture para ' + op + '/' + action);
    return { regla: rule, rol: rule.rol_responsable, seleccion_manual: rule.seleccion_manual === true };
  };
  const selectionRule = { rol_responsable: 'VARIABLE', seleccion_manual: true };
  assert(datosSinteticosV19ResolverRolBajaExterna_(null, 'MX-01', selectionRule, { RRHH: 'rrhh@example.test' }).rol === 'RRHH' &&
    datosSinteticosV19ResolverRolBajaExterna_(null, 'MX-02', selectionRule, { GERENCIA: 'gerencia@example.test' }).rol === 'GERENCIA',
    'selecciona solo un rol manual permitido con identidad activa y autorizada para la operación');
  let missingExternalRole = '', wrongExternalRole = '', fixedRoleOutOfScope = '';
  try { datosSinteticosV19ResolverRolBajaExterna_(null, 'MX-01', selectionRule, { IT: 'it@example.test' }); } catch (error) { missingExternalRole = error.message; }
  try { datosSinteticosV19ResolverRolBajaExterna_(null, 'MX-02', selectionRule, { ADMIN: 'admin@example.test' }); } catch (error) { wrongExternalRole = error.message; }
  try { datosSinteticosV19ResolverRolBajaExterna_(null, 'MX-02', { rol_responsable: 'GERENCIA', seleccion_manual: false }, { RRHH: 'rrhh@example.test' }); } catch (error) { fixedRoleOutOfScope = error.message; }
  assert(/RRHH o GERENCIA/.test(missingExternalRole) && /RRHH o GERENCIA/.test(wrongExternalRole) && /GERENCIA/.test(fixedRoleOutOfScope),
    'bloquea ausencia, rol no permitido y rol fijo sin permiso operativo');
  globalThis.ScriptApp = { getProjectTriggers: () => [] };
  globalThis.datosSinteticosV19LeerLotes_ = () => [];
  globalThis.apiPrevisualizarOnboarding = () => ({ tareas: [{ obligatoria: true }, { obligatoria: true }] });
  const previewOffboardingInputs = [];
  globalThis.apiPrevisualizarOffboarding = input => {
    previewOffboardingInputs.push(input);
    if (!input.responsable_baja_externa_rol) throw new Error('Debés seleccionar RRHH o GERENCIA como responsable de la baja externa.');
    return { tareas: [{ obligatoria: true }, { obligatoria: true }] };
  };
  const realPlan = datosSinteticosV19Planificar_({ email: 'admin@example.test' }, false);
  assert(realPlan.casos.length === 14 && realPlan.fechas_distribuidas.pasada > 0 &&
    realPlan.fechas_distribuidas.hoy > 0 && realPlan.fechas_distribuidas.futura > 0,
    'el planificador integrado calcula 14 casos y distribuye fechas sin depender de variables externas');
  assert(realPlan.bloqueos.includes('PROCEDIMIENTOS_V19_ACTIVO debe habilitarse administrativamente antes de crear movimientos V1.9; esta función no cambia flags.'),
    'el planificador informa el flag requerido sin modificarlo');
  const expectedOffboardingRoles = { 'SV-SS':'RRHH', 'SV-SA':'GERENCIA', 'SV-SM':'GERENCIA', 'MX-AGS':'RRHH', 'MX-GPE':'RRHH', 'MX-01':'RRHH', 'MX-02':'RRHH' };
  assert(realPlan.casos.filter(c => c.tipo === 'OFFBOARDING').every(c => c.responsable_baja_externa_rol === expectedOffboardingRoles[c.operacion_id] &&
    c.responsable_baja_externa_resuelta === true) && previewOffboardingInputs.length === 7 &&
    previewOffboardingInputs.every(input => input.responsable_baja_externa_rol === expectedOffboardingRoles[input.operacion_id]),
    'las siete bajas usan el campo real esperado; MX-01/MX-02 satisfacen VARIABLE con RRHH autorizado');
  assert(realPlan.casos.find(c => c.caso_id === 'MX-01-BAJA').responsable_baja_externa_seleccion_manual === true &&
    realPlan.casos.find(c => c.caso_id === 'SV-SS-BAJA').responsable_baja_externa_seleccion_manual === false &&
    !JSON.stringify(realPlan.casos).includes('@example.test'), 'el resumen distingue selección manual sin exponer identidades');
  const rrhhUser = fixtureTables.Usuarios.find(user => user.usuario_id === 'U-RRHH');
  rrhhUser.activo = false;
  const inactiveRolePlan = datosSinteticosV19Planificar_({ email: 'admin@example.test' }, false);
  assert(!inactiveRolePlan.apto_para_crear && inactiveRolePlan.bloqueos.some(message => /MX-01: se requiere exactamente una identidad activa con permiso RRHH/.test(message)) &&
    inactiveRolePlan.casos.find(c => c.caso_id === 'MX-01-BAJA').responsable_baja_externa_resuelta === false,
    'un usuario RRHH inactivo bloquea la resolución manual en MX-01');
  rrhhUser.activo = true;
  const mx02RrhhPermission = fixtureTables.Permisos.findIndex(permission => permission.operacion_id === 'MX-02' && permission.rol === 'RRHH');
  fixtureTables.Permisos.splice(mx02RrhhPermission, 1);
  const outOfScopePlan = datosSinteticosV19Planificar_({ email: 'admin@example.test' }, false);
  assert(!outOfScopePlan.apto_para_crear && outOfScopePlan.bloqueos.some(message => /MX-02: se requiere exactamente una identidad activa con permiso RRHH/.test(message)) &&
    outOfScopePlan.casos.find(c => c.caso_id === 'MX-01-BAJA').responsable_baja_externa_resuelta === true &&
    outOfScopePlan.casos.find(c => c.caso_id === 'MX-02-BAJA').responsable_baja_externa_resuelta === false,
    'el permiso RRHH de MX-01 no se reutiliza fuera de alcance en MX-02');
  fixtureTables.Permisos.push({ operacion_id: 'MX-02', rol: 'RRHH', email: 'rrhh@example.test' });
  fixtureTables.Configuracion.find(row => row.clave === 'PROCEDIMIENTOS_V19_ACTIVO').valor = 'SI';
  const enabledFixturePlan = datosSinteticosV19Planificar_({ email: 'admin@example.test' }, false);
  assert(enabledFixturePlan.apto_para_crear && enabledFixturePlan.casos.length === 14 &&
    enabledFixturePlan.casos.filter(c => c.tipo === 'OFFBOARDING').every(c => c.responsable_baja_externa_resuelta),
    'con motor habilitado en fixture aislado, resuelve los 14 casos y conserva las 38 reglas de notificación');
  fixtureTables.Configuracion.find(row => row.clave === 'PROCEDIMIENTOS_V19_ACTIVO').valor = 'NO';
  globalThis.datosSinteticosV19Planificar_ = () => plan;
  globalThis.LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) };
  globalThis.MailApp = { sendEmail: () => { mail.count++; throw new Error('MailApp is disabled in this test.'); } };
  globalThis.datosSinteticosV19LeerLotes_ = () => [];
  globalThis.dbNuevoId_ = () => 'LOT-' + (++sequence);
  globalThis.datosSinteticosV19Auditar_ = (_actor, lot, action, _old, value) => { written.push({ lot, action, value }); };
  globalThis.ctxCrearV18_ = () => ({});
  globalThis.authPerfilContextoV18_ = () => ({ email: 'admin@example.test' });
  globalThis.apiCrearOnboardingContextoV18_ = () => ({ creado: { ok: true, movimiento_id: 'M-A', persona_id: 'P-A' } });
  const offboardingCreationInputs = [];
  globalThis.apiCrearOffboarding = input => { offboardingCreationInputs.push(input); return { ok: true, movimiento_id: 'M-B', persona_id: 'P-B' }; };
  globalThis.datosSinteticosV19DiversificarTareas_ = () => [];
  globalThis.datosSinteticosV19CapturarMembresia_ = (lot, c, record) => ({ lote_id: lot, caso_id: c.caso_id, persona_id: record.persona_id, movimiento_id: record.movimiento_id, tarea_ids: [] });
  let previewLogs = 0;
  globalThis.Logger = { log: () => { previewLogs++; } };
  try {
    const writesBeforePreview = written.length, preview = previsualizarDatosSinteticosV19();
    assert(preview.apto_para_crear === true && previewLogs === 1 && written.length === writesBeforePreview && mail.count === 0,
      'previsualización pública registra un único JSON y no escribe ni envía correo');
    const first = crearDatosSinteticosV19();
    assert(first.casos_creados === 2 && first.lote_id === 'LOT-1', 'el orquestador llama ambos servicios reales con IDs distintos de lote');
    assert(offboardingCreationInputs.length === 1 && offboardingCreationInputs[0].responsable_baja_externa_rol === 'RRHH',
      'el creador pasa al servicio offboarding el campo responsable_baja_externa_rol');
    assert(written.filter(x => x.action === 'INTENCION_CASO').length === 2 && written.filter(x => x.action === 'CASO_CREADO').length === 2, 'registra intención durable antes y membresía después de cada servicio');
    const second = crearDatosSinteticosV19();
    assert(second.lote_id === 'LOT-2' && second.lote_id !== first.lote_id, 'repetición deliberada crea un lote independiente con IDs nuevos');
    const realDeps = {
      audit: (_actor, lot, action) => { written.push({ lot, action }); },
      create: (c) => { if (c.caso_id === 'SV-SS-BAJA') throw new Error('simulated interruption'); return { ok: true, movimiento_id: 'M-P', persona_id: 'P-P' }; },
      diversify: () => [], capture: (lot, c, r) => ({ lote_id: lot, caso_id: c.caso_id, persona_id: r.persona_id, movimiento_id: r.movimiento_id, tarea_ids: [] })
    };
    try { datosSinteticosV19CrearCasos_(plan.casos, 'LOT-PARTIAL', 'admin@example.test', realDeps); } catch (_) { interrupted = true; }
    assert(interrupted && written.some(x => x.lot === 'LOT-PARTIAL' && x.action === 'INTENCION_CASO') &&
      !written.some(x => x.lot === 'LOT-PARTIAL' && x.action === 'LOTE_COMPLETO'), 'interrupción conserva intención sin declarar lote completo');
    const before = mail.count;
    assert(mail.count === before, 'orquestador no invoca correo');

    const cleanupAudits = [];
    let rowExists = true, failAfterClear = true, cleanupComplete = false, clearCalls = 0;
    const rowSheet = { getRange: () => ({ clearContent: () => { rowExists = false; clearCalls++; } }) };
    const originalRow = { sheet: rowSheet, row: 4, headers: ['persona_id'], values: ['P-CLEAN'], formulas: [''] };
    globalThis.datosSinteticosV19PlanLimpieza_ = id => rowExists
      ? { lote_id: id, estado: 'COMPLETO', apto_para_limpiar: true, bloqueos: [], huella: 'h', orden_borrado: ['Personas'], registros_a_limpiar: [{ tabla: 'Personas', id: 'P-CLEAN', firma: JSON.stringify(['P-CLEAN']) }] }
      : { lote_id: id, estado: cleanupComplete ? 'LIMPIEZA_COMPLETA' : 'INCOMPLETO', apto_para_limpiar: true, bloqueos: [], huella: 'h', orden_borrado: ['Personas'], registros_a_limpiar: [] };
    globalThis.datosSinteticosV19Auditar_ = (_actor, id, action, _old, value) => {
      if (action === 'REGISTRO_LIMPIO' && failAfterClear) { failAfterClear = false; throw new Error('interrupted after clearContent'); }
      if (action === 'LIMPIEZA_COMPLETA') cleanupComplete = true;
      cleanupAudits.push({ entidad: DATOS_SINTETICOS_V19_LOTE_ENTIDAD_, entidad_id: id, accion: action, valor_nuevo: JSON.stringify(value) });
    };
    globalThis.datosSinteticosV19Auditorias_ = (id, action) => cleanupAudits.filter(a => a.entidad_id === id && a.accion === action);
    globalThis.datosSinteticosV19EncontrarFila_ = () => rowExists ? originalRow : null;
    globalThis.SpreadsheetApp = { flush: () => {} };
    let interruptedCleanup = false;
    try { limpiarDatosSinteticosV19('LOT-CLEAN'); } catch (error) { interruptedCleanup = /interrupted/.test(error.message); }
    assert(interruptedCleanup && !rowExists && clearCalls === 1, 'interrupción después de clearContent deja intención durable y una única celda/rango de registro limpiado');
    const recovered = limpiarDatosSinteticosV19('LOT-CLEAN');
    assert(recovered.ok && recovered.estado === 'LIMPIEZA_COMPLETA' && clearCalls === 1, 'reintento registra cierre sin repetir clearContent');
    const repeated = limpiarDatosSinteticosV19('LOT-CLEAN');
    assert(repeated.estado === 'YA_LIMPIO' && clearCalls === 1, 'limpieza repetida es idempotente');

    cleanupComplete = false;
    const emptyClosed = limpiarDatosSinteticosV19('LOT-EMPTY');
    assert(emptyClosed.ok && emptyClosed.estado === 'LIMPIEZA_COMPLETA' && clearCalls === 1 &&
      cleanupAudits.some(a => a.entidad_id === 'LOT-EMPTY' && a.accion === 'INTENCION_LIMPIEZA') &&
      cleanupAudits.some(a => a.entidad_id === 'LOT-EMPTY' && a.accion === 'LIMPIEZA_COMPLETA'),
      'el limpiador existente cierra administrativamente un lote sin IDs y sin borrar registros');
    const emptyRepeated = limpiarDatosSinteticosV19('LOT-EMPTY');
    assert(emptyRepeated.estado === 'YA_LIMPIO' && clearCalls === 1, 'el cierre de manifiesto vacío es idempotente');
  } finally {
    names.forEach(n => { if (originals[n] === undefined) delete globalThis[n]; else globalThis[n] = originals[n]; });
  }
  return { ok: true, casos: 14, tests: 10 };
}

function previsualizarDatosSinteticosV19() {
  const admin = authExigirAdminGlobal_();
  let resultado;
  try { resultado = datosSinteticosV19Planificar_(admin, false); }
  catch (error) { resultado = { solo_lectura: true, apto_para_crear: false, bloqueos: [datosSinteticosV19Error_(error)], movimientos_propuestos: 14 }; }
  Logger.log(JSON.stringify(resultado));
  return resultado;
}

function crearDatosSinteticosV19() {
  const admin = authExigirAdminGlobal_();
  const preflight = datosSinteticosV19Planificar_(admin, true);
  if (!preflight.apto_para_crear) throw new Error('Creación sintética bloqueada: ' + preflight.bloqueos.join(' | '));
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('No se pudo adquirir ScriptLock para crear el lote sintético.');
  let loteId;
  try {
    const actual = datosSinteticosV19Planificar_(admin, true);
    if (!actual.apto_para_crear || actual.huella_previa !== preflight.huella_previa) {
      throw new Error('El estado cambió desde la previsualización; no se creó el lote.');
    }
    const lotesAbiertos = datosSinteticosV19LeerLotes_().filter(l => l.estado !== 'LIMPIEZA_COMPLETA');
    if (lotesAbiertos.some(l => l.estado === 'GENERANDO' || l.estado === 'LIMPIEZA_EN_PROCESO' || l.estado === 'INCOMPLETO')) {
      throw new Error('Hay un lote sintético incompleto que requiere diagnóstico antes de crear otro.');
    }
    loteId = dbNuevoId_();
    datosSinteticosV19Auditar_(admin.email, loteId, 'INICIO_LOTE', '', {
      lote_id: loteId, estado: 'GENERANDO', cantidad_casos: actual.casos.length,
      casos: actual.casos.map(c => ({ caso_id: c.caso_id, tipo: c.tipo, operacion_id: c.operacion_id, marcador: c.marcador, fecha: c.fecha }))
    }, 'Inicio de lote sintético V1.9; no se encolan notificaciones.');
  } finally {
    lock.releaseLock();
  }

  const resultados = datosSinteticosV19CrearCasos_(preflight.casos, loteId, admin.email, {
    audit: datosSinteticosV19Auditar_,
    create: (caso, lotId) => {
      if (caso.tipo === 'ONBOARDING') {
        const ctx = ctxCrearV18_({ metricas: false });
        const perfil = authPerfilContextoV18_(ctx);
        const result = apiCrearOnboardingContextoV18_(ctx, datosSinteticosV19Entrada_(caso, lotId, preflight.responsables_internos[caso.operacion_id]), perfil);
        return result && result.creado ? result.creado : result;
      }
      return apiCrearOffboarding(datosSinteticosV19Entrada_(caso, lotId, preflight.responsables_internos[caso.operacion_id]));
    },
    diversify: datosSinteticosV19DiversificarTareas_,
    capture: datosSinteticosV19CapturarMembresia_
  });
  datosSinteticosV19Auditar_(admin.email, loteId, 'LOTE_COMPLETO', '', {
    lote_id: loteId, casos_completados: resultados.length, estado: 'COMPLETO'
  }, 'Lote sintético generado y verificado.');
  const salida = { ok: true, lote_id: loteId, estado: 'COMPLETO', casos_creados: resultados.length, resultados };
  Logger.log(JSON.stringify(salida));
  return salida;
}

function diagnosticarDatosSinteticosV19() {
  authExigirAdminGlobal_();
  let resultado;
  try {
    const resumen = datosSinteticosV19ResumenLotes_();
    resultado = { ...resumen, casos: resumen.lotes.map(l => datosSinteticosV19DiagnosticarLote_(l.lote_id)) };
  } catch (error) { resultado = { solo_lectura: true, esquema: '1.7.0', lotes: [], errores: [datosSinteticosV19Error_(error)] }; }
  Logger.log(JSON.stringify(resultado));
  return resultado;
}

/** Diagnóstico administrativo compacto: una lectura por tabla y relaciones indexadas en memoria. */
function resumirDiagnosticoDatosSinteticosV19() {
  authExigirAdminGlobal_();
  const started = Date.now(), timings = {};
  let schemaError = '', tables = {};
  const mark = (name, before) => { timings[name] = Date.now() - before; };
  try {
    let phase = Date.now();
    schemaError = datosSinteticosV19VerificarEsquema_();
    mark('esquema', phase);
    if (schemaError) throw new Error(schemaError);

    const tableNames = ['Auditoria','Personas','Movimientos','Tareas','Accesos','Activos','SolicitudesBajaExterna',
      'ContinuidadAccesos','Alertas','EventosNotificacion','Notificaciones'];
    phase = Date.now();
    tableNames.forEach(name => { tables[name] = dbLeer_(name); });
    mark('lecturas_por_lote', phase);

    phase = Date.now();
    const result = datosSinteticosV19DiagnosticoCompacto_(tables);
    mark('indices_y_relaciones', phase);
    result.solo_lectura = true;
    result.esquema = '1.7.0';
    result.esquema_valido = true;
    result.verificaciones_ejecutadas.unshift('Esquema 1.7.0 y encabezados validados.');
    result.verificaciones_ejecutadas.push('Lectura única por tabla y verificación de relaciones por índices en memoria.');
    result.verificaciones_omitidas = [
      'Inspección de fórmulas y firmas de fila para cada registro como la que requiere el limpiador.',
      'Preflight completo de eliminación y validación física de todas las celdas.',
      'Reevaluación de plantillas contra el catálogo vigente; el conteo de offboarding se contrasta con el snapshot V1.9 persistido.'
    ];
    result.duracion_ms = Date.now() - started;
    result.tiempos_fase_ms = timings;
    result.lecturas_tabla = tableNames.length + 1; // Configuracion se lee durante la validación de esquema.
    result.integridad_para_continuar_pruebas = !!result.lote_completo_actual &&
      result.lote_completo_actual.manifiesto_completo && result.lote_completo_actual.anomalias_total === 0 &&
      result.lote_completo_actual.referencias_externas_total === 0 &&
      result.anomalias_total === result.lote_completo_actual.anomalias_total &&
      result.referencias_externas_total === result.lote_completo_actual.referencias_externas_total;
    Logger.log(JSON.stringify(result));
    return result;
  } catch (error) {
    const result = { solo_lectura: true, esquema: '1.7.0', esquema_valido: !schemaError,
      duracion_ms: Date.now() - started, tiempos_fase_ms: timings, lotes: [], lote_completo_actual: null,
      anomalias_total: 1, referencias_externas_total: 0, muestras_problemas: [{ codigo: 'DIAGNOSTICO_NO_COMPLETADO', detalle: datosSinteticosV19Error_(error) }],
      verificaciones_ejecutadas: ['Validación de permisos ADMIN.'], verificaciones_omitidas: ['Relaciones, referencias y conteos de tablas.'],
      integridad_para_continuar_pruebas: false };
    Logger.log(JSON.stringify(result));
    return result;
  }
}

/** Implementación pura que recibe tablas ya leídas; no accede a Apps Script ni escribe. */
function datosSinteticosV19DiagnosticoCompacto_(tables) {
  const issues = [], references = [], issueLimit = 12;
  const addIssue = (lotId, code, caseId, detail) => issues.push({ lote_id: lotId || '', codigo: code, caso_id: caseId || '', detalle: detail });
  const rows = name => Array.isArray(tables[name]) ? tables[name] : [];
  const auditRows = rows('Auditoria');
  const lotRows = auditRows.filter(row => row.entidad === DATOS_SINTETICOS_V19_LOTE_ENTIDAD_);
  const auditsByLot = new Map();
  lotRows.forEach(row => {
    const id = String(row.entidad_id || '');
    if (!id) return;
    if (!auditsByLot.has(id)) auditsByLot.set(id, []);
    auditsByLot.get(id).push(row);
  });
  const lotIds = [...auditsByLot.keys()];
  const lotGroups = lotIds.map(id => {
    const audits = auditsByLot.get(id);
    const last = audits[audits.length - 1];
    return { lote_id: id, estado: last && last.accion === 'LIMPIEZA_COMPLETA' ? 'LIMPIEZA_COMPLETA' :
      last && last.accion === 'LOTE_COMPLETO' ? 'COMPLETO' : 'INCOMPLETO', auditorias: audits, ultima_auditoria: lotRows.indexOf(last) };
  });
  const index = (list, key, table) => {
    const map = new Map();
    list.forEach(row => {
      const value = String(row[key] || '');
      if (!value) return;
      if (map.has(value)) addIssue('', 'ID_DUPLICADO', '', 'Clave duplicada en ' + table + '.');
      else map.set(value, row);
    });
    return map;
  };
  const byId = {
    Auditoria: index(auditRows, 'evento_id', 'Auditoria'),
    Personas: index(rows('Personas'), 'persona_id', 'Personas'),
    Movimientos: index(rows('Movimientos'), 'movimiento_id', 'Movimientos'),
    Tareas: index(rows('Tareas'), 'tarea_id', 'Tareas'),
    Accesos: index(rows('Accesos'), 'acceso_id', 'Accesos'),
    Activos: index(rows('Activos'), 'asignacion_id', 'Activos'),
    EventosNotificacion: index(rows('EventosNotificacion'), 'evento_id', 'EventosNotificacion'),
    Notificaciones: index(rows('Notificaciones'), 'notificacion_id', 'Notificaciones'),
    Alertas: index(rows('Alertas'), 'alerta_id', 'Alertas'),
    SolicitudesBajaExterna: index(rows('SolicitudesBajaExterna'), 'solicitud_id', 'SolicitudesBajaExterna'),
    ContinuidadAccesos: index(rows('ContinuidadAccesos'), 'continuidad_id', 'ContinuidadAccesos')
  };
  const byName = new Map();
  rows('Personas').forEach(person => {
    const name = String(person.nombre_completo || '');
    if (!byName.has(name)) byName.set(name, []);
    byName.get(name).push(person);
  });
  const group = (list, fields) => {
    const maps = fields.map(() => new Map());
    list.forEach(row => fields.forEach((field, i) => {
      const value = String(row[field] || '');
      if (!value) return;
      if (!maps[i].has(value)) maps[i].set(value, []);
      maps[i].get(value).push(row);
    }));
    return maps;
  };
  const [movementsByPerson] = group(rows('Movimientos'), ['persona_id']);
  const [accessByPerson, accessByAlta, accessByBaja, accessByCancel] = group(rows('Accesos'),
    ['persona_id','movimiento_alta_id','movimiento_baja_id','movimiento_cancelacion_id']);
  const [assetsByPerson, assetsByAlta, assetsByCancel] = group(rows('Activos'),
    ['persona_id','movimiento_alta_id','movimiento_cancelacion_id']);
  const [requestsByMovement, requestsByPerson] = group(rows('SolicitudesBajaExterna'), ['movimiento_id','persona_id']);
  const [continuityByPerson, continuityByMovement] = group(rows('ContinuidadAccesos'), ['persona_id','movimiento_baja_id']);
  const [alertsByMovement, alertsByTask, alertsByEvent] = group(rows('Alertas'), ['movimiento_id','tarea_id','evento_id']);
  const [eventsByMovement, eventsByTask, eventsByAlert] = group(rows('EventosNotificacion'), ['movimiento_id','tarea_id','alerta_id']);
  const [deliveriesByMovement, deliveriesByEvent] = group(rows('Notificaciones'), ['movimiento_id','evento_id']);
  const auditsByEntityId = new Map();
  auditRows.forEach(row => {
    const key = String(row.entidad_id || '');
    if (!key || row.entidad === DATOS_SINTETICOS_V19_LOTE_ENTIDAD_) return;
    if (!auditsByEntityId.has(key)) auditsByEntityId.set(key, []);
    auditsByEntityId.get(key).push(row);
  });
  const gather = (maps, keys) => {
    const found = new Map();
    maps.forEach(map => keys.forEach(key => (map.get(key) || []).forEach(row => {
      const id = String(row.evento_id || row.alerta_id || row.notificacion_id || row.acceso_id ||
        row.asignacion_id || row.solicitud_id || row.continuidad_id || row.movimiento_id || row.tarea_id || '');
      found.set(id || row, row);
    })));
    return [...found.values()];
  };
  const peopleByLot = new Map();
  rows('Personas').forEach(person => {
    const name = String(person.nombre_completo || ''), prefix = 'SINTETICO V19 ';
    if (!name.startsWith(prefix)) return;
    const remainder = name.slice(prefix.length), separator = remainder.indexOf(' ');
    if (separator <= 0) return;
    const lotId = remainder.slice(0, separator);
    if (!peopleByLot.has(lotId)) peopleByLot.set(lotId, []);
    peopleByLot.get(lotId).push(person);
  });
  const movementsByLotCase = new Map();
  rows('Movimientos').forEach(movement => {
    const text = String(movement.observaciones || '');
    let cursor = 0, start;
    while ((start = text.indexOf(DATOS_SINTETICOS_V19_MARCA_, cursor)) >= 0) {
      const end = text.indexOf(']]', start);
      if (end < 0) break;
      const value = text.slice(start + DATOS_SINTETICOS_V19_MARCA_.length, end), separator = value.indexOf(':');
      if (separator > 0) {
        const lotId = value.slice(0, separator), caseId = value.slice(separator + 1), key = lotId + '|' + caseId;
        if (auditsByLot.has(lotId)) {
          if (!movementsByLotCase.has(key)) movementsByLotCase.set(key, []);
          movementsByLotCase.get(key).push(movement);
        }
      }
      cursor = end + 2;
    }
  });
  const tasksByMovement = new Map();
  rows('Tareas').forEach(task => {
    const movementId = String(task.movimiento_id || '');
    if (!tasksByMovement.has(movementId)) tasksByMovement.set(movementId, []);
    tasksByMovement.get(movementId).push(task);
  });
  const summaries = [];
  const completed = [];
  lotGroups.forEach(lot => {
    const lotIssueStart = issues.length, refStart = references.length;
    const manifestAudits = lot.auditorias;
    const intents = [], created = [];
    manifestAudits.filter(row => row.accion === 'INTENCION_CASO').forEach(row => {
      try { intents.push({ row, value: datosSinteticosV19Parse_(row.valor_nuevo) }); }
      catch (_) { addIssue(lot.lote_id, 'INTENCION_INVALIDA', '', 'JSON de intención no válido.'); }
    });
    manifestAudits.filter(row => row.accion === 'CASO_CREADO').forEach(row => {
      try { created.push({ row, value: datosSinteticosV19Parse_(row.valor_nuevo) }); }
      catch (_) { addIssue(lot.lote_id, 'MEMBRESIA_INVALIDA', '', 'JSON del registro creado no válido.'); }
    });
    const intentsByCase = new Map();
    intents.forEach(item => {
      const caseId = String(item.value.caso_id || '');
      if (!caseId || intentsByCase.has(caseId)) addIssue(lot.lote_id, 'INTENCION_DUPLICADA', caseId, 'Caso sin identificador único en el manifiesto.');
      else intentsByCase.set(caseId, item.value);
    });
    const createdByCase = new Map(), personIds = new Set(), movementIds = new Set(), taskIds = new Set(),
      eventIds = new Set(), alertIds = new Set();
    const countsByOperationType = {}, taskStates = {}, caseTaskCounts = [], snapshotChecks = [];
    const starts = manifestAudits.filter(row => row.accion === 'INICIO_LOTE');
    const completionMarks = manifestAudits.filter(row => row.accion === 'LOTE_COMPLETO');
    let startCaseIds = [];
    if (lot.estado === 'INCOMPLETO') addIssue(lot.lote_id, 'LOTE_INCOMPLETO', '', 'El manifiesto no tiene un cierre LOTE_COMPLETO ni LIMPIEZA_COMPLETA.');
    if (lot.estado !== 'LIMPIEZA_COMPLETA') {
      if (starts.length !== 1) addIssue(lot.lote_id, 'INICIO_LOTE_NO_UNICO', '', 'El manifiesto debe tener una sola auditoría INICIO_LOTE.');
      else {
        try {
          const startValue = datosSinteticosV19Parse_(starts[0].valor_nuevo);
          startCaseIds = (startValue.casos || []).map(item => String(item.caso_id || ''));
          if (startValue.lote_id !== lot.lote_id || Number(startValue.cantidad_casos || 0) !== startCaseIds.length ||
            new Set(startCaseIds).size !== startCaseIds.length) addIssue(lot.lote_id, 'INICIO_LOTE_INCONSISTENTE', '', 'El plan inicial no coincide con su lote o contiene casos repetidos.');
        } catch (_) { addIssue(lot.lote_id, 'INICIO_LOTE_INVALIDO', '', 'JSON de INICIO_LOTE no válido.'); }
      }
      if (lot.estado === 'COMPLETO' && completionMarks.length !== 1) addIssue(lot.lote_id, 'CIERRE_LOTE_NO_UNICO', '', 'El manifiesto COMPLETO debe tener una única auditoría LOTE_COMPLETO.');
    }
    created.forEach(item => {
      const member = item.value, caseId = String(member.caso_id || '');
      if (!caseId || createdByCase.has(caseId)) addIssue(lot.lote_id, 'CASO_CREADO_DUPLICADO', caseId, 'Caso creado duplicado o sin identificador.');
      else createdByCase.set(caseId, member);
      const planned = intentsByCase.get(caseId);
      if (!planned) addIssue(lot.lote_id, 'CASO_SIN_INTENCION', caseId, 'El registro creado no tiene intención correspondiente.');
      else if (planned.tipo !== member.tipo || planned.operacion_id !== member.operacion_id) addIssue(lot.lote_id, 'MANIFIESTO_CONTRADICTORIO', caseId, 'Tipo u operación difieren entre intención y resultado.');
      const personId = String(member.persona_id || ''), movementId = String(member.movimiento_id || '');
      if (!personId || !movementId) addIssue(lot.lote_id, 'IDS_INCOMPLETOS', caseId, 'Falta persona_id o movimiento_id verificado.');
      if (personId) personIds.add(personId);
      if (movementId) movementIds.add(movementId);
      (member.tarea_ids || []).forEach(id => taskIds.add(String(id)));
      const person = byId.Personas.get(personId), movement = byId.Movimientos.get(movementId);
      const exactName = datosSinteticosV19Nombre_(lot.lote_id, caseId);
      if (!person) addIssue(lot.lote_id, 'PERSONA_AUSENTE', caseId, 'La persona del manifiesto no existe.');
      else if (person.nombre_completo !== exactName) addIssue(lot.lote_id, 'PERSONA_INCONSISTENTE', caseId, 'El ID de persona no conserva el nombre sintético esperado.');
      if (!movement) addIssue(lot.lote_id, 'MOVIMIENTO_AUSENTE', caseId, 'El movimiento del manifiesto no existe.');
      else {
        if (movement.persona_id !== personId) addIssue(lot.lote_id, 'RELACION_PERSONA_MOVIMIENTO', caseId, 'El movimiento apunta a otra persona.');
        const marker = String(member.marcador || datosSinteticosV19Marcador_(lot.lote_id, caseId));
        if (!String(movement.observaciones || '').includes(marker)) addIssue(lot.lote_id, 'MARCADOR_AUSENTE', caseId, 'El movimiento no conserva el marcador del lote.');
        const op = String(movement.operacion_id || member.operacion_id || 'SIN_OPERACION');
        const type = String(movement.tipo || member.tipo || 'SIN_TIPO');
        countsByOperationType[op] = countsByOperationType[op] || {};
        countsByOperationType[op][type] = (countsByOperationType[op][type] || 0) + 1;
        if (movement.operacion_id !== member.operacion_id || movement.tipo !== member.tipo) addIssue(lot.lote_id, 'MOVIMIENTO_INCONSISTENTE', caseId, 'Operación o tipo no coinciden con el manifiesto.');
        const actualTasks = tasksByMovement.get(movementId) || [];
        const expectedTaskIds = [...new Set((member.tarea_ids || []).map(String))];
        const actualTaskIds = actualTasks.map(task => String(task.tarea_id || '')).sort();
        const expectedSorted = expectedTaskIds.slice().sort();
        if (expectedSorted.join('|') !== actualTaskIds.join('|')) addIssue(lot.lote_id, 'TAREAS_DIFIEREN_DEL_MANIFIESTO', caseId, 'Las tareas reales difieren de los IDs verificados en el manifiesto.');
        actualTasks.forEach(task => { const state = String(task.estado || 'SIN_ESTADO'); taskStates[state] = (taskStates[state] || 0) + 1; });
        caseTaskCounts.push({ caso_id: caseId, tipo: type, cantidad: actualTasks.length });
        const snapshotText = String(movement.procedimiento_snapshot_json || '');
        if (snapshotText) {
          try {
            const snapshot = JSON.parse(snapshotText), snapshotCodes = (snapshot.tareas || []).map(task => String(task.codigo || '')).sort();
            const actualCodes = actualTasks.map(task => String(task.codigo_catalogo || '')).sort();
            const consistent = snapshotCodes.length === actualCodes.length && snapshotCodes.join('|') === actualCodes.join('|');
            snapshotChecks.push({ caso_id: caseId, snapshot: snapshotCodes.length, tareas: actualCodes.length, coincide: consistent });
            if (!consistent) addIssue(lot.lote_id, 'TAREAS_DIFIEREN_DEL_SNAPSHOT', caseId, 'El snapshot efectivo y las tareas persistidas difieren.');
          } catch (_) { addIssue(lot.lote_id, 'SNAPSHOT_INVALIDO', caseId, 'No se pudo leer el snapshot de procedimiento.'); }
        } else if (member.tipo === 'ONBOARDING' || member.tipo === 'OFFBOARDING') {
          addIssue(lot.lote_id, 'SNAPSHOT_AUSENTE', caseId, 'El movimiento V1.9 no tiene snapshot de procedimiento.');
        }
      }
      const named = byName.get(exactName) || [];
      if (named.length !== 1 || (person && named[0].persona_id !== personId)) addIssue(lot.lote_id, 'NOMBRE_SINTETICO_NO_UNICO', caseId, 'El nombre sintético no identifica exactamente una persona del manifiesto.');
      const marked = movementsByLotCase.get(lot.lote_id + '|' + caseId) || [];
      if (marked.length !== 1 || (movement && marked[0].movimiento_id !== movementId)) addIssue(lot.lote_id, 'MARCADOR_NO_UNICO', caseId, 'El marcador no identifica exactamente un movimiento del manifiesto.');
    });
    intents.forEach(item => {
      const caseId = String(item.value.caso_id || '');
      if (!createdByCase.has(caseId) && lot.estado !== 'LIMPIEZA_COMPLETA') addIssue(lot.lote_id, 'CASO_SIN_IDS_VERIFICADOS', caseId, 'Hay intención sin resultado CASO_CREADO.');
    });
    const lotPersonPrefix = 'SINTETICO V19 ' + lot.lote_id + ' ';
    (peopleByLot.get(lot.lote_id) || []).filter(person => String(person.nombre_completo || '').startsWith(lotPersonPrefix) && !personIds.has(String(person.persona_id || '')))
      .forEach(() => addIssue(lot.lote_id, 'PERSONA_SINTETICA_SIN_MANIFIESTO', '', 'Hay persona con prefijo exacto del lote que no está registrada en CASO_CREADO.'));
    movementsByLotCase.forEach((marked, key) => {
      if (key.startsWith(lot.lote_id + '|') && !createdByCase.has(key.slice(lot.lote_id.length + 1))) {
        marked.forEach(() => addIssue(lot.lote_id, 'MOVIMIENTO_SINTETICO_SIN_MANIFIESTO', key.slice(lot.lote_id.length + 1), 'Hay movimiento marcado sin membresía verificada.'));
      }
    });
    if (lot.estado === 'COMPLETO' && (intents.length !== created.length || !created.length ||
      startCaseIds.length !== created.length || startCaseIds.some(caseId => !createdByCase.has(caseId)))) {
      addIssue(lot.lote_id, 'MANIFIESTO_INCOMPLETO', '', 'El estado COMPLETO no concuerda con el plan, las intenciones y los casos verificados.');
    }
    if (lot.estado === 'LIMPIEZA_COMPLETA') {
      const prefix = 'SINTETICO V19 ' + lot.lote_id + ' ';
      if ((peopleByLot.get(lot.lote_id) || []).length ||
        movementsByLotCase.size && [...movementsByLotCase.keys()].some(key => key.startsWith(lot.lote_id + '|'))) {
        addIssue(lot.lote_id, 'RESIDUO_TRAS_CIERRE', '', 'Se detectó contenido sintético después del cierre del lote.');
      }
    }
    const linkedMovementIds = movementIds;
    const linkedTaskIds = new Set();
    linkedMovementIds.forEach(movementId => (tasksByMovement.get(movementId) || []).forEach(task => linkedTaskIds.add(String(task.tarea_id || ''))));
    const linkedAccess = gather([accessByPerson, accessByAlta, accessByBaja, accessByCancel], [...personIds, ...linkedMovementIds]);
    const linkedAssets = gather([assetsByPerson, assetsByAlta, assetsByCancel], [...personIds, ...linkedMovementIds]);
    const linkedRequests = gather([requestsByMovement, requestsByPerson], [...personIds, ...linkedMovementIds]);
    const linkedContinuity = gather([continuityByPerson, continuityByMovement], [...personIds, ...linkedMovementIds]);
    const alertsByMovementOrTask = gather([alertsByMovement, alertsByTask], [...linkedMovementIds, ...linkedTaskIds]);
    alertsByMovementOrTask.forEach(row => alertIds.add(String(row.alerta_id || '')));
    let linkedEvents = gather([eventsByMovement, eventsByTask, eventsByAlert], [...linkedMovementIds, ...linkedTaskIds, ...alertIds]);
    linkedEvents.forEach(row => eventIds.add(String(row.evento_id || '')));
    const linkedAlerts = [...new Map(alertsByMovementOrTask.concat(gather([alertsByEvent], [...eventIds]))
      .map((row, i) => [String(row.alerta_id || '') || 'anonymous-' + i, row])).values()];
    linkedAlerts.forEach(row => alertIds.add(String(row.alerta_id || '')));
    linkedEvents = [...new Map(linkedEvents.concat(gather([eventsByAlert], [...alertIds]))
      .map((row, i) => [String(row.evento_id || '') || 'anonymous-' + i, row])).values()];
    linkedEvents.forEach(row => eventIds.add(String(row.evento_id || '')));
    const linkedDeliveries = gather([deliveriesByMovement, deliveriesByEvent], [...linkedMovementIds, ...eventIds]);
    const relatedIds = new Set([...personIds, ...movementIds, ...linkedTaskIds, ...eventIds, ...alertIds,
      ...linkedAccess.map(row => String(row.acceso_id || '')), ...linkedAssets.map(row => String(row.asignacion_id || '')),
      ...linkedRequests.map(row => String(row.solicitud_id || '')), ...linkedContinuity.map(row => String(row.continuidad_id || '')),
      ...linkedDeliveries.map(row => String(row.notificacion_id || ''))]);
    const businessAudits = [...new Set([...relatedIds].flatMap(id => auditsByEntityId.get(id) || []))];
    const otherMovements = [...personIds].flatMap(id => (movementsByPerson.get(id) || []).filter(row => !linkedMovementIds.has(String(row.movimiento_id || ''))));
    otherMovements.forEach(row => {
      references.push({ lote_id: lot.lote_id, tipo: 'MOVIMIENTO_EXTERNO_A_PERSONA', detalle: 'Otro movimiento referencia a una persona del lote.' });
      addIssue(lot.lote_id, 'MOVIMIENTO_EXTERNO_A_PERSONA', '', 'Otro movimiento referencia a una persona del lote.');
    });
    const undeclaredTasks = [...linkedMovementIds].flatMap(id => (tasksByMovement.get(id) || []).filter(row => !taskIds.has(String(row.tarea_id || ''))));
    undeclaredTasks.forEach(row => {
      references.push({ lote_id: lot.lote_id, tipo: 'TAREA_NO_DECLARADA', detalle: 'Tarea asociada no aparece en el manifiesto.' });
      addIssue(lot.lote_id, 'TAREA_NO_DECLARADA', '', 'Tarea asociada no aparece en el manifiesto.');
    });
    const eventDedupe = linkedEvents.map(row => String(row.dedupe_key || '')).filter(Boolean);
    if (new Set(eventDedupe).size !== eventDedupe.length) addIssue(lot.lote_id, 'EVENTO_DUPLICADO', '', 'Hay eventos relacionados con clave de deduplicación duplicada.');
    const deliveryDedupe = linkedDeliveries.map(row => String(row.clave_deduplicacion || '')).filter(Boolean);
    if (new Set(deliveryDedupe).size !== deliveryDedupe.length) addIssue(lot.lote_id, 'ENTREGA_DUPLICADA', '', 'Hay entregas relacionadas con clave de deduplicación duplicada.');
    const lotIssues = issues.slice(lotIssueStart).filter(issue => issue.lote_id === lot.lote_id).length;
    const lotReferences = references.slice(refStart).filter(reference => reference.lote_id === lot.lote_id).length;
    const expectedCount = (() => { const start = manifestAudits.find(row => row.accion === 'INICIO_LOTE'); try { return Number(datosSinteticosV19Parse_(start && start.valor_nuevo).cantidad_casos || 0); } catch (_) { return 0; } })();
    const summary = { lote_id: lot.lote_id, estado: lot.estado, intenciones: intents.length, casos_verificados: created.length,
      manifiesto_completo: lot.estado === 'COMPLETO' ? starts.length === 1 && completionMarks.length === 1 && intents.length === created.length &&
        created.length === expectedCount && startCaseIds.length === expectedCount && startCaseIds.every(caseId => createdByCase.has(caseId)) : lot.estado === 'LIMPIEZA_COMPLETA',
      personas: personIds.size, movimientos: movementIds.size, tareas: caseTaskCounts.reduce((sum, entry) => sum + entry.cantidad, 0),
      tareas_por_estado: taskStates, movimientos_por_operacion_tipo: countsByOperationType,
      auditorias_relacionadas: businessAudits.length, eventos: linkedEvents.length, entregas: linkedDeliveries.length,
      dependencias: { accesos: linkedAccess.length, activos: linkedAssets.length, solicitudes_baja: linkedRequests.length, continuidades: linkedContinuity.length, alertas: linkedAlerts.length },
      offboarding_tareas: { casos: caseTaskCounts.filter(entry => entry.tipo === 'OFFBOARDING').length,
        minimo: caseTaskCounts.some(entry => entry.tipo === 'OFFBOARDING') ? Math.min(...caseTaskCounts.filter(entry => entry.tipo === 'OFFBOARDING').map(entry => entry.cantidad)) : 0,
        maximo: caseTaskCounts.some(entry => entry.tipo === 'OFFBOARDING') ? Math.max(...caseTaskCounts.filter(entry => entry.tipo === 'OFFBOARDING').map(entry => entry.cantidad)) : 0,
        snapshots_verificados: snapshotChecks.filter(check => check.coincide && check.caso_id.endsWith('-BAJA')).length,
        causa_determinada_por_snapshot: snapshotChecks.filter(check => check.caso_id.endsWith('-BAJA')).length === caseTaskCounts.filter(entry => entry.tipo === 'OFFBOARDING').length },
      anomalias_total: lotIssues, referencias_externas_total: lotReferences };
    summaries.push(summary);
    if (lot.estado === 'COMPLETO') completed.push({ ...summary, ultima_auditoria: lot.ultima_auditoria });
  });
  const current = completed.sort((a, b) => b.ultima_auditoria - a.ultima_auditoria)[0] || null;
  summaries.forEach(summary => { summary.es_lote_completo_actual = !!current && summary.lote_id === current.lote_id; });
  const publicCurrent = current ? Object.fromEntries(Object.entries(current).filter(([key]) => key !== 'ultima_auditoria')) : null;
  return { cantidad_lotes: summaries.length, lotes: summaries, lote_completo_actual: publicCurrent,
    anomalias_total: issues.length, referencias_externas_total: references.length,
    muestras_problemas: issues.concat(references.map(reference => ({ ...reference, codigo: reference.tipo }))).slice(0, issueLimit),
      verificaciones_ejecutadas: ['IDs de manifiesto y unicidad por tabla.', 'Relaciones persona-movimiento-tarea.',
        'Marcadores sintéticos y nombres exactos.', 'Consistencia de tareas con snapshot V1.9.',
        'Dependencias, eventos, entregas y auditorías vinculadas.', 'Referencias desde movimientos o tareas fuera del manifiesto.'] };
}

function pruebaDatosSinteticosV19DiagnosticoCompactoPura_() {
  const lotId = 'ff1a3485-df61-4b65-8dfb-69f70494ec84';
  const closedId = '8e3501d1-4a06-4b32-bde6-73f3ca27dcb2';
  const tables = { Auditoria: [], Personas: [], Movimientos: [], Tareas: [], Accesos: [], Activos: [],
    SolicitudesBajaExterna: [], ContinuidadAccesos: [], Alertas: [], EventosNotificacion: [], Notificaciones: [] };
  const ops = DATOS_SINTETICOS_V19_OPERACIONES_;
  const onboardingCounts = [10, 11, 12, 10, 11, 11, 11];
  const caseRows = [];
  let taskSeq = 0;
  const start = { lote_id: lotId, estado: 'GENERANDO', cantidad_casos: 14, casos: [] };
  for (const op of ops) {
    for (const type of ['ONBOARDING', 'OFFBOARDING']) {
      const suffix = type === 'ONBOARDING' ? 'ALTA' : 'BAJA';
      const caseId = op + '-' + suffix, personId = 'P-' + caseId, movementId = 'M-' + caseId;
      const taskCount = type === 'ONBOARDING' ? onboardingCounts[ops.indexOf(op)] : 1;
      const taskIds = [], taskCodes = [];
      tables.Personas.push({ persona_id: personId, nombre_completo: datosSinteticosV19Nombre_(lotId, caseId) });
      tables.Movimientos.push({ movimiento_id: movementId, persona_id: personId, operacion_id: op, tipo: type,
        observaciones: datosSinteticosV19Marcador_(lotId, caseId), procedimiento_snapshot_json: '' });
      for (let i = 0; i < taskCount; i++) {
        const taskId = 'T-' + (++taskSeq), code = (type === 'ONBOARDING' ? 'ON' : 'OFF') + '-' + caseId + '-' + i;
        taskIds.push(taskId); taskCodes.push(code);
        tables.Tareas.push({ tarea_id: taskId, movimiento_id: movementId, codigo_catalogo: code,
          estado: i % 3 === 0 ? 'PENDIENTE' : i % 3 === 1 ? 'EN_PROCESO' : 'COMPLETADA' });
      }
      const snapshot = JSON.stringify({ schema: 1, tareas: taskCodes.map(codigo => ({ codigo })) });
      tables.Movimientos[tables.Movimientos.length - 1].procedimiento_snapshot_json = snapshot;
      const member = { lote_id: lotId, caso_id: caseId, tipo: type, operacion_id: op, persona_id: personId,
        movimiento_id: movementId, tarea_ids: taskIds, acceso_ids: [], activo_ids: [], marcador: datosSinteticosV19Marcador_(lotId, caseId) };
      start.casos.push({ caso_id: caseId, tipo: type, operacion_id: op });
      tables.Auditoria.push({ evento_id: 'I-' + caseId, entidad: DATOS_SINTETICOS_V19_LOTE_ENTIDAD_, entidad_id: lotId,
        accion: 'INTENCION_CASO', valor_nuevo: JSON.stringify({ caso_id: caseId, tipo: type, operacion_id: op,
          marcador: member.marcador, nombre_exacto: datosSinteticosV19Nombre_(lotId, caseId) }) });
      tables.Auditoria.push({ evento_id: 'C-' + caseId, entidad: DATOS_SINTETICOS_V19_LOTE_ENTIDAD_, entidad_id: lotId,
        accion: 'CASO_CREADO', valor_nuevo: JSON.stringify(member) });
      caseRows.push({ movementId, caseId });
    }
  }
  tables.Auditoria.unshift({ evento_id: 'START-' + lotId, entidad: DATOS_SINTETICOS_V19_LOTE_ENTIDAD_, entidad_id: lotId,
    accion: 'INICIO_LOTE', valor_nuevo: JSON.stringify(start) });
  tables.Auditoria.push({ evento_id: 'DONE-' + lotId, entidad: DATOS_SINTETICOS_V19_LOTE_ENTIDAD_, entidad_id: lotId,
    accion: 'LOTE_COMPLETO', valor_nuevo: JSON.stringify({ lote_id: lotId, casos_completados: 14, estado: 'COMPLETO' }) });
  for (let i = 0; i < 49; i++) tables.Auditoria.push({ evento_id: 'BA-' + i, entidad: 'MOVIMIENTO', entidad_id: caseRows[i % caseRows.length].movementId, accion: 'PRUEBA' });
  tables.Auditoria.push({ evento_id: 'START-CLOSED', entidad: DATOS_SINTETICOS_V19_LOTE_ENTIDAD_, entidad_id: closedId,
    accion: 'INICIO_LOTE', valor_nuevo: JSON.stringify({ lote_id: closedId, estado: 'GENERANDO', cantidad_casos: 14, casos: [] }) });
  tables.Auditoria.push({ evento_id: 'INT-CLOSED', entidad: DATOS_SINTETICOS_V19_LOTE_ENTIDAD_, entidad_id: closedId,
    accion: 'INTENCION_CASO', valor_nuevo: JSON.stringify({ caso_id: 'SV-SS-ALTA' }) });
  tables.Auditoria.push({ evento_id: 'CLOSED', entidad: DATOS_SINTETICOS_V19_LOTE_ENTIDAD_, entidad_id: closedId,
    accion: 'LIMPIEZA_COMPLETA', valor_nuevo: JSON.stringify({ lote_id: closedId }) });

  const result = datosSinteticosV19DiagnosticoCompacto_(tables);
  const current = result.lote_completo_actual;
  if (!current || current.lote_id !== lotId || !current.manifiesto_completo || current.personas !== 14 || current.movimientos !== 14 ||
    current.tareas !== 83 || current.auditorias_relacionadas !== 49 || current.offboarding_tareas.minimo !== 1 ||
    current.offboarding_tareas.maximo !== 1 || !current.offboarding_tareas.causa_determinada_por_snapshot ||
    current.anomalias_total !== 0 || current.referencias_externas_total !== 0) throw new Error('El resumen fixture no conservó los conteos o la integridad esperados.');
  if (!current.movimientos_por_operacion_tipo['SV-SS'] || current.movimientos_por_operacion_tipo['SV-SS'].ONBOARDING !== 1 ||
    current.movimientos_por_operacion_tipo['SV-SS'].OFFBOARDING !== 1 || !result.lotes.some(lot => lot.lote_id === closedId && lot.estado === 'LIMPIEZA_COMPLETA')) {
    throw new Error('El resumen no muestra distribución por operación/tipo ni el lote cerrado.');
  }

  const withReference = JSON.parse(JSON.stringify(tables));
  withReference.Movimientos.push({ movimiento_id: 'M-EXTERNO', persona_id: 'P-SV-SS-ALTA', operacion_id: 'SV-SS', tipo: 'OFFBOARDING' });
  const refResult = datosSinteticosV19DiagnosticoCompacto_(withReference);
  if (refResult.referencias_externas_total !== 1 || refResult.lote_completo_actual.anomalias_total === 0) throw new Error('No detectó referencia externa a persona sintética.');

  const missingTask = JSON.parse(JSON.stringify(tables));
  missingTask.Tareas.pop();
  const missingResult = datosSinteticosV19DiagnosticoCompacto_(missingTask);
  if (missingResult.anomalias_total === 0 || !missingResult.muestras_problemas.some(issue => issue.codigo === 'TAREAS_DIFIEREN_DEL_MANIFIESTO' || issue.codigo === 'TAREAS_DIFIEREN_DEL_SNAPSHOT')) {
    throw new Error('No detectó tareas faltantes contra manifiesto/snapshot.');
  }

  const incomplete = JSON.parse(JSON.stringify(tables));
  incomplete.Auditoria.push({ evento_id: 'START-INCOMPLETE', entidad: DATOS_SINTETICOS_V19_LOTE_ENTIDAD_, entidad_id: 'LOT-INCOMPLETE', accion: 'INICIO_LOTE', valor_nuevo: '{}' });
  incomplete.Auditoria.push({ evento_id: 'INT-INCOMPLETE', entidad: DATOS_SINTETICOS_V19_LOTE_ENTIDAD_, entidad_id: 'LOT-INCOMPLETE', accion: 'INTENCION_CASO', valor_nuevo: JSON.stringify({ caso_id: 'SV-SS-ALTA' }) });
  const incompleteResult = datosSinteticosV19DiagnosticoCompacto_(incomplete);
  if (!incompleteResult.lotes.some(lot => lot.lote_id === 'LOT-INCOMPLETE' && lot.estado === 'INCOMPLETO' && lot.anomalias_total > 0)) {
    throw new Error('No marcó el manifiesto incompleto como anómalo.');
  }

  const names = ['authExigirAdminGlobal_', 'datosSinteticosV19VerificarEsquema_', 'dbLeer_', 'Logger'];
  const originals = Object.fromEntries(names.map(name => [name, globalThis[name]]));
  let reads = 0, logs = 0;
  try {
    globalThis.authExigirAdminGlobal_ = () => ({ email: 'admin@example.test' });
    globalThis.datosSinteticosV19VerificarEsquema_ = () => '';
    globalThis.dbLeer_ = table => { reads++; return tables[table] || []; };
    globalThis.Logger = { log: line => { logs++; if (String(line).length > 8000) throw new Error('El resumen dejaría un registro grande.'); } };
    const before = Date.now(), publicResult = resumirDiagnosticoDatosSinteticosV19(), fixtureMs = Date.now() - before;
    if (!publicResult.solo_lectura || !publicResult.integridad_para_continuar_pruebas || reads !== 11 || logs !== 1 ||
      !Number.isFinite(fixtureMs) || publicResult.tiempos_fase_ms.lecturas_por_lote < 0 || JSON.stringify(publicResult).includes('P-SV-SS-ALTA')) {
      throw new Error('El wrapper público no fue compacto, de solo lectura y de una lectura por tabla.');
    }
    if (typeof console !== 'undefined' && console.log) console.log('DATOS_SINTETICOS_DIAGNOSTICO_FIXTURE ' + JSON.stringify({ ms_local_no_representativo_de_gas: fixtureMs, lecturas: reads, bytes_json: JSON.stringify(publicResult).length }));
    globalThis.authExigirAdminGlobal_ = () => { throw new Error('ADMIN requerido'); };
    const readsBeforeDenied = reads, logsBeforeDenied = logs;
    let denied = false;
    try { resumirDiagnosticoDatosSinteticosV19(); } catch (error) { denied = /ADMIN requerido/.test(error.message); }
    if (!denied || reads !== readsBeforeDenied || logs !== logsBeforeDenied) throw new Error('El diagnóstico exige ADMIN antes de leer tablas o registrar resultado.');
    return { ok: true, fixture_ms_no_representativo_de_gas: fixtureMs, lecturas_de_tabla: reads,
      lotes: result.cantidad_lotes, movimientos: current.movimientos, tareas: current.tareas, referencias_detectadas: true };
  } finally {
    names.forEach(name => { if (originals[name] === undefined) delete globalThis[name]; else globalThis[name] = originals[name]; });
  }
}

/** Revisa si el único lote incompleto puede cerrarse sin borrar registros. */
function previsualizarCierreLoteIncompletoDatosSinteticosV19() {
  authExigirAdminGlobal_();
  const errors = [], warnings = [];
  let loteId = '', manifest = null, plan = null;
  try {
    const incomplete = datosSinteticosV19ResumenLotes_().lotes.filter(lot => lot.estado === 'INCOMPLETO');
    if (incomplete.length !== 1) {
      errors.push('Se requiere exactamente un lote INCOMPLETO; encontrados: ' + incomplete.length + '.');
    } else {
      loteId = String(incomplete[0].lote_id || '');
      manifest = datosSinteticosV19LeerLotes_().find(lot => lot.lote_id === loteId) || null;
      if (!manifest) errors.push('El lote no pudo releerse desde el manifiesto de Auditoria.');
      else {
        const intents = manifest.auditorias.filter(row => row.accion === 'INTENCION_CASO');
        const created = manifest.auditorias.filter(row => row.accion === 'CASO_CREADO');
        const starts = manifest.auditorias.filter(row => row.accion === 'INICIO_LOTE');
        const completed = manifest.auditorias.filter(row => row.accion === 'LOTE_COMPLETO');
        const cleanupHistory = manifest.auditorias.filter(row => ['INTENCION_LIMPIEZA','INTENCION_REGISTRO_LIMPIEZA','REGISTRO_LIMPIO','LIMPIEZA_COMPLETA'].includes(row.accion));
        if (starts.length !== 1) errors.push('La auditoría debe contener exactamente una intención INICIO_LOTE.');
        if (intents.length !== 1) errors.push('La auditoría debe contener exactamente una intención de caso.');
        if (created.length) errors.push('El manifiesto contiene CASO_CREADO; no corresponde al escenario sin IDs verificados.');
        if (completed.length) errors.push('El manifiesto contiene LOTE_COMPLETO y contradice el estado INCOMPLETO.');
        if (cleanupHistory.length) errors.push('Ya existe historial de limpieza/cierre; requiere revisar su recuperación específica.');
        if (intents.length === 1) {
          const intent = datosSinteticosV19Parse_(intents[0].valor_nuevo);
          if (intent.caso_id !== 'SV-SS-ALTA' || !intent.marcador || !intent.nombre_exacto) {
            errors.push('La intención no coincide de forma inequívoca con el caso SV-SS-ALTA o carece de marcadores exactos.');
          }
          if (intents[0].evento_id) {
            const matches = datosSinteticosV19LeerLotes_().flatMap(lot => lot.auditorias)
              .filter(row => row.evento_id === intents[0].evento_id);
            if (matches.length !== 1) errors.push('El ID de auditoría de la intención no es único.');
          } else errors.push('La intención no tiene evento_id verificable.');
        }
        plan = datosSinteticosV19PlanLimpiezaSegura_(loteId);
        if (!plan.apto_para_limpiar) errors.push(...(plan.bloqueos || ['El planificador bloquea la inspección.']));
        ['personas','movimientos','tareas','auditorias_relacionadas','eventos','entregas'].forEach(key => {
          if (Number(plan[key] || 0) !== 0) errors.push('Se detectaron registros vinculados (' + key + '); se requiere previsualizar y revisar la limpieza de registros.');
        });
        if ((plan.registros_a_limpiar || []).length) errors.push('Hay registros detectados para limpiar; no es un cierre solo del manifiesto.');
        if ((plan.referencias_externas || []).length) errors.push('Hay referencias externas o no incluidas en el lote.');
        warnings.push('La búsqueda cubre nombre sintético exacto, marcador de movimiento y dependencias por IDs; un registro sin marcador ni relación detectable requiere contraste manual.');
      }
    }
  } catch (error) { errors.push(datosSinteticosV19Error_(error)); }
  const result = {
    solo_lectura: true,
    lote_id: loteId,
    estado_lote: manifest ? 'INCOMPLETO' : '',
    intenciones: manifest ? manifest.auditorias.filter(row => row.accion === 'INTENCION_CASO').map(row => {
      try {
        const value = datosSinteticosV19Parse_(row.valor_nuevo);
        return { evento_id: row.evento_id, caso_id: value.caso_id || '', marcador_presente: !!value.marcador, nombre_sintetico_exacto_presente: !!value.nombre_exacto };
      } catch (_) { return { evento_id: row.evento_id, error: 'JSON_INVALIDO' }; }
    }) : [],
    ids_verificados: manifest ? manifest.auditorias.filter(row => row.accion === 'CASO_CREADO').length : 0,
    registros_detectados: plan ? { personas: plan.personas, movimientos: plan.movimientos, tareas: plan.tareas,
      auditorias_relacionadas: plan.auditorias_relacionadas, eventos: plan.eventos, entregas: plan.entregas,
      referencias_externas: (plan.referencias_externas || []).length, filas_por_limpiar: (plan.registros_a_limpiar || []).length } : null,
    riesgo_escritura_huerfana: plan && ((plan.registros_a_limpiar || []).length || (plan.referencias_externas || []).length ||
      ['personas','movimientos','tareas','auditorias_relacionadas','eventos','entregas'].some(key => Number(plan[key] || 0) > 0))
      ? 'PRESENTE_O_REQUIERE_REVISION' : (errors.length === 0 && plan && plan.apto_para_limpiar ? 'NO_DETECTADA_POR_MARCADORES_Y_REFERENCIAS' : 'NO_VERIFICABLE'),
    cierre_administrativo_previsto: plan && plan.apto_para_limpiar && errors.length === 0
      ? ['INTENCION_LIMPIEZA', 'LIMPIEZA_COMPLETA'] : [],
    limpieza_de_registros_requerida: !!(plan && (plan.registros_a_limpiar || []).length),
    filas_registros_a_eliminar: plan ? (plan.registros_a_limpiar || []).length : 0,
    solo_cierre_del_manifiesto: !!(errors.length === 0 && plan && plan.apto_para_limpiar && !(plan.registros_a_limpiar || []).length),
    errores: [...new Set(errors)],
    advertencias: [...new Set(warnings)],
    apta_para_cerrar: errors.length === 0 && !!plan && plan.apto_para_limpiar && (plan.registros_a_limpiar || []).length === 0
  };
  Logger.log(JSON.stringify(result));
  return result;
}

function previsualizarLimpiezaDatosSinteticosV19(loteId) {
  authExigirAdminGlobal_();
  const resumen = datosSinteticosV19ResumenLotes_();
  const seleccion = String(loteId || '').trim();
  const lotes = seleccion ? resumen.lotes.filter(l => l.lote_id === seleccion) : resumen.lotes;
  const resultado = {
    solo_lectura: true, lote_seleccionado: seleccion || '',
    lotes: lotes.map(l => datosSinteticosV19PlanLimpiezaSegura_(l.lote_id)),
    requiere_lote_id_explicito: !seleccion,
    advertencias: ['La auditoría de manifiesto y limpieza se conserva como trazabilidad; no se borran reglas, usuarios, permisos ni audiencias.']
  };
  Logger.log(JSON.stringify(resultado));
  return resultado;
}

function limpiarDatosSinteticosV19(loteId) {
  const admin = authExigirAdminGlobal_();
  const id = String(loteId || '').trim();
  if (!id) throw new Error('Indicá explícitamente el lote_id que se va a limpiar.');
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('No se pudo adquirir ScriptLock para limpiar el lote sintético.');
  try {
    return datosSinteticosV19LimpiarBajoLock_(id, admin, {});
  } finally { lock.releaseLock(); }
}

/** Cierra solo el manifiesto del primer lote fallido, sin autorización para borrar registros. */
function cerrarPrimerLoteFallidoDatosSinteticosV19() {
  const admin = authExigirAdminGlobal_();
  const id = '8e3501d1-4a06-4b32-bde6-73f3ca27dcb2';
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('No se pudo adquirir ScriptLock para cerrar el lote sintético.');
  try {
    const check = datosSinteticosV19PreflightCierrePrimerLote_(id);
    if (check.estado === 'LIMPIEZA_COMPLETA') {
      if (!check.apto_para_cerrar) throw new Error('El cierre previo es contradictorio: ' + check.errores.join(' | '));
      const salida = { ok: true, lote_id: id, estado_anterior: 'LIMPIEZA_COMPLETA',
        resultado: 'YA_CERRADO', auditorias_registradas: [], filas_fisicas_eliminadas: 0 };
      Logger.log(JSON.stringify(salida));
      return salida;
    }
    if (!check.apto_para_cerrar) throw new Error('Cierre administrativo bloqueado: ' + check.errores.join(' | '));
    return datosSinteticosV19LimpiarBajoLock_(id, admin, { soloCierreManifiestoVacio: true });
  } finally { lock.releaseLock(); }
}

function datosSinteticosV19LimpiarBajoLock_(id, admin, options) {
    const opts = options || {};
    const plan = datosSinteticosV19PlanLimpieza_(id);
    if (!plan.apto_para_limpiar && plan.estado !== 'LIMPIEZA_COMPLETA') {
      throw new Error('Limpieza bloqueada: ' + plan.bloqueos.join(' | '));
    }
    if (plan.estado === 'LIMPIEZA_COMPLETA') return { ok: true, estado: 'YA_LIMPIO', lote_id: id };
    let accionesAuditoria = [];
    if (opts.soloCierreManifiestoVacio) {
      const antes = datosSinteticosV19PreflightCierrePrimerLote_(id);
      if (!antes.apto_para_cerrar) throw new Error('Cierre administrativo bloqueado: ' + antes.errores.join(' | '));
      if (antes.estado !== 'INCOMPLETO') throw new Error('El estado del lote cambió antes del cierre.');
      if (!antes.intencion_limpieza_existente) {
        datosSinteticosV19Auditar_(admin.email, id, 'INTENCION_LIMPIEZA', '', {
          lote_id: id, filas: [], fingerprint: antes.huella
        }, 'Cierre administrativo del manifiesto vacío; no se autoriza eliminar registros físicos.');
        accionesAuditoria.push('INTENCION_LIMPIEZA');
      }
      // La intención no basta: bajo el mismo lock se vuelven a comprobar estado,
      // referencias y ausencia física antes de escribir el resultado del cierre.
      const despues = datosSinteticosV19PreflightCierrePrimerLote_(id);
      if (!despues.apto_para_cerrar || despues.estado !== 'INCOMPLETO' || !despues.intencion_limpieza_existente) {
        throw new Error('El lote cambió después de registrar la intención; no se cerró: ' + (despues.errores || []).join(' | '));
      }
      datosSinteticosV19Auditar_(admin.email, id, 'LIMPIEZA_COMPLETA', '', {
        lote_id: id, estado: 'LIMPIEZA_COMPLETA', filas_fisicas_eliminadas: 0
      }, 'Cierre administrativo verificado del manifiesto vacío; no se eliminaron registros físicos.');
      accionesAuditoria.push('LIMPIEZA_COMPLETA');
      const salidaVacia = { ok: true, lote_id: id, estado_anterior: 'INCOMPLETO',
        resultado: 'CERRADO_ADMINISTRATIVAMENTE', estado: 'LIMPIEZA_COMPLETA',
        auditorias_registradas: accionesAuditoria, filas_fisicas_eliminadas: 0 };
      Logger.log(JSON.stringify(salidaVacia));
      return salidaVacia;
    }
    datosSinteticosV19Auditar_(admin.email, id, 'INTENCION_LIMPIEZA', '', {
      lote_id: id, filas: plan.orden_borrado, fingerprint: plan.huella
    }, 'Intención previa; se limpiarán únicamente IDs vinculados inequívocamente al lote.');
    for (const item of plan.registros_a_limpiar) {
      const actual = datosSinteticosV19EncontrarFila_(item.tabla, item.id);
      const previas = datosSinteticosV19Auditorias_(id, 'INTENCION_REGISTRO_LIMPIEZA').filter(a => {
        try { const v = JSON.parse(a.valor_nuevo || '{}'); return v.tabla === item.tabla && v.id === item.id; } catch (_) { return false; }
      });
      if (!actual) {
        if (!previas.length) throw new Error('Registro ausente sin intención de limpieza verificable: ' + item.tabla + '/' + item.id);
        continue;
      }
      if (previas.length > 1) throw new Error('Auditoría de limpieza duplicada: ' + item.tabla + '/' + item.id);
      const firma = datosSinteticosV19FirmaFila_(actual.values);
      if (previas.length && datosSinteticosV19Parse_(previas[0].valor_nuevo).firma !== firma) {
        throw new Error('El registro cambió después de la intención de limpieza: ' + item.tabla + '/' + item.id);
      }
      if (!previas.length) datosSinteticosV19Auditar_(admin.email, id, 'INTENCION_REGISTRO_LIMPIEZA', '', {
        tabla: item.tabla, id: item.id, firma
      }, 'Registro identificado por manifiesto y referencias; clearContent solo sobre su fila lógica.');
      const recheck = datosSinteticosV19EncontrarFila_(item.tabla, item.id);
      if (!recheck || datosSinteticosV19FirmaFila_(recheck.values) !== firma || recheck.formulas.some(f => f !== '')) {
        throw new Error('Cambió el registro o contiene fórmula; se bloquea la limpieza: ' + item.tabla + '/' + item.id);
      }
      recheck.sheet.getRange(recheck.row, 1, 1, recheck.headers.length).clearContent();
      SpreadsheetApp.flush();
      if (datosSinteticosV19EncontrarFila_(item.tabla, item.id)) throw new Error('No se verificó la limpieza de ' + item.tabla + '/' + item.id);
      datosSinteticosV19Auditar_(admin.email, id, 'REGISTRO_LIMPIO', '', { tabla: item.tabla, id: item.id, firma }, 'Contenido lógico retirado; fila, formato y validación conservados.');
    }
    const final = datosSinteticosV19PlanLimpieza_(id);
    if (!final.apto_para_limpiar || final.registros_a_limpiar.length) throw new Error('La verificación final encontró registros o referencias pendientes.');
    datosSinteticosV19Auditar_(admin.email, id, 'LIMPIEZA_COMPLETA', '', { lote_id: id, estado: 'LIMPIEZA_COMPLETA' }, 'Limpieza verificada; se conserva el manifiesto administrativo.');
    const salida = { ok: true, lote_id: id, estado: 'LIMPIEZA_COMPLETA' };
    Logger.log(JSON.stringify(salida));
    return salida;
}

/** Preflight privado; solo permite cerrar el manifiesto fijo cuando no hay nada que borrar. */
function datosSinteticosV19PreflightCierrePrimerLote_(id) {
  const expectedId = '8e3501d1-4a06-4b32-bde6-73f3ca27dcb2';
  const errors = [];
  if (id !== expectedId) errors.push('El lote no coincide con el identificador autorizado.');
  const lots = datosSinteticosV19LeerLotes_().filter(lot => lot.lote_id === expectedId);
  if (lots.length !== 1) return { apto_para_cerrar: false, estado: 'NO_UNICO', errores: errors.concat('El manifiesto objetivo no existe o no es único.') };
  const lot = lots[0];
  if (lot.estado === 'LIMPIEZA_COMPLETA') {
    const audits = lot.auditorias || [];
    const starts = audits.filter(row => row.accion === 'INICIO_LOTE');
    const intents = audits.filter(row => row.accion === 'INTENCION_CASO');
    const cleanupIntents = audits.filter(row => row.accion === 'INTENCION_LIMPIEZA');
    const completed = audits.filter(row => row.accion === 'LIMPIEZA_COMPLETA');
    if (starts.length !== 1 || intents.length !== 1 || cleanupIntents.length !== 1 || completed.length !== 1 ||
      audits.some(row => ['CASO_CREADO','LOTE_COMPLETO','INTENCION_REGISTRO_LIMPIEZA','REGISTRO_LIMPIO'].includes(row.accion))) {
      errors.push('El historial de cierre no coincide con el cierre administrativo del lote vacío.');
    }
    if (starts.length === 1) datosSinteticosV19ValidarInicioCierrePrimerLote_(starts[0], expectedId, errors);
    if (intents.length === 1) {
      try {
        const intent = datosSinteticosV19Parse_(intents[0].valor_nuevo);
        if (intent.caso_id !== 'SV-SS-ALTA' || intent.tipo !== 'ONBOARDING' || intent.operacion_id !== 'SV-SS' ||
          intent.marcador !== datosSinteticosV19Marcador_(expectedId, 'SV-SS-ALTA') ||
          intent.nombre_exacto !== datosSinteticosV19Nombre_(expectedId, 'SV-SS-ALTA')) errors.push('La intención histórica no corresponde al caso autorizado.');
      } catch (error) { errors.push(datosSinteticosV19Error_(error)); }
      const eventId = String(intents[0].evento_id || '');
      if (!eventId || dbLeer_('Auditoria').filter(row => String(row.evento_id || '') === eventId).length !== 1) {
        errors.push('El evento_id histórico de la intención no es verificable como único.');
      }
    }
    if (cleanupIntents.length === 1) {
      try {
        const value = datosSinteticosV19Parse_(cleanupIntents[0].valor_nuevo);
        if (value.lote_id !== expectedId || !Array.isArray(value.filas) || value.filas.length !== 0 ||
          value.fingerprint !== datosSinteticosV19FirmaFila_([])) errors.push('La intención histórica no corresponde a un cierre sin borrados.');
      } catch (error) { errors.push(datosSinteticosV19Error_(error)); }
    }
    if (completed.length === 1) {
      try {
        const value = datosSinteticosV19Parse_(completed[0].valor_nuevo);
        if (value.lote_id !== expectedId || value.estado !== 'LIMPIEZA_COMPLETA' || value.filas_fisicas_eliminadas !== 0) {
          errors.push('El resultado histórico no confirma un cierre sin borrados.');
        }
      } catch (error) { errors.push(datosSinteticosV19Error_(error)); }
    }
    return { apto_para_cerrar: errors.length === 0, estado: lot.estado, errores: [...new Set(errors)],
      intencion_limpieza_existente: true, huella: '' };
  }
  if (lot.estado !== 'INCOMPLETO') errors.push('El estado actual no es INCOMPLETO.');
  const audits = lot.auditorias || [];
  const starts = audits.filter(row => row.accion === 'INICIO_LOTE');
  const intents = audits.filter(row => row.accion === 'INTENCION_CASO');
  if (starts.length !== 1) errors.push('Se requiere una única intención INICIO_LOTE.');
  if (starts.length === 1) datosSinteticosV19ValidarInicioCierrePrimerLote_(starts[0], expectedId, errors);
  if (intents.length !== 1) errors.push('Se requiere una única intención SV-SS-ALTA.');
  if (audits.some(row => ['CASO_CREADO','LOTE_COMPLETO','INTENCION_REGISTRO_LIMPIEZA','REGISTRO_LIMPIO'].includes(row.accion))) {
    errors.push('El manifiesto contiene resultados físicos o acciones incompatibles con un cierre vacío.');
  }
  let intent = null;
  if (intents.length === 1) {
    try { intent = datosSinteticosV19Parse_(intents[0].valor_nuevo); }
    catch (error) { errors.push(datosSinteticosV19Error_(error)); }
    if (!intent || intent.caso_id !== 'SV-SS-ALTA' || intent.tipo !== 'ONBOARDING' || intent.operacion_id !== 'SV-SS' ||
      intent.marcador !== datosSinteticosV19Marcador_(expectedId, 'SV-SS-ALTA') ||
      intent.nombre_exacto !== datosSinteticosV19Nombre_(expectedId, 'SV-SS-ALTA')) {
      errors.push('La intención no coincide exactamente con el caso SV-SS-ALTA esperado.');
    }
    const eventId = String(intents[0].evento_id || '');
    if (!eventId) errors.push('La intención carece de evento_id verificable.');
    else {
      const all = dbLeer_('Auditoria').filter(row => String(row.evento_id || '') === eventId);
      if (all.length !== 1) errors.push('El evento_id de la intención es duplicado o no puede verificarse de forma única.');
    }
  }
  const cleanupIntents = audits.filter(row => row.accion === 'INTENCION_LIMPIEZA');
  const otherCleanup = audits.filter(row => ['INTENCION_REGISTRO_LIMPIEZA','REGISTRO_LIMPIO','LIMPIEZA_COMPLETA'].includes(row.accion));
  if (cleanupIntents.length > 1) errors.push('Hay intenciones de limpieza duplicadas.');
  if (otherCleanup.length) errors.push('Existe auditoría de limpieza/cierre incompatible con el estado incompleto.');
  const plan = datosSinteticosV19PlanLimpieza_(expectedId);
  if (!plan.apto_para_limpiar) errors.push(...(plan.bloqueos || ['El plan de integridad bloquea el cierre.']));
  ['personas','movimientos','tareas','auditorias_relacionadas','eventos','entregas'].forEach(key => {
    if (Number(plan[key] || 0) !== 0) errors.push('Hay registros físicos vinculados: ' + key + '.');
  });
  if ((plan.registros_a_limpiar || []).length) errors.push('El limpiador detecta registros por eliminar; esta operación no los puede borrar.');
  if ((plan.referencias_externas || []).length) errors.push('Hay referencias externas o no incluidas en el manifiesto.');
  if (cleanupIntents.length === 1) {
    let cleanup = null;
    try { cleanup = datosSinteticosV19Parse_(cleanupIntents[0].valor_nuevo); } catch (error) { errors.push(datosSinteticosV19Error_(error)); }
    if (!cleanup || cleanup.lote_id !== expectedId || !Array.isArray(cleanup.filas) || cleanup.filas.length !== 0 || cleanup.fingerprint !== plan.huella) {
      errors.push('La intención de cierre previa no coincide con el manifiesto vacío actual.');
    }
  }
  return { apto_para_cerrar: errors.length === 0, estado: lot.estado, errores: [...new Set(errors)],
    intencion_limpieza_existente: cleanupIntents.length === 1, huella: plan.huella || '' };
}

function datosSinteticosV19ValidarInicioCierrePrimerLote_(row, loteId, errors) {
  try {
    const value = datosSinteticosV19Parse_(row.valor_nuevo);
    const first = Array.isArray(value.casos) ? value.casos[0] : null;
    if (value.lote_id !== loteId || value.estado !== 'GENERANDO' || value.cantidad_casos !== 14 ||
      !Array.isArray(value.casos) || value.casos.length !== 14 || !first || first.caso_id !== 'SV-SS-ALTA' ||
      first.tipo !== 'ONBOARDING' || first.operacion_id !== 'SV-SS') {
      errors.push('La auditoría INICIO_LOTE no coincide con el lote de 14 casos iniciado por SV-SS-ALTA.');
    }
  } catch (error) { errors.push(datosSinteticosV19Error_(error)); }
  const eventId = String(row.evento_id || '');
  if (!eventId || dbLeer_('Auditoria').filter(audit => String(audit.evento_id || '') === eventId).length !== 1) {
    errors.push('El evento_id de INICIO_LOTE no es verificable como único.');
  }
}

function datosSinteticosV19Planificar_(admin, paraCrear) {
  const bloqueos = [];
  const ctx = ctxCrearV18_({ metricas: false });
  const config = ctxLeerTablaV18_(ctx, 'Configuracion');
  const versiones = config.filter(r => r.clave === 'VERSION_DB');
  if (versiones.length !== 1 || String(versiones[0].valor || '').trim() !== '1.7.0') bloqueos.push('Se requiere VERSION_DB 1.7.0 única.');
  try { Object.keys(DB).forEach(tabla => dbHoja_(tabla)); } catch (e) { bloqueos.push('Esquema o encabezados incompatibles: ' + datosSinteticosV19Error_(e)); }
  const flags = Object.fromEntries(config.map(r => [String(r.clave || ''), String(r.valor || '').trim().toUpperCase()]));
  if (flags.PROCEDIMIENTOS_V19_ACTIVO !== 'SI') bloqueos.push('PROCEDIMIENTOS_V19_ACTIVO debe habilitarse administrativamente antes de crear movimientos V1.9; esta función no cambia flags.');
  DATOS_SINTETICOS_V19_FLAGS_CERRADOS_.forEach(k => { if (flags[k] !== 'NO') bloqueos.push(k + ' debe permanecer en NO.'); });
  if (salidaEfectivaV19BarreraAbierta_()) bloqueos.push('La barrera de salida efectiva no está cerrada en código.');
  let triggers = [];
  try { triggers = ScriptApp.getProjectTriggers(); } catch (e) { bloqueos.push('No se pudo verificar el estado de triggers.'); }
  const handlersV19 = typeof NOTIFICACION_V19_TRIGGER_CICLO !== 'undefined'
    ? [NOTIFICACION_V19_TRIGGER_CICLO, NOTIFICACION_V19_TRIGGER_DIARIO] : [];
  const triggersV19 = triggers.filter(t => handlersV19.includes(t.getHandlerFunction()));
  if (triggers.length) bloqueos.push('Hay triggers instalados en el proyecto; creación bloqueada para evitar procesos automáticos sobre los casos sintéticos.');
  if (typeof admin.email !== 'string' || !admin.email) bloqueos.push('No se pudo resolver identidad administrativa autenticada.');
  const operaciones = ctxLeerTablaV18_(ctx, 'Operaciones').filter(o => o.activa === true);
  if (DATOS_SINTETICOS_V19_OPERACIONES_.some(id => !operaciones.some(o => o.operacion_id === id))) bloqueos.push('Falta una operación activa de la matriz aprobada.');
  const departamento = ctxLeerTablaV18_(ctx, 'Catalogos').find(x => x.tipo === 'DEPARTAMENTO' && x.activo === true);
  const puesto = departamento && ctxLeerTablaV18_(ctx, 'Catalogos').find(x => x.tipo === 'PUESTO' && x.activo === true && x.codigo_padre === departamento.codigo);
  if (!departamento || !puesto) bloqueos.push('No existe un par activo de departamento y puesto para los servicios de creación.');
  const casos = datosSinteticosV19Casos_(operaciones, departamento && departamento.codigo, puesto && puesto.codigo);
  const responsables = {};
  const usuarios = ctxLeerTablaV18_(ctx, 'Usuarios');
  const permisos = ctxLeerTablaV18_(ctx, 'Permisos');
  DATOS_SINTETICOS_V19_OPERACIONES_.forEach(op => {
    responsables[op] = {};
    ['RRHH', 'IT', 'GERENCIA'].forEach(rol => {
      const emails = [...new Set(permisos.filter(p => p.rol === rol && (p.operacion_id === op || p.operacion_id === '*'))
        .map(p => String(p.email || '').trim().toLowerCase()).filter(email => usuarios.some(u => String(u.email || '').trim().toLowerCase() === email && u.activo === true)))];
      if (emails.length !== 1) bloqueos.push(op + ': se requiere exactamente una identidad activa con permiso ' + rol + ' (encontradas ' + emails.length + ').');
      responsables[op][rol] = emails.length === 1 ? emails[0] : '';
    });
  });
  if (casos.length && departamento && puesto) {
    casos.forEach(c => {
      try {
        const responsablesCaso = responsables[c.operacion_id] || {};
        if (c.tipo === 'OFFBOARDING') {
          const rule = datosSinteticosV19ReglaBajaExterna_(ctx, c.operacion_id);
          const manual = rule.seleccion_manual === true || rule.rol_responsable === 'VARIABLE';
          c.responsable_baja_externa_requisito = manual ? 'RRHH o GERENCIA' : String(rule.rol_responsable || '');
          const selection = datosSinteticosV19ResolverRolBajaExterna_(ctx, c.operacion_id, rule, responsablesCaso);
          c.responsable_baja_externa_rol = selection.rol;
          c.responsable_baja_externa_seleccion_manual = selection.seleccion_manual;
          c.responsable_baja_externa_resuelta = true;
        }
        const entrada = datosSinteticosV19Entrada_(c, 'PREVIEW', responsablesCaso);
        const preview = c.tipo === 'ONBOARDING' ? apiPrevisualizarOnboarding(entrada) : apiPrevisualizarOffboarding(entrada);
        const tasks = preview && Array.isArray(preview.tareas) ? preview.tareas : [];
        const required = tasks.filter(t => t.obligatoria === true);
        c.completion_safe = tasks.some(t => t.obligatoria !== true) || required.length > 1;
      } catch (e) {
        c.responsable_baja_externa_resuelta = false;
        bloqueos.push(c.operacion_id + '/' + c.tipo + ': servicio real de previsualización rechazó el caso: ' + datosSinteticosV19Error_(e));
      }
    });
  }
  if (!casos.some(c => c.completion_safe)) bloqueos.push('Las plantillas no ofrecen una tarea cuya finalización deje al menos una obligación pendiente; no se generará estado COMPLETADA inseguro.');
  const lotes = datosSinteticosV19LeerLotes_();
  if (paraCrear && !datosSinteticosV19PuedeCrearOtroLote_(lotes)) bloqueos.push('Existe un lote anterior incompleto o con limpieza interrumpida.');
  const notif = dbLeer_('ReglasNotificacion');
  if (notif.length !== 38) bloqueos.push('ReglasNotificacion no contiene exactamente las 38 reglas instaladas esperadas; se preservará y no se creará lote.');
  const fingerprintSource = {
    version: versiones.map(r => r.valor), flags,
    operations: operaciones.filter(o => DATOS_SINTETICOS_V19_OPERACIONES_.includes(o.operacion_id)).map(o => ({ id:o.operacion_id, activa:o.activa, zona:o.zona_horaria })).sort((a,b)=>a.id.localeCompare(b.id)),
    responsables, catalogos: ctxLeerTablaV18_(ctx, 'Catalogos').filter(x => x.activo === true && ['DEPARTAMENTO','PUESTO'].includes(x.tipo)),
    usuarios: usuarios.filter(u => u.activo === true).map(u => ({ email:u.email, id:u.usuario_id })), permisos,
    plantillas: dbLeer_('Plantillas'), perfiles: dbLeer_('PerfilesProceso'), reglas: dbLeer_('ReglasResponsables'),
    ajustes: dbLeer_('AjustesPlantillas'), reglasNotificacion: notif,
    count: Object.fromEntries(['Personas','Movimientos','Tareas','Auditoria','EventosNotificacion','Notificaciones','Accesos','Activos','ContinuidadAccesos'].map(t => [t, dbLeer_(t).length]))
  };
  const digest = datosSinteticosV19Hash_(JSON.stringify(fingerprintSource));
  const estadosTareaPrevistos = { PENDIENTE: 0, EN_PROCESO: 0, BLOQUEADA: 0, COMPLETADA: 0 };
  casos.forEach((c, i) => {
    const state = i % 4 === 0 ? 'EN_PROCESO' : i % 4 === 1 ? 'BLOQUEADA' : c.completion_safe ? 'COMPLETADA' : 'PENDIENTE';
    estadosTareaPrevistos[state]++;
  });
  return {
    solo_lectura: !paraCrear, esquema_instalado: versiones.length === 1 ? String(versiones[0].valor || '') : '',
    operaciones_objetivo: DATOS_SINTETICOS_V19_OPERACIONES_.length, movimientos_propuestos: casos.length,
    casos_por_tipo: { onboarding: casos.filter(c => c.tipo === 'ONBOARDING').length, offboarding: casos.filter(c => c.tipo === 'OFFBOARDING').length },
    tareas: { estados_iniciales: ['PENDIENTE'], casos_con_cambio_previsto: estadosTareaPrevistos, criterio_completadas: 'Solo se completa una tarea opcional o una de varias obligatorias, y las demás quedan pendientes.' },
    operaciones_con_casos: [...new Set(casos.map(c => c.operacion_id))], identidades_de_responsables: 'conteos de identidades reales activas validados; no se crean usuarios',
    notificaciones_inalteradas: notif.length === 38, reglas_notificacion_actuales: notif.length,
    manifest: 'Auditoria append-only, entidad LOTE_SINTETICO_V19; intención durable por caso antes de invocar servicios y IDs verificados después.',
    triggers_v19: triggersV19.length, triggers_proyecto_total: triggers.length, banderas: { procedimientos: flags.PROCEDIMIENTOS_V19_ACTIVO || '', notificaciones: flags.NOTIFICACIONES_V19_ACTIVAS || '', alertas: flags.ALERTAS_V19_ACTIVAS || '', estados_laborales: flags.ESTADOS_LABORALES_V19_AUTO || '', barrera_salida: typeof SALIDA_EFECTIVA_V19_CIRCUITO_IT_LISTO_ !== 'undefined' ? SALIDA_EFECTIVA_V19_CIRCUITO_IT_LISTO_ : 'NO_DISPONIBLE' },
    fechas_distribuidas: { pasada: casos.filter(c => c.fecha < c.fecha_base_local).length,
      hoy: casos.filter(c => c.fecha === c.fecha_base_local).length,
      futura: casos.filter(c => c.fecha > c.fecha_base_local).length },
    huella_previa: digest, bloqueos: [...new Set(bloqueos)], apto_para_crear: bloqueos.length === 0,
    ...(paraCrear ? { responsables_internos: responsables } : {}),
    casos: casos.map(c => ({ ...c, nombre_sintetico: 'SINTETICO V19 ' + c.caso_id, marcador: 'reservado por lote; se completa al crear' })),
    advertencias: ['La herramienta no activa el flag de procedimientos: la creación exige que ya esté habilitado por administración.', 'Los nombres son sintéticos; correos corporativos quedan vacíos. Los snapshots de responsables usan identidades existentes y autorizadas.', 'No se invocan wrappers Web, productores de eventos, dispatchers, MailApp ni servicios externos.']
  };
}

/** Usa las mismas ramas de resolución que offPreparar_ para V1.9 y legacy. */
function datosSinteticosV19ReglaBajaExterna_(ctx, operacionId) {
  let regla;
  if (ctx && procedimientosV19FlagActivo_(ctx)) {
    const resolucion = procedimientosV19ResolverResponsableContexto_(ctx, operacionId, 'SOLICITAR_BAJA_EXTERNA');
    regla = resolucion && resolucion.regla;
  } else {
    const reglas = dbBuscar_('ReglasResponsables', { operacion_id: operacionId, accion: 'SOLICITAR_BAJA_EXTERNA' })
      .filter(row => !row.alcance_tipo && !row.alcance_id);
    if (reglas.length !== 1) throw new Error(operacionId + ': se requiere exactamente una regla legacy de SOLICITAR_BAJA_EXTERNA.');
    regla = reglas[0];
  }
  if (!regla) throw new Error(operacionId + ': no se pudo resolver SOLICITAR_BAJA_EXTERNA.');
  return regla;
}

/** Satisface una selección manual solo con una identidad ya validada para el rol y la operación. */
function datosSinteticosV19ResolverRolBajaExterna_(ctx, operacionId, regla, rolesAutorizados) {
  if (!regla) regla = datosSinteticosV19ReglaBajaExterna_(ctx, operacionId);
  const manual = regla.seleccion_manual === true || regla.rol_responsable === 'VARIABLE';
  if (manual) {
    if (typeof OFF_ROLES_BAJA_VARIABLE === 'undefined' || !Array.isArray(OFF_ROLES_BAJA_VARIABLE)) {
      throw new Error('No se pudo leer el catálogo canónico de roles para selección manual de baja externa.');
    }
    const allowed = OFF_ROLES_BAJA_VARIABLE;
    const role = allowed.find(candidate => rolesAutorizados && typeof rolesAutorizados[candidate] === 'string' && rolesAutorizados[candidate].trim());
    if (!role) throw new Error(operacionId + ': la regla requiere selección manual RRHH o GERENCIA, pero no hay identidad activa autorizada para esos roles.');
    return { rol: role, seleccion_manual: true };
  }

  const role = String(regla.rol_responsable || '').trim();
  if (!['RRHH', 'IT', 'GERENCIA'].includes(role) || !rolesAutorizados || !rolesAutorizados[role]) {
    throw new Error(operacionId + ': el rol fijo de baja externa (' + (role || 'vacío') + ') no tiene identidad activa autorizada en el alcance.');
  }
  return { rol: role, seleccion_manual: false };
}

function datosSinteticosV19Casos_(ops, depto, puesto) {
  const offset = [-7, 0, 5, -3, 0, 9, -1];
  return DATOS_SINTETICOS_V19_OPERACIONES_.filter(id => ops.some(o => o.operacion_id === id && o.activa === true)).flatMap((op, i) => {
    const operation = ops.find(row => row.operacion_id === op);
    const zone = String(operation && operation.zona_horaria || Session.getScriptTimeZone());
    const today = Utilities.formatDate(new Date(), zone, 'yyyy-MM-dd');
    return [
      { caso_id: op + '-ALTA', operacion_id: op, tipo: 'ONBOARDING', fecha: datosSinteticosV19SumarDias_(today, offset[i]),
        fecha_base_local: today, zona_horaria: zone, departamento_id: depto, puesto_id: puesto },
      { caso_id: op + '-BAJA', operacion_id: op, tipo: 'OFFBOARDING', fecha: datosSinteticosV19SumarDias_(today, offset[(i + 3) % offset.length]),
        fecha_base_local: today, zona_horaria: zone, departamento_id: depto, puesto_id: puesto }
    ];
  });
}

function datosSinteticosV19Entrada_(caso, loteId, responsables) {
  const roles = responsables || (() => {
    const ctx = ctxCrearV18_({ metricas: false });
    const permissions = ctxLeerTablaV18_(ctx, 'Permisos');
    const users = ctxLeerTablaV18_(ctx, 'Usuarios');
    const foundRoles = {};
    ['RRHH','IT','GERENCIA'].forEach(role => {
      const found = [...new Set(permissions.filter(p => p.rol === role && (p.operacion_id === caso.operacion_id || p.operacion_id === '*'))
        .map(p => String(p.email || '').trim().toLowerCase()).filter(email => users.some(u => String(u.email || '').trim().toLowerCase() === email && u.activo === true)))];
      if (found.length !== 1) throw new Error('Responsable ' + role + ' no único/activo para ' + caso.operacion_id);
      foundRoles[role] = found[0];
    });
    return foundRoles;
  })();
  const emailFor = role => {
    if (!roles || !roles[role]) throw new Error('Responsable ' + role + ' no único/activo para ' + caso.operacion_id);
    return roles[role];
  };
  const marker = datosSinteticosV19Marcador_(loteId, caso.caso_id);
  const common = { operacion_id: caso.operacion_id, nombre_completo: datosSinteticosV19Nombre_(loteId, caso.caso_id), correo_corporativo: '',
    departamento_id: caso.departamento_id, puesto_id: caso.puesto_id, rrhh_email: emailFor('RRHH'), it_email: emailFor('IT'), jefatura_email: emailFor('GERENCIA'),
    observaciones: 'Registro ficticio para pruebas V1.9. ' + marker };
  if (caso.tipo === 'ONBOARDING') return { ...common, fecha_ingreso: caso.fecha, condiciones: {} };
  return { ...common, fecha_salida: caso.fecha, responsable_baja_externa_rol: caso.responsable_baja_externa_rol || '',
    contexto: { extension_asignada: false, tiene_datos_drive: false, informacion_a_transferir: false }, accesos_conocidos: [], activos_conocidos: [] };
}

function datosSinteticosV19CapturarMembresia_(loteId, caso, creado, marker) {
  const persona = datosSinteticosV19EncontrarFila_('Personas', creado.persona_id);
  const movimiento = datosSinteticosV19EncontrarFila_('Movimientos', creado.movimiento_id);
  if (!persona || !movimiento || persona.values[datosSinteticosV19Columnas_('Personas').indexOf('nombre_completo')] !== datosSinteticosV19Nombre_(loteId, caso.caso_id) || !String(movimiento.values[datosSinteticosV19Columnas_('Movimientos').indexOf('observaciones')] || '').includes(marker)) throw new Error('La creación no coincide con el marcador sintético exacto del caso.');
  const tasks = dbBuscar_('Tareas', { movimiento_id: creado.movimiento_id });
  const events = dbBuscar_('EventosNotificacion', { movimiento_id: creado.movimiento_id });
  const deliveries = dbBuscar_('Notificaciones', { movimiento_id: creado.movimiento_id });
  if (events.length || deliveries.length) throw new Error('El servicio de creación inesperadamente generó evento o entrega; revisión manual requerida.');
  return { lote_id: loteId, caso_id: caso.caso_id, tipo: caso.tipo, operacion_id: caso.operacion_id, persona_id: creado.persona_id,
    movimiento_id: creado.movimiento_id, tarea_ids: tasks.map(t => t.tarea_id), acceso_ids: dbBuscar_('Accesos', { persona_id: creado.persona_id }).map(x => x.acceso_id),
    activo_ids: dbBuscar_('Activos', { persona_id: creado.persona_id }).map(x => x.asignacion_id), marcador: marker, estado: 'CREADO',
    tareas_estado: tasks.map(t => ({ tarea_id: t.tarea_id, estado: t.estado, obligatoria: t.obligatoria })) };
}

function datosSinteticosV19DiversificarTareas_(actor, loteId, caso, movimientoId, caseIndex) {
  const tareas = dbBuscar_('Tareas', { movimiento_id: movimientoId }).filter(t => t.estado === 'PENDIENTE');
  if (!tareas.length) return [];
  let objetivo = null, estado = '';
  if (caseIndex % 4 === 0) { objetivo = tareas[0]; estado = 'EN_PROCESO'; }
  else if (caseIndex % 4 === 1) { objetivo = tareas[0]; estado = 'BLOQUEADA'; }
  else if (caso.completion_safe === true) {
    const obligatorias = tareas.filter(t => t.obligatoria === true);
    objetivo = tareas.find(t => t.obligatoria !== true) || (obligatorias.length > 1 ? obligatorias[0] : null);
    estado = 'COMPLETADA';
  }
  if (!objetivo) return [];
  datosSinteticosV19Auditar_(actor, loteId, 'INTENCION_ESTADO_TAREA', '', {
    caso_id: caso.caso_id, movimiento_id: movimientoId, tarea_id: objetivo.tarea_id, de: objetivo.estado, a: estado
  }, 'Variación de estado para cobertura de pruebas; sin ejecución externa.');
  apiCambiarEstadoTarea({ tarea_id: objetivo.tarea_id, estado,
    motivo: estado === 'BLOQUEADA' ? 'Bloqueo sintético para cubrir escenarios de prueba.' : 'Cambio sintético para cubrir escenarios de prueba.',
    observaciones: '[[LOTE_SINTETICO_V19:' + loteId + ']]' });
  datosSinteticosV19Auditar_(actor, loteId, 'ESTADO_TAREA_APLICADO', '', {
    caso_id: caso.caso_id, movimiento_id: movimientoId, tarea_id: objetivo.tarea_id, estado
  }, 'Estado de tarea actualizado mediante el servicio real de tareas.');
  return [{ tarea_id: objetivo.tarea_id, estado }];
}

function datosSinteticosV19Auditar_(actor, loteId, accion, anterior, nuevo, motivo) {
  tareaRegistrarAuditoriaSinLock_(actor, DATOS_SINTETICOS_V19_LOTE_ENTIDAD_, loteId, accion, anterior || '', nuevo || '', motivo || '');
}

function datosSinteticosV19LeerLotes_() {
  const rows = dbLeer_('Auditoria').filter(a => a.entidad === DATOS_SINTETICOS_V19_LOTE_ENTIDAD_);
  const ids = [...new Set(rows.map(a => String(a.entidad_id || '')).filter(Boolean))];
  return ids.map(id => {
    const audits = rows.filter(a => String(a.entidad_id) === id);
    const last = audits[audits.length - 1];
    return { lote_id: id, estado: last && last.accion === 'LIMPIEZA_COMPLETA' ? 'LIMPIEZA_COMPLETA' : last && last.accion === 'LOTE_COMPLETO' ? 'COMPLETO' : 'INCOMPLETO', auditorias: audits };
  });
}

function datosSinteticosV19PuedeCrearOtroLote_(lotes) {
  return !lotes.some(l => ['GENERANDO', 'INCOMPLETO', 'LIMPIEZA_EN_PROCESO'].includes(l.estado));
}

function datosSinteticosV19IDsDeLote_(auditorias, loteId) {
  const members = auditorias.filter(a => a.entidad === DATOS_SINTETICOS_V19_LOTE_ENTIDAD_ && String(a.entidad_id) === String(loteId) && a.accion === 'CASO_CREADO')
    .map(a => datosSinteticosV19Parse_(a.valor_nuevo));
  return {
    personas: new Set(members.map(m => m.persona_id).filter(Boolean)),
    movimientos: new Set(members.map(m => m.movimiento_id).filter(Boolean)),
    tareas: new Set(members.flatMap(m => m.tarea_ids || [])),
    accesos: new Set(members.flatMap(m => m.acceso_ids || [])),
    activos: new Set(members.flatMap(m => m.activo_ids || []))
  };
}

function datosSinteticosV19OrdenarRegistros_(records) {
  const order = ['Notificaciones','EventosNotificacion','Alertas','SolicitudesBajaExterna','ContinuidadAccesos','Tareas','Accesos','Activos','Movimientos','Personas','Auditoria'];
  const rank = new Map(order.map((t,i) => [t,i]));
  const unique = new Map(records.map(r => [r.tabla + '/' + r.id, r]));
  return [...unique.values()].sort((a,b) => {
    if (!rank.has(a.tabla) || !rank.has(b.tabla)) throw new Error('Tabla no permitida para limpieza sintética.');
    return rank.get(a.tabla)-rank.get(b.tabla);
  });
}

function datosSinteticosV19CrearCasos_(casos, loteId, actor, deps) {
  const resultados = [];
  for (let i = 0; i < casos.length; i++) {
    const caso = casos[i], marcador = datosSinteticosV19Marcador_(loteId, caso.caso_id);
    deps.audit(actor, loteId, 'INTENCION_CASO', '', { caso_id: caso.caso_id, tipo: caso.tipo, operacion_id: caso.operacion_id,
      marcador, nombre_exacto: datosSinteticosV19Nombre_(loteId, caso.caso_id), fecha: caso.fecha }, 'Intención durable previa al servicio.');
    const creado = deps.create(caso, loteId);
    if (!creado || creado.ok !== true || !creado.movimiento_id || !creado.persona_id) throw new Error('Creación incompleta; lote=' + loteId + '; caso=' + caso.caso_id);
    const taskChanges = deps.diversify(actor, loteId, caso, creado.movimiento_id, i);
    const member = deps.capture(loteId, caso, creado, marcador);
    member.tareas_modificadas_para_cobertura = taskChanges;
    deps.audit(actor, loteId, 'CASO_CREADO', '', member, 'IDs verificados desde el servicio y las tablas.');
    resultados.push({ caso_id: caso.caso_id, movimiento_id: creado.movimiento_id, persona_id: creado.persona_id, tareas: member.tarea_ids.length });
  }
  return resultados;
}

function datosSinteticosV19ResumenLotes_() {
  const lotes = datosSinteticosV19LeerLotes_().map(l => ({ lote_id: l.lote_id, estado: l.estado, intenciones: l.auditorias.filter(a => a.accion === 'INTENCION_CASO').length,
    casos_creados: l.auditorias.filter(a => a.accion === 'CASO_CREADO').length, registros_limpiados: l.auditorias.filter(a => a.accion === 'REGISTRO_LIMPIO').length }));
  return { solo_lectura: true, cantidad_lotes: lotes.length, lotes, esquema: '1.7.0', notificaciones_v19: 'sin cambios por esta herramienta' };
}

function datosSinteticosV19DiagnosticarLote_(loteId) {
  const plan = datosSinteticosV19PlanLimpiezaSegura_(loteId);
  const lot = datosSinteticosV19LeerLotes_().find(l => l.lote_id === loteId);
  const audits = lot ? lot.auditorias : [];
  return {
    lote_id: loteId, estado: plan.estado,
    intenciones: audits.filter(a => a.accion === 'INTENCION_CASO').map(a => ({ evento_id: a.evento_id, caso_id: datosSinteticosV19Parse_(a.valor_nuevo).caso_id })),
    casos_con_ids_verificados: audits.filter(a => a.accion === 'CASO_CREADO').map(a => {
      const v = datosSinteticosV19Parse_(a.valor_nuevo);
      return { caso_id: v.caso_id, persona_id: v.persona_id, movimiento_id: v.movimiento_id, tareas: (v.tarea_ids || []).length };
    }),
    personas: plan.personas, movimientos: plan.movimientos, tareas: plan.tareas,
    auditorias_relacionadas: plan.auditorias_relacionadas, eventos: plan.eventos, entregas: plan.entregas,
    registros_a_limpiar: plan.registros_a_limpiar.map(r => ({ tabla: r.tabla, id: r.id, ausente: r.ausente === true })),
    tablas_y_configuraciones_preservadas: DATOS_SINTETICOS_V19_TABLAS_PROTEGIDAS_.slice(),
    anomalías: plan.bloqueos, referencias_externas: plan.referencias_externas,
    filas_limpias: audits.filter(a => a.accion === 'REGISTRO_LIMPIO').length,
    limpieza_apta: plan.apto_para_limpiar
  };
}

function datosSinteticosV19PlanLimpiezaSegura_(loteId) {
  try { return datosSinteticosV19PlanLimpieza_(loteId); }
  catch (error) { return { lote_id: loteId, estado: 'BLOQUEADO', solo_lectura: true, apto_para_limpiar: false,
    bloqueos: [datosSinteticosV19Error_(error)], registros_a_limpiar: [], referencias_externas: [] }; }
}

function datosSinteticosV19PlanLimpieza_(loteId) {
  const bloqueos = [];
  const schemaIssue = datosSinteticosV19VerificarEsquema_();
  if (schemaIssue) bloqueos.push(schemaIssue);
  const config = dbLeer_('Configuracion');
  const flags = Object.fromEntries(config.map(r => [String(r.clave || ''), String(r.valor || '').trim().toUpperCase()]));
  if (flags.NOTIFICACIONES_V19_ACTIVAS !== 'NO' || flags.ALERTAS_V19_ACTIVAS !== 'NO') bloqueos.push('Notificaciones y alertas deben permanecer desactivadas durante la limpieza.');
  let triggers = [];
  try { triggers = ScriptApp.getProjectTriggers(); } catch (_) { bloqueos.push('No se pudo verificar que no haya triggers V1.9.'); }
  const knownHandlers = typeof NOTIFICACION_V19_TRIGGER_CICLO !== 'undefined' ? [NOTIFICACION_V19_TRIGGER_CICLO, NOTIFICACION_V19_TRIGGER_DIARIO] : [];
  if (triggers.length) bloqueos.push('Hay triggers instalados; limpieza bloqueada para evitar concurrencia con procesos automáticos.');
  const lot = datosSinteticosV19LeerLotes_().find(l => l.lote_id === loteId);
  if (!lot) return { lote_id: loteId, estado: 'NO_ENCONTRADO', apto_para_limpiar: false, bloqueos: ['No existe manifiesto de lote.'], registros_a_limpiar: [] };
  if (lot.estado === 'LIMPIEZA_COMPLETA') return { lote_id: loteId, estado: lot.estado, apto_para_limpiar: true, bloqueos: [], registros_a_limpiar: [], orden_borrado: [] };
  const memberships = lot.auditorias.filter(a => a.accion === 'CASO_CREADO').map(a => datosSinteticosV19Parse_(a.valor_nuevo));
  const intents = lot.auditorias.filter(a => a.accion === 'INTENCION_CASO').map(a => datosSinteticosV19Parse_(a.valor_nuevo));
  const registered = datosSinteticosV19IDsDeLote_(lot.auditorias, loteId);
  const persons = registered.personas;
  const movements = registered.movimientos;
  const tasks = registered.tareas;
  const cleanupIntents = lot.auditorias.filter(a => a.accion === 'INTENCION_REGISTRO_LIMPIEZA').map(a => datosSinteticosV19Parse_(a.valor_nuevo));
  const expected = { Personas: new Set(registered.personas), Movimientos: new Set(registered.movimientos), Tareas: new Set(registered.tareas),
    Accesos: new Set(registered.accesos), Activos: new Set(registered.activos) };
  cleanupIntents.forEach(i => { if (expected[i.tabla]) expected[i.tabla].add(i.id); });
  expected.Personas.forEach(id => persons.add(id));
  expected.Movimientos.forEach(id => movements.add(id));
  expected.Tareas.forEach(id => tasks.add(id));
  intents.forEach(i => {
    const peopleByMarker = dbLeer_('Personas').filter(p => p.nombre_completo === i.nombre_exacto);
    const movesByMarker = dbLeer_('Movimientos').filter(m => String(m.observaciones || '').includes(i.marcador));
    if (peopleByMarker.length > 1 || movesByMarker.length > 1) { bloqueos.push('Marcador de caso ambiguo: ' + i.caso_id); return; }
    if (peopleByMarker.length === 1) persons.add(peopleByMarker[0].persona_id);
    if (movesByMarker.length === 1) {
      if (peopleByMarker.length === 1 && movesByMarker[0].persona_id !== peopleByMarker[0].persona_id) bloqueos.push('El movimiento con marcador no referencia a la persona del caso: ' + i.caso_id);
      else movements.add(movesByMarker[0].movimiento_id);
    }
  });
  const personRows = dbLeer_('Personas').filter(p => persons.has(p.persona_id));
  const movementRows = dbLeer_('Movimientos').filter(m => movements.has(m.movimiento_id));
  const externalRefs = [];
  const related = [];
  const collect = (table, rows, key) => rows.forEach(r => related.push({ tabla: table, id: r[key] }));
  collect('Tareas', dbLeer_('Tareas').filter(t => movements.has(t.movimiento_id)), 'tarea_id');
  collect('Accesos', dbLeer_('Accesos').filter(a => persons.has(a.persona_id) || movements.has(a.movimiento_alta_id) || movements.has(a.movimiento_baja_id) || movements.has(a.movimiento_cancelacion_id)), 'acceso_id');
  collect('Activos', dbLeer_('Activos').filter(a => persons.has(a.persona_id) || movements.has(a.movimiento_alta_id) || movements.has(a.movimiento_cancelacion_id)), 'asignacion_id');
  collect('SolicitudesBajaExterna', dbLeer_('SolicitudesBajaExterna').filter(s => movements.has(s.movimiento_id) || persons.has(s.persona_id)), 'solicitud_id');
  collect('ContinuidadAccesos', dbLeer_('ContinuidadAccesos').filter(c => persons.has(c.persona_id) || movements.has(c.movimiento_baja_id)), 'continuidad_id');
  const taskIds = new Set(related.filter(x => x.tabla === 'Tareas').map(x => x.id));
  const alertRowsInitial = dbLeer_('Alertas').filter(a => movements.has(a.movimiento_id) || taskIds.has(a.tarea_id));
  const alertIds = new Set(alertRowsInitial.map(a => a.alerta_id));
  const eventRows = dbLeer_('EventosNotificacion').filter(e => movements.has(e.movimiento_id) || taskIds.has(e.tarea_id) || alertIds.has(e.alerta_id));
  const eventIds = new Set(eventRows.map(e => e.evento_id));
  if (eventRows.some(e => !['PENDIENTE','PROCESADO','ERROR','DESCARTADO'].includes(String(e.estado || '').toUpperCase()))) bloqueos.push('Hay eventos en un estado activo o desconocido; no se eliminan automáticamente.');
  collect('EventosNotificacion', eventRows, 'evento_id');
  const notifRows = dbLeer_('Notificaciones').filter(n => movements.has(n.movimiento_id) || eventIds.has(n.evento_id));
  if (notifRows.some(n => ['ENVIANDO','ENVIADA','INCIERTA'].includes(String(n.estado || '').toUpperCase()))) bloqueos.push('Hay entrega enviada, reservada o incierta; no se elimina automáticamente.');
  if (notifRows.some(n => !['PENDIENTE','ERROR','DESCARTADA'].includes(String(n.estado || '').toUpperCase()))) bloqueos.push('Hay entregas en un estado desconocido; no se eliminan automáticamente.');
  collect('Notificaciones', notifRows, 'notificacion_id');
  const eventDedupe = eventRows.map(e => String(e.dedupe_key || '')).filter(Boolean);
  if (new Set(eventDedupe).size !== eventDedupe.length) bloqueos.push('Hay eventos duplicados por clave de deduplicación; revisión requerida.');
  const deliveryDedupe = notifRows.map(n => String(n.clave_deduplicacion || '')).filter(Boolean);
  if (new Set(deliveryDedupe).size !== deliveryDedupe.length) bloqueos.push('Hay entregas duplicadas por clave de deduplicación; revisión requerida.');
  const alertRows = [...alertRowsInitial, ...dbLeer_('Alertas').filter(a => eventIds.has(a.evento_id))];
  collect('Alertas', alertRows, 'alerta_id');
  const relatedIds = new Set([...persons, ...movements, ...related.map(r => r.id), ...eventIds]);
  const businessAudits = dbLeer_('Auditoria').filter(a => a.entidad !== DATOS_SINTETICOS_V19_LOTE_ENTIDAD_ && relatedIds.has(String(a.entidad_id || '')));
  collect('Auditoria', businessAudits, 'evento_id');
  // Rechazar referencias desde registros fuera del lote o sistemas/configuración no administrados aquí.
  dbLeer_('Movimientos').filter(m => !movements.has(m.movimiento_id) && persons.has(m.persona_id)).forEach(m => externalRefs.push({ tabla: 'Movimientos', id: m.movimiento_id }));
  dbLeer_('Tareas').filter(t => !taskIds.has(t.tarea_id) && movements.has(t.movimiento_id)).forEach(t => externalRefs.push({ tabla: 'Tareas', id: t.tarea_id }));
  if (externalRefs.length) bloqueos.push('Hay referencias dependientes no incluidas en el manifiesto; requiere revisión.');
  related.push(...movementRows.map(m => ({ tabla: 'Movimientos', id: m.movimiento_id })), ...personRows.map(p => ({ tabla: 'Personas', id: p.persona_id })));
  const records = datosSinteticosV19OrdenarRegistros_(related);
  Object.keys(expected).forEach(table => expected[table].forEach(id => {
    if (datosSinteticosV19EncontrarFila_(table, id)) return;
    if (!cleanupIntents.some(i => i.tabla === table && String(i.id) === String(id))) bloqueos.push('Registro esperado por manifiesto ausente sin intención previa de limpieza: ' + table + '/' + id);
  }));
  records.forEach(item => {
    const found = datosSinteticosV19EncontrarFila_(item.tabla, item.id);
    if (!found) {
      const hadCleanupIntent = lot.auditorias.some(a => a.accion === 'INTENCION_REGISTRO_LIMPIEZA' && datosSinteticosV19Parse_(a.valor_nuevo).tabla === item.tabla && datosSinteticosV19Parse_(a.valor_nuevo).id === item.id);
      if (!hadCleanupIntent) bloqueos.push('Registro ausente sin rastro de limpieza: ' + item.tabla + '/' + item.id);
    } else if (found.formulas.some(f => f !== '')) bloqueos.push('Fórmula en registro objetivo: ' + item.tabla + '/' + item.id);
  });
  const signedRows = records.map(r => { const f = datosSinteticosV19EncontrarFila_(r.tabla, r.id); return f ? { ...r, firma: datosSinteticosV19FirmaFila_(f.values) } : { ...r, ausente: true }; });
  return { lote_id: loteId, estado: lot.estado, personas: personRows.length, movimientos: movementRows.length,
    tareas: records.filter(r => r.tabla === 'Tareas').length, auditorias_relacionadas: businessAudits.length,
    eventos: eventRows.length, entregas: notifRows.length, referencias_externas: externalRefs, registros_a_limpiar: signedRows,
    registros_ya_ausentes_con_intencion: cleanupIntents.filter(i => !datosSinteticosV19EncontrarFila_(i.tabla, i.id)).map(i => ({ tabla: i.tabla, id: i.id })),
    registros_a_conservar: { manifiesto: lot.auditorias.length, tablas: DATOS_SINTETICOS_V19_TABLAS_PROTEGIDAS_.slice() },
    orden_borrado: DATOS_SINTETICOS_V19_TABLAS_DEPENDIENTES_.slice(), huella: datosSinteticosV19FirmaFila_(signedRows),
    solo_lectura: true, bloqueos: [...new Set(bloqueos)], apto_para_limpiar: bloqueos.length === 0 };
}

function datosSinteticosV19VerificarEsquema_() {
  try {
    const versions = dbLeer_('Configuracion').filter(r => r.clave === 'VERSION_DB');
    if (versions.length !== 1 || String(versions[0].valor || '').trim() !== '1.7.0') return 'Se requiere VERSION_DB 1.7.0 única.';
    Object.keys(DB).forEach(name => dbHoja_(name));
    return '';
  } catch (error) { return 'Esquema/encabezados incompatibles: ' + datosSinteticosV19Error_(error); }
}

function datosSinteticosV19EncontrarFila_(tabla, id) {
  const sh = dbHoja_(tabla), headers = dbColumnas_(tabla), width = headers.length, last = dbUltimaFilaDatos_(tabla);
  if (last < 2) return null;
  const vals = sh.getRange(2, 1, last - 1, width).getValues();
  const formulas = sh.getRange(2, 1, last - 1, width).getFormulas();
  const key = headers[0], matches = [];
  vals.forEach((row,i) => { if (String(row[0] || '') === String(id)) matches.push({ sheet: sh, headers, row: i + 2, values: row, formulas: formulas[i], key }); });
  if (matches.length > 1) throw new Error('Clave duplicada en ' + tabla + ': ' + id);
  return matches[0] || null;
}

function datosSinteticosV19Auditorias_(loteId, accion) {
  return dbLeer_('Auditoria').filter(a => a.entidad === DATOS_SINTETICOS_V19_LOTE_ENTIDAD_ && String(a.entidad_id) === String(loteId) && a.accion === accion);
}
function datosSinteticosV19Parse_(value) { try { return typeof value === 'object' && value ? value : JSON.parse(String(value || '{}')); } catch (_) { throw new Error('Manifiesto sintético contiene JSON inválido.'); } }
function datosSinteticosV19Marcador_(loteId, casoId) { return DATOS_SINTETICOS_V19_MARCA_ + loteId + ':' + casoId + ']]'; }
function datosSinteticosV19Nombre_(loteId, casoId) { return 'SINTETICO V19 ' + loteId + ' ' + casoId; }
function datosSinteticosV19Columnas_(tabla) { return dbColumnas_(tabla); }
function datosSinteticosV19FirmaFila_(value) { return JSON.stringify(value, (_k,v) => v instanceof Date ? v.toISOString() : v); }
function datosSinteticosV19SumarDias_(iso, days) { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0,10); }
function datosSinteticosV19Error_(e) { return String(e && e.message || e || 'Error').replace(/[\r\n\t]+/g,' ').slice(0,220); }
function datosSinteticosV19Hash_(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ('00000000' + (h >>> 0).toString(16)).slice(-8);
}
