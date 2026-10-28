/** Previsualización y aplicación administrativa de responsabilidades del ticket 2G. */
const CONFIG_TICKET_F2G_OPERACIONES_ = Object.freeze(['SV-SS', 'SV-SA', 'SV-SM', 'MX-AGS', 'MX-GPE', 'MX-01', 'MX-02']);
// ReglasResponsables conserva el esquema 1.6 en la versión 1.7; la nueva
// versión solo amplía Movimientos. No bloquear esta configuración por ello.
const CONFIG_TICKET_F2G_VERSIONES_COMPATIBLES_ = Object.freeze(['1.6.0', '1.7.0']);
const CONFIG_TICKET_F2G_ACCIONES_HEREDADAS_ = Object.freeze([
  ['PREPARAR_BAJA_CONJUNTA', 'SOLICITAR_BAJA_EXTERNA'],
  ['REGISTRAR_TICKET_BAJA_CONJUNTA', 'SOLICITAR_BAJA_EXTERNA'],
  ['SEGUIR_TICKET_BAJA_CONJUNTA', 'SOLICITAR_BAJA_EXTERNA'],
  ['CONFIRMAR_BAJA_CONJUNTA', 'CONFIRMAR_BAJA_EXTERNA'],
  ['CONFIRMAR_REDIRECCION_CORREO', 'CONFIRMAR_BAJA_EXTERNA'],
  ['REGISTRAR_INCIDENCIA_TICKET_BAJA', 'SEGUIR_TICKET_BAJA_CONJUNTA']
]);
const CONFIG_TICKET_F2G_BASELINE_ = Object.freeze({
  'SV-SS': 'RRHH', 'SV-SA': 'GERENCIA', 'SV-SM': 'GERENCIA',
  'MX-AGS': 'GERENCIA', 'MX-GPE': 'GERENCIA', 'MX-01': 'VARIABLE', 'MX-02': 'VARIABLE'
});
const CONFIG_TICKET_F2G_OBJETIVO_ = Object.freeze({
  'SV-SS': 'RRHH', 'SV-SA': 'GERENCIA', 'SV-SM': 'GERENCIA',
  'MX-AGS': 'RRHH', 'MX-GPE': 'RRHH', 'MX-01': 'RRHH', 'MX-02': 'RRHH'
});

function configTicketF2GReglaHerencia_(action, sourceAction) {
  return { operacion_id: '', accion: action, rol_responsable: '', seleccion_manual: '', alcance_tipo: 'GENERAL',
    alcance_id: '', activo: true, hereda_de_accion: sourceAction };
}

