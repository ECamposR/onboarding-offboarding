function pruebaNotificacionesV19Pura() {
  const schema = {
    Operaciones: DB.Operaciones, Audiencias: DB.Audiencias,
    MiembrosAudiencia: DB.MiembrosAudiencia, ReglasNotificacion: DB.ReglasNotificacion,
    EventosNotificacion: DB.EventosNotificacion, Configuracion: DB.Configuracion,
    Movimientos: DB.Movimientos, Tareas: DB.Tareas
  };
  const data = {
    Operaciones: [schema.Operaciones, ['SV-SS', 'SV', 'SS', 'UTC', true], ['SV-SA', 'SV', 'SA', 'UTC', true]],
    Audiencias: [schema.Audiencias, ['A-IT', 'IT', 'IT', '', true, '', ''], ['A-ADM', 'ADMINISTRACION', 'Administración', '', true, '', ''], ['A-OFF', 'OFF', 'Off', '', false, '', '']],
    MiembrosAudiencia: [schema.MiembrosAudiencia,
      ['M1', 'A-IT', 'IT', ' IT@EXAMPLE.TEST ', 'GLOBAL', '', true, '', ''],
      ['M2', 'A-ADM', 'Admin SS', 'admin@example.test', 'OPERACION', 'SV-SS', true, '', ''],
      ['M3', 'A-ADM', 'Admin SA', 'sa@example.test', 'OPERACION', 'SV-SA', true, '', ''],
      ['M4', 'A-ADM', 'Off', 'off@example.test', 'GLOBAL', '', false, '', ''],
      ['M5', 'A-IT', 'Inválido', 'mal', 'GLOBAL', '', true, '', '']],
    ReglasNotificacion: [schema.ReglasNotificacion,
      ['R1', 'ALTA_CREADA', 'AUDIENCIA', 'A-IT', '', 'EMAIL', true, '', '', ''],
      ['R2', 'ALTA_CREADA', 'AUDIENCIA', 'A-ADM', '', 'EMAIL', true, '', '', ''],
      ['R3', 'ALTA_CREADA', 'RESPONSABLE_MOVIMIENTO', '', 'SV-SS', 'EMAIL', true, '', '', ''],
      ['R4', 'ALTA_CREADA', 'AUDIENCIA', 'NOPE', '', 'EMAIL', true, '', '', ''],
      ['R5', 'ALTA_CREADA', 'AUDIENCIA', 'A-IT', 'SV-SA', 'CHAT', true, '', '', ''],
      ['R6', 'ALTA_CREADA', 'AUDIENCIA', 'A-IT', 'SV-SA', 'EMAIL', false, '', '', '']],
    EventosNotificacion: [schema.EventosNotificacion],
    Configuracion: [schema.Configuracion, ['NOTIFICACIONES_V19_ACTIVAS', 'NO', ''], ['NOTIFICACIONES_V19_MODO', 'PRUEBA', '']],
    Movimientos: [schema.Movimientos, ['MOV1', 'C1', 'P1', 'ONBOARDING', 'SV-SS', '', '', '', 'jefe@example.test', 'rrhh@example.test', 'it@example.test', '', '', '', '', '', '', '']],
    Tareas: [schema.Tareas, ['T1', 'MOV1', '', '', '', '', '', '', 'IT', 'it@example.test', true, false, '', 'PENDIENTE', '', '', '', '', '', '']]
  };
  const hojas = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, ctxPruebaHojaDBV18_(v)]));
  const ctx = ctxCrearV18_({ esquemas: schema, spreadsheetFactory: () => ({ getSheetByName: n => hojas[n] || null }) });
  const afirmar = (ok, mensaje) => { if (!ok) throw new Error('V1.9: ' + mensaje); };
  const invalid = fn => { let failed = false; try { fn(); } catch (_) { failed = true; } afirmar(failed, 'se esperaba rechazo'); };

  afirmar(notificacionV19ValidarAudiencia_(ctx, { codigo: 'Soporte IT', nombre: 'Soporte', activo: true }).codigo === 'SOPORTE_IT', 'normaliza código');
  invalid(() => notificacionV19ValidarAudiencia_(ctx, { codigo: ' it ', nombre: 'Duplicado', activo: true }));
  afirmar(notificacionV19ValidarMiembro_(ctx, { audiencia_id: 'A-IT', nombre: 'x', email: ' New@EXAMPLE.TEST ', alcance_tipo: 'GLOBAL', operacion_id: '', activo: true }).email === 'new@example.test', 'normaliza email');
  invalid(() => notificacionV19ValidarMiembro_(ctx, { audiencia_id: 'A-IT', email: 'x@example.test', alcance_tipo: 'GLOBAL', operacion_id: 'SV-SS', activo: true }));
  invalid(() => notificacionV19ValidarMiembro_(ctx, { audiencia_id: 'A-IT', email: 'x@example.test', alcance_tipo: 'OPERACION', operacion_id: '', activo: true }));
  invalid(() => notificacionV19ValidarMiembro_(ctx, { audiencia_id: 'A-IT', email: 'x@example.test', alcance_tipo: 'OPERACION', operacion_id: 'NOPE', activo: true }));
  invalid(() => notificacionV19ValidarMiembro_(ctx, { audiencia_id: 'A-IT', email: 'bad', alcance_tipo: 'GLOBAL', activo: true }));
  invalid(() => notificacionV19ValidarMiembro_(ctx, { audiencia_id: 'A-IT', email: ' IT@EXAMPLE.TEST ', alcance_tipo: 'GLOBAL', activo: true }));
  afirmar(notificacionV19ResolverAudiencia_(ctx, 'A-OFF', 'SV-SS').destinatarios.length === 0, 'audiencia inactiva');
  afirmar(notificacionV19ResolverAudiencia_(ctx, 'A-ADM', 'SV-SS').destinatarios.length === 1, 'miembro de operación');
  afirmar(notificacionV19ResolverAudiencia_(ctx, 'A-ADM', 'SV-SA').destinatarios[0].email === 'sa@example.test', 'alcance operación');
  afirmar(notificacionV19ValidarRegla_(ctx, data.ReglasNotificacion[1] && { regla_id: 'X', evento_codigo: 'ALTA_CREADA', destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'A-IT', canal: 'EMAIL', activo: true }).evento_codigo === 'ALTA_CREADA', 'regla válida');
  invalid(() => notificacionV19ValidarRegla_(ctx, { evento_codigo: 'NOPE', destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'A-IT', canal: 'EMAIL', activo: true }));
  invalid(() => notificacionV19ValidarRegla_(ctx, { evento_codigo: 'ALTA_CREADA', destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'A-IT', canal: 'CHAT', activo: true }));
  const evento = { evento_codigo: 'ALTA_CREADA', movimiento_id: 'MOV1', operacion_id: 'SV-SS', dedupe_key: 'ALTA_CREADA:MOV1', datos_json: {} };
  const dest = notificacionV19ResolverDestinatarios_(ctx, evento).destinatarios;
  afirmar(dest.length === 4 && dest.some(x => x.email === 'it@example.test') && dest.some(x => x.email === 'admin@example.test') && dest.some(x => x.email === 'jefe@example.test') && dest.some(x => x.email === 'rrhh@example.test'), 'audiencias y responsable dinámico');
  afirmar(!notificacionV19ResolverReglas_(ctx, { ...evento, operacion_id: 'SV-SA' }).reglas.some(r => r.regla_id === 'R3'), 'regla específica distinta excluida');
  afirmar(notificacionV19ResolverReglas_(ctx, evento).reglas.some(r => r.regla_id === 'R3'), 'regla específica misma operación aplicada');
  const primero = notificacionV19CrearEvento_(ctx, evento);
  const segundo = notificacionV19CrearEvento_(ctx, evento);
  afirmar(primero.creado && !segundo.creado && segundo.evento.evento_id === primero.evento.evento_id, 'deduplicación');
  afirmar(primero.evento.estado === 'PENDIENTE' && primero.evento.intentos === 0, 'estado inicial');
  invalid(() => notificacionV19CrearEvento_(ctx, { ...evento, dedupe_key: 'BAD', datos_json: { notas: 'sensible' } }));
  invalid(() => notificacionV19CrearEvento_(ctx, { ...evento, evento_codigo: 'COMPLETADO', dedupe_key: 'BAD' }));
  invalid(() => notificacionV19CrearEvento_(ctx, { ...evento, evento_codigo: 'FECHA_EFECTIVA_CAMBIADA', dedupe_key: 'BAD2', datos_json: { fecha_anterior: '2026-01-01', fecha_nueva: '2026-01-02', extra: true } }));
  const diag = diagnosticarNotificacionesV19_(ctx);
  afirmar(diag.configuracion.activas === false && diag.configuracion.modo === 'PRUEBA' && diag.reglas.invalidas >= 1 && diag.miembros.invalidos === 1, 'diagnóstico');
  pruebaInstaladorNotificacionesV19_(afirmar);
  return { ok: true };
}

