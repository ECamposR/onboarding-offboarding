/** Seguimiento interno de continuidad por cuenta durante un offboarding V1.9. */

const CONTINUIDAD_V19_ESTADOS_ORIGEN_ = Object.freeze([
  'REPORTADO', 'HABILITADO', 'BAJA_SOLICITADA', 'REVOCADO', 'POR_VERIFICAR'
]);
const CONTINUIDAD_V19_MAX_LOTE_ = 100;
// Read the shared catalog only when the operation runs. Apps Script does not
// guarantee a useful initialization order for file-level const declarations.
function continuidadV19Destinos_() {
  return PROCEDIMIENTOS_V19_DESTINOS_FINALES_;
}

function continuidadV19Fecha_(value, operation) {
  const zone = operation.zona_horaria || Session.getScriptTimeZone();
  const key = calendarioV19FechaClave_(value, zone);
  if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(key)) throw new Error('La fecha de revisión debe ser una fecha válida.');
  return { key, stored: new Date(key + 'T12:00:00Z') };
}

function continuidadV19Movimiento_(ctx, movementId) {
  const id = String(movementId || '').trim();
  if (!id || id.length > 100) throw new Error('Identificador de movimiento inválido.');
  const movement = ctxPorIndiceV18_(ctx, 'Movimientos', 'movimiento_id', id);
  if (!movement) throw new Error('Movimiento inexistente.');
  if (movement.tipo !== 'OFFBOARDING') throw new Error('La continuidad de cuentas solo corresponde a un offboarding.');
  return movement;
}

function continuidadV19ExigirAcceso_(ctx, movement, profile) {
  const allowed = AUTH_ROLES.some(role => authTienePermisoContextoV18_(profile, role, movement.operacion_id, ctx));
  if (!allowed) throw new Error('No tenés acceso a este movimiento.');
}

function continuidadV19ReglaResponsable_(ctx, operationId, action) {
  const actionCode = String(action || '').trim().toUpperCase();
  const resolved = procedimientosV19ResolverResponsableContexto_(ctx, operationId, actionCode);
  const newAction = (PROCEDIMIENTOS_V19_ACCIONES_CONTINUIDAD_ || []).concat(PROCEDIMIENTOS_V19_ACCIONES_PROVEEDOR_ || []).includes(actionCode);
  if (newAction && (resolved.origen === 'LEGACY_OPERACION' || resolved.origen_rol === 'LEGACY_OPERACION' || resolved.origen_seleccion_manual === 'LEGACY_OPERACION')) {
    throw new Error('La acción nueva ' + action + ' requiere una regla explícita por alcance; no se usa fallback legacy.');
  }
  const sourceAction = resolved.accion_base && resolved.accion_base !== actionCode ? resolved.accion_base : '';
  return Object.assign({}, resolved, sourceAction ? { accion_legacy_equivalente: sourceAction } : {});
}

function continuidadV19ResolverResponsable_(ctx, movement, action, profile) {
  const resolved = continuidadV19ReglaResponsable_(ctx, movement.operacion_id, action);
  const legacyAction = resolved.accion_legacy_equivalente || '';
  if (legacyAction && (resolved.rol === 'VARIABLE' || resolved.seleccion_manual === true)) {
    throw new Error('La acción ' + action + ' depende de una selección manual de responsable que no está vinculada a una identidad estable en este movimiento; no se puede autorizar por rol únicamente.');
  }
  if (legacyAction && !['RRHH', 'IT', 'GERENCIA'].includes(resolved.rol)) {
    throw new Error('La correspondencia de ' + action + ' no resolvió un responsable operativo válido.');
  }
  if (resolved.rol === 'VARIABLE') throw new Error('La acción ' + action + ' requiere una regla con responsable explícito; selección VARIABLE no es válida para esta operación.');
  if (!authTienePermisoContextoV18_(profile, resolved.rol, movement.operacion_id, ctx)) {
    throw new Error('No tenés permisos para la acción ' + action + ' en esta operación.');
  }
  return resolved;
}

function continuidadV19ResolverHito_(ctx, movement, condition, systemId, rulesOverride) {
  const operation = ctxPorIndiceV18_(ctx, 'Operaciones', 'operacion_id', movement.operacion_id);
  if (!operation || operation.activa !== true) throw new Error('La operación del movimiento no está activa.');
  if (operation.perfil_proceso_id && !ctxLeerTablaV18_(ctx, 'PerfilesProceso').some(profile => profile.perfil_proceso_id === operation.perfil_proceso_id && profile.activo === true)) {
    throw new Error('El perfil de proceso de la operación no existe o está inactivo.');
  }
  const rows = (rulesOverride || ctxLeerTablaV18_(ctx, 'ReglasHitos')).filter(row =>
    row.activo === true && String(row.tipo_movimiento || '').trim().toUpperCase() === 'OFFBOARDING' &&
    String(row.hito_codigo || '').trim() === 'CONTINUIDAD_CUENTA' && String(row.condicion_codigo || '').trim() === condition
  );
  const scopes = [
    { tipo: 'OPERACION', id: String(movement.operacion_id) },
    { tipo: 'PERFIL', id: String(operation.perfil_proceso_id || '') },
    { tipo: 'GENERAL', id: '' }
  ].filter(scope => scope.tipo !== 'PERFIL' || scope.id);
  for (const scope of scopes) {
    const inScope = rows.filter(row => String(row.alcance_tipo || '').trim().toUpperCase() === scope.tipo && String(row.alcance_id || '').trim() === scope.id);
    const applicable = systemId
      ? inScope.filter(row => String(row.sistema_id || '').trim() === String(systemId).trim())
      : inScope.filter(row => !String(row.sistema_id || '').trim());
    const generic = systemId ? inScope.filter(row => !String(row.sistema_id || '').trim()) : [];
    const matching = applicable.length ? applicable : generic;
    if (matching.length > 1) throw new Error('Configuración ambigua de autorización para ' + condition + ' en alcance ' + scope.tipo + (systemId ? ' y sistema ' + systemId : '') + '.');
    if (!matching.length) continue;
    const rule = matching[0];
    if (typeof rule.aprobacion_requerida !== 'boolean' || !(AUTH_ROLES.includes(rule.rol_aprobador) || rule.rol_aprobador === 'JEFE_INMEDIATO')) throw new Error('La regla de autorización de ' + condition + ' está incompleta.');
    return { approvalRequired: rule.aprobacion_requerida, role: rule.rol_aprobador, ruleId: rule.regla_hito_id, scope: scope.tipo, scopeId: scope.id, systemId: String(rule.sistema_id || '') };
  }
  throw new Error('Falta configurar el hito CONTINUIDAD_CUENTA / ' + condition + ' para ' + movement.operacion_id + '.');
}

