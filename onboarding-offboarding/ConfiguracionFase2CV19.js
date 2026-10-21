/** Previsualización y aplicación acotada de configuración administrativa V1.9 2C. */

const CONFIG_FASE2C_OPERACIONES_ = Object.freeze(['SV-SS', 'SV-SA', 'SV-SM', 'MX-AGS', 'MX-GPE', 'MX-01', 'MX-02']);
const CONFIG_FASE2C_SISTEMAS_PROVEEDOR_ = Object.freeze(['CORREO', 'PROKEY', 'PROCLOUD', 'ACADEMIA', 'SALESFORCE']);
const CONFIG_FASE2C_MARCADOR_ = 'CONFIG_FASE2C_APLICABILIDAD_PROVEEDOR_V1';
const CONFIG_FASE2C_ACCION_AUDITORIA_ = 'CONFIGURAR_APLICABILIDAD_PROVEEDOR_FASE2C';

function configFase2CPlanificarProveedor_(ctx) {
  const operations = ctxLeerTablaV18_(ctx, 'Operaciones');
  const profiles = ctxLeerTablaV18_(ctx, 'PerfilesProceso');
  const systems = ctxLeerTablaV18_(ctx, 'Sistemas');
  const rules = ctxLeerTablaV18_(ctx, 'ReglasProveedor');
  const responsibilityRules = ctxLeerTablaV18_(ctx, 'ReglasResponsables');
  const milestoneRules = ctxLeerTablaV18_(ctx, 'ReglasHitos');
  const errors = [];
  const warnings = [
    'No se proponen reglas de aprobación de continuidad: el modelo actual no acredita la relación empleado/jefe inmediato.',
    'No se proponen responsables para las acciones nuevas de continuidad o ticket; deben decidirse sin inventar defaults.'
  ];
  const actualOperationIds = operations.filter(row => row.activa === true).map(row => String(row.operacion_id || '')).sort();
  const missingOperations = CONFIG_FASE2C_OPERACIONES_.filter(id => actualOperationIds.filter(actual => actual === id).length !== 1);
  const unexpectedOperations = actualOperationIds.filter(id => !CONFIG_FASE2C_OPERACIONES_.includes(id));
  if (missingOperations.length) errors.push('Operaciones aprobadas ausentes, inactivas o duplicadas: ' + missingOperations.join(', ') + '.');
  if (unexpectedOperations.length) errors.push('Hay operaciones activas fuera del conjunto aprobado para esta aplicación inicial: ' + unexpectedOperations.join(', ') + '. Revise el alcance antes de aplicar.');

  const systemById = new Map(systems.map(row => [String(row.sistema_id || ''), row]));
  CONFIG_FASE2C_SISTEMAS_PROVEEDOR_.forEach(id => {
    const matches = systems.filter(row => String(row.sistema_id || '') === id);
    if (matches.length !== 1 || matches[0].activo !== true || matches[0].administracion !== 'FRANQUICIANTE') {
      errors.push('Sistema obligatorio ausente, duplicado, inactivo o no administrado por franquiciante: ' + id + '.');
    }
  });
  try { bajaProveedorV19ValidarReglas_(rules, operations, profiles, systems); }
  catch (error) { errors.push(String(error.message || error)); }

  const providerRows = rules.filter(row => String(row.proveedor_codigo || '').trim().toUpperCase() === 'ARGENTINA_FRANQUICIANTE');
  if (providerRows.some(row => String(row.alcance_tipo || '').trim().toUpperCase() === 'GENERAL' && row.activo === true && row.aplicable === true)) {
    errors.push('Existe una regla GENERAL activa que habilitaría el procedimiento para operaciones futuras; requiere revisión expresa y no se eliminará.');
  }
  if (providerRows.some(row => String(row.alcance_tipo || '').trim().toUpperCase() === 'PERFIL' && row.activo === true && row.aplicable === true)) {
    errors.push('Existe una regla PERFIL activa que podría habilitar operaciones fuera del conjunto aprobado; requiere revisión expresa y no se eliminará.');
  }

  const proposals = [];
  const existingByOperation = new Map();
  providerRows.filter(row => String(row.alcance_tipo || '').trim().toUpperCase() === 'OPERACION')
    .forEach(row => {
      const id = String(row.alcance_id || '').trim();
      if (!existingByOperation.has(id)) existingByOperation.set(id, []);
      existingByOperation.get(id).push(row);
    });
  CONFIG_FASE2C_OPERACIONES_.forEach(operationId => {
    const rows = existingByOperation.get(operationId) || [];
    if (rows.length > 1) {
      errors.push('Hay reglas OPERACION duplicadas para ' + operationId + '; no se modificará ninguna.');
      return;
    }
    if (rows.length === 1) {
      const current = rows[0];
      let currentSystems = [];
      try { currentSystems = bajaProveedorV19ParsearSistemas_(current.sistemas_ids_json, 'Regla existente ' + operationId); }
      catch (error) { errors.push(String(error.message || error)); }
      const equivalent = current.activo === true && current.aplicable === true &&
        JSON.stringify(currentSystems.slice().sort()) === JSON.stringify(CONFIG_FASE2C_SISTEMAS_PROVEEDOR_.slice().sort());
      if (!equivalent) errors.push('La regla OPERACION existente de ' + operationId + ' contradice la configuración aprobada; no se reemplazará.');
      return;
    }
    proposals.push({
      regla_proveedor_id: '(se genera al aplicar)', alcance_tipo: 'OPERACION', alcance_id: operationId,
      proveedor_codigo: 'ARGENTINA_FRANQUICIANTE', aplicable: true,
      sistemas_ids_json: JSON.stringify(CONFIG_FASE2C_SISTEMAS_PROVEEDOR_), activo: true,
      comentario: 'Aplicabilidad aprobada para esta operación; ticket indivisible. No define responsables ni aprobadores.'
    });
  });

  providerRows.filter(row => ['GENERAL', 'PERFIL'].includes(String(row.alcance_tipo || '').trim().toUpperCase()) && row.activo === true && row.aplicable === true)
    .forEach(row => errors.push('Regla heredable activa detectada (' + String(row.alcance_tipo).toUpperCase() + ' ' + String(row.alcance_id || '') + '); debe revisarse antes de limitar el procedimiento a operaciones explícitas.'));
  providerRows.filter(row => String(row.alcance_tipo || '').trim().toUpperCase() === 'OPERACION' && !CONFIG_FASE2C_OPERACIONES_.includes(String(row.alcance_id || '').trim()))
    .forEach(row => errors.push('Existe regla OPERACION fuera del conjunto aprobado: ' + String(row.alcance_id || '(sin alcance)') + '.'));

  const currentEffective = [];
  const plannedEffective = [];
  CONFIG_FASE2C_OPERACIONES_.forEach(operationId => {
    const matches = operations.filter(row => String(row.operacion_id) === operationId && row.activa === true);
    if (matches.length !== 1) return;
    try {
      const current = bajaProveedorV19ResolverConfiguracionDesdeReglas_(ctx, matches[0], rules);
      currentEffective.push({ operacion_id: operationId, configurada: true, aplicable: current.applies, sistemas: current.systems, origen: current.scope });
    } catch (error) {
      currentEffective.push({ operacion_id: operationId, configurada: false, aplicable: null, sistemas: [], error: String(error.message || error) });
    }
    try {
      const plannedRules = rules.concat(proposals.map((proposal, index) => Object.assign({}, proposal, { regla_proveedor_id: 'PREVIEW-OP-' + index })));
      const config = bajaProveedorV19ResolverConfiguracionDesdeReglas_(ctx, matches[0], plannedRules);
      const correct = config.applies && JSON.stringify(config.systems.slice().sort()) === JSON.stringify(CONFIG_FASE2C_SISTEMAS_PROVEEDOR_.slice().sort());
      if (!correct) errors.push('La configuración efectiva para ' + operationId + ' no coincide con el grupo indivisible aprobado.');
      plannedEffective.push({ operacion_id: operationId, aplicable: config.applies, sistemas: config.systems, origen: config.scope, coincide: correct });
    } catch (error) { errors.push(operationId + ': ' + String(error.message || error)); }
  });

  const continuityConditions = ['CONTINUIDAD_SOLICITADA', 'CAMBIO_CUSTODIO_SOLICITADO', 'LIBERACION_CONTINUIDAD_SOLICITADA'];
  const missingContinuityResponsibilityRules = CONFIG_FASE2C_OPERACIONES_.flatMap(operationId =>
    PROCEDIMIENTOS_V19_ACCIONES_CONTINUIDAD_.filter(action => !configFase2CResponsabilidadLista_(ctx, operationId, action))
      .map(action => ({ operacion_id: operationId, accion: action })));
  const ticketActions = PROCEDIMIENTOS_V19_ACCIONES_PROVEEDOR_ || [];
  const missingTicketResponsibilityRules = CONFIG_FASE2C_OPERACIONES_.flatMap(operationId =>
    ticketActions.filter(action => !configFase2CResponsabilidadLista_(ctx, operationId, action))
      .map(action => ({ operacion_id: operationId, accion: action })));
  const approvalRules = milestoneRules.filter(row => row.activo === true && row.tipo_movimiento === 'OFFBOARDING' && row.hito_codigo === 'CONTINUIDAD_CUENTA' && continuityConditions.includes(row.condicion_codigo));

  return {
    operaciones_activas: actualOperationIds.length,
    operaciones_objetivo: CONFIG_FASE2C_OPERACIONES_.slice(),
    sistemas_obligatorios: CONFIG_FASE2C_SISTEMAS_PROVEEDOR_.map(id => ({ sistema_id: id, encontrado: systemById.has(id) })),
    reglas_proveedor_actuales: rules.length,
    reglas_propuestas: proposals,
    reglas_actuales: providerRows.map(row => ({ regla_proveedor_id: row.regla_proveedor_id, alcance_tipo: row.alcance_tipo, alcance_id: row.alcance_id, proveedor_codigo: row.proveedor_codigo, aplicable: row.aplicable, activo: row.activo })),
    efectivas_actuales: currentEffective,
    efectivas_propuestas: plannedEffective,
    cambios_proveedor: proposals.length,
    reglas_responsables_existentes: responsibilityRules.length,
    reglas_hito_existentes: milestoneRules.length,
    aprobaciones_continuidad_configuradas: approvalRules.length,
    responsabilidades_continuidad_pendientes: missingContinuityResponsibilityRules.length,
    acciones_continuidad_pendientes: [...new Set(missingContinuityResponsibilityRules.map(item => item.accion))],
    responsabilidades_ticket_pendientes: missingTicketResponsibilityRules.length,
    acciones_ticket_pendientes: [...new Set(missingTicketResponsibilityRules.map(item => item.accion))],
    condiciones_continuidad_sin_regla: continuityConditions.filter(condition => !approvalRules.some(row => row.condicion_codigo === condition)),
    errores: [...new Set(errors)],
    advertencias: [...new Set(warnings)],
    aplicable_sin_conflictos: errors.length === 0 && plannedEffective.length === CONFIG_FASE2C_OPERACIONES_.length && proposals.length + Array.from(existingByOperation.keys()).filter(id => CONFIG_FASE2C_OPERACIONES_.includes(id)).length === CONFIG_FASE2C_OPERACIONES_.length
  };
}

