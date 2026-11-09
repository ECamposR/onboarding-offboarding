/**
 * Preparación de prueba dirigida para la única salida efectiva autorizada.
 * Las operaciones públicas de escritura están preparadas y requieren ejecución
 * administrativa explícita. Ninguna se ejecuta durante sincronización.
 */
const PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_ =
  'EV19:SALIDA_EFECTIVA:03eaf459-4750-43a6-888b-146d1763f2a5';
const PRUEBA_ENVIO_DIRIGIDO_V19_MOVIMIENTO_ID_ = '03eaf459-4750-43a6-888b-146d1763f2a5';
const PRUEBA_ENVIO_DIRIGIDO_V19_MOVIMIENTO_CODIGO_ = 'OFF-2026-0007';
const PRUEBA_ENVIO_DIRIGIDO_V19_AUDIT_PREFIX_ = 'EV19:ADMIN:ENVIO_DIRIGIDO:';

/** ADMIN global; lectura exclusiva. No prepara entregas ni registra auditoría. */
function previsualizarEnvioDirigidoSalidaV19() {
  authExigirAdminGlobal_();
  let result;
  try { result = pruebaEnvioDirigidoPlan_(ctxCrearV18_()); }
  catch (error) {
    result = { solo_lectura: true, evento_objetivo: PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_,
      apto_para_materializar: false, apto_para_enviar: false,
      motivos_materializacion: ['No fue posible completar la inspección: ' + String(error && error.message || error).slice(0, 180)],
      motivos_envio: ['No fue posible completar la inspección; envío bloqueado.'], errores: ['inspeccion_incompleta'] };
  }
  Logger.log(JSON.stringify(result));
  return result;
}

/** PREPARADA: escritura limitada al evento objetivo; no invoca MailApp. */
function materializarSalidaDirigidaPruebaV19() {
  authExigirAdminGlobal_();
  return pruebaEnvioDirigidoEjecutarWrapper_('MATERIALIZAR');
}

/** PREPARADA: puede llamar a MailApp para una única entrega de prueba. */
function enviarSalidaDirigidaPruebaV19() {
  authExigirAdminGlobal_();
  return pruebaEnvioDirigidoEjecutarWrapper_('ENVIAR');
}

function pruebaEnvioDirigidoEjecutarWrapper_(accion) {
  let ctx, before = { evento: null, entregas: [] }, outcome;
  try {
    ctx = ctxCrearV18_();
    before = pruebaEnvioDirigidoEstadoFisico_(ctx);
    outcome = accion === 'MATERIALIZAR'
      ? pruebaEnvioDirigidoMaterializarInternoV19_(ctx)
      : pruebaEnvioDirigidoEnviarInternoV19_(ctx);
  } catch (error) {
    outcome = { ok: false, bloqueado: true, causa: String(error && error.message || error).slice(0, 240),
      estado_ambiguo: false };
  }
  let after = before;
  if (ctx) {
    try {
      ctxInvalidarTablaV18_(ctx, 'EventosNotificacion');
      ctxInvalidarTablaV18_(ctx, 'Notificaciones');
      after = pruebaEnvioDirigidoEstadoFisico_(ctx);
    } catch (_) { after = { evento: null, entregas: [], no_verificable: true }; }
  }
  const plan = ctx ? (() => { try { return pruebaEnvioDirigidoPlan_(ctx); } catch (_) { return null; } })() : null;
  const targetDelivery = after.entregas.length === 1 ? after.entregas[0] : null;
  const result = {
    solo_evento_objetivo: true, accion: accion, evento_id: PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_,
    movimiento_codigo: PRUEBA_ENVIO_DIRIGIDO_V19_MOVIMIENTO_CODIGO_,
    entrega_id: targetDelivery && targetDelivery.notificacion_id || pruebaEnvioDirigidoIdEntrega_(),
    estado_evento_anterior: before.evento && before.evento.estado || 'NO_VERIFICABLE',
    estado_evento_nuevo: after.evento && after.evento.estado || 'NO_VERIFICABLE',
    estado_entrega_anterior: before.entregas.length === 1 ? before.entregas[0].estado : before.entregas.length ? 'AMBIGUO' : 'AUSENTE',
    estado_entrega_nuevo: targetDelivery && targetDelivery.estado || (after.entregas.length ? 'AMBIGUO' : 'AUSENTE'),
    destinatario: targetDelivery && targetDelivery.destinatario || (plan && plan.destinatario_prueba_configurado || ''),
    regla_id: plan && plan.reglas && plan.reglas.length === 1 ? plan.reglas[0].regla_id : '',
    resultado: outcome && outcome.estado || (outcome && outcome.ok ? 'OK' : 'BLOQUEADO'),
    causa_bloqueo: outcome && (outcome.causa || outcome.error) || targetDelivery && targetDelivery.error || '',
    reintento_detectado: !!(outcome && (outcome.sin_cambios || outcome.reconciliada)),
    reintento_automatico: !!(outcome && outcome.reintento_automatico),
    estado_ambiguo: !!(outcome && (outcome.estado_ambiguo || outcome.estado === 'INCIERTA' || outcome.estado === 'RESULTADO_PENDIENTE_DE_VERIFICACION')) ||
      !!(accion === 'ENVIAR' && targetDelivery && ['ENVIANDO', 'INCIERTA'].includes(targetDelivery.estado)) || !!after.no_verificable,
    mailapp_retorno_exitoso: !!(outcome && outcome.proveedor_acepto),
    recepcion_confirmada: false,
    intento_de_transporte: accion === 'ENVIAR' && !!(targetDelivery && Number(targetDelivery.intentos || 0) > 0),
    auditoria: outcome && outcome.ok ? 'resultado_verificado' : 'verificar_intencion_y_estado_fisico'
  };
  Logger.log(JSON.stringify(result));
  return result;
}