function continuidadV19ExigirAutorizador_(ctx, profile, movement, record) {
  const role = String(record.rol_aprobador || '');
  if (role === 'JEFE_INMEDIATO') {
    const expectedId = String(record.aprobador_esperado_usuario_id || '');
    if (!expectedId || !profile.usuario_id || profile.usuario_id !== expectedId) {
      throw new Error('La decisión corresponde únicamente al jefe inmediato verificado para este movimiento.');
    }
    const assignedId = String(movement.jefatura_autorizador_actual_usuario_id || movement.jefe_inmediato_usuario_id_snapshot || '');
    if (!assignedId || expectedId !== assignedId || !['VERIFICADA', 'REASIGNADA'].includes(String(movement.jefatura_verificacion_estado || ''))) {
      throw new Error('La identidad esperada de la aprobación no coincide con la autoridad registrada en el movimiento. RR. HH. debe revisar la asignación.');
    }
    if (jefaturaV19DiscrepanciaMovimiento_(ctx, movement).discrepancia) {
      throw new Error('La jefatura actual difiere de la autoridad asignada a este movimiento. RR. HH. debe revisar y confirmar la reasignación antes de aprobar.');
    }
    const expected = jefaturaV19UsuarioPorId_(ctx, expectedId);
    if (!expected || expected.activo !== true) {
      throw new Error('La identidad esperada del jefe inmediato ya no está habilitada.');
    }
    if (!profile.permisos.some(permission => permission.operacion_id === '*' || permission.operacion_id === movement.operacion_id)) {
      throw new Error('El jefe inmediato ya no tiene permisos con alcance en la operación de este movimiento.');
    }
    return;
  }
  if (!AUTH_ROLES.includes(role) || !authTienePermisoContextoV18_(profile, role, movement.operacion_id, ctx)) {
    throw new Error('No tenés autorización para resolver esta solicitud de continuidad.');
  }
}

function continuidadV19AprobadorEsperado_(ctx, movement, rule) {
  if (!rule.approvalRequired || rule.role !== 'JEFE_INMEDIATO') return { usuarioId: '', email: '' };
  const assignedId = String(movement.jefatura_autorizador_actual_usuario_id || movement.jefe_inmediato_usuario_id_snapshot || '');
  if (!assignedId || !['VERIFICADA', 'REASIGNADA'].includes(String(movement.jefatura_verificacion_estado || ''))) {
    throw new Error('La aprobación por jefe inmediato está bloqueada: el movimiento no tiene una jefatura nominativa verificada.');
  }
  const discrepancy = jefaturaV19DiscrepanciaMovimiento_(ctx, movement);
  if (discrepancy.discrepancia) throw new Error('La jefatura cambió; RR. HH. debe previsualizar y confirmar la reasignación antes de crear una aprobación pendiente.');
  const user = jefaturaV19UsuarioPorId_(ctx, assignedId);
  if (!user || user.activo !== true) throw new Error('El jefe inmediato asignado no es una cuenta activa de la aplicación.');
  const managerProfile = authConstruirPerfilContextoV18_(ctx, user.email);
  if (!managerProfile.usuario_id || managerProfile.usuario_id !== assignedId || !managerProfile.permisos.some(permission => permission.operacion_id === '*' || permission.operacion_id === movement.operacion_id)) {
    throw new Error('El jefe inmediato no tiene una identidad habilitada con alcance suficiente en la operación.');
  }
  return { usuarioId: assignedId, email: authNormalizarEmail_(user.email) };
}

function continuidadV19EjecutarMutacion_(movementId, action, callback) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('El sistema está procesando otra operación.');
  try {
    const ctx = ctxCrearV18_();
    const profile = authPerfilContextoV18_(ctx);
    const movement = continuidadV19Movimiento_(ctx, movementId);
    continuidadV19ExigirAcceso_(ctx, movement, profile);
    if (movEstadoTerminalV18_(movement.estado)) throw new Error('No se puede modificar continuidad de un movimiento cerrado.');
    if (movement.estado !== 'EN_BAJA') throw new Error('El offboarding no está en un estado operativo reconocido para continuidad.');
    if (!procedimientosV19FlagActivo_(ctx)) throw new Error('La continuidad V1.9 todavía no está habilitada; no se realizaron cambios.');
    if (action) continuidadV19ResolverResponsable_(ctx, movement, action, profile);
    return callback(ctx, movement, profile, new Date());
  } finally {
    lock.releaseLock();
  }
}

function continuidadV19AccesoOrigen_(ctx, movement, accessId) {
  const id = String(accessId || '').trim();
  if (!id) throw new Error('acceso_id es obligatorio.');
  const matches = ctxLeerTablaV18_(ctx, 'Accesos').filter(row => String(row.acceso_id) === id);
  if (matches.length !== 1) throw new Error(matches.length ? 'El acceso tiene identificadores duplicados.' : 'El recurso de acceso no existe.');
  const access = matches[0];
  if (String(access.persona_id) !== String(movement.persona_id)) throw new Error('El acceso no pertenece a la persona del offboarding.');
  if (!CONTINUIDAD_V19_ESTADOS_ORIGEN_.includes(String(access.estado || ''))) throw new Error('El acceso tiene un estado desconocido; no se puede continuar con seguridad.');
  const system = ctxPorIndiceV18_(ctx, 'Sistemas', 'sistema_id', access.sistema_id);
  if (!system) throw new Error('El sistema asociado al acceso no existe.');
  return { access, system };
}

function continuidadV19Filas_(ctx, movementId) {
  const rows = ctxFilasPorIndiceV18_(ctx, 'ContinuidadAccesos', 'movimiento_baja_id', movementId);
  const byAccess = new Map();
  rows.forEach(record => {
    const id = String(record.data.acceso_id || '');
    if (byAccess.has(id)) throw new Error('Hay seguimiento duplicado para el mismo acceso y movimiento.');
    byAccess.set(id, record);
  });
  return byAccess;
}

