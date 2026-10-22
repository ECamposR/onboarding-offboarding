/** Previsualización y aplicación controlada de responsabilidades de continuidad. */
const CONFIG_CONTINUIDAD_F2H_OPERACIONES_ = Object.freeze(['SV-SS', 'SV-SA', 'SV-SM', 'MX-AGS', 'MX-GPE', 'MX-01', 'MX-02']);
const CONFIG_CONTINUIDAD_F2H_ACCIONES_ADMIN_ = Object.freeze([
  'SOLICITAR_CONTINUIDAD_ACCESO', 'REVISAR_CONTINUIDAD_ACCESO', 'CAMBIAR_CUSTODIO_CONTINUIDAD', 'LIBERAR_CONTINUIDAD_ACCESO'
]);
const CONFIG_CONTINUIDAD_F2H_ACCIONES_IT_ = Object.freeze([
  'ASEGURAR_ACCESO_PERSONAL', 'EJECUTAR_CAMBIO_CUSTODIO_CONTINUIDAD', 'EJECUTAR_LIBERACION_CONTINUIDAD'
]);
const CONFIG_CONTINUIDAD_F2H_CONDICIONES_ = Object.freeze(['CAMBIO_CUSTODIO_SOLICITADO', 'LIBERACION_CONTINUIDAD_SOLICITADA']);
const CONFIG_CONTINUIDAD_F2H_MARCADOR_ = 'CONFIG_CONTINUIDAD_FASE2H_V1';
const CONFIG_CONTINUIDAD_F2H_AUDIT_PREFIX_ = 'CFG-F2H-';

function configContinuidadF2HRolAdmin_(operationId) {
  if (operationId === 'SV-SS' || operationId.startsWith('MX-')) return 'RRHH';
  return 'GERENCIA';
}

function configContinuidadF2HResponsabilidades_(operations, rules) {
  const desired = [];
  CONFIG_CONTINUIDAD_F2H_OPERACIONES_.forEach(operationId => {
    const operation = operations.find(row => String(row.operacion_id) === operationId && row.activa === true);
    if (!operation) return;
    const expected = CONFIG_CONTINUIDAD_F2H_ACCIONES_IT_.map(action => ({ accion: action, rol_responsable: 'IT' }))
      .concat(CONFIG_CONTINUIDAD_F2H_ACCIONES_ADMIN_.map(action => ({ accion: action, rol_responsable: configContinuidadF2HRolAdmin_(operationId) })));
    expected.forEach(target => {
      const sameScope = rules.filter(row => !procedimientosV19EsLegacyResponsabilidad_(row) &&
        String(row.alcance_tipo || '').toUpperCase() === 'OPERACION' && String(row.alcance_id || '') === operationId &&
        String(row.accion || '').toUpperCase() === target.accion);
      if (sameScope.length > 1) return;
      if (sameScope.length === 1) {
        const row = sameScope[0];
        const exact = row.activo === true && String(row.rol_responsable || '').trim().toUpperCase() === target.rol_responsable &&
          row.seleccion_manual === false && !String(row.hereda_de_accion || '').trim();
        if (!exact) desired.push({ conflicto: true, operacion_id: operationId, accion: target.accion,
          error: 'La regla OPERACION existente para ' + operationId + ' / ' + target.accion + ' no coincide; no se sobrescribirá.' });
        return;
      }
      desired.push({ operacion_id: operationId, accion: target.accion, rol_responsable: target.rol_responsable,
        seleccion_manual: false, alcance_tipo: 'OPERACION', alcance_id: operationId, activo: true, hereda_de_accion: '' });
    });
  });
  const targetActions = [...CONFIG_CONTINUIDAD_F2H_ACCIONES_IT_, ...CONFIG_CONTINUIDAD_F2H_ACCIONES_ADMIN_];
  const unsafeInherited = rules.filter(row => !procedimientosV19EsLegacyResponsabilidad_(row) && row.activo === true &&
    targetActions.includes(String(row.accion || '').trim().toUpperCase()) &&
    ['GENERAL', 'PERFIL'].includes(String(row.alcance_tipo || '').trim().toUpperCase()));
  unsafeInherited.forEach(row => desired.push({ conflicto: true, accion: row.accion, alcance_tipo: row.alcance_tipo,
    alcance_id: row.alcance_id, error: 'Una regla GENERAL/PERFIL activa extendería esta acción a operaciones futuras; requiere revisión explícita.' }));
  return desired;
}

