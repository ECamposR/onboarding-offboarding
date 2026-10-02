/** Pura: no SpreadsheetApp, LockService, escrituras ni servicios externos. */
function pruebaBatchAccesosV18Pura() {
  const profile = { email: 'it@example.test', permisos: [{ rol: 'IT', operacion_id: 'OP-1' }] };
  const movimiento = {
    movimiento_id: 'M-1', persona_id: 'P-1', tipo: 'ONBOARDING', operacion_id: 'OP-1',
    estado: 'ESPERANDO_CREDENCIALES', fecha_efectiva: new Date('2099-01-01T12:00:00Z')
  };
  const tables = {
    Operaciones: [{ operacion_id: 'OP-1', activa: true, zona_horaria: 'America/El_Salvador' }],
    Movimientos: [movimiento],
    Sistemas: ['S-1', 'S-2', 'S-3'].map(sistema_id => ({ sistema_id, activo: true })),
    Tareas: ['S-1', 'S-2', 'S-3'].map((sistema_id, i) => ({
      tarea_id: 'T-' + (i + 1), movimiento_id: 'M-1', sistema_id, categoria: 'CREDENCIALES',
      codigo_catalogo: 'ON-005-' + sistema_id, responsable_email: 'it@example.test',
      estado: 'PENDIENTE', observaciones: '', obligatoria: true, critica_preingreso: false,
      motivo_bloqueo: '', completado_at: '', completado_por: ''
    })),
    Accesos: [
      { acceso_id: 'A-1', persona_id: 'P-1', sistema_id: 'S-1', estado: 'HABILITADO', usuario_sistema: '', movimiento_alta_id: 'M-1', fecha_alta: new Date('2026-01-01'), movimiento_baja_id: '', fecha_revocacion: '', confirmado_por: 'it@example.test' },
      { acceso_id: 'A-3', persona_id: 'P-1', sistema_id: 'S-3', estado: 'REPORTADO', usuario_sistema: '', movimiento_alta_id: 'M-1', fecha_alta: '', movimiento_baja_id: '', fecha_revocacion: '', confirmado_por: 'it@example.test' }
    ]
  };
  const ctx = webBatchContextoPuroV18_(tables);
  const args = {
    movimiento, sistemas: ctx.tables.Sistemas, tareas: ctx.tables.Tareas, accesos: ctx.tables.Accesos,
    seleccion: { sistemas: ['S-1', 'S-2'] }, perfil: profile, tipo: 'RECEPCION'
  };
  const plan = webBatchPlanificarV18_(ctx, args);
  webBatchPruebaV18_(plan.tareaFilas.length === 2, 'recepción de dos sistemas completa tareas en memoria');
  webBatchPruebaV18_(plan.accesosFinales[0].estado === 'HABILITADO', 'recepción conserva habilitado');
  webBatchPruebaV18_(plan.accesosFinales[1].estado === 'REPORTADO', 'recepción crea reportado');
  webBatchPruebaV18_(plan.accessUpdated === 1 && plan.accessInserted === 1, 'upsert distingue fila existente/nueva');
  webBatchPruebaV18_(plan.eventos.length === 4, 'auditorías de tareas y accesos preparadas');
  webBatchPruebaV18_(plan.eventos[0].entidad === 'TAREA' && plan.eventos[1].entidad === 'ACCESO', 'orden histórico: tarea antes de acceso');
  const tareasFinales = ctx.tables.Tareas.map(t => plan.tareasPorId[t.tarea_id] || t);
  const recalc = tareaPrepararRecalculoContextoV18_(ctx, movimiento, tareasFinales, profile.email, 'Recepción de accesos');
  const delta = webBatchConstruirDeltaV18_(ctx, movimiento, plan, recalc);
  webBatchPruebaV18_(delta.accesos[0].estado === 'HABILITADO' && delta.accesos[1].estado === 'REPORTADO', 'delta devuelve estados persistibles reales');
  webBatchPruebaV18_(delta.tareas.length === 2 && delta.resumen.resueltas === 2, 'delta contiene tareas y resumen autoritativos');

  const before = JSON.stringify(tables);
  let invalidFinal = false;
  try {
    webBatchPlanificarV18_(ctx, { ...args, seleccion: { sistemas: ['S-1', 'S-3'] }, sistemas: [...ctx.tables.Sistemas.filter(s => s.sistema_id !== 'S-3'), { sistema_id: 'S-3', activo: false }] });
  } catch (e) { invalidFinal = /inexistente o inactivo/.test(e.message); }
  webBatchPruebaV18_(invalidFinal, 'sistema inválido al final falla planificación');
  webBatchPruebaV18_(JSON.stringify(tables) === before, 'lote inválido no modifica fixtures');

  const admin = { email: 'admin@example.test', permisos: [{ rol: 'ADMIN', operacion_id: '*' }] };
  const enable = webBatchPlanificarV18_(ctx, {
    ...args, perfil: profile, tipo: 'HABILITACION', seleccion: { sistemas: ['S-1', 'S-2'] }
  });
  webBatchPruebaV18_(enable.accesosFinales.every(a => a.estado === 'HABILITADO'), 'usuario IT puede planificar habilitación');
  webBatchPruebaV18_(enable.eventos.length === 2, 'habilitación mantiene auditoría por acceso solicitado');
  const alreadyEnabled = webBatchPlanificarV18_(ctx, {
    ...args, perfil: admin, tipo: 'HABILITACION', seleccion: { sistemas: ['S-1'] }
  });
  webBatchPruebaV18_(alreadyEnabled.eventos.length === 1, 'habilitación repetida mantiene auditoría histórica');

  let responsible = false;
  try {
    webBatchPlanificarV18_(ctx, { ...args, perfil: { ...profile, email: 'other@example.test' } });
  } catch (e) { responsible = /responsable/.test(e.message); }
  webBatchPruebaV18_(responsible, 'responsable incorrecto bloquea recepción');

  let denied = false;
  try { webBatchValidarMovimientoV18_(ctx, movimiento, { email: 'none@example.test', permisos: [] }, 'HABILITACION'); }
  catch (e) { denied = /acceso a este movimiento/.test(e.message); }
  webBatchPruebaV18_(denied, 'usuario sin permiso IT/ADMIN rechazado');
  let roleDenied = false;
  try {
    webBatchValidarMovimientoV18_(ctx, movimiento, {
      email: 'rrhh@example.test', permisos: [{ rol: 'RRHH', operacion_id: 'OP-1' }]
    }, 'HABILITACION');
  } catch (e) { roleDenied = /permisos suficientes/.test(e.message); }
  webBatchPruebaV18_(roleDenied, 'usuario con acceso pero sin IT/ADMIN rechazado');

  let closed = false;
  try { webBatchValidarMovimientoV18_(ctx, { ...movimiento, estado: 'COMPLETADO' }, profile, 'RECEPCION'); }
  catch (e) { closed = /cerrado/.test(e.message); }
  webBatchPruebaV18_(closed, 'movimiento cerrado rechazado');

  const taskDone = webBatchPlanificarV18_(ctx, {
    ...args,
    tareas: ctx.tables.Tareas.map(t => t.sistema_id === 'S-1' ? { ...t, estado: 'COMPLETADA' } : t),
    seleccion: { sistemas: ['S-1'] }
  });
  webBatchPruebaV18_(taskDone.tareaFilas.length === 0, 'tarea completada conserva no-op compatible');
  webBatchPruebaV18_(taskDone.accesosFinales[0].estado === 'HABILITADO', 'acceso habilitado no se degrada');
  const reported = webBatchPlanificarV18_(ctx, { ...args, seleccion: { sistemas: ['S-3'] } });
  webBatchPruebaV18_(reported.accesosFinales[0].estado === 'REPORTADO' && reported.accessUpdated === 1, 'acceso REPORTADO se actualiza sin degradar');

  let missingTask = false;
  try { webBatchPlanificarV18_(ctx, { ...args, tareas: ctx.tables.Tareas.filter(t => t.sistema_id !== 'S-2'), seleccion: { sistemas: ['S-2'] } }); }
  catch (e) { missingTask = /tarea única/.test(e.message); }
  webBatchPruebaV18_(missingTask, 'tarea de recepción inexistente rechazada');

  let missing = false;
  try { webBatchPlanificarV18_(ctx, { ...args, seleccion: { sistemas: ['NO-EXISTE'] } }); }
  catch (e) { missing = /inexistente o inactivo/.test(e.message); }
  webBatchPruebaV18_(missing, 'sistema inexistente rechazado');
  let missingMovement = false;
  try { webBatchValidarMovimientoV18_(ctx, null, profile, 'RECEPCION'); }
  catch (e) { missingMovement = e.message === 'Movimiento inexistente.'; }
  webBatchPruebaV18_(missingMovement, 'movimiento inexistente rechazado');

  const adminLocal = { email: 'admin-local@example.test', permisos: [{ rol: 'ADMIN', operacion_id: 'OP-1' }] };
  const localAdminPlan = webBatchPlanificarV18_(ctx, { ...args, perfil: adminLocal, tipo: 'HABILITACION', seleccion: { sistemas: ['S-2'] } });
  webBatchPruebaV18_(localAdminPlan.accesosFinales[0].estado === 'HABILITADO', 'ADMIN local puede habilitar');

  const disabled = webBatchNormalizarSeleccionV18_({ movimiento_id: 'M-1', sistemas: ['S-1'] });
  webBatchPruebaV18_(disabled.sistemas.length === 1, 'selección unitaria normalizada');
  for (const input of [
    { movimiento_id: 'M-1', sistemas: [] },
    { movimiento_id: 'M-1', sistemas: ['S-1', 'S-1'] },
    { movimiento_id: 'M-1', sistemas: Array(21).fill('S-1') }
  ]) {
    let rejected = false;
    try { webBatchNormalizarSeleccionV18_(input); } catch (_) { rejected = true; }
    webBatchPruebaV18_(rejected, 'selección inválida se rechaza antes del lock');
  }
  return { ok: true, pruebas: ['recepción multi-sistema, REPORTADO y HABILITADO preservado', 'upsert, delta y orden histórico de auditoría', 'validación completa antes de write', 'tarea completada y tarea ausente', 'habilitación IT/ADMIN local/global y auditoría repetida', 'permiso denegado, movimiento ausente/cerrado, sistema ausente/inactivo', 'selección vacía, duplicada y máximo 20', 'responsable incorrecto'] };
}

function webBatchContextoPuroV18_(tables) {
  const ctx = ctxCrearV18_({ metricas: true });
  Object.keys(tables).forEach(tabla => {
    const registros = tables[tabla].map((data, i) => Object.freeze({ rowNumber: i + 2, data: Object.freeze({ ...data }) }));
    ctx._rows[tabla] = registros;
    ctx.tables[tabla] = Object.freeze(registros.map(r => r.data));
    ctx.indexes[tabla] = Object.create(null);
    ctx._rowBounds[tabla] = { physicalRows: registros.length + 1, lastPhysicalRow: registros.length + 1, lastContentRow: registros.length + 1, lastDataRow: registros.length + 1, firstAvailableRow: registros.length + 2 };
  });
  return ctx;
}

function webBatchPruebaV18_(ok, nombre) {
  if (!ok) throw new Error('Prueba batch V1.8 falló: ' + nombre);
}