function continuidadV19Base_(movement, source, profile, now) {
  return {
    continuidad_id: dbNuevoId_(), movimiento_baja_id: movement.movimiento_id,
    acceso_id: source.access.acceso_id, persona_id: movement.persona_id,
    operacion_id: movement.operacion_id, sistema_id: source.access.sistema_id,
    estado_acceso_origen: source.access.estado,
    movimiento_alta_origen_id: source.access.movimiento_alta_id || '',
    estado_aseguramiento: 'PENDIENTE', actuacion_seguridad: '', asegurado_por: '', asegurado_at: '',
    estado_continuidad: 'NO_SOLICITADA', autorizacion_requerida: '', rol_aprobador: '', regla_hito_id: '', alcance_regla_tipo: '', alcance_regla_id: '',
    estado_autorizacion: '', aprobador_esperado_usuario_id: '', aprobador_esperado_email: '',
    solicitud_tipo: '', custodio_email: '', custodio_propuesto_email: '',
    justificacion: '', proxima_revision: '', proxima_revision_propuesta: '', solicitada_por: '',
    solicitada_at: '', decidida_por: '', decidida_at: '', motivo_decision: '', liberada_por: '',
    liberada_at: '', destino_final: '', destino_final_propuesto: '', destino_final_estado: '',
    creado_por: profile.email, creado_at: now, actualizado_por: profile.email,
    actualizado_at: now, ultima_accion: '', ultimo_estado_anterior: '', ultima_auditoria_id: '',
    ultima_auditoria_accion: '', ultima_auditoria_anterior_json: '',
    ultima_auditoria_nuevo_json: '', ultima_auditoria_motivo: ''
  };
}

function continuidadV19Vista_(movement, row, source, system) {
  return {
    continuidad_id: row ? row.continuidad_id : '',
    movimiento_baja_id: movement.movimiento_id,
    acceso_id: source.access.acceso_id,
    sistema_id: source.access.sistema_id,
    sistema: system.nombre || '',
    estado_acceso_origen: row ? row.estado_acceso_origen : source.access.estado,
    estado_actual_acceso: source.access.estado,
    estado_aseguramiento: row ? row.estado_aseguramiento : 'PENDIENTE',
    actuacion_seguridad: row ? row.actuacion_seguridad : '',
    estado_continuidad: row ? row.estado_continuidad : 'NO_SOLICITADA',
    autorizacion_requerida: row ? row.autorizacion_requerida : '',
    estado_autorizacion: row ? row.estado_autorizacion : '',
    regla_hito_id: row ? row.regla_hito_id : '',
    alcance_regla_tipo: row ? row.alcance_regla_tipo : '',
    alcance_regla_id: row ? row.alcance_regla_id : '',
    solicitud_tipo: row ? row.solicitud_tipo : '',
    custodio_email: row ? row.custodio_email : '',
    custodio_propuesto_email: row ? row.custodio_propuesto_email : '',
    justificacion: row ? row.justificacion : '',
    proxima_revision: row ? row.proxima_revision : '',
    proxima_revision_propuesta: row ? row.proxima_revision_propuesta : '',
    destino_final: row ? row.destino_final : '',
    destino_final_propuesto: row ? row.destino_final_propuesto : '',
    destino_final_estado: row ? row.destino_final_estado : ''
  };
}

/** Consulta interna: devuelve una fila por acceso_id; nunca agrupa por sistema ni escribe. */
function continuidadV19ListarRecursos_(ctx, movementId) {
  const movement = continuidadV19Movimiento_(ctx, movementId);
  const profile = authPerfilContextoV18_(ctx);
  continuidadV19ExigirAcceso_(ctx, movement, profile);
  const tracked = continuidadV19Filas_(ctx, movement.movimiento_id);
  return ctxLeerTablaV18_(ctx, 'Accesos')
    .filter(access => String(access.persona_id) === String(movement.persona_id))
    .map(access => {
      if (!access.acceso_id) throw new Error('Acceso vinculado sin identificador válido.');
      const id = String(access.acceso_id);
      const source = continuidadV19AccesoOrigen_(ctx, movement, id);
      const record = tracked.get(id);
      return continuidadV19Vista_(movement, record && record.data, source, source.system);
    });
}