function pruebaEnvioDirigidoEstadoFisico_(ctx) {
  const events = ctxLeerTablaV18_(ctx, 'EventosNotificacion').filter(row => row.evento_id === PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_);
  const deliveries = ctxLeerTablaV18_(ctx, 'Notificaciones').filter(row => row.evento_id === PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_);
  return { evento: events.length === 1 ? events[0] : null, entregas: deliveries };
}

function pruebaEnvioDirigidoPlan_(ctx) {
  const errors = [], warnings = [], blockersMaterialize = [], blockersSend = [];
  const uniqueConfig = key => {
    const rows = ctxLeerTablaV18_(ctx, 'Configuracion').filter(row => row.clave === key);
    return { count: rows.length, value: rows.length === 1 ? String(rows[0].valor || '').trim() : '' };
  };
  try { notificacionV19ExigirEsquemaRecuperacion_(ctx); }
  catch (error) { errors.push('esquema_o_encabezados_invalidos'); }
  ['ReglasNotificacion', 'Audiencias', 'MiembrosAudiencia', 'Usuarios', 'Permisos']
    .forEach(table => {
      try {
        if (JSON.stringify(ctxCabecerasV18_(ctx, table)) !== JSON.stringify(DB[table]) ||
            JSON.stringify(ctx._physicalHeaders[table] || []) !== JSON.stringify(DB[table])) errors.push('encabezados_incompatibles_' + table);
      } catch (_) { errors.push('encabezados_incompatibles_' + table); }
    });

  const allEvents = ctxLeerTablaV18_(ctx, 'EventosNotificacion');
  const allDeliveries = ctxLeerTablaV18_(ctx, 'Notificaciones');
  const matches = allEvents.filter(event => event.evento_id === PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_);
  const event = matches.length === 1 ? matches[0] : null;
  const eventCreatedDate = event && event.creado_en ? new Date(event.creado_en) : null;
  const eventCreatedIso = eventCreatedDate && Number.isFinite(eventCreatedDate.getTime()) ? eventCreatedDate.toISOString() : '';
  const deliveries = allDeliveries.filter(row => row.evento_id === PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_);
  const moveRows = ctxLeerTablaV18_(ctx, 'Movimientos').filter(row => row.movimiento_id === PRUEBA_ENVIO_DIRIGIDO_V19_MOVIMIENTO_ID_);
  const movement = moveRows.length === 1 ? moveRows[0] : null;
  const eventIdCount = allEvents.filter(row => row.evento_id === PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_).length;
  const dedupeKey = NOTIFICACION_V19_SALIDA_DEDUPE_PREFIX_ + PRUEBA_ENVIO_DIRIGIDO_V19_MOVIMIENTO_ID_;
  const dedupeCount = allEvents.filter(row => row.dedupe_key === dedupeKey).length;
  const deliveryIds = new Set(), deliveryKeys = new Set();
  let deliveryDuplicates = false;
  allDeliveries.forEach(row => {
    if (!row.notificacion_id || deliveryIds.has(row.notificacion_id)) deliveryDuplicates = true;
    deliveryIds.add(row.notificacion_id);
    if (row.evento_id === PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_) {
      if (!row.clave_deduplicacion || deliveryKeys.has(row.clave_deduplicacion)) deliveryDuplicates = true;
      deliveryKeys.add(row.clave_deduplicacion);
    }
  });

  let confirmation = { estado: 'NO_VERIFICABLE', motivo: 'Movimiento ausente o ambiguo.' };
  let expected = null, resolution = { destinatarios: [], diagnosticos: [{ tipo: 'evento_no_verificable' }] }, rules = [];
  if (movement) {
    try { confirmation = notificacionV19SalidaValidarConfirmacionPersistida_(ctx, movement); }
    catch (_) { confirmation = { estado: 'CONFIRMACION_INVALIDA', motivo: 'No se pudo validar la confirmación y su auditoría.' }; }
  }
  if (confirmation.estado === 'CONFIRMACION_COMPLETA') {
    try {
      expected = notificacionV19SalidaEventoEsperado_(ctx, confirmation);
      const applicable = notificacionV19ResolverReglas_(ctx, expected).reglas;
      const exact = applicable.filter(rule => rule.operacion_id === expected.operacion_id);
      rules = exact.length ? exact : applicable.filter(rule => !rule.operacion_id || rule.operacion_id === '*');
      resolution = notificacionV19ResolverDestinatarios_(ctx, expected);
    } catch (_) { errors.push('resolucion_de_reglas_o_destinatarios_fallo'); }
  }
  const exactEvent = !!event && event.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_ &&
    event.movimiento_id === PRUEBA_ENVIO_DIRIGIDO_V19_MOVIMIENTO_ID_ && event.operacion_id === 'MX-01' &&
    notificacionV19SalidaCoincideEvento_(event, expected || {});
  if (eventIdCount !== 1 || dedupeCount !== 1) errors.push('evento_objetivo_ausente_duplicado_o_clave_contradictoria');
  if (!eventCreatedIso) errors.push('timestamp_creacion_evento_ausente_o_invalido');
  if (!movement || moveRows.length !== 1 || movement.codigo !== PRUEBA_ENVIO_DIRIGIDO_V19_MOVIMIENTO_CODIGO_ ||
      movement.tipo !== 'OFFBOARDING' || movement.operacion_id !== 'MX-01') errors.push('movimiento_objetivo_ausente_ambiguo_o_incompatible');
  if (confirmation.estado !== 'CONFIRMACION_COMPLETA') errors.push('confirmacion_laboral_no_completa');
  if (!exactEvent) errors.push('contenido_del_evento_no_coincide_con_confirmacion');
  if (dedupeCount > 1 || eventIdCount > 1) errors.push('evento_o_dedupe_duplicado');
  if (resolution.diagnosticos.length || resolution.destinatarios.length !== 1) errors.push('se_requiere_un_unico_destinatario_it_autorizado');
  if (deliveryDuplicates) errors.push('entregas_objetivo_con_ids_o_claves_duplicadas');
  if (deliveries.some(row => !NOTIFICACION_V19_ESTADOS.includes(String(row.estado || '')))) errors.push('estado_de_entrega_desconocido');
  let targetHasFormula = false;
  if (event && ctx._rows.EventosNotificacion) {
    const record = ctx._rows.EventosNotificacion.find(row => row.data.evento_id === event.evento_id);
    if (record) {
      try {
        const formulas = ctxHojaV18_(ctx, 'EventosNotificacion').getRange(record.rowNumber, 1, 1, DB.EventosNotificacion.length).getFormulas()[0] || [];
        targetHasFormula = formulas.some(formula => String(formula || '') !== '');
      } catch (_) { targetHasFormula = true; }
    }
  }
  if (targetHasFormula) errors.push('formula_en_fila_del_evento_objetivo');
  let targetDeliveryFormula = false;
  if (ctx._rows.Notificaciones) {
    ctx._rows.Notificaciones.filter(row => row.data.evento_id === PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_).forEach(record => {
      try {
        const formulas = ctxHojaV18_(ctx, 'Notificaciones').getRange(record.rowNumber, 1, 1, DB.Notificaciones.length).getFormulas()[0] || [];
        if (formulas.some(formula => String(formula || '') !== '')) targetDeliveryFormula = true;
      } catch (_) { targetDeliveryFormula = true; }
    });
  }
  if (targetDeliveryFormula) errors.push('formula_en_fila_de_entrega_objetivo');
  let physicalValidationReady = false;
  if (event && ctx._rows.EventosNotificacion) {
    const record = ctx._rows.EventosNotificacion.find(row => row.data.evento_id === event.evento_id);
    if (record) {
      try { notificacionV19ExigirValidacionEventoFisica_(ctx, NOTIFICACION_V19_SALIDA_EVENTO_, record.rowNumber); physicalValidationReady = true; }
      catch (_) { physicalValidationReady = false; }
    }
  }
  if (!physicalValidationReady) errors.push('validacion_fisica_evento_ausente_o_incompatible');

  const config = notificacionV19Config_(ctx);
  const proc = uniqueConfig('PROCEDIMIENTOS_V19_ACTIVO');
  const notif = uniqueConfig('NOTIFICACIONES_V19_ACTIVAS');
  const cutoffRow = uniqueConfig('NOTIFICACIONES_V19_DESDE');
  const modeRow = uniqueConfig('NOTIFICACIONES_V19_MODO');
  const emailTestRow = uniqueConfig('NOTIFICACIONES_V19_EMAIL_PRUEBA');
  const cutoff = notificacionV19FechaDesde_(cutoffRow.value);
  const cutoffValid = cutoffRow.count === 1 && !!cutoff;
  const inCut = !!event && cutoffValid && notificacionV19EventoDentroCorte_(event, cutoff);
  const procReady = proc.count === 1 && proc.value.toUpperCase() === 'SI' && notificacionV19SalidaDespachoHabilitado_(ctx);
  const notificationReady = notif.count === 1 && notif.value.toUpperCase() === 'SI';
  const testModeReady = modeRow.count === 1 && modeRow.value.toUpperCase() === 'PRUEBA' &&
    emailTestRow.count === 1 && !!config.emailPrueba && !config.problemas.length;
  const allowlistState = notificacionV19AllowlistCorreoPruebaEstado_(emailTestRow.value);
  const testTransportReady = allowlistState.transporte_prueba_habilitado === true;
  const triggers = pruebaEnvioDirigidoContarTriggers_();
  if (!procReady) blockersMaterialize.push('PROCEDIMIENTOS_V19_ACTIVO o barrera de salida efectiva no habilitados.');
  if (!notificationReady) blockersMaterialize.push('NOTIFICACIONES_V19_ACTIVAS no está exactamente en SI.');
  if (!testModeReady) blockersMaterialize.push('MODO=PRUEBA y NOTIFICACIONES_V19_EMAIL_PRUEBA válido y único son obligatorios.');
  if (!cutoffValid) blockersMaterialize.push('NOTIFICACIONES_V19_DESDE debe ser único y contener una fecha válida.');
  else if (!inCut) blockersMaterialize.push('El evento está antes del corte NOTIFICACIONES_V19_DESDE.');
  if (!triggers.verificable || triggers.total !== 0) blockersMaterialize.push('La operación dirigida requiere que se pueda verificar cero triggers instalados.');
  if (matches.length !== 1 || !exactEvent || confirmation.estado !== 'CONFIRMACION_COMPLETA') blockersMaterialize.push('El evento objetivo y su confirmación no están íntegros y son únicos.');
  if (resolution.diagnosticos.length || resolution.destinatarios.length !== 1) blockersMaterialize.push('Se requiere exactamente un destinatario IT autorizado para esta prueba dirigida.');
  if (deliveries.length) blockersMaterialize.push('El evento ya tiene entregas; no se repetirá la materialización.');
  if (event && event.estado !== 'PENDIENTE') blockersMaterialize.push('El evento no está PENDIENTE; revisar su estado antes de materializar.');

  const testAddress = config.emailPrueba || '';
  const onlyOneTestDelivery = deliveries.length === 1 && deliveries[0].modo === 'PRUEBA' &&
    notificacionV19EmailUnicoEstricto_(deliveries[0].destinatario) === notificacionV19EmailUnicoEstricto_(testAddress) &&
    deliveries[0].canal === 'EMAIL' && !deliveries[0].cc && !deliveries[0].bcc && !deliveries[0].to;
  if (!notificationReady) blockersSend.push('NOTIFICACIONES_V19_ACTIVAS no está exactamente en SI.');
  if (!procReady) blockersSend.push('PROCEDIMIENTOS_V19_ACTIVO o la barrera IT están cerrados.');
  if (!testModeReady || !testAddress) blockersSend.push('No hay una dirección de prueba única configurada en modo PRUEBA.');
  if (!allowlistState.allowlist_definida) blockersSend.push('La allowlist de correo PRUEBA está ausente o inválida.');
  else if (!allowlistState.correo_configurado_autorizado) blockersSend.push('El correo PRUEBA configurado no pertenece a la allowlist de código.');
  if (!cutoffValid || !inCut) blockersSend.push('Falta un corte válido que incluya el evento.');
  if (triggers.total !== 0) blockersSend.push('La prueba dirigida exige cero triggers de proyecto.');
  if (!triggers.verificable) blockersSend.push('No se pudo comprobar que el proyecto tenga cero triggers.');
  if (matches.length !== 1 || !exactEvent || event.estado !== 'PROCESADO') blockersSend.push('Se requiere el único evento íntegro en estado PROCESADO.');
  if (!onlyOneTestDelivery) blockersSend.push('Se requiere exactamente una entrega EMAIL/PRUEBA al destinatario de prueba configurado.');
  if (deliveryDuplicates || deliveries.some(row => row.estado !== 'PENDIENTE')) blockersSend.push('La entrega está duplicada o no está PENDIENTE; no se reintentará.');
  if (resolution.diagnosticos.length || resolution.destinatarios.length !== 1) blockersSend.push('Se requiere exactamente un destinatario IT autorizado para esta prueba dirigida.');

  if (deliveries.some(row => ['ENVIANDO', 'ENVIADA', 'INCIERTA'].includes(row.estado))) warnings.push('Hay una entrega reservada, enviada o incierta; nunca se reenviará automáticamente.');
  if (allEvents.length !== 16) warnings.push('La cantidad de eventos difiere de los 16 informados; el escritor dirigido conservaría los demás.');
  if (triggers.total) warnings.push('Hay triggers de proyecto; la operación de envío dirigida se bloquearía.');
  const result = {
    solo_lectura: true, evento_objetivo: PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_,
    movimiento: { id: movement && movement.movimiento_id || PRUEBA_ENVIO_DIRIGIDO_V19_MOVIMIENTO_ID_, codigo: movement && movement.codigo || '', tipo: movement && movement.tipo || '', operacion_id: movement && movement.operacion_id || '' },
    estado_evento: event && event.estado || 'AUSENTE', coincidencias_evento: matches.length,
    evento_creado_en_utc: eventCreatedIso,
    valor_recomendado_NOTIFICACIONES_V19_DESDE: eventCreatedIso,
    comparacion_corte: 'El evento es elegible cuando creado_en >= NOTIFICACIONES_V19_DESDE; usar exactamente el timestamp UTC ISO indicado lo incluye.',
    coincidencias_clave_negocio: dedupeCount, evento_coincide_confirmacion: exactEvent,
    validacion_fisica_evento_correcta: physicalValidationReady,
    confirmacion: { estado: confirmation.estado, id: confirmation.confirmacion_id || '', fecha_real: confirmation.fecha_salida_real || '', motivo: confirmation.motivo || '' },
    reglas: rules.map(rule => ({ regla_id: rule.regla_id, operacion_id: rule.operacion_id || 'GENERAL', audiencia_id: rule.destinatario_ref, canal: rule.canal })),
    destinatarios_it_autorizados: resolution.destinatarios.map(item => ({ email: item.email, audiencia_id: item.fuente_ref || resolution.audiencia_id || '' })),
    audiencia_id: resolution.audiencia_id || rules[0] && rules[0].destinatario_ref || '', destinatarios_it_total: resolution.destinatarios.length,
    destinatario_prueba_configurado: testAddress, allowlist_prueba: { definida: allowlistState.allowlist_definida,
      destinatarios_autorizados_cantidad: allowlistState.destinatarios_autorizados_cantidad,
      correo_configurado_autorizado: allowlistState.correo_configurado_autorizado,
      transporte_prueba_habilitado: allowlistState.transporte_prueba_habilitado },
    entregas_proyectadas: config.modo === 'PRUEBA' && testAddress && resolution.destinatarios.length ? 1 : resolution.destinatarios.length,
    id_entrega_determinista_propuesto: pruebaEnvioDirigidoIdEntrega_(),
    modo: modeRow.value || '', flags: { procedimientos: proc.value || 'AUSENTE', notificaciones: notif.value || 'AUSENTE', corte: cutoffRow.value || '' },
    triggers, entregas_existentes: deliveries.map(row => ({ id: row.notificacion_id, estado: row.estado, modo: row.modo, destinatario: row.destinatario, intentos: Number(row.intentos || 0) })),
    otros_eventos_sin_tocar: Math.max(0, allEvents.length - matches.length),
    requisitos_materializacion: { admin_global: 'requerido', motor_activo: notificationReady, modo_prueba: testModeReady, corte_valido_y_aplicable: cutoffValid && inCut, escritor: 'evento exacto; sin worker global; sin MailApp' },
    requisitos_envio: { admin_global: 'requerido', motor_activo: notificationReady, cero_triggers: triggers.total === 0, una_entrega_prueba: onlyOneTestDelivery, estado_reintentable: deliveries.length === 1 && deliveries[0].estado === 'PENDIENTE', MailApp: 'un único intento; retorno no demuestra recepción' },
    apto_para_materializar: errors.length === 0 && blockersMaterialize.length === 0,
    motivos_materializacion: [...new Set([...errors, ...blockersMaterialize])],
    apto_para_enviar: errors.length === 0 && blockersSend.length === 0,
    motivos_envio: [...new Set([...errors, ...blockersSend])], errores: [...new Set(errors)], advertencias: warnings
  };
  return result;
}