function configTicketF2GPlanificar_(ctx) {
  const operations = ctxLeerTablaV18_(ctx, 'Operaciones');
  const profiles = ctxLeerTablaV18_(ctx, 'PerfilesProceso');
  const rules = ctxLeerTablaV18_(ctx, 'ReglasResponsables');
  const errors = [], warnings = [], blocking = [];
  let motorActivo = false;
  try { motorActivo = procedimientosV19FlagActivo_(ctx); }
  catch (error) { const message = 'No se pudo leer el flag de procedimientos: ' + String(error.message || error); errors.push(message); blocking.push(message); }
  if (motorActivo) { const message = 'PROCEDIMIENTOS_V19_ACTIVO=SI; aplicación bloqueada.'; errors.push(message); blocking.push(message); }
  try { procedimientosV19ValidarResponsabilidades_(rules, operations, profiles); }
  catch (error) { const message = String(error.message || error); errors.push(message); blocking.push(message); }
  const activeIds = operations.filter(row => row.activa === true).map(row => String(row.operacion_id || '')).sort();
  CONFIG_TICKET_F2G_OPERACIONES_.forEach(id => {
    if (activeIds.filter(value => value === id).length !== 1) {
      const message = 'Operación objetivo ausente, inactiva o duplicada: ' + id + '.';
      errors.push(message); blocking.push(message);
    }
  });
  const extraOperations = activeIds.filter(id => !CONFIG_TICKET_F2G_OPERACIONES_.includes(id));
  if (extraOperations.length) warnings.push('Operaciones adicionales no reciben proveedor ni reglas de esta propuesta: ' + extraOperations.join(', ') + '.');

  const updates = [], additions = [], relations = [], currentMatrix = [], proposedRows = rules.map(row => Object.assign({}, row));
  const physicalRows = ctx._rows && ctx._rows.ReglasResponsables || [];
  CONFIG_TICKET_F2G_OPERACIONES_.forEach(operationId => {
    ['SOLICITAR_BAJA_EXTERNA', 'CONFIRMAR_BAJA_EXTERNA'].forEach(action => {
      let current;
      try { current = procedimientosV19ResolverResponsable_(
        { operaciones: operations, perfiles: profiles, reglas_responsables: rules }, operationId, action); }
      catch (error) {
        const message = operationId + ' / ' + action + ': ' + String(error.message || error);
        errors.push(message); blocking.push(message); return;
      }
      const baselineRole = CONFIG_TICKET_F2G_BASELINE_[operationId];
      const targetRole = CONFIG_TICKET_F2G_OBJETIVO_[operationId];
      currentMatrix.push({ operacion_id: operationId, accion: action, rol: current.rol, seleccion_manual: current.seleccion_manual,
        origen: current.origen, rol_objetivo: targetRole });
      if (current.rol !== baselineRole && current.rol !== targetRole) {
        const message = 'La responsabilidad actual de ' + operationId + ' / ' + action + ' cambió respecto del baseline revisado; no se sobrescribirá (' + current.rol + ').';
        errors.push(message); blocking.push(message);
        return;
      }
      if (current.rol === targetRole && current.seleccion_manual === false) return;
      const scoped = rules.filter(row => !procedimientosV19EsLegacyResponsabilidad_(row) && row.activo === true &&
        String(row.alcance_tipo || '').trim().toUpperCase() === 'OPERACION' && String(row.alcance_id || '').trim() === operationId &&
        String(row.accion || '').trim().toUpperCase() === action);
      if (scoped.length > 1) {
        const message = 'ReglasResponsables tiene más de una excepción de operación para ' + operationId + ' / ' + action + '.';
        errors.push(message); blocking.push(message); return;
      }
      const desired = { operacion_id: operationId, accion: action, rol_responsable: targetRole, seleccion_manual: false,
        alcance_tipo: 'OPERACION', alcance_id: operationId, activo: true, hereda_de_accion: '' };
      if (scoped.length === 1) {
        const existing = scoped[0];
        if (current.rol !== baselineRole || (existing.rol_responsable !== baselineRole && existing.rol_responsable !== targetRole)) {
          const message = 'La excepción existente de ' + operationId + ' / ' + action + ' no coincide con la configuración reconocida; no se modificará.';
          errors.push(message); blocking.push(message); return;
        }
        const physical = physicalRows.find(record => record.data === existing);
        if (!physical) { const message = 'No se encontró la fila física de ' + operationId + ' / ' + action + ' para validación de escritura.'; errors.push(message); blocking.push(message); return; }
        updates.push({ operationId, action, rowNumber: physical.rowNumber, before: existing, after: desired });
        const index = proposedRows.findIndex(row => !procedimientosV19EsLegacyResponsabilidad_(row) &&
          String(row.alcance_tipo || '').trim().toUpperCase() === 'OPERACION' && String(row.alcance_id || '').trim() === operationId &&
          String(row.accion || '').trim().toUpperCase() === action);
        proposedRows[index] = desired;
      } else {
        if (current.rol !== baselineRole) {
          const message = 'La responsabilidad de ' + operationId + ' / ' + action + ' ya es objetivo, pero su procedencia no debe convertirse en una excepción sin revisión.';
          warnings.push(message); return;
        }
        additions.push(desired);
        proposedRows.push(desired);
      }
    });
  });

  CONFIG_TICKET_F2G_ACCIONES_HEREDADAS_.forEach(([action, sourceAction]) => {
    const scopedRows = rules.filter(row => !procedimientosV19EsLegacyResponsabilidad_(row) &&
      String(row.alcance_tipo || '').trim().toUpperCase() === 'GENERAL' && !String(row.alcance_id || '').trim() &&
      String(row.accion || '').trim().toUpperCase() === action);
    if (scopedRows.length > 1) {
      const message = 'Relación GENERAL duplicada para ' + action + '.'; errors.push(message); blocking.push(message); return;
    }
    if (scopedRows.length === 1) {
      const row = scopedRows[0];
      if (row.activo !== true || String(row.hereda_de_accion || '').trim().toUpperCase() !== sourceAction ||
          String(row.rol_responsable || '').trim() || (row.seleccion_manual !== '' && row.seleccion_manual != null)) {
        const message = 'La relación GENERAL existente para ' + action + ' no coincide con la propuesta; no se reemplazará.';
        errors.push(message); blocking.push(message);
      }
      return;
    }
    const conflictingDirect = rules.some(row => !procedimientosV19EsLegacyResponsabilidad_(row) &&
      String(row.alcance_tipo || '').trim().toUpperCase() === 'GENERAL' && !String(row.alcance_id || '').trim() &&
      String(row.accion || '').trim().toUpperCase() === action);
    if (conflictingDirect) { const message = 'Existe una responsabilidad GENERAL directa que colisiona con la relación propuesta para ' + action + '.'; errors.push(message); blocking.push(message); return; }
    const relation = configTicketF2GReglaHerencia_(action, sourceAction);
    relations.push({ accion: action, hereda_de_accion: sourceAction, alcance_tipo: 'GENERAL', alcance_id: '' });
    additions.push(relation); proposedRows.push(relation);
  });

  const sourceAfter = [];
  const operationById = new Map(operations.map(row => [String(row.operacion_id), row]));
  CONFIG_TICKET_F2G_OPERACIONES_.forEach(operationId => {
    const operation = operationById.get(operationId);
    if (!operation || operation.activa !== true) return;
    ['SOLICITAR_BAJA_EXTERNA', 'CONFIRMAR_BAJA_EXTERNA'].forEach(action => {
      try {
        const resolved = procedimientosV19ResolverResponsable_({ operaciones: operations, perfiles: profiles, reglas_responsables: proposedRows }, operationId, action);
        sourceAfter.push({ operacion_id: operationId, accion: action, rol: resolved.rol, seleccion_manual: resolved.seleccion_manual });
        if (resolved.rol !== CONFIG_TICKET_F2G_OBJETIVO_[operationId] || resolved.seleccion_manual !== false) {
          const message = 'La simulación de responsabilidad objetivo no coincide para ' + operationId + ' / ' + action + '.';
          errors.push(message); blocking.push(message);
        }
      } catch (error) { const message = operationId + ' / ' + action + ': ' + String(error.message || error); errors.push(message); blocking.push(message); }
    });
  });

  const simulated = [], currentBlocked = [];
  const initialRuleCount = rules.length;
  // Current state is simulated without proposed rows; proposed state uses the
  // full prospective sheet contents. Neither pass writes or caches rules.
  CONFIG_TICKET_F2G_OPERACIONES_.forEach(operationId => {
    CONFIG_TICKET_F2G_ACCIONES_HEREDADAS_.forEach(([action]) => {
      try {
        const result = procedimientosV19ResolverResponsable_({ operaciones: operations, perfiles: profiles, reglas_responsables: rules }, operationId, action);
        if (result.rol === 'VARIABLE') currentBlocked.push({ operacion_id: operationId, accion: action, motivo: 'selección manual sin identidad nominativa persistida' });
      } catch (error) { currentBlocked.push({ operacion_id: operationId, accion: action, motivo: String(error.message || error) }); }
      try {
        const result = procedimientosV19ResolverResponsable_({ operaciones: operations, perfiles: profiles, reglas_responsables: proposedRows }, operationId, action);
        const valid = result.rol === CONFIG_TICKET_F2G_OBJETIVO_[operationId] && result.seleccion_manual === false;
        simulated.push({ operacion_id: operationId, accion: action, rol: result.rol, hereda_de_accion: result.hereda_de_accion,
          accion_base: result.accion_base, resuelta: valid, motivo: valid ? '' : 'rol o selección manual distinta del objetivo' });
        if (!valid) { const message = 'La acción ' + action + ' no resuelve al responsable objetivo en ' + operationId + '.'; errors.push(message); blocking.push(message); }
      } catch (error) {
        const message = String(error.message || error);
        simulated.push({ operacion_id: operationId, accion: action, resuelta: false, motivo: message });
        errors.push(operationId + ' / ' + action + ': ' + message); blocking.push(operationId + ' / ' + action + ': ' + message);
      }
    });
  });
  const conflicts = [...new Set(blocking)];
  const uniqueErrors = [...new Set(errors)];
  return { motor_activo: motorActivo, operaciones: activeIds.length, operaciones_objetivo: CONFIG_TICKET_F2G_OPERACIONES_.slice(),
    operaciones_adicionales: extraOperations, reglas_responsables_actuales: initialRuleCount,
    reglas_relacion_existentes: rules.filter(row => String(row.hereda_de_accion || '').trim()).length,
    matriz_actual: currentMatrix, matriz_propuesta: sourceAfter, relaciones_actuales: rules.filter(row => String(row.hereda_de_accion || '').trim())
      .map(row => ({ accion: row.accion, hereda_de_accion: row.hereda_de_accion, alcance_tipo: row.alcance_tipo, alcance_id: row.alcance_id || '', activo: row.activo })),
    relaciones_propuestas: relations, actualizaciones_propuestas: updates.map(row => ({ operacion_id: row.operationId, accion: row.action,
      rol_anterior: row.before.rol_responsable, seleccion_manual_anterior: row.before.seleccion_manual,
      rol_nuevo: row.after.rol_responsable, seleccion_manual_nueva: row.after.seleccion_manual })),
    reglas_nuevas_propuestas: additions.map(row => ({ accion: row.accion, alcance_tipo: row.alcance_tipo, alcance_id: row.alcance_id,
      rol_responsable: row.rol_responsable, hereda_de_accion: row.hereda_de_accion })),
    simulacion_actual_bloqueadas: currentBlocked, resoluciones_simuladas: simulated,
    acciones_resueltas: simulated.filter(row => row.resuelta).length, acciones_bloqueadas: simulated.filter(row => !row.resuelta).length,
    errores: uniqueErrors, conflictos: conflicts, advertencias: [...new Set(warnings)],
    impacto_tareas_legacy: [
      { accion: 'SOLICITAR_BAJA_EXTERNA', responsable_actual: CONFIG_TICKET_F2G_BASELINE_, responsable_propuesto: CONFIG_TICKET_F2G_OBJETIVO_, efecto: 'Cambio de responsable para tareas nuevas y nuevas actuaciones; no modifica tareas ya materializadas.' },
      { accion: 'CONFIRMAR_BAJA_EXTERNA', responsable_actual: CONFIG_TICKET_F2G_BASELINE_, responsable_propuesto: CONFIG_TICKET_F2G_OBJETIVO_, efecto: 'Cambio de responsable para tareas nuevas y nuevas actuaciones; no modifica tareas ya materializadas.' }
    ],
    reglas_responsables_legacy_conservadas: rules.filter(procedimientosV19EsLegacyResponsabilidad_).length,
    filas_actualizar: updates, filas_agregar: additions, aplicacion_segura: !conflicts.length && !uniqueErrors.length && simulated.length === 42 && simulated.every(row => row.resuelta) };
}

