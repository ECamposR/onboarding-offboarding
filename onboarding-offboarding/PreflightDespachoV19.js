/** Simulación read-only del ciclo de notificaciones V1.9. */
function previsualizarDespachoAutomaticoV19() {
  authExigirAdminGlobal_();
  let result;
  try { result = preflightDespachoV19Evaluar_(ctxCrearV18_()); }
  catch (error) {
    result = { solo_lectura: true, error: 'preflight_incompleto', detalle: notificacionV19SanitizarError_(error),
      escenarios: { configuracion_actual: { ejecutaria_ciclo: false }, activacion_hipotetica: { ejecutaria_ciclo: false } },
      apto_para_prueba_controlada: false };
  }
  Logger.log(JSON.stringify(result));
  return result;
}

/** Resumen compacto read-only que evalúa el estado de Sheets una sola vez. */
function resumirPreflightDespachoAutomaticoV19() {
  authExigirAdminGlobal_();
  let result;
  try {
    const full = preflightDespachoV19Evaluar_(ctxCrearV18_());
    result = preflightDespachoV19Resumir_(full);
  } catch (error) {
    result = { solo_lectura: true, error: 'preflight_incompleto', detalle: notificacionV19SanitizarError_(error),
      dictamen: 'BLOQUEADO', causas: [notificacionV19SanitizarError_(error)] };
  }
  result.json_caracteres = 0;
  for (let i = 0; i < 3; i++) {
    const length = JSON.stringify(result).length;
    if (result.json_caracteres === length) break;
    result.json_caracteres = length;
  }
  Logger.log(JSON.stringify(result));
  return result;
}

function preflightDespachoV19Resumir_(full) {
  const cap = rows => (rows || []).slice(0, 3);
  const hypothetical = full.escenarios.activacion_hipotetica;
  const actual = full.escenarios.configuracion_actual;
  const resolution = preflightDespachoV19ContarResoluciones_(hypothetical.detalle_eventos || []);
  const simplifyScenario = scenario => ({
    flag_notificaciones: scenario.NOTIFICACIONES_V19_ACTIVAS,
    configuracion_valida: scenario.configuracion_valida,
    ciclo_ejecutable_si_invocado: scenario.ejecutaria_ciclo,
    elegibles: scenario.eventos_elegibles_por_estado_origen_corte_y_barrera,
    seleccionados: scenario.eventos_seleccionados_total,
    lote: cap((scenario.eventos_seleccionados || []).map(row => ({ id: row.evento_id, movimiento_id: row.movimiento_id,
      tipo: row.codigo, operacion: row.operacion_id, prioridad: row.prioridad, materializacion: row.materializacion }))),
    lote_muestra_omitida: Math.max(0, (scenario.eventos_seleccionados || []).length - 3),
    entregas_proyectadas: scenario.proyeccion_materializacion.entregas_nuevas,
    entregas_existentes_candidatas_reserva: scenario.reservas.candidatas_actuales,
    candidatas_reserva_tras_materializar: scenario.reservas.candidatas_despues_de_materializar,
    cola_reserva: cap((scenario.reservas.orden || []).map(row => ({ id: row.notificacion_id, evento_id: row.evento_id,
      prioridad: row.prioridad, estado: row.estado_actual, destinatario: row.destinatario, origen: row.origen }))),
    cola_muestra_omitida: Math.max(0, (scenario.reservas.orden || []).length - 3),
    destinatarios_proyectados: cap(scenario.proyeccion_materializacion.destinatarios || []),
    destinatarios_proyectados_omitidos: Math.max(0, (scenario.proyeccion_materializacion.destinatarios || []).length - 3),
    puede_materializar_manual_PRUEBA: scenario.procesamiento_manual.puede_materializar_manual_en_PRUEBA,
    puede_procesar_entregas_manualmente: scenario.procesamiento_manual.puede_ejecutar_ciclo_si_se_invoca,
    automatizacion_disponible: scenario.automatizacion.disponible,
    bloqueos: cap(scenario.bloqueos).map(preflightDespachoV19CodigoBloqueo_)
  });
  const eventsByStatus = full.eventos.por_estado || {};
  const deliveriesByStatus = full.entregas.por_estado || {};
  const details = hypothetical.detalle_eventos || [];
  const cutoffExcluded = details.filter(row => row.motivos_exclusion.includes('fuera_del_corte'));
  const cutoffDate = full.configuracion.corte.valor ? new Date(full.configuracion.corte.valor) : null;
  const cutoffValid = cutoffDate && Number.isFinite(cutoffDate.getTime());
  const insideCutoff = cutoffValid ? details.filter(row => {
    const created = row.creado_en_utc ? new Date(row.creado_en_utc) : null;
    return created && Number.isFinite(created.getTime()) && created.getTime() >= cutoffDate.getTime();
  }) : [];
  const cutoffUnknown = details.length - cutoffExcluded.length - insideCutoff.length;
  const target = full.evento_OFF_2026_0007;
  const targetEvents = (target.eventos || []).map(row => ({ id: row.evento_id, estado: row.estado, movimiento_id: row.movimiento_id,
    operacion: row.operacion_id, entregas: cap(row.entregas.map(delivery => ({ id: delivery.notificacion_id, estado: delivery.estado,
      intentos: delivery.intentos }))), nueva_entrega_proyectada: false }));
  const issues = full.inconsistencias.muestras || [];
  const allErrors = (hypothetical.detalle_eventos || []).flatMap(row => row.errores || []);
  const allWarnings = (hypothetical.detalle_eventos || []).flatMap(row => row.advertencias || []);
  const finalBlockers = [...(full.preflight.ejecucion_manual.bloqueos || [])];
  if (hypothetical.proyeccion_materializacion.proyectados_error > 0) finalBlockers.push('eventos_seleccionados_con_error_de_materializacion');
  const prepared = full.preflight.preparado_para_prueba_controlada && hypothetical.proyeccion_materializacion.proyectados_error === 0;
  const riskCodes = (full.preflight.riesgos || []).map(preflightDespachoV19CodigoRiesgo_);
  if (full.configuracion.modo === 'PRUEBA' && !full.allowlist_prueba.allowlist_definida) riskCodes.push('allowlist_ausente_o_invalida');
  if (full.configuracion.modo === 'PRUEBA' && !full.allowlist_prueba.correo_configurado_autorizado) riskCodes.push('correo_prueba_no_autorizado');
  if (full.allowlist_prueba.entregas_prueba_no_autorizadas) riskCodes.push('entregas_prueba_no_autorizadas');
  const manualCauses = [...new Set(finalBlockers.map(preflightDespachoV19CodigoBloqueo_))];
  const automationCauses = [...new Set((full.preflight.automatizacion_periodica.bloqueos || []).map(preflightDespachoV19CodigoBloqueo_))]
    .sort((a, b) => Number(b === 'triggers_faltantes' || b === 'inventario_triggers_no_verificable') -
      Number(a === 'triggers_faltantes' || a === 'inventario_triggers_no_verificable'));
  const hasWork = hypothetical.eventos_seleccionados_total > 0 || hypothetical.reservas.candidatas_actuales > 0;
  const dictamen = full.preflight.dictamen;
  return {
    solo_lectura: true,
    evaluado_en_utc: full.evaluado_en_utc,
    esquema: full.esquema,
    configuracion: { notificaciones: full.configuracion.notificaciones, modo: full.configuracion.modo, corte: full.configuracion.corte,
      procedimientos: full.configuracion.procedimientos, correo_prueba_formato_valido: full.configuracion.email_prueba.formato_valido,
      allowlist_prueba: full.allowlist_prueba,
      estados_laborales_auto: full.configuracion.banderas_auxiliares.estados_laborales_v19_auto,
      alertas: full.configuracion.banderas_auxiliares.alertas_v19_activas },
    totales: { eventos: full.eventos.total, eventos_por_estado: eventsByStatus, entregas: full.entregas.total,
      entregas_por_estado: deliveriesByStatus, dentro_del_corte: insideCutoff.length,
      fuera_del_corte: cutoffExcluded.length, corte_no_verificable: cutoffUnknown },
    resolucion: { fuera_del_corte_no_evaluados: cutoffExcluded.length, muestra_fuera_del_corte: cap(cutoffExcluded.map(row => row.evento_id)),
      elegibles_evaluados: resolution.evaluados, sin_regla: resolution.sin_regla, muestra_sin_regla: cap(resolution.muestras_sin_regla),
      sin_destinatario: resolution.sin_destinatario, muestra_sin_destinatario: cap(resolution.muestras_sin_destinatario),
      reglas_y_destinatarios_validos: resolution.validos, omitidos_por_flag: resolution.omitidos_por_flag,
      escenario_actual_omitidos_por_flag: preflightDespachoV19ContarResoluciones_(actual.detalle_eventos || []).omitidos_por_flag,
      omitidos_por_lote: resolution.omitidos_por_lote, omitidos_por_estado_origen_o_barrera: resolution.omitidos_por_otros,
      sin_resolucion_por_corte: cutoffExcluded.length,
      eventos_con_errores_resolucion: resolution.con_errores,
      reglas_historicas_fuera_corte: 'no evaluadas; no se infiere ausencia de regla' },
    escenarios: { configuracion_actual: simplifyScenario(actual), activacion_hipotetica: simplifyScenario(hypothetical) },
    evento_OFF_2026_0007: { movimientos_coincidentes: target.movimientos_coincidentes, eventos: targetEvents },
    prioridad: { eventos: '3 prioritarios por 1 ordinario cuando ambas colas tienen elementos',
      entregas: '3 prioritarias por 1 ordinaria; inicia una racha nueva en cada ejecución del worker',
      por_escenario: Object.fromEntries([['configuracion_actual', actual], ['activacion_hipotetica', hypothetical]].map(([name, scenario]) => {
        const selected = scenario.eventos_seleccionados || [];
        const queue = scenario.reservas.orden || [];
        return [name, { eventos_seleccionados_prioritarios: selected.filter(row => row.prioridad === 'PRIORITARIA').length,
          eventos_seleccionados_ordinarios: selected.filter(row => row.prioridad === 'ORDINARIA').length,
          entregas_candidatas_prioritarias: scenario.reservas.candidatas_prioritarias || 0,
          entregas_candidatas_ordinarias: scenario.reservas.candidatas_ordinarias || 0,
          entregas_tras_materializar_prioritarias: scenario.reservas.candidatas_prioritarias_despues_de_materializar || 0,
          entregas_tras_materializar_ordinarias: scenario.reservas.candidatas_ordinarias_despues_de_materializar || 0,
          entregas_en_orden_prioritarias: queue.filter(row => row.prioridad === 'PRIORITARIA').length,
          entregas_en_orden_ordinarias: queue.filter(row => row.prioridad === 'ORDINARIA').length }];
      })),
      maximo_por_ciclo: NOTIFICACION_V19_MAX_LOTE, siguiente_ciclo_previsto_minutos: 5, inmediatez_garantizada: false },
    integridad: { outbox: full.preflight.integridad_outbox, inconsistencias: full.inconsistencias.total_detectado, muestra: cap(issues),
      errores_total: [...new Set(allErrors)].length, advertencias_total: [...new Set(allWarnings)].length,
      errores: cap([...new Set(allErrors)]), advertencias: cap([...new Set(allWarnings)]) },
    dictamen,
    preparado_para_prueba_controlada: prepared,
    preparacion: { manual_actual: full.preflight.ejecucion_manual.disponible_con_configuracion_actual,
      manual_si_se_habilita_flag: full.preflight.ejecucion_manual.disponible_si_se_habilita_flag,
      motor_habilitado_actualmente: full.preflight.ejecucion_manual.motor_habilitado_actualmente,
      motor_autorizado_manualmente: full.preflight.ejecucion_manual.motor_autorizado_manualmente,
      trabajo_elegible_disponible: full.preflight.trabajo_elegible.disponible,
      eventos_elegibles: full.preflight.trabajo_elegible.eventos_elegibles,
      entregas_elegibles: full.preflight.trabajo_elegible.entregas_elegibles,
      manual_bloqueos: cap(full.preflight.ejecucion_manual.bloqueos).map(preflightDespachoV19CodigoBloqueo_),
      automatizacion_disponible: full.preflight.automatizacion_periodica.disponible,
      automatizacion_preparada_si_flag_activo: full.preflight.automatizacion_periodica.preparada_si_flag_activo,
      automatizacion_bloqueos: cap(automationCauses),
      triggers: { proyecto: full.triggers.total_proyecto, v19: full.triggers.own.instalados, completos: full.triggers.own.complete } },
    causas: cap(manualCauses),
    riesgos: cap([...new Set(riskCodes)]),
    limitaciones: ['Proyección acotada al primer lote/cola.', 'No predice MailApp ni ciclos futuros.', 'Lecturas de Sheets no son transaccionales.'],
    duracion_ms: full.duracion_ms
  };
}