// The public diagnostic intentionally reports counts and configuration only.
function diagnosticarContinuidadAccesosV19() {
  authExigirAdminGlobal_();
  const ctx = ctxCrearV18_();
  const errors = [];
  const warnings = [];
  let movements = [], operations = [], profiles = [], responsibilities = [], milestones = [], ledger = [];
  let schemaAvailable = true;
  try {
    ctxCabecerasV18_(ctx, 'ContinuidadAccesos');
    movements = ctxLeerTablaV18_(ctx, 'Movimientos');
    operations = ctxLeerTablaV18_(ctx, 'Operaciones');
    profiles = ctxLeerTablaV18_(ctx, 'PerfilesProceso');
    responsibilities = ctxLeerTablaV18_(ctx, 'ReglasResponsables');
    milestones = ctxLeerTablaV18_(ctx, 'ReglasHitos');
    ledger = ctxLeerTablaV18_(ctx, 'ContinuidadAccesos');
    const seen = new Set();
    const continuityIds = new Set();
    const movementById = new Map(movements.map(row => [String(row.movimiento_id), row]));
    const accessRows = ctxLeerTablaV18_(ctx, 'Accesos');
    const accessById = new Map();
    accessRows.forEach(row => {
      const id = String(row.acceso_id || '');
      if (!accessById.has(id)) accessById.set(id, []);
      accessById.get(id).push(row);
    });
    ledger.forEach(row => {
      const key = String(row.movimiento_baja_id || '') + '|' + String(row.acceso_id || '');
      if (!row.continuidad_id || !row.movimiento_baja_id || !row.acceso_id || seen.has(key) || continuityIds.has(String(row.continuidad_id))) errors.push('Registro de continuidad incompleto o duplicado.');
      seen.add(key);
      continuityIds.add(String(row.continuidad_id || ''));
      const movement = movementById.get(String(row.movimiento_baja_id));
      const sourceRows = accessById.get(String(row.acceso_id)) || [];
      if (!movement || movement.tipo !== 'OFFBOARDING' || movement.persona_id !== row.persona_id || movement.operacion_id !== row.operacion_id || sourceRows.length !== 1 || sourceRows[0].persona_id !== row.persona_id || sourceRows[0].sistema_id !== row.sistema_id) {
        errors.push('Registro de continuidad con referencias huérfanas o contradictorias.');
      }
    });
    procedimientosV19ValidarResponsabilidades_(responsibilities, operations, profiles);
    procedimientosV19ValidarReglas_({ operaciones: operations, perfiles: profiles, ajustes: ctxLeerTablaV18_(ctx, 'AjustesPlantillas'), hitos: milestones, reglas_responsables: responsibilities, sistemas: ctxLeerTablaV18_(ctx, 'Sistemas') });
  } catch (error) {
    const message = String(error && error.message || error);
    if (/ContinuidadAccesos|No existe la tabla/.test(message)) schemaAvailable = false;
    errors.push(message);
  }
  const flag = (() => { try { return procedimientosV19FlagActivo_(ctx); } catch (error) { errors.push(String(error.message || error)); return false; } })();
  const configuredActions = new Set(responsibilities.filter(row => row.activo === true).map(row => String(row.accion || '').trim()));
  const missingActions = PROCEDIMIENTOS_V19_ACCIONES_CONTINUIDAD_.filter(action => !configuredActions.has(action));
  if (missingActions.length) warnings.push('No hay responsables explícitos para acciones de continuidad: ' + missingActions.join(', ') + '.');
  if (operations.length && profiles.length) {
    let unresolvedResponsible = 0;
    operations.filter(operation => operation.activa === true).forEach(operation => PROCEDIMIENTOS_V19_ACCIONES_CONTINUIDAD_.forEach(action => {
      try {
        const resolved = procedimientosV19ResolverResponsable_({ operaciones, perfiles, reglas_responsables: responsibilities }, operation.operacion_id, action);
        if (resolved.origen === 'LEGACY_OPERACION' || resolved.origen_rol === 'LEGACY_OPERACION' || resolved.origen_seleccion_manual === 'LEGACY_OPERACION') unresolvedResponsible++;
      } catch (_) { unresolvedResponsible++; }
    }));
    if (unresolvedResponsible) warnings.push('Faltan responsables explícitos o completos para ' + unresolvedResponsible + ' combinaciones operación/acción.');
    let unresolvedMilestones = 0;
    const requiredConditions = ['CONTINUIDAD_SOLICITADA', 'CAMBIO_CUSTODIO_SOLICITADO', 'LIBERACION_CONTINUIDAD_SOLICITADA'];
    operations.filter(operation => operation.activa === true).forEach(operation => requiredConditions.forEach(condition => {
      const scopes = [
        { tipo: 'OPERACION', id: String(operation.operacion_id) },
        { tipo: 'PERFIL', id: String(operation.perfil_proceso_id || '') },
        { tipo: 'GENERAL', id: '' }
      ].filter(scope => scope.tipo !== 'PERFIL' || scope.id);
      const applicable = milestones.filter(rule => rule.activo === true && rule.tipo_movimiento === 'OFFBOARDING' && rule.hito_codigo === 'CONTINUIDAD_CUENTA' && rule.condicion_codigo === condition);
      const countByScope = scopes.map(scope => applicable.filter(rule => String(rule.alcance_tipo).toUpperCase() === scope.tipo && String(rule.alcance_id || '') === scope.id).length);
      if (countByScope.some(count => count > 1)) errors.push('ReglasHitos contiene autorizaciones ambiguas para ' + operation.operacion_id + ' / ' + condition + '.');
      if (!countByScope.some(count => count === 1)) unresolvedMilestones++;
    }));
    if (unresolvedMilestones) warnings.push('No hay regla de autorización aplicable para ' + unresolvedMilestones + ' combinaciones operación/hito.');
  }
  if (!flag) warnings.push('El motor de procedimientos está desactivado; las operaciones de continuidad permanecen inactivas.');
  const result = { solo_lectura: true, modelo_activo: flag, schema_disponible: schemaAvailable, perfiles: profiles.length, operaciones: operations.length,
    movimientos_offboarding: movements.filter(row => row.tipo === 'OFFBOARDING').length,
    reglas_responsables: responsibilities.length, acciones_continuidad_configuradas: PROCEDIMIENTOS_V19_ACCIONES_CONTINUIDAD_.filter(action => configuredActions.has(action)).length,
    reglas_hito_continuidad: milestones.filter(row => row.hito_codigo === 'CONTINUIDAD_CUENTA').length,
    registros_continuidad: ledger.length, errores: [...new Set(errors)], advertencias: warnings };
  Logger.log(JSON.stringify(result));
  return result;
}

function continuidadV19ActorValido_(ctx, movement, profile, action) {
  continuidadV19ResolverResponsable_(ctx, movement, action, profile);
}

function continuidadV19AuditoriaPendiente_(row) {
  if (!row.ultima_auditoria_id) return null;
  return {
    evento_id: row.ultima_auditoria_id,
    fecha_hora: row.actualizado_at,
    usuario: row.actualizado_por,
    entidad: 'CONTINUIDAD_ACCESO',
    entidad_id: row.continuidad_id,
    accion: row.ultima_auditoria_accion,
    valor_anterior: row.ultima_auditoria_anterior_json || '',
    valor_nuevo: row.ultima_auditoria_nuevo_json || '',
    motivo: row.ultima_auditoria_motivo || ''
  };
}

function continuidadV19RecuperarAuditoriasPendientes_(ctx) {
  const rows = ctxLeerTablaV18_(ctx, 'ContinuidadAccesos');
  const marked = rows.filter(row => row.ultima_auditoria_id);
  if (!marked.length) return;
  const audits = ctxLeerTablaV18_(ctx, 'Auditoria');
  const ids = new Set(audits.map(row => String(row.evento_id || '')));
  const missing = marked.filter(row => !ids.has(String(row.ultima_auditoria_id))).map(continuidadV19AuditoriaPendiente_);
  if (missing.length) ctxInsertarFilasV18_(ctx, 'Auditoria', missing);
}

function continuidadV19Snapshot_(row) {
  return {
    estado_aseguramiento: row.estado_aseguramiento,
    actuacion_seguridad: row.actuacion_seguridad,
    asegurado_por: row.asegurado_por,
    asegurado_at: row.asegurado_at,
    estado_continuidad: row.estado_continuidad,
    autorizacion_requerida: row.autorizacion_requerida,
    rol_aprobador: row.rol_aprobador,
    regla_hito_id: row.regla_hito_id,
    alcance_regla_tipo: row.alcance_regla_tipo,
    alcance_regla_id: row.alcance_regla_id,
    estado_autorizacion: row.estado_autorizacion,
    aprobador_esperado_usuario_id: row.aprobador_esperado_usuario_id || '',
    aprobador_esperado_email: row.aprobador_esperado_email || '',
    solicitud_tipo: row.solicitud_tipo,
    custodio_email: row.custodio_email,
    custodio_propuesto_email: row.custodio_propuesto_email,
    justificacion: row.justificacion,
    proxima_revision: row.proxima_revision,
    proxima_revision_propuesta: row.proxima_revision_propuesta,
    solicitada_por: row.solicitada_por,
    solicitada_at: row.solicitada_at,
    decidida_por: row.decidida_por,
    decidida_at: row.decidida_at,
    motivo_decision: row.motivo_decision,
    destino_final: row.destino_final,
    destino_final_propuesto: row.destino_final_propuesto,
    destino_final_estado: row.destino_final_estado,
    liberada_por: row.liberada_por,
    liberada_at: row.liberada_at
  };
}

