function pruebaSalidaEfectivaV19Pura() {
  const assert = (ok, message) => { if (!ok) throw new Error('Salida efectiva V1.9: ' + message); };
  const movement = { movimiento_id: 'OFF-FIXTURE', tipo: 'OFFBOARDING', operacion_id: 'SV-SS',
    estado: 'EN_BAJA', fecha_efectiva: '2026-10-20', estado_laboral: 'ACTIVO' };
  const authorization = { comprobada: true, accion: 'CONFIRMAR_SALIDA_EFECTIVA', operacion_id: 'SV-SS',
    usuario_id: 'U-RRHH', email: 'rrhh@example.test', usuario_activo: true,
    permiso_y_alcance_validos: true, rol_resuelto: 'RRHH' };
  const request = { fecha_salida_real: '2026-10-28', hoy_operacion: '2026-10-28' };

  // La fecha prevista ya llegó, pero no constituye por sí sola confirmación ni mutación.
  assert(movement.fecha_efectiva <= request.hoy_operacion && !movement.fecha_salida_real_confirmada,
    'fecha prevista alcanzada permanece sin confirmación explícita');
  const ready = salidaEfectivaV19EvaluarConfirmacionPura_(movement, request, authorization);
  assert(ready.decision === 'LISTA_PARA_PERSISTENCIA_FUTURA' && ready.persistir === false && ready.encolar === false,
    'confirmación autorizada produce únicamente un plan puro');
  assert(ready.fecha_salida_prevista === '2026-10-20' && ready.fecha_salida_real === '2026-10-28' &&
    ready.confirmado_por_usuario_id === 'U-RRHH' && ready.cambios_propuestos.salida_efectiva_confirmada_at,
    'separación entre fecha prevista, fecha real, identidad y timestamp');
  assert(ready.no_cerrar_movimiento && ready.no_completar_tareas && ready.no_modificar_accesos &&
    ready.no_depende_de_jefatura && movement.estado === 'EN_BAJA' && !movement.fecha_salida_real_confirmada,
    'no cierra ni muta persona, tareas, accesos o jefatura');
  assert(ready.estado_laboral_persona_tras_confirmacion === 'INACTIVO',
    'el contrato puro propone INACTIVO únicamente después de confirmación explícita');

  const expectReject = (move, req, auth, label) => {
    let rejected = false;
    try { salidaEfectivaV19EvaluarConfirmacionPura_(move, req, auth); } catch (_) { rejected = true; }
    assert(rejected, label);
  };
  expectReject(movement, request, { ...authorization, permiso_y_alcance_validos: false }, 'rechaza actor sin permiso');
  expectReject(movement, request, { ...authorization, operacion_id: 'SV-SA' }, 'rechaza usuario fuera de operación');
  expectReject(movement, request, { ...authorization, usuario_activo: false }, 'rechaza identidad inactiva');
  expectReject(movement, request, { ...authorization, accion: 'SOLICITAR_BAJA_EXTERNA' }, 'exige la autorización efectiva para la acción exacta');
  expectReject({ ...movement, tipo: 'ONBOARDING' }, request, authorization, 'rechaza movimiento incompatible');
  expectReject({ ...movement, estado: 'CANCELADO' }, request, authorization, 'rechaza movimiento terminal');
  expectReject({ ...movement, estado: 'CANCELACION_EN_PROCESO' }, request, authorization, 'rechaza cancelación en proceso');
  expectReject(movement, { ...request, fecha_salida_real: '2026-10-29' }, authorization, 'rechaza fecha real futura');
  expectReject(movement, { ...request, fecha_salida_real: 'no-fecha' }, authorization, 'rechaza fecha inválida');
  const same = salidaEfectivaV19EvaluarConfirmacionPura_({ ...movement, fecha_salida_real_confirmada: '2026-10-28',
    salida_efectiva_confirmada_por_usuario_id: 'U-RRHH', salida_efectiva_confirmada_por_email: 'rrhh@example.test',
    salida_efectiva_confirmada_at: '2026-10-28T18:00:00Z' }, request, authorization);
  assert(same.decision === 'YA_CONFIRMADA' && same.idempotente && !same.persistir && !same.encolar,
    'repetición idéntica es idempotente');
  expectReject({ ...movement, fecha_salida_real_confirmada: '2026-10-27',
    salida_efectiva_confirmada_por_usuario_id: 'U-OTHER', salida_efectiva_confirmada_at: '2026-10-27T18:00:00Z' }, request, authorization,
    'rechaza confirmación contradictoria');
  expectReject({ ...movement, fecha_salida_real_confirmada: '2026-10-28',
    salida_efectiva_confirmada_por_usuario_id: 'U-RRHH', salida_efectiva_confirmada_por_email: '',
    salida_efectiva_confirmada_at: '2026-10-28T18:00:00Z' }, request, authorization,
    'rechaza una confirmación parcial aunque fecha, ID y timestamp estén poblados');
  const dateStored = salidaEfectivaV19EvaluarConfirmacionPura_({ ...movement,
    fecha_salida_real_confirmada: new Date('2026-10-28T12:00:00Z'),
    salida_efectiva_confirmada_por_usuario_id: 'U-RRHH', salida_efectiva_confirmada_por_email: 'RRHH@example.test',
    salida_efectiva_confirmada_at: new Date('2026-10-28T18:00:00Z') }, request, authorization);
  assert(dateStored.decision === 'YA_CONFIRMADA', 'repetición normaliza fechas de Sheets y correo sin duplicar auditoría');
  // Jefatura pendiente y continuidad solicitada/aprobada no interfieren con este actor; continuidad se devuelve solo como contexto.
  const withoutManager = { ...movement, jefatura_verificacion_estado: 'PENDIENTE_VINCULACION' };
  const pendingContinuity = salidaEfectivaV19EvaluarConfirmacionPura_(withoutManager, request, authorization, { estado: 'SOLICITADA' });
  const approvedContinuity = salidaEfectivaV19EvaluarConfirmacionPura_(withoutManager, request, authorization, { estado: 'AUTORIZADA' });
  assert(pendingContinuity.decision === approvedContinuity.decision && approvedContinuity.decision === 'LISTA_PARA_PERSISTENCIA_FUTURA' &&
    pendingContinuity.continuidad_estado_informativo === 'SOLICITADA' && approvedContinuity.continuidad_estado_informativo === 'AUTORIZADA' &&
    pendingContinuity.no_depende_de_jefatura,
    'salida no depende de jefatura ni de la decisión de continuidad');
  assert(movement.estado === 'EN_BAJA' && movement.estado_laboral === 'ACTIVO' && !movement.cerrado_at,
    'no hay efectos de cierre ni cambios históricos en el fixture');
  assert(salidaEfectivaV19EsMovimientoGestionado_({ tipo: 'OFFBOARDING', perfil_proceso_id: 'P', procedimiento_snapshot_json: '{}' }) &&
    salidaEfectivaV19EsMovimientoGestionado_({ tipo: 'OFFBOARDING', procedimiento_snapshot_json: '{roto' }) &&
    !salidaEfectivaV19EsMovimientoGestionado_({ tipo: 'OFFBOARDING' }) &&
    !salidaEfectivaV19EsMovimientoGestionado_({ tipo: 'ONBOARDING', perfil_proceso_id: 'P', procedimiento_snapshot_json: '{}' }),
    'el marcador declarativo separa V1.9, protege marcadores parciales y no clasifica onboarding');
  assert(!salidaEfectivaV19FechaPuedeAplicarTransicionLegacy_({ tipo: 'OFFBOARDING', perfil_proceso_id: 'P', procedimiento_snapshot_json: '{}' }) &&
    salidaEfectivaV19FechaPuedeAplicarTransicionLegacy_({ tipo: 'OFFBOARDING', perfil_proceso_id: '', procedimiento_snapshot_json: '' }),
    'creación mantiene transición por fecha solo para el flujo legacy sin marcador');
  assert(!salidaEfectivaV19TransicionLegacyPorFecha_({ tipo: 'OFFBOARDING', perfil_proceso_id: 'P', procedimiento_snapshot_json: '{}' }, '2026-10-28', '2026-10-20') &&
    salidaEfectivaV19TransicionLegacyPorFecha_({ tipo: 'OFFBOARDING' }, '2026-10-28', '2026-10-20') &&
    !salidaEfectivaV19TransicionLegacyPorFecha_({ tipo: 'OFFBOARDING' }, '2026-10-19', '2026-10-20'),
    'creación suprime INACTIVO solo para V1.9, conserva fecha vencida y fecha futura de V1.8');
  return { ok: true, escenarios: 19, persistencia: 'solo con mocks; servicio operativo bloqueado', notificacion: 'no encolada' };
}

