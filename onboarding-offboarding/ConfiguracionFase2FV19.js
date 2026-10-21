/** Diagnóstico y propuesta controlada de autorizaciones de Fase 2F. */
const CONFIG_FASE2F_OPERACIONES_ = Object.freeze(['SV-SS', 'SV-SA', 'SV-SM', 'MX-AGS', 'MX-GPE', 'MX-01', 'MX-02']);
const CONFIG_FASE2F_CONDICION_ = 'CONTINUIDAD_SOLICITADA';
const CONFIG_FASE2F_HITO_ = 'CONTINUIDAD_CUENTA';
const CONFIG_FASE2F_MARCADOR_ = 'CONFIG_FASE2F_JEFE_CONTINUIDAD_V1';
const CONFIG_FASE2F_AUDITORIA_ = 'CONFIGURAR_AUTORIZACION_JEFE_CONTINUIDAD_FASE2F';

function configFase2FReglaJefe_(operationId) {
  return {
    regla_hito_id: 'F2F-JEFE-CONTINUIDAD-' + operationId,
    alcance_tipo: 'OPERACION', alcance_id: operationId, tipo_movimiento: 'OFFBOARDING',
    hito_codigo: CONFIG_FASE2F_HITO_, condicion_codigo: CONFIG_FASE2F_CONDICION_,
    rol_aprobador: 'JEFE_INMEDIATO', aprobacion_requerida: true, orden: 1, activo: true,
    comentario: CONFIG_FASE2F_MARCADOR_ + ' | Autorización nominativa del jefe inmediato; México provisional.', sistema_id: ''
  };
}

