function pruebaPreflightDespachoAutomaticoV19Pura() {
  const assert = (condition, message) => { if (!condition) throw new Error('Preflight despacho V1.9: ' + message); };
  const tableNames = Object.keys(DB);
  const schemas = Object.fromEntries(tableNames.map(name => [name, DB[name]]));
  let writes = 0;
  const sheets = {};
  tableNames.forEach(name => {
    const matrix = [DB[name].slice()];
    sheets[name] = preflightTestSheetV19_(matrix, () => { writes++; });
  });
  const config = [
    ['VERSION_DB', '1.7.0'], ['PROCEDIMIENTOS_V19_ACTIVO', 'SI'],
    ['NOTIFICACIONES_V19_ACTIVAS', 'NO'], ['NOTIFICACIONES_V19_MODO', 'PRUEBA'],
    ['NOTIFICACIONES_V19_EMAIL_PRUEBA', 'qa@example.test'], ['NOTIFICACIONES_V19_DESDE', '2026-11-05T22:19:04.210Z'],
    ['ALERTAS_V19_ACTIVAS', 'NO'], ['ESTADOS_LABORALES_V19_AUTO', 'NO']
  ];
  config.forEach(([key, value]) => preflightTestAddV19_(sheets.Configuracion, DB.Configuracion, { clave: key, valor: value }));

  const events = [];
  const cutoff = '2026-11-05T22:19:04.210Z';
  for (let i = 0; i < 15; i++) events.push({ evento_id: 'E-' + String(i + 1).padStart(2, '0'), dedupe_key: 'K-' + i,
    evento_codigo: i === 14 ? NOTIFICACION_V19_SALIDA_EVENTO_ : 'ALTA_CREADA', movimiento_id: 'M-' + i,
    operacion_id: i === 14 ? 'MX-01' : 'SV-SS', origen: 'NEGOCIO', estado: 'PENDIENTE', creado_en: '2026-11-06T00:00:00.000Z',
    datos_json: '{}', ultimo_error: '', procesado_en: '' });
  events.push({ evento_id: 'EV19:SALIDA_EFECTIVA:M-OLD', dedupe_key: 'NEGOCIO:SALIDA_EFECTIVA:M-OLD',
    evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, movimiento_id: 'M-OLD', operacion_id: 'MX-01', origen: 'NEGOCIO',
    estado: 'PROCESADO', creado_en: '2026-11-06T00:00:00.000Z', datos_json: '{}', ultimo_error: '', procesado_en: '2026-11-06T00:01:00.000Z' });
  events.forEach(row => preflightTestAddV19_(sheets.EventosNotificacion, DB.EventosNotificacion, row));
  preflightTestAddV19_(sheets.Movimientos, DB.Movimientos, { movimiento_id: 'M-OLD', codigo: 'OFF-2026-0007', tipo: 'OFFBOARDING', operacion_id: 'MX-01' });
  preflightTestAddV19_(sheets.Notificaciones, DB.Notificaciones, { notificacion_id: 'N-OLD', evento_id: 'EV19:SALIDA_EFECTIVA:M-OLD',
    movimiento_id: 'M-OLD', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, destinatario: 'qa@example.test', canal: 'EMAIL',
    modo: 'PRUEBA', estado: 'ENVIADA', intentos: 1, clave_deduplicacion: 'EV19:SALIDA_EFECTIVA:M-OLD|EMAIL|PRUEBA|qa@example.test' });

  const ctx = ctxCrearV18_({ esquemas: schemas, metricas: true, spreadsheetFactory: () => ({ getSheetByName: name => sheets[name] || null }) });
  const original = {
    validar: notificacionV19ValidarEvento_, reglas: notificacionV19ResolverReglas_, destinatarios: notificacionV19ResolverDestinatarios_,
    barrera: notificacionV19SalidaDespachoHabilitado_, autorizado: notificacionV19EntregaSalidaDestinatarioAutorizado_,
    alerta: notificacionV19RevalidarAlertaEvento_, auth: authExigirAdminGlobal_, ctxFactory: ctxCrearV18_, logger: Logger.log
  };
  let mailCalls = 0;
  const oldMailApp = typeof MailApp === 'undefined' ? undefined : MailApp;
  try {
    notificacionV19ValidarEvento_ = () => true;
    notificacionV19ResolverReglas_ = (_ctx, event) => event.sin_regla
      ? { reglas: [], diagnosticos: [] }
      : { reglas: [{ regla_id: 'R-' + event.evento_id, evento_codigo: event.evento_codigo, operacion_id: event.operacion_id,
        canal: 'EMAIL', destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'A-IT' }], diagnosticos: [] };
    notificacionV19ResolverDestinatarios_ = (_ctx, event) => event.sin_destinatario || event.sin_regla
      ? { destinatarios: [], diagnosticos: [] }
      : { destinatarios: (event.multiples ? ['a@example.test', 'b@example.test'] : ['it@example.test']).map(email => ({ email })), diagnosticos: [] };
    notificacionV19SalidaDespachoHabilitado_ = () => true;
    notificacionV19EntregaSalidaDestinatarioAutorizado_ = () => true;
    notificacionV19RevalidarAlertaEvento_ = () => ({ vigente: true });
    if (typeof MailApp !== 'undefined') MailApp = { sendEmail: () => { mailCalls++; throw new Error('MailApp no debe invocarse en preflight'); } };

    const result = preflightDespachoV19Evaluar_(ctx);
    const actual = result.escenarios.configuracion_actual;
    const hypothetical = result.escenarios.activacion_hipotetica;
    assert(result.solo_lectura && result.eventos.total === 16, 'resumen compacto identifica los 16 eventos del fixture');
    assert(actual.NOTIFICACIONES_V19_ACTIVAS === 'NO_REAL' && actual.eventos_seleccionados_total === 0, 'flag NO evita ejecutar el ciclo real');
    assert(hypothetical.NOTIFICACIONES_V19_ACTIVAS === 'SI_HIPOTETICO' && hypothetical.eventos_elegibles_por_estado_origen_corte_y_barrera === 15,
      'escenario hipotético cambia solo el flag y evalúa los 15 pendientes');
    assert(!hypothetical.automatizacion.disponible && hypothetical.automatizacion.trigger_ciclo_presente === false,
      'cero triggers bloquea automatización, no la elegibilidad hipotética');
    assert(hypothetical.proyeccion_materializacion.entregas_nuevas === 15, 'proyecta una entrega PRUEBA por evento resoluble');
    assert(result.evento_OFF_2026_0007.eventos.length === 1 && result.evento_OFF_2026_0007.eventos[0].estado === 'PROCESADO' &&
      result.evento_OFF_2026_0007.eventos[0].entregas[0].estado === 'ENVIADA' && !result.evento_OFF_2026_0007.eventos[0].nueva_entrega_proyectada,
      'OFF-2026-0007 permanece ya procesado/enviado sin segunda entrega');
    assert(result.entregas.candidatas_actuales === 0, 'la entrega ENVIADA no se considera candidata');
    assert(writes === 0 && mailCalls === 0 && ctx.metrics.rangeWrites === 0 && ctx.metrics.insertedRows === 0, 'cero escrituras y cero MailApp');

    const logLines = [];
    authExigirAdminGlobal_ = () => ({ email: 'admin@example.test' });
    ctxCrearV18_ = () => ctx;
    Logger.log = line => logLines.push(String(line));
    const publicResult = previsualizarDespachoAutomaticoV19();
    assert(publicResult.solo_lectura && logLines.length === 1 && JSON.parse(logLines[0]).eventos.total === 16 &&
      logLines[0].length < 100000, 'función pública exige ADMIN, registra un JSON compacto y se mantiene de solo lectura (log=' +
      logLines.length + ', size=' + (logLines[0] || '').length + ', total=' + (publicResult.eventos && publicResult.eventos.total) + ')');
    authExigirAdminGlobal_ = () => { throw new Error('ADMIN global requerido'); };
    let denied = false;
    try { previsualizarDespachoAutomaticoV19(); } catch (_) { denied = true; }
    assert(denied && writes === 0 && mailCalls === 0, 'rechaza usuario no ADMIN sin efectos');

    const multiEvent = { ...events[0], evento_id: 'MULTI', multiples: true };
    const productionProjection = preflightDespachoV19AnalizarEvento_(ctx, multiEvent, new Map(), true, true, true,
      { desde: cutoff, modo: 'PRODUCCION', emailPrueba: '' });
    assert(productionProjection.destinatarios_resueltos_total === 2 && productionProjection.entregas_proyectadas.length === 2,
      'modo PRODUCCION proyecta cada destinatario resuelto');
    const testProjection = preflightDespachoV19AnalizarEvento_(ctx, multiEvent, new Map(), true, true, true,
      { desde: cutoff, modo: 'PRUEBA', emailPrueba: 'qa@example.test' });
    assert(testProjection.destinatarios_resueltos_total === 2 && testProjection.entregas_proyectadas.length === 1 &&
      testProjection.entregas_proyectadas[0].destinatario === 'qa@example.test', 'modo PRUEBA concentra una entrega en el destinatario configurado');

    preflightTestAddV19_(sheets.EventosNotificacion, DB.EventosNotificacion, { ...events[0], evento_id: 'DUP-KEY', estado: 'PENDIENTE' });
    ctxInvalidarTablaV18_(ctx, 'EventosNotificacion');
    const duplicateResult = preflightDespachoV19Evaluar_(ctx);
    assert(duplicateResult.inconsistencias.total_detectado > 0 && duplicateResult.inconsistencias.muestras.some(row => row.tipo === 'clave_evento_duplicada'),
      'detecta claves de negocio duplicadas en el outbox');
    assert(writes === 0 && mailCalls === 0, 'las proyecciones ampliadas siguen sin escribir ni enviar');

    const dateCases = [
      { evento_id: 'BEFORE', estado: 'PENDIENTE', origen: 'NEGOCIO', creado_en: '2026-11-05T22:19:04.209Z', evento_codigo: 'ALTA_CREADA' },
      { evento_id: 'EXACT', estado: 'PENDIENTE', origen: 'NEGOCIO', creado_en: cutoff, evento_codigo: 'ALTA_CREADA' },
      { evento_id: 'AFTER', estado: 'PENDIENTE', origen: 'NEGOCIO', creado_en: '2026-11-05T22:19:04.211Z', evento_codigo: 'ALTA_CREADA' },
      { evento_id: 'SOURCE', estado: 'PENDIENTE', origen: 'PRUEBA', creado_en: '2026-11-06T00:00:00Z', evento_codigo: 'ALTA_CREADA' }
    ];
    assert(!notificacionV19EventoCandidatoMaterializacion_(ctx, dateCases[0], { desde: cutoff }) &&
      notificacionV19EventoCandidatoMaterializacion_(ctx, dateCases[1], { desde: cutoff }) &&
      notificacionV19EventoCandidatoMaterializacion_(ctx, dateCases[2], { desde: cutoff }) &&
      !notificacionV19EventoCandidatoMaterializacion_(ctx, dateCases[3], { desde: cutoff }),
      'corte inclusivo y exclusión de origen no admitido');

    const priorityEvents = Array.from({ length: 7 }, (_, i) => ({ evento_id: 'U' + i, evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, creado_en: new Date(i) }))
      .concat(Array.from({ length: 5 }, (_, i) => ({ evento_id: 'O' + i, evento_codigo: 'ALTA_CREADA', creado_en: new Date(i) })));
    const order = notificacionV19OrdenarEventosCola_(priorityEvents, 20).map(event => event.evento_id);
    assert(order.slice(0, 4).join(',') === 'U0,U1,U2,O0' && order.length === 12, 'selección de eventos respeta 3:1 y luego atiende colas restantes');
    const projectedEvents = new Map(priorityEvents.map(event => [event.evento_id, { ...event, estado: 'PROCESADO',
      origen: 'NEGOCIO', creado_en: '2026-11-06T00:00:00Z' }]));
    const deliveries = priorityEvents.map(event => ({ evento_id: event.evento_id, notificacion_id: 'N-' + event.evento_id,
      estado: 'PENDIENTE', intentos: 0, modo: 'PRUEBA', destinatario: 'qa@example.test' }));
    const uncertain = { evento_id: 'O-UNCERTAIN', notificacion_id: 'N-UNCERTAIN', estado: 'INCIERTA', intentos: 1, modo: 'PRUEBA', destinatario: 'qa@example.test' };
    const reservationConfig = { modo: 'PRUEBA', desde: '2026-11-05T22:19:04.210Z' };
    assert(!notificacionV19EntregaEsCandidataReserva_(ctx, uncertain, { ...projectedEvents.get('O0'), evento_id: 'O-UNCERTAIN' }, reservationConfig, false),
      'INCIERTA no satisface el predicado real de reserva');
    const reserve = preflightDespachoV19SimularReservas_(deliveries.filter(delivery =>
      notificacionV19EntregaEsCandidataReserva_(ctx, delivery, projectedEvents.get(delivery.evento_id), reservationConfig, false)), projectedEvents);
    assert(reserve.orden.slice(0, 4).map(row => row.evento_id).join(',') === 'U0,U1,U2,O0' && reserve.orden.length === 12,
      'reservas usan el selector real 3:1 y excluyen INCIERTA');
    const cap = notificacionV19OrdenarEventosCola_(Array.from({ length: 25 }, (_, i) => ({ evento_id: 'B' + i,
      evento_codigo: 'ALTA_CREADA', creado_en: new Date(i) })), NOTIFICACION_V19_MAX_LOTE);
    assert(cap.length === 20, 'selección respeta lote máximo 20');

    const noRuleEvent = { ...events[0], evento_id: 'NO-RULE', sin_regla: true };
    const analysis = preflightDespachoV19AnalizarEvento_(ctx, noRuleEvent, new Map(), true, true, true,
      { desde: cutoff, modo: 'PRUEBA', emailPrueba: 'qa@example.test' });
    assert(analysis.resultado_materializacion === 'PROCESADO' && analysis.reglas_aplicables_total === 0 &&
      analysis.entregas_proyectadas.length === 0, 'simula fielmente el evento ordinario sin reglas: procesado sin entregas');
    const noRecipientUrgent = { ...events[14], evento_id: 'NO-IT', sin_destinatario: true };
    const blocked = preflightDespachoV19AnalizarEvento_(ctx, noRecipientUrgent, new Map(), true, true, true,
      { desde: cutoff, modo: 'PRUEBA', emailPrueba: 'qa@example.test' });
    assert(blocked.resultado_materializacion === 'ERROR', 'evento prioritario bloquea destinatario no resuelto');

    return { ok: true, pruebas: 16, escrituras: writes, mail_calls: mailCalls };
  } finally {
    notificacionV19ValidarEvento_ = original.validar;
    notificacionV19ResolverReglas_ = original.reglas;
    notificacionV19ResolverDestinatarios_ = original.destinatarios;
    notificacionV19SalidaDespachoHabilitado_ = original.barrera;
    notificacionV19EntregaSalidaDestinatarioAutorizado_ = original.autorizado;
    notificacionV19RevalidarAlertaEvento_ = original.alerta;
    authExigirAdminGlobal_ = original.auth;
    ctxCrearV18_ = original.ctxFactory;
    Logger.log = original.logger;
    if (oldMailApp !== undefined) MailApp = oldMailApp;
  }
}

function preflightTestSheetV19_(matrix, onWrite) {
  const values = matrix.map(row => row.slice());
  const sheet = {
    getMaxColumns: () => values[0].length,
    getMaxRows: () => Math.max(1000, values.length),
    getLastRow: () => values.length,
    getRange: (row, col, height, width) => ({
      getValues: () => Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => values[row - 1 + y]?.[col - 1 + x] ?? '')),
      getFormulas: () => Array.from({ length: height }, () => Array.from({ length: width }, () => '')),
      setValues: () => { onWrite(); throw new Error('fixture de preflight es de solo lectura'); }
    }),
    insertRowsAfter: () => { onWrite(); throw new Error('fixture de preflight es de solo lectura'); },
    setValue: () => { onWrite(); throw new Error('fixture de preflight es de solo lectura'); }
  };
  sheet._values = values;
  return sheet;
}

function preflightTestAddV19_(sheet, headers, object) {
  sheet._values.push(headers.map(header => object[header] == null ? '' : object[header]));
}