function preflightDespachoV19CodigoBloqueo_(value) {
  const text = String(value || '').toLowerCase();
  if (text.includes('no se pudo inspeccionar') || text.includes('inventario de triggers')) return 'inventario_triggers_no_verificable';
  if (text.includes('trigger')) return 'triggers_faltantes';
  if (text.includes('escenario supone')) return 'escenario_hipotetico';
  if (text.includes('notificaciones_v19_activas=no')) return 'motor_notificaciones_desactivado';
  if (text.includes('allowlist') || text.includes('correo prueba')) return 'allowlist_o_correo_prueba';
  if (text.includes('sin eventos') || text.includes('sin trabajo')) return 'sin_trabajo_elegible';
  if (text.includes('inconsistencias') || text.includes('ambiguos')) return 'outbox_requiere_revision';
  if (text.includes('configuración') || text.includes('configuracion') || text.includes('corte')) return 'configuracion_o_corte';
  if (text.includes('materialización') || text.includes('materializacion')) return 'materializacion_requiere_revision';
  if (text.includes('mantenimiento diario')) return 'mantenimiento_diario_requiere_revision';
  if (text.includes('barrera de salida')) return 'barrera_salida_efectiva_cerrada';
  if (text.includes('destinatario')) return 'destinatarios_no_autorizados';
  return 'revision_requerida';
}

function preflightDespachoV19CodigoRiesgo_(value) {
  const text = String(value || '').toLowerCase();
  if (text.includes('simula estado actual')) return 'lectura_no_transaccional';
  if (text.includes('mailapp') || text.includes('resultado ambiguo')) return 'resultado_de_correo_no_predecible';
  return 'revision_riesgo_requerida';
}