function configFase2FPlanificar_(ctx) {
  const operations = ctxLeerTablaV18_(ctx, 'Operaciones');
  const profiles = ctxLeerTablaV18_(ctx, 'PerfilesProceso');
  const systems = ctxLeerTablaV18_(ctx, 'Sistemas');
  const milestones = ctxLeerTablaV18_(ctx, 'ReglasHitos');
  const responsibilities = ctxLeerTablaV18_(ctx, 'ReglasResponsables');
  const providers = ctxLeerTablaV18_(ctx, 'ReglasProveedor');
  const continuity = ctxLeerTablaV18_(ctx, 'ContinuidadAccesos');
  const tickets = ctxLeerTablaV18_(ctx, 'SolicitudesBajaExterna');
  const movements = ctxLeerTablaV18_(ctx, 'Movimientos');
  const errors = [];
  const applicationBlockers = [];
  let motorActivo = false;
  try { motorActivo = procedimientosV19FlagActivo_(ctx); }
  catch (error) {
    const message = 'No se pudo verificar PROCEDIMIENTOS_V19_ACTIVO: ' + String(error && error.message || error);
    errors.push(message);
    applicationBlockers.push(message);
  }
  if (motorActivo) {
    const message = 'PROCEDIMIENTOS_V19_ACTIVO está en SI; la aplicación administrativa está bloqueada.';
    errors.push(message);
    applicationBlockers.push(message);
  }
  const warnings = [
    'México utiliza provisionalmente el criterio de jefe inmediato hasta formalizar su procedimiento.',
    'La solicitud operativa de conservación sigue bloqueada hasta configurar quién la ejecuta; definir al aprobador no asigna ese permiso.',
    'No se proponen responsables para cambio de custodio, liberación, preparación, seguimiento, redireccionamiento ni incidencias del proveedor.'
  ];
  const activeIds = operations.filter(row => row.activa === true).map(row => String(row.operacion_id || '')).sort();
  CONFIG_FASE2F_OPERACIONES_.forEach(id => {
    if (activeIds.filter(value => value === id).length !== 1) {
      const message = 'Operación objetivo ausente, inactiva o duplicada: ' + id + '.';
      errors.push(message);
      applicationBlockers.push(message);
    }
  });
  const unexpected = activeIds.filter(id => !CONFIG_FASE2F_OPERACIONES_.includes(id));
  if (unexpected.length) warnings.push('Operaciones activas fuera del conjunto inicial: ' + unexpected.join(', ') + '; no recibirán reglas automáticamente.');
  if (!systems.some(row => row.activo === true)) {
    const message = 'No hay sistemas activos para completar la simulación efectiva de autorizaciones.';
    errors.push(message);
    applicationBlockers.push(message);
  }
  try {
    procedimientosV19ValidarReglas_({ operaciones: operations, perfiles: profiles, ajustes: ctxLeerTablaV18_(ctx, 'AjustesPlantillas'),
      hitos: milestones, reglas_responsables: responsibilities, sistemas: systems });
  } catch (error) {
    const message = String(error && error.message || error);
    errors.push(message);
    applicationBlockers.push('La configuración existente no supera la validación estructural: ' + message);
  }

  const proposals = [];
  const targetExisting = new Map();
  milestones.filter(row => String(row.tipo_movimiento || '').toUpperCase() === 'OFFBOARDING' &&
    row.hito_codigo === CONFIG_FASE2F_HITO_ && row.condicion_codigo === CONFIG_FASE2F_CONDICION_ &&
    row.alcance_tipo === 'OPERACION' && CONFIG_FASE2F_OPERACIONES_.includes(String(row.alcance_id || '')) && !String(row.sistema_id || '').trim())
    .forEach(row => {
      const key = String(row.alcance_id);
      if (!targetExisting.has(key)) targetExisting.set(key, []);
      targetExisting.get(key).push(row);
    });
  CONFIG_FASE2F_OPERACIONES_.forEach(operationId => {
    const current = targetExisting.get(operationId) || [];
    if (current.length > 1) {
      const message = 'ReglasHitos tiene reglas genéricas duplicadas para ' + operationId + '; no se modificará ninguna.';
      errors.push(message);
      applicationBlockers.push(message);
      return;
    }
    if (current.length === 1) {
      const row = current[0];
      if (row.activo !== true || row.aprobacion_requerida !== true || row.rol_aprobador !== 'JEFE_INMEDIATO') {
        const message = 'La regla genérica existente de ' + operationId + ' contradice la autorización aprobada; no se reemplazará.';
        errors.push(message);
        applicationBlockers.push(message);
      }
      return;
    }
    proposals.push(configFase2FReglaJefe_(operationId));
  });

  const simulated = milestones.concat(proposals);
  const currentEffective = [];
  const proposedEffective = [];
  CONFIG_FASE2F_OPERACIONES_.forEach(operationId => {
    const operationMatches = operations.filter(row => row.operacion_id === operationId && row.activa === true);
    if (operationMatches.length !== 1) return;
    const operation = operationMatches[0];
    const operationSystems = systems.filter(row => row.activo === true);
    const systemsToCheck = operationSystems.length ? operationSystems : [{ sistema_id: '' }];
    systemsToCheck.forEach(system => {
      const label = { operacion_id: operationId, sistema_id: String(system.sistema_id || '') };
      try {
        const current = continuidadV19ResolverHito_(ctx, operation, CONFIG_FASE2F_CONDICION_, label.sistema_id);
        currentEffective.push(Object.assign({}, label, { configurada: true, rol_aprobador: current.role, aprobacion_requerida: current.approvalRequired, alcance: current.scope }));
      } catch (error) {
        currentEffective.push(Object.assign({}, label, { configurada: false, error: String(error.message || error) }));
      }
      try {
        const planned = continuidadV19ResolverHito_(ctx, operation, CONFIG_FASE2F_CONDICION_, label.sistema_id, simulated);
        const matches = planned.role === 'JEFE_INMEDIATO' && planned.approvalRequired === true && planned.scope === 'OPERACION';
        if (!matches) {
          const message = 'La resolución propuesta no exige jefe inmediato para ' + operationId + (label.sistema_id ? ' / ' + label.sistema_id : '') + '.';
          errors.push(message);
          applicationBlockers.push(message);
        }
        proposedEffective.push(Object.assign({}, label, { rol_aprobador: planned.role, aprobacion_requerida: planned.approvalRequired, alcance: planned.scope, coincide: matches }));
      } catch (error) {
        const message = operationId + (label.sistema_id ? ' / ' + label.sistema_id : '') + ': ' + String(error.message || error);
        errors.push(message);
        applicationBlockers.push(message);
      }
    });
  });

  const providerEffective = [];
  CONFIG_FASE2F_OPERACIONES_.forEach(id => {
    const operation = operations.find(row => row.operacion_id === id && row.activa === true);
    if (!operation) return;
    try {
      const resolved = bajaProveedorV19ResolverConfiguracionDesdeReglas_(ctx, operation, providers);
      providerEffective.push({ operacion_id: id, configurada: true, aplicable: resolved.applies, sistemas: resolved.systems });
      if (!resolved.applies || BAJA_PROVEEDOR_V19_SISTEMAS_.some(systemId => !resolved.systems.includes(systemId))) warnings.push('La aplicabilidad del ticket conjunto está ausente o incompleta para ' + id + '.');
    } catch (error) {
      providerEffective.push({ operacion_id: id, configurada: false, error: String(error.message || error) });
      warnings.push(id + ': aplicabilidad de proveedor no resuelta.');
    }
  });

  const ticketActions = PROCEDIMIENTOS_V19_ACCIONES_PROVEEDOR_ || [];
  const ticketResponsibilityStatus = CONFIG_FASE2F_OPERACIONES_.map(operationId => {
    const actions = ticketActions.map(newAction => {
      try {
        const resolved = continuidadV19ReglaResponsable_(ctx, operationId, newAction);
        const manual = resolved.rol === 'VARIABLE' || resolved.seleccion_manual;
        return { accion: newAction, equivalente: resolved.accion_legacy_equivalente || '', rol_resuelto: resolved.rol,
          seleccion_manual: !!manual, identidad_persistida: !manual,
          estado: manual ? 'BLOQUEADA_SELECCION_MANUAL_SIN_IDENTIDAD_SNAPSHOT' : 'RESUELTA',
          origen: resolved.accion_legacy_equivalente ? 'MATRIZ_LEGACY_EQUIVALENTE' : resolved.origen };
      } catch (error) { return { accion: newAction, equivalente: '', estado: 'BLOQUEADA', error: String(error.message || error) }; }
    });
    return { operacion_id: operationId, acciones: actions };
  });
  const openOffboardings = movements.filter(row => row.tipo === 'OFFBOARDING' && !movEstadoTerminalV18_(row.estado));
  const targetOpenOffboardings = openOffboardings.filter(row => CONFIG_FASE2F_OPERACIONES_.includes(String(row.operacion_id || '')));
  let managerReady = 0;
  const managerBlockedByOperation = new Set();
  targetOpenOffboardings.forEach(movement => {
    try {
      const rule = continuidadV19ResolverHito_(ctx, movement, CONFIG_FASE2F_CONDICION_, '', simulated);
      continuidadV19AprobadorEsperado_(ctx, movement, rule);
      managerReady++;
    } catch (_) { managerBlockedByOperation.add(String(movement.operacion_id || '')); }
  });
  if (managerBlockedByOperation.size) warnings.push('Hay movimientos abiertos sin jefe inmediato nominativo verificable o con discrepancia en: ' + [...managerBlockedByOperation].sort().join(', ') + '. La aprobación se bloqueará hasta completar la vinculación administrativa.');

  const missingResponsibilities = CONFIG_FASE2F_OPERACIONES_.flatMap(operationId =>
      (PROCEDIMIENTOS_V19_ACCIONES_CONTINUIDAD_ || []).concat(PROCEDIMIENTOS_V19_ACCIONES_PROVEEDOR_ || [])
      .filter(action => {
        try {
          const resolved = continuidadV19ReglaResponsable_(ctx, operationId, action);
          return resolved.rol === 'VARIABLE' || resolved.seleccion_manual === true;
        } catch (_) { return true; }
      }).map(accion => ({ operacion_id: operationId, accion })));

  const errorsUnique = [...new Set(errors)];
  const blockersUnique = [...new Set(applicationBlockers)];
  let responsibilityCounts = { legacy: 0, explicitas: 0 };
  try { responsibilityCounts = procedimientosV19ValidarResponsabilidades_(responsibilities, operations, profiles); }
  catch (_) {}
  return {
    operaciones_objetivo: CONFIG_FASE2F_OPERACIONES_.slice(), operaciones_activas: activeIds,
    reglas_responsables: responsibilities.length, reglas_responsables_legacy: responsibilityCounts.legacy,
    reglas_responsables_explicitas: responsibilityCounts.explicitas, reglas_proveedor: providers.length,
    reglas_proveedor_actuales: providers.map(row => {
      let systemIds = [], parseError = '';
      try { systemIds = bajaProveedorV19ParsearSistemas_(row.sistemas_ids_json, 'Regla ' + String(row.regla_proveedor_id || '')); }
      catch (error) { parseError = String(error.message || error); }
      return { regla_proveedor_id: row.regla_proveedor_id, alcance_tipo: row.alcance_tipo, alcance_id: row.alcance_id,
        proveedor_codigo: row.proveedor_codigo, aplicable: row.aplicable, activo: row.activo, sistemas: systemIds, error: parseError };
    }),
    reglas_hito_actuales: milestones.length,
    reglas_hito_actuales_detalle: milestones.map(row => ({ regla_hito_id: row.regla_hito_id, alcance_tipo: row.alcance_tipo,
      alcance_id: row.alcance_id, tipo_movimiento: row.tipo_movimiento, hito_codigo: row.hito_codigo,
      condicion_codigo: row.condicion_codigo, sistema_id: row.sistema_id || '', rol_aprobador: row.rol_aprobador,
      aprobacion_requerida: row.aprobacion_requerida, activo: row.activo })),
    reglas_hito_propuestas: proposals, reglas_hito_nuevas: proposals.length,
    configuracion_proveedor_efectiva: providerEffective,
    autorizaciones_efectivas_actuales: currentEffective, autorizaciones_efectivas_propuestas: proposedEffective,
    condiciones_de_continuidad_pendientes: ['CAMBIO_CUSTODIO_SOLICITADO', 'LIBERACION_CONTINUIDAD_SOLICITADA'],
    responsabilidades_ticket: ticketResponsibilityStatus,
    acciones_ticket_sin_correspondencia: [...new Set(ticketResponsibilityStatus.flatMap(row => row.acciones
      .filter(action => action.estado === 'BLOQUEADA' && String(action.error || '').includes('No existe una resolución completa'))
      .map(action => action.accion)))],
    responsabilidades_nuevas_sin_regla: missingResponsibilities,
    reglas_proveedor_no_modificadas: providers.length,
    movimientos_offboarding_abiertos: openOffboardings.length,
    movimientos_offboarding_objetivo_abiertos: targetOpenOffboardings.length,
    movimientos_con_aprobador_nominativo_verificable: managerReady,
    movimientos_con_aprobador_pendiente: Math.max(0, targetOpenOffboardings.length - managerReady),
    registros_continuidad: continuity.length, tickets: tickets.length,
    motor_activo: motorActivo, errores: errorsUnique, conflictos_bloqueantes_aplicacion: blockersUnique, advertencias: [...new Set(warnings)],
    aplicable_sin_conflictos: !blockersUnique.length && proposedEffective.length === CONFIG_FASE2F_OPERACIONES_.length * Math.max(systems.filter(row => row.activo === true).length, 1) && proposedEffective.every(row => row.coincide)
  };
}