function pruebaEnvioDirigidoContarTriggers_() {
  try {
    if (typeof ScriptApp === 'undefined' || !ScriptApp.getProjectTriggers) return { total: -1, v19: -1, verificable: false };
    const triggers = ScriptApp.getProjectTriggers() || [];
    const v19Handlers = [NOTIFICACION_V19_TRIGGER_CICLO, NOTIFICACION_V19_TRIGGER_DIARIO];
    return { total: triggers.length, v19: triggers.filter(trigger => v19Handlers.includes(trigger.getHandlerFunction())).length, verificable: true };
  } catch (_) { return { total: -1, v19: -1, verificable: false }; }
}

function pruebaEnvioDirigidoRequisitosMotor_(ctx, event) {
  const config = notificacionV19Config_(ctx);
  const rows = ctxLeerTablaV18_(ctx, 'Configuracion');
  const cutoffRows = rows.filter(row => row.clave === 'NOTIFICACIONES_V19_DESDE');
  const cutoff = cutoffRows.length === 1 && notificacionV19FechaDesde_(cutoffRows[0].valor);
  const procRows = rows.filter(row => row.clave === 'PROCEDIMIENTOS_V19_ACTIVO');
  const notificationRows = rows.filter(row => row.clave === 'NOTIFICACIONES_V19_ACTIVAS');
  const modeRows = rows.filter(row => row.clave === 'NOTIFICACIONES_V19_MODO');
  const testEmailRows = rows.filter(row => row.clave === 'NOTIFICACIONES_V19_EMAIL_PRUEBA');
  const blockers = [];
  if (!config.activas || notificationRows.length !== 1 || String(notificationRows[0].valor).trim().toUpperCase() !== 'SI') blockers.push('NOTIFICACIONES_V19_ACTIVAS debe ser SI.');
  if (procRows.length !== 1 || String(procRows[0].valor).trim().toUpperCase() !== 'SI' || !notificacionV19SalidaDespachoHabilitado_(ctx)) blockers.push('Procedimientos o barrera IT desactivados.');
  if (config.modo !== 'PRUEBA' || !config.emailPrueba || config.problemas.length) blockers.push('Se requiere modo PRUEBA y correo de prueba válido.');
  if (modeRows.length !== 1 || String(modeRows[0].valor || '').trim().toUpperCase() !== 'PRUEBA' ||
      testEmailRows.length !== 1 || notificacionV19Email_(testEmailRows[0].valor) !== config.emailPrueba) {
    blockers.push('NOTIFICACIONES_V19_MODO y NOTIFICACIONES_V19_EMAIL_PRUEBA deben ser únicos y coherentes.');
  }
  if (!cutoff || !notificacionV19EventoDentroCorte_(event, cutoff)) blockers.push('Corte ausente, inválido o posterior al evento.');
  const triggers = pruebaEnvioDirigidoContarTriggers_();
  if (!triggers.verificable || triggers.total !== 0) blockers.push('La operación dirigida requiere cero triggers verificables.');
  return { ok: blockers.length === 0, config, blockers };
}