function resumenResponsabilidadesTicketFase2GV19() {
  authExigirAdminGlobal_();
  const ctx = ctxCrearV18_();
  const esquema = configTicketF2GPrepararLecturaDiagnostica_(ctx);
  const plan = configTicketF2GPlanificar_(ctx);
  const version = ctxLeerTablaV18_(ctx, 'Configuracion').find(row => row.clave === 'VERSION_DB');
  const schemaReady = configTicketF2GEsquemaListo_(ctx);
  const matrix = CONFIG_TICKET_F2G_OPERACIONES_.map(operationId => {
    const sourceRows = plan.matriz_actual.filter(row => row.operacion_id === operationId);
    const targetRows = plan.matriz_propuesta.filter(row => row.operacion_id === operationId);
    const currentRole = action => { const row = sourceRows.find(item => item.accion === action); return row ? row.rol : 'NO_RESUELTO'; };
    const proposedRole = action => { const row = targetRows.find(item => item.accion === action); return row ? row.rol : 'NO_RESUELTO'; };
    return { operacion_id: operationId,
      solicitar: { actual: currentRole('SOLICITAR_BAJA_EXTERNA'), propuesto: proposedRole('SOLICITAR_BAJA_EXTERNA') },
      confirmar: { actual: currentRole('CONFIRMAR_BAJA_EXTERNA'), propuesto: proposedRole('CONFIRMAR_BAJA_EXTERNA') } };
  });
  const currentBlockedByAction = CONFIG_TICKET_F2G_ACCIONES_HEREDADAS_.map(([action]) => ({
    accion: action,
    operaciones_bloqueadas: plan.simulacion_actual_bloqueadas.filter(item => item.accion === action).length
  })).filter(item => item.operaciones_bloqueadas);
  const versionInstalada = version ? String(version.valor || '') : 'NO_DISPONIBLE';
  const propuestaValida = plan.aplicacion_segura;
  const result = { solo_lectura: true, esquema_instalado: versionInstalada, esquema_objetivo: '1.6.0',
    esquema_actual: versionInstalada, migracion_pendiente: !CONFIG_TICKET_F2G_VERSIONES_COMPATIBLES_.includes(versionInstalada),
    configuracion_propuesta_valida: propuestaValida, esquema_listo_para_aplicar: schemaReady,
    operaciones: plan.operaciones, operaciones_objetivo: plan.operaciones_objetivo, operaciones_adicionales: plan.operaciones_adicionales,
    motor_activo: plan.motor_activo, reglas_responsables: plan.reglas_responsables_actuales,
    reglas_legacy_conservadas: plan.reglas_responsables_legacy_conservadas, relaciones_existentes: plan.reglas_relacion_existentes,
    matriz_por_operacion: matrix,
    cambios_rol_propuestos: plan.actualizaciones_propuestas, relaciones_actuales: plan.relaciones_actuales,
    relaciones_propuestas: plan.relaciones_propuestas,
    reglas_nuevas_propuestas: plan.reglas_nuevas_propuestas.map(row => ({ accion: row.accion, alcance_tipo: row.alcance_tipo,
      alcance_id: row.alcance_id, rol_responsable: row.rol_responsable, hereda_de_accion: row.hereda_de_accion })),
    cantidad_acciones_simuladas: plan.resoluciones_simuladas.length, acciones_resueltas: plan.acciones_resueltas,
    acciones_bloqueadas: plan.acciones_bloqueadas, bloqueos_actuales_por_accion: currentBlockedByAction,
    errores: plan.errores, conflictos: plan.conflictos, advertencias: plan.advertencias,
    aplicacion_segura_por_configuracion: plan.aplicacion_segura,
    impacto_tareas_legacy: 'Los cambios de SOLICITAR_BAJA_EXTERNA y CONFIRMAR_BAJA_EXTERNA rigen decisiones y tareas nuevas; las tareas ya materializadas no se reescriben.',
    cambio_mx_ags_a_gerencia_propaga_a: ['PREPARAR_BAJA_CONJUNTA', 'REGISTRAR_TICKET_BAJA_CONJUNTA', 'SEGUIR_TICKET_BAJA_CONJUNTA'],
    aplicacion_administrativa_segura: propuestaValida && schemaReady,
    esquema_reglas_responsables_leido: esquema.esquema_fisico,
    bloqueo_de_esquema: schemaReady ? '' : 'Se requiere VERSION_DB 1.6.0 o 1.7.0 y los ocho encabezados correctos de ReglasResponsables; la aplicación no escribirá con el esquema actual.',
    nota: 'La relación solo asigna responsable de registrar una actuación; no ejecuta el ticket ni confirma la baja técnica.' };
  Logger.log(JSON.stringify(result));
  return result;
}