function configContinuidadF2HReglaHito_(operationId, condition) {
  return { regla_hito_id: 'F2H-JEFE-' + condition + '-' + operationId,
    alcance_tipo: 'OPERACION', alcance_id: operationId, tipo_movimiento: 'OFFBOARDING', hito_codigo: 'CONTINUIDAD_CUENTA',
    condicion_codigo: condition, rol_aprobador: 'JEFE_INMEDIATO', aprobacion_requerida: true, orden: 1,
    activo: true, comentario: CONFIG_CONTINUIDAD_F2H_MARCADOR_ + ' | Aprobación nominativa del snapshot verificado.', sistema_id: '' };
}

function configContinuidadF2HPlanificar_(ctx) {
  const operations = ctxLeerTablaV18_(ctx, 'Operaciones');
  const profiles = ctxLeerTablaV18_(ctx, 'PerfilesProceso');
  const systems = ctxLeerTablaV18_(ctx, 'Sistemas');
  const rules = ctxLeerTablaV18_(ctx, 'ReglasResponsables');
  const milestones = ctxLeerTablaV18_(ctx, 'ReglasHitos');
  const errors = [], warnings = [], conflicts = [];
  const configRows = ctxLeerTablaV18_(ctx, 'Configuracion').filter(row => String(row.clave || '') === 'VERSION_DB');
  const version = configRows.length === 1 ? String(configRows[0].valor || '').trim() : '';
  if (configRows.length !== 1 || version !== DB_VERSION) errors.push('La configuración requiere VERSION_DB=' + DB_VERSION + ' y una única fila VERSION_DB.');
  if (JSON.stringify(ctxCabecerasV18_(ctx, 'ReglasResponsables')) !== JSON.stringify(DB.ReglasResponsables) ||
      JSON.stringify(ctxCabecerasV18_(ctx, 'ReglasHitos')) !== JSON.stringify(DB.ReglasHitos)) errors.push('Los encabezados físicos de ReglasResponsables o ReglasHitos no coinciden con el esquema ' + DB_VERSION + '.');
  let motorActivo = false;
  try { motorActivo = procedimientosV19FlagActivo_(ctx); } catch (error) { errors.push(String(error.message || error)); }
  if (motorActivo) errors.push('PROCEDIMIENTOS_V19_ACTIVO está en SI; la aplicación administrativa está bloqueada.');
  CONFIG_CONTINUIDAD_F2H_OPERACIONES_.forEach(id => {
    if (operations.filter(row => row.operacion_id === id && row.activa === true).length !== 1) errors.push('La operación objetivo está ausente, inactiva o duplicada: ' + id + '.');
  });
  const activeUnexpected = operations.filter(row => row.activa === true && !CONFIG_CONTINUIDAD_F2H_OPERACIONES_.includes(String(row.operacion_id)));
  if (activeUnexpected.length) warnings.push('Operaciones activas fuera del conjunto inicial: ' + activeUnexpected.map(row => row.operacion_id).join(', ') + '; no recibirán estas reglas.');
  try { procedimientosV19ValidarReglas_({ operaciones: operations, perfiles: profiles, ajustes: ctxLeerTablaV18_(ctx, 'AjustesPlantillas'),
    hitos: milestones, reglas_responsables: rules, sistemas: systems }); }
  catch (error) { errors.push('Configuración declarativa existente inválida: ' + String(error.message || error)); }

  const responsibilityPlan = configContinuidadF2HResponsabilidades_(operations, rules);
  responsibilityPlan.filter(row => row.conflicto).forEach(row => conflicts.push(row.error));
  const responsibilityProposals = responsibilityPlan.filter(row => !row.conflicto);
  const simulatedRules = rules.concat(responsibilityProposals);
  let simulatedResponsibilities = 0;
  const responsibilityMatrix = [];
  CONFIG_CONTINUIDAD_F2H_OPERACIONES_.forEach(operationId => {
    const expected = Object.fromEntries(CONFIG_CONTINUIDAD_F2H_ACCIONES_IT_.map(action => [action, 'IT'])
      .concat(CONFIG_CONTINUIDAD_F2H_ACCIONES_ADMIN_.map(action => [action, configContinuidadF2HRolAdmin_(operationId)])));
    Object.keys(expected).forEach(action => {
      try {
        const resolved = procedimientosV19ResolverResponsable_({ operaciones: operations, perfiles: profiles, reglas_responsables: simulatedRules }, operationId, action);
        const ok = resolved.rol === expected[action] && resolved.seleccion_manual === false && resolved.origen !== 'LEGACY_OPERACION';
        responsibilityMatrix.push({ operacion_id: operationId, accion: action, rol: resolved.rol, origen: resolved.origen, coincide: ok });
        simulatedResponsibilities++;
        if (!ok) conflicts.push('Resolución efectiva no coincide con la matriz aprobada: ' + operationId + ' / ' + action + '.');
      } catch (error) { conflicts.push(operationId + ' / ' + action + ': ' + String(error.message || error)); }
    });
  });

  const milestoneProposals = [];
  CONFIG_CONTINUIDAD_F2H_OPERACIONES_.forEach(operationId => CONFIG_CONTINUIDAD_F2H_CONDICIONES_.forEach(condition => {
    const generic = milestones.filter(row => String(row.tipo_movimiento || '').toUpperCase() === 'OFFBOARDING' &&
      row.hito_codigo === 'CONTINUIDAD_CUENTA' && row.condicion_codigo === condition && row.alcance_tipo === 'OPERACION' &&
      row.alcance_id === operationId && !String(row.sistema_id || '').trim());
    if (generic.length > 1) { conflicts.push('ReglasHitos contiene reglas duplicadas para ' + operationId + ' / ' + condition + '.'); return; }
    if (generic.length === 1) {
      const row = generic[0];
      if (row.activo !== true || row.aprobacion_requerida !== true || row.rol_aprobador !== 'JEFE_INMEDIATO') {
        conflicts.push('La regla existente de ' + operationId + ' / ' + condition + ' contradice la aprobación nominativa aprobada; no se cambiará.');
      }
    } else milestoneProposals.push(configContinuidadF2HReglaHito_(operationId, condition));
  }));
  milestones.filter(row => row.activo === true && row.tipo_movimiento === 'OFFBOARDING' && row.hito_codigo === 'CONTINUIDAD_CUENTA' &&
    CONFIG_CONTINUIDAD_F2H_CONDICIONES_.includes(row.condicion_codigo) && ['GENERAL', 'PERFIL'].includes(String(row.alcance_tipo || '').toUpperCase()))
    .forEach(row => conflicts.push('Una regla GENERAL/PERFIL activa de ' + row.condicion_codigo + ' extendería la autoridad a operaciones fuera del conjunto aprobado.'));
  const simulatedMilestones = milestones.concat(milestoneProposals);
  const systemList = systems.filter(row => row.activo === true).map(row => String(row.sistema_id || '')).filter(Boolean);
  if (!systemList.length) errors.push('No hay sistemas activos para simular autorizaciones por cuenta.');
  const effectiveMilestones = [];
  CONFIG_CONTINUIDAD_F2H_OPERACIONES_.forEach(operationId => {
    const operation = operations.find(row => row.operacion_id === operationId && row.activa === true);
    if (!operation) return;
    const conditions = ['CONTINUIDAD_SOLICITADA', ...CONFIG_CONTINUIDAD_F2H_CONDICIONES_];
    conditions.forEach(condition => systemList.forEach(systemId => {
      try {
        const resolved = continuidadV19ResolverHito_(ctx, operation, condition, systemId, simulatedMilestones);
        const ok = resolved.role === 'JEFE_INMEDIATO' && resolved.approvalRequired === true;
        effectiveMilestones.push({ operacion_id: operationId, sistema_id: systemId, condicion: condition, rol_aprobador: resolved.role,
          aprobacion_requerida: resolved.approvalRequired, alcance: resolved.scope, coincide: ok });
        if (!ok) conflicts.push('La regla efectiva no exige jefe inmediato para ' + operationId + ' / ' + systemId + ' / ' + condition + '.');
      } catch (error) {
        effectiveMilestones.push({ operacion_id: operationId, sistema_id: systemId, condicion: condition, configurada: false });
        conflicts.push('No se resuelve autorización de ' + operationId + ' / ' + systemId + ' / ' + condition + ': ' + String(error.message || error));
      }
    }));
  });

  const permissions = ctxLeerTablaV18_(ctx, 'Permisos');
  const rolesByOperation = new Map();
  responsibilityMatrix.forEach(item => {
    if (!rolesByOperation.has(item.operacion_id)) rolesByOperation.set(item.operacion_id, new Set());
    rolesByOperation.get(item.operacion_id).add(item.rol);
  });
  const permissionGaps = [];
  rolesByOperation.forEach((roles, operationId) => roles.forEach(role => {
    if (!permissions.some(row => row.rol === role && (row.operacion_id === operationId || row.operacion_id === '*'))) permissionGaps.push({ operacion_id: operationId, rol: role });
  }));
  if (permissionGaps.length) warnings.push('Las reglas no conceden permisos. Faltan asignaciones de rol/operación en Permisos para ' + permissionGaps.length + ' combinaciones; sus actuaciones seguirán bloqueadas hasta habilitar identidades conforme a la política vigente.');
  const movements = ctxLeerTablaV18_(ctx, 'Movimientos').filter(row => row.tipo === 'OFFBOARDING' && !movEstadoTerminalV18_(row.estado));
  const identityPending = movements.filter(row => !['VERIFICADA', 'REASIGNADA'].includes(String(row.jefatura_verificacion_estado || '')) ||
    !String(row.jefatura_autorizador_actual_usuario_id || row.jefe_inmediato_usuario_id_snapshot || '')).length;
  if (identityPending) warnings.push(identityPending + ' movimientos abiertos no tienen jefe nominativo verificado; sus aprobaciones quedan bloqueadas hasta vinculación/revisión explícita.');
  warnings.push('México usa provisionalmente JEFE_INMEDIATO para autorizar continuidad; la regla instalada no reasigna ni cambia decisiones históricas.');
  warnings.push('La fecha de salida no confirma la salida: la notificación prioritaria a IT requiere una acción/evento de salida efectiva pendiente de integración; esta fase no crea ni envía notificaciones.');

  const ledger = ctxLeerTablaV18_(ctx, 'ContinuidadAccesos');
  const legacyResponsibilities = rules.filter(procedimientosV19EsLegacyResponsabilidad_).length;
  const existingResponsibilityCount = rules.length;
  const existingMilestoneCount = milestones.length;
  const allErrors = [...new Set(errors.concat(conflicts))];
  const applicationSafe = !motorActivo && allErrors.length === 0 && responsibilityMatrix.length === 49 &&
    responsibilityMatrix.every(row => row.coincide) && effectiveMilestones.length === CONFIG_CONTINUIDAD_F2H_OPERACIONES_.length * systemList.length * 3 &&
    effectiveMilestones.every(row => row.coincide);
  const effectiveResponsibilitySummary = CONFIG_CONTINUIDAD_F2H_OPERACIONES_.map(operationId => {
    const rows = responsibilityMatrix.filter(row => row.operacion_id === operationId);
    return { operacion_id: operationId, roles_efectivos: Object.fromEntries(rows.map(row => [row.accion, row.rol])),
      acciones_resueltas: rows.length, todas_coinciden: rows.length === 7 && rows.every(row => row.coincide) };
  });
  const authorizationSummary = ['CONTINUIDAD_SOLICITADA', ...CONFIG_CONTINUIDAD_F2H_CONDICIONES_].map(condition => {
    const rows = effectiveMilestones.filter(row => row.condicion === condition);
    return { condicion: condition, resoluciones: rows.length, correctas: rows.filter(row => row.coincide).length };
  });
  return { solo_lectura: true, esquema: version, esquema_requerido: DB_VERSION, motor_activo: motorActivo,
    operaciones: operations.filter(row => row.activa === true).length, operaciones_objetivo: CONFIG_CONTINUIDAD_F2H_OPERACIONES_.length,
    reglas_responsables_actuales: existingResponsibilityCount, reglas_responsables_legacy_preservadas: legacyResponsibilities,
    reglas_hito_actuales: existingMilestoneCount, reglas_proveedor: ctxLeerTablaV18_(ctx, 'ReglasProveedor').length,
    continuidad_registros: ledger.length, responsabilidades_propuestas: responsibilityProposals.length,
    filas_responsabilidades_propuestas: responsibilityProposals,
    responsabilidades_nuevas: responsibilityProposals.length, matriz_efectiva_propuesta: effectiveResponsibilitySummary,
    resoluciones_responsables_simuladas: simulatedResponsibilities, hitos_propuestos: milestoneProposals.map(row => ({
      regla_hito_id: row.regla_hito_id, operacion_id: row.alcance_id, condicion: row.condicion_codigo, aprobador: row.rol_aprobador, requiere_aprobacion: row.aprobacion_requerida })),
    hitos_nuevos: milestoneProposals.length, filas_hitos_propuestas: milestoneProposals,
    autorizaciones_efectivas_simuladas: effectiveMilestones.length,
    autorizaciones_por_condicion: authorizationSummary,
    autorizaciones_iniciales_preservadas: authorizationSummary[0].correctas,
    identidades_jefe_pendientes: identityPending, permisos_operativos_pendientes: permissionGaps,
    conflictos: [...new Set(conflicts)], errores: [...new Set(errors)], configuraciones_pendientes: {
      ejecucion_en_WebApp: true, notificacion_salida_efectiva: true, integraciones_tecnicas_externas: true,
      resolucion_final_destino: true
    }, advertencias: warnings,
    aplicacion_administrativa_segura: applicationSafe && JSON.stringify(ctxCabecerasV18_(ctx, 'ReglasResponsables')) === JSON.stringify(DB.ReglasResponsables) &&
      JSON.stringify(ctxCabecerasV18_(ctx, 'ReglasHitos')) === JSON.stringify(DB.ReglasHitos) };
}