function pruebaEnvioDirigidoAuditIds_(eventId, action) {
  return { intent: PRUEBA_ENVIO_DIRIGIDO_V19_AUDIT_PREFIX_ + action + ':' + eventId + ':INTENCION',
    done: PRUEBA_ENVIO_DIRIGIDO_V19_AUDIT_PREFIX_ + action + ':' + eventId + ':RESULTADO' };
}

function pruebaEnvioDirigidoIdEntrega_() {
  return 'EV19:ENTREGA:PRUEBA:SALIDA_EFECTIVA:' + PRUEBA_ENVIO_DIRIGIDO_V19_MOVIMIENTO_ID_;
}

function pruebaEnvioDirigidoAuditar_(ctx, profile, id, action, entityId, previous, next, reason) {
  ctxInvalidarTablaV18_(ctx, 'Auditoria');
  const current = ctxLeerTablaV18_(ctx, 'Auditoria').filter(row => row.evento_id === id);
  if (current.length) {
    if (current.length === 1 && current[0].accion === action && current[0].entidad === 'EVENTO_NOTIFICACION' &&
        current[0].entidad_id === entityId && current[0].usuario === profile.email) return current[0];
    throw new Error('Auditoría de envío dirigido duplicada o contradictoria.');
  }
  const row = { evento_id: id, fecha_hora: new Date(), usuario: profile.email, entidad: 'EVENTO_NOTIFICACION',
    entidad_id: entityId, accion: action, valor_anterior: JSON.stringify(previous || {}),
    valor_nuevo: JSON.stringify(next || {}), motivo: reason };
  notificacionV19InsertarFilasLogicas_(ctx, 'Auditoria', [row]);
  return row;
}