/**
 * Prepara la lectura usada exclusivamente por el resumen de diagnóstico.
 * La versión 1.5.0 se proyecta en memoria al modelo lógico 1.6.0; el
 * esquema físico y los lectores globales permanecen estrictos.
 */
function configTicketF2GPrepararLecturaDiagnostica_(ctx) {
  const configRows = ctxLeerTablaV18_(ctx, 'Configuracion');
  const versionRows = configRows.filter(row => String(row.clave || '') === 'VERSION_DB');
  if (versionRows.length !== 1) {
    throw new Error('No se puede diagnosticar responsabilidades: VERSION_DB falta o está duplicada.');
  }
  const version = String(versionRows[0].valor || '').trim();
  const sheet = ctxHojaV18_(ctx, 'ReglasResponsables');
  const physicalHeaders = instaladorLeerEncabezados_(sheet);
  const legacyHeaders = INSTALADOR_REGLAS_RESPONSABLES_V19_5_;
  const isLegacy = version === '1.5.0' && JSON.stringify(physicalHeaders) === JSON.stringify(legacyHeaders);
  const isCurrent = CONFIG_TICKET_F2G_VERSIONES_COMPATIBLES_.includes(version) &&
    JSON.stringify(physicalHeaders) === JSON.stringify(DB.ReglasResponsables);
  if (!isLegacy && !isCurrent) {
    throw new Error('Esquema incompatible para el diagnóstico: VERSION_DB=' + version + '; encabezados físicos de ReglasResponsables=' + physicalHeaders.join(',') + '. Se admite 1.5.0 válido para diagnóstico o 1.6.0/1.7.0 con ocho encabezados válidos.');
  }

  if (isLegacy) {
    const lastRow = sheet.getLastRow();
    const rows = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, legacyHeaders.length).getValues() : [];
    const records = [];
    rows.forEach((values, index) => {
      const data = {};
      legacyHeaders.forEach((header, column) => { data[header] = values[column]; });
      // Campo introducido en 1.6.0: solo una proyección de lectura en memoria.
      data.hereda_de_accion = '';
      const scoped = String(data.alcance_tipo || '').trim() !== '' && String(data.accion || '').trim() !== '';
      if ((data.operacion_id === '' || data.operacion_id == null) && !scoped) return;
      const frozen = Object.freeze(data);
      records.push(Object.freeze({ rowNumber: index + 2, data: frozen }));
    });
    ctx.tables.ReglasResponsables = Object.freeze(records.map(record => record.data));
    ctx._rows.ReglasResponsables = records;
  } else {
    // La versión y los encabezados ya se validaron; la lectura usa además el
    // contrato global estricto de 1.6.0, incluyendo la validación de filas.
    ctxLeerTablaV18_(ctx, 'ReglasResponsables');
  }
  return { esquema_fisico: version };
}