function preflightDespachoV19ContarResoluciones_(details) {
  const evaluated = details.filter(row => row.resolucion_estado === 'EVALUADA');
  const resolverFailed = row => row.errores.includes('no_se_pudieron_resolver_reglas_o_destinatarios');
  const noRule = evaluated.filter(row => row.reglas_aplicables_total === 0 && !resolverFailed(row));
  // Sin regla aplicable es un estado distinto; no se contabiliza además como
  // destinatario ausente, porque no hay una regla que defina esa audiencia.
  const noRecipient = evaluated.filter(row => row.reglas_aplicables_total > 0 && row.destinatarios_resueltos_total === 0 && !resolverFailed(row));
  const valid = evaluated.filter(row => row.reglas_aplicables_total > 0 && row.destinatarios_resueltos_total > 0 &&
    !row.errores.some(error => /regla|destinatario|audiencia|email|permiso/i.test(error)));
  return { evaluados: evaluated.length, sin_regla: noRule.length, muestras_sin_regla: noRule.map(row => row.evento_id),
    sin_destinatario: noRecipient.length, muestras_sin_destinatario: noRecipient.map(row => row.evento_id),
    validos: valid.length, con_errores: evaluated.filter(row => row.errores.length > 0).length,
    omitidos_por_flag: details.filter(row => row.resolucion_omitida_por === 'NOTIFICACIONES_DESACTIVADAS').length,
    omitidos_por_lote: details.filter(row => row.resolucion_omitida_por === 'FUERA_DEL_LOTE_MAXIMO').length,
    omitidos_por_otros: details.filter(row => row.resolucion_omitida_por && !['NOTIFICACIONES_DESACTIVADAS', 'FUERA_DEL_LOTE_MAXIMO', 'FUERA_DEL_CORTE'].includes(row.resolucion_omitida_por)).length };
}