/** Servicio privado PREPARADO; no tiene wrapper público ni fue ejecutado contra Sheets. */
function pruebaEnvioDirigidoMaterializarInternoV19_(ctx) {
  const profile = authExigirAdminGlobal_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('No se pudo adquirir ScriptLock para materialización dirigida.');
  let ids;
  try {
    ctxInvalidarTablaV18_(ctx, 'EventosNotificacion'); ctxInvalidarTablaV18_(ctx, 'Notificaciones');
    ctxInvalidarTablaV18_(ctx, 'Auditoria');
    const eventRows = ctxLeerTablaV18_(ctx, 'EventosNotificacion').filter(row => row.evento_id === PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_);
    if (eventRows.length !== 1) throw new Error('El evento objetivo está ausente o duplicado.');
    const event = eventRows[0];
    const gate = pruebaEnvioDirigidoRequisitosMotor_(ctx, event);
    if (!gate.ok) throw new Error('Motor/corte bloquean materialización: ' + gate.blockers.join('; '));
    const plan = pruebaEnvioDirigidoPlan_(ctx);
    if (plan.errores.length) throw new Error('El estado actual presenta contradicciones: ' + plan.errores.join('; '));
    ids = pruebaEnvioDirigidoAuditIds_(event.evento_id, 'MATERIALIZAR');
    const auditRows = ctxLeerTablaV18_(ctx, 'Auditoria');
    const prior = auditRows.filter(row => [ids.intent, ids.done].includes(row.evento_id));
    if (prior.length > 2 || prior.some(row => row.usuario !== profile.email || row.entidad_id !== event.evento_id)) throw new Error('Auditoría previa contradictoria.');
    const priorIntent = prior.find(row => row.evento_id === ids.intent);
    const priorDone = prior.find(row => row.evento_id === ids.done);
    if (priorDone) {
      let donePayload = null;
      try { donePayload = JSON.parse(String(priorDone.valor_nuevo || '{}')); } catch (_) {}
      const doneDeliveries = ctxLeerTablaV18_(ctx, 'Notificaciones').filter(row => row.evento_id === event.evento_id);
      if (!priorIntent || priorDone.accion !== 'MATERIALIZAR_SALIDA_DIRIGIDA_V19_RESULTADO' || priorDone.usuario !== profile.email ||
          priorDone.entidad !== 'EVENTO_NOTIFICACION' || !donePayload || donePayload.verificado !== true ||
          donePayload.evento_id !== event.evento_id || donePayload.estado_evento !== 'PROCESADO' || donePayload.estado_entrega !== 'PENDIENTE' ||
          event.estado !== 'PROCESADO' || doneDeliveries.length !== 1 || doneDeliveries[0].notificacion_id !== pruebaEnvioDirigidoIdEntrega_() ||
          doneDeliveries[0].clave_deduplicacion !== event.evento_id + '|EMAIL|PRUEBA|' + gate.config.emailPrueba ||
          doneDeliveries[0].destinatario !== gate.config.emailPrueba || doneDeliveries[0].modo !== 'PRUEBA' ||
          !NOTIFICACION_V19_ESTADOS.includes(String(doneDeliveries[0].estado || ''))) {
        throw new Error('Resultado de materialización contradictorio.');
      }
      return { ok: true, estado: 'YA_MATERIALIZADA_Y_VERIFICADA', evento_id: event.evento_id, sin_cambios: true, correo_enviado: false };
    }
    if (priorIntent) {
      let intentPayload = null;
      try { intentPayload = JSON.parse(String(priorIntent.valor_nuevo || '{}')); } catch (_) {}
      if (priorIntent.accion !== 'MATERIALIZAR_SALIDA_DIRIGIDA_V19_INTENCION' || priorIntent.entidad !== 'EVENTO_NOTIFICACION' ||
          !intentPayload || intentPayload.evento_id !== event.evento_id || intentPayload.clave_negocio !== event.dedupe_key ||
          intentPayload.destinatario_prueba !== gate.config.emailPrueba) throw new Error('Intención de materialización contradictoria.');
    }
    const existingDeliveries = ctxLeerTablaV18_(ctx, 'Notificaciones').filter(row => row.evento_id === event.evento_id);
    const expectedKey = event.evento_id + '|EMAIL|PRUEBA|' + gate.config.emailPrueba;
    if (event.estado === 'PROCESADO' && existingDeliveries.length === 1 && existingDeliveries[0].notificacion_id === pruebaEnvioDirigidoIdEntrega_() && existingDeliveries[0].modo === 'PRUEBA' &&
        existingDeliveries[0].destinatario === gate.config.emailPrueba && existingDeliveries[0].clave_deduplicacion === expectedKey &&
        NOTIFICACION_V19_ESTADOS.includes(String(existingDeliveries[0].estado || '')) && priorIntent) {
      pruebaEnvioDirigidoAuditar_(ctx, profile, ids.done, 'MATERIALIZAR_SALIDA_DIRIGIDA_V19_RESULTADO', event.evento_id,
        { intencion_id: ids.intent, estado: 'PENDIENTE', entregas: 0 },
        { evento_id: event.evento_id, notificacion_id: existingDeliveries[0].notificacion_id,
          estado_evento: event.estado, estado_entrega: existingDeliveries[0].estado, verificado: true }, 'Recuperación de cierre de auditoría; no se creó otra entrega.');
      return { ok: true, estado: 'MATERIALIZADA_Y_VERIFICADA', evento_id: event.evento_id,
        notificacion_id: existingDeliveries[0].notificacion_id, reconciliada: true, correo_enviado: false };
    }
    if (!plan.apto_para_materializar) throw new Error('Materialización dirigida bloqueada: ' + plan.motivos_materializacion.join('; '));
    if (priorIntent && existingDeliveries.length) throw new Error('Hay materialización parcial o contradictoria; no se reanudará automáticamente.');
    if (!priorIntent) pruebaEnvioDirigidoAuditar_(ctx, profile, ids.intent, 'MATERIALIZAR_SALIDA_DIRIGIDA_V19_INTENCION', event.evento_id,
      { estado: event.estado, entregas: 0 }, { evento_id: event.evento_id, clave_negocio: event.dedupe_key, destinatario_prueba: gate.config.emailPrueba }, 'Materialización aislada de un evento; no despachar ni enviar.');
  } finally { lock.releaseLock(); }

  // El materializador existente adquiere su propio ScriptLock y procesa un ID exacto.
  const result = notificacionV19MaterializarEvento_(ctx, PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_, {
    exigirMotorActivo: true, idEntregaDeterminista: pruebaEnvioDirigidoIdEntrega_()
  });
  const verifyLock = LockService.getScriptLock();
  if (!verifyLock.tryLock(30000)) throw new Error('Materialización ejecutada; resultado pendiente de verificación bajo lock.');
  try {
    ctxInvalidarTablaV18_(ctx, 'EventosNotificacion'); ctxInvalidarTablaV18_(ctx, 'Notificaciones');
    const events = ctxLeerTablaV18_(ctx, 'EventosNotificacion').filter(row => row.evento_id === PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_);
    const deliveries = ctxLeerTablaV18_(ctx, 'Notificaciones').filter(row => row.evento_id === PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_);
    const config = notificacionV19Config_(ctx);
    const expectedKey = PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_ + '|EMAIL|PRUEBA|' + config.emailPrueba;
    if (!result.ok || events.length !== 1 || events[0].estado !== 'PROCESADO' || deliveries.length !== 1 ||
        deliveries[0].notificacion_id !== pruebaEnvioDirigidoIdEntrega_() || deliveries[0].modo !== 'PRUEBA' ||
        deliveries[0].destinatario !== config.emailPrueba || deliveries[0].estado !== 'PENDIENTE') {
      throw new Error('Resultado físico no verificable; conservar la intención para diagnóstico.');
    }
    if (deliveries[0].clave_deduplicacion !== expectedKey) throw new Error('Clave de deduplicación de entrega contradictoria.');
    pruebaEnvioDirigidoAuditar_(ctx, profile, ids.done, 'MATERIALIZAR_SALIDA_DIRIGIDA_V19_RESULTADO', events[0].evento_id,
      { intencion_id: ids.intent, estado: 'PENDIENTE', entregas: 0 },
      { evento_id: events[0].evento_id, notificacion_id: deliveries[0].notificacion_id,
        estado_evento: events[0].estado, estado_entrega: deliveries[0].estado, verificado: true }, 'Materialización verificada; correo no enviado.');
    return { ok: true, estado: 'MATERIALIZADA_Y_VERIFICADA', evento_id: events[0].evento_id,
      notificacion_id: deliveries[0].notificacion_id, correo_enviado: false };
  } finally { verifyLock.releaseLock(); }
}

