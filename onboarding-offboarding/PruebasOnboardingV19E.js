function pruebaOnboardingV19EPura() {
  const assert = (ok, msg) => { if (!ok) throw new Error('V1.9-E: ' + msg); };
  const task = (id, state) => ({ tarea_id: id, movimiento_id: 'M1', estado: state, obligatoria: true, origen: 'PLANTILLA', plantilla_id: 'TPL1', fecha_limite: '2026-10-10' });
  const baseMove = (patch) => ({ movimiento_id: 'M1', codigo: 'ONB-2026-0001', tipo: 'ONBOARDING', operacion_id: 'SV-SS', persona_id: 'P1', fecha_efectiva: new Date('2026-10-12T12:00:00Z'), estado: 'LISTO_PARA_INGRESO', estado_incorporacion: 'PENDIENTE', cerrado_at: '', ...patch });
  const fixtureTask = task('T1', 'COMPLETADA');
  assert(tareaCalcularEstadoOnboarding_(baseMove(), [fixtureTask], 'UTC', '2026-10-11') === 'LISTO_PARA_INGRESO', 'tareas completas con fecha futura no confirman ingreso');
  const pendingConfirmState = tareaCalcularEstadoOnboarding_(baseMove(), [fixtureTask], 'UTC', '2026-10-12');
  assert(pendingConfirmState === 'PENDIENTE_CONFIRMACION', 'fecha alcanzada no activa ni completa sin confirmación: ' + pendingConfirmState);
  assert(tareaCalcularEstadoOnboarding_(baseMove({ estado_incorporacion: 'NO_SE_PRESENTO' }), [fixtureTask], 'UTC', '2026-10-12') === 'INGRESO_NO_REALIZADO', 'no presentación permanece explícita');
  assert(tareaCalcularEstadoOnboarding_(baseMove({ estado_incorporacion: 'CONFIRMADO' }), [task('T1', 'EN_PROCESO')], 'UTC', '2026-10-12') === 'POST_INGRESO', 'ingreso confirmado puede tener tareas posteriores pendientes');
  assert(tareaCalcularEstadoOnboarding_(baseMove({ estado_incorporacion: 'CONFIRMADO' }), [fixtureTask], 'UTC', '2026-10-12') === 'COMPLETADO', 'ingreso confirmado y tareas resueltas puede cerrar');
  assert(DB.Movimientos.includes('estado_incorporacion') && INSTALADOR_SCHEMAS_V19_E_.Movimientos.length < DB.Movimientos.length, 'schema actual reconoce explícitamente migración del modelo anterior');
  const legacyHeaders = INSTALADOR_SCHEMAS_V19_E_.Movimientos.slice();
  const legacyRow = ['M-LEG', 'ONB-LEG', 'P-LEG', 'ONBOARDING', 'SV-SS', '', '', 'GENERAL', '', '', '', new Date('2026-10-01T12:00:00Z'), new Date(), 'admin@example.test', 'LISTO_PARA_INGRESO', '', '', ''];
  const legacySheet = pruebaHojaMigracionV19E_([legacyHeaders, legacyRow]);
  instaladorMigrarAppendV19E_(legacySheet, 'Movimientos', legacyHeaders, DB.Movimientos);
  const migrated = legacySheet.getRange(2, 1, 1, DB.Movimientos.length).getValues()[0];
  assert(migrated[DB.Movimientos.indexOf('movimiento_id')] === 'M-LEG' && migrated[DB.Movimientos.indexOf('fecha_efectiva')].getTime() === legacyRow[11].getTime() && migrated[DB.Movimientos.indexOf('estado_incorporacion')] === 'PENDIENTE' && migrated[DB.Movimientos.indexOf('fecha_incorporacion_real')] === '', 'migración conserva IDs/fecha programada y no infiere confirmación por fecha pasada');
  const writesAfterMigration = legacySheet.getWriteCount();
  instaladorMigrarAppendV19E_(legacySheet, 'Movimientos', legacyHeaders, DB.Movimientos);
  assert(legacySheet.getWriteCount() === writesAfterMigration, 'migración repetida no vuelve a escribir');

  const badPersonHeaders = Array.from({ length: DB.Personas.length }, (_, i) => 'schema_desconocido_' + i);
  const badPersonSheet = pruebaHojaMigracionV19E_([badPersonHeaders], 'Personas');
  const preflightLegacy = pruebaHojaMigracionV19E_([legacyHeaders, legacyRow]);
  const preflightSheets = [preflightLegacy, badPersonSheet];
  let preflightError = '';
  try {
    verificarDestino_({
      getSheets: () => preflightSheets,
      getSheetByName: name => preflightSheets.find(sheet => sheet.getName() === name) || null
    });
  } catch (error) {
    preflightError = error.message;
  }
  assert(/estructura de "Personas"/.test(preflightError), 'preflight V1.9-E rechaza otra hoja desconocida: ' + preflightError);
  assert(preflightLegacy.getWriteCount() === 0 && badPersonSheet.getWriteCount() === 0, 'preflight global no aplica migración reconocida antes de detectar schema desconocido');

  const names = ['dbBuscar_', 'dbPorId_', 'dbLeer_', 'tareaActualizarSinLock_', 'tareaRegistrarAuditoriaSinLock_', 'tareaRecalcularMovimientoSinLock_', 'authExigirAlguno_', 'ctxCrearV18_', 'ctxLeerTablaV18_', 'notificacionV19EncolarNegocioSeguro_', 'apiWebDetalleMovimiento', 'calendarioV19HoyOperacion_', 'movFechaLimite_'];
  const saved = Object.fromEntries(names.map(n => [n, globalThis[n]]));
  const oldFlush = SpreadsheetApp.flush;
  const state = {
    operations: [{ operacion_id: 'SV-SS', zona_horaria: 'UTC', activa: true }],
    movements: [baseMove()], people: [{ persona_id: 'P1', estado_laboral: 'PREINGRESO' }],
    tasks: [fixtureTask], accesses: [], assets: [], templates: [{ plantilla_id: 'TPL1', desfase_dias: -2 }], audits: [], events: [], now: '2026-10-12', authorized: true,
    failUpdateTable: '', failDetailOnce: false
  };
  const eventsBefore = () => state.events.length;
  dbBuscar_ = (table, filter) => {
    const rows = ({ Operaciones: state.operations, Movimientos: state.movements, Personas: state.people, Tareas: state.tasks, Accesos: state.accesses, Activos: state.assets, Plantillas: state.templates })[table] || [];
    return rows.filter(r => !filter || Object.keys(filter).every(k => r[k] === filter[k]));
  };
  dbLeer_ = table => table === 'Plantillas' ? state.templates : [];
  dbPorId_ = (table, key, value) => dbBuscar_(table, { [key]: value })[0] || null;
  tareaActualizarSinLock_ = (table, key, id, changes) => {
    if (state.failUpdateTable === table) { state.failUpdateTable = ''; throw new Error('simulated pre-commit write failure'); }
    const row = dbPorId_(table, key, id); if (!row) throw new Error('missing row'); Object.assign(row, changes); return row;
  };
  tareaRegistrarAuditoriaSinLock_ = (...args) => { state.audits.push(args); };
  tareaRecalcularMovimientoSinLock_ = id => {
    const m = dbPorId_('Movimientos', 'movimiento_id', id);
    m.estado = tareaCalcularEstadoOnboarding_(m, dbBuscar_('Tareas', { movimiento_id: id }), 'UTC', state.now);
    if (m.estado === 'COMPLETADO') m.cerrado_at = new Date('2026-10-12T12:00:00Z');
    return m;
  };
  authExigirAlguno_ = (roles, operation) => {
    const email = state.actor || 'rrhh@example.test';
    const role = ({ 'rrhh@example.test': 'RRHH', 'it@example.test': 'IT', 'gerencia@example.test': 'GERENCIA', 'admin@example.test': 'ADMIN' })[email] || 'RRHH';
    if (!state.authorized || !roles.includes(role)) throw new Error('No tenés permisos suficientes');
    return { email, permisos: [{ rol: role, operacion_id: role === 'ADMIN' ? '*' : operation }] };
  };
  ctxCrearV18_ = () => ({ fixture: true });
  ctxLeerTablaV18_ = (_ctx, table) => ({ Tareas: state.tasks, Accesos: state.accesses, Activos: state.assets }[table] || []);
  calendarioV19HoyOperacion_ = () => state.now;
  notificacionV19EncolarNegocioSeguro_ = (_ctx, entry) => {
    const existing = state.events.find(e => e.dedupe_key === entry.dedupe_key);
    if (existing) return { ok: true, creado: false, evento_id: existing.evento_id };
    state.events.push(entry); return { ok: true, creado: true };
  };
  apiWebDetalleMovimiento = id => {
    if (state.failDetailOnce) { state.failDetailOnce = false; throw new Error('simulated detail build failure after commit'); }
    const movement = dbPorId_('Movimientos', 'movimiento_id', id);
    const person = dbPorId_('Personas', 'persona_id', movement.persona_id);
    return { movimiento: { ...movement, cerrado_at: movement.cerrado_at instanceof Date ? Utilities.formatDate(movement.cerrado_at, 'UTC', 'yyyy-MM-dd HH:mm:ss') : movement.cerrado_at || '' }, persona: { ...person }, tareas: dbBuscar_('Tareas', { movimiento_id: id }).map(x => ({ ...x })), accesos: state.accesses.map(x => ({ ...x })), activos: state.assets.map(x => ({ ...x })) };
  };
  movFechaLimite_ = (date, offset) => offset === '' || offset == null ? '' : '2026-10-08';
  SpreadsheetApp.flush = () => {};

  try {
    state.operations = [];
    let missingOperation = false;
    try { onbV19Operacion_(baseMove()); } catch (error) { missingOperation = /No se encontró la operación/.test(error.message); }
    assert(missingOperation, 'operación inexistente produce un error controlado');
    state.operations = [{ operacion_id: 'SV-SS', zona_horaria: 'UTC', activa: true }];
    state.authorized = false;
    let denied = false;
    try { apiWebConfirmarIngresoV19({ movimiento_id: 'M1', fecha_real: '2026-10-12' }); } catch (_) { denied = true; }
    assert(denied, 'usuario sin RRHH/ADMIN no puede confirmar incorporación');
    state.authorized = true;
    let futureDateRejected = false;
    try { apiWebConfirmarIngresoV19({ movimiento_id: 'M1', fecha_real: '2026-10-20' }); } catch (error) { futureDateRejected = /no puede ser futura/.test(error.message); }
    assert(futureDateRejected && state.movements[0].estado_incorporacion === 'PENDIENTE', 'la validación backend sigue rechazando fechas reales futuras aunque el formulario proponga una fecha');
    let staleScheduleRejected = false;
    try { apiWebConfirmarIngresoV19({ movimiento_id: 'M1', fecha_real: '2026-10-12', fecha_programada_esperada: '2026-10-11' }); } catch (error) { staleScheduleRejected = /fecha programada cambió/.test(error.message); }
    assert(staleScheduleRejected && state.movements[0].estado_incorporacion === 'PENDIENTE', 'backend rechaza confirmación basada en fecha programada obsoleta sin escribir');
    let result = apiWebConfirmarIngresoV19({ movimiento_id: 'M1', fecha_real: '2026-10-12' });
    assert(result.accion === 'INGRESO_CONFIRMADO' && state.people[0].estado_laboral === 'ACTIVO', 'confirmación autorizada activa persona explícitamente');
    assert(state.movements[0].fecha_efectiva instanceof Date && tareaFechaISOZona_(state.movements[0].fecha_efectiva, 'UTC') === '2026-10-12' && state.movements[0].fecha_incorporacion_real instanceof Date, 'fecha programada no se sobrescribe con fecha real');
    assert(state.movements[0].estado === 'COMPLETADO' && state.events[0].evento_codigo === 'INGRESO_CONFIRMADO', 'recalcula y encola confirmación posterior al commit');
    const auditCount = state.audits.length, eventCount = eventsBefore();
    result = apiWebConfirmarIngresoV19({ movimiento_id: 'M1', fecha_real: '2026-10-12' });
    assert(result.accion === 'SIN_CAMBIOS' && state.audits.length === auditCount && eventsBefore() === eventCount, 'confirmación repetida idempotente');
    const confirmedMovementM1 = state.movements[0];
    state.movements = [baseMove({ movimiento_id: 'M6', codigo: 'ONB-2026-0006', persona_id: 'P6', estado_incorporacion: 'PENDIENTE' })];
    state.people = [{ persona_id: 'P6', estado_laboral: 'PREINGRESO' }];
    state.tasks = Array.from({ length: 12 }, (_, i) => ({ ...task('T6-' + i, 'PENDIENTE'), movimiento_id: 'M6' }));
    state.tasks.slice(0, 5).forEach((t, i) => Object.assign(t, { categoria: 'CREDENCIALES', sistema_id: 'SYS-' + i }));
    state.accesses = [];
    const noRowsSummary = onbV19PreparacionResumen_({}, state.movements[0]);
    assert(noRowsSummary.accesos_habilitados_count === 0 && noRowsSummary.accesos_total_count === 5, 'cinco sistemas requeridos sin filas de Accesos se resumen como 0 de 5');
    state.accesses = Array.from({ length: 5 }, (_, i) => ({ acceso_id: 'A6-' + i, persona_id: 'P6', movimiento_alta_id: 'M6', sistema_id: 'SYS-' + i, estado: i < 3 ? 'HABILITADO' : 'RECIBIDO' }));
    const partialAccessSummary = onbV19PreparacionResumen_({}, state.movements[0]);
    assert(partialAccessSummary.accesos_habilitados_count === 3 && partialAccessSummary.accesos_total_count === 5, 'solo sistemas HABILITADO cuentan: tres de cinco, no credenciales RECIBIDO');
    const otherProfileSummary = onbV19PreparacionResumen_({}, state.movements[0]);
    state.tasks = state.tasks.filter(t => t.categoria !== 'CREDENCIALES' || ['SYS-0', 'SYS-1', 'SYS-2'].includes(t.sistema_id));
    const differentProfileSummary = onbV19PreparacionResumen_({}, state.movements[0]);
    assert(otherProfileSummary.accesos_total_count === 5 && differentProfileSummary.accesos_total_count === 3, 'total requerido varía según sistemas de credenciales del perfil');
    state.tasks = Array.from({ length: 12 }, (_, i) => ({ ...task('T6-' + i, 'PENDIENTE'), movimiento_id: 'M6', ...(i < 5 ? { categoria: 'CREDENCIALES', sistema_id: 'SYS-' + i } : {}) }));
    state.assets = [{ asignacion_id: 'AS6', persona_id: 'P6', movimiento_alta_id: 'M6', tipo_activo: 'LAPTOP', identificador: 'EQ6', estado: 'ASIGNADO' }];
    result = apiWebConfirmarIngresoV19({ movimiento_id: 'M6', fecha_real: '2026-10-12' });
    const pendingEvent = state.events.find(e => e.dedupe_key === 'INGRESO_CONFIRMADO:M6');
    const pendingPayload = pendingEvent && pendingEvent.datos_json;
    assert(state.people[0].estado_laboral === 'ACTIVO' && state.movements[0].estado === 'POST_INGRESO' && state.movements[0].estado_incorporacion === 'CONFIRMADO', 'ingreso confirmado con obligaciones pendientes conserva POST_INGRESO y activa a la persona');
    assert(state.tasks.every(t => t.estado === 'PENDIENTE') && pendingPayload.obligatorias_pendientes_count === 12 && pendingPayload.accesos_habilitados_count === 3 && pendingPayload.accesos_total_count === 5 && pendingPayload.equipo_estado === 'ASIGNADO', 'confirmación conserva tareas y añade resumen no sensible de preparación al evento');
    state.accesses = []; state.assets = [];
    state.movements = [baseMove({ movimiento_id: 'M5', codigo: 'ONB-2026-0005', persona_id: 'P5' })];
    state.people = [{ persona_id: 'P5', estado_laboral: 'PREINGRESO' }];
    state.tasks = [task('T5', 'COMPLETADA')]; state.tasks[0].movimiento_id = 'M5';
    state.failUpdateTable = 'Movimientos';
    let preCommitFailed = false;
    try { apiWebConfirmarIngresoV19({ movimiento_id: 'M5', fecha_real: '2026-10-12' }); } catch (_) { preCommitFailed = true; }
    assert(preCommitFailed && state.people[0].estado_laboral === 'PREINGRESO' && state.movements[0].estado_incorporacion === 'PENDIENTE' && !state.events.some(e => e.dedupe_key === 'INGRESO_CONFIRMADO:M5'), 'fallo previo a la primera escritura no activa ni encola');
    const auditsBeforeM5 = state.audits.length;
    const eventsBeforeM5 = eventsBefore();
    state.failDetailOnce = true;
    let responseFailedAfterCommit = false;
    try { apiWebConfirmarIngresoV19({ movimiento_id: 'M5', fecha_real: '2026-10-12' }); } catch (_) { responseFailedAfterCommit = true; }
    assert(responseFailedAfterCommit && state.people[0].estado_laboral === 'ACTIVO' && state.movements[0].estado_incorporacion === 'CONFIRMADO' && state.movements[0].estado === 'COMPLETADO', 'fallo al construir detalle ocurrió después del commit de negocio');
    assert(state.audits.length === auditsBeforeM5 + 2 && eventsBefore() === eventsBeforeM5 + 1, 'commit posterior conserva una auditoría por persona/movimiento y un evento');
    result = apiWebConfirmarIngresoV19({ movimiento_id: 'M5', fecha_real: '2026-10-12' });
    assert(result.accion === 'SIN_CAMBIOS' && result.detalle.movimiento.estado === 'COMPLETADO' && state.audits.length === auditsBeforeM5 + 2 && eventsBefore() === eventsBeforeM5 + 1, 'reintento recupera estado final sin escrituras duplicadas');
    state.movements = [confirmedMovementM1, state.movements[0]];
    state.people = [{ persona_id: 'P1', estado_laboral: 'ACTIVO' }, { persona_id: 'P5', estado_laboral: 'ACTIVO' }];
    let cancelConfirmed = false;
    try { apiWebSolicitarCancelacionIngresoV19({ movimiento_id: 'M1', motivo_codigo: 'DECISION_EMPRESA' }); } catch (_) { cancelConfirmed = true; }
    assert(cancelConfirmed && state.movements[0].estado === 'COMPLETADO', 'onboarding confirmado no se puede cancelar; requiere offboarding');

    state.movements = [baseMove({ movimiento_id: 'M2', codigo: 'ONB-2026-0002', persona_id: 'P2' })];
    state.people = [{ persona_id: 'P2', estado_laboral: 'PREINGRESO' }];
    state.tasks = [task('T2', 'PENDIENTE')]; state.tasks[0].movimiento_id = 'M2';
    result = apiWebRegistrarNoPresentacionV19({ movimiento_id: 'M2' });
    assert(result.accion === 'NO_SE_PRESENTO' && state.people[0].estado_laboral === 'PREINGRESO' && state.movements[0].estado === 'INGRESO_NO_REALIZADO', 'no-show conserva PREINGRESO sin cerrar ni borrar');
    const noShowEvents = eventsBefore();
    apiWebRegistrarNoPresentacionV19({ movimiento_id: 'M2' });
    assert(eventsBefore() === noShowEvents, 'no-show repetido no duplica evento');
    const noShowAudit = state.audits.length;
    state.now = '2026-10-11';
    let earlyNoShow = false;
    try { apiWebRegistrarNoPresentacionV19({ movimiento_id: 'M2' }); } catch (_) { earlyNoShow = true; }
    state.now = '2026-10-12';
    assert(earlyNoShow && state.audits.length === noShowAudit, 'no-show antes de la fecha programada rechaza sin escribir');
    result = apiWebReprogramarIngresoV19({ movimiento_id: 'M2', fecha_nueva: '2026-10-20', motivo: 'nuevo intento' });
    assert(result.accion === 'REPROGRAMADO' && state.movements[0].estado_incorporacion === 'PENDIENTE' && state.movements[0].fecha_efectiva instanceof Date, 'reprogramación reinicia el intento y conserva tarea');
    assert(state.tasks[0].fecha_limite === '2026-10-08' && state.events.at(-1).evento_codigo === 'FECHA_EFECTIVA_CAMBIADA', 'actualiza fecha límite de tarea de plantilla y encola ambas fechas');
    const afterReschedule = { audits: state.audits.length, events: eventsBefore(), due: state.tasks[0].fecha_limite };
    result = apiWebReprogramarIngresoV19({ movimiento_id: 'M2', fecha_nueva: '2026-10-20' });
    assert(result.accion === 'SIN_CAMBIOS' && state.audits.length === afterReschedule.audits && eventsBefore() === afterReschedule.events && state.tasks[0].fecha_limite === afterReschedule.due, 'reprogramación idéntica es idempotente');

    state.movements = [baseMove({ movimiento_id: 'M3', codigo: 'ONB-2026-0003', persona_id: 'P3' })];
    state.people = [{ persona_id: 'P3', estado_laboral: 'PREINGRESO' }];
    state.tasks = Array.from({ length: 7 }, (_, i) => ({ ...task('T3-' + i, 'PENDIENTE'), movimiento_id: 'M3' }));
    state.accesses = [{ acceso_id: 'A1', persona_id: 'P3', movimiento_alta_id: 'M3', sistema_id: 'CORREO', estado: 'HABILITADO' },
      ...Array.from({ length: 4 }, (_, i) => ({ acceso_id: 'A3-' + i, persona_id: 'P3', movimiento_alta_id: 'M3', sistema_id: 'SYS-' + i, estado: 'REPORTADO' }))];
    state.assets = [{ asignacion_id: 'AS1', persona_id: 'P3', movimiento_alta_id: 'M3', estado: 'ASIGNADO' }];
    result = apiWebSolicitarCancelacionIngresoV19({ movimiento_id: 'M3', motivo_codigo: 'DECISION_EMPRESA', detalle: 'prueba' });
    assert(result.accion === 'CANCELACION_EN_PROCESO' && state.movements[0].estado === 'CANCELACION_EN_PROCESO', 'solicitud de cancelación permanece en proceso por seguridad');
    assert(result.detalle.movimiento.cerrado_at === '', 'la cancelación en proceso no presenta una fecha de cierre todavía');
    assert(state.accesses[0].estado === 'BAJA_SOLICITADA' && state.accesses[0].movimiento_cancelacion_id === 'M3' && state.assets[0].estado === 'ASIGNADO', 'solicita revocación sin fingir que el acceso se revocó ni el equipo se devolvió');
    assert(state.accesses.slice(1).every(a => a.estado === 'REPORTADO') && state.tasks.length === 7 && state.tasks.every(t => t.estado === 'PENDIENTE'), 'cancelación conserva cuatro accesos REPORTADO y las siete tareas pendientes como historial');
    assert(state.events.at(-1).evento_codigo === 'CANCELACION_INICIADA', 'notifica solo inicio de cancelación');
    const processEventCount = eventsBefore();
    apiWebSolicitarCancelacionIngresoV19({ movimiento_id: 'M3', motivo_codigo: 'DECISION_EMPRESA' });
    assert(eventsBefore() === processEventCount, 'repetir solicitud en proceso no duplica aviso');
    state.actor = 'gerencia@example.test';
    let wrongAccessRoleRejected = false;
    try { apiWebResolverAccesoCancelacionV19({ movimiento_id: 'M3', acceso_id: 'A1' }); } catch (error) { wrongAccessRoleRejected = /permisos/.test(error.message); }
    assert(wrongAccessRoleRejected && state.accesses[0].estado === 'BAJA_SOLICITADA', 'Gerencia no puede confirmar revocación reservada a IT');
    state.actor = 'it@example.test';
    apiWebResolverAccesoCancelacionV19({ movimiento_id: 'M3', acceso_id: 'A1' });
    assert(state.movements[0].estado === 'CANCELACION_EN_PROCESO' && state.assets[0].estado === 'ASIGNADO' && state.accesses.slice(1).every(a => a.estado === 'REPORTADO') && state.tasks.every(t => t.estado === 'PENDIENTE'), 'resolver CORREO no resuelve laptop, no cambia otros accesos ni altera tareas');
    let wrongAssetRoleRejected = false;
    try { apiWebResolverActivoCancelacionV19({ movimiento_id: 'M3', asignacion_id: 'AS1', resultado: 'NO_ENTREGADO' }); } catch (error) { wrongAssetRoleRejected = /permisos/.test(error.message); }
    assert(wrongAssetRoleRejected && state.assets[0].estado === 'ASIGNADO', 'IT no puede confirmar recuperación o liberación reservada a Gerencia');
    state.actor = 'gerencia@example.test';
    result = apiWebResolverActivoCancelacionV19({ movimiento_id: 'M3', asignacion_id: 'AS1', resultado: 'NO_ENTREGADO' });
    assert(result.accion === 'CANCELADO' && state.movements[0].estado === 'CANCELADO' && state.people[0].estado_laboral === 'PREINGRESO', 'cierra solo después de resolver acceso y equipo sin crear offboarding');
    assert(result.detalle.movimiento.cerrado_at === Utilities.formatDate(state.movements[0].cerrado_at, 'UTC', 'yyyy-MM-dd HH:mm:ss'), 'la respuesta inmediata incluye la fecha de cierre persistida y serializada del movimiento cancelado');
    assert(state.assets[0].estado === 'NO_ENTREGADO' && !state.assets[0].fecha_devolucion && state.events.at(-1).evento_codigo === 'MOVIMIENTO_CANCELADO', 'no reporta devolución física para equipo no entregado');
    assert(state.tasks.length === 7 && state.tasks.every(t => t.estado === 'PENDIENTE'), 'cierre preserva los estados históricos de preparación de tareas');
    const finalEvents = eventsBefore();
    assert(finalEvents >= 2, 'eventos de cancelación conservan ambas transiciones');
    const cancelEventCount = eventsBefore();
    state.actor = 'rrhh@example.test';
    result = apiWebSolicitarCancelacionIngresoV19({ movimiento_id: 'M3', motivo_codigo: 'DECISION_EMPRESA' });
    assert(result.accion === 'SIN_CAMBIOS' && eventsBefore() === cancelEventCount, 'reintento de cancelación terminal no duplica eventos');

    state.movements = [baseMove({ movimiento_id: 'M4', codigo: 'ONB-2026-0004', persona_id: 'P4' })];
    state.actor = 'rrhh@example.test';
    state.people = [{ persona_id: 'P4', estado_laboral: 'PREINGRESO' }];
    state.tasks = []; state.accesses = []; state.assets = [];
    let prematureNoShowReason = false;
    try { apiWebSolicitarCancelacionIngresoV19({ movimiento_id: 'M4', motivo_codigo: 'NO_SE_PRESENTO' }); } catch (_) { prematureNoShowReason = true; }
    assert(prematureNoShowReason && state.movements[0].estado === 'LISTO_PARA_INGRESO', 'motivo no presentado exige registrar primero el resultado');
    result = apiWebSolicitarCancelacionIngresoV19({ movimiento_id: 'M4', motivo_codigo: 'DECISION_EMPRESA' });
    assert(result.accion === 'CANCELADO' && state.movements[0].estado === 'CANCELADO', 'cancelación sin obligaciones de seguridad se cierra inmediatamente');
    return { ok: true };
  } finally {
    names.forEach(n => { globalThis[n] = saved[n]; });
    SpreadsheetApp.flush = oldFlush;
  }
}

function pruebaHojaMigracionV19E_(initial, name) {
  const rows = initial.map(r => r.slice());
  let width = rows[0].length;
  let writes = 0;
  const last = () => { for (let i = rows.length - 1; i >= 0; i--) if (rows[i].some(v => v !== '' && v != null)) return i + 1; return 0; };
  return {
    getName: () => name || 'Movimientos',
    getWriteCount: () => writes,
    getMaxColumns: () => width,
    getMaxRows: () => Math.max(100, rows.length),
    getLastRow: last,
    insertColumnsAfter: (_after, count) => { width += count; rows.forEach(r => { while (r.length < width) r.push(''); }); },
    getRange: (row, col, height, widthRange) => ({
      getValues: () => Array.from({ length: height }, (_, y) => Array.from({ length: widthRange }, (_, x) => rows[row - 1 + y] && rows[row - 1 + y][col - 1 + x] !== undefined ? rows[row - 1 + y][col - 1 + x] : '')),
      setValues: values => { writes++; values.forEach((line, y) => { if (!rows[row - 1 + y]) rows[row - 1 + y] = Array(width).fill(''); line.forEach((v, x) => { rows[row - 1 + y][col - 1 + x] = v; }); }); }
    })
  };
}
