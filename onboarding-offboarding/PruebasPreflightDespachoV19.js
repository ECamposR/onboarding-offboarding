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
    operacion_id: i === 14 ? 'MX-01' : 'SV-SS', origen: 'NEGOCIO', estado: 'PENDIENTE', creado_en: '2026-11-01T00:00:00.000Z',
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
    alerta: notificacionV19RevalidarAlertaEvento_, auth: authExigirAdminGlobal_, ctxFactory: ctxCrearV18_, logger: Logger.log,
    triggers: preflightDespachoV19LeerTriggers_
  };
  let mailCalls = 0;
  const oldMailApp = typeof MailApp === 'undefined' ? undefined : MailApp;
  try {
    notificacionV19ValidarEvento_ = () => true;
    notificacionV19ResolverReglas_ = (_ctx, event) => event.evento_id === 'NO-RULE'
      ? { reglas: [], diagnosticos: [] }
      : { reglas: [{ regla_id: 'R-' + event.evento_id, evento_codigo: event.evento_codigo, operacion_id: event.operacion_id,
        canal: 'EMAIL', destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'A-IT' }], diagnosticos: [] };
    notificacionV19ResolverDestinatarios_ = (_ctx, event) => event.evento_id === 'NO-RECIPIENT' || event.evento_id === 'NO-RULE'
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
    assert(hypothetical.NOTIFICACIONES_V19_ACTIVAS === 'SI_HIPOTETICO' && hypothetical.eventos_elegibles_por_estado_origen_corte_y_barrera === 0,
      'escenario hipotético cambia solo el flag y excluye los 15 históricos anteriores al corte');
    assert(!hypothetical.automatizacion.disponible && hypothetical.automatizacion.trigger_ciclo_presente === false,
      'cero triggers bloquea automatización, no la elegibilidad hipotética');
    assert(hypothetical.proyeccion_materializacion.entregas_nuevas === 0, 'no proyecta entregas para eventos históricos fuera del corte');
    assert(hypothetical.detalle_eventos.filter(row => row.resolucion_omitida_por === 'FUERA_DEL_CORTE').length === 15 &&
      hypothetical.detalle_eventos.filter(row => row.resolucion_estado === 'EVALUADA').length === 0 &&
      hypothetical.detalle_eventos.filter(row => row.reglas_aplicables_total === 0).length === 0,
      'eventos fuera del corte se reportan como no evaluados, no como carentes de regla');
    assert(result.evento_OFF_2026_0007.eventos.length === 1 && result.evento_OFF_2026_0007.eventos[0].estado === 'PROCESADO' &&
      result.evento_OFF_2026_0007.eventos[0].entregas[0].estado === 'ENVIADA' && !result.evento_OFF_2026_0007.eventos[0].nueva_entrega_proyectada,
      'OFF-2026-0007 permanece ya procesado/enviado sin segunda entrega');
    assert(result.entregas.candidatas_actuales === 0, 'la entrega ENVIADA no se considera candidata');
    assert(writes === 0 && mailCalls === 0 && ctx.metrics.rangeWrites === 0 && ctx.metrics.insertedRows === 0, 'cero escrituras y cero MailApp');

    const newEvents = [
      { evento_id: 'NEW-VALID', dedupe_key: 'K-NEW-VALID', evento_codigo: 'ALTA_CREADA', movimiento_id: 'M-NEW-VALID',
        operacion_id: 'SV-SS', origen: 'NEGOCIO', estado: 'PENDIENTE', creado_en: '2026-11-06T00:00:00.000Z', datos_json: '{}' },
      { evento_id: 'NO-RULE', dedupe_key: 'K-NO-RULE', evento_codigo: 'ALTA_CREADA', movimiento_id: 'M-NO-RULE',
        operacion_id: 'SV-SS', origen: 'NEGOCIO', estado: 'PENDIENTE', creado_en: '2026-11-06T00:01:00.000Z', datos_json: '{}' },
      { evento_id: 'NO-RECIPIENT', dedupe_key: 'K-NO-RECIPIENT', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, movimiento_id: 'M-NO-RECIPIENT',
        operacion_id: 'MX-01', origen: 'NEGOCIO', estado: 'PENDIENTE', creado_en: '2026-11-06T00:02:00.000Z', datos_json: '{}' }
    ];
    newEvents.forEach(row => preflightTestAddV19_(sheets.EventosNotificacion, DB.EventosNotificacion, row));
    ctxInvalidarTablaV18_(ctx, 'EventosNotificacion');
    const expanded = preflightDespachoV19Evaluar_(ctx);
    const expandedHypothetical = expanded.escenarios.activacion_hipotetica;
    const resolutionCounts = preflightDespachoV19ContarResoluciones_(expandedHypothetical.detalle_eventos);
    assert(expandedHypothetical.eventos_elegibles_por_estado_origen_corte_y_barrera === 3 &&
      expandedHypothetical.proyeccion_materializacion.entregas_nuevas === 1,
      'eventos posteriores al corte generan una entrega válida en la proyección');
    assert(resolutionCounts.sin_regla === 1 && resolutionCounts.sin_destinatario === 1 && resolutionCounts.validos === 1 &&
      resolutionCounts.omitidos_por_lote === 0 && resolutionCounts.omitidos_por_otros === 1,
      'clasifica por separado sin regla, sin destinatario y resolución válida: ' + JSON.stringify(resolutionCounts));
    assert(expandedHypothetical.detalle_eventos.find(row => row.evento_id === 'NO-RULE').resolucion_estado === 'EVALUADA' &&
      expandedHypothetical.detalle_eventos.find(row => row.evento_id === 'E-01').resolucion_omitida_por === 'FUERA_DEL_CORTE',
      'distingue evaluación de reglas y omisión por corte');

    const logLines = [];
    authExigirAdminGlobal_ = () => ({ email: 'admin@example.test' });
    ctxCrearV18_ = () => ctx;
    Logger.log = line => logLines.push(String(line));
    const publicResult = previsualizarDespachoAutomaticoV19();
    assert(publicResult.solo_lectura && logLines.length === 1 && JSON.parse(logLines[0]).eventos.total === 19 &&
      logLines[0].length < 100000, 'función pública exige ADMIN, registra un JSON compacto y se mantiene de solo lectura (log=' +
      logLines.length + ', size=' + (logLines[0] || '').length + ', total=' + (publicResult.eventos && publicResult.eventos.total) + ')');
    let contextReads = 0;
    ctxCrearV18_ = () => { contextReads++; return ctx; };
    logLines.length = 0;
    const summary = resumirPreflightDespachoAutomaticoV19();
    const summaryLine = logLines[0] || '';
    assert(contextReads === 1 && logLines.length === 1 && summaryLine.length < 6000 &&
      summary.json_caracteres === summaryLine.length && JSON.parse(summaryLine).json_caracteres === summaryLine.length,
      'el resumen usa una evaluación, emite JSON completo menor de 6000 caracteres y mide el registro: reads=' + contextReads +
      ', logs=' + logLines.length + ', chars=' + summaryLine.length + ', metric=' + summary.json_caracteres + ', top=' +
      JSON.stringify(Object.fromEntries(Object.entries(summary).map(([key, value]) => [key, JSON.stringify(value).length]))));
    assert(summary.totales.eventos === 19 && summary.totales.fuera_del_corte === 15 &&
      summary.escenarios.configuracion_actual.flag_notificaciones === 'NO_REAL' &&
      summary.escenarios.activacion_hipotetica.flag_notificaciones === 'SI_HIPOTETICO' &&
      summary.resolucion.sin_regla === 1 && summary.resolucion.sin_destinatario === 1 &&
      summary.resolucion.escenario_actual_omitidos_por_flag === 3 &&
      summary.resolucion.reglas_y_destinatarios_validos === 1 &&
      summary.evento_OFF_2026_0007.eventos[0].entregas[0].estado === 'ENVIADA',
      'el resumen contiene ambos escenarios, categorías corregidas y evento ya enviado');
    assert(!summary.configuracion.allowlist_prueba.correo_configurado_autorizado &&
      summary.configuracion.allowlist_prueba.destinatarios_autorizados_cantidad === 1 &&
      summary.configuracion.allowlist_prueba.entregas_prueba_no_autorizadas === 1 &&
      summary.resolucion.muestra_fuera_del_corte.length <= 3 && summary.escenarios.activacion_hipotetica.lote.length <= 3,
      'informa correo no permitido y entregas preexistentes no autorizadas con muestras acotadas');
    assert(summary.integridad.outbox.correcta && !summary.preparacion.automatizacion_disponible &&
      summary.preparacion.automatizacion_bloqueos.includes('triggers_faltantes'),
      'falta de triggers bloquea automatización pero no se clasifica como inconsistencia del outbox: ' + JSON.stringify({ integridad: summary.integridad.outbox,
        preparacion: summary.preparacion }));
    authExigirAdminGlobal_ = () => { throw new Error('ADMIN global requerido'); };
    let denied = false;
    try { resumirPreflightDespachoAutomaticoV19(); } catch (_) { denied = true; }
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
      estado: 'PENDIENTE', intentos: 0, modo: 'PRUEBA', destinatario: 'jaime.campos@prohygiene.com' }));
    const uncertain = { evento_id: 'O-UNCERTAIN', notificacion_id: 'N-UNCERTAIN', estado: 'INCIERTA', intentos: 1, modo: 'PRUEBA', destinatario: 'jaime.campos@prohygiene.com' };
    const reservationConfig = { modo: 'PRUEBA', emailPrueba: 'jaime.campos@prohygiene.com', desde: '2026-11-05T22:19:04.210Z' };
    assert(!notificacionV19EntregaEsCandidataReserva_(ctx, uncertain, { ...projectedEvents.get('O0'), evento_id: 'O-UNCERTAIN' }, reservationConfig, false),
      'INCIERTA no satisface el predicado real de reserva');
    const reserve = preflightDespachoV19SimularReservas_(deliveries.filter(delivery =>
      notificacionV19EntregaEsCandidataReserva_(ctx, delivery, projectedEvents.get(delivery.evento_id), reservationConfig, false)), projectedEvents);
    assert(reserve.orden.slice(0, 4).map(row => row.evento_id).join(',') === 'U0,U1,U2,O0' && reserve.orden.length === 12,
      'reservas usan el selector real 3:1 y excluyen INCIERTA');
    const configSheetValues = sheets.Configuracion._values;
    const configRow = configSheetValues.find(row => row[DB.Configuracion.indexOf('clave')] === 'NOTIFICACIONES_V19_EMAIL_PRUEBA');
    configRow[DB.Configuracion.indexOf('valor')] = 'jaime.campos@prohygiene.com';
    const validEventRow = sheets.EventosNotificacion._values.find(row => row[DB.EventosNotificacion.indexOf('evento_id')] === 'NEW-VALID').slice();
    sheets.EventosNotificacion._values.splice(1, sheets.EventosNotificacion._values.length - 1,
      ...sheets.EventosNotificacion._values.slice(1).filter(row => !['NO-RULE', 'NO-RECIPIENT', 'DUP-KEY', 'NEW-VALID'].includes(row[DB.EventosNotificacion.indexOf('evento_id')])));
    const sentRow = sheets.Notificaciones._values.find(row => row[DB.Notificaciones.indexOf('notificacion_id')] === 'N-OLD');
    sentRow[DB.Notificaciones.indexOf('destinatario')] = 'jaime.campos@prohygiene.com';
    sentRow[DB.Notificaciones.indexOf('clave_deduplicacion')] = 'EV19:SALIDA_EFECTIVA:M-OLD|EMAIL|PRUEBA|jaime.campos@prohygiene.com';
    ctxInvalidarTablaV18_(ctx, 'Configuracion'); ctxInvalidarTablaV18_(ctx, 'EventosNotificacion'); ctxInvalidarTablaV18_(ctx, 'Notificaciones');
    const noWorkReady = preflightDespachoV19Evaluar_(ctx);
    const noWorkSummary = preflightDespachoV19Resumir_(noWorkReady);
    assert(noWorkReady.preflight.integridad_outbox.correcta &&
      noWorkReady.preflight.ejecucion_manual.motor_habilitado_actualmente === false &&
      noWorkReady.preflight.ejecucion_manual.disponible_con_configuracion_actual === false &&
      noWorkReady.preflight.ejecucion_manual.motor_autorizado_manualmente === true &&
      noWorkReady.preflight.ejecucion_manual.disponible_si_se_habilita_flag === true &&
      noWorkReady.preflight.ejecucion_manual.sin_trabajo_elegible === true &&
      noWorkReady.preflight.trabajo_elegible.disponible === false,
      'sin trabajo, flag NO y allowlist válida: el ciclo manual está autorizado condicionalmente, pero no habilitado ni ejecutable ahora: ' +
      JSON.stringify({ config: noWorkReady.configuracion, allowlist: noWorkReady.allowlist_prueba,
        manual: noWorkReady.preflight.ejecucion_manual, trabajo: noWorkReady.preflight.trabajo_elegible,
        bloqueos: noWorkReady.preflight.bloqueos }));
    assert(noWorkReady.preflight.dictamen === noWorkSummary.dictamen &&
      noWorkSummary.dictamen === 'PREPARADO_SIN_TRABAJO_ELEGIBLE' && noWorkSummary.preparado_para_prueba_controlada &&
      noWorkSummary.causas.length === 0 && !noWorkSummary.riesgos.includes('destinatarios_no_autorizados') &&
      new Set(noWorkSummary.causas).size === noWorkSummary.causas.length &&
      noWorkSummary.preparacion.automatizacion_disponible === false,
      'resumen distingue integridad, autorización manual condicional, ausencia de trabajo y falta de triggers sin causas genéricas duplicadas');
    sheets.EventosNotificacion._values.push(validEventRow);
    ctxInvalidarTablaV18_(ctx, 'EventosNotificacion');
    const manualReady = preflightDespachoV19Evaluar_(ctx);
    assert(manualReady.preflight.ejecucion_manual.disponible_si_se_habilita_flag &&
      !manualReady.preflight.automatizacion_periodica.disponible && manualReady.preflight.integridad_outbox.correcta &&
      manualReady.preflight.trabajo_elegible.disponible &&
      manualReady.escenarios.activacion_hipotetica.automatizacion.trigger_ciclo_presente === false,
      'sin triggers, una configuración con evento permitido puede estar lista para ejecución manual y no automática: ' +
      JSON.stringify({ manual: manualReady.preflight.ejecucion_manual, automatizacion: manualReady.preflight.automatizacion_periodica,
        integridad: manualReady.preflight.integridad_outbox, muestras: manualReady.inconsistencias.muestras,
        bloqueos: manualReady.escenarios.activacion_hipotetica.bloqueos }));
    preflightDespachoV19LeerTriggers_ = () => ({ verificable: true, total_proyecto: 2,
      own: { instalados: 2, esperados: 2, por_handler: { [NOTIFICACION_V19_TRIGGER_CICLO]: 1,
        [NOTIFICACION_V19_TRIGGER_DIARIO]: 1 }, complete: true } });
    const triggersReady = preflightDespachoV19Evaluar_(ctx);
    assert(triggersReady.preflight.automatizacion_periodica.preparada_si_flag_activo === true &&
      triggersReady.preflight.automatizacion_periodica.disponible === false &&
      triggersReady.preflight.ejecucion_manual.motor_habilitado_actualmente === false,
      'triggers completos preparan automatización futura, pero el flag NO mantiene desactivado el motor');
    preflightDespachoV19LeerTriggers_ = original.triggers;
    const cap = notificacionV19OrdenarEventosCola_(Array.from({ length: 25 }, (_, i) => ({ evento_id: 'B' + i,
      evento_codigo: 'ALTA_CREADA', creado_en: new Date(i) })), NOTIFICACION_V19_MAX_LOTE);
    assert(cap.length === 20, 'selección respeta lote máximo 20');

    const noRuleEvent = { ...events[0], evento_id: 'NO-RULE', sin_regla: true };
    const analysis = preflightDespachoV19AnalizarEvento_(ctx, noRuleEvent, new Map(), true, true, true,
      { desde: cutoff, modo: 'PRUEBA', emailPrueba: 'qa@example.test' });
    assert(analysis.resultado_materializacion === 'PROCESADO' && analysis.reglas_aplicables_total === 0 &&
      analysis.entregas_proyectadas.length === 0, 'simula fielmente el evento ordinario sin reglas: procesado sin entregas');
    const noRecipientUrgent = { ...events[14], evento_id: 'NO-RECIPIENT' };
    const blocked = preflightDespachoV19AnalizarEvento_(ctx, noRecipientUrgent, new Map(), true, true, true,
      { desde: cutoff, modo: 'PRUEBA', emailPrueba: 'qa@example.test' });
    assert(blocked.resultado_materializacion === 'ERROR', 'evento prioritario bloquea destinatario no resuelto');

    return { ok: true, pruebas: 22, resumen_caracteres: summaryLine.length, escrituras: writes, mail_calls: mailCalls };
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
    preflightDespachoV19LeerTriggers_ = original.triggers;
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