function pruebaSalidaEfectivaV19ServicioContextoPura() {
  const assert = (ok, message) => { if (!ok) throw new Error('Salida efectiva V1.9 servicio: ' + message); };
  const originalBarrier = salidaEfectivaV19BarreraAbierta_;
  const tableNames = ['Configuracion', 'Movimientos', 'Personas', 'Operaciones', 'Usuarios', 'Permisos',
    'PerfilesProceso', 'ReglasResponsables', 'ContinuidadAccesos', 'Auditoria'];
  const createFixture = (options) => {
    const opts = options || {};
    const operationId = opts.operationId || 'SV-SS';
    const profileId = 'PP-' + operationId;
    const responsibleRole = opts.responsibleRole || 'RRHH';
    const userRole = opts.userRole || responsibleRole;
    const snapshot = JSON.stringify({ schema: 1, perfil_proceso_id: profileId, operacion_id: operationId, tipo_movimiento: 'OFFBOARDING' });
    const records = {
      Configuracion: [{ clave: 'VERSION_DB', valor: opts.version || '1.7.0' }, { clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: opts.flag || 'SI' }],
      Movimientos: [{ movimiento_id: 'M-SE', codigo: 'OFF-SE', persona_id: 'P-SE', tipo: 'OFFBOARDING', operacion_id: operationId,
        estado: 'EN_BAJA', fecha_efectiva: '2026-10-20', perfil_proceso_id: profileId, procedimiento_snapshot_json: snapshot,
        fecha_salida_real_confirmada: '', salida_efectiva_confirmada_por_usuario_id: '',
        salida_efectiva_confirmada_por_email: '', salida_efectiva_confirmada_at: '',
        ...(opts.movement || {}) }],
      Personas: [{ persona_id: 'P-SE', estado_laboral: opts.personState || 'ACTIVO' }],
      Operaciones: [{ operacion_id: operationId, activa: true, perfil_proceso_id: profileId, zona_horaria: opts.zone || 'America/El_Salvador' }],
        Usuarios: [{ usuario_id: 'U-ACTOR', email: 'actor@example.test', activo: opts.userActive !== false }],
      Permisos: [{ email: 'actor@example.test', rol: userRole, operacion_id: operationId }],
      PerfilesProceso: [{ perfil_proceso_id: profileId, activo: true }],
      ReglasResponsables: [{ operacion_id: operationId, accion: 'CONFIRMAR_SALIDA_EFECTIVA', rol_responsable: responsibleRole,
        seleccion_manual: false, alcance_tipo: 'OPERACION', alcance_id: operationId, activo: true, hereda_de_accion: '' }],
      ContinuidadAccesos: opts.continuidad || [], Auditoria: opts.audit || []
    };
    const sheets = {};
    tableNames.forEach(name => {
      const rows = [DB[name], ...records[name].map(record => DB[name].map(column => record[column] == null ? '' : record[column]))];
      sheets[name] = ctxPruebaHojaDBV18_(rows);
    });
    [['Movimientos', 'fecha_salida_real_confirmada'], ['Personas', 'estado_laboral']].forEach(([table, columnName]) => {
      const sheetGetRange = sheets[table].getRange;
      sheets[table].getRange = (row, column, height, width) => {
        const range = sheetGetRange(row, column, height, width);
        range.getFormulas = () => Array.from({ length: height }, () => Array.from({ length: width }, (_unused, index) =>
          opts.formula === true && row === 2 && column + index === DB[table].indexOf(columnName) + 1 ? '=IF(TRUE,"","")' : ''));
        return range;
      };
    });
    const ctx = ctxCrearV18_({ esquemas: Object.fromEntries(tableNames.map(name => [name, DB[name]])),
      spreadsheetFactory: () => ({ getSheetByName: name => sheets[name] || null }) });
    return { ctx, sheets, profile: { usuario_id: 'U-ACTOR', email: 'actor@example.test', roles: [userRole],
      permisos: [{ rol: userRole, operacion_id: operationId }] } };
  };
  const now = new Date('2026-10-28T18:00:00Z');

  // Real declarative responsibility plus explicit permission are both required.
  let fixture = createFixture({});
  const profile = fixture.profile;
  const confirmed = salidaEfectivaV19ConfirmarEnContexto_(fixture.ctx, 'M-SE', '2026-10-28', profile, now);
  assert(confirmed.decision === 'CONFIRMADA' && confirmed.evento_encolado === false, 'confirmación válida persiste pero no encola sin el productor B2C');
  const stored = ctxPorIndiceV18_(fixture.ctx, 'Movimientos', 'movimiento_id', 'M-SE');
  assert(stored.fecha_salida_real_confirmada instanceof Date && stored.fecha_salida_real_confirmada.toISOString().slice(0, 10) === '2026-10-28' &&
    stored.salida_efectiva_confirmada_por_usuario_id === 'U-ACTOR' && stored.salida_efectiva_confirmada_por_email === 'actor@example.test' &&
    stored.salida_efectiva_confirmada_at instanceof Date, 'escribe los cuatro campos usando la identidad del backend');
  assert(ctxLeerTablaV18_(fixture.ctx, 'Personas')[0].estado_laboral === 'INACTIVO' &&
    ctxPorIndiceV18_(fixture.ctx, 'Movimientos', 'movimiento_id', 'M-SE').estado === 'EN_BAJA',
    'confirmar cambia estado laboral, pero no estado de movimiento, tareas ni accesos');
  const auditsAfterFirst = ctxLeerTablaV18_(fixture.ctx, 'Auditoria');
  assert(auditsAfterFirst.length === 3 && auditsAfterFirst.some(row => row.accion === 'INTENTAR_CONFIRMAR_SALIDA_EFECTIVA') &&
    auditsAfterFirst.some(row => row.accion === 'DESACTIVAR_PERSONA_POR_SALIDA_CONFIRMADA') &&
    auditsAfterFirst.some(row => row.accion === 'CONFIRMAR_SALIDA_EFECTIVA'), 'audita intención, transición laboral y resultado con IDs estables');
  const repeat = salidaEfectivaV19ConfirmarEnContexto_(fixture.ctx, 'M-SE', '2026-10-28', profile, new Date('2026-10-29T18:00:00Z'));
  assert(repeat.decision === 'YA_CONFIRMADA' && ctxLeerTablaV18_(fixture.ctx, 'Auditoria').length === 3,
    'repetición idéntica no duplica la auditoría ni cambia la confirmación');
  let contradictory = false;
  try { salidaEfectivaV19ConfirmarEnContexto_(fixture.ctx, 'M-SE', '2026-10-27', profile, now); } catch (_) { contradictory = true; }
  assert(contradictory && ctxLeerTablaV18_(fixture.ctx, 'Auditoria').length === 3, 'fecha contradictoria queda bloqueada');

  const wrongActor = { ...profile, roles: ['GERENCIA'], permisos: [{ rol: 'GERENCIA', operacion_id: 'SV-SS' }] };
  let wrongRole = false;
  try { salidaEfectivaV19ConfirmarEnContexto_(createFixture({}).ctx, 'M-SE', '2026-10-28', wrongActor, now); } catch (_) { wrongRole = true; }
  assert(wrongRole, 'otro rol no suplanta la responsabilidad configurada');
  let invalidType = false;
  try { salidaEfectivaV19ConfirmarEnContexto_(createFixture({ movement: { tipo: 'ONBOARDING' } }).ctx, 'M-SE', '2026-10-28', profile, now); } catch (_) { invalidType = true; }
  assert(invalidType, 'rechaza movimiento no OFFBOARDING');
  let invalidStatus = false;
  try { salidaEfectivaV19ConfirmarEnContexto_(createFixture({ movement: { estado: 'CANCELADO' } }).ctx, 'M-SE', '2026-10-28', profile, now); } catch (_) { invalidStatus = true; }
  assert(invalidStatus, 'rechaza movimiento terminal');
  let invalidPersonState = false;
  try {
    const invalidPerson = createFixture({ personState: 'PREINGRESO' });
    salidaEfectivaV19ConfirmarEnContexto_(invalidPerson.ctx, 'M-SE', '2026-10-28', invalidPerson.profile, now);
  } catch (_) { invalidPersonState = true; }
  assert(invalidPersonState, 'rechaza estados laborales incompatibles antes de escribir');
  let oldSchema = false;
  try { salidaEfectivaV19ConfirmarEnContexto_(createFixture({ version: '1.6.0' }).ctx, 'M-SE', '2026-10-28', profile, now); }
  catch (error) { oldSchema = /1\.7\.0/.test(error.message); }
  assert(oldSchema, 'rechaza el esquema anterior aunque el contexto lógico conozca las columnas');
  let formulaRejected = false;
  try { salidaEfectivaV19ConfirmarEnContexto_(createFixture({ formula: true }).ctx, 'M-SE', '2026-10-28', profile, now); }
  catch (error) { formulaRejected = /fórmula/.test(error.message); }
  assert(formulaRejected, 'rechaza fórmulas en las celdas reservadas, aunque su resultado visual sea vacío');

  const roleMatrix = [['SV-SS', 'RRHH'], ['SV-SA', 'GERENCIA'], ['SV-SM', 'GERENCIA'], ['MX-AGS', 'RRHH'],
    ['MX-GPE', 'RRHH'], ['MX-01', 'RRHH'], ['MX-02', 'RRHH']];
  roleMatrix.forEach(([operationId, role]) => {
    const roleFixture = createFixture({ operationId, responsibleRole: role, userRole: role });
    const resolved = salidaEfectivaV19ExigirResponsableYPermiso_(roleFixture.ctx, roleFixture.profile, operationId);
    assert(resolved.rol === role, operationId + ' resuelve su responsabilidad declarativa ' + role);
  });
  let outOfScope = false;
  try {
    const outFixture = createFixture({ operationId: 'MX-AGS', responsibleRole: 'RRHH', userRole: 'RRHH' });
    salidaEfectivaV19ExigirResponsableYPermiso_(outFixture.ctx,
      { ...outFixture.profile, permisos: [{ rol: 'RRHH', operacion_id: 'MX-GPE' }] }, 'MX-AGS');
  } catch (_) { outOfScope = true; }
  assert(outOfScope, 'usuario con rol correcto pero sin alcance queda rechazado');
  let inactiveIdentity = false;
  try {
    const inactive = createFixture({ userActive: false });
    salidaEfectivaV19ConfirmarEnContexto_(inactive.ctx, 'M-SE', '2026-10-28', inactive.profile, now);
  } catch (_) { inactiveIdentity = true; }
  assert(inactiveIdentity, 'identidad deshabilitada queda rechazada');
  let localDateValid = false;
  try {
    const localFixture = createFixture({});
    salidaEfectivaV19ConfirmarEnContexto_(localFixture.ctx, 'M-SE', '2026-10-29', localFixture.profile, new Date('2026-10-29T04:30:00Z'));
  } catch (error) { localDateValid = /futuro/.test(error.message); }
  assert(localDateValid, 'valida la fecha según el día local de El Salvador, no por fecha UTC');

  // Simulate Sheets applying the first destination cell and then failing.
  fixture = createFixture({});
  const originalWriter = ctxEscribirRangoV18_;
  let failedWrite = false;
  ctxEscribirRangoV18_ = (ctx, table, row, column, values) => {
    if (table === 'Movimientos' && !failedWrite) {
      failedWrite = true;
      originalWriter(ctx, table, row, column, [[values[0][0]]]);
      throw new Error('simulated partial range write');
    }
    return originalWriter(ctx, table, row, column, values);
  };
  try {
    let interrupted = false;
    try { salidaEfectivaV19ConfirmarEnContexto_(fixture.ctx, 'M-SE', '2026-10-28', profile, now); } catch (_) { interrupted = true; }
    assert(interrupted, 'simula interrupción durante persistencia');
  } finally { ctxEscribirRangoV18_ = originalWriter; }
  let partialBlocked = false;
  try { salidaEfectivaV19ConfirmarEnContexto_(fixture.ctx, 'M-SE', '2026-10-28', profile, now); } catch (error) { partialBlocked = /incompleta|parcial/.test(error.message); }
  assert(partialBlocked && ctxLeerTablaV18_(fixture.ctx, 'Auditoria').filter(row => row.accion === 'CONFIRMAR_SALIDA_EFECTIVA').length === 0,
    'reintento bloquea evidencia parcial y no inventa confirmación');

  // A Sheets failure between movement confirmation and the person status is recoverable from the intent.
  fixture = createFixture({});
  let failedPersonWrite = false;
  ctxEscribirRangoV18_ = (ctx, table, row, column, values) => {
    if (table === 'Personas' && !failedPersonWrite) {
      failedPersonWrite = true;
      throw new Error('simulated interruption before person status write');
    }
    return originalWriter(ctx, table, row, column, values);
  };
  try {
    let personInterrupted = false;
    try { salidaEfectivaV19ConfirmarEnContexto_(fixture.ctx, 'M-SE', '2026-10-28', profile, now); } catch (_) { personInterrupted = true; }
    assert(personInterrupted && ctxPorIndiceV18_(fixture.ctx, 'Personas', 'persona_id', 'P-SE').estado_laboral === 'ACTIVO',
      'fallo entre confirmación y persona no finge transición');
  } finally { ctxEscribirRangoV18_ = originalWriter; }
  const personRecovered = salidaEfectivaV19ConfirmarEnContexto_(fixture.ctx, 'M-SE', '2026-10-28', profile, now);
  assert(personRecovered.decision === 'AUDITORIA_RECUPERADA' &&
    ctxPorIndiceV18_(fixture.ctx, 'Personas', 'persona_id', 'P-SE').estado_laboral === 'INACTIVO' &&
    ctxLeerTablaV18_(fixture.ctx, 'Auditoria').filter(row => row.accion === 'DESACTIVAR_PERSONA_POR_SALIDA_CONFIRMADA').length === 1,
    'reintento continúa transición y auditoría una sola vez desde la intención verificada');

  // Simulate interruption after the four fields were stored but before final audit.
  fixture = createFixture({});
  ctxEscribirRangoV18_ = (ctx, table, row, column, values) => {
    if (table === 'Auditoria' && values[0][DB.Auditoria.indexOf('accion')] === 'CONFIRMAR_SALIDA_EFECTIVA') {
      throw new Error('simulated final audit failure');
    }
    return originalWriter(ctx, table, row, column, values);
  };
  try {
    let auditInterrupted = false;
    try { salidaEfectivaV19ConfirmarEnContexto_(fixture.ctx, 'M-SE', '2026-10-28', profile, now); } catch (_) { auditInterrupted = true; }
    assert(auditInterrupted, 'simula fallo después de persistir los cuatro campos');
  } finally { ctxEscribirRangoV18_ = originalWriter; }
  const recovered = salidaEfectivaV19ConfirmarEnContexto_(fixture.ctx, 'M-SE', '2026-10-28', profile, now);
  assert(recovered.decision === 'AUDITORIA_RECUPERADA' && ctxLeerTablaV18_(fixture.ctx, 'Auditoria').filter(row => row.accion === 'CONFIRMAR_SALIDA_EFECTIVA').length === 1,
    'reintento completa una sola auditoría sin reescribir la confirmación');

  // The installed Spreadsheet flag is checked by the wrapper and core before any writes.
  fixture = createFixture({ flag: 'NO' });
  const originalCtxFactory = ctxCrearV18_, originalLockFactory = LockService.getScriptLock;
  let writes = 0;
  const originalWriterForGate = ctxEscribirRangoV18_;
  ctxCrearV18_ = () => fixture.ctx;
  LockService.getScriptLock = () => ({ tryLock: () => true, releaseLock: () => {} });
  ctxEscribirRangoV18_ = (...args) => { writes++; return originalWriterForGate(...args); };
  try {
    let disabled = false;
    try { salidaEfectivaV19ConfirmarInterno_('M-SE', '2026-10-28'); }
    catch (error) { disabled = /PROCEDIMIENTOS_V19_ACTIVO=NO/.test(error.message); }
    assert(disabled && writes === 0, 'wrapper bloquea escritura con el motor desactivado');
  } finally { ctxCrearV18_ = originalCtxFactory; LockService.getScriptLock = originalLockFactory; ctxEscribirRangoV18_ = originalWriterForGate; }
  fixture = createFixture({ flag: 'SI' });
  globalThis.salidaEfectivaV19BarreraAbierta_ = () => false;
  ctxCrearV18_ = () => fixture.ctx;
  LockService.getScriptLock = () => ({ tryLock: () => true, releaseLock: () => {} });
  ctxEscribirRangoV18_ = (...args) => { writes++; return originalWriterForGate(...args); };
  try {
    let eventGate = false;
    try { salidaEfectivaV19ConfirmarInterno_('M-SE', '2026-10-28'); }
    catch (error) { eventGate = /despacho prioritario a IT/.test(error.message); }
    assert(eventGate && writes === 0, 'flag activo no habilita confirmación cuando la barrera IT está cerrada');
  } finally { ctxCrearV18_ = originalCtxFactory; LockService.getScriptLock = originalLockFactory;
    ctxEscribirRangoV18_ = originalWriterForGate; globalThis.salidaEfectivaV19BarreraAbierta_ = originalBarrier; }
  let contextReads = 0;
  ctxCrearV18_ = () => { contextReads++; return fixture.ctx; };
  LockService.getScriptLock = () => ({ tryLock: () => false, releaseLock: () => {} });
  try {
    let locked = false;
    try { salidaEfectivaV19ConfirmarInterno_('M-SE', '2026-10-28'); } catch (error) { locked = /ScriptLock/.test(error.message); }
    assert(locked && contextReads === 0, 'concurrencia: no lee ni escribe si no obtiene ScriptLock');
  } finally { ctxCrearV18_ = originalCtxFactory; LockService.getScriptLock = originalLockFactory; }
  return { ok: true, escenarios: 18, escrituras_mock: true, eventos_reales: false,
    barrera_abierta_en_codigo: salidaEfectivaV19BarreraAbierta_() };
}