/** Servicio privado PREPARADO; reserva y procesa solo la entrega exacta, nunca usa el selector global. */
function pruebaEnvioDirigidoEnviarInternoV19_(ctx) {
  const profile = authExigirAdminGlobal_();
  let reservation, event, auditIds;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('No se pudo adquirir ScriptLock para envío dirigido.');
  try {
    ctxInvalidarTablaV18_(ctx, 'EventosNotificacion'); ctxInvalidarTablaV18_(ctx, 'Notificaciones');
    ctxInvalidarTablaV18_(ctx, 'Auditoria');
    const plan = pruebaEnvioDirigidoPlan_(ctx);
    if (!plan.apto_para_enviar) throw new Error('Envío dirigido bloqueado: ' + plan.motivos_envio.join('; '));
    if (pruebaEnvioDirigidoContarTriggers_().total !== 0) throw new Error('El envío dirigido exige cero triggers instalados.');
    const events = ctxLeerTablaV18_(ctx, 'EventosNotificacion').filter(row => row.evento_id === PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_);
    const deliveries = ctxLeerTablaV18_(ctx, 'Notificaciones').filter(row => row.evento_id === PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_);
    if (events.length !== 1 || deliveries.length !== 1) throw new Error('Evento o entrega dejó de ser único.');
    event = events[0];
    const gate = pruebaEnvioDirigidoRequisitosMotor_(ctx, event);
    if (!gate.ok || deliveries[0].modo !== 'PRUEBA' || deliveries[0].destinatario !== gate.config.emailPrueba ||
        deliveries[0].estado !== 'PENDIENTE' || Number(deliveries[0].intentos || 0) !== 0) throw new Error('Entrega no elegible para el único intento de prueba.');
    const existingAudit = ctxLeerTablaV18_(ctx, 'Auditoria').filter(row => row.entidad_id === event.evento_id &&
      String(row.accion || '').startsWith('ENVIAR_SALIDA_DIRIGIDA_V19_'));
    auditIds = pruebaEnvioDirigidoAuditIds_(event.evento_id, 'ENVIAR');
    if (existingAudit.length) throw new Error('Hay evidencia previa de un intento de envío; no se reintentará.');
    pruebaEnvioDirigidoAuditar_(ctx, profile, auditIds.intent, 'ENVIAR_SALIDA_DIRIGIDA_V19_INTENCION', event.evento_id,
      { estado: deliveries[0].estado, intentos: Number(deliveries[0].intentos || 0) },
      { notificacion_id: deliveries[0].notificacion_id, destinatario: deliveries[0].destinatario, modo: 'PRUEBA' },
      'Único intento dirigido a dirección de prueba configurada; sin worker global.');
    const current = ctxLeerTablaV18_(ctx, 'Notificaciones').filter(row => row.notificacion_id === deliveries[0].notificacion_id);
    if (current.length !== 1 || current[0].estado !== 'PENDIENTE' || Number(current[0].intentos || 0) !== 0) throw new Error('Entrega cambió antes de reservar.');
    const changes = { estado: 'ENVIANDO', intentos: 1, procesando_at: new Date(), error: '' };
    if (!notificacionV19ActualizarFila_(ctx, 'Notificaciones', 'notificacion_id', current[0].notificacion_id, changes)) throw new Error('No se pudo reservar la entrega exacta.');
    reservation = { ...current[0], ...changes, prioridad_salida_efectiva: true };
  } finally { lock.releaseLock(); }

  const finalGate = pruebaEnvioDirigidoRevalidarReserva_(ctx, event, reservation);
  if (!finalGate.ok) {
    const discarded = notificacionV19FinalizarEntrega_(ctx, reservation, 'DESCARTADA', finalGate.reason, new Date());
    if (!discarded) return { ok: false, estado: 'RESULTADO_PENDIENTE_DE_VERIFICACION', notificacion_id: reservation.notificacion_id, correo_enviado: false };
    return pruebaEnvioDirigidoCerrarAuditoriaEnvio_(ctx, profile, auditIds, reservation, event, 'DESCARTADA');
  }

  let content;
  try { content = notificacionV19ConstruirEmail_(ctx, event, reservation); }
  catch (error) {
    error._antesDeProveedor = true;
    const known = notificacionV19FinalizarFallo_(ctx, reservation, error, new Date(), true);
    return pruebaEnvioDirigidoCerrarAuditoriaEnvio_(ctx, profile, auditIds, reservation, event, known || 'ERROR');
  }
  let resultState = 'INCIERTA';
  try {
    notificacionV19EnviarEmail_(reservation, content, ctx);
    resultState = 'ENVIADA';
    if (!notificacionV19FinalizarEntrega_(ctx, reservation, 'ENVIADA', '', new Date())) {
      return { ok: false, estado: 'RESULTADO_PENDIENTE_DE_VERIFICACION', estado_fisico: 'ENVIANDO',
        notificacion_id: reservation.notificacion_id, proveedor_acepto: true,
        recepcion_confirmada: false, reintento_automatico: false };
    }
  } catch (error) {
    if (error && error._antesDeProveedor === true) {
      resultState = notificacionV19FinalizarFallo_(ctx, reservation, error, new Date(), true) || 'INCIERTA';
    } else if (notificacionV19EsFalloConocido_(error)) {
      resultState = notificacionV19FinalizarFallo_(ctx, reservation, error, new Date(), true) || 'INCIERTA';
    } else {
      notificacionV19FinalizarEntrega_(ctx, reservation, 'INCIERTA', notificacionV19SanitizarError_(error), new Date());
      resultState = 'INCIERTA';
    }
  }
  return pruebaEnvioDirigidoCerrarAuditoriaEnvio_(ctx, profile, auditIds, reservation, event, resultState);
}