function configTicketF2GEsquemaListo_(ctx) {
  const version = ctxLeerTablaV18_(ctx, 'Configuracion').find(row => row.clave === 'VERSION_DB');
  if (!version || !CONFIG_TICKET_F2G_VERSIONES_COMPATIBLES_.includes(String(version.valor || '').trim())) return false;
  const sheet = ctxHojaV18_(ctx, 'ReglasResponsables');
  return !!sheet && JSON.stringify(instaladorLeerEncabezados_(sheet)) === JSON.stringify(DB.ReglasResponsables);
}

function configTicketF2GValidarEsquemaAplicacion_(ctx) {
  if (!configTicketF2GEsquemaListo_(ctx)) {
    const version = ctxLeerTablaV18_(ctx, 'Configuracion').find(row => row.clave === 'VERSION_DB');
    if (!version || !CONFIG_TICKET_F2G_VERSIONES_COMPATIBLES_.includes(String(version.valor || '').trim())) {
      throw new Error('La configuración de responsabilidades requiere el esquema 1.6.0 o 1.7.0; ejecute y verifique primero la migración aditiva correspondiente antes de aplicar reglas.');
    }
    throw new Error('Los encabezados físicos de ReglasResponsables no coinciden con el contrato de ocho columnas 1.6.0/1.7.0; no se aplicaron reglas.');
  }
}