function pruebaSalidaEfectivaV19RecalculoOffboardingPura() {
  const assert = (ok, message) => { if (!ok) throw new Error('Salida efectiva V1.9 recálculo: ' + message); };
  const names = ['offExigirOffboarding_', 'dbBuscar_', 'tareaResumenEstados_', 'tareaZonaOperacion_',
    'Utilities', 'tareaFechaISOZona_', 'dbPorId_', 'tareaActualizarSinLock_', 'tareaRegistrarAuditoriaSinLock_', 'tareaEtiquetaMovimiento_'];
  const saved = Object.fromEntries(names.map(name => [name, globalThis[name]]));
  let writes = 0, audits = 0;
  try {
    const managed = { movimiento_id: 'M-V19', persona_id: 'P-V19', tipo: 'OFFBOARDING', estado: 'EN_BAJA',
      fecha_efectiva: '2026-10-20', perfil_proceso_id: 'PP-SV-SS', procedimiento_snapshot_json: '{"schema":1}' };
    globalThis.offExigirOffboarding_ = () => managed;
    globalThis.dbBuscar_ = () => [];
    globalThis.tareaResumenEstados_ = () => ({ obligatorias: 4, pendientes_obligatorias: 0 });
    globalThis.tareaZonaOperacion_ = () => 'America/El_Salvador';
    globalThis.Utilities = { formatDate: () => '2026-10-28' };
    globalThis.tareaFechaISOZona_ = value => value;
    globalThis.dbPorId_ = () => ({ estado_laboral: 'ACTIVO' });
    globalThis.tareaActualizarSinLock_ = () => { writes++; };
    globalThis.tareaRegistrarAuditoriaSinLock_ = () => { audits++; };
    globalThis.tareaEtiquetaMovimiento_ = value => value;
    const result = offRecalcularMovimientoSinLock_('M-V19', { email: 'admin@example.test' }, 'test');
    assert(result.estado === 'EN_BAJA' && writes === 0 && audits === 0,
      'recálculo gestionado conserva estado y no escribe persona/movimiento/auditoría por fecha');

    globalThis.offExigirOffboarding_ = () => ({ ...managed, perfil_proceso_id: '', procedimiento_snapshot_json: '' });
    const legacy = offRecalcularMovimientoSinLock_('M-LEGACY', { email: 'legacy@example.test' }, 'test');
    assert(legacy.estado === 'COMPLETADO' && writes === 2 && audits === 2,
      'el recálculo sin marcador conserva el comportamiento legacy de fecha vencida');
    return { ok: true, escenarios: 2, efectos_legacy: writes, auditorias_legacy: audits };
  } finally {
    names.forEach(name => { globalThis[name] = saved[name]; });
  }
}