/** Resumen ADMIN global, compacto y exclusivamente de lectura. */
function resumenConfiguracionContinuidadFase2HV19() {
  authExigirAdminGlobal_();
  const plan = configContinuidadF2HPlanificar_(ctxCrearV18_());
  const { filas_responsabilidades_propuestas: _internalResponsibilityRows, filas_hitos_propuestas: _internalMilestoneRows, ...result } = plan;
  Logger.log(JSON.stringify(result));
  return result;
}

function configContinuidadF2HEventos_(plan, actor, now) {
  const events = [];
  plan.filas_responsabilidades_propuestas.forEach(row => {
    const id = 'RESP-' + row.operacion_id + '-' + row.accion;
    events.push({ evento_id: CONFIG_CONTINUIDAD_F2H_AUDIT_PREFIX_ + 'RESP-' + row.operacion_id + '-' + row.accion,
      fecha_hora: now, usuario: actor.email, entidad: 'REGLA_RESPONSABLE', entidad_id: row.operacion_id + '|' + row.accion,
      accion: 'CONFIGURAR_RESPONSABLE_CONTINUIDAD_FASE2H', valor_anterior: '{}',
      valor_nuevo: JSON.stringify({ alcance_tipo: 'OPERACION', alcance_id: row.operacion_id, accion: row.accion, rol_responsable: row.rol_responsable, activo: true }),
      motivo: 'Configuración inicial fase 2H; define responsable de registrar/ejecutar la actuación sin otorgar permisos.' });
  });
  plan.filas_hitos_propuestas.forEach(row => events.push({ evento_id: CONFIG_CONTINUIDAD_F2H_AUDIT_PREFIX_ + 'HITO-' + row.condicion_codigo + '-' + row.alcance_id,
    fecha_hora: now, usuario: actor.email, entidad: 'REGLA_HITO', entidad_id: row.alcance_id + '|' + row.condicion_codigo,
    accion: 'CONFIGURAR_AUTORIZACION_CONTINUIDAD_FASE2H', valor_anterior: '{}',
    valor_nuevo: JSON.stringify({ alcance_tipo: row.alcance_tipo, alcance_id: row.alcance_id, hito_codigo: row.hito_codigo,
      condicion_codigo: row.condicion_codigo, rol_aprobador: row.rol_aprobador, aprobacion_requerida: row.aprobacion_requerida }),
    motivo: 'Aprobación nominativa del jefe inmediato; no realiza la ejecución técnica.' }));
  return events;
}

