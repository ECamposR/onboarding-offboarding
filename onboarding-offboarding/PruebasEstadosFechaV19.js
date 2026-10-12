function pruebaSincronizacionEstadosV19Pura() {
  const assert = (ok, msg) => { if (!ok) throw new Error('V1.9-D estados: ' + msg); };
  const schemas = {
    Operaciones: DB.Operaciones, Configuracion: DB.Configuracion, Movimientos: DB.Movimientos,
    Tareas: DB.Tareas, Personas: DB.Personas, Auditoria: DB.Auditoria,
    DiasNoLaborales: DB.DiasNoLaborales, Accesos: DB.Accesos, Alertas: DB.Alertas,
    EventosNotificacion: DB.EventosNotificacion, Notificaciones: DB.Notificaciones,
    ReglasNotificacion: DB.ReglasNotificacion, Plantillas: DB.Plantillas
  };
  const matrix = (table, objects) => [schemas[table], ...objects.map(o => schemas[table].map(k => o[k] == null ? '' : o[k]))];
  const ctxFixture = ({ operations, config, movements, tasks, persons, alerts, events, deliveries }) => {
    const data = {
      Operaciones: matrix('Operaciones', operations || []),
      Configuracion: matrix('Configuracion', config || []),
      Movimientos: matrix('Movimientos', movements || []),
      Tareas: matrix('Tareas', tasks || []),
      Personas: matrix('Personas', persons || []),
      Auditoria: matrix('Auditoria', []),
      DiasNoLaborales: matrix('DiasNoLaborales', []),
      Accesos: matrix('Accesos', []),
      Alertas: matrix('Alertas', alerts || []),
      EventosNotificacion: matrix('EventosNotificacion', events || []),
      Notificaciones: matrix('Notificaciones', deliveries || []),
      ReglasNotificacion: matrix('ReglasNotificacion', []),
      Plantillas: matrix('Plantillas', [])
    };
    const sheets = Object.fromEntries(Object.entries(data).map(([n, rows]) => [n, ctxPruebaHojaDBV18_(rows)]));
    const ctx = ctxCrearV18_({ esquemas: schemas, spreadsheetFactory: () => ({ getSheetByName: n => sheets[n] || null }) });
    return { ctx, sheets };
  };
  const op = (id, timezone) => ({ operacion_id: id, activa: true, zona_horaria: timezone });
  const movement = (id, state, date, operation = 'SV-SS', arrival = 'PENDIENTE') => ({
    movimiento_id: id, codigo: id, persona_id: 'P-' + id, tipo: 'ONBOARDING', operacion_id: operation,
    fecha_efectiva: date, estado: state, estado_incorporacion: arrival, cerrado_at: ''
  });
  const person = (id, state = 'PREINGRESO') => ({ persona_id: id, nombre_completo: 'Fixture', correo_corporativo: '', estado_laboral: state });
  const task = (id, mov, state = 'COMPLETADA', required = true, category = 'IT') => ({
    tarea_id: id, movimiento_id: mov, estado: state, obligatoria: required, critica_preingreso: false,
    categoria: category, responsable_email: 'fixture@example.test', observaciones: '', motivo_bloqueo: '',
    completado_at: '', completado_por: ''
  });
  const config = (auto = 'NO', alerts = 'NO') => [
    { clave: 'ESTADOS_LABORALES_V19_AUTO', valor: auto },
    { clave: 'ESTADOS_LABORALES_V19_MOVIMIENTO_PRUEBA', valor: '' },
    { clave: 'ALERTAS_V19_ACTIVAS', valor: alerts },
    { clave: 'ALERTA_ALTA_ACCESOS_DIAS_HABILES', valor: 2 },
    { clave: 'ALERTA_BAJA_ACCESOS_DIAS_HABILES', valor: 1 }
  ];
  const now = new Date('2026-10-08T12:00:00Z');
  const baseOps = [op('SV-SS', 'America/El_Salvador'), op('MX-GPE', 'America/Mexico_City'), op('JP-TYO', 'Asia/Tokyo')];

  // A: ready but future. No date transition.
  let fixture = ctxFixture({ operations: baseOps, config: config('SI'),
    movements: [movement('A', 'LISTO_PARA_INGRESO', '2026-10-09')],
    tasks: [task('TA', 'A')], persons: [person('P-A')] });
  const future = sincronizarEstadosPorFechaV19_(fixture.ctx, { aplicar: true, habilitado: true, ahora: now });
  assert(future.movimientos_elegibles === 0 && ctxLeerTablaV18_(fixture.ctx, 'Personas')[0].estado_laboral === 'PREINGRESO', 'A: fecha futura no cambia estados');

  // B, C and E: same operation date, all dates reached; preserve the V1.8 state engine.
  fixture = ctxFixture({ operations: baseOps, config: config('SI'),
    movements: [movement('B', 'LISTO_PARA_INGRESO', '2026-10-08', 'SV-SS', 'CONFIRMADO'), movement('C', 'PREPARACION', '2026-10-08', 'SV-SS', 'CONFIRMADO'), movement('E', 'LISTO_PARA_INGRESO', '2026-10-01', 'SV-SS', 'CONFIRMADO'), movement('U', 'LISTO_PARA_INGRESO', '2026-10-08')],
    tasks: [task('TB', 'B'), task('TC', 'C', 'EN_PROCESO'), task('TE', 'E'), task('TU', 'U')],
    persons: [person('P-B'), person('P-C'), person('P-E'), person('P-U')] });
  const result = sincronizarEstadosPorFechaV19_(fixture.ctx, { aplicar: true, habilitado: true, ahora: now });
  const movs = new Map(ctxLeerTablaV18_(fixture.ctx, 'Movimientos').map(m => [m.movimiento_id, m]));
  const people = new Map(ctxLeerTablaV18_(fixture.ctx, 'Personas').map(p => [p.persona_id, p]));
  assert(movs.get('B').estado === 'COMPLETADO' && people.get('P-B').estado_laboral === 'ACTIVO', 'confirmación: tareas completas permiten cierre tras fecha');
  assert(movs.get('C').estado === 'POST_INGRESO' && people.get('P-C').estado_laboral === 'ACTIVO', 'confirmación con tareas pendientes conserva POST_INGRESO');
  assert(movs.get('E').estado === 'COMPLETADO' && people.get('P-E').estado_laboral === 'ACTIVO', 'recupera confirmación con fecha pasada varios días');
  assert(movs.get('U').estado === 'PENDIENTE_CONFIRMACION' && people.get('P-U').estado_laboral === 'PREINGRESO', 'fecha alcanzada sin confirmación nunca activa a la persona');
  assert(result.auditorias_creadas === 7, 'audita activaciones confirmadas y estado pendiente de confirmación');
  const auditCount = ctxLeerTablaV18_(fixture.ctx, 'Auditoria').length;
  const repeat = sincronizarEstadosPorFechaV19_(fixture.ctx, { aplicar: true, habilitado: true, ahora: now });
  assert(repeat.transiciones_previstas === 0 && repeat.movimientos_actualizables === 0 && repeat.personas_actualizables === 0 && repeat.auditorias_creadas === 0 && ctxLeerTablaV18_(fixture.ctx, 'Auditoria').length === auditCount, 'segunda ejecución es idempotente y no agrega Auditoría');

  // G/H: terminal records are not recalculated.
  fixture = ctxFixture({ operations: baseOps, config: config('SI'),
    movements: [movement('G', 'COMPLETADO', '2026-10-01'), movement('H', 'CANCELADO', '2026-10-01')],
    tasks: [task('TG', 'G'), task('TH', 'H')], persons: [person('P-G'), person('P-H')] });
  const terminal = sincronizarEstadosPorFechaV19_(fixture.ctx, { aplicar: true, habilitado: true, ahora: now });
  assert(terminal.movimientos_elegibles === 0 && ctxLeerTablaV18_(fixture.ctx, 'Auditoria').length === 0, 'G/H: completado y cancelado quedan intactos');

  // I: the same UTC instant is Oct 7 locally in El Salvador and Oct 8 in Tokyo.
  fixture = ctxFixture({ operations: baseOps, config: config('SI'),
    movements: [movement('I-SV', 'LISTO_PARA_INGRESO', '2026-10-08', 'SV-SS'), movement('I-JP', 'LISTO_PARA_INGRESO', '2026-10-08', 'JP-TYO')],
    tasks: [task('T-I-SV', 'I-SV'), task('T-I-JP', 'I-JP')], persons: [person('P-I-SV'), person('P-I-JP')] });
  const local = sincronizarEstadosPorFechaV19_(fixture.ctx, { ahora: new Date('2026-10-08T05:30:00Z') });
  assert(local.detalle.length === 1 && local.detalle[0].movimiento_id === 'I-JP' && local.detalle[0].hoy_local === '2026-10-08', 'I: evalúa fecha local por zona de operación');

  // M: mutate a task while the worker waits for the lock; recalc sees the fresh state.
  fixture = ctxFixture({ operations: baseOps, config: config('SI'),
    movements: [movement('M', 'PREPARACION', '2026-10-08', 'SV-SS', 'CONFIRMADO')],
    tasks: [task('TM', 'M', 'EN_PROCESO')], persons: [person('P-M')] });
  const lockOriginal = LockService.getScriptLock;
  const taskCol = DB.Tareas.indexOf('estado') + 1;
  let injected = false;
  LockService.getScriptLock = () => ({ tryLock: () => {
    if (!injected) { injected = true; fixture.sheets.Tareas.getRange(2, taskCol, 1, 1).setValues([['COMPLETADA']]); }
    return true;
  }, releaseLock: () => {} });
  try {
    const concurrent = sincronizarEstadosPorFechaV19_(fixture.ctx, { aplicar: true, habilitado: true, ahora: now });
    assert(ctxLeerTablaV18_(fixture.ctx, 'Tareas')[0].estado === 'COMPLETADA' && ctxLeerTablaV18_(fixture.ctx, 'Movimientos')[0].estado === 'COMPLETADO', 'M: revalida tarea bajo lock y no escribe con snapshot viejo');
    assert(concurrent.auditorias_creadas === 2, 'M: registra solo transiciones confirmadas bajo lock');
  } finally { LockService.getScriptLock = lockOriginal; }

  // N: preview cannot call any write helper.
  fixture = ctxFixture({ operations: baseOps, config: config('SI'), movements: [movement('N', 'LISTO_PARA_INGRESO', '2026-10-08')], tasks: [task('TN', 'N')], persons: [person('P-N')] });
  const writeRangeOriginal = ctxEscribirRangoV18_, insertOriginal = ctxInsertarFilasV18_;
  let attemptedWrites = 0;
  ctxEscribirRangoV18_ = () => { attemptedWrites++; throw new Error('dry-run write'); };
  ctxInsertarFilasV18_ = () => { attemptedWrites++; throw new Error('dry-run insert'); };
  try {
    const dry = sincronizarEstadosPorFechaV19_(fixture.ctx, { ahora: now });
    assert(dry.dryRun && dry.transiciones_previstas === 1 && attemptedWrites === 0, 'N: dry-run calcula sin escribir');
  } finally { ctxEscribirRangoV18_ = writeRangeOriginal; ctxInsertarFilasV18_ = insertOriginal; }

  // J/K/L: daily responsibilities have independent flags.
  fixture = ctxFixture({ operations: baseOps, config: config('SI', 'NO'), movements: [movement('J', 'LISTO_PARA_INGRESO', '2026-10-08', 'SV-SS', 'CONFIRMADO')], tasks: [task('TJ', 'J')], persons: [person('P-J')] });
  const dailyStates = mantenimientoDiarioV19({ ctx: fixture.ctx, ahora: now });
  assert(dailyStates.estados_laborales.movimientos_actualizados === 1 && dailyStates.alertas.disabled === true, 'J: estados trabajan con alertas apagadas');
  fixture = ctxFixture({ operations: baseOps, config: config('NO', 'SI') });
  const dailyAlerts = mantenimientoDiarioV19({ ctx: fixture.ctx, ahora: now });
  assert(dailyAlerts.estados_laborales.disabled === true && dailyAlerts.alertas.disabled === false, 'K: alertas corren con sincronización apagada');
  fixture = ctxFixture({ operations: baseOps, config: config('NO', 'NO'), movements: [movement('L', 'LISTO_PARA_INGRESO', '2026-10-08')], tasks: [task('TL', 'L')], persons: [person('P-L')] });
  const dailyOff = mantenimientoDiarioV19({ ctx: fixture.ctx, ahora: now });
  assert(dailyOff.estados_laborales.disabled === true && dailyOff.alertas.disabled === true && ctxLeerTablaV18_(fixture.ctx, 'Auditoria').length === 0, 'L: ambos flags apagados no escriben');
  fixture = ctxFixture({ operations: baseOps, config: config('SI', 'SI'),
    movements: [movement('FAIL', 'LISTO_PARA_INGRESO', '2026-10-08')],
    tasks: [task('T-FAIL', 'FAIL')], persons: [person('P-FAIL')] });
  const originalAlertEvaluator = alertasV19Evaluar_;
  const originalLock = LockService.getScriptLock;
  LockService.getScriptLock = () => ({ tryLock: () => false, releaseLock: () => {} });
  try {
    alertasV19Evaluar_ = () => ({ disabled: false, evaluado: true });
    const failedState = mantenimientoDiarioV19({ ctx: fixture.ctx, ahora: now });
    assert(failedState.errores.includes('falló sincronización de estados') && failedState.alertas.evaluado, 'un fallo de sincronización no impide evaluación de alertas habilitada');
  } finally { alertasV19Evaluar_ = originalAlertEvaluator; LockService.getScriptLock = originalLock; }

  // O: current selector contract remains ACTIVO + no open movement + visible operation.
  const elegible = (laboral, list, visible) => webPersonasActivasV18_({
    personas: [{ persona_id: 'P', nombre_completo: 'Test', estado_laboral: laboral }],
    movimientosPorPersona: new Map([['P', list]])
  }, visible.map(operacion_id => ({ operacion_id }))).length === 1;
  assert(!elegible('PREINGRESO', [movement('O1', 'LISTO_PARA_INGRESO', '2026-10-08')], ['SV-SS']) && !elegible('ACTIVO', [movement('O2', 'POST_INGRESO', '2026-10-08')], ['SV-SS']), 'O: mantiene exclusión de PREINGRESO y movimientos abiertos');
  assert(elegible('ACTIVO', [movement('O3', 'COMPLETADO', '2026-10-08', 'MX-GPE')], ['MX-GPE']) && !elegible('ACTIVO', [movement('O4', 'COMPLETADO', '2026-10-08', 'MX-GPE')], ['SV-SS']), 'O: conserva alcance por operación autorizada');

  return { ok: true };
}