function pruebaSalidaEfectivaV19EstadoUIYWebAdapterPura() {
  const assert = (ok, message) => { if (!ok) throw new Error('Salida efectiva V1.9 UI/API: ' + message); };
  const managed = { tipo: 'OFFBOARDING', estado: 'EN_BAJA', movimiento_id: 'M-UI', operacion_id: 'MX-01',
    perfil_proceso_id: 'PP-MX-01', procedimiento_snapshot_json: JSON.stringify({ schema: 1, perfil_proceso_id: 'PP-MX-01', operacion_id: 'MX-01', tipo_movimiento: 'OFFBOARDING' }) };
  assert(salidaEfectivaV19EstadoResumen_({ ...managed }).estado === 'PENDIENTE', 'salida prevista vencida no se interpreta como confirmación');
  assert(salidaEfectivaV19EstadoResumen_({ tipo: 'OFFBOARDING', fecha_efectiva: '2020-01-01' }).estado === 'LEGACY', 'movimiento legacy no recibe estado V1.9');
  assert(salidaEfectivaV19EstadoResumen_({ ...managed, fecha_salida_real_confirmada: '2026-10-30' }).estado === 'INTEGRIDAD_PENDIENTE', 'cuatro campos incompletos requieren revisión');
  assert(salidaEfectivaV19EstadoResumen_({ ...managed, fecha_salida_real_confirmada: '2026-10-30', salida_efectiva_confirmada_por_usuario_id: 'U1',
    salida_efectiva_confirmada_por_email: 'hr@example.test', salida_efectiva_confirmada_at: '2026-10-30T18:00:00Z' }).estado === 'CONFIRMADA', 'confirmación se deriva del conjunto de campos explícitos');

  const names = ['ctxFilasPorIndiceV18_', 'salidaEfectivaV19ExigirResponsableYPermiso_', 'procedimientosV19FlagActivo_',
    'salidaEfectivaV19BarreraAbierta_', 'Utilities', 'Session'];
  const saved = Object.fromEntries(names.map(name => [name, globalThis[name]]));
  try {
    globalThis.ctxFilasPorIndiceV18_ = (_ctx, table, key, value) => {
      if (table === 'Usuarios' && key === 'email' && value === 'hr@example.test') return [{ data: { usuario_id: 'U1', activo: true } }];
      if (table === 'Usuarios' && key === 'usuario_id' && value === 'U1') return [{ data: { usuario_id: 'U1', activo: true } }];
      if (table === 'Operaciones' && key === 'operacion_id' && value === 'MX-01') return [{ data: { operacion_id: 'MX-01', activa: true, zona_horaria: 'America/Mexico_City' } }];
      return [];
    };
    globalThis.salidaEfectivaV19ExigirResponsableYPermiso_ = (_ctx, profile, operation) => {
      if (profile.permisos.some(permission => permission.rol === 'RRHH' && permission.operacion_id === operation)) return { rol: 'RRHH' };
      throw new Error('sin responsabilidad/permiso');
    };
    globalThis.procedimientosV19FlagActivo_ = () => true;
    globalThis.Utilities = { formatDate: () => '2026-10-30' };
    globalThis.Session = { getScriptTimeZone: () => 'America/El_Salvador' };
    const authorized = { usuario_id: 'U1', email: 'hr@example.test', permisos: [{ rol: 'RRHH', operacion_id: 'MX-01' }] };
    const ui = salidaEfectivaV19EstadoAccionUI_({}, managed, authorized);
    assert(ui.visible && ui.autorizada && ui.habilitada && !ui.motivo && ui.barrera_abierta && ui.fecha_hoy_operacion === '2026-10-30',
      'actor autorizado ve acción disponible cuando la barrera de código está abierta');
    globalThis.salidaEfectivaV19BarreraAbierta_ = () => false;
    const closedUi = salidaEfectivaV19EstadoAccionUI_({}, managed, authorized);
    assert(closedUi.visible && closedUi.autorizada && !closedUi.habilitada && closedUi.motivo && !closedUi.barrera_abierta,
      'la simulación de barrera cerrada conserva la acción visible, deshabilitada y explicada');
    const denied = salidaEfectivaV19EstadoAccionUI_({}, managed, { ...authorized, permisos: [] });
    assert(!denied.visible && !denied.autorizada, 'no se muestra confirmación a usuario fuera del rol/alcance');
  } finally { names.forEach(name => { globalThis[name] = saved[name]; }); }

  const apiNames = ['perfV18Ejecutar_', 'salidaEfectivaV19ConfirmarInterno_', 'apiWebDetalleMovimientoInternoV18_'];
  const apiSaved = Object.fromEntries(apiNames.map(name => [name, globalThis[name]]));
  try {
    let args;
    globalThis.perfV18Ejecutar_ = (_name, callback) => callback();
    globalThis.salidaEfectivaV19ConfirmarInterno_ = (...values) => { args = values; return { decision: 'CONFIRMADA' }; };
    globalThis.apiWebDetalleMovimientoInternoV18_ = movementId => ({ movimiento: { movimiento_id: movementId } });
    const response = apiWebConfirmarSalidaEfectivaV19({ movimiento_id: 'M-API', fecha_salida_real: '2026-10-30', usuario_id: 'spoof', rol: 'ADMIN' });
    assert(args.length === 2 && args[0] === 'M-API' && args[1] === '2026-10-30' && response.ok && response.detalle.movimiento.movimiento_id === 'M-API',
      'adaptador acepta solo movimiento/fecha y delega autoridad al servicio autenticado');
    let invalid = false;
    try { apiWebConfirmarSalidaEfectivaV19({ movimiento_id: 'M-API', fecha_salida_real: '30-10-2026' }); } catch (_) { invalid = true; }
    assert(invalid && args[0] === 'M-API', 'fecha mal formada se rechaza antes de invocar el servicio');
  } finally { apiNames.forEach(name => { globalThis[name] = apiSaved[name]; }); }
  return { ok: true, escenarios: 9, barrera_real_abierta: salidaEfectivaV19BarreraAbierta_() };
}