function configFase2CResponsabilidadLista_(ctx, operationId, action) {
  try {
    const resolved = procedimientosV19ResolverResponsableContexto_(ctx, operationId, action);
    return resolved.rol !== 'VARIABLE' && resolved.seleccion_manual !== true &&
      resolved.origen !== 'LEGACY_OPERACION' && resolved.origen_rol !== 'LEGACY_OPERACION' && resolved.origen_seleccion_manual !== 'LEGACY_OPERACION';
  } catch (_) { return false; }
}

function previsualizarConfiguracionFase2CV19() {
  authExigirAdminGlobal_();
  const ctx = ctxCrearV18_();
  const plan = configFase2CPlanificarProveedor_(ctx);
  const result = Object.assign({ solo_lectura: true, modelo_activo: procedimientosV19FlagActivo_(ctx),
    jefe_inmediato: { estado: 'BLOQUEADO', causa: 'Personas no almacena jefatura; Movimientos.jefatura_email es un valor seleccionado y validado solo como usuario GERENCIA de la operación, no como relación jerárquica.' },
    cambios_reglas_hito: 0, alcance_aplicable: 'SOLO_APLICABILIDAD_PROVEEDOR',
    aprobacion_jefe_inmediato_lista: false, aplicacion_total_fase2c_permitida: false }, plan);
  Logger.log(JSON.stringify(result));
  return result;
}