function continuidadV19Guardar_(ctx, profile, now, changes) {
  if (!changes.length) return { cambios: 0 };
  const headers = ctxCabecerasV18_(ctx, 'ContinuidadAccesos');
  const updates = [];
  const additions = [];
  const auditEvents = [];
  changes.forEach(change => {
    const previous = change.record ? change.record.data : null;
    const next = Object.assign({}, previous || change.base, change.next);
    const before = previous ? continuidadV19Snapshot_(previous) : {};
    const after = continuidadV19Snapshot_(next);
    if (previous && JSON.stringify(before) === JSON.stringify(after)) return;
    const auditId = dbNuevoId_();
    const actionCode = change.action;
    const reason = String(change.auditReason || '').slice(0, 500);
    next.actualizado_por = profile.email;
    next.actualizado_at = now;
    next.ultima_accion = actionCode;
    next.ultimo_estado_anterior = previous ? String(previous.estado_continuidad || 'NO_SOLICITADA') : 'NO_REGISTRADO';
    next.ultima_auditoria_id = auditId;
    next.ultima_auditoria_accion = actionCode;
    next.ultima_auditoria_anterior_json = JSON.stringify(before);
    next.ultima_auditoria_nuevo_json = JSON.stringify(after);
    next.ultima_auditoria_motivo = reason;
    if (change.record) updates.push({ rowNumber: change.record.rowNumber, data: next });
    else additions.push(next);
    auditEvents.push({ evento_id: auditId, fecha_hora: now, usuario: profile.email, entidad: 'CONTINUIDAD_ACCESO', entidad_id: next.continuidad_id,
      accion: actionCode, valor_anterior: JSON.stringify(before), valor_nuevo: JSON.stringify(after), motivo: reason });
  });
  updates.sort((a, b) => a.rowNumber - b.rowNumber);
  let i = 0;
  while (i < updates.length) {
    let j = i + 1;
    while (j < updates.length && updates[j].rowNumber === updates[j - 1].rowNumber + 1) j++;
    ctxEscribirRangoV18_(ctx, 'ContinuidadAccesos', updates[i].rowNumber, 1, updates.slice(i, j).map(item => headers.map(header => item.data[header] == null ? '' : item.data[header])));
    i = j;
  }
  if (additions.length) ctxInsertarFilasV18_(ctx, 'ContinuidadAccesos', additions);
  if (auditEvents.length) {
    try { ctxInsertarFilasV18_(ctx, 'Auditoria', auditEvents); }
    catch (error) { throw new Error('La continuidad quedó persistida, pero su auditoría requiere recuperación. Reintente la misma operación; no la repita con datos distintos.'); }
  }
  return { cambios: auditEvents.length, registros: additions.length };
}

function continuidadV19ObtenerOBase_(ctx, movement, accessId, profile, now, tracked) {
  const source = continuidadV19AccesoOrigen_(ctx, movement, accessId);
  const record = tracked.get(String(accessId)) || null;
  return { source, record, base: record ? record.data : continuidadV19Base_(movement, source, profile, now) };
}

function continuidadV19EmailCustodio_(ctx, email, operationId) {
  const normalized = authNormalizarEmail_(String(email || ''));
  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new Error('El custodio debe ser un usuario activo de la aplicación.');
  const userProfile = authConstruirPerfilContextoV18_(ctx, normalized);
  if (!userProfile.permisos.some(permission => permission.operacion_id === '*' || permission.operacion_id === operationId || (permission.rol === 'ADMIN' && permission.operacion_id === '*'))) {
    throw new Error('El custodio no tiene alcance sobre la operación del offboarding.');
  }
  return normalized;
}

function continuidadV19Lista_(values, label, allowEmpty) {
  if (!Array.isArray(values) || values.length > CONTINUIDAD_V19_MAX_LOTE_) throw new Error(label + ' debe contener una lista de hasta ' + CONTINUIDAD_V19_MAX_LOTE_ + ' cuentas.');
  const ids = values.map(value => String(value && (value.acceso_id || value) || '').trim());
  if (!ids.length && !allowEmpty) throw new Error(label + ' no puede estar vacía.');
  if (ids.some(id => !id) || new Set(ids).size !== ids.length) throw new Error(label + ' contiene identificadores vacíos o duplicados.');
  return ids;
}

function continuidadV19EstadoResultante_(row) {
  if (row.estado_continuidad !== 'SOLICITADA') return row.estado_continuidad;
  const authorizationReady = row.estado_autorizacion === 'NO_REQUERIDA' || row.estado_autorizacion === 'AUTORIZADA';
  return row.estado_aseguramiento === 'ASEGURADO' && authorizationReady ? 'EN_CONTINUIDAD' : 'SOLICITADA';
}

function continuidadV19ValidarEvidenciaTecnica_(value, label) {
  const evidence = String(value || '').trim();
  if (!evidence || evidence.length > 500) throw new Error(label + ' requiere una referencia o descripción de evidencia de hasta 500 caracteres. No incluyas contraseñas, tokens ni secretos.');
  return evidence;
}

function continuidadV19AsegurarAcceso_(movementId, accessId, actuation, evidence) {
  return continuidadV19EjecutarMutacion_(movementId, 'ASEGURAR_ACCESO_PERSONAL', (ctx, movement, profile, now) => {
    const value = String(actuation || '').trim().toUpperCase();
    if (!PROCEDIMIENTOS_V19_ACTUACIONES_SEGURIDAD_.includes(value)) throw new Error('La actuación de seguridad indicada no está admitida.');
    const evidenceText = continuidadV19ValidarEvidenciaTecnica_(evidence, 'Asegurar el acceso personal');
    const tracked = continuidadV19Filas_(ctx, movement.movimiento_id);
    const item = continuidadV19ObtenerOBase_(ctx, movement, accessId, profile, now, tracked);
    if (item.record && item.record.data.estado_aseguramiento === 'ASEGURADO' && item.record.data.actuacion_seguridad === value &&
        item.record.data.ultima_auditoria_motivo === evidenceText) {
      continuidadV19RecuperarAuditoriasPendientes_(ctx);
      return { cambios: 0 };
    }
    const next = Object.assign({}, item.base, { estado_aseguramiento: 'ASEGURADO', actuacion_seguridad: value, asegurado_por: profile.email, asegurado_at: now });
    next.estado_continuidad = continuidadV19EstadoResultante_(next);
    continuidadV19RecuperarAuditoriasPendientes_(ctx);
    return continuidadV19Guardar_(ctx, profile, now, [{ record: item.record, base: item.base, next, action: 'ASEGURAR_ACCESO_PERSONAL', auditReason: evidenceText }]);
  });
}

