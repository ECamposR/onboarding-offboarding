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
    'No se proponen responsables para las acciones nuevas de continuidad o ticket; deben decidirse sin inventar defaults.',
    'Una regla GENERAL también se heredará en futuras operaciones activas; documentar cualquier excepción operativa antes de incorporarla.'
  ];
  const actualOperationIds = operations.filter(row => row.activa === true).map(row => String(row.operacion_id || '')).sort();
  const missingOperations = CONFIG_FASE2C_OPERACIONES_.filter(id => actualOperationIds.filter(actual => actual === id).length !== 1);
  const unexpectedOperations = actualOperationIds.filter(id => !CONFIG_FASE2C_OPERACIONES_.includes(id));
  if (missingOperations.length) errors.push('Operaciones aprobadas ausentes, inactivas o duplicadas: ' + missingOperations.join(', ') + '.');
  if (unexpectedOperations.length) errors.push('La regla GENERAL también alcanzaría operaciones activas fuera de las siete aprobadas: ' + unexpectedOperations.join(', ') + '. Use excepciones revisadas o espere una decisión de alcance.');

  const systemById = new Map(systems.map(row => [String(row.sistema_id || ''), row]));
  CONFIG_FASE2C_SISTEMAS_PROVEEDOR_.forEach(id => {
    const matches = systems.filter(row => String(row.sistema_id || '') === id);
    if (matches.length !== 1 || matches[0].activo !== true || matches[0].administracion !== 'FRANQUICIANTE') {
      errors.push('Sistema obligatorio ausente, duplicado, inactivo o no administrado por franquiciante: ' + id + '.');
    }
  });
  try { bajaProveedorV19ValidarReglas_(rules, operations, profiles, systems); }
  catch (error) { errors.push(String(error.message || error)); }

  const generalRows = rules.filter(row => String(row.alcance_tipo || '').trim().toUpperCase() === 'GENERAL' &&
    !String(row.alcance_id || '').trim() && String(row.proveedor_codigo || '').trim().toUpperCase() === 'ARGENTINA_FRANQUICIANTE');
  let proposal = null;
  if (generalRows.length > 1) errors.push('Existe más de una regla GENERAL para Argentina/franquiciante.');
  else if (generalRows.length === 1) {
    const current = generalRows[0];
    let currentSystems = [];
    try { currentSystems = bajaProveedorV19ParsearSistemas_(current.sistemas_ids_json, 'Regla general existente'); }
    catch (error) { errors.push(String(error.message || error)); }
    const equivalent = current.activo === true && current.aplicable === true &&
      JSON.stringify(currentSystems.slice().sort()) === JSON.stringify(CONFIG_FASE2C_SISTEMAS_PROVEEDOR_.slice().sort());
    if (!equivalent) errors.push('La regla GENERAL existente contradice o no equivale a la aplicabilidad aprobada; no se reemplazará.');
  } else {
    proposal = {
      regla_proveedor_id: '(se genera al aplicar)', alcance_tipo: 'GENERAL', alcance_id: '',
      proveedor_codigo: 'ARGENTINA_FRANQUICIANTE', aplicable: true,
      sistemas_ids_json: JSON.stringify(CONFIG_FASE2C_SISTEMAS_PROVEEDOR_), activo: true,
      comentario: 'Aplicabilidad aprobada para las siete operaciones vigentes; ticket indivisible. No define responsables ni aprobadores.'
    };
  }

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
      const plannedRules = proposal ? rules.concat([Object.assign({}, proposal, { regla_proveedor_id: 'PREVIEW-GENERAL' })]) : rules;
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
    regla_propuesta: proposal,
    efectivas_actuales: currentEffective,
    efectivas_propuestas: plannedEffective,
    cambios_proveedor: proposal ? 1 : 0,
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
    aplicable_sin_conflictos: errors.length === 0 && plannedEffective.length === CONFIG_FASE2C_OPERACIONES_.length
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
    const general = existingRules.find(row => String(row.alcance_tipo || '').trim().toUpperCase() === 'GENERAL' &&
      !String(row.alcance_id || '').trim() && String(row.proveedor_codigo || '').trim().toUpperCase() === 'ARGENTINA_FRANQUICIANTE');
    if (!plan.cambios_proveedor) {
      if (general && String(general.comentario || '').startsWith(CONFIG_FASE2C_MARCADOR_)) {
        const auditId = 'CFG-' + general.regla_proveedor_id;
        const audits = ctxLeerTablaV18_(ctx, 'Auditoria');
        if (!audits.some(row => String(row.evento_id) === auditId)) {
          const actor = authPerfilContextoV18_(ctx);
          const recovery = { evento_id: auditId, fecha_hora: new Date(), usuario: actor.email, entidad: 'REGLA_PROVEEDOR', entidad_id: general.regla_proveedor_id,
            accion: CONFIG_FASE2C_ACCION_AUDITORIA_, valor_anterior: '{}', valor_nuevo: JSON.stringify(general),
            motivo: 'Recuperación idempotente de auditoría tras persistencia confirmada de la configuración.' };
          ctxInsertarFilasV18_(ctx, 'Auditoria', [recovery]);
          return { accion: 'AUDITORIA_RECUPERADA', filas_agregadas: 0, operaciones_verificadas: plan.efectivas_propuestas.length, auditoria: auditId };
        }
      }
      return { accion: 'SIN_CAMBIOS', filas_agregadas: 0, operaciones_verificadas: plan.efectivas_propuestas.length };
    }
    if (general) throw new Error('La regla GENERAL cambió después de la previsualización; no se escribió nada.');
    const actor = authPerfilContextoV18_(ctx);
    const rule = Object.assign({}, plan.regla_propuesta, { regla_proveedor_id: dbNuevoId_(), comentario: CONFIG_FASE2C_MARCADOR_ + ' | ' + plan.regla_propuesta.comentario });
    const previous = {};
    try {
      ctxInsertarFilasV18_(ctx, 'ReglasProveedor', [rule]);
    } catch (error) {
      throw new Error('No se pudo confirmar la escritura de la regla general. Verifique el estado antes de reintentar.');
    }
    const auditId = 'CFG-' + rule.regla_proveedor_id;
    const audit = { evento_id: auditId, fecha_hora: new Date(), usuario: actor.email, entidad: 'REGLA_PROVEEDOR', entidad_id: rule.regla_proveedor_id,
      accion: CONFIG_FASE2C_ACCION_AUDITORIA_, valor_anterior: JSON.stringify(previous), valor_nuevo: JSON.stringify(rule),
      motivo: 'Aplicabilidad general del ticket conjunto para las siete operaciones vigentes; no configura responsables ni aprobadores.' };
    try {
      const audits = ctxLeerTablaV18_(ctx, 'Auditoria');
      if (!audits.some(row => String(row.evento_id) === auditId)) ctxInsertarFilasV18_(ctx, 'Auditoria', [audit]);
    } catch (error) {
      throw new Error('La regla GENERAL quedó persistida; la auditoría está pendiente. Reejecute la misma función para recuperación segura.');
    }

    const verifyCtx = ctxCrearV18_();
    const persisted = ctxLeerTablaV18_(verifyCtx, 'ReglasProveedor');
    const persistedRule = persisted.filter(row => row.regla_proveedor_id === rule.regla_proveedor_id && row.comentario.indexOf(CONFIG_FASE2C_MARCADOR_) === 0);
    const verifyPlan = configFase2CPlanificarProveedor_(verifyCtx);
    if (persistedRule.length !== 1 || verifyPlan.errores.length || verifyPlan.efectivas_propuestas.length !== CONFIG_FASE2C_OPERACIONES_.length) {
      throw new Error('La regla fue escrita, pero la verificación posterior no confirmó el resultado esperado; no reintente con otra configuración sin revisar las hojas.');
    }
    return { accion: 'CONFIGURACION_APLICADA', filas_agregadas: 1, regla_proveedor_id: rule.regla_proveedor_id,
      operaciones_verificadas: verifyPlan.efectivas_propuestas.length, sistemas: CONFIG_FASE2C_SISTEMAS_PROVEEDOR_.slice(),
      auditoria: auditId, motor_activo: procedimientosV19FlagActivo_(verifyCtx) };
  } finally {
    lock.releaseLock();
  }
}
