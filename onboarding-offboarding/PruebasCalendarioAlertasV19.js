function pruebaCalendarioAlertasV19Pura() {
  const assert = (ok, msg) => { if (!ok) throw new Error('V1.9-C: ' + msg); };
  const invalid = fn => { let failed = false; try { fn(); } catch (_) { failed = true; } assert(failed, 'se esperaba error controlado'); };
  const schema = {
    Operaciones: DB.Operaciones, DiasNoLaborales: DB.DiasNoLaborales,
    Configuracion: DB.Configuracion, Movimientos: DB.Movimientos,
    Tareas: DB.Tareas, Plantillas: DB.Plantillas, Accesos: DB.Accesos, Alertas: DB.Alertas, Notificaciones: DB.Notificaciones,
    EventosNotificacion: DB.EventosNotificacion, ReglasNotificacion: DB.ReglasNotificacion
  };
  const matrix = (name, objects) => [schema[name], ...objects.map(o => schema[name].map(c => o[c] == null ? '' : o[c]))];
  const state = {
    Operaciones: matrix('Operaciones', [
      { operacion_id: 'SV-SS', zona_horaria: 'America/El_Salvador', activa: true },
      { operacion_id: 'SV-SA', zona_horaria: 'America/El_Salvador', activa: true }
    ]), DiasNoLaborales: matrix('DiasNoLaborales', []),
    Configuracion: matrix('Configuracion', [
      { clave: 'ALERTAS_V19_ACTIVAS', valor: 'SI' },
      { clave: 'ALERTA_ALTA_ACCESOS_DIAS_HABILES', valor: 2 },
      { clave: 'ALERTA_BAJA_ACCESOS_DIAS_HABILES', valor: 1 },
      { clave: 'ALERTAS_V19_MOVIMIENTO_PRUEBA', valor: '' },
      { clave: 'NOTIFICACIONES_V19_ACTIVAS', valor: 'NO' },
      { clave: 'NOTIFICACIONES_V19_MODO', valor: 'PRUEBA' }
    ]), Movimientos: matrix('Movimientos', []), Tareas: matrix('Tareas', []),
    Plantillas: matrix('Plantillas', []), Accesos: matrix('Accesos', []), Alertas: matrix('Alertas', []),
    EventosNotificacion: matrix('EventosNotificacion', []), ReglasNotificacion: matrix('ReglasNotificacion', []), Notificaciones: matrix('Notificaciones', [])
  };
  const sheets = Object.fromEntries(Object.entries(state).map(([n, rows]) => [n, ctxPruebaHojaDBV18_(rows)]));
  const ctx = ctxCrearV18_({ esquemas: schema, spreadsheetFactory: () => ({ getSheetByName: n => sheets[n] || null }) });
  const putRows = (table, objects) => {
    const prior = ctxLeerTablaV18_(ctx, table).length;
    const sh = sheets[table];
    const rows = matrix(table, objects);
    const body = rows.slice(1);
    while (body.length < prior) body.push(Array(schema[table].length).fill(''));
    if (body.length) sh.getRange(2, 1, body.length, schema[table].length).setValues(body);
    ctxInvalidarTablaV18_(ctx, table);
  };
  const addRows = (table, objects) => ctxInsertarFilasV18_(ctx, table, objects);
  const rows = table => ctxLeerTablaV18_(ctx, table);
  const movement = (id, tipo, fecha, estado = 'PREPARACION') => ({ movimiento_id: id, codigo: id, persona_id: 'P-' + id, tipo, operacion_id: 'SV-SS', fecha_efectiva: fecha, estado, jefatura_email: 'jefe@example.test' });
  const task = (id, mov, code, due, stateName = 'PENDIENTE', required = true) => ({ tarea_id: id, movimiento_id: mov, codigo_catalogo: code, categoria: /^(ON-005-|ON-030-)/.test(code) ? 'CREDENCIALES' : '', obligatoria: required, fecha_limite: due, estado: stateName, responsable_email: 'owner@example.test' });

  const noWork = alertasV19Evaluar_(ctx, { ahora: new Date('2026-10-08T14:00:00Z') });
  assert(noWork.disabled === false && noWork.condiciones === 0, 'evaluación activa sin condiciones es válida');
  assert(calendarioV19MoverDiasHabiles_(ctx, 'SV-SS', '2026-10-12', -1).toISOString().slice(0, 10) === '2026-10-09', 'lunes -1 = viernes');
  assert(calendarioV19MoverDiasHabiles_(ctx, 'SV-SS', '2026-10-12', -2).toISOString().slice(0, 10) === '2026-10-08', 'lunes -2 = jueves');
  assert(calendarioV19MoverDiasHabiles_(ctx, 'SV-SS', '2026-10-09', 1).toISOString().slice(0, 10) === '2026-10-12', 'viernes +1 = lunes');
  assert(calendarioV19MoverDiasHabiles_(ctx, 'SV-SS', '2026-10-09', 2).toISOString().slice(0, 10) === '2026-10-13', 'viernes +2 = martes');
  assert(calendarioV19MoverDiasHabiles_(ctx, 'SV-SS', '2026-10-12', 0).toISOString().slice(0, 10) === '2026-10-12', 'offset cero conserva fecha');
  assert(calendarioV19CompararFechas_('2026-01-01', '2026-01-02', 'UTC') === -1, 'comparación date-only');
  assert(calendarioV19HoyOperacion_(ctx, 'SV-SS', new Date('2026-10-08T05:30:00Z')) === '2026-10-07', 'hoy usa timezone de operación cerca de medianoche UTC');
  assert(calendarioV19FechaClave_(new Date('2026-10-08T00:00:00Z'), 'America/El_Salvador') === '2026-10-08', 'Date-only V1.8 a medianoche UTC conserva su fecha');
  let invalidDateOnly = false; try { calendarioV19FechaClave_('2026-10-08T00:00:00Z', 'America/El_Salvador'); } catch (_) { invalidDateOnly = true; }
  assert(invalidDateOnly, 'fecha con hora se rechaza donde se requiere date-only');
  let opError = false; try { calendarioV19EsDiaHabil_(ctx, 'NOPE', '2026-10-08'); } catch (_) { opError = true; }
  assert(opError, 'operación inexistente tiene error controlado');

  addRows('DiasNoLaborales', [
    { dia_no_laboral_id: 'H-GLOBAL', fecha: '2026-10-12', operacion_id: '*', activo: true },
    { dia_no_laboral_id: 'H-SS-GLOBAL-SAME-DATE', fecha: '2026-10-12', operacion_id: 'SV-SS', activo: true },
    { dia_no_laboral_id: 'H-SS', fecha: '2026-10-13', operacion_id: 'SV-SS', activo: true },
    { dia_no_laboral_id: 'H-OFF', fecha: '2026-10-14', operacion_id: 'SV-SS', activo: false }
  ]);
  assert(calendarioV19MoverDiasHabiles_(ctx, 'SV-SS', '2026-10-09', 1).toISOString().slice(0, 10) === '2026-10-14', 'feriado global y de operación se saltan');
  assert(calendarioV19MoverDiasHabiles_(ctx, 'SV-SS', '2026-10-09', 2).toISOString().slice(0, 10) === '2026-10-15', 'feriado específico y global se saltan; inactivo se ignora');
  assert(calendarioV19MoverDiasHabiles_(ctx, 'SV-SA', '2026-10-09', 1).toISOString().slice(0, 10) === '2026-10-13', 'feriado específico de SV-SS no se aplica a SV-SA');
  assert(calendarioV19MoverDiasHabiles_(ctx, 'SV-SS', '2026-02-27', 1).toISOString().slice(0, 10) === '2026-03-02', 'cruce de mes y fin de semana');
  assert(calendarioV19MoverDiasHabiles_(ctx, 'SV-SS', '2026-12-31', 1).toISOString().slice(0, 10) === '2027-01-01', 'cruce de año');
  assert(calendarioV19MoverDiasHabiles_(ctx, 'SV-SS', '2024-02-28', 1).toISOString().slice(0, 10) === '2024-02-29', 'año bisiesto');
  const duplicate = (() => { try { calendarioV19ValidarDiaNoLaboral_(ctx, { dia_no_laboral_id: 'H-DUP', fecha: '2026-10-12', operacion_id: '*', activo: true }); return false; } catch (_) { return true; } })();
  assert(duplicate, 'validador rechaza duplicado lógico activo');
  assert(calendarioV19ValidarDiaNoLaboral_(ctx, { dia_no_laboral_id: 'H-SA', fecha: '2026-10-12', operacion_id: 'SV-SA', activo: true }).fecha === '2026-10-12', 'feriado global y específico pueden coexistir');
  assert(tareaCalcularFechaLimiteV19_(ctx, 'SV-SS', '2026-10-12', '') === '', 'desfase vacío no equivale a cero');
  assert(tareaCalcularFechaLimiteV19_(ctx, 'SV-SS', '2026-10-12', -2).toISOString().slice(0, 10) === '2026-10-08', 'fecha límite usa días hábiles');

  // Las alertas siguientes usan calendario laboral limpio.
  putRows('DiasNoLaborales', []);

  putRows('Movimientos', [movement('M-RECALC', 'ONBOARDING', '2026-10-12')]);
  putRows('Tareas', [task('T-RECALC', 'M-RECALC', 'ON-010', '')]);
  putRows('Plantillas', [{ plantilla_id: 'P-RECALC', desfase_dias: -2 }]);
  notificacionV19ActualizarFila_(ctx, 'Tareas', 'tarea_id', 'T-RECALC', { plantilla_id: 'P-RECALC' });
  const previewRecalc = recalcularFechasLimiteV19_({ ctx });
  assert(previewRecalc.dryRun && previewRecalc.cambios === 1 && rows('Tareas')[0].fecha_limite === '', 'recalculo es dryRun y predeterminado no escribe');
  const appliedRecalc = recalcularFechasLimiteV19_({ ctx, dryRun: false });
  assert(appliedRecalc.aplicadas === 1 && calendarioV19FechaClave_(rows('Tareas')[0].fecha_limite, 'America/El_Salvador') === '2026-10-08', 'recalculo solo aplica con opción explícita');

  // Alta: umbral alcanzado abre una alerta y un evento; el segundo ciclo no duplica.
  putRows('Movimientos', [movement('M-ALTA', 'ONBOARDING', '2026-10-12')]);
  putRows('Tareas', [task('T-ACC', 'M-ALTA', 'ON-005-CORREO', '2026-10-12')]);
  let result = alertasV19Evaluar_(ctx, { ahora: new Date('2026-10-07T14:00:00Z') });
  assert(result.abiertas === 0 && rows('Alertas').length === 0, 'alta más de dos días hábiles antes no abre');
  putRows('DiasNoLaborales', [{ dia_no_laboral_id: 'H-THU', fecha: '2026-10-08', operacion_id: '*', activo: true }]);
  result = alertasV19Evaluar_(ctx, { ahora: new Date('2026-10-08T14:00:00Z') });
  assert(result.abiertas === 0 && rows('Alertas').length === 0, 'feriado no abre alerta temporal nueva');
  putRows('DiasNoLaborales', []);
  result = alertasV19Evaluar_(ctx, { ahora: new Date('2026-10-08T14:00:00Z') });
  assert(result.abiertas === 1 && result.eventos === 1 && rows('EventosNotificacion').length === 1, 'alta en umbral abre alerta y evento');
  const alertAlta = rows('Alertas')[0];
  assert(alertAlta.condition_key === 'ALTA_PROXIMA_ACCESOS_PENDIENTES:M-ALTA:2026-10-12', 'condition_key determinista alta');
  assert(JSON.stringify(JSON.parse(rows('EventosNotificacion')[0].datos_json)) === '{"accesos_pendientes_count":1}', 'payload de alta solo contiene count');
  result = alertasV19Evaluar_(ctx, { ahora: new Date('2026-10-08T15:00:00Z') });
  assert(result.abiertas === 0 && rows('Alertas').filter(a => a.estado === 'ABIERTA').length === 1 && rows('EventosNotificacion').length === 1, 'segunda evaluación no duplica');
  notificacionV19ActualizarFila_(ctx, 'Tareas', 'tarea_id', 'T-ACC', { estado: 'COMPLETADA' });
  alertasV19Evaluar_(ctx, { ahora: new Date('2026-10-09T14:00:00Z') });
  assert(rows('Alertas')[0].estado === 'RESUELTA', 'condición falsa resuelve alerta');
  notificacionV19ActualizarFila_(ctx, 'Tareas', 'tarea_id', 'T-ACC', { estado: 'PENDIENTE' });
  alertasV19Evaluar_(ctx, { ahora: new Date('2026-10-09T14:00:00Z') });
  assert(rows('Alertas').filter(a => a.estado === 'ABIERTA').length === 1 && rows('Alertas').length === 2 && rows('EventosNotificacion').length === 2, 'reapertura crea nueva alerta y evento');
  assert(rows('Alertas')[0].alerta_id !== rows('Alertas')[1].alerta_id, 'reapertura usa alerta_id nuevo');
  addRows('Movimientos', [movement('M-CANCEL', 'ONBOARDING', '2026-10-12', 'CANCELADO'), movement('M-COMPLETE', 'ONBOARDING', '2026-10-12', 'COMPLETADO')]);
  addRows('Tareas', [task('T-CANCEL', 'M-CANCEL', 'ON-005-CORREO', '2026-10-12'), task('T-COMPLETE', 'M-COMPLETE', 'ON-005-CORREO', '2026-10-12')]);
  alertasV19Evaluar_(ctx, { ahora: new Date('2026-10-09T15:00:00Z') });
  assert(!rows('Alertas').some(a => ['M-CANCEL', 'M-COMPLETE'].includes(a.movimiento_id)), 'movimientos CANCELADO y COMPLETADO quedan excluidos');

  // Cambio de fecha cierra la condition_key anterior y espera el umbral nuevo.
  notificacionV19ActualizarFila_(ctx, 'Movimientos', 'movimiento_id', 'M-ALTA', { fecha_efectiva: '2026-10-20' });
  alertasV19Evaluar_(ctx, { ahora: new Date('2026-10-09T14:00:00Z') });
  assert(rows('Alertas').filter(a => a.estado === 'ABIERTA').length === 0, 'cambio de fecha resuelve condición anterior sin abrir anticipadamente');
  alertasV19Evaluar_(ctx, { ahora: new Date('2026-10-16T14:00:00Z') });
  assert(rows('Alertas').some(a => a.estado === 'ABIERTA' && a.tipo_alerta === ALERTA_V19_TIPOS[0] && a.condition_key.endsWith(':2026-10-20')), 'fecha nueva abre alerta al alcanzar su nuevo umbral');

  // Fallo entre alerta y outbox: alerta queda abierta y evaluación siguiente recupera evento.
  const originalCreate = notificacionV19CrearEvento_;
  notificacionV19CrearEvento_ = () => { throw new Error('fallo inyectado'); };
  putRows('Movimientos', [movement('M-REC', 'ONBOARDING', '2026-10-12')]);
  putRows('Tareas', [task('T-REC', 'M-REC', 'ON-005-CORREO', '2026-10-12')]);
  alertasV19Evaluar_(ctx, { ahora: new Date('2026-10-08T14:00:00Z') });
  const sinEvento = rows('Alertas').find(a => a.movimiento_id === 'M-REC' && a.estado === 'ABIERTA');
  assert(sinEvento && !sinEvento.evento_id, 'fallo de evento conserva alerta ABIERTA');
  notificacionV19CrearEvento_ = originalCreate;
  const orphan = notificacionV19CrearEvento_(ctx, {
    evento_codigo: sinEvento.tipo_alerta, movimiento_id: sinEvento.movimiento_id,
    operacion_id: sinEvento.operacion_id, alerta_id: sinEvento.alerta_id,
    dedupe_key: 'ALERTA:' + sinEvento.alerta_id,
    datos_json: { accesos_pendientes_count: 1 }
  });
  assert(orphan.creado, 'fixture simula evento ya creado sin referencia en alerta');
  alertasV19Evaluar_(ctx, { ahora: new Date('2026-10-08T15:00:00Z') });
  assert(rows('Alertas').find(a => a.alerta_id === sinEvento.alerta_id).evento_id === orphan.evento.evento_id && rows('EventosNotificacion').filter(e => e.dedupe_key === 'ALERTA:' + sinEvento.alerta_id).length === 1, 'evaluación posterior encuentra por dedupe y enlaza el evento huérfano');

  // Baja considera BAJA_SOLICITADA como todavía activa y REVOCADO como resuelta.
  putRows('Movimientos', [movement('M-BAJA', 'OFFBOARDING', '2026-10-12')]);
  putRows('Tareas', []);
  putRows('Accesos', [{ acceso_id: 'A-BAJA', persona_id: 'P-M-BAJA', sistema_id: 'CORREO', estado: 'BAJA_SOLICITADA' }]);
  result = alertasV19Evaluar_(ctx, { ahora: new Date('2026-10-08T14:00:00Z') });
  assert(!rows('Alertas').some(a => a.movimiento_id === 'M-BAJA' && a.estado === 'ABIERTA'), 'baja antes del umbral no abre alerta');
  result = alertasV19Evaluar_(ctx, { ahora: new Date('2026-10-09T14:00:00Z') });
  const baja = rows('Alertas').find(a => a.movimiento_id === 'M-BAJA' && a.estado === 'ABIERTA');
  assert(baja && JSON.stringify(JSON.parse(rows('EventosNotificacion').find(e => e.alerta_id === baja.alerta_id).datos_json)) === '{"accesos_activos_count":1}', 'baja solicitada sigue contando como acceso activo');
  notificacionV19ActualizarFila_(ctx, 'Accesos', 'acceso_id', 'A-BAJA', { estado: 'REVOCADO' });
  alertasV19Evaluar_(ctx, { ahora: new Date('2026-10-09T15:00:00Z') });
  assert(rows('Alertas').find(a => a.alerta_id === baja.alerta_id).estado === 'RESUELTA', 'REVOCADO resuelve alerta de baja');

  // Tarea vencida: sábado no abre; lunes sí. Estados intermedios cuentan.
  putRows('Movimientos', [movement('M-DUE', 'ONBOARDING', '2026-10-20')]);
  putRows('Accesos', []);
  putRows('Tareas', [task('T-DUE', 'M-DUE', 'ON-005-CORREO', '2026-10-09', 'BLOQUEADA')]);
  result = alertasV19Evaluar_(ctx, { ahora: new Date('2026-10-10T14:00:00Z') });
  assert(!rows('Alertas').some(a => a.tarea_id === 'T-DUE' && a.estado === 'ABIERTA'), 'sábado no abre alerta nueva de tarea vencida');
  result = alertasV19Evaluar_(ctx, { ahora: new Date('2026-10-12T14:00:00Z') });
  const vencida = rows('Alertas').find(a => a.tarea_id === 'T-DUE' && a.estado === 'ABIERTA');
  assert(vencida && JSON.stringify(JSON.parse(rows('EventosNotificacion').find(e => e.alerta_id === vencida.alerta_id).datos_json)) === '{"fecha_vencimiento":"2026-10-09"}', 'lunes abre tarea vencida con fecha date-only mínima');
  assert(!alertasV19Evaluar_(ctx, { ahora: new Date('2026-10-12T14:00:00Z') }).disabled, 'evaluador permanece aislado de entrega');
  const off = diagnosticarAlertasV19_(ctx);
  assert(off.activas === true && off.alertas.abiertas > 0 && diagnosticarCalendarioV19_(ctx).dias_activos_globales === 0, 'diagnósticos de calendario y alertas');
  const disabledConfig = rows('Configuracion').find(c => c.clave === 'ALERTAS_V19_ACTIVAS');
  notificacionV19ActualizarFila_(ctx, 'Configuracion', 'clave', disabledConfig.clave, { valor: 'NO' });
  const before = rows('Alertas').length;
  assert(alertasV19Evaluar_(ctx, { ahora: new Date('2026-10-13T14:00:00Z') }).disabled && rows('Alertas').length === before, 'flag apagado devuelve disabled sin mutar');
  assert(notificacionV19ResolverResponsable_(ctx, 'RESPONSABLE_OPERATIVO', { movimiento_id: 'M-DUE' })[0] === 'jefe@example.test', 'responsable operativo viene de jefatura materializada');
  assert(notificacionV19ResolverResponsable_(ctx, 'RESPONSABLE_ACCESOS', { movimiento_id: 'M-DUE' })[0] === 'owner@example.test', 'responsable de accesos usa tareas del movimiento');
  putRows('Tareas', [
    task('T-DUE', 'M-DUE', 'ON-005-CORREO', '2026-10-09', 'BLOQUEADA'),
    task('T-ACCESS-2', 'M-DUE', 'ON-030-ACADEMIA', '2026-10-09', 'PENDIENTE'),
    { ...task('T-INVALID', 'M-DUE', 'ON-030-PROKEY', '2026-10-09'), responsable_email: 'invalid' }
  ]);
  putRows('ReglasNotificacion', [
    { regla_id: 'R-ACC', evento_codigo: ALERTA_V19_TIPOS[0], destinatario_tipo: 'RESPONSABLE_ACCESOS', operacion_id: '*', canal: 'EMAIL', activo: true },
    { regla_id: 'R-OP', evento_codigo: ALERTA_V19_TIPOS[0], destinatario_tipo: 'RESPONSABLE_OPERATIVO', operacion_id: '*', canal: 'EMAIL', activo: true }
  ]);
  const resolved = notificacionV19ResolverDestinatarios_(ctx, { evento_codigo: ALERTA_V19_TIPOS[0], movimiento_id: 'M-DUE', operacion_id: 'SV-SS' });
  assert(resolved.destinatarios.filter(d => d.email === 'owner@example.test').length === 1 && resolved.destinatarios.some(d => d.email === 'jefe@example.test') && resolved.diagnosticos.some(d => d.tipo === 'email_invalido'), 'resolvers dinámicos deduplican tareas y excluyen email inválido con diagnóstico');
  putRows('Movimientos', [movement('M-OFF', 'OFFBOARDING', '2026-10-12')]);
  putRows('Tareas', [{ ...task('T-OFF-004', 'M-OFF', 'OFF-004', '2026-10-12'), responsable_email: 'off-owner@example.test' }]);
  assert(notificacionV19ResolverResponsable_(ctx, 'RESPONSABLE_DESACTIVACION', { movimiento_id: 'M-OFF' })[0] === 'off-owner@example.test', 'responsable de desactivación respeta tarea ya resuelta/materializada');
  assert(rows('EventosNotificacion').every(e => e.estado === 'PENDIENTE'), 'eventos de alerta quedan PENDIENTE');

  // Previsualización es solo lectura y comparte la decisión del evaluador.
  putRows('Movimientos', [movement('M-PREVIEW', 'ONBOARDING', '2020-10-12'), movement('M-OTHER', 'ONBOARDING', '2020-10-12')]);
  putRows('Tareas', [task('T-PREVIEW', 'M-PREVIEW', 'ON-005-CORREO', '2020-10-12', 'PENDIENTE', false), task('T-PREVIEW-DUE', 'M-PREVIEW', 'ON-010-ENTREGA', '2020-10-07'), task('T-FUTURE', 'M-PREVIEW', 'ON-010-FUTURO', '2026-10-09'), task('T-OTHER', 'M-OTHER', 'ON-005-CORREO', '2020-10-12')]);
  putRows('Alertas', []);
  putRows('EventosNotificacion', []);
  const writes = { insert: ctxInsertarFilasV18_, update: notificacionV19ActualizarFila_, event: notificacionV19CrearEvento_, writeRange: ctxEscribirRangoV18_, mail: MailApp.sendEmail, lock: LockService.getScriptLock };
  let forbiddenWrites = 0, mailCalls = 0, lockCalls = 0;
  ctxInsertarFilasV18_ = () => { forbiddenWrites++; throw new Error('dry-run attempted insert'); };
  notificacionV19ActualizarFila_ = () => { forbiddenWrites++; throw new Error('dry-run attempted update'); };
  notificacionV19CrearEvento_ = () => { forbiddenWrites++; throw new Error('dry-run attempted event'); };
  ctxEscribirRangoV18_ = () => { forbiddenWrites++; throw new Error('dry-run attempted range write'); };
  MailApp.sendEmail = () => { mailCalls++; throw new Error('dry-run attempted mail'); };
  LockService.getScriptLock = () => { lockCalls++; throw new Error('dry-run attempted lock'); };
  const preview = alertasV19Evaluar_(ctx, { movimiento_id: 'M-PREVIEW', dryRun: true, ahora: new Date('2026-10-08T14:00:00Z') });
  const previewAgain = alertasV19Evaluar_(ctx, { movimiento_id: 'M-PREVIEW', dryRun: true, ahora: new Date('2026-10-08T14:00:00Z') });
  ctxInsertarFilasV18_ = writes.insert; notificacionV19ActualizarFila_ = writes.update; notificacionV19CrearEvento_ = writes.event; ctxEscribirRangoV18_ = writes.writeRange; MailApp.sendEmail = writes.mail; LockService.getScriptLock = writes.lock;
  assert(preview.dryRun && preview.alertas_que_abriria === 2 && preview.eventos_que_crearia === 2, 'previsualización detecta las dos alertas y eventos que abriría: ' + JSON.stringify(preview));
  assert(preview.detalle.some(d => d.condition_key.includes('T-FUTURE') && d.accion_prevista === 'SIN_CAMBIO'), 'preview identifica condición falsa sin alerta como SIN_CAMBIO');
  assert(JSON.stringify(preview) === JSON.stringify(previewAgain) && forbiddenWrites === 0 && mailCalls === 0 && lockCalls === 0, 'dry-run repetido es estable, no escribe, bloquea ni envía');
  assert(rows('Alertas').length === 0 && rows('EventosNotificacion').length === 0, 'dry-run conserva Alertas y outbox');
  const previewMovements = rows('Movimientos').map(m => m.fecha_efectiva);
  assert(previewMovements.every(f => f === '2020-10-12'), 'dry-run no modifica fechas de negocio');
  notificacionV19ActualizarFila_(ctx, 'Configuracion', 'clave', 'ALERTAS_V19_ACTIVAS', { valor: 'NO' });
  assert(alertasV19Evaluar_(ctx, { movimiento_id: 'M-PREVIEW', dryRun: true, ahora: new Date('2026-10-08T14:00:00Z') }).alertas_que_abriria === 2, 'dry-run funciona con alertas desactivadas');
  notificacionV19ActualizarFila_(ctx, 'Configuracion', 'clave', 'ALERTAS_V19_ACTIVAS', { valor: 'SI' });
  const oldCtxFactory = ctxCrearV18_, oldLogger = Logger.log;
  const logs = [];
  ctxCrearV18_ = () => ctx; Logger.log = value => logs.push(String(value));
  notificacionV19ActualizarFila_(ctx, 'Configuracion', 'clave', 'ALERTAS_V19_MOVIMIENTO_PRUEBA', { valor: 'M-PREVIEW' });
  const manualPreview = previsualizarAlertasManualV19();
  const manualCalendar = diagnosticarCalendarioManualV19();
  const manualAlerts = diagnosticarAlertasManualV19();
  assert(manualPreview.dryRun && manualCalendar.operaciones.length === 2 && manualAlerts.alertas.abiertas === 0 && logs.length === 3, 'wrappers manuales imprimen y conservan retorno');
  assert(!JSON.stringify(manualCalendar).includes('@') && !JSON.stringify(manualAlerts).includes('@'), 'diagnósticos no exponen correos');
  invalid(() => { notificacionV19ActualizarFila_(ctx, 'Configuracion', 'clave', 'ALERTAS_V19_MOVIMIENTO_PRUEBA', { valor: '' }); previsualizarAlertasManualV19(); });
  invalid(() => { notificacionV19ActualizarFila_(ctx, 'Configuracion', 'clave', 'ALERTAS_V19_MOVIMIENTO_PRUEBA', { valor: 'MISSING' }); previsualizarAlertasManualV19(); });
  notificacionV19ActualizarFila_(ctx, 'Configuracion', 'clave', 'ALERTAS_V19_MOVIMIENTO_PRUEBA', { valor: 'M-PREVIEW' });
  notificacionV19ActualizarFila_(ctx, 'Configuracion', 'clave', 'ALERTAS_V19_ACTIVAS', { valor: 'NO' });
  invalid(() => evaluarAlertasMovimientoPruebaV19());
  notificacionV19ActualizarFila_(ctx, 'Configuracion', 'clave', 'ALERTAS_V19_ACTIVAS', { valor: 'SI' });
  notificacionV19ActualizarFila_(ctx, 'Configuracion', 'clave', 'NOTIFICACIONES_V19_ACTIVAS', { valor: 'SI' });
  invalid(() => evaluarAlertasMovimientoPruebaV19());
  notificacionV19ActualizarFila_(ctx, 'Configuracion', 'clave', 'NOTIFICACIONES_V19_ACTIVAS', { valor: 'NO' });
  notificacionV19ActualizarFila_(ctx, 'Configuracion', 'clave', 'NOTIFICACIONES_V19_MODO', { valor: 'PRODUCCION' });
  invalid(() => evaluarAlertasMovimientoPruebaV19());
  notificacionV19ActualizarFila_(ctx, 'Configuracion', 'clave', 'NOTIFICACIONES_V19_MODO', { valor: 'PRUEBA' });
  // Este wrapper toma el reloj del runtime. Congelamos Date durante esta
  // llamada para que la tarea con vencimiento 2026-10-09 siga futura, igual
  // que en las previsualizaciones anteriores fijadas al 2026-10-08.
  const RealDate = Date;
  const fixedNow = '2026-10-08T14:00:00Z';
  globalThis.Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [fixedNow])); }
    static now() { return new RealDate(fixedNow).getTime(); }
  };
  let focused;
  try { focused = evaluarAlertasMovimientoPruebaV19(); }
  finally { globalThis.Date = RealDate; }
  assert(focused.abiertas === 2 && rows('Alertas').filter(a => a.movimiento_id === 'M-PREVIEW').length === 2, 'evaluación focalizada aplica solo el movimiento seleccionado');
  assert(rows('Alertas').every(a => a.movimiento_id === 'M-PREVIEW') && rows('EventosNotificacion').every(e => e.movimiento_id === 'M-PREVIEW'), 'movimiento B no recibe alertas ni eventos');
  const maintained = alertasV19Evaluar_(ctx, { movimiento_id: 'M-PREVIEW', dryRun: true, ahora: new Date('2026-10-08T14:00:00Z') });
  assert(maintained.alertas_que_mantendria === 2 && maintained.alertas_que_abriria === 0, 'preview posterior a evaluación predice MANTENER');
  notificacionV19ActualizarFila_(ctx, 'Tareas', 'tarea_id', 'T-PREVIEW-DUE', { estado: 'COMPLETADA' });
  const resolving = alertasV19Evaluar_(ctx, { movimiento_id: 'M-PREVIEW', dryRun: true, ahora: new Date('2026-10-08T14:00:00Z') });
  assert(resolving.alertas_que_resolveria === 1 && resolving.detalle.some(d => d.accion_prevista === 'RESOLVER'), 'preview predice RESOLVER al desaparecer una condición');
  alertasV19Evaluar_(ctx, { movimiento_id: 'M-PREVIEW', ahora: new Date('2026-10-08T14:00:00Z') });
  assert(rows('Alertas').filter(a => a.movimiento_id === 'M-PREVIEW' && a.estado === 'RESUELTA').length === 1, 'evaluación real aplica la resolución previsualizada');
  notificacionV19ActualizarFila_(ctx, 'Tareas', 'tarea_id', 'T-PREVIEW-DUE', { estado: 'PENDIENTE' });
  const reopenPreview = alertasV19Evaluar_(ctx, { movimiento_id: 'M-PREVIEW', dryRun: true, ahora: new Date('2026-10-08T14:00:00Z') });
  assert(reopenPreview.alertas_que_abriria === 1, 'preview predice ABRIR una nueva alerta después de reapertura');
  alertasV19Evaluar_(ctx, { movimiento_id: 'M-PREVIEW', ahora: new Date('2026-10-08T14:00:00Z') });
  assert(rows('Alertas').filter(a => a.movimiento_id === 'M-PREVIEW' && a.tipo_alerta === ALERTA_V19_TIPOS[2]).length === 2, 'reapertura real crea una alerta nueva sin reutilizar la resuelta');
  const otherAlert = { alerta_id: 'A-OTHER', tipo_alerta: ALERTA_V19_TIPOS[0], movimiento_id: 'M-OTHER', operacion_id: 'SV-SA', condition_key: 'ALTA_PROXIMA_ACCESOS_PENDIENTES:M-OTHER:2026-10-12', estado: 'ABIERTA', ultima_evaluacion_en: new Date('2026-10-01T12:00:00Z'), evento_id: 'EV-OTHER' };
  const resolvedOtherAlert = { ...otherAlert, alerta_id: 'A-OTHER-RESOLVED', condition_key: 'ALTA_PROXIMA_ACCESOS_PENDIENTES:M-OTHER:2026-09-01', estado: 'RESUELTA', ultima_evaluacion_en: new Date('2026-10-02T12:00:00Z'), resuelta_en: new Date('2026-10-02T12:00:00Z'), evento_id: 'EV-OTHER-RESOLVED' };
  addRows('Alertas', [otherAlert, resolvedOtherAlert]);
  addRows('EventosNotificacion', [
    { evento_id: 'EV-OTHER', evento_codigo: ALERTA_V19_TIPOS[0], movimiento_id: 'M-OTHER', operacion_id: 'SV-SA', alerta_id: 'A-OTHER', dedupe_key: 'ALERTA:A-OTHER', estado: 'PENDIENTE', origen: 'ALERTA' },
    { evento_id: 'EV-OTHER-RESOLVED', evento_codigo: ALERTA_V19_TIPOS[0], movimiento_id: 'M-OTHER', operacion_id: 'SV-SA', alerta_id: 'A-OTHER-RESOLVED', dedupe_key: 'ALERTA:A-OTHER-RESOLVED', estado: 'PROCESADO', origen: 'ALERTA' }
  ]);
  const previousLastEval = rows('Alertas').find(a => a.alerta_id === 'A-OTHER').ultima_evaluacion_en;
  const previousResolvedLastEval = rows('Alertas').find(a => a.alerta_id === 'A-OTHER-RESOLVED').ultima_evaluacion_en;
  alertasV19Evaluar_(ctx, { movimiento_id: 'M-PREVIEW', ahora: new Date('2026-10-09T14:00:00Z') });
  assert(rows('Alertas').find(a => a.alerta_id === 'A-OTHER').estado === 'ABIERTA' && rows('Alertas').find(a => a.alerta_id === 'A-OTHER').ultima_evaluacion_en.getTime() === previousLastEval.getTime(), 'evaluación focalizada no reconcilia ni toca última evaluación ajena');
  assert(rows('Alertas').find(a => a.alerta_id === 'A-OTHER-RESOLVED').estado === 'RESUELTA' && rows('Alertas').find(a => a.alerta_id === 'A-OTHER-RESOLVED').ultima_evaluacion_en.getTime() === previousResolvedLastEval.getTime(), 'evaluación focalizada conserva alertas resueltas ajenas');
  assert(rows('EventosNotificacion').find(e => e.evento_id === 'EV-OTHER').estado === 'PENDIENTE' && rows('EventosNotificacion').find(e => e.evento_id === 'EV-OTHER-RESOLVED').estado === 'PROCESADO', 'evaluación focalizada no modifica eventos/outbox de otro movimiento');
  putRows('Tareas', [task('T-OTHER', 'M-OTHER', 'ON-005-CORREO', '2026-10-12', 'COMPLETADA')]);
  alertasV19Evaluar_(ctx, { movimiento_id: 'M-OTHER', ahora: new Date('2026-10-09T15:00:00Z') });
  assert(rows('Alertas').find(a => a.alerta_id === 'A-OTHER').estado === 'RESUELTA', 'movimiento seleccionado sí puede resolver su alerta abierta');
  ctxCrearV18_ = oldCtxFactory; Logger.log = oldLogger;
  return { ok: true };
}