function diagnosticarConfiguracionFase2FV19() {
  authExigirAdminGlobal_();
  const ctx = ctxCrearV18_();
  const plan = configFase2FPlanificar_(ctx);
  const result = Object.assign({ solo_lectura: true, configuracion_actual: true, configuracion_propuesta: true,
    mexico_provisional: true, alcance_aprobacion: 'SOLO_CONTINUIDAD_SOLICITADA',
    advertencia_aplicacion: 'No ejecutar la función de aplicación hasta revisar el resultado; esta configuración no activa el motor.' }, plan);
  Logger.log(JSON.stringify(result));
  return result;
}

/** Resumen compacto de solo lectura para revisar en el registro de Apps Script. */
function resumenConfiguracionFase2FV19() {
  authExigirAdminGlobal_();
  const ctx = ctxCrearV18_();
  const plan = configFase2FPlanificar_(ctx);
  const resoluciones = plan.autorizaciones_efectivas_propuestas || [];
  const providerPending = (plan.configuracion_proveedor_efectiva || []).filter(row => !row.configurada || !row.aplicable ||
    BAJA_PROVEEDOR_V19_SISTEMAS_.some(systemId => !(row.sistemas || []).includes(systemId)))
    .map(row => ({ operacion_id: row.operacion_id, motivo: row.error || 'aplicabilidad ausente o sistemas requeridos incompletos' }));
  const identityPending = (plan.movimientos_offboarding_objetivo_abiertos || 0) - (plan.movimientos_con_aprobador_nominativo_verificable || 0);
  const unresolved = [];
  if (providerPending.length) unresolved.push({ tipo: 'APLICABILIDAD_PROVEEDOR', cantidad: providerPending.length, detalle: providerPending });
  if (identityPending > 0) unresolved.push({ tipo: 'IDENTIDAD_JEFE_INMEDIATO', cantidad: identityPending,
    detalle: 'Movimientos abiertos sin aprobador nominativo verificable; requiere vinculación o revisión expresa.' });
  if ((plan.responsabilidades_nuevas_sin_regla || []).length) {
    const byAction = new Map();
    plan.responsabilidades_nuevas_sin_regla.forEach(item => {
      if (!byAction.has(item.accion)) byAction.set(item.accion, []);
      byAction.get(item.accion).push(item.operacion_id);
    });
    unresolved.push({ tipo: 'RESPONSABILIDADES_SIN_REGLA', cantidad: plan.responsabilidades_nuevas_sin_regla.length,
      detalle: [...byAction.entries()].map(([accion, operaciones]) => ({ accion, operaciones: [...new Set(operaciones)] })) });
  }
  if ((plan.condiciones_de_continuidad_pendientes || []).length) unresolved.push({ tipo: 'CONDICIONES_DE_CONTINUIDAD',
    cantidad: plan.condiciones_de_continuidad_pendientes.length, detalle: plan.condiciones_de_continuidad_pendientes });
  if ((plan.acciones_ticket_sin_correspondencia || []).length) unresolved.push({ tipo: 'ACCIONES_TICKET_SIN_RESPONSABLE_APROBADO',
    cantidad: plan.acciones_ticket_sin_correspondencia.length, detalle: plan.acciones_ticket_sin_correspondencia });
  if ((plan.responsabilidades_ticket || []).some(item => item.acciones.some(action => action.estado === 'BLOQUEADA_SELECCION_MANUAL_SIN_IDENTIDAD_SNAPSHOT'))) {
    const manual = plan.responsabilidades_ticket.flatMap(item => item.acciones.filter(action => action.estado === 'BLOQUEADA_SELECCION_MANUAL_SIN_IDENTIDAD_SNAPSHOT')
      .map(action => ({ operacion_id: item.operacion_id, accion: action.accion })));
    unresolved.push({ tipo: 'SELECCION_MANUAL_TICKET', cantidad: manual.length, detalle: manual });
  }
  const proposals = (plan.reglas_hito_propuestas || []).map(row => ({ regla_hito_id: row.regla_hito_id,
    alcance: row.alcance_tipo + ':' + row.alcance_id, condicion: row.condicion_codigo, aprobador: row.rol_aprobador }));
  const configUnresolvedCount = providerPending.length + (plan.responsabilidades_nuevas_sin_regla || []).length +
    (plan.condiciones_de_continuidad_pendientes || []).length;
  const result = {
    solo_lectura: true,
    modelo_activo: !!plan.motor_activo,
    operaciones: (plan.operaciones_activas || []).length,
    operaciones_objetivo: (plan.operaciones_objetivo || []).length,
    reglas_responsables: plan.reglas_responsables,
    reglas_proveedor: plan.reglas_proveedor,
    reglas_hito_actuales: plan.reglas_hito_actuales,
    reglas_nuevas_propuestas: proposals.length,
    reglas_propuestas: proposals,
    aprobador: 'JEFE_INMEDIATO',
    condicion: CONFIG_FASE2F_CONDICION_,
    resoluciones_efectivas_simuladas: resoluciones.length,
    configuraciones_no_resueltas: configUnresolvedCount,
    movimientos_con_identidad_pendiente: Math.max(0, identityPending),
    pendientes_operativos: unresolved,
    conflictos: (plan.conflictos_bloqueantes_aplicacion || []).length,
    errores_y_conflictos: [...new Set([...(plan.errores || []), ...(plan.conflictos_bloqueantes_aplicacion || [])])],
    advertencias: plan.advertencias || [],
    operaciones_activas_no_configuradas: (plan.operaciones_activas || []).filter(id => !(plan.operaciones_objetivo || []).includes(id)),
    aplicacion_administrativa_segura: !!plan.aplicable_sin_conflictos,
    configuraciones_pendientes_despues_de_aplicar: unresolved
  };
  Logger.log(JSON.stringify(result));
  return result;
}