function continuidadV19SolicitarLote_(movementId, requests) {
  return continuidadV19EjecutarMutacion_(movementId, 'SOLICITAR_CONTINUIDAD_ACCESO', (ctx, movement, profile, now) => {
    const entries = Array.isArray(requests) ? requests : [];
    const ids = continuidadV19Lista_(entries.map(entry => entry && entry.acceso_id), 'La solicitud', false);
    const tracked = continuidadV19Filas_(ctx, movement.movimiento_id);
    const today = calendarioV19HoyOperacion_(ctx, movement.operacion_id, now);
    const changes = entries.map((entry, index) => {
      const item = continuidadV19ObtenerOBase_(ctx, movement, ids[index], profile, now, tracked);
      if (!['HABILITADO', 'BAJA_SOLICITADA'].includes(item.source.access.estado)) {
        throw new Error('Solo se puede solicitar continuidad para una cuenta habilitada o con baja externa solicitada; resuelva primero su estado real.');
      }
      const email = continuidadV19EmailCustodio_(ctx, entry.custodio_email, movement.operacion_id);
      const justification = String(entry.justificacion || '').trim();
      if (!justification || justification.length > 1000) throw new Error('Cada cuenta requiere una justificación de hasta 1000 caracteres.');
      const review = continuidadV19Fecha_(entry.proxima_revision, ctxPorIndiceV18_(ctx, 'Operaciones', 'operacion_id', movement.operacion_id));
      if (review.key < today) throw new Error('La fecha de próxima revisión no puede estar en el pasado de la operación.');
      const existing = item.record && item.record.data;
      if (existing && existing.estado_continuidad === 'LIBERADA') throw new Error('Una continuidad liberada no se puede volver a solicitar en el mismo movimiento.');
      if (existing && existing.estado_continuidad === 'EN_CONTINUIDAD') {
        if (existing.custodio_email === email && existing.justificacion === justification && calendarioV19FechaClave_(existing.proxima_revision, 'UTC') === review.key) return { record: item.record, base: item.base, next: item.base, action: 'SOLICITAR_CONTINUIDAD_ACCESO' };
        throw new Error('La cuenta ya está bajo continuidad; use la acción de revisión o cambio de custodio.');
      }
      if (existing && existing.estado_continuidad === 'SOLICITADA' && existing.solicitud_tipo === 'CONSERVACION' &&
          existing.custodio_email === email && existing.justificacion === justification && calendarioV19FechaClave_(existing.proxima_revision, 'UTC') === review.key) {
        return { record: item.record, base: item.base, next: item.base, action: 'SOLICITAR_CONTINUIDAD_ACCESO' };
      }
      const rule = continuidadV19ResolverHito_(ctx, movement, 'CONTINUIDAD_SOLICITADA', item.source.access.sistema_id);
      const expectedApprover = continuidadV19AprobadorEsperado_(ctx, movement, rule);
      const next = Object.assign({}, item.base, {
        estado_continuidad: 'SOLICITADA', autorizacion_requerida: rule.approvalRequired, rol_aprobador: rule.role,
        regla_hito_id: rule.ruleId, alcance_regla_tipo: rule.scope, alcance_regla_id: rule.scopeId,
        estado_autorizacion: rule.approvalRequired ? 'PENDIENTE' : 'NO_REQUERIDA',
        aprobador_esperado_usuario_id: expectedApprover.usuarioId, aprobador_esperado_email: expectedApprover.email, solicitud_tipo: 'CONSERVACION',
        custodio_email: email, custodio_propuesto_email: '', justificacion: justification,
        proxima_revision: review.stored, proxima_revision_propuesta: '', solicitada_por: profile.email,
        solicitada_at: now, decidida_por: '', decidida_at: '', motivo_decision: '', destino_final: '', destino_final_propuesto: '', destino_final_estado: ''
      });
      next.estado_continuidad = continuidadV19EstadoResultante_(next);
      return { record: item.record, base: item.base, next, action: 'SOLICITAR_CONTINUIDAD_ACCESO', auditReason: 'Solicitud individual de continuidad.' };
    });
    continuidadV19RecuperarAuditoriasPendientes_(ctx);
    return continuidadV19Guardar_(ctx, profile, now, changes);
  });
}

function continuidadV19AutorizarLote_(movementId, decisions) {
  return continuidadV19EjecutarMutacion_(movementId, '', (ctx, movement, profile, now) => {
    const entries = Array.isArray(decisions) ? decisions : [];
    continuidadV19Lista_(entries.map(entry => entry && entry.acceso_id), 'La decisión', false);
    const tracked = continuidadV19Filas_(ctx, movement.movimiento_id);
    const changes = entries.map(entry => {
      const record = tracked.get(String(entry.acceso_id));
      if (!record) throw new Error('No existe una solicitud de continuidad para una de las cuentas seleccionadas.');
      const current = record.data;
      const decision = String(entry.decision || '').trim().toUpperCase();
      if (!['AUTORIZAR', 'RECHAZAR'].includes(decision)) throw new Error('Cada decisión debe ser AUTORIZAR o RECHAZAR.');
      const reason = String(entry.motivo || '').trim();
      if (decision === 'RECHAZAR' && (!reason || reason.length > 1000)) throw new Error('El rechazo requiere un motivo breve.');
      const already = current.estado_autorizacion === (decision === 'AUTORIZAR' ? 'AUTORIZADA' : 'RECHAZADA');
      if (already && current.solicitud_tipo) {
        continuidadV19ExigirAutorizador_(ctx, profile, movement, current);
        return { record, base: current, next: current, action: decision === 'AUTORIZAR' ? 'AUTORIZAR_CONTINUIDAD_ACCESO' : 'RECHAZAR_CONTINUIDAD_ACCESO' };
      }
      if (current.estado_autorizacion !== 'PENDIENTE' || !current.autorizacion_requerida || !current.solicitud_tipo) throw new Error('Una de las cuentas no tiene autorización pendiente.');
      continuidadV19ExigirAutorizador_(ctx, profile, movement, current);
      const next = Object.assign({}, current, { estado_autorizacion: decision === 'AUTORIZAR' ? 'AUTORIZADA' : 'RECHAZADA', decidida_por: profile.email, decidida_at: now, motivo_decision: reason });
      if (decision === 'RECHAZAR') {
        if (current.solicitud_tipo === 'CONSERVACION') next.estado_continuidad = 'RECHAZADA';
        next.custodio_propuesto_email = '';
        next.proxima_revision_propuesta = '';
        next.destino_final_propuesto = '';
      } else if (current.solicitud_tipo === 'CONSERVACION' || current.solicitud_tipo === 'RENOVACION') {
        next.estado_continuidad = current.solicitud_tipo === 'RENOVACION'
          ? 'EN_CONTINUIDAD'
          : continuidadV19EstadoResultante_(next);
        if (current.solicitud_tipo === 'RENOVACION' && current.proxima_revision_propuesta) next.proxima_revision = current.proxima_revision_propuesta;
        next.proxima_revision_propuesta = '';
      } else if (current.solicitud_tipo === 'CAMBIO_CUSTODIO') {
        if (!current.custodio_propuesto_email) throw new Error('Falta el custodio propuesto.');
        // Approval is a business decision only. IT applies the proposed change
        // through continuidadV19EjecutarCambioCustodio_ after this ledger write.
      } else if (current.solicitud_tipo === 'LIBERACION') {
        if (!current.destino_final_propuesto) throw new Error('Falta el destino final propuesto.');
        // Approval does not release the account or claim an external change.
      } else throw new Error('Tipo de solicitud de continuidad desconocido.');
      return { record, base: current, next, action: decision === 'AUTORIZAR' ? 'AUTORIZAR_CONTINUIDAD_ACCESO' : 'RECHAZAR_CONTINUIDAD_ACCESO', auditReason: reason };
    });
    continuidadV19RecuperarAuditoriasPendientes_(ctx);
    return continuidadV19Guardar_(ctx, profile, now, changes);
  });
}