function pruebaInstaladorNotificacionesV19_(afirmar) {
  const makeSheet = headers => {
    const cells = [headers.slice()];
    const range = (row, col, rows, cols) => ({
      getValues: () => Array.from({ length: rows }, (_, ri) => Array.from({ length: cols }, (_, ci) => (cells[row - 1 + ri] || [])[col - 1 + ci] || '')),
      setValues: values => values.forEach((v, ri) => { while (cells.length <= row - 1 + ri) cells.push([]); v.forEach((x, ci) => { cells[row - 1 + ri][col - 1 + ci] = x; }); })
    });
    return { cells, getLastRow: () => cells.reduce((last, row, i) => row.some(x => x !== '' && x != null) ? i + 1 : last, 0), getRange: range };
  };
  const sheets = {
    Audiencias: makeSheet(DB.Audiencias), MiembrosAudiencia: makeSheet(DB.MiembrosAudiencia),
    ReglasNotificacion: makeSheet(DB.ReglasNotificacion),
    Configuracion: makeSheet(DB.Configuracion)
  };
  sheets.Configuracion.cells.push(['NOTIFICACIONES_V19_ACTIVAS', 'SI', 'valor manual'], ['OTRA', 'conservar', '']);
  const ss = { getSheetByName: name => sheets[name] };
  const execute = () => {
    cargarAudienciasNotificacionV19_(ss);
    cargarReglasNotificacionV19_(ss);
    asegurarConfiguracionNotificacionV19_(ss);
  };
  execute();
  const totals = ['Audiencias', 'ReglasNotificacion', 'Configuracion'].map(k => sheets[k].getLastRow());
  execute();
  const totalsRepetidos = ['Audiencias', 'ReglasNotificacion', 'Configuracion'].map(k => sheets[k].getLastRow());
  afirmar(totals.every((n, i) => n === totalsRepetidos[i]), 'instalador no duplica semillas/configuración');
  afirmar(sheets.Audiencias.getLastRow() === 3, 'instalador crea las dos audiencias semilla');
  afirmar(sheets.Configuracion.cells[1][1] === 'SI' && sheets.Configuracion.cells[2][0] === 'OTRA', 'instalador preserva configuración existente');
}