function configTicketF2GEventosPlan_(plan, actor, now) {
  const events = [];
  plan.filas_actualizar.forEach(update => events.push({
    evento_id: 'CFG-F2G-EFFECTIVE-' + update.operationId + '-' + update.action,
    fecha_hora: now, usuario: actor.email, entidad: 'REGLA_RESPONSABLE', entidad_id: update.operationId + '|' + update.action,
    accion: 'CONFIGURAR_RESPONSABLE_TICKET_FASE2G',
    valor_anterior: JSON.stringify({ rol_responsable: update.before.rol_responsable, seleccion_manual: update.before.seleccion_manual }),
    valor_nuevo: JSON.stringify({ rol_responsable: update.after.rol_responsable, seleccion_manual: update.after.seleccion_manual }),
    motivo: 'Cambio de responsable de ticket aprobado para nuevas actuaciones; no altera tareas ni decisiones materializadas.'
  }));
  plan.filas_agregar.forEach(row => events.push({
    evento_id: 'CFG-F2G-INHERIT-' + row.alcance_tipo + '-' + row.alcance_id + '-' + row.accion,
    fecha_hora: now, usuario: actor.email, entidad: 'REGLA_RESPONSABLE_HERENCIA', entidad_id: row.alcance_tipo + '|' + row.alcance_id + '|' + row.accion,
    accion: 'CONFIGURAR_HERENCIA_TICKET_FASE2G', valor_anterior: '{}',
    valor_nuevo: JSON.stringify({ accion: row.accion, hereda_de_accion: row.hereda_de_accion, alcance_tipo: row.alcance_tipo, alcance_id: row.alcance_id }),
    motivo: 'Relación configurable inicial; asigna responsable de actuación y no ejecuta acciones externas.'
  }));
  return events;
}