function continuidadV19Revisar_(movementId, accessId, decision) {
  return continuidadV19EjecutarMutacion_(movementId, 'REVISAR_CONTINUIDAD_ACCESO', (ctx, movement, profile, now) => {
    const tracked = continuidadV19Filas_(ctx, movement.movimiento_id);
    const record = tracked.get(String(accessId));
    if (!record || record.data.estado_continuidad !== 'EN_CONTINUIDAD') throw new Error('La cuenta no está actualmente bajo continuidad.');
    const nextDate = continuidadV19Fecha_(decision && decision.proxima_revision, ctxPorIndiceV18_(ctx, 'Operaciones', 'operacion_id', movement.operacion_id));
    if (nextDate.key < calendarioV19HoyOperacion_(ctx, movement.operacion_id, now)) throw new Error('La próxima revisión no puede estar en el pasado.');
    if (record.data.solicitud_tipo === 'RENOVACION' && record.data.estado_autorizacion === 'PENDIENTE') {
      if (calendarioV19FechaClave_(record.data.proxima_revision_propuesta, 'UTC') === nextDate.key) return { cambios: 0 };
      throw new Error('Ya existe una renovación pendiente de decisión; resuélvala antes de solicitar otra.');
    }
    const rule = continuidadV19ResolverHito_(ctx, movement, 'CONTINUIDAD_SOLICITADA', record.data.sistema_id);
    const expectedApprover = continuidadV19AprobadorEsperado_(ctx, movement, rule);
    const current = record.data;
    const next = Object.assign({}, current, { solicitud_tipo: 'RENOVACION', proxima_revision_propuesta: nextDate.stored, autorizacion_requerida: rule.approvalRequired, rol_aprobador: rule.role,
      aprobador_esperado_usuario_id: expectedApprover.usuarioId, aprobador_esperado_email: expectedApprover.email,
      regla_hito_id: rule.ruleId, alcance_regla_tipo: rule.scope, alcance_regla_id: rule.scopeId,
      estado_autorizacion: rule.approvalRequired ? 'PENDIENTE' : 'NO_REQUERIDA', decidida_por: '', decidida_at: '', motivo_decision: '' });
    if (!rule.approvalRequired) { next.proxima_revision = nextDate.stored; next.proxima_revision_propuesta = ''; }
    continuidadV19RecuperarAuditoriasPendientes_(ctx);
    return continuidadV19Guardar_(ctx, profile, now, [{ record, base: current, next, action: 'REVISAR_CONTINUIDAD_ACCESO', auditReason: 'Revisión humana; no ejecuta desactivaciones.' }]);
  });
}

function continuidadV19CambiarCustodio_(movementId, accessId, newCustodianEmail, justification) {
  return continuidadV19EjecutarMutacion_(movementId, 'CAMBIAR_CUSTODIO_CONTINUIDAD', (ctx, movement, profile, now) => {
    const record = continuidadV19Filas_(ctx, movement.movimiento_id).get(String(accessId));
    if (!record || record.data.estado_continuidad !== 'EN_CONTINUIDAD') throw new Error('La cuenta no está bajo continuidad activa.');
    const email = continuidadV19EmailCustodio_(ctx, newCustodianEmail, movement.operacion_id);
    if (email === record.data.custodio_email) {
      if (!record.data.custodio_propuesto_email) return { cambios: 0 };
      throw new Error('El nuevo custodio debe ser distinto del actual.');
    }
    const reason = String(justification || '').trim();
    if (!reason || reason.length > 1000) throw new Error('El cambio de custodio requiere una justificación.');
    if (record.data.solicitud_tipo === 'CAMBIO_CUSTODIO' && record.data.custodio_propuesto_email &&
        ['PENDIENTE', 'AUTORIZADA', 'NO_REQUERIDA'].includes(record.data.estado_autorizacion)) {
      if (email === record.data.custodio_propuesto_email && reason === record.data.justificacion) return { cambios: 0 };
      throw new Error('Ya existe un cambio de custodio pendiente de aprobación o ejecución técnica; resuélvalo antes de iniciar otro.');
    }
    const rule = continuidadV19ResolverHito_(ctx, movement, 'CAMBIO_CUSTODIO_SOLICITADO', record.data.sistema_id);
    const expectedApprover = continuidadV19AprobadorEsperado_(ctx, movement, rule);
    const next = Object.assign({}, record.data, { solicitud_tipo: 'CAMBIO_CUSTODIO', custodio_propuesto_email: email, autorizacion_requerida: rule.approvalRequired,
      aprobador_esperado_usuario_id: expectedApprover.usuarioId, aprobador_esperado_email: expectedApprover.email,
      regla_hito_id: rule.ruleId, alcance_regla_tipo: rule.scope, alcance_regla_id: rule.scopeId,
      rol_aprobador: rule.role, estado_autorizacion: rule.approvalRequired ? 'PENDIENTE' : 'NO_REQUERIDA',
      justificacion: reason, decidida_por: '', decidida_at: '', motivo_decision: '' });
    // Even when approval is explicitly not required, the effective custodian
    // changes only after an authorized IT execution.
    continuidadV19RecuperarAuditoriasPendientes_(ctx);
    return continuidadV19Guardar_(ctx, profile, now, [{ record, base: record.data, next, action: 'CAMBIAR_CUSTODIO_CONTINUIDAD', auditReason: reason }]);
  });
}