function preflightDespachoV19Evaluar_(ctx) {
  const started = Date.now();
  notificacionV19ExigirEsquemaRecuperacion_(ctx);
  const requiredHeaders = ['EventosNotificacion', 'Notificaciones', 'ReglasNotificacion', 'Audiencias', 'MiembrosAudiencia',
    'Usuarios', 'Permisos', 'Movimientos', 'Configuracion', 'Auditoria', 'Operaciones', 'Personas', 'ContinuidadAccesos',
    'Alertas', 'Tareas', 'Accesos', 'DiasNoLaborales'];
  const headerErrors = [];
  requiredHeaders.forEach(table => {
    try {
      if (JSON.stringify(ctxCabecerasV18_(ctx, table)) !== JSON.stringify(DB[table]) ||
          JSON.stringify(ctx._physicalHeaders[table] || []) !== JSON.stringify(DB[table])) headerErrors.push(table);
    } catch (_) { headerErrors.push(table); }
  });
  if (headerErrors.length) throw new Error('Encabezados no verificables: ' + headerErrors.join(', '));

  const events = ctxLeerTablaV18_(ctx, 'EventosNotificacion');
  const deliveries = ctxLeerTablaV18_(ctx, 'Notificaciones');
  const movements = ctxLeerTablaV18_(ctx, 'Movimientos');
  const configRows = ctxLeerTablaV18_(ctx, 'Configuracion');
  const countRows = key => configRows.filter(row => row.clave === key);
  const configEntry = key => {
    const rows = countRows(key);
    return { filas: rows.length, valor: rows.length === 1 ? String(rows[0].valor == null ? '' : rows[0].valor).trim() : '' };
  };
  const baseConfig = notificacionV19Config_(ctx);
  const notifFlag = configEntry('NOTIFICACIONES_V19_ACTIVAS');
  const proceduresFlag = configEntry('PROCEDIMIENTOS_V19_ACTIVO');
  const cutoffEntry = configEntry('NOTIFICACIONES_V19_DESDE');
  const modeEntry = configEntry('NOTIFICACIONES_V19_MODO');
  const testEmailEntry = configEntry('NOTIFICACIONES_V19_EMAIL_PRUEBA');
  const cutoff = cutoffEntry.filas === 1 ? notificacionV19FechaDesde_(cutoffEntry.valor) : null;
  const configValid = baseConfig.problemas.length === 0 && notifFlag.filas === 1 &&
    ['SI', 'NO'].includes(notifFlag.valor.toUpperCase()) && !!cutoff &&
    modeEntry.filas === 1 && testEmailEntry.filas === 1 &&
    (baseConfig.modo !== 'PRUEBA' || notificacionV19Email_(testEmailEntry.valor) === baseConfig.emailPrueba);
  const triggerState = preflightDespachoV19LeerTriggers_();
  const alertConfig = alertaV19Configuracion_(ctx);
  const stateConfig = estadosFechaV19Config_(ctx);

  const eventsById = new Map(), eventIdCounts = new Map(), eventDedupeCounts = new Map();
  events.forEach(event => {
    const id = String(event.evento_id || '');
    if (id) { eventIdCounts.set(id, (eventIdCounts.get(id) || 0) + 1); eventsById.set(id, event); }
    const key = String(event.dedupe_key || '');
    if (key) eventDedupeCounts.set(key, (eventDedupeCounts.get(key) || 0) + 1);
  });
  const deliveryIdCounts = new Map(), deliveryKeyCounts = new Map(), deliveriesByEvent = new Map();
  deliveries.forEach(delivery => {
    const id = String(delivery.notificacion_id || '');
    const key = String(delivery.clave_deduplicacion || '');
    if (id) deliveryIdCounts.set(id, (deliveryIdCounts.get(id) || 0) + 1);
    if (key) deliveryKeyCounts.set(key, (deliveryKeyCounts.get(key) || 0) + 1);
    const eventId = String(delivery.evento_id || '');
    if (!deliveriesByEvent.has(eventId)) deliveriesByEvent.set(eventId, []);
    deliveriesByEvent.get(eventId).push(delivery);
  });
  const duplicateEventIds = [...eventIdCounts].filter(([, count]) => count !== 1).map(([id]) => id);
  const duplicateEventKeys = [...eventDedupeCounts].filter(([, count]) => count !== 1).map(([key]) => key);
  const duplicateDeliveryIds = [...deliveryIdCounts].filter(([, count]) => count !== 1).map(([id]) => id);
  const duplicateDeliveryKeys = [...deliveryKeyCounts].filter(([, count]) => count !== 1).map(([key]) => key);
  const eventCounts = { por_tipo_y_estado: {}, por_estado: Object.fromEntries(NOTIFICACION_V19_ESTADOS_EVENTO.map(state => [state, 0])),
    estados_desconocidos: 0 };
  events.forEach(event => {
    const type = NOTIFICACION_V19_EVENTOS.includes(String(event.evento_codigo || '')) ? String(event.evento_codigo) : '(CODIGO_DESCONOCIDO)';
    const state = NOTIFICACION_V19_ESTADOS_EVENTO.includes(String(event.estado || '')) ? String(event.estado) : '(ESTADO_DESCONOCIDO)';
    if (!eventCounts.por_tipo_y_estado[type]) eventCounts.por_tipo_y_estado[type] = {};
    eventCounts.por_tipo_y_estado[type][state] = (eventCounts.por_tipo_y_estado[type][state] || 0) + 1;
    if (Object.prototype.hasOwnProperty.call(eventCounts.por_estado, state)) eventCounts.por_estado[state]++;
    else eventCounts.estados_desconocidos++;
  });
  const deliveryCounts = Object.fromEntries(NOTIFICACION_V19_ESTADOS.map(state => [state, 0]));
  deliveryCounts.DESCONOCIDO = 0;
  deliveries.forEach(delivery => {
    const state = String(delivery.estado || '');
    deliveryCounts[Object.prototype.hasOwnProperty.call(deliveryCounts, state) ? state : 'DESCONOCIDO']++;
  });

  const actualCycleEnabled = notifFlag.filas === 1 && notifFlag.valor.toUpperCase() === 'SI';
  const actualScenario = preflightDespachoV19Escenario_(ctx, events, deliveries, eventsById, deliveriesByEvent,
    baseConfig, configValid, actualCycleEnabled, 'CONFIGURACION_ACTUAL', triggerState);
  const hypotheticalScenario = preflightDespachoV19Escenario_(ctx, events, deliveries, eventsById, deliveriesByEvent,
    baseConfig, configValid, true, 'ACTIVACION_HIPOTETICA', triggerState);

  const inconsistencies = [];
  let inconsistenciesTotal = 0;
  const issue = (type, id) => {
    inconsistenciesTotal++;
    if (inconsistencies.length < 30) inconsistencies.push({ tipo: type, id: String(id || '').slice(0, 100) });
  };
  duplicateEventIds.forEach(id => issue('evento_id_duplicado', id));
  duplicateEventKeys.forEach(key => issue('clave_evento_duplicada', key));
  duplicateDeliveryIds.forEach(id => issue('entrega_id_duplicado', id));
  duplicateDeliveryKeys.forEach(key => issue('clave_entrega_duplicada', key));
  events.forEach(event => {
    try { notificacionV19ValidarEvento_(ctx, { ...event, estado: '', procesado_en: '', ultimo_error: '' }); }
    catch (_) { issue('contenido_evento_invalido', event.evento_id); }
    if (!eventIdCounts.has(String(event.evento_id || ''))) issue('evento_sin_id', event.movimiento_id);
    const related = deliveriesByEvent.get(String(event.evento_id || '')) || [];
    if (event.estado === 'PENDIENTE' && related.length) issue('evento_pendiente_con_entregas', event.evento_id);
    if (event.estado === 'PROCESADO' && !event.procesado_en) issue('evento_procesado_sin_timestamp', event.evento_id);
  });
  deliveries.forEach(delivery => {
    const event = eventsById.get(String(delivery.evento_id || ''));
    if (!event) issue('entrega_sin_evento', delivery.notificacion_id);
    else if (delivery.movimiento_id !== event.movimiento_id || delivery.evento_codigo !== event.evento_codigo || delivery.canal !== 'EMAIL') {
      issue('entrega_relacion_o_canal_contradictorio', delivery.notificacion_id);
    }
    if (!NOTIFICACION_V19_ESTADOS.includes(String(delivery.estado || ''))) issue('estado_entrega_desconocido', delivery.notificacion_id);
    if (event && ['ENVIANDO', 'ENVIADA', 'INCIERTA'].includes(delivery.estado) && event.estado !== 'PROCESADO') {
      issue('entrega_activa_con_evento_no_procesado', delivery.notificacion_id);
    }
  });

  const targetMovement = movements.filter(move => String(move.codigo || '') === 'OFF-2026-0007');
  const targetIds = new Set(targetMovement.map(move => String(move.movimiento_id || '')));
  const targetEvents = events.filter(event => targetIds.has(String(event.movimiento_id || '')) && event.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_);
  const targetInfo = targetEvents.map(event => ({ evento_id: event.evento_id, estado: event.estado,
    movimiento_id: event.movimiento_id, operacion_id: event.operacion_id,
    entregas: (deliveriesByEvent.get(String(event.evento_id)) || []).map(delivery => ({ notificacion_id: delivery.notificacion_id,
      estado: delivery.estado, intentos: Number(delivery.intentos || 0), destinatario: delivery.destinatario })),
    nueva_entrega_proyectada: false, razon: event.estado === 'PROCESADO' ? 'Ya materializado; no se genera otra entrega.' : 'Se evalúa según estado y escenario.' }));

  const sampleMax = 40;
  const allAnalysis = hypotheticalScenario.detalle_eventos;
  const staleSending = deliveries.filter(delivery => {
    if (delivery.estado !== 'ENVIANDO' || !delivery.procesando_at) return false;
    const since = delivery.procesando_at instanceof Date ? delivery.procesando_at : new Date(delivery.procesando_at);
    return Number.isFinite(since.getTime()) && Date.now() - since.getTime() >= NOTIFICACION_V19_UMBRAL_INCIERTA_MS;
  });
  const dailyMaintenance = {
    trigger_handler: 'mantenimientoDiarioV19', horario_previsto_local: '07:00 America/El_Salvador',
    estados_laborales_auto: stateConfig.automatico ? 'ACTIVO: puede sincronizar estados por fecha' : 'NO: transición automática desactivada',
    alertas: alertConfig.activas ? 'ACTIVO: puede crear o reconciliar alertas/eventos' : 'NO: evaluación diaria devuelve desactivado',
    errores_configuracion: [...(stateConfig.problemas || []), ...(alertConfig.problemas || [])]
  };
  const allowlistState = notificacionV19AllowlistCorreoPruebaEstado_(testEmailEntry.valor);
  const unauthorizedTestDeliveries = deliveries.filter(row => row.modo === 'PRUEBA' &&
    !notificacionV19CorreoPruebaEntregaPermitida_(row, { ...baseConfig, modo: 'PRUEBA', allowlistCorreoPrueba: allowlistState }));
  const integrityBlockers = [];
  if (inconsistenciesTotal) integrityBlockers.push('El outbox contiene inconsistencias estructurales que requieren revisión.');
  const operationalStateBlockers = [];
  if (eventCounts.por_estado.ERROR || eventCounts.estados_desconocidos || deliveryCounts.ERROR || deliveryCounts.INCIERTA || deliveryCounts.ENVIANDO) {
    operationalStateBlockers.push('Hay estados fallidos o ambiguos que requieren revisión antes del despacho.');
  }
  const manualBlockers = [...integrityBlockers, ...operationalStateBlockers];
  if (!configValid) manualBlockers.push('Configuración inválida o duplicada (modo, corte, correo de prueba o flags).');
  if (baseConfig.modo === 'PRUEBA' && !allowlistState.allowlist_definida) manualBlockers.push('Allowlist de prueba ausente o inválida.');
  if (baseConfig.modo === 'PRUEBA' && !allowlistState.correo_configurado_autorizado) manualBlockers.push('El correo PRUEBA configurado no pertenece a la allowlist.');
  if (unauthorizedTestDeliveries.length) manualBlockers.push('Hay entregas PRUEBA existentes cuyo destinatario no está autorizado.');
  if (hypotheticalScenario.proyeccion_materializacion.proyectados_error > 0) {
    manualBlockers.push('La proyección contiene eventos que fallarían durante la materialización.');
  }
  const automationBlockers = [...manualBlockers];
  if (dailyMaintenance.estados_laborales_auto.indexOf('ACTIVO') === 0 || dailyMaintenance.alertas.indexOf('ACTIVO') === 0) {
    automationBlockers.push('El mantenimiento diario tiene automatizaciones activas que requieren revisión antes de instalar triggers.');
  }
  if (!triggerState.verificable) automationBlockers.push('No se pudo inspeccionar el inventario de triggers.');
  if (!triggerState.own.complete) automationBlockers.push('Faltan uno o más triggers V1.9 requeridos para automatización.');
  const hasManualCandidate = hypotheticalScenario.eventos_seleccionados_total > 0 ||
    hypotheticalScenario.reservas.candidatas_actuales > 0;
  const blockers = [...new Set([...manualBlockers, ...automationBlockers])];
  const manualSecurityReady = manualBlockers.length === 0;
  const hypotheticalManualEnabled = hypotheticalScenario.procesamiento_manual.puede_ejecutar_ciclo_si_se_invoca;
  const currentManualEnabled = actualScenario.procesamiento_manual.puede_ejecutar_ciclo_si_se_invoca;
  const automationPrepared = automationBlockers.length === 0 && hypotheticalScenario.automatizacion.disponible;
  const controlledTestPrepared = hypotheticalManualEnabled && manualSecurityReady &&
    hypotheticalScenario.proyeccion_materializacion.proyectados_error === 0;
  const readinessDictamen = !controlledTestPrepared ? 'REQUIERE_REVISION' : hasManualCandidate
    ? 'PREPARADO_CONDICIONADO' : 'PREPARADO_SIN_TRABAJO_ELEGIBLE';

  return {
    solo_lectura: true, esquema: '1.7.0', encabezados_verificados: true,
    evaluado_en_utc: new Date().toISOString(),
    configuracion: { procedimientos: { filas: proceduresFlag.filas, valor: proceduresFlag.valor || null },
      notificaciones: { filas: notifFlag.filas, valor: notifFlag.valor || null }, modo: { filas: modeEntry.filas, valor: modeEntry.valor || null },
      corte: { filas: cutoffEntry.filas, valor: cutoffEntry.valor || null, parseable: !!cutoff },
      email_prueba: { filas: testEmailEntry.filas, valor: baseConfig.emailPrueba || null,
        formato_valido: !!baseConfig.emailPrueba, autorizacion_allowlist: allowlistState.correo_configurado_autorizado },
      banderas_auxiliares: { estados_laborales_v19_auto: stateConfig.automatico, alertas_v19_activas: alertConfig.activas } },
    eventos: { total: events.length, por_tipo_y_estado: eventCounts.por_tipo_y_estado, por_estado: eventCounts.por_estado,
      estados_desconocidos: eventCounts.estados_desconocidos, fuera_de_corte: allAnalysis.filter(row => row.motivos_exclusion.includes('fuera_del_corte')).length,
      por_origen_excluido: allAnalysis.filter(row => row.motivos_exclusion.includes('origen_no_admitido')).length,
      sin_regla: allAnalysis.filter(row => row.resolucion_estado === 'EVALUADA' && row.reglas_aplicables_total === 0 &&
        !row.errores.includes('no_se_pudieron_resolver_reglas_o_destinatarios')).length,
      sin_destinatario: allAnalysis.filter(row => row.resolucion_estado === 'EVALUADA' && row.reglas_aplicables_total > 0 &&
        row.destinatarios_resueltos_total === 0 && !row.errores.includes('no_se_pudieron_resolver_reglas_o_destinatarios')).length,
      errores_de_resolucion: allAnalysis.filter(row => row.errores.length).length,
      muestra: allAnalysis.slice(0, sampleMax), omitidos: Math.max(0, allAnalysis.length - sampleMax) },
    entregas: { total: deliveries.length, por_estado: deliveryCounts, candidatas_actuales: actualScenario.reservas.candidatas_actuales,
      proyectadas_despues_de_materializar: hypotheticalScenario.reservas.candidatas_despues_de_materializar,
      orden_reserva_hipotetico_primer_ciclo: hypotheticalScenario.reservas.orden.slice(0, sampleMax),
      omitidas: Math.max(0, hypotheticalScenario.reservas.orden.length - sampleMax), enviando_antiguas_que_el_worker_convertiria_en_inciertas: staleSending.length },
    evento_OFF_2026_0007: { movimientos_coincidentes: targetMovement.length, eventos: targetInfo },
    prioridad: { seleccion_eventos: 'notificacionV19OrdenarEventosCola_ (FIFO ordinario, urgente ordenado por creado_en/ID, máximo 3 urgentes seguidos si hay ordinarios)',
      reserva_entregas: 'notificacionV19ElegirSiguienteEntregaCola_ compartido con el reservador real (máximo 3 urgentes seguidas si hay ordinarias)',
      racha_prioritaria_maxima: NOTIFICACION_V19_SALIDA_MAX_RACHA_PRIORITARIA_, lote_maximo: NOTIFICACION_V19_MAX_LOTE,
      evento_prioritario: NOTIFICACION_V19_SALIDA_EVENTO_, trigger_ciclo_minutos: 5, inmediatez_garantizada: false },
    allowlist_prueba: { definida: allowlistState.allowlist_definida,
      destinatarios_autorizados_cantidad: allowlistState.destinatarios_autorizados_cantidad,
      correo_configurado_autorizado: allowlistState.correo_configurado_autorizado,
      transporte_prueba_habilitado: allowlistState.transporte_prueba_habilitado,
      entregas_prueba_no_autorizadas: unauthorizedTestDeliveries.length,
      muestra_entregas_no_autorizadas: unauthorizedTestDeliveries.slice(0, 3).map(row => ({ notificacion_id: row.notificacion_id, estado: row.estado })) },
    triggers: triggerState,
    mantenimiento_diario: dailyMaintenance,
    escenarios: { configuracion_actual: actualScenario, activacion_hipotetica: hypotheticalScenario },
    inconsistencias: { total_detectado: inconsistenciesTotal,
      muestras: inconsistencies.slice(0, 20) },
    preflight: { integridad_outbox: { correcta: inconsistenciesTotal === 0,
        inconsistencias: inconsistenciesTotal, estados_fallidos_o_ambiguos: eventCounts.por_estado.ERROR + eventCounts.estados_desconocidos +
          deliveryCounts.ERROR + deliveryCounts.INCIERTA + deliveryCounts.ENVIANDO },
      trabajo_elegible: { disponible: hasManualCandidate,
        eventos_elegibles: hypotheticalScenario.eventos_elegibles_por_estado_origen_corte_y_barrera,
        eventos_seleccionados: hypotheticalScenario.eventos_seleccionados_total,
        entregas_elegibles: hypotheticalScenario.reservas.candidatas_actuales },
      ejecucion_manual: { motor_habilitado_actualmente: actualCycleEnabled,
        motor_autorizado_manualmente: manualSecurityReady,
        disponible_con_configuracion_actual: currentManualEnabled && manualSecurityReady,
        disponible_si_se_habilita_flag: hypotheticalManualEnabled && manualSecurityReady,
        sin_trabajo_elegible: !hasManualCandidate,
        bloqueos: [...new Set(manualBlockers)] },
      dictamen: readinessDictamen,
      automatizacion_periodica: { disponible: actualCycleEnabled && automationPrepared,
        preparada_si_flag_activo: automationPrepared,
        bloqueos: [...new Set(automationBlockers)] },
      preparado_para_prueba_controlada: controlledTestPrepared,
      bloqueos: [...new Set(blockers)], riesgos: ['El resultado simula estado actual; no garantiza que las filas, reglas, alertas o destinatarios sigan iguales al ejecutar.',
        'Cada MailApp podría retornar, fallar o quedar INCIERTA; la simulación no predice resultados futuros.'],
      condiciones: ['Revisar eventos históricos pendientes y el corte.', 'Revisar mantenimiento diario antes de instalar triggers.',
        'Mantener modo PRUEBA y el único destinatario de prueba autorizado.', 'Probar primero manualmente con la configuración revisada.'] },
    distinciones: { pendiente: 'Evento sin materializar; no es una entrega.', procesado: 'Entregas materializadas; no implica envío.',
      enviando: 'Reserva en curso; el worker convierte intentos antiguos a INCIERTA.', enviada: 'MailApp retornó, no confirma recepción.',
      incierta: 'No se reintenta automáticamente.', ciclo_siguiente: 'No se predice; depende del resultado real de MailApp y de nuevas lecturas.' },
    duracion_ms: Date.now() - started
  };
}