/** Aplicación inicial deliberada; no es invocada por instalación ni por la Web App. */
function aplicarResponsabilidadesTicketFase2GV19() {
  authExigirAdminGlobal_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('El sistema está procesando otra operación.');
  try {
    authExigirAdminGlobal_();
    const ctx = ctxCrearV18_();
    if (procedimientosV19FlagActivo_(ctx)) throw new Error('PROCEDIMIENTOS_V19_ACTIVO debe permanecer en NO durante la configuración.');
    configTicketF2GValidarEsquemaAplicacion_(ctx);
    const plan = configTicketF2GPlanificar_(ctx);
    if (!plan.aplicacion_segura) throw new Error('No se aplicó la propuesta: revise errores, conflictos y simulación antes de reintentar.');
    const columns = ctxCabecerasV18_(ctx, 'ReglasResponsables');
    const actor = authPerfilContextoV18_(ctx);
    const now = new Date();
    const events = configTicketF2GEventosPlan_(plan, actor, now);
    const auditCtx = ctxCrearV18_();
    const auditRows = ctxLeerTablaV18_(auditCtx, 'Auditoria');
    const intentPrefix = 'CFG-F2G-INTENT-';
    const finalEventIds = new Set(auditRows.map(row => String(row.evento_id || '')));
    const pendingPriorIntent = auditRows.some(row => String(row.evento_id || '').startsWith(intentPrefix) &&
      !finalEventIds.has(String(row.evento_id).slice(intentPrefix.length)));
    const initialApplicationWasCompleted = auditRows.some(row =>
      String(row.evento_id || '').startsWith('CFG-F2G-EFFECTIVE-') || String(row.evento_id || '').startsWith('CFG-F2G-INHERIT-'));
    if (initialApplicationWasCompleted && (plan.filas_actualizar.length || plan.filas_agregar.length) && !pendingPriorIntent) {
      throw new Error('La configuración inicial Fase 2G ya fue aplicada; los cambios posteriores deben administrarse directamente en Sheets y no mediante esta función de normalización.');
    }
    const intents = events.map(event => Object.assign({}, event, {
      evento_id: intentPrefix + event.evento_id,
      entidad: event.entidad,
      accion: 'INTENCION:' + event.accion,
      motivo: 'Intención administrativa registrada antes de modificar reglas; no constituye por sí sola confirmación de aplicación.'
    }));
    const missingIntents = intents.filter(intent => !auditRows.some(row => String(row.evento_id) === intent.evento_id));
    if (missingIntents.length) {
      try { ctxInsertarFilasV18_(auditCtx, 'Auditoria', missingIntents); }
      catch (error) { throw new Error('No se pudieron registrar las intenciones de configuración; no se modificaron reglas. Reintente tras revisar Auditoria.'); }
    }
    try {
      plan.filas_actualizar.forEach(update => {
        const values = columns.map(column => update.after[column] == null ? '' : update.after[column]);
        ctxEscribirRangoV18_(ctx, 'ReglasResponsables', update.rowNumber, 1, [values]);
      });
      if (plan.filas_agregar.length) {
        ctxInsertarFilasV18_(ctx, 'ReglasResponsables', plan.filas_agregar);
      }
    } catch (error) {
      throw new Error('La configuración puede haberse escrito parcialmente. No se revirtió; las intenciones administrativas quedaron registradas para recuperación. Ejecute de nuevo el resumen y luego reintente. Detalle: ' + String(error.message || error));
    }
    const finalCtx = ctxCrearV18_();
    const finalPlan = configTicketF2GPlanificar_(finalCtx);
    if (!finalPlan.aplicacion_segura || finalPlan.acciones_resueltas !== 42 || finalPlan.errores.length) {
      throw new Error('La verificación posterior no confirmó las 42 responsabilidades objetivo; las intenciones quedaron registradas para revisión.');
    }
    const completedAuditCtx = ctxCrearV18_();
    const completedAudits = ctxLeerTablaV18_(completedAuditCtx, 'Auditoria');
    const intentRows = completedAudits.filter(row => String(row.evento_id || '').startsWith(intentPrefix));
    const completions = intentRows.map(intent => ({
      evento_id: String(intent.evento_id).slice(intentPrefix.length), fecha_hora: intent.fecha_hora, usuario: intent.usuario,
      entidad: intent.entidad, entidad_id: intent.entidad_id, accion: String(intent.accion || '').replace(/^INTENCION:/, ''),
      valor_anterior: intent.valor_anterior, valor_nuevo: intent.valor_nuevo,
      motivo: 'Configuración verificada y aplicada; el evento de intención vinculado es ' + intent.evento_id + '.'
    }));
    const missingAudits = completions.filter(event => !completedAudits.some(row => String(row.evento_id) === event.evento_id));
    if (missingAudits.length) {
      try { ctxInsertarFilasV18_(completedAuditCtx, 'Auditoria', missingAudits); }
      catch (error) { throw new Error('La configuración está verificada, pero la auditoría final requiere recuperación. Reintente tras revisar Auditoria.'); }
    }
    return { accion: plan.filas_actualizar.length || plan.filas_agregar.length ? 'CONFIGURACION_APLICADA' : (missingAudits.length ? 'CONFIGURACION_RECUPERADA' : 'SIN_CAMBIOS'),
      filas_actualizadas: plan.filas_actualizar.length, filas_agregadas: plan.filas_agregar.length,
      intenciones_agregadas: missingIntents.length, auditorias_agregadas: missingAudits.length,
      acciones_verificadas: finalPlan.acciones_resueltas, motor_activo: finalPlan.motor_activo };
  } finally { lock.releaseLock(); }
}