function aplicarConfiguracionProveedorFase2CV19() {
  authExigirAdminGlobal_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('El sistema está procesando otra operación.');
  try {
    authExigirAdminGlobal_();
    const ctx = ctxCrearV18_();
    const flag = procedimientosV19FlagActivo_(ctx);
    if (flag) throw new Error('PROCEDIMIENTOS_V19_ACTIVO debe permanecer en NO durante esta configuración.');
    const plan = configFase2CPlanificarProveedor_(ctx);
    if (!plan.aplicable_sin_conflictos) throw new Error('No se aplicó la configuración: la previsualización encontró bloqueos. Revise el diagnóstico.');
    const existingRules = ctxLeerTablaV18_(ctx, 'ReglasProveedor');
    const marked = existingRules.filter(row => String(row.comentario || '').startsWith(CONFIG_FASE2C_MARCADOR_));
    if (!plan.cambios_proveedor) {
      const audits = ctxLeerTablaV18_(ctx, 'Auditoria');
      const missingAudits = marked.filter(rule => !audits.some(row => String(row.evento_id) === 'CFG-' + rule.regla_proveedor_id));
      if (missingAudits.length) {
        const actor = authPerfilContextoV18_(ctx);
        const recovery = missingAudits.map(rule => ({ evento_id: 'CFG-' + rule.regla_proveedor_id, fecha_hora: new Date(), usuario: actor.email, entidad: 'REGLA_PROVEEDOR', entidad_id: rule.regla_proveedor_id,
          accion: CONFIG_FASE2C_ACCION_AUDITORIA_, valor_anterior: '{}', valor_nuevo: JSON.stringify(rule),
          motivo: 'Recuperación idempotente de auditoría tras persistencia confirmada de la configuración por operación.' }));
        ctxInsertarFilasV18_(ctx, 'Auditoria', recovery);
        const verifyCtx = ctxCrearV18_();
        const verifyRules = ctxLeerTablaV18_(verifyCtx, 'ReglasProveedor').filter(row => String(row.comentario || '').startsWith(CONFIG_FASE2C_MARCADOR_));
        const verifyAudits = ctxLeerTablaV18_(verifyCtx, 'Auditoria');
        const verifyPlan = configFase2CPlanificarProveedor_(verifyCtx);
        if (verifyPlan.errores.length || verifyPlan.cambios_proveedor !== 0 || verifyRules.some(rule => !verifyAudits.some(row => String(row.evento_id) === 'CFG-' + rule.regla_proveedor_id))) {
          throw new Error('La auditoría se intentó recuperar, pero la verificación posterior no confirmó todos los registros. Revise las hojas antes de reintentar.');
        }
        return { accion: 'AUDITORIA_RECUPERADA', filas_agregadas: 0, operaciones_verificadas: verifyPlan.efectivas_propuestas.length, auditorias_recuperadas: recovery.length };
      }
      return { accion: 'SIN_CAMBIOS', filas_agregadas: 0, operaciones_verificadas: plan.efectivas_propuestas.length };
    }
    const actor = authPerfilContextoV18_(ctx);
    const rulesToInsert = plan.reglas_propuestas.map(proposal => Object.assign({}, proposal, { regla_proveedor_id: dbNuevoId_(), comentario: CONFIG_FASE2C_MARCADOR_ + ' | ' + proposal.comentario }));
    try {
      ctxInsertarFilasV18_(ctx, 'ReglasProveedor', rulesToInsert);
    } catch (error) {
      throw new Error('No se pudo confirmar la escritura de las reglas por operación. Verifique el estado antes de reintentar.');
    }
    const auditRows = rulesToInsert.map(rule => ({ evento_id: 'CFG-' + rule.regla_proveedor_id, fecha_hora: new Date(), usuario: actor.email, entidad: 'REGLA_PROVEEDOR', entidad_id: rule.regla_proveedor_id,
      accion: CONFIG_FASE2C_ACCION_AUDITORIA_, valor_anterior: '{}', valor_nuevo: JSON.stringify(rule),
      motivo: 'Aplicabilidad explícita del ticket conjunto para la operación ' + rule.alcance_id + '; no configura responsables ni aprobadores.' }));
    try {
      const audits = ctxLeerTablaV18_(ctx, 'Auditoria');
      const persistedProviderRules = ctxLeerTablaV18_(ctx, 'ReglasProveedor');
      const allMarkedRules = persistedProviderRules.filter(row => String(row.comentario || '').startsWith(CONFIG_FASE2C_MARCADOR_));
      const missingAudits = allMarkedRules.filter(rule => !audits.some(row => String(row.evento_id) === 'CFG-' + rule.regla_proveedor_id))
        .map(rule => ({ evento_id: 'CFG-' + rule.regla_proveedor_id, fecha_hora: new Date(), usuario: actor.email, entidad: 'REGLA_PROVEEDOR', entidad_id: rule.regla_proveedor_id,
          accion: CONFIG_FASE2C_ACCION_AUDITORIA_, valor_anterior: '{}', valor_nuevo: JSON.stringify(rule),
          motivo: 'Recuperación o registro idempotente de la aplicabilidad explícita para la operación ' + rule.alcance_id + '.' }));
      if (missingAudits.length) ctxInsertarFilasV18_(ctx, 'Auditoria', missingAudits);
    } catch (error) {
      throw new Error('Las reglas por operación quedaron persistidas; la auditoría está pendiente. Reejecute la misma función para recuperación segura.');
    }

    const verifyCtx = ctxCrearV18_();
    const persisted = ctxLeerTablaV18_(verifyCtx, 'ReglasProveedor');
    const verifyPlan = configFase2CPlanificarProveedor_(verifyCtx);
    const verifyAudits = ctxLeerTablaV18_(verifyCtx, 'Auditoria');
    const expectedMarked = persisted.filter(row => String(row.comentario || '').startsWith(CONFIG_FASE2C_MARCADOR_));
    if (verifyPlan.cambios_proveedor !== 0 || verifyPlan.errores.length || verifyPlan.efectivas_propuestas.length !== CONFIG_FASE2C_OPERACIONES_.length ||
      expectedMarked.some(rule => !verifyAudits.some(row => String(row.evento_id) === 'CFG-' + rule.regla_proveedor_id))) {
      throw new Error('Las reglas fueron escritas, pero la verificación posterior no confirmó el resultado esperado; no reintente con otra configuración sin revisar las hojas.');
    }
    return { accion: 'CONFIGURACION_APLICADA', filas_agregadas: rulesToInsert.length, reglas_proveedor_ids: rulesToInsert.map(rule => rule.regla_proveedor_id),
      reglas_verificadas: CONFIG_FASE2C_OPERACIONES_.length, operaciones_verificadas: verifyPlan.efectivas_propuestas.length, sistemas: CONFIG_FASE2C_SISTEMAS_PROVEEDOR_.slice(),
      auditorias: auditRows.map(row => row.evento_id), motor_activo: procedimientosV19FlagActivo_(verifyCtx) };
  } finally {
    lock.releaseLock();
  }
}