function preflightDespachoV19LeerTriggers_() {
  try {
    if (typeof ScriptApp === 'undefined' || typeof ScriptApp.getProjectTriggers !== 'function') throw new Error('ScriptApp no disponible');
    const triggers = ScriptApp.getProjectTriggers() || [];
    const handlers = triggers.map(trigger => {
      try { return String(trigger.getHandlerFunction() || ''); } catch (_) { return '(NO_VERIFICABLE)'; }
    });
    const v19 = handlers.filter(handler => [NOTIFICACION_V19_TRIGGER_CICLO, NOTIFICACION_V19_TRIGGER_DIARIO].includes(handler));
    const byHandler = Object.fromEntries([NOTIFICACION_V19_TRIGGER_CICLO, NOTIFICACION_V19_TRIGGER_DIARIO]
      .map(handler => [handler, v19.filter(item => item === handler).length]));
    return { verificable: true, total_proyecto: handlers.length,
      handlers: handlers.slice(0, 10), handlers_omitidos: Math.max(0, handlers.length - 10),
      own: { instalados: v19.length, esperados: 2, por_handler: byHandler,
        complete: Object.values(byHandler).every(count => count === 1) } };
  } catch (error) {
    return { verificable: false, total_proyecto: null, motivo: notificacionV19SanitizarError_(error),
      own: { instalados: null, esperados: 2, por_handler: {}, complete: false } };
  }
}