/** Aplicación separada; agrega reglas faltantes y recupera auditoría de reintentos. */
function aplicarConfiguracionContinuidadFase2HV19() {
  authExigirAdminGlobal_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('El sistema está procesando otra operación.');
  try {
    authExigirAdminGlobal_();
    const ctx = ctxCrearV18_();
    const actor = authPerfilContextoV18_(ctx);
    if (procedimientosV19FlagActivo_(ctx)) throw new Error('PROCEDIMIENTOS_V19_ACTIVO debe permanecer en NO.');
    const plan = configContinuidadF2HPlanificar_(ctx);
    if (!plan.aplicacion_administrativa_segura) throw new Error('No se aplicó la configuración: el resumen detecta errores, conflictos o esquema incompleto.');
    const events = configContinuidadF2HEventos_(plan, actor, new Date());
    const auditCtx = ctxCrearV18_();
    const auditRows = ctxLeerTablaV18_(auditCtx, 'Auditoria');
    const intentPrefix = 'INTENCION:';
    const intents = events.map(event => Object.assign({}, event, { evento_id: CONFIG_CONTINUIDAD_F2H_AUDIT_PREFIX_ + 'INTENT-' + event.evento_id,
      accion: intentPrefix + event.accion, motivo: 'Intención registrada antes de agregar reglas; no confirma por sí sola la aplicación.' }));
    const missingIntents = intents.filter(row => !auditRows.some(audit => String(audit.evento_id) === row.evento_id));
    if (missingIntents.length) {
      try { ctxInsertarFilasV18_(auditCtx, 'Auditoria', missingIntents); }
      catch (_) { throw new Error('No se pudo registrar la intención; no se modificó configuración. Revise Auditoria antes de reintentar.'); }
    }
    try {
      if (plan.responsabilidades_nuevas) ctxInsertarFilasV18_(ctx, 'ReglasResponsables', plan.filas_responsabilidades_propuestas);
      if (plan.hitos_nuevos) ctxInsertarFilasV18_(ctx, 'ReglasHitos', plan.filas_hitos_propuestas);
    } catch (error) {
      throw new Error('La configuración puede haberse escrito parcialmente. No se revirtió; la intención quedó auditada. Ejecute el resumen y reintente solo si no hay conflictos. Detalle: ' + String(error.message || error));
    }
    const verifyCtx = ctxCrearV18_();
    const finalPlan = configContinuidadF2HPlanificar_(verifyCtx);
    if (!finalPlan.aplicacion_administrativa_segura || finalPlan.responsabilidades_nuevas || finalPlan.hitos_nuevos) {
      throw new Error('La verificación posterior no confirmó la matriz completa; revise ReglasResponsables, ReglasHitos y Auditoria.');
    }
    const finalAuditCtx = ctxCrearV18_();
    const finalAudits = ctxLeerTablaV18_(finalAuditCtx, 'Auditoria');
    const allIntents = finalAudits.filter(row => String(row.evento_id || '').startsWith(CONFIG_CONTINUIDAD_F2H_AUDIT_PREFIX_ + 'INTENT-'));
    const completions = allIntents.map(intent => ({ evento_id: String(intent.evento_id).replace(CONFIG_CONTINUIDAD_F2H_AUDIT_PREFIX_ + 'INTENT-', ''),
      fecha_hora: intent.fecha_hora, usuario: intent.usuario, entidad: intent.entidad, entidad_id: intent.entidad_id,
      accion: String(intent.accion || '').replace(/^INTENCION:/, ''), valor_anterior: intent.valor_anterior, valor_nuevo: intent.valor_nuevo,
      motivo: 'Configuración verificada y aplicada; intención vinculada ' + intent.evento_id + '.' }));
    const missingCompletions = completions.filter(event => !finalAudits.some(row => String(row.evento_id) === event.evento_id));
    if (missingCompletions.length) {
      try { ctxInsertarFilasV18_(finalAuditCtx, 'Auditoria', missingCompletions); }
      catch (_) { throw new Error('Las reglas están verificadas; la auditoría final requiere recuperación. Reejecute la misma función.'); }
    }
    return { accion: plan.responsabilidades_nuevas || plan.hitos_nuevos ? 'CONFIGURACION_APLICADA' : (missingIntents.length || missingCompletions.length ? 'AUDITORIA_RECUPERADA' : 'SIN_CAMBIOS'),
      responsabilidades_agregadas: plan.responsabilidades_nuevas, hitos_agregados: plan.hitos_nuevos,
      reglas_responsables_finales: finalPlan.reglas_responsables_actuales,
      reglas_hito_finales: finalPlan.reglas_hito_actuales, motor_activo: finalPlan.motor_activo };
  } finally { lock.releaseLock(); }
}