function pruebaEnvioDirigidoRevalidarReserva_(ctx, event, reservation) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return { ok: false, reason: 'No se pudo revalidar el intento bajo ScriptLock.' };
  try {
    ctxInvalidarTablaV18_(ctx, 'EventosNotificacion'); ctxInvalidarTablaV18_(ctx, 'Notificaciones');
    const events = ctxLeerTablaV18_(ctx, 'EventosNotificacion').filter(row => row.evento_id === PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_);
    const deliveries = ctxLeerTablaV18_(ctx, 'Notificaciones').filter(row => row.evento_id === PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_);
    const currentConfig = notificacionV19Config_(ctx);
    if (deliveries.length === 1 && deliveries[0].modo === 'PRUEBA' &&
        !notificacionV19CorreoPruebaEntregaPermitida_(deliveries[0], currentConfig)) {
      notificacionV19AuditarBloqueoAllowlistPrueba_(ctx, deliveries[0],
        currentConfig.allowlistCorreoPrueba && currentConfig.allowlistCorreoPrueba.allowlist_definida
          ? 'DESTINATARIO_NO_AUTORIZADO' : 'ALLOWLIST_AUSENTE_O_INVALIDA');
      return { ok: false, reason: 'El destinatario dejó de estar autorizado antes del transporte.' };
    }
    if (events.length !== 1 || deliveries.length !== 1 || events[0].estado !== 'PROCESADO' ||
        events[0].dedupe_key !== NOTIFICACION_V19_SALIDA_DEDUPE_PREFIX_ + PRUEBA_ENVIO_DIRIGIDO_V19_MOVIMIENTO_ID_ ||
        deliveries[0].notificacion_id !== reservation.notificacion_id || deliveries[0].estado !== 'ENVIANDO' || Number(deliveries[0].intentos) !== 1 ||
        deliveries[0].modo !== 'PRUEBA' || deliveries[0].destinatario !== currentConfig.emailPrueba) {
      return { ok: false, reason: 'Evento o reserva cambiaron antes del proveedor.' };
    }
    if (pruebaEnvioDirigidoContarTriggers_().total !== 0) return { ok: false, reason: 'Se instaló un trigger antes del envío dirigido.' };
    const gate = pruebaEnvioDirigidoRequisitosMotor_(ctx, events[0]);
    if (!gate.ok) return { ok: false, reason: 'Barreras cambiaron antes del envío dirigido.' };
    const confirmation = notificacionV19SalidaValidarConfirmacionPersistida_(ctx,
      ctxPorIndiceV18_(ctx, 'Movimientos', 'movimiento_id', PRUEBA_ENVIO_DIRIGIDO_V19_MOVIMIENTO_ID_));
    if (confirmation.estado !== 'CONFIRMACION_COMPLETA') return { ok: false, reason: 'Confirmación ya no puede verificarse.' };
    const resolved = notificacionV19ResolverDestinatarios_(ctx, events[0]);
    const config = notificacionV19Config_(ctx);
    const explicitTestDestination = deliveries[0].modo === 'PRUEBA' &&
      notificacionV19CorreoPruebaEntregaPermitida_(deliveries[0], config);
    if (resolved.diagnosticos.length || resolved.destinatarios.length !== 1 || !explicitTestDestination) {
      return { ok: false, reason: 'Regla IT o autorización del destinatario cambió.' };
    }
    return { ok: true };
  } catch (_) { return { ok: false, reason: 'No se pudo verificar el estado actual; no enviar.' }; }
  finally { lock.releaseLock(); }
}