function preflightDespachoV19Escenario_(ctx, events, deliveries, eventsById, deliveriesByEvent, baseConfig, configValid,
  notificationsEnabled, name, triggerState) {
  const config = { ...baseConfig, activas: notificationsEnabled };
  const configReady = configValid && !!notificacionV19FechaDesde_(config.desde);
  const eligible = events.filter(event => notificacionV19EventoCandidatoMaterializacion_(ctx, event, config));
  const eligibleIds = new Set(eligible.map(event => event.evento_id));
  const selected = notificationsEnabled && configReady
    ? notificacionV19OrdenarEventosCola_(eligible, NOTIFICACION_V19_MAX_LOTE) : [];
  const selectedIds = new Set(selected.map(event => event.evento_id));
  const analysis = events.map(event => preflightDespachoV19AnalizarEvento_(ctx, event, deliveriesByEvent,
    selectedIds.has(event.evento_id), eligibleIds.has(event.evento_id), notificationsEnabled, config));
  const projectionById = new Map(analysis.map(row => [row.evento_id, row]));
  const projectedEvents = new Map();
  const projectedDeliveries = [];
  selected.forEach(event => {
    const projection = projectionById.get(event.evento_id);
    if (!projection || projection.resultado_materializacion !== 'PROCESADO') return;
    projectedEvents.set(event.evento_id, { ...event, estado: 'PROCESADO' });
    projection.entregas_proyectadas.forEach(delivery => {
      if (!delivery.reutiliza_existente) projectedDeliveries.push({ ...delivery, estado: 'PENDIENTE', intentos: 0,
        modo: config.modo, evento_id: event.evento_id });
    });
  });
  const eventMapAfter = new Map(eventsById);
  projectedEvents.forEach((event, id) => eventMapAfter.set(id, event));
  const currentCandidates = deliveries.filter(delivery => {
    const event = eventsById.get(delivery.evento_id);
    return notificacionV19EntregaEsCandidataReserva_(ctx, delivery, event, config, false);
  });
  const allDeliveriesAfter = deliveries.concat(projectedDeliveries);
  const reservationsCandidates = allDeliveriesAfter.filter(delivery => {
    const event = eventMapAfter.get(delivery.evento_id);
    return notificacionV19EntregaEsCandidataReserva_(ctx, delivery, event, config, false);
  });
  const reservationSimulation = preflightDespachoV19SimularReservas_(reservationsCandidates, eventMapAfter);
  const manualMaterializer = notificationsEnabled && configReady && config.modo === 'PRUEBA' &&
    !!config.emailPrueba && config.problemas.length === 0;
  const testTransportReady = config.modo !== 'PRUEBA' || !!(config.allowlistCorreoPrueba && config.allowlistCorreoPrueba.transporte_prueba_habilitado);
  const manualWorker = notificationsEnabled && configReady && config.problemas.length === 0 && testTransportReady;
  const automatic = manualWorker && triggerState.verificable && triggerState.own.complete;
  const blockers = [];
  if (!notificationsEnabled) blockers.push('NOTIFICACIONES_V19_ACTIVAS=NO; el ciclo no comienza.');
  if (!configReady) blockers.push('Configuración/corte inválidos; el ciclo no continúa.');
  if (name === 'ACTIVACION_HIPOTETICA') blockers.push('El escenario supone NOTIFICACIONES_V19_ACTIVAS=SI solo en memoria; no refleja una habilitación real.');
  if (!triggerState.own.complete) blockers.push('Triggers V1.9 incompletos: no hay automatización periódica; una invocación manual es distinta.');
  if (eligible.some(event => event.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_) && !notificacionV19SalidaDespachoHabilitado_(ctx)) {
    blockers.push('La barrera de salida efectiva impide seleccionar esos eventos.');
  }
  if (config.modo === 'PRUEBA' && !testTransportReady) blockers.push('El transporte PRUEBA está bloqueado por allowlist ausente, inválida o no coincidente.');
  return { escenario: name, NOTIFICACIONES_V19_ACTIVAS: notificationsEnabled ? 'SI_HIPOTETICO' : 'NO_REAL',
    configuracion_valida: configReady, flag_modificado_en_memoria: name === 'ACTIVACION_HIPOTETICA',
    eventos_elegibles_por_estado_origen_corte_y_barrera: eligible.length,
    eventos_fuera_de_lote: Math.max(0, eligible.length - selected.length),
    eventos_seleccionados: selected.map((event, index) => ({ posicion: index + 1, evento_id: event.evento_id,
      movimiento_id: event.movimiento_id, codigo: event.evento_codigo, operacion_id: event.operacion_id,
      creado_en_utc: preflightDespachoV19Iso_(event.creado_en), prioridad: event.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_ ? 'PRIORITARIA' : 'ORDINARIA',
      materializacion: projectionById.get(event.evento_id) && projectionById.get(event.evento_id).resultado_materializacion || 'NO_PROYECTADA' })),
    eventos_seleccionados_total: selected.length, detalle_eventos: analysis,
    proyeccion_materializacion: { seleccionados: selected.length,
      proyectados_procesados: selected.filter(event => projectionById.get(event.evento_id)?.resultado_materializacion === 'PROCESADO').length,
      proyectados_error: selected.filter(event => projectionById.get(event.evento_id)?.resultado_materializacion === 'ERROR').length,
      proyectados_descartados: selected.filter(event => projectionById.get(event.evento_id)?.resultado_materializacion === 'DESCARTADO').length,
      entregas_nuevas: projectedDeliveries.length, destinatarios: [...new Set(projectedDeliveries.map(delivery => delivery.destinatario))].slice(0, 10),
      entrega_detalle: projectedDeliveries.slice(0, 30).map(delivery => ({ evento_id: delivery.evento_id, destinatario: delivery.destinatario,
        canal: 'EMAIL', modo: config.modo, prioridad: delivery.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_ ? 'PRIORITARIA' : 'ORDINARIA' })) },
    reservas: { candidatas_actuales: currentCandidates.length,
      candidatas_prioritarias: currentCandidates.filter(row => eventsById.get(row.evento_id)?.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_).length,
      candidatas_ordinarias: currentCandidates.filter(row => eventsById.get(row.evento_id)?.evento_codigo !== NOTIFICACION_V19_SALIDA_EVENTO_).length,
      candidatas_despues_de_materializar: reservationsCandidates.length,
      candidatas_prioritarias_despues_de_materializar: reservationsCandidates.filter(row => eventMapAfter.get(row.evento_id)?.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_).length,
      candidatas_ordinarias_despues_de_materializar: reservationsCandidates.filter(row => eventMapAfter.get(row.evento_id)?.evento_codigo !== NOTIFICACION_V19_SALIDA_EVENTO_).length,
      lote_maximo: NOTIFICACION_V19_MAX_LOTE, racha_maxima_prioritaria: NOTIFICACION_V19_SALIDA_MAX_RACHA_PRIORITARIA_,
      orden: reservationSimulation.orden, excedentes_lote: Math.max(0, reservationsCandidates.length - reservationSimulation.orden.length),
      entregas_pendientes_no_materializadas_no_incluidas: true },
    procesamiento_manual: { puede_ejecutar_ciclo_si_se_invoca: manualWorker, puede_materializar_manual_en_PRUEBA: manualMaterializer,
      worker_procesa_entregas_existentes: manualWorker, envio_resultado_futuro_no_predecible: true },
    automatizacion: { disponible: automatic, trigger_ciclo_presente: triggerState.own.por_handler[NOTIFICACION_V19_TRIGGER_CICLO] === 1,
      trigger_mantenimiento_diario_presente: triggerState.own.por_handler[NOTIFICACION_V19_TRIGGER_DIARIO] === 1,
      siguiente_ciclo_estimado_minutos: 5, inmediatez_garantizada: false },
    ejecutaria_ciclo: notificationsEnabled && configReady,
    bloqueos: blockers };
}