function continuidadV19Liberar_(movementId, accessId, destination, justification) {
  return continuidadV19EjecutarMutacion_(movementId, 'LIBERAR_CONTINUIDAD_ACCESO', (ctx, movement, profile, now) => {
    const record = continuidadV19Filas_(ctx, movement.movimiento_id).get(String(accessId));
    const dest = String(destination || '').trim().toUpperCase();
    if (!continuidadV19Destinos_().includes(dest)) throw new Error('Destino final no admitido.');
    if (record && record.data.estado_continuidad === 'LIBERADA' && record.data.destino_final === dest) return { cambios: 0 };
    if (!record || record.data.estado_continuidad !== 'EN_CONTINUIDAD') throw new Error('Solo se puede liberar una cuenta actualmente conservada.');
    const reason = String(justification || '').trim();
    if (!reason || reason.length > 1000) throw new Error('Liberar la continuidad requiere una justificación.');
    if (record.data.solicitud_tipo === 'LIBERACION' && record.data.destino_final_propuesto &&
        ['PENDIENTE', 'AUTORIZADA', 'NO_REQUERIDA'].includes(record.data.estado_autorizacion)) {
      if (dest === record.data.destino_final_propuesto && reason === record.data.justificacion) return { cambios: 0 };
      throw new Error('Ya existe una liberación pendiente de aprobación o ejecución técnica; resuélvala antes de iniciar otra.');
    }
    const rule = continuidadV19ResolverHito_(ctx, movement, 'LIBERACION_CONTINUIDAD_SOLICITADA', record.data.sistema_id);
    const expectedApprover = continuidadV19AprobadorEsperado_(ctx, movement, rule);
    const next = Object.assign({}, record.data, { solicitud_tipo: 'LIBERACION', destino_final_propuesto: dest, autorizacion_requerida: rule.approvalRequired,
      aprobador_esperado_usuario_id: expectedApprover.usuarioId, aprobador_esperado_email: expectedApprover.email,
      regla_hito_id: rule.ruleId, alcance_regla_tipo: rule.scope, alcance_regla_id: rule.scopeId,
      rol_aprobador: rule.role, estado_autorizacion: rule.approvalRequired ? 'PENDIENTE' : 'NO_REQUERIDA',
      justificacion: reason, decidida_por: '', decidida_at: '', motivo_decision: '' });
    // Authorization and technical release are separate transitions.
    continuidadV19RecuperarAuditoriasPendientes_(ctx);
    return continuidadV19Guardar_(ctx, profile, now, [{ record, base: record.data, next, action: 'LIBERAR_CONTINUIDAD_ACCESO', auditReason: reason }]);
  });
}

function continuidadV19EjecutarCambioCustodio_(movementId, accessId, evidence) {
  return continuidadV19EjecutarMutacion_(movementId, 'EJECUTAR_CAMBIO_CUSTODIO_CONTINUIDAD', (ctx, movement, profile, now) => {
    const record = continuidadV19Filas_(ctx, movement.movimiento_id).get(String(accessId));
    if (!record) throw new Error('No existe el seguimiento de continuidad para esta cuenta.');
    continuidadV19RecuperarAuditoriasPendientes_(ctx);
    const current = record.data;
    if (current.ultima_accion === 'EJECUTAR_CAMBIO_CUSTODIO_CONTINUIDAD' && !current.custodio_propuesto_email) return { cambios: 0 };
    if (current.solicitud_tipo !== 'CAMBIO_CUSTODIO' || !current.custodio_propuesto_email) {
      throw new Error('No hay un cambio de custodio pendiente de ejecución técnica.');
    }
    if (current.estado_continuidad !== 'EN_CONTINUIDAD' || !['AUTORIZADA', 'NO_REQUERIDA'].includes(current.estado_autorizacion)) {
      throw new Error('El cambio de custodio no tiene una autorización empresarial válida para ejecución.');
    }
    if (current.estado_autorizacion === 'AUTORIZADA' && (!current.decidida_por || !current.decidida_at)) {
      throw new Error('La autorización no conserva identidad y fecha verificables.');
    }
    const evidenceText = continuidadV19ValidarEvidenciaTecnica_(evidence, 'Ejecutar el cambio de custodio');
    const next = Object.assign({}, current, { custodio_email: current.custodio_propuesto_email, custodio_propuesto_email: '' });
    return continuidadV19Guardar_(ctx, profile, now, [{ record, base: current, next, action: 'EJECUTAR_CAMBIO_CUSTODIO_CONTINUIDAD', auditReason: evidenceText }]);
  });
}

function continuidadV19EjecutarLiberacion_(movementId, accessId, evidence) {
  return continuidadV19EjecutarMutacion_(movementId, 'EJECUTAR_LIBERACION_CONTINUIDAD', (ctx, movement, profile, now) => {
    const record = continuidadV19Filas_(ctx, movement.movimiento_id).get(String(accessId));
    if (!record) throw new Error('No existe el seguimiento de continuidad para esta cuenta.');
    continuidadV19RecuperarAuditoriasPendientes_(ctx);
    const current = record.data;
    if (current.ultima_accion === 'EJECUTAR_LIBERACION_CONTINUIDAD' && current.estado_continuidad === 'LIBERADA' && current.destino_final) return { cambios: 0 };
    if (current.solicitud_tipo !== 'LIBERACION' || !current.destino_final_propuesto) {
      throw new Error('No hay una liberación pendiente de ejecución técnica.');
    }
    if (current.estado_continuidad !== 'EN_CONTINUIDAD' || !['AUTORIZADA', 'NO_REQUERIDA'].includes(current.estado_autorizacion)) {
      throw new Error('La liberación no tiene una autorización empresarial válida para ejecución.');
    }
    if (current.estado_autorizacion === 'AUTORIZADA' && (!current.decidida_por || !current.decidida_at)) {
      throw new Error('La autorización no conserva identidad y fecha verificables.');
    }
    const evidenceText = continuidadV19ValidarEvidenciaTecnica_(evidence, 'Ejecutar la liberación');
    const destination = current.destino_final_propuesto;
    const next = Object.assign({}, current, { estado_continuidad: 'LIBERADA', destino_final: destination,
      destino_final_propuesto: '', destino_final_estado: 'PENDIENTE_RESOLUCION', liberada_por: profile.email, liberada_at: now });
    return continuidadV19Guardar_(ctx, profile, now, [{ record, base: current, next, action: 'EJECUTAR_LIBERACION_CONTINUIDAD', auditReason: evidenceText }]);
  });
}
