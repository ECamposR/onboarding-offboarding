function pruebaEnvioDirigidoSalidaV19_() {
  const assert = (condition, message) => { if (!condition) throw new Error('Envío dirigido V1.9: ' + message); };
  const reject = (fn, message) => { let failed = false; try { fn(); } catch (_) { failed = true; } assert(failed, message); };
  const tables = ['Configuracion', 'EventosNotificacion', 'Notificaciones', 'Auditoria', 'Movimientos', 'Personas',
    'Operaciones', 'ContinuidadAccesos', 'ReglasNotificacion', 'Audiencias', 'MiembrosAudiencia', 'Usuarios', 'Permisos'];
  const targetMove = PRUEBA_ENVIO_DIRIGIDO_V19_MOVIMIENTO_ID_;
  const confirmId = 'SEV19:CONFIRMADA:' + targetMove;
  const timestamp = '2026-10-30T16:00:00.000Z';
  const profile = { usuario_id: 'U-ADMIN', email: 'admin@example.test', permisos: [{ rol: 'ADMIN', operacion_id: '*' }] };
  let id = 0;
  const makeFixture = (overrides = {}) => {
    const confirmationData = { fecha_salida_real: '2026-10-30', usuario_id: 'U-HR', email: 'hr@example.test',
      persona_id: 'P-TEST', confirmado_at: timestamp, estado_laboral_persona_antes: 'ACTIVO', estado_laboral_persona_despues: 'INACTIVO' };
    const eventData = { confirmacion_id: confirmId, fecha_salida_real: '2026-10-30', confirmado_at: timestamp,
      confirmado_por_usuario_id: 'U-HR', confirmado_por_email: 'hr@example.test', continuidad_estado_resumen: 'SIN_SOLICITUD' };
    const records = {
      Configuracion: [
        { clave: 'VERSION_DB', valor: '1.7.0' }, { clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: overrides.proc || 'NO' },
        { clave: 'NOTIFICACIONES_V19_ACTIVAS', valor: overrides.notifications || 'NO' },
        { clave: 'NOTIFICACIONES_V19_MODO', valor: 'PRUEBA' }, { clave: 'NOTIFICACIONES_V19_EMAIL_PRUEBA', valor: overrides.testEmail || 'jaime.campos@prohygiene.com' },
        { clave: 'NOTIFICACIONES_V19_DESDE', valor: overrides.cutoff !== undefined ? overrides.cutoff : '' }
      ],
      Movimientos: [{ movimiento_id: targetMove, codigo: PRUEBA_ENVIO_DIRIGIDO_V19_MOVIMIENTO_CODIGO_, persona_id: 'P-TEST',
        tipo: 'OFFBOARDING', operacion_id: 'MX-01', estado: 'EN_BAJA', perfil_proceso_id: 'PP-MX-01',
        procedimiento_snapshot_json: JSON.stringify({ schema: 1, perfil_proceso_id: 'PP-MX-01', operacion_id: 'MX-01', tipo_movimiento: 'OFFBOARDING' }),
        fecha_salida_real_confirmada: '2026-10-30', salida_efectiva_confirmada_por_usuario_id: 'U-HR',
        salida_efectiva_confirmada_por_email: 'hr@example.test', salida_efectiva_confirmada_at: timestamp }],
      Personas: [{ persona_id: 'P-TEST', nombre_completo: 'Persona sintética', estado_laboral: 'INACTIVO' }],
      Operaciones: [{ operacion_id: 'MX-01', nombre: 'MX-01', activa: true, zona_horaria: 'America/El_Salvador' }],
      ContinuidadAccesos: [],
      ReglasNotificacion: [{ regla_id: 'R-IT-MX01', evento_codigo: 'SALIDA_EFECTIVA_CONFIRMADA', destinatario_tipo: 'AUDIENCIA',
        destinatario_ref: 'A-IT', operacion_id: 'MX-01', canal: 'EMAIL', activo: true }],
      Audiencias: [{ audiencia_id: 'A-IT', codigo: 'IT', nombre: 'IT central', activo: true }],
      MiembrosAudiencia: [{ miembro_id: 'MI-IT', audiencia_id: 'A-IT', email: 'it-authorized@example.test', alcance_tipo: 'GLOBAL', activo: true }],
      Usuarios: [{ usuario_id: 'U-IT', email: 'it-authorized@example.test', activo: true }],
      Permisos: [{ email: 'it-authorized@example.test', rol: 'IT', operacion_id: 'MX-01' }],
      Auditoria: [{ evento_id: confirmId, fecha_hora: new Date(timestamp), usuario: 'hr@example.test', entidad: 'MOVIMIENTO',
        entidad_id: targetMove, accion: 'CONFIRMAR_SALIDA_EFECTIVA', valor_anterior: '{}', valor_nuevo: JSON.stringify(confirmationData), motivo: 'Fixture' }],
      EventosNotificacion: [{ evento_id: PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_, evento_codigo: 'SALIDA_EFECTIVA_CONFIRMADA',
        movimiento_id: targetMove, operacion_id: 'MX-01', datos_json: JSON.stringify(eventData),
        dedupe_key: 'NEGOCIO:SALIDA_EFECTIVA:' + targetMove, estado: overrides.eventState || 'PENDIENTE', intentos: 0,
        creado_en: new Date('2026-10-30T16:01:00.000Z'), procesado_en: '', ultimo_error: '', origen: 'NEGOCIO' }],
      Notificaciones: []
    };
    for (let i = 0; i < 15; i++) records.EventosNotificacion.push({ evento_id: 'ORD-' + i, evento_codigo: 'ALTA_CREADA',
      movimiento_id: 'MOVE-ORD-' + i, operacion_id: 'MX-01', datos_json: '{}', dedupe_key: 'NEGOCIO:ORD:' + i,
      estado: 'PENDIENTE', intentos: 0, creado_en: new Date('2026-10-29T00:00:00Z'), procesado_en: '', ultimo_error: '', origen: 'NEGOCIO' });
    if (overrides.missingTarget) records.EventosNotificacion.shift();
    if (overrides.multipleRecipients) {
      records.MiembrosAudiencia.push({ miembro_id: 'MI-IT-2', audiencia_id: 'A-IT', email: 'second-it@example.test', alcance_tipo: 'GLOBAL', activo: true });
      records.Usuarios.push({ usuario_id: 'U-IT-2', email: 'second-it@example.test', activo: true });
      records.Permisos.push({ email: 'second-it@example.test', rol: 'IT', operacion_id: 'MX-01' });
    }
    if (overrides.delivery) records.Notificaciones.push({ notificacion_id: 'DEL-TARGET', evento_id: PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_,
      movimiento_id: targetMove, evento_codigo: 'SALIDA_EFECTIVA_CONFIRMADA', destinatario: overrides.destination || overrides.testEmail || 'jaime.campos@prohygiene.com',
      canal: 'EMAIL', modo: 'PRUEBA', estado: overrides.deliveryState || 'PENDIENTE', intentos: overrides.attempts || 0,
      creado_at: new Date('2026-10-30T16:02:00Z'), procesando_at: '', enviado_at: '',
      clave_deduplicacion: PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_ + '|EMAIL|PRUEBA|' + (overrides.destination || overrides.testEmail || 'jaime.campos@prohygiene.com'), error: '' });
    if (overrides.duplicateTarget) records.EventosNotificacion.push({ ...records.EventosNotificacion[0] });
    if (overrides.otherDelivery) records.Notificaciones.push({ notificacion_id: 'DEL-OTHER', evento_id: 'ORD-0', movimiento_id: 'MOVE-ORD-0',
      evento_codigo: 'ALTA_CREADA', destinatario: 'other@example.test', canal: 'EMAIL', modo: 'PRUEBA', estado: 'PENDIENTE', intentos: 0,
      creado_at: new Date('2026-10-29T00:00:00Z'), procesando_at: '', enviado_at: '',
      clave_deduplicacion: 'ORD-0|EMAIL|PRUEBA|other@example.test', error: '' });
    const sheets = {};
    tables.forEach(table => {
      const matrix = [DB[table], ...(records[table] || []).map(row => DB[table].map(column => row[column] == null ? '' : row[column]))];
      sheets[table] = ctxPruebaHojaDBV18_(matrix);
      const originalRange = sheets[table].getRange;
      sheets[table].getMaxRows = () => 1000;
      sheets[table].getRange = (row, col, height, width) => {
        const range = originalRange(row, col, height, width);
        range.getFormulas = () => Array.from({ length: height }, () => Array(width).fill(''));
        if (table === 'EventosNotificacion') range.getDataValidation = () => ({
          getCriteriaType: () => 'VALUE_IN_LIST',
          getCriteriaValues: () => [NOTIFICACION_V19_EVENTOS, true]
        });
        return range;
      };
    });
    const ctx = ctxCrearV18_({ esquemas: Object.fromEntries(tables.map(table => [table, DB[table]])),
      spreadsheetFactory: () => ({ getSheetByName: name => sheets[name] || null }) });
    return { ctx, sheets };
  };
  const saved = { auth: authExigirAdminGlobal_, ids: dbNuevoId_, barrier: salidaEfectivaV19BarreraAbierta_,
    triggerVerify: verificarTriggersNotificacionesV19, scriptApp: typeof ScriptApp === 'undefined' ? undefined : ScriptApp,
    send: notificacionV19EnviarEmail_, createContext: ctxCrearV18_, newScriptApp: typeof ScriptApp === 'undefined' };
  let sends = 0;
  try {
    authExigirAdminGlobal_ = () => profile;
    dbNuevoId_ = () => 'DIR-TEST-' + (++id);
    salidaEfectivaV19BarreraAbierta_ = () => true; // Solo en fixtures: código y flags productivos no cambian.
    verificarTriggersNotificacionesV19 = () => ({ instalados: 0, esperados: 2, completo: false });
    if (saved.newScriptApp) globalThis.ScriptApp = { getProjectTriggers: () => [] };
    else ScriptApp.getProjectTriggers = () => [];
    notificacionV19EnviarEmail_ = () => { sends++; };

    const off = makeFixture();
    const rowsBefore = ctxLeerTablaV18_(off.ctx, 'EventosNotificacion').length;
    const preview = pruebaEnvioDirigidoPlan_(off.ctx);
    assert(preview.solo_lectura && !preview.apto_para_materializar && !preview.apto_para_enviar, 'flags/corte cerrados bloquean ambas acciones');
    assert(preview.destinatarios_it_total === 1 && preview.entregas_proyectadas === 1 && preview.otros_eventos_sin_tocar === 15,
      'proyecta destinatario IT y entrega PRUEBA sin activar el despacho');
    assert(preview.evento_creado_en_utc === '2026-10-30T16:01:00.000Z' &&
      preview.valor_recomendado_NOTIFICACIONES_V19_DESDE === preview.evento_creado_en_utc,
      'previsualización expone el timestamp exacto UTC que permite incluir el evento');
    assert(ctxLeerTablaV18_(off.ctx, 'EventosNotificacion').length === rowsBefore && ctxLeerTablaV18_(off.ctx, 'Notificaciones').length === 0 &&
      ctxLeerTablaV18_(off.ctx, 'Auditoria').length === 1 && sends === 0, 'previsualización no escribe auditorías, entregas ni correo');
    ctxCrearV18_ = () => off.ctx;
    authExigirAdminGlobal_ = () => { throw new Error('ADMIN global requerido'); };
    reject(() => previsualizarEnvioDirigidoSalidaV19(), 'preview público requiere ADMIN global');
    reject(() => materializarSalidaDirigidaPruebaV19(), 'materialización pública requiere ADMIN global');
    reject(() => enviarSalidaDirigidaPruebaV19(), 'envío público requiere ADMIN global');
    assert(ctxLeerTablaV18_(off.ctx, 'EventosNotificacion').length === rowsBefore && ctxLeerTablaV18_(off.ctx, 'Auditoria').length === 1,
      'rechazo de autorización no escribe');
    authExigirAdminGlobal_ = () => profile;
    ctxCrearV18_ = saved.createContext;
    reject(() => pruebaEnvioDirigidoMaterializarInternoV19_(off.ctx), 'materializador rechaza motor apagado');
    assert(ctxLeerTablaV18_(off.ctx, 'Notificaciones').length === 0, 'rechazo por barrera no altera el outbox');

    const duplicate = makeFixture({ duplicateTarget: true });
    assert(pruebaEnvioDirigidoPlan_(duplicate.ctx).errores.includes('evento_objetivo_ausente_duplicado_o_clave_contradictoria'), 'evento duplicado bloqueado');
    const missing = makeFixture({ missingTarget: true });
    assert(pruebaEnvioDirigidoPlan_(missing.ctx).errores.includes('evento_objetivo_ausente_duplicado_o_clave_contradictoria'), 'evento ausente bloqueado');
    const contradictory = makeFixture();
    const contradictoryTarget = ctxPorIndiceV18_(contradictory.ctx, 'EventosNotificacion', 'evento_id', PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_);
    notificacionV19ActualizarFila_(contradictory.ctx, 'EventosNotificacion', 'evento_id', contradictoryTarget.evento_id, { operacion_id: 'SV-SS' });
    assert(!pruebaEnvioDirigidoPlan_(contradictory.ctx).apto_para_materializar, 'operación contradictoria bloqueada');
    const unauthorized = makeFixture({ delivery: true, eventState: 'PROCESADO', destination: 'other@example.test' });
    assert(!pruebaEnvioDirigidoPlan_(unauthorized.ctx).apto_para_enviar, 'destinatario no igual a correo de prueba configurado bloqueado');
    const unauthorizedConfiguredAddress = makeFixture({ testEmail: 'other@example.test', proc: 'SI', notifications: 'SI',
      cutoff: '2026-10-01T00:00:00Z', eventState: 'PROCESADO', delivery: true });
    const unauthorizedPlan = pruebaEnvioDirigidoPlan_(unauthorizedConfiguredAddress.ctx);
    assert(!unauthorizedPlan.apto_para_enviar && !unauthorizedPlan.allowlist_prueba.correo_configurado_autorizado,
      'correo de prueba fuera de allowlist bloquea el envío dirigido antes de reservar');
    const unauthorizedBefore = ctxLeerTablaV18_(unauthorizedConfiguredAddress.ctx, 'Notificaciones')[0];
    reject(() => pruebaEnvioDirigidoEnviarInternoV19_(unauthorizedConfiguredAddress.ctx), 'servicio dirigido vuelve a rechazar el correo no autorizado');
    assert(ctxLeerTablaV18_(unauthorizedConfiguredAddress.ctx, 'Notificaciones')[0].estado === 'PENDIENTE' &&
      ctxLeerTablaV18_(unauthorizedConfiguredAddress.ctx, 'Notificaciones')[0].intentos === unauthorizedBefore.intentos,
      'rechazo dirigido previo al transporte no deja ENVIANDO ni incrementa intentos');
    const multipleRecipients = makeFixture({ proc: 'SI', notifications: 'SI', cutoff: '2026-10-01T00:00:00Z', multipleRecipients: true });
    assert(!pruebaEnvioDirigidoPlan_(multipleRecipients.ctx).apto_para_materializar &&
      !pruebaEnvioDirigidoPlan_(multipleRecipients.ctx).apto_para_enviar,
      'audiencia con múltiples destinatarios autorizados bloqueada para esta prueba individual');
    const invalidCutoff = makeFixture({ proc: 'SI', notifications: 'SI', cutoff: 'no-es-fecha' });
    assert(!pruebaEnvioDirigidoPlan_(invalidCutoff.ctx).apto_para_materializar && !pruebaEnvioDirigidoPlan_(invalidCutoff.ctx).apto_para_enviar,
      'corte inválido bloquea materialización y envío');

    const triggerBlocked = makeFixture({ proc: 'SI', notifications: 'SI', cutoff: '2026-10-30T16:01:00.000Z' });
    ScriptApp.getProjectTriggers = () => [{ getHandlerFunction: () => 'otroTrigger' }];
    assert(!pruebaEnvioDirigidoPlan_(triggerBlocked.ctx).apto_para_materializar && !pruebaEnvioDirigidoPlan_(triggerBlocked.ctx).apto_para_enviar,
      'cualquier trigger instalado bloquea ambas operaciones dirigidas');
    reject(() => pruebaEnvioDirigidoMaterializarInternoV19_(triggerBlocked.ctx), 'materializador interno exige cero triggers');
    ScriptApp.getProjectTriggers = () => [];

    const ready = makeFixture({ proc: 'SI', notifications: 'SI', cutoff: '2026-10-01T00:00:00Z', otherDelivery: true });
    const oldCount = ctxLeerTablaV18_(ready.ctx, 'EventosNotificacion').length;
    const materialized = pruebaEnvioDirigidoMaterializarInternoV19_(ready.ctx);
    assert(materialized.estado === 'MATERIALIZADA_Y_VERIFICADA' && materialized.notificacion_id === pruebaEnvioDirigidoIdEntrega_() && ctxLeerTablaV18_(ready.ctx, 'Notificaciones').filter(row => row.evento_id === PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_).length === 1,
      'materializa solamente el evento objetivo y verifica una entrega de prueba');
    const afterEvents = ctxLeerTablaV18_(ready.ctx, 'EventosNotificacion');
    assert(afterEvents.length === oldCount && afterEvents.filter(row => row.estado === 'PENDIENTE').length === 15 &&
      ctxPorIndiceV18_(ready.ctx, 'EventosNotificacion', 'evento_id', PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_).estado === 'PROCESADO',
      'los quince eventos ordinarios no se cambian');
    assert(ctxLeerTablaV18_(ready.ctx, 'Auditoria').filter(row => String(row.accion).includes('MATERIALIZAR_SALIDA_DIRIGIDA_V19')).length === 2,
      'intención y resultado de materialización auditados');
    const repeatedMaterialization = pruebaEnvioDirigidoMaterializarInternoV19_(ready.ctx);
    assert(repeatedMaterialization.estado === 'YA_MATERIALIZADA_Y_VERIFICADA' && ctxLeerTablaV18_(ready.ctx, 'Notificaciones').filter(row => row.evento_id === PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_).length === 1,
      'repetición es idempotente y no duplica entregas');

    const interrupted = makeFixture({ proc: 'SI', notifications: 'SI', cutoff: '2026-10-01T00:00:00Z' });
    const interruptedEvent = ctxPorIndiceV18_(interrupted.ctx, 'EventosNotificacion', 'evento_id', PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_);
    pruebaEnvioDirigidoAuditar_(interrupted.ctx, profile, pruebaEnvioDirigidoAuditIds_(interruptedEvent.evento_id, 'MATERIALIZAR').intent,
      'MATERIALIZAR_SALIDA_DIRIGIDA_V19_INTENCION', interruptedEvent.evento_id,
      { estado: 'PENDIENTE', entregas: 0 }, { evento_id: interruptedEvent.evento_id, clave_negocio: interruptedEvent.dedupe_key,
        destinatario_prueba: 'jaime.campos@prohygiene.com' }, 'Fixture de interrupción tras materializar.');
    notificacionV19ActualizarFila_(interrupted.ctx, 'EventosNotificacion', 'evento_id', interruptedEvent.evento_id, { estado: 'PROCESADO' });
    const interruptedDelivery = notificacionV19CrearEntregaObjeto_(interruptedEvent, 'jaime.campos@prohygiene.com', 'PRUEBA', pruebaEnvioDirigidoIdEntrega_());
    notificacionV19InsertarFilasLogicas_(interrupted.ctx, 'Notificaciones', [interruptedDelivery]);
    const recoveredAudit = pruebaEnvioDirigidoMaterializarInternoV19_(interrupted.ctx);
    assert(recoveredAudit.reconciliada === true && ctxLeerTablaV18_(interrupted.ctx, 'Notificaciones').filter(row => row.evento_id === interruptedEvent.evento_id).length === 1,
      'interrupción posterior a materialización se reconcilia sin crear entrega duplicada');
    assert(pruebaEnvioDirigidoPlan_(ready.ctx).apto_para_enviar, 'evento y entrega única quedan listos para envío dirigido bajo configuración de prueba');

    const exactCutoff = makeFixture({ proc: 'SI', notifications: 'SI', cutoff: '2026-10-30T16:01:00.000Z' });
    assert(pruebaEnvioDirigidoPlan_(exactCutoff.ctx).apto_para_materializar,
      'corte igual al creado_en UTC incluye el evento por comparación inclusiva');

    const sent = pruebaEnvioDirigidoEnviarInternoV19_(ready.ctx);
    assert(sent.estado === 'ENVIADA' && sent.recepcion_confirmada === false && sends === 1, 'un único transporte simulado finaliza ENVIADA sin afirmar recepción: ' + JSON.stringify(sent) + ', envíos=' + sends);
    assert(ctxPorIndiceV18_(ready.ctx, 'Notificaciones', 'notificacion_id', materialized.notificacion_id).estado === 'ENVIADA', 'solo la entrega objetivo se marca ENVIADA');
    assert(ctxLeerTablaV18_(ready.ctx, 'EventosNotificacion').filter(row => row.estado === 'PENDIENTE').length === 15, 'envío dirigido conserva intactos los demás eventos');
    assert(ctxPorIndiceV18_(ready.ctx, 'Notificaciones', 'notificacion_id', 'DEL-OTHER').estado === 'PENDIENTE', 'la entrega ordinaria ajena no se reserva ni se envía');
    reject(() => pruebaEnvioDirigidoEnviarInternoV19_(ready.ctx), 'segunda ejecución no reenvía la entrega ENVIADA');
    assert(sends === 1, 'la repetición no invoca el transporte');

    const uncertain = makeFixture({ proc: 'SI', notifications: 'SI', cutoff: '2026-10-01T00:00:00Z', eventState: 'PROCESADO', delivery: true });
    let ambiguousAttempts = 0;
    notificacionV19EnviarEmail_ = () => { ambiguousAttempts++; throw new Error('transport timeout'); };
    const uncertainResult = pruebaEnvioDirigidoEnviarInternoV19_(uncertain.ctx);
    assert(uncertainResult.estado === 'INCIERTA' && uncertainResult.recepcion_confirmada === false && ambiguousAttempts === 1,
      'timeout queda INCIERTA, no se asume recepción ni se repite');
    reject(() => pruebaEnvioDirigidoEnviarInternoV19_(uncertain.ctx), 'entrega INCIERTA no admite reintento dirigido');
    assert(ambiguousAttempts === 1, 'INCIERTA nunca vuelve a invocar transporte');

    ['ENVIANDO', 'ENVIADA', 'INCIERTA'].forEach(state => {
      const unsafe = makeFixture({ proc: 'SI', notifications: 'SI', cutoff: '2026-10-01T00:00:00Z', eventState: 'PROCESADO', delivery: true, deliveryState: state, attempts: 1 });
      assert(!pruebaEnvioDirigidoPlan_(unsafe.ctx).apto_para_enviar, state + ' bloquea nuevo envío');
      reject(() => pruebaEnvioDirigidoEnviarInternoV19_(unsafe.ctx), state + ' es rechazado por el servicio dirigido');
    });

    const publicFixture = makeFixture({ proc: 'SI', notifications: 'SI', cutoff: '2026-10-30T16:01:00.000Z' });
    notificacionV19EnviarEmail_ = () => { sends++; };
    ctxCrearV18_ = () => publicFixture.ctx;
    const publicMaterialization = materializarSalidaDirigidaPruebaV19();
    assert(publicMaterialization.resultado === 'MATERIALIZADA_Y_VERIFICADA' &&
      publicMaterialization.entrega_id === pruebaEnvioDirigidoIdEntrega_() && publicMaterialization.estado_entrega_nuevo === 'PENDIENTE',
      'wrapper público de materialización ejecuta solo el servicio dirigido y resume evidencia');
    const publicSend = enviarSalidaDirigidaPruebaV19();
    assert(publicSend.estado_entrega_nuevo === 'ENVIADA' && publicSend.mailapp_retorno_exitoso &&
      !publicSend.recepcion_confirmada && publicSend.intento_de_transporte,
      'wrapper público de envío hace un intento simulado y no afirma recepción: ' + JSON.stringify(publicSend));
    return { ok: true, escenarios: 16, correos_reales: 0 };
  } finally {
    authExigirAdminGlobal_ = saved.auth; dbNuevoId_ = saved.ids; salidaEfectivaV19BarreraAbierta_ = saved.barrier;
    verificarTriggersNotificacionesV19 = saved.triggerVerify; notificacionV19EnviarEmail_ = saved.send;
    ctxCrearV18_ = saved.createContext;
    if (saved.newScriptApp) delete globalThis.ScriptApp;
    else ScriptApp.getProjectTriggers = saved.scriptApp.getProjectTriggers;
  }
}