function preflightDespachoV19AnalizarEvento_(ctx, event, deliveriesByEvent, selected, eligible, notificationsEnabled, config) {
  const reasons = [], errors = [], warnings = [];
  if (event.estado !== 'PENDIENTE') reasons.push('estado_' + String(event.estado || 'VACIO'));
  if (!['NEGOCIO', 'ALERTA'].includes(event.origen)) reasons.push('origen_no_admitido');
  if (!notificacionV19FechaDesde_(config.desde)) reasons.push('corte_ausente_o_invalido');
  else if (!notificacionV19EventoDentroCorte_(event, config.desde)) reasons.push('fuera_del_corte');
  if (event.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_ && !notificacionV19SalidaDespachoHabilitado_(ctx)) reasons.push('barrera_salida_cerrada');
  if (eligible && !selected) reasons.push(!notificationsEnabled ? 'notificaciones_desactivadas' : 'fuera_del_lote_maximo');
  if (selected) {
    try { notificacionV19ValidarEvento_(ctx, { ...event, estado: '', procesado_en: '', ultimo_error: '' }); }
    catch (_) { errors.push('contenido_evento_invalido'); }
  }
  const related = deliveriesByEvent.get(String(event.evento_id || '')) || [];
  if (event.estado === 'PENDIENTE' && related.length) warnings.push('evento_pendiente_con_entregas_existentes');
  let ruleResolution = { reglas: [], diagnosticos: [] }, recipientResolution = { destinatarios: [], diagnosticos: [] };
  const resolutionEvaluated = selected === true;
  if (resolutionEvaluated) {
    try {
      ruleResolution = notificacionV19ResolverReglas_(ctx, event);
      recipientResolution = notificacionV19ResolverDestinatarios_(ctx, event);
    } catch (_) { errors.push('no_se_pudieron_resolver_reglas_o_destinatarios'); }
  }
  const appliedRules = ruleResolution.reglas || [];
  const audiences = resolutionEvaluated ? ctxLeerTablaV18_(ctx, 'Audiencias') : [];
  const rules = appliedRules.map(rule => ({ regla_id: rule.regla_id || '', operacion_id: rule.operacion_id || 'GENERAL',
    evento_codigo: rule.evento_codigo, canal: rule.canal, destinatario_tipo: rule.destinatario_tipo,
    audiencia_id: rule.destinatario_tipo === 'AUDIENCIA' ? rule.destinatario_ref : '',
    audiencia_codigo: rule.destinatario_tipo === 'AUDIENCIA' ? ((audiences.find(row => row.audiencia_id === rule.destinatario_ref) || {}).codigo || '') : '' }));
  const recipients = recipientResolution.destinatarios || [];
  const ruleProblems = (ruleResolution.diagnosticos || []).map(row => row.tipo);
  const recipientProblems = (recipientResolution.diagnosticos || []).map(row => row.tipo);
  if (resolutionEvaluated && !appliedRules.length) warnings.push('sin_regla_aplicable');
  if (resolutionEvaluated && !recipients.length) warnings.push('sin_destinatario_resuelto');
  // Para eventos ordinarios, el materializador real conserva diagnósticos de
  // reglas/destinatarios pero no convierte cada diagnóstico en estado ERROR.
  // La salida IT aplica su propia barrera estricta más abajo.
  let result = selected ? 'PROCESADO' : 'NO_SELECCIONADO';
  let projected = [];
  if (selected && errors.length) result = 'ERROR';
  if (selected && event.alerta_id && result !== 'ERROR') {
    try {
      const freshness = notificacionV19RevalidarAlertaEvento_(ctx, event);
      if (!freshness.vigente) { result = 'DESCARTADO'; reasons.push('alerta_no_vigente'); }
    } catch (_) { result = 'ERROR'; errors.push('vigencia_alerta_no_verificable'); }
  }
  if (selected && result === 'PROCESADO' && event.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_ &&
      (!recipients.length || recipientProblems.length || ruleProblems.length)) {
    result = 'ERROR'; errors.push('salida_sin_destinatario_IT_valido', ...ruleProblems, ...recipientProblems);
  }
  if (selected && result === 'PROCESADO' && config.modo === 'PRUEBA') {
    if (recipients.length && config.emailPrueba) projected = [preflightDespachoV19ProyectarEntrega_(event, config.emailPrueba, 'PRUEBA')];
    else if (recipients.length) { result = 'ERROR'; errors.push('correo_prueba_ausente'); }
  } else if (selected && result === 'PROCESADO' && config.modo === 'PRODUCCION') {
    projected = recipients.map(recipient => preflightDespachoV19ProyectarEntrega_(event, recipient.email, 'PRODUCCION'));
  } else if (selected && result === 'PROCESADO' && !['PRUEBA', 'PRODUCCION'].includes(config.modo)) {
    result = 'ERROR'; errors.push('modo_entrega_invalido');
  }
  projected.forEach(delivery => {
    const sameKey = (ctxLeerTablaV18_(ctx, 'Notificaciones')).filter(existing => existing.clave_deduplicacion === delivery.clave_deduplicacion);
    if (sameKey.length > 1) { result = 'ERROR'; errors.push('clave_entrega_duplicada'); }
    else if (sameKey.length === 1) { delivery.reutiliza_existente = true; delivery.estado_existente = sameKey[0].estado; }
    else delivery.reutiliza_existente = false;
  });
  const rowRecord = (ctx._rows.EventosNotificacion || []).find(row => row.data.evento_id === event.evento_id);
  const hasFormula = rowRecord ? preflightDespachoV19TieneFormula_(ctx, 'EventosNotificacion', rowRecord.rowNumber) : null;
  if (hasFormula === true) warnings.push('formula_en_fila_evento');
  if (hasFormula === null) warnings.push('formulas_evento_no_verificables');
  const exclusion = reasons.slice();
  let resolutionOmitted = '';
  if (!resolutionEvaluated) {
    if (event.estado !== 'PENDIENTE') resolutionOmitted = 'ESTADO_NO_PENDIENTE';
    else if (!['NEGOCIO', 'ALERTA'].includes(event.origen)) resolutionOmitted = 'ORIGEN_NO_ADMITIDO';
    else if (!notificacionV19FechaDesde_(config.desde)) resolutionOmitted = 'CORTE_INVALIDO';
    else if (!notificacionV19EventoDentroCorte_(event, config.desde)) resolutionOmitted = 'FUERA_DEL_CORTE';
    else if (event.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_ && !notificacionV19SalidaDespachoHabilitado_(ctx)) resolutionOmitted = 'BARRERA_CERRADA';
    else if (eligible && !notificationsEnabled) resolutionOmitted = 'NOTIFICACIONES_DESACTIVADAS';
    else if (eligible && !configValid) resolutionOmitted = 'CONFIGURACION_INVALIDA';
    else if (eligible) resolutionOmitted = 'FUERA_DEL_LOTE_MAXIMO';
    else resolutionOmitted = 'NO_ELEGIBLE';
  }
  return { evento_id: String(event.evento_id || ''), movimiento_id: String(event.movimiento_id || ''),
    movimiento_codigo: preflightDespachoV19CodigoMovimiento_(ctx, event.movimiento_id), evento_codigo: String(event.evento_codigo || ''),
    operacion_id: String(event.operacion_id || ''), estado: String(event.estado || ''), origen: String(event.origen || ''),
    creado_en_utc: preflightDespachoV19Iso_(event.creado_en), elegible_por_selector: eligible, seleccionado_en_lote: selected,
    resolucion_estado: resolutionEvaluated ? 'EVALUADA' : 'OMITIDA', resolucion_omitida_por: resolutionOmitted,
    prioridad: event.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_ ? 'PRIORITARIA' : 'ORDINARIA',
    motivos_exclusion: exclusion, reglas_aplicables_total: resolutionEvaluated ? rules.length : null, reglas_aplicables: rules.slice(0, 6),
    destinatarios_resueltos_total: resolutionEvaluated ? recipients.length : null, destinatarios_efectivos: (config.modo === 'PRUEBA' && recipients.length && config.emailPrueba
      ? [config.emailPrueba] : recipients.map(recipient => recipient.email)).slice(0, 5),
    audiencia_ids: [...new Set(rules.map(rule => rule.audiencia_id).filter(Boolean))].slice(0, 5),
    errores: [...new Set(errors)].slice(0, 8), advertencias: [...new Set(warnings)].slice(0, 8),
    entregas_existentes: related.map(delivery => ({ notificacion_id: delivery.notificacion_id, estado: delivery.estado,
      intentos: Number(delivery.intentos || 0), destinatario: delivery.destinatario })),
    resultado_materializacion: result, entregas_proyectadas: projected.slice(0, 5), entregas_proyectadas_omitidas: Math.max(0, projected.length - 5) };
}