function pruebaEnvioDirigidoCerrarAuditoriaEnvio_(ctx, profile, auditIds, reservation, event, resultState) {
  const resultLock = LockService.getScriptLock();
  if (!resultLock.tryLock(30000)) throw new Error('Intento finalizado; auditoría de resultado requiere diagnóstico.');
  try {
    ctxInvalidarTablaV18_(ctx, 'Notificaciones');
    const finalRows = ctxLeerTablaV18_(ctx, 'Notificaciones').filter(row => row.notificacion_id === reservation.notificacion_id);
    if (finalRows.length !== 1 || finalRows[0].estado !== resultState) throw new Error('Estado final no verificable; no repetir envío.');
    pruebaEnvioDirigidoAuditar_(ctx, profile, auditIds.done, 'ENVIAR_SALIDA_DIRIGIDA_V19_RESULTADO', event.evento_id,
      { intencion_id: auditIds.intent, notificacion_id: reservation.notificacion_id },
      { estado: resultState, intentos: Number(finalRows[0].intentos), proveedor_acepto: resultState === 'ENVIADA', recepcion_confirmada: false },
      'Resultado del único intento; ENVIADA solo indica retorno de MailApp.');
    return { ok: resultState === 'ENVIADA', estado: resultState, notificacion_id: reservation.notificacion_id,
      proveedor_acepto: resultState === 'ENVIADA', recepcion_confirmada: false, reintento_automatico: false };
  } finally { resultLock.releaseLock(); }
}