function previsualizarAutorizacionesFase2FV19() {
  return diagnosticarConfiguracionFase2FV19();
}

/** Aplicación administrativa deliberada; nunca se llama desde instalador ni Web App. */
function aplicarAutorizacionJefeContinuidadFase2FV19() {
  authExigirAdminGlobal_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('El sistema está procesando otra operación.');
  try {
    authExigirAdminGlobal_();
    const ctx = ctxCrearV18_();
    if (procedimientosV19FlagActivo_(ctx)) throw new Error('PROCEDIMIENTOS_V19_ACTIVO debe permanecer en NO durante la configuración.');
    const plan = configFase2FPlanificar_(ctx);
    if (!plan.aplicable_sin_conflictos) throw new Error('No se aplicó la configuración: el diagnóstico encontró bloqueos.');
    const rules = ctxLeerTablaV18_(ctx, 'ReglasHitos');
    const marker = String(CONFIG_FASE2F_MARCADOR_);
    const toInsert = plan.reglas_hito_propuestas.map(row => Object.assign({}, row, { comentario: marker + ' | ' + row.comentario.split(' | ').slice(1).join(' | ') }));
    if (toInsert.length) {
      try { ctxInsertarFilasV18_(ctx, 'ReglasHitos', toInsert); }
      catch (_) { throw new Error('Puede haber reglas de hito persistidas parcialmente. Revise ReglasHitos y reejecute la previsualización antes de reintentar.'); }
    }
    const verifyCtx = ctxCrearV18_();
    const persisted = ctxLeerTablaV18_(verifyCtx, 'ReglasHitos');
    const marked = persisted.filter(row => String(row.comentario || '').startsWith(marker));
    const audits = ctxLeerTablaV18_(verifyCtx, 'Auditoria');
    const actor = authPerfilContextoV18_(verifyCtx);
    const missingAudits = marked.filter(row => !audits.some(audit => String(audit.evento_id) === 'CFG-' + row.regla_hito_id))
      .map(row => ({ evento_id: 'CFG-' + row.regla_hito_id, fecha_hora: new Date(), usuario: actor.email,
        entidad: 'REGLA_HITO', entidad_id: row.regla_hito_id, accion: CONFIG_FASE2F_AUDITORIA_,
        valor_anterior: '{}', valor_nuevo: JSON.stringify(row),
        motivo: 'Autorización inicial nominativa por jefe inmediato para continuidad de cuenta en ' + row.alcance_id + '.' }));
    if (missingAudits.length) {
      try { ctxInsertarFilasV18_(verifyCtx, 'Auditoria', missingAudits); }
      catch (_) { throw new Error('Las reglas pueden haber quedado persistidas; la auditoría está pendiente. Reintente esta misma función para recuperación segura.'); }
    }
    const finalCtx = ctxCrearV18_();
    const finalPlan = configFase2FPlanificar_(finalCtx);
    const finalRules = ctxLeerTablaV18_(finalCtx, 'ReglasHitos');
    const finalAudits = ctxLeerTablaV18_(finalCtx, 'Auditoria');
    const installed = CONFIG_FASE2F_OPERACIONES_.every(operationId => {
      const matches = finalRules.filter(row => row.alcance_tipo === 'OPERACION' && row.alcance_id === operationId && row.tipo_movimiento === 'OFFBOARDING' && row.hito_codigo === CONFIG_FASE2F_HITO_ && row.condicion_codigo === CONFIG_FASE2F_CONDICION_ && !String(row.sistema_id || '').trim());
      return matches.length === 1 && matches[0].activo === true && matches[0].aprobacion_requerida === true && matches[0].rol_aprobador === 'JEFE_INMEDIATO' &&
        (!String(matches[0].comentario || '').startsWith(marker) || finalAudits.some(audit => String(audit.evento_id) === 'CFG-' + matches[0].regla_hito_id));
    });
    if (!installed || finalPlan.errores.length || finalPlan.reglas_hito_nuevas !== 0) throw new Error('La verificación posterior no confirmó todas las autorizaciones; inspeccione ReglasHitos y Auditoria antes de reintentar.');
    return { accion: toInsert.length ? 'CONFIGURACION_APLICADA' : (missingAudits.length ? 'AUDITORIA_RECUPERADA' : 'SIN_CAMBIOS'),
      reglas_agregadas: toInsert.length, auditorias_agregadas: missingAudits.length, operaciones_verificadas: CONFIG_FASE2F_OPERACIONES_.length,
      reglas_responsables_conservadas: finalPlan.reglas_responsables, reglas_proveedor_conservadas: finalPlan.reglas_proveedor,
      motor_activo: finalPlan.motor_activo };
  } finally { lock.releaseLock(); }
}