function preflightDespachoV19ProyectarEntrega_(event, email, mode) {
  const normalized = notificacionV19Email_(email);
  const key = mode === 'PRUEBA' ? [event.evento_id, 'EMAIL', 'PRUEBA', normalized].join('|') : [event.evento_id, 'EMAIL', normalized].join('|');
  return { evento_codigo: event.evento_codigo, destinatario: normalized, canal: 'EMAIL', modo: mode,
    clave_deduplicacion: key, notificacion_id: null, estado: 'PENDIENTE', es_proyeccion: true };
}

function preflightDespachoV19SimularReservas_(candidates, eventsById) {
  const urgent = candidates.filter(delivery => eventsById.get(delivery.evento_id)?.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_);
  const ordinary = candidates.filter(delivery => eventsById.get(delivery.evento_id)?.evento_codigo !== NOTIFICACION_V19_SALIDA_EVENTO_);
  const ordered = [];
  let urgentStreak = 0;
  while (ordered.length < NOTIFICACION_V19_MAX_LOTE && (urgent.length || ordinary.length)) {
    const pick = notificacionV19ElegirSiguienteEntregaCola_(urgent, ordinary, urgentStreak);
    if (!pick) break;
    const isUrgent = eventsById.get(pick.evento_id)?.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_;
    ordered.push({ posicion: ordered.length + 1, evento_id: pick.evento_id, notificacion_id: pick.notificacion_id || null,
      evento_codigo: eventsById.get(pick.evento_id)?.evento_codigo || '', estado_actual: pick.estado,
      estado_si_se_reserva: 'ENVIANDO', intentos_actuales: Number(pick.intentos || 0), intentos_si_se_reserva: Number(pick.intentos || 0) + 1,
      destinatario: pick.destinatario, modo: pick.modo, prioridad: isUrgent ? 'PRIORITARIA' : 'ORDINARIA',
      origen: pick.es_proyeccion ? 'ENTREGA_HIPOTETICA_POST_MATERIALIZACION' : 'ENTREGA_EXISTENTE' });
    const queue = isUrgent ? urgent : ordinary;
    const index = queue.indexOf(pick);
    if (index >= 0) queue.splice(index, 1);
    urgentStreak = isUrgent ? urgentStreak + 1 : 0;
  }
  return { orden: ordered, total_urgentes: candidates.filter(row => eventsById.get(row.evento_id)?.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_).length,
    total_ordinarias: candidates.filter(row => eventsById.get(row.evento_id)?.evento_codigo !== NOTIFICACION_V19_SALIDA_EVENTO_).length };
}

function preflightDespachoV19TieneFormula_(ctx, table, rowNumber) {
  try {
    const formulas = ctxHojaV18_(ctx, table).getRange(rowNumber, 1, 1, DB[table].length).getFormulas()[0] || [];
    return formulas.some(formula => String(formula || '') !== '');
  } catch (_) { return null; }
}

function preflightDespachoV19CodigoMovimiento_(ctx, movementId) {
  if (!movementId) return '';
  const rows = ctxLeerTablaV18_(ctx, 'Movimientos').filter(move => move.movimiento_id === movementId);
  return rows.length === 1 ? String(rows[0].codigo || '') : '';
}

function preflightDespachoV19Iso_(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : '';
}
