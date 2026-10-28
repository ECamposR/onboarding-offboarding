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
const CONFIG_CONTINUIDAD_F2H_ESQUEMAS_COMPATIBLES_ = Object.freeze(['1.6.0', '1.7.0']);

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
  if (configRows.length !== 1 || !CONFIG_CONTINUIDAD_F2H_ESQUEMAS_COMPATIBLES_.includes(version)) errors.push('La configuración requiere VERSION_DB 1.6.0 o 1.7.0 y una única fila VERSION_DB.');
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
  let responsibilityRowsValid = true;
  try {
    const activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    if (!activeSpreadsheet) throw new Error('No existe un Spreadsheet activo para leer físicamente ReglasResponsables.');
    const physicalRules = configF2HLeerForenseReglas_(activeSpreadsheet, ctx);
    if (physicalRules.incomplete || physicalRules.duplicateCount) {
      responsibilityRowsValid = false;
      errors.push('ReglasResponsables tiene ' + physicalRules.incomplete + ' filas incompletas/formuladas y ' + physicalRules.duplicateCount +
        ' duplicados lógicos; muestras de fila: ' + physicalRules.anomalies.slice(0, 8).map(row => row.fila).join(', ') +
        '. Use diagnosticarInterrupcionContinuidadFase2HV19() para el detalle.');
    }
  } catch (error) {
    responsibilityRowsValid = false;
    errors.push('No se pudo validar la integridad física de ReglasResponsables: ' + String(error.message || error));
  }
  try { procedimientosV19ValidarReglas_({ operaciones: operations, perfiles: profiles, ajustes: ctxLeerTablaV18_(ctx, 'AjustesPlantillas'),
    hitos: milestones, reglas_responsables: rules, sistemas: systems }); }
  catch (error) {
    responsibilityRowsValid = false;
    errors.push('Configuración declarativa existente inválida: ' + String(error.message || error));
  }

  const responsibilityPlan = configContinuidadF2HResponsabilidades_(operations, rules);
  responsibilityPlan.filter(row => row.conflicto).forEach(row => conflicts.push(row.error));
  const responsibilityProposals = responsibilityPlan.filter(row => !row.conflicto);
  const simulatedRules = rules.concat(responsibilityProposals);
  let simulatedResponsibilities = 0;
  const responsibilityMatrix = [];
  if (responsibilityRowsValid) CONFIG_CONTINUIDAD_F2H_OPERACIONES_.forEach(operationId => {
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
  else warnings.push('La resolución de responsabilidades se omitió por filas inválidas; ejecute el diagnóstico forense para ver sus filas, sin una cascada de errores repetidos.');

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
  const identityPending = jefaturaV19MovimientosConIdentidadPendienteF2H_(ctx).length;
  if (identityPending) warnings.push(identityPending + ' movimientos abiertos no tienen jefe nominativo verificado; sus aprobaciones quedan bloqueadas hasta vinculación/revisión explícita.');
  warnings.push('México usa provisionalmente JEFE_INMEDIATO para autorizar continuidad; la regla instalada no reasigna ni cambia decisiones históricas.');
  warnings.push('La fecha de salida no confirma la salida: la notificación prioritaria a IT requiere una acción/evento de salida efectiva pendiente de integración; esta fase no crea ni envía notificaciones.');

  const ledger = ctxLeerTablaV18_(ctx, 'ContinuidadAccesos');
  const legacyResponsibilities = rules.filter(procedimientosV19EsLegacyResponsabilidad_).length;
  const existingResponsibilityCount = rules.length;
  const existingMilestoneCount = milestones.length;
  const allErrors = [...new Set(errors.concat(conflicts))];
  const actionValidation = configF2HValidacionAccionResumen_(ctx);
  if (!actionValidation.correcta) errors.push('La validación física de ReglasResponsables.accion no admite exactamente el catálogo vigente; use el diagnóstico forense y la reparación específica de validación.');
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
  const uniqueConflicts = [...new Set(conflicts)];
  const uniqueErrors = [...new Set(errors)];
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
    conflictos_total: uniqueConflicts.length, conflictos: uniqueConflicts.slice(0, 12), conflictos_omitidos: Math.max(0, uniqueConflicts.length - 12),
    errores_total: uniqueErrors.length, errores: uniqueErrors.slice(0, 12), errores_omitidos: Math.max(0, uniqueErrors.length - 12), configuraciones_pendientes: {
      ejecucion_en_WebApp: true, notificacion_salida_efectiva: true, integraciones_tecnicas_externas: true,
      resolucion_final_destino: true
    }, advertencias: warnings,
    validacion_fisica_accion: actionValidation,
    aplicacion_administrativa_segura: applicationSafe && actionValidation.correcta && JSON.stringify(ctxCabecerasV18_(ctx, 'ReglasResponsables')) === JSON.stringify(DB.ReglasResponsables) &&
      JSON.stringify(ctxCabecerasV18_(ctx, 'ReglasHitos')) === JSON.stringify(DB.ReglasHitos) };
}

function configF2HValidacionAccionResumen_(ctx) {
  const allowed = PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_.slice();
  const sheet = ctxHojaV18_(ctx, 'ReglasResponsables');
  const rows = Math.max(0, sheet.getMaxRows() - 1);
  if (!rows || typeof sheet.getRange(2, 2, rows, 1).getDataValidations !== 'function') {
    return { correcta: false, filas_inspeccionadas: rows, filas_con_validacion: 0, codigos_faltantes: allowed,
      criterio: 'NO_DISPONIBLE', mensaje: 'No se pudo inspeccionar la validación física de la columna B.' };
  }
  const validations = sheet.getRange(2, 2, rows, 1).getDataValidations();
  let withValidation = 0, invalid = 0;
  const observed = new Set();
  validations.forEach(line => {
    const rule = line && line[0];
    if (!rule) { invalid++; return; }
    withValidation++;
    let type = '';
    try { type = String(rule.getCriteriaType()); } catch (_) {}
    let values = [];
    try {
      const args = rule.getCriteriaValues() || [];
      values = Array.isArray(args[0]) ? args[0].map(String) : [];
    } catch (_) {}
    values.forEach(value => observed.add(value));
    let allowInvalid = true;
    try { allowInvalid = rule.getAllowInvalid() === true; } catch (_) {}
    if (type !== 'VALUE_IN_LIST' || allowInvalid || values.length !== allowed.length || allowed.some(value => !values.includes(value))) invalid++;
  });
  const admitted = Array.from(observed).sort();
  return { correcta: invalid === 0 && withValidation === rows, filas_inspeccionadas: rows, filas_con_validacion: withValidation,
    codigos_presentes: allowed.filter(value => observed.has(value)), codigos_actualmente_admitidos: admitted,
    codigos_faltantes: allowed.filter(value => !observed.has(value)), criterio: invalid ? 'INCOMPATIBLE' : 'VALUE_IN_LIST',
    filas_incompatibles: invalid };
}

function configF2HValorDiagnostico_(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.slice(0, 120);
  return typeof value === 'number' || typeof value === 'boolean' ? value : String(value).slice(0, 120);
}

function configF2HLeerForenseReglas_(ss, ctx) {
  const sheet = ss.getSheetByName('ReglasResponsables');
  if (!sheet) throw new Error('No existe la hoja ReglasResponsables.');
  const headers = sheet.getRange(1, 1, 1, DB.ReglasResponsables.length).getValues()[0];
  if (JSON.stringify(headers) !== JSON.stringify(DB.ReglasResponsables)) throw new Error('Los encabezados de ReglasResponsables no coinciden con el esquema 1.6.0; diagnóstico detenido sin escrituras.');
  const lastRow = sheet.getLastRow();
  const count = Math.max(0, lastRow - 1);
  const values = count ? sheet.getRange(2, 1, count, DB.ReglasResponsables.length).getValues() : [];
  const formulas = count ? sheet.getRange(2, 1, count, DB.ReglasResponsables.length).getFormulas() : [];
  const operations = ctxLeerTablaV18_(ctx, 'Operaciones');
  const profiles = ctxLeerTablaV18_(ctx, 'PerfilesProceso');
  const rows = [], anomalies = [], keys = new Map();
  let logical = 0, valid = 0, incomplete = 0, duplicateCount = 0, semanticEmpty = 0, unknownActions = 0;
  values.forEach((raw, index) => {
    const formulaRow = formulas[index] || [];
    const meaningfulColumns = ['operacion_id', 'accion', 'rol_responsable', 'alcance_tipo', 'alcance_id', 'hereda_de_accion']
      .map(name => DB.ReglasResponsables.indexOf(name));
    const hasConfigValue = meaningfulColumns.some(col => raw[col] !== '' && raw[col] !== null && raw[col] !== undefined);
    const hasTrueCheckbox = raw[DB.ReglasResponsables.indexOf('seleccion_manual')] === true || raw[DB.ReglasResponsables.indexOf('activo')] === true;
    const hasFormula = formulaRow.some(value => !!value);
    if (!hasConfigValue && !hasTrueCheckbox && !hasFormula) { semanticEmpty++; return; }
    logical++;
    const object = Object.fromEntries(DB.ReglasResponsables.map((header, i) => [header, raw[i]]));
    const rowNumber = index + 2;
    const reasons = [];
    if (!String(object.accion || '').trim()) reasons.push('accion_vacia');
    else if (!PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_.includes(String(object.accion).trim().toUpperCase())) {
      unknownActions++;
      reasons.push('accion_no_admitida');
    }
    try { procedimientosV19ValidarResponsabilidades_([object], operations, profiles); }
    catch (error) { reasons.push(String(error.message || error)); }
    const item = { fila: rowNumber, object, raw: raw.map(configF2HValorDiagnostico_), formulas: formulaRow.map((formula, i) => formula ? DB.ReglasResponsables[i] : '') };
    rows.push(item);
    if (item.formulas.filter(Boolean).length) reasons.push('formula_en_fila_de_configuracion');
    if (reasons.length) { incomplete++; anomalies.push(Object.assign(item, { razones: [...new Set(reasons)] })); }
    else {
      valid++;
      const legacy = procedimientosV19EsLegacyResponsabilidad_(object);
      const key = legacy ? 'LEGACY|' + object.operacion_id + '|' + object.accion : String(object.alcance_tipo || '') + '|' + String(object.alcance_id || '') + '|' + String(object.accion || '');
      if (keys.has(key)) {
        duplicateCount++;
        anomalies.push(Object.assign(item, { razones: ['duplicado_logico'], duplicado_de_fila: keys.get(key) }));
      } else keys.set(key, rowNumber);
    }
  });
  return { sheet, headers, lastRow, values, formulas, rows, anomalies, logical, valid, incomplete, duplicateCount, semanticEmpty, unknownActions };
}

function configF2HEsperadasResponsabilidades_(operations) {
  const expected = [];
  CONFIG_CONTINUIDAD_F2H_OPERACIONES_.forEach(operationId => {
    if (!operations.some(row => String(row.operacion_id) === operationId && row.activa === true)) return;
    CONFIG_CONTINUIDAD_F2H_ACCIONES_IT_.forEach(action => expected.push({ operacion_id: operationId, accion: action,
      rol_responsable: 'IT', seleccion_manual: false, alcance_tipo: 'OPERACION', alcance_id: operationId, activo: true, hereda_de_accion: '' }));
    CONFIG_CONTINUIDAD_F2H_ACCIONES_ADMIN_.forEach(action => expected.push({ operacion_id: operationId, accion: action,
      rol_responsable: configContinuidadF2HRolAdmin_(operationId), seleccion_manual: false, alcance_tipo: 'OPERACION',
      alcance_id: operationId, activo: true, hereda_de_accion: '' }));
  });
  return expected;
}

function configF2HEsIgualFila_(actual, expected) {
  return DB.ReglasResponsables.every(field => {
    const a = actual[field] === null || actual[field] === undefined ? '' : actual[field];
    const b = expected[field] === null || expected[field] === undefined ? '' : expected[field];
    return a === b;
  });
}

function configF2HForenseInterno_(ss, ctx) {
  const physical = configF2HLeerForenseReglas_(ss, ctx);
  const actionsValidation = configF2HValidacionAccionResumen_(ctx);
  const operations = ctxLeerTablaV18_(ctx, 'Operaciones');
  const expected = configF2HEsperadasResponsabilidades_(operations);
  const fase2hActions = new Set([...CONFIG_CONTINUIDAD_F2H_ACCIONES_IT_, ...CONFIG_CONTINUIDAD_F2H_ACCIONES_ADMIN_]);
  const matching = expected.map(rule => ({ rule, rows: physical.rows.filter(row => configF2HEsIgualFila_(row.object, rule)) }));
  const duplicated = matching.filter(item => item.rows.length > 1);
  const targetDuplicateExcess = duplicated.reduce((sum, item) => sum + item.rows.length - 1, 0);
  const completeTarget = matching.filter(item => item.rows.length === 1).length;
  const baseRulesValid = physical.rows.filter(row => !physical.anomalies.some(anomaly => anomaly.fila === row.fila) &&
    !fase2hActions.has(String(row.object.accion || '').trim().toUpperCase())).length;
  const targetedConflicts = expected.flatMap(rule => physical.rows.filter(row =>
    String(row.object.alcance_tipo || '').toUpperCase() === 'OPERACION' && String(row.object.alcance_id || '') === rule.operacion_id &&
    String(row.object.accion || '').toUpperCase() === rule.accion && !configF2HEsIgualFila_(row.object, rule))
    .map(row => ({ fila: row.fila, operacion_id: rule.operacion_id, accion: rule.accion, tipo: 'mismo_alcance_con_atributos_incompatibles' })));
  const pending = Math.max(0, matching.filter(item => item.rows.length === 0).length - new Set(targetedConflicts.map(row => row.operacion_id + '|' + row.accion)).size);
  const audit = ctxLeerTablaV18_(ctx, 'Auditoria');
  const intents = audit.filter(row => String(row.evento_id || '').startsWith(CONFIG_CONTINUIDAD_F2H_AUDIT_PREFIX_ + 'INTENT-' + CONFIG_CONTINUIDAD_F2H_AUDIT_PREFIX_ + 'RESP-'));
  const completions = audit.filter(row => String(row.evento_id || '').startsWith(CONFIG_CONTINUIDAD_F2H_AUDIT_PREFIX_ + 'RESP-') ||
    String(row.evento_id || '').startsWith(CONFIG_CONTINUIDAD_F2H_AUDIT_PREFIX_ + 'HITO-'));
  const milestones = ctxLeerTablaV18_(ctx, 'ReglasHitos');
  const profiles = ctxLeerTablaV18_(ctx, 'PerfilesProceso');
  let declarativeConfigValid = true, declarativeConfigError = '';
  try { procedimientosV19ValidarReglas_({ operaciones: operations, perfiles: profiles, ajustes: ctxLeerTablaV18_(ctx, 'AjustesPlantillas'),
    hitos: milestones, reglas_responsables: ctxLeerTablaV18_(ctx, 'ReglasResponsables'), sistemas: ctxLeerTablaV18_(ctx, 'Sistemas') }); }
  catch (error) { declarativeConfigValid = false; declarativeConfigError = String(error.message || error); }
  const baselineMilestones = CONFIG_CONTINUIDAD_F2H_OPERACIONES_.filter(operationId => milestones.some(row =>
    row.alcance_tipo === 'OPERACION' && row.alcance_id === operationId && row.tipo_movimiento === 'OFFBOARDING' &&
    row.hito_codigo === 'CONTINUIDAD_CUENTA' && row.condicion_codigo === 'CONTINUIDAD_SOLICITADA' &&
    row.rol_aprobador === 'JEFE_INMEDIATO' && row.aprobacion_requerida === true && row.activo === true)).length;
  const milestoneStatus = CONFIG_CONTINUIDAD_F2H_OPERACIONES_.map(operationId => ({ operacion_id: operationId,
    solicitud_inicial_preservada: milestones.some(row => row.alcance_tipo === 'OPERACION' && row.alcance_id === operationId &&
      row.tipo_movimiento === 'OFFBOARDING' && row.hito_codigo === 'CONTINUIDAD_CUENTA' && row.condicion_codigo === 'CONTINUIDAD_SOLICITADA' &&
      row.rol_aprobador === 'JEFE_INMEDIATO' && row.aprobacion_requerida === true && row.activo === true),
    reglas_hito_fase2h: milestones.filter(row => row.alcance_tipo === 'OPERACION' && row.alcance_id === operationId &&
      row.tipo_movimiento === 'OFFBOARDING' && row.hito_codigo === 'CONTINUIDAD_CUENTA' && CONFIG_CONTINUIDAD_F2H_CONDICIONES_.includes(row.condicion_codigo)).length }));
  const configRows = ctxLeerTablaV18_(ctx, 'Configuracion').filter(row => String(row.clave || '') === 'VERSION_DB');
  const allHitos = [];
  CONFIG_CONTINUIDAD_F2H_OPERACIONES_.forEach(operationId => CONFIG_CONTINUIDAD_F2H_CONDICIONES_.forEach(condition => allHitos.push(configContinuidadF2HReglaHito_(operationId, condition))));
  const expectedEvents = configContinuidadF2HEventos_({ filas_responsabilidades_propuestas: expected, filas_hitos_propuestas: allHitos }, { email: '' }, new Date(0));
  const expectedIntentRows = expectedEvents.map(event => Object.assign({}, event, { evento_id: CONFIG_CONTINUIDAD_F2H_AUDIT_PREFIX_ + 'INTENT-' + event.evento_id,
      accion: 'INTENCION:' + event.accion }));
  const expectedIntentIds = expectedIntentRows.map(row => row.evento_id);
  const intentById = new Map();
  audit.filter(row => expectedIntentIds.includes(String(row.evento_id || ''))).forEach(row => {
    const key = String(row.evento_id);
    if (!intentById.has(key)) intentById.set(key, []);
    intentById.get(key).push(row);
  });
  const intentsMatch = expectedIntentRows.filter(expectedIntent => {
    const matches = intentById.get(expectedIntent.evento_id) || [];
    if (matches.length !== 1) return false;
    const item = matches[0];
    if (String(item.accion || '') !== expectedIntent.accion || String(item.entidad || '') !== expectedIntent.entidad || String(item.entidad_id || '') !== expectedIntent.entidad_id) return false;
    try {
      const parsed = JSON.parse(String(item.valor_nuevo || '{}'));
      return JSON.stringify(parsed) === JSON.stringify(JSON.parse(expectedIntent.valor_nuevo));
    } catch (_) { return false; }
  }).length;
  const expectedIntentDuplicates = [...intentById.values()].filter(rows => rows.length > 1).length;
  const expectedCompletionIds = new Set(expectedIntentRows.map(row => row.evento_id.replace(CONFIG_CONTINUIDAD_F2H_AUDIT_PREFIX_ + 'INTENT-', '')));
  const expectedCompletionById = new Map(expectedIntentRows.map(row => [row.evento_id.replace(CONFIG_CONTINUIDAD_F2H_AUDIT_PREFIX_ + 'INTENT-', ''), row]));
  const completionGroups = new Map();
  completions.forEach(row => {
    const id = String(row.evento_id || '');
    if (!completionGroups.has(id)) completionGroups.set(id, []);
    completionGroups.get(id).push(row);
  });
  const inconsistentCompletions = completions.filter(row => {
    const id = String(row.evento_id || ''), expectedRow = expectedCompletionById.get(id);
    const linkedIntent = intentById.get(CONFIG_CONTINUIDAD_F2H_AUDIT_PREFIX_ + 'INTENT-' + id) || [];
    if (!expectedCompletionIds.has(id) || linkedIntent.length !== 1 || !expectedRow) return true;
    return String(row.accion || '') !== expectedRow.accion.replace(/^INTENCION:/, '') ||
      String(row.entidad || '') !== expectedRow.entidad || String(row.entidad_id || '') !== expectedRow.entidad_id ||
      String(row.valor_nuevo || '') !== String(expectedRow.valor_nuevo || '');
  }).length +
    [...completionGroups.values()].filter(group => group.length > 1).length;
  const allUnique = duplicated.length === 0 && physical.duplicateCount === 0;
  let motorActive = null, motorError = '';
  try { motorActive = procedimientosV19FlagActivo_(ctx); } catch (error) { motorError = String(error.message || error); }
  const versionValid = configRows.length === 1 && CONFIG_CONTINUIDAD_F2H_ESQUEMAS_COMPATIBLES_.includes(String(configRows[0].valor || ''));
  const safe = declarativeConfigValid && physical.incomplete === 0 && allUnique && targetedConflicts.length === 0 && actionsValidation.correcta && expectedIntentIds.length === intentsMatch && !expectedIntentDuplicates && !inconsistentCompletions &&
    versionValid && motorActive === false && !motorError;
  const incidentWindow = [];
  for (let rowNumber = 1029; rowNumber <= 1034; rowNumber++) {
    const index = rowNumber - 2;
    const raw = physical.values[index] || Array(DB.ReglasResponsables.length).fill('');
    const formulaRow = physical.formulas[index] || Array(DB.ReglasResponsables.length).fill('');
    incidentWindow.push({ fila: rowNumber, valores_A_H: raw.map(configF2HValorDiagnostico_),
      formulas_presentes_en: formulaRow.map((formula, col) => formula ? DB.ReglasResponsables[col] : '').filter(Boolean) });
  }
  return { solo_lectura: true, esquema: String(configRows[0] && configRows[0].valor || ''), esquema_requerido: DB_VERSION,
    version_valida: versionValid, motor_activo: motorActive,
    filas_logicas: physical.logical, filas_fisicas_hasta_ultima_relevante: physical.lastRow > 1 ? physical.lastRow - 1 : 0,
    filas_semanticamente_vacias: physical.semanticEmpty, reglas_validas: physical.valid,
    filas_genuinamente_incompletas: physical.incomplete, reglas_incompletas: physical.incomplete,
    filas_con_accion_desconocida: physical.unknownActions,
    numeros_fila_anomalias: physical.anomalies.slice(0, 30).map(row => row.fila),
    numeros_fila_anomalias_omitidos: Math.max(0, physical.anomalies.length - 30),
    reglas_fase2h_validas: completeTarget, reglas_fase2h_completadas_en_hoja: completeTarget,
    reglas_fase2h_pendientes: pending, reglas_fase2h_conflictivas: targetedConflicts.length, conflictos_muestra: targetedConflicts.slice(0, 8),
    duplicados: Math.max(physical.duplicateCount, targetDuplicateExcess),
    reglas_legacy_validas: physical.rows.filter(row => !physical.anomalies.some(a => a.fila === row.fila) && procedimientosV19EsLegacyResponsabilidad_(row.object)).length,
    reglas_originales_preservadas: baseRulesValid,
    reglas_originales_esperadas: 72,
    reglas_originales_conteo_coincide: baseRulesValid === 72,
    configuracion_declarativa_valida: declarativeConfigValid, error_configuracion_declarativa: declarativeConfigError,
    filas_sospechosas: physical.anomalies.slice(0, 12).map(row => ({ fila: row.fila, valores_A_H: row.raw,
      formulas_presentes_en: row.formulas.filter(Boolean), razones: row.razones, duplicado_de_fila: row.duplicado_de_fila || null })),
    filas_sospechosas_omitidas: Math.max(0, physical.anomalies.length - 12),
    ventana_incidente_filas_1029_1034: incidentWindow,
    validacion_columna_B: actionsValidation,
    hitos_iniciales_preservados: baselineMilestones, hitos_actuales: milestones.length, estado_hitos_por_operacion: milestoneStatus,
    intenciones_fase2h_responsabilidades: intents.length, intenciones_coincidentes_con_plan: intentsMatch,
    intenciones_esperadas: expectedIntentIds.length, intenciones_identificadas: intentById.size,
    intenciones_duplicadas: expectedIntentDuplicates, auditorias_completadas: completions.length,
    intenciones_no_equivalen_a_escrituras_completadas: true,
    intenciones_muestra: expectedIntentRows.filter(row => intentById.has(row.evento_id)).slice(0, 8).map(row => ({ evento_id: row.evento_id, accion: row.accion, entidad_id: row.entidad_id })),
    auditorias_completadas_inconsistentes: inconsistentCompletions,
    recuperacion_automatica_segura: safe, recuperacion_bloqueada_por: [
      ...(physical.incomplete ? ['filas incompletas o anómalas sin identidad de recuperación demostrable'] : []),
      ...(!declarativeConfigValid ? ['validación declarativa falló: ' + declarativeConfigError] : []),
      ...(!allUnique ? ['duplicados lógicos'] : []), ...(targetedConflicts.length ? ['reglas objetivo incompatibles'] : []), ...(!actionsValidation.correcta ? ['validación física desactualizada'] : []),
      ...(intentsMatch !== expectedIntentIds.length ? ['intenciones ausentes, duplicadas o inconsistentes'] : []),
      ...(inconsistentCompletions ? ['auditoría de finalización duplicada o sin intención correspondiente'] : []),
      ...(!versionValid ? ['VERSION_DB ausente, duplicada o distinta'] : []), ...(motorActive === true ? ['motor activo'] : []), ...(motorError ? [motorError] : [])],
    advertencia: 'La celda donde Sheets reportó la validación identifica el rechazo, no prueba qué filas quedaron escritas. No se atribuyen filas por número ni solo por acción vacía.' };
}

/** Diagnóstico forense ADMIN, lectura directa de ReglasResponsables y sin escrituras. */
function diagnosticarInterrupcionContinuidadFase2HV19() {
  authExigirAdminGlobal_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('No existe un Spreadsheet activo.');
  const result = configF2HForenseInterno_(ss, ctxCrearV18_());
  Logger.log(JSON.stringify(result));
  return result;
}

function configF2HValidarEsquemaYMotor_(ctx) {
  const versions = ctxLeerTablaV18_(ctx, 'Configuracion').filter(row => String(row.clave || '') === 'VERSION_DB');
  if (versions.length !== 1 || !CONFIG_CONTINUIDAD_F2H_ESQUEMAS_COMPATIBLES_.includes(String(versions[0].valor || '').trim())) throw new Error('Se requiere VERSION_DB 1.6.0 o 1.7.0.');
  if (JSON.stringify(ctxCabecerasV18_(ctx, 'ReglasResponsables')) !== JSON.stringify(DB.ReglasResponsables)) throw new Error('Encabezados de ReglasResponsables incorrectos.');
  if (procedimientosV19FlagActivo_(ctx)) throw new Error('PROCEDIMIENTOS_V19_ACTIVO debe permanecer en NO.');
}

/** Identifica espacios de cola verdaderamente vacíos y calcula el rango que se escribirá. */
function configF2HMedirCapacidadHoja_(ss, ctx, table, needed, physicalRules, options) {
  const sheet = ss.getSheetByName(table);
  if (!sheet) throw new Error('No existe la hoja ' + table + '.');
  const allowedActionCodes = PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_;
  const acceptedValidationLists = [allowedActionCodes];
  if (options && options.aceptarValidacionAnteriorSalidaEfectiva === true) {
    acceptedValidationLists.push(allowedActionCodes.filter(code => code !== 'CONFIRMAR_SALIDA_EFECTIVA'));
  }
  const maxRows = sheet.getMaxRows();
  const lastContentRow = sheet.getLastRow();
  const rowsToInspect = Math.max(0, maxRows - 1);
  const values = rowsToInspect ? sheet.getRange(2, 1, rowsToInspect, DB[table].length).getValues() : [];
  const formulas = rowsToInspect ? sheet.getRange(2, 1, rowsToInspect, DB[table].length).getFormulas() : [];
  const booleanColumns = table === 'ReglasResponsables' ? ['seleccion_manual', 'activo'] : ['aprobacion_requerida', 'activo'];
  const booleanIndexes = booleanColumns.map(name => DB[table].indexOf(name)).filter(index => index >= 0);
  const isSemanticallyEmpty = (row, formulaRow) => {
    if ((formulaRow || []).some(Boolean)) return false;
    return (row || []).every((value, index) => value === '' || value === null || value === undefined ||
      (booleanIndexes.includes(index) && value === false));
  };
  let lastValidConfigRow = 1;
  const integrityProblems = [];
  if (table === 'ReglasResponsables') {
    const physical = physicalRules || configF2HLeerForenseReglas_(ss, ctx);
    if (physical.incomplete || physical.duplicateCount) integrityProblems.push('ReglasResponsables contiene ' + physical.incomplete + ' filas inválidas y ' + physical.duplicateCount + ' duplicados.');
    physical.rows.forEach(item => { lastValidConfigRow = Math.max(lastValidConfigRow, item.fila); });
  } else {
    const input = { operaciones: ctxLeerTablaV18_(ctx, 'Operaciones'), perfiles: ctxLeerTablaV18_(ctx, 'PerfilesProceso'),
      ajustes: ctxLeerTablaV18_(ctx, 'AjustesPlantillas'), reglas_responsables: ctxLeerTablaV18_(ctx, 'ReglasResponsables'),
      sistemas: ctxLeerTablaV18_(ctx, 'Sistemas'), hitos: [] };
    values.forEach((row, index) => {
      const formulaRow = formulas[index] || [];
      if (isSemanticallyEmpty(row, formulaRow)) return;
      const rowNumber = index + 2;
      if (formulaRow.some(Boolean)) {
        integrityProblems.push('ReglasHitos contiene fórmula en fila ' + rowNumber + '.');
        return;
      }
      const candidate = Object.fromEntries(DB[table].map((header, column) => [header, row[column]]));
      try {
        procedimientosV19ValidarReglas_(Object.assign({}, input, { hitos: [candidate] }));
        lastValidConfigRow = Math.max(lastValidConfigRow, rowNumber);
      } catch (error) { integrityProblems.push('ReglasHitos fila ' + rowNumber + ' inválida: ' + String(error.message || error)); }
    });
  }
  const semanticEmpty = values.reduce((count, row, index) => count + (isSemanticallyEmpty(row, formulas[index]) ? 1 : 0), 0);
  const firstWriteRow = lastValidConfigRow + 1;
  const availablePhysical = Math.max(0, maxRows - firstWriteRow + 1);
  const inspectCount = Math.min(Math.max(0, needed), availablePhysical);
  const targetValues = inspectCount ? sheet.getRange(firstWriteRow, 1, inspectCount, DB[table].length).getValues() : [];
  const targetFormulas = inspectCount ? sheet.getRange(firstWriteRow, 1, inspectCount, DB[table].length).getFormulas() : [];
  let targetOccupiedCells = 0, targetFormulaCells = 0, targetValidationGaps = 0, targetValidationConflicts = 0;
  const targetRowsWithContent = [], incompatibleRows = [];
  targetValues.forEach((row, offset) => {
    const formulaRow = targetFormulas[offset] || [];
    let occupied = false;
    row.forEach((value, column) => {
      const formula = formulaRow[column];
      if (formula) { targetFormulaCells++; occupied = true; }
      else if (value !== '' && value !== null && value !== undefined &&
        !(booleanIndexes.includes(column) && value === false)) { targetOccupiedCells++; occupied = true; }
    });
    if (occupied) {
      incompatibleRows.push(firstWriteRow + offset);
      if (targetRowsWithContent.length < 8) targetRowsWithContent.push(firstWriteRow + offset);
    }
  });
  if (table === 'ReglasResponsables' && inspectCount) {
    const validations = sheet.getRange(firstWriteRow, DB[table].indexOf('accion') + 1, inspectCount, 1).getDataValidations();
    const allowed = allowedActionCodes;
    validations.forEach((line, offset) => {
      const rule = line && line[0];
      if (!rule) { targetValidationGaps++; incompatibleRows.push(firstWriteRow + offset); return; }
      let type = '', codes = [], permitsInvalid = true;
      try { type = String(rule.getCriteriaType()); } catch (_) {}
      try { const criteria = rule.getCriteriaValues() || []; codes = Array.isArray(criteria[0]) ? criteria[0].map(String) : []; } catch (_) {}
      try { permitsInvalid = rule.getAllowInvalid() === true; } catch (_) {}
      const matchesKnownList = acceptedValidationLists.some(candidate => candidate.length === codes.length && candidate.every(code => codes.includes(code)));
      if (type !== 'VALUE_IN_LIST' || permitsInvalid || !matchesKnownList) {
        targetValidationConflicts++;
        incompatibleRows.push(firstWriteRow + offset);
      }
    });
  }
  const uniqueIncompatible = [...new Set(incompatibleRows)].sort((a, b) => a - b);
  let available = 0;
  for (let offset = 0; offset < availablePhysical; offset++) {
    const absoluteRow = firstWriteRow + offset;
    if (uniqueIncompatible.includes(absoluteRow)) break;
    const valuesRow = values[absoluteRow - 2] || [];
    const formulasRow = formulas[absoluteRow - 2] || [];
    if (!isSemanticallyEmpty(valuesRow, formulasRow)) break;
    available++;
  }
  const selectedCount = Math.min(Math.max(0, needed), available);
  const lastWriteRow = selectedCount ? firstWriteRow + selectedCount - 1 : firstWriteRow - 1;
  const sufficient = selectedCount === needed;
  const configurationIntegritySafe = integrityProblems.length === 0;
  const selectedValidations = table === 'ReglasResponsables' && selectedCount
    ? sheet.getRange(firstWriteRow, DB[table].indexOf('accion') + 1, selectedCount, 1).getDataValidations() : [];
  const selectedValidationCodesSafe = table !== 'ReglasResponsables' || selectedValidations.every(line => {
    const rule = line && line[0];
    if (!rule) return false;
    let type = '', codes = [], allowInvalid = true;
    try { type = String(rule.getCriteriaType()); } catch (_) {}
    try { const criteria = rule.getCriteriaValues() || []; codes = Array.isArray(criteria[0]) ? criteria[0].map(String) : []; } catch (_) {}
    try { allowInvalid = rule.getAllowInvalid() === true; } catch (_) {}
    return !allowInvalid && type === 'VALUE_IN_LIST' && acceptedValidationLists.some(candidate => candidate.length === codes.length && candidate.every(code => codes.includes(code)));
  });
  const selectedValidationsSafe = table !== 'ReglasResponsables' || (selectedValidations.length === selectedCount && selectedValidationCodesSafe);
  return { hoja: table, filas_fisicas: maxRows, ultima_fila_con_contenido: lastContentRow,
    ultima_fila_configuracion_valida: lastValidConfigRow, filas_semanticamente_vacias: semanticEmpty,
    integridad_configuracion_segura: configurationIntegritySafe,
    filas_logicamente_ocupadas: values.length - semanticEmpty, filas_reutilizables_contiguas: available,
    filas_incompatibles_muestra: uniqueIncompatible.slice(0, 8), problemas_integridad: integrityProblems.slice(0, 8),
    fila_inicial_escritura: firstWriteRow, fila_final_escritura: lastWriteRow,
    filas_destino: Array.from({ length: selectedCount }, (_, index) => firstWriteRow + index),
    reglas_pendientes: needed, capacidad_disponible_algoritmo_actual: available,
    validacion_destino_admite_accion_salida_efectiva: table !== 'ReglasResponsables' || selectedValidationCodesSafe,
    filas_adicionales_necesarias: Math.max(0, needed - available), capacidad_fisica_suficiente: sufficient && selectedValidationsSafe,
    condicion_preflight_bloqueante: sufficient && selectedValidationsSafe && configurationIntegritySafe ? '' : (integrityProblems.length ? integrityProblems[0] : (!selectedValidationsSafe ? 'validación relevante incompatible en el rango seleccionado.' :
      (uniqueIncompatible.length ? 'el rango de cola contiene datos, fórmulas o validaciones incompatibles antes de completar las filas requeridas.' :
        'filas pendientes exceden las filas físicas reutilizables desde la última regla válida.'))),
    riesgo_rango_objetivo: { filas_existentes_inspeccionadas: inspectCount, celdas_con_datos: targetOccupiedCells,
      celdas_con_formulas: targetFormulaCells, filas_con_contenido_muestra: targetRowsWithContent,
      celdas_sin_validacion_en_columna_accion: targetValidationGaps,
      celdas_con_validacion_incompatible_en_columna_accion: targetValidationConflicts,
      filas_incompatibles_muestra: uniqueIncompatible.slice(0, 8) } };
}

/** ADMIN, solo lectura: desglosa la capacidad que exige el preflight de recuperación. */
function diagnosticarCapacidadRecuperacionContinuidadFase2HV19() {
  authExigirAdminGlobal_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('No existe un Spreadsheet activo.');
  const ctx = ctxCrearV18_();
  const plan = configContinuidadF2HPlanificar_(ctx);
  const rulesSheet = ss.getSheetByName('ReglasResponsables');
  if (!rulesSheet) throw new Error('No existe la hoja ReglasResponsables.');
  const physicalRules = configF2HLeerForenseReglas_(ss, ctx);
  const capacityRules = configF2HMedirCapacidadHoja_(ss, ctx, 'ReglasResponsables', plan.filas_responsabilidades_propuestas.length, physicalRules);
  const capacityMilestones = configF2HMedirCapacidadHoja_(ss, ctx, 'ReglasHitos', plan.filas_hitos_propuestas.length);
  const result = { solo_lectura: true, reglas_responsables: capacityRules, reglas_hitos: capacityMilestones,
    integridad_logica_segura: plan.errores_total === 0 && plan.conflictos_total === 0 &&
      physicalRules.incomplete === 0 && physicalRules.duplicateCount === 0, motor_activo: plan.motor_activo,
    errores_plan: plan.errores, conflictos_plan: plan.conflictos,
    integridad_filas_y_configuracion_segura: capacityRules.integridad_configuracion_segura && capacityMilestones.integridad_configuracion_segura,
    bloqueo_preflight: !capacityRules.capacidad_fisica_suficiente || !capacityMilestones.capacidad_fisica_suficiente ||
      !capacityRules.integridad_configuracion_segura || !capacityMilestones.integridad_configuracion_segura,
    nota_capacidad: 'La capacidad y el rango se calculan desde la última regla válida; filas semánticamente vacías con FALSE son reutilizables si no contienen fórmulas ni otros datos y conservan validación compatible.' };
  Logger.log(JSON.stringify(result));
  return result;
}

function configF2HValidarPreflightEscritura_(ctx, plan) {
  configF2HValidarEsquemaYMotor_(ctx);
  if (!configF2HValidacionAccionResumen_(ctx).correcta) throw new Error('Preflight: la validación física de ReglasResponsables.accion no admite todas las acciones; no se escribió nada.');
  const rules = ctxLeerTablaV18_(ctx, 'ReglasResponsables');
  const operations = ctxLeerTablaV18_(ctx, 'Operaciones');
  const profiles = ctxLeerTablaV18_(ctx, 'PerfilesProceso');
  procedimientosV19ValidarResponsabilidades_(rules, operations, profiles);
  const activeSpreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!activeSpreadsheet) throw new Error('Preflight: no existe Spreadsheet activo; no se escribió nada.');
  const physicalRules = configF2HLeerForenseReglas_(activeSpreadsheet, ctx);
  if (physicalRules.incomplete || physicalRules.duplicateCount) throw new Error('Preflight: ReglasResponsables tiene filas incompletas, fórmulas o duplicados; no se escribió nada.');
  const allowed = new Set(PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_);
  const invalidProposed = plan.filas_responsabilidades_propuestas.filter(row => !allowed.has(String(row.accion || '')));
  if (invalidProposed.length) throw new Error('Preflight: el plan contiene acciones no admitidas: ' + invalidProposed.map(row => row.accion || '(vacía)').join(', '));
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const targets = {
    reglas: configF2HMedirCapacidadHoja_(ss, ctx, 'ReglasResponsables', plan.filas_responsabilidades_propuestas.length, physicalRules),
    hitos: configF2HMedirCapacidadHoja_(ss, ctx, 'ReglasHitos', plan.filas_hitos_propuestas.length)
  };
  if (!targets.reglas.capacidad_fisica_suficiente || !targets.hitos.capacidad_fisica_suficiente ||
      !targets.reglas.integridad_configuracion_segura || !targets.hitos.integridad_configuracion_segura) {
    throw new Error('Preflight: no hay un rango de cola contiguo, vacío y validado suficiente en ReglasResponsables o ReglasHitos; no se escribió nada.');
  }
  return targets;
}

/** Revalida y escribe solo en el rango exacto devuelto por el preflight bajo lock. */
function configF2HEscribirDestino_(ctx, table, objects, capacity) {
  if (!objects.length) return { firstRow: null, lastRow: null };
  if (!capacity || !capacity.capacidad_fisica_suficiente || capacity.filas_destino.length !== objects.length) {
    throw new Error('El destino de ' + table + ' no coincide con el rango validado; no se escribió.');
  }
  const firstRow = capacity.filas_destino[0];
  const lastRow = capacity.filas_destino[capacity.filas_destino.length - 1];
  if (lastRow > ctxHojaV18_(ctx, table).getMaxRows()) throw new Error('El rango destino excede las filas físicas de ' + table + '.');
  const sheet = ctxHojaV18_(ctx, table);
  const range = sheet.getRange(firstRow, 1, objects.length, DB[table].length);
  const current = range.getValues(), formulas = range.getFormulas();
  const checkboxIndexes = (table === 'ReglasResponsables' ? ['seleccion_manual', 'activo'] : ['aprobacion_requerida', 'activo'])
    .map(name => DB[table].indexOf(name)).filter(index => index >= 0);
  const occupied = current.some((row, rowIndex) => row.some((value, column) =>
    !!(formulas[rowIndex] && formulas[rowIndex][column]) ||
    (value !== '' && value !== null && value !== undefined && !(checkboxIndexes.includes(column) && value === false))));
  if (occupied) throw new Error('El rango destino de ' + table + ' cambió después del preflight; no se sobrescribieron datos.');
  if (table === 'ReglasResponsables') {
    const validations = sheet.getRange(firstRow, DB[table].indexOf('accion') + 1, objects.length, 1).getDataValidations();
    const allowed = PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_;
    const invalid = validations.some(line => {
      const rule = line && line[0];
      if (!rule) return true;
      let type = '', codes = [], allowInvalid = true;
      try { type = String(rule.getCriteriaType()); } catch (_) {}
      try { const criteria = rule.getCriteriaValues() || []; codes = Array.isArray(criteria[0]) ? criteria[0].map(String) : []; } catch (_) {}
      try { allowInvalid = rule.getAllowInvalid() === true; } catch (_) {}
      return type !== 'VALUE_IN_LIST' || allowInvalid || codes.length !== allowed.length || allowed.some(code => !codes.includes(code));
    });
    if (invalid) throw new Error('La validación de acciones cambió después del preflight; no se escribió ReglasResponsables.');
  }
  const headers = ctxCabecerasV18_(ctx, table);
  const rows = objects.map(object => headers.map(header => object[header] === undefined || object[header] === null ? '' : object[header]));
  ctxEscribirRangoV18_(ctx, table, firstRow, 1, rows);
  return { firstRow, lastRow };
}

/** Previsualiza la reparación exclusiva de la validación de ReglasResponsables.accion. */
function previsualizarReparacionValidacionContinuidadFase2HV19() {
  authExigirAdminGlobal_();
  const ctx = ctxCrearV18_();
  const errors = [], warnings = [];
  const configRows = ctxLeerTablaV18_(ctx, 'Configuracion').filter(row => String(row.clave || '') === 'VERSION_DB');
  const version = configRows.length === 1 ? String(configRows[0].valor || '').trim() : '';
  if (configRows.length !== 1 || !CONFIG_CONTINUIDAD_F2H_ESQUEMAS_COMPATIBLES_.includes(version)) errors.push('Se requiere VERSION_DB 1.6.0 o 1.7.0.');
  const headersCorrect = JSON.stringify(ctxCabecerasV18_(ctx, 'ReglasResponsables')) === JSON.stringify(DB.ReglasResponsables);
  if (!headersCorrect) errors.push('Encabezados de ReglasResponsables incorrectos.');
  let motorActivo = null;
  try { motorActivo = procedimientosV19FlagActivo_(ctx); }
  catch (error) { errors.push('No se pudo verificar PROCEDIMIENTOS_V19_ACTIVO: ' + error.message); }
  if (motorActivo === true) errors.push('PROCEDIMIENTOS_V19_ACTIVO debe permanecer en NO.');
  if (motorActivo === false) warnings.push('El motor V1.9 está desactivado.');

  const sheet = ctxHojaV18_(ctx, 'ReglasResponsables');
  const validation = configF2HValidacionAccionResumen_(ctx);
  const rowsAffected = Math.max(0, sheet.getMaxRows() - 1);
  if (rowsAffected < 1) errors.push('No hay filas físicas disponibles para la validación.');
  if (validation.mensaje) errors.push(validation.mensaje);
  const allowed = PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_.slice();
  const currentCodes = validation.codigos_actualmente_admitidos || [];
  const unknownCodes = currentCodes.filter(code => !allowed.includes(code));
  if (unknownCodes.length) errors.push('La validación contiene códigos no catalogados que requieren revisión: ' + unknownCodes.join(', '));
  const changes = validation.correcta ? [] : [{ rango: 'ReglasResponsables!B2:B' + sheet.getMaxRows(),
    criterio: 'VALUE_IN_LIST', codigos: allowed, permitir_valores_invalidos: false }];
  if (!validation.correcta && !validation.mensaje) warnings.push('La validación física está incompleta o desactualizada y requiere reparación.');
  if (validation.filas_incompatibles) warnings.push('La cantidad de filas incompatibles con la validación propuesta es ' + validation.filas_incompatibles + '.');
  const result = { solo_lectura: true, apta_para_reparar: errors.length === 0, esquema_instalado: version,
    esquema_requerido: DB_VERSION, motor_activo: motorActivo, rango_objetivo: 'ReglasResponsables!B2:B' + sheet.getMaxRows(),
    filas_inspeccionadas: rowsAffected, filas_afectadas: validation.filas_incompatibles || 0,
    codigos_actualmente_admitidos: currentCodes, codigos_faltantes: validation.codigos_faltantes || allowed,
    codigos_que_conservara: currentCodes.filter(code => allowed.includes(code)), codigos_adicionales_no_catalogados: unknownCodes,
    codigos_que_admitira_despues: allowed, cambios_propuestos: changes, validacion_actual: validation, contenidos_modificados: 0,
    auditoria_modificada: false, errores: errors, advertencias: warnings };
  Logger.log(JSON.stringify(result));
  return result;
}

/** Repara solo la validación de datos de ReglasResponsables!B2:B; no cambia valores ni formatos. */
function repararValidacionContinuidadFase2HV19() {
  authExigirAdminGlobal_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('El sistema está procesando otra operación.');
  try {
    authExigirAdminGlobal_();
    const ctx = ctxCrearV18_();
    configF2HValidarEsquemaYMotor_(ctx);
    const sheet = ctxHojaV18_(ctx, 'ReglasResponsables');
    const numberRows = sheet.getMaxRows() - 1;
    if (numberRows < 1) throw new Error('No hay filas físicas disponibles para instalar la validación.');
    const current = configF2HValidacionAccionResumen_(ctx);
    if (!current.correcta) {
      const rule = SpreadsheetApp.newDataValidation().requireValueInList(PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_, true).setAllowInvalid(false).build();
      sheet.getRange(2, 2, numberRows, 1).setDataValidation(rule);
    }
    const verified = configF2HValidacionAccionResumen_(ctx);
    if (!verified.correcta) throw new Error('La validación se aplicó, pero la verificación posterior falló. No se modificaron contenidos.');
    return { accion: current.correcta ? 'SIN_CAMBIOS' : 'VALIDACION_REPARADA', rango: 'B2:B' + sheet.getMaxRows(),
      codigos_permitidos: PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_.length, contenidos_modificados: 0, validacion_verificada: true };
  } finally { lock.releaseLock(); }
}

function previsualizarRecuperacionContinuidadFase2HV19() {
  authExigirAdminGlobal_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('No existe un Spreadsheet activo.');
  const ctx = ctxCrearV18_();
  const report = configF2HForenseInterno_(ss, ctx);
  const plan = configContinuidadF2HPlanificar_(ctx);
  const capacityRules = configF2HMedirCapacidadHoja_(ss, ctx, 'ReglasResponsables', plan.filas_responsabilidades_propuestas.length);
  const capacityMilestones = configF2HMedirCapacidadHoja_(ss, ctx, 'ReglasHitos', plan.filas_hitos_propuestas.length);
  const physicalCapacity = capacityRules.capacidad_fisica_suficiente && capacityMilestones.capacidad_fisica_suficiente;
  const targetIntegrity = capacityRules.integridad_configuracion_segura && capacityMilestones.integridad_configuracion_segura;
  const capacityBlocks = [capacityRules, capacityMilestones].filter(item => !item.capacidad_fisica_suficiente)
    .map(item => item.hoja + ': requiere ' + item.reglas_pendientes + ', disponibles ' + item.capacidad_disponible_algoritmo_actual +
      '; faltan ' + item.filas_adicionales_necesarias + ' filas físicas.');
  const logicalIntegrity = report.recuperacion_automatica_segura && plan.errores_total === 0 && plan.conflictos_total === 0;
  const safe = logicalIntegrity && targetIntegrity && physicalCapacity;
  const result = { solo_lectura: true, integridad_logica_segura: logicalIntegrity, capacidad_fisica_suficiente: physicalCapacity,
    integridad_filas_y_configuracion_segura: targetIntegrity,
    capacidad: { reglas_responsables: capacityRules, reglas_hitos: capacityMilestones }, recuperacion_automatica_segura: safe,
    reglas_completas_reconocidas: report.reglas_fase2h_validas, reglas_pendientes: report.reglas_fase2h_pendientes,
    filas_sospechosas: report.filas_sospechosas, bloqueos: report.recuperacion_bloqueada_por.concat(capacityBlocks, plan.errores, plan.conflictos),
    nota_capacidad: 'La capacidad usa la cola contigua después de la última regla válida; filas semánticamente vacías con FALSE son reutilizables y getLastRow() no determina el destino. La integridad lógica y física se informan por separado.',
    accion_recomendada: safe ? 'Puede reintentarse la aplicación idempotente bajo lock.' : 'No reintentar: revisar integridad lógica y capacidad física por separado.' };
  Logger.log(JSON.stringify({ solo_lectura: result.solo_lectura, recuperacion_automatica_segura: result.recuperacion_automatica_segura,
    integridad_logica_segura: result.integridad_logica_segura, capacidad_fisica_suficiente: result.capacidad_fisica_suficiente,
    integridad_filas_y_configuracion_segura: result.integridad_filas_y_configuracion_segura,
    capacidad: Object.fromEntries(Object.entries(result.capacidad).map(([key, item]) => [key, { filas_fisicas: item.filas_fisicas,
      ultima_fila_con_contenido: item.ultima_fila_con_contenido, ultima_fila_configuracion_valida: item.ultima_fila_configuracion_valida,
      filas_semanticamente_vacias: item.filas_semanticamente_vacias, fila_inicial_escritura: item.fila_inicial_escritura,
      fila_final_escritura: item.fila_final_escritura, reglas_pendientes: item.reglas_pendientes,
      capacidad_disponible_algoritmo_actual: item.capacidad_disponible_algoritmo_actual,
      filas_adicionales_necesarias: item.filas_adicionales_necesarias, capacidad_fisica_suficiente: item.capacidad_fisica_suficiente,
      riesgo_rango_objetivo: item.riesgo_rango_objetivo, condicion_preflight_bloqueante: item.condicion_preflight_bloqueante }])),
    nota_capacidad: result.nota_capacidad,
    reglas_completas_reconocidas: result.reglas_completas_reconocidas, reglas_pendientes: result.reglas_pendientes,
    filas_sospechosas: result.filas_sospechosas.length, bloqueos: result.bloqueos.slice(0, 6),
    bloqueos_omitidos: Math.max(0, result.bloqueos.length - 6), accion_recomendada: result.accion_recomendada }));
  return result;
}

/**
 * Previsualización de residuos sin limpiar datos. La intención auditada prueba
 * el plan, pero no asigna una fila física a una regla. Si más de una acción
 * puede corresponder a una fila parcial, la limpieza queda bloqueada.
 */
function previsualizarLimpiezaResiduoContinuidadFase2HV19() {
  authExigirAdminGlobal_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('No existe un Spreadsheet activo.');
  const ctx = ctxCrearV18_();
  const forensic = configF2HForenseInterno_(ss, ctx);
  const physical = configF2HLeerForenseReglas_(ss, ctx);
  const operations = ctxLeerTablaV18_(ctx, 'Operaciones');
  const expected = configF2HEsperadasResponsabilidades_(operations);
  const anomalies = physical.anomalies.map(row => {
    const values = row.raw;
    const operationId = String(values[DB.ReglasResponsables.indexOf('operacion_id')] || '').trim();
    const actionValue = String(values[DB.ReglasResponsables.indexOf('accion')] || '').trim();
    const candidates = actionValue ? [] : expected.filter(rule => rule.operacion_id === operationId &&
      values[DB.ReglasResponsables.indexOf('rol_responsable')] === '' &&
      values[DB.ReglasResponsables.indexOf('alcance_tipo')] === '' &&
      values[DB.ReglasResponsables.indexOf('alcance_id')] === '' &&
      values[DB.ReglasResponsables.indexOf('hereda_de_accion')] === '' &&
      values[DB.ReglasResponsables.indexOf('seleccion_manual')] === false);
    return { fila: row.fila, valores_A_H: values, formulas: row.formulas.filter(Boolean),
      candidatos_de_regla_por_campos_no_vacios: candidates.map(rule => rule.accion),
      atribucion_probada: false, requiere_comparacion_con_respaldo: candidates.length !== 1 || !forensic.recuperacion_automatica_segura };
  });
  const ambiguousSample = anomalies.filter(row => row.requiere_comparacion_con_respaldo).slice(0, 8)
    .map(row => row.fila + ' (' + row.candidatos_de_regla_por_campos_no_vacios.length + ' candidatas)');
  const result = { solo_lectura: true, limpieza_automatica_segura: false, filas_anomalas: anomalies.slice(0, 12),
    filas_anomalas_total: anomalies.length, filas_anomalas_omitidas: Math.max(0, anomalies.length - 12),
    intenciones_identifican_plan_no_filas: true,
    filas_ambiguas_muestra: ambiguousSample,
    motivo_bloqueo: 'El ledger registra las reglas previstas, pero no contiene números de fila ni prueba qué celdas alcanzó setValues antes del rechazo. Ninguna fila se atribuye solo por posición o por acción vacía.',
    comprobacion_manual_requerida: 'Comparar A:H y fórmulas de cada fila candidata contra una copia de seguridad anterior al intento, o contra un registro previo verificable de esa fila. Confirmar que estaba vacía y que ningún proceso/persona la editó después. Si no existe ese respaldo/evidencia, no limpiar automáticamente.',
    modificaciones: 0 };
  Logger.log(JSON.stringify({ solo_lectura: result.solo_lectura, limpieza_automatica_segura: result.limpieza_automatica_segura,
    filas_anomalas_total: result.filas_anomalas_total, filas_anomalas_omitidas: result.filas_anomalas_omitidas,
    filas_muestra: result.filas_anomalas.slice(0, 8).map(row => row.fila), filas_ambiguas_muestra: result.filas_ambiguas_muestra,
    intenciones_identifican_plan_no_filas: result.intenciones_identifican_plan_no_filas, motivo_bloqueo: result.motivo_bloqueo,
    comprobacion_manual_requerida: result.comprobacion_manual_requerida, modificaciones: result.modificaciones }));
  return result;
}

const CONFIG_F2H_RESIDUO_A1032_INTENT_ID_ = 'CFG-F2H-CLEAN-A1032-INTENT';
const CONFIG_F2H_RESIDUO_A1032_DONE_ID_ = 'CFG-F2H-CLEAN-A1032-DONE';
const CONFIG_F2H_RESIDUO_A1032_MOTIVO_ = 'Limpieza limitada del valor residual A1032. Evidencia manual aportada por el usuario: en el historial de versiones, la hoja terminaba en fila 1030 el 21/10/2026 16:54; tras la ejecución fallida del 22/10/2026 10:33, A1032 quedó como SV-SS y las otras celdas coinciden con el patrón documentado. El código no puede verificar si hubo ediciones posteriores.';

function configF2HEvaluarLimpiezaResiduoConfirmado_(ss, ctx) {
  const errors = [], warnings = [
    'La atribución histórica proviene de la comprobación manual del historial de versiones aportada por el usuario; el código no puede demostrar que no hubo ediciones posteriores.'
  ];
  const sheet = ss && ss.getSheetByName('ReglasResponsables');
  if (!sheet) throw new Error('No existe la hoja ReglasResponsables.');
  const rowRange = sheet.getRange(1032, 1, 1, DB.ReglasResponsables.length);
  const values = rowRange.getValues()[0];
  const formulas = rowRange.getFormulas()[0];
  const index = Object.fromEntries(DB.ReglasResponsables.map((name, i) => [name, i]));
  const physical = configF2HLeerForenseReglas_(ss, ctx);
  const forensic = configF2HForenseInterno_(ss, ctx);
  const validation = configF2HValidacionAccionResumen_(ctx);
  let schemaReady = true, motorActivo = null;
  try { configF2HValidarEsquemaYMotor_(ctx); motorActivo = false; }
  catch (error) {
    const message = String(error.message || error);
    if (message.indexOf('PROCEDIMIENTOS_V19_ACTIVO') >= 0) motorActivo = true;
    schemaReady = false;
    errors.push(message);
  }
  const expectedRow1031 = { operacion_id: 'SV-SS', accion: 'ASEGURAR_ACCESO_PERSONAL', rol_responsable: 'IT',
    seleccion_manual: false, alcance_tipo: 'OPERACION', alcance_id: 'SV-SS', activo: true, hereda_de_accion: '' };
  const previousRow = physical.values[1029] || [];
  const previousObject = Object.fromEntries(DB.ReglasResponsables.map((name, i) => [name, previousRow[i]]));
  const previousFormulas = physical.formulas[1029] || [];
  const previousRuleOk = configF2HEsIgualFila_(previousObject, expectedRow1031) && previousFormulas.every(value => !value);
  if (!previousRuleOk) errors.push('La regla válida de la fila 1031 no coincide exactamente o contiene fórmulas.');

  const noFormula = formulas.every(value => !value);
  const blank = value => value === '' || value === null || value === undefined;
  const residuePattern = values[index.operacion_id] === 'SV-SS' && blank(values[index.accion]) && blank(values[index.rol_responsable]) &&
    values[index.seleccion_manual] === false && blank(values[index.alcance_tipo]) && blank(values[index.alcance_id]) &&
    values[index.activo] === false && blank(values[index.hereda_de_accion]);
  const cleanPattern = blank(values[index.operacion_id]) && blank(values[index.accion]) && blank(values[index.rol_responsable]) &&
    values[index.seleccion_manual] === false && blank(values[index.alcance_tipo]) && blank(values[index.alcance_id]) &&
    values[index.activo] === false && blank(values[index.hereda_de_accion]);
  if (!noFormula) errors.push('A1032:H1032 contiene una o más fórmulas.');
  if (noFormula && !residuePattern && !cleanPattern) errors.push('A1032:H1032 no coincide con el residuo documentado ni con el patrón ya limpio.');

  const onlyExpectedAnomaly = residuePattern && physical.anomalies.length === 1 && physical.anomalies[0].fila === 1032 &&
    physical.incomplete === 1 && physical.unknownActions === 0;
  const noAnomalies = cleanPattern && physical.anomalies.length === 0 && physical.incomplete === 0 && physical.unknownActions === 0;
  if (!(onlyExpectedAnomaly || noAnomalies)) errors.push('Hay anomalías adicionales, o la anomalía de la fila 1032 no es la única incompleta.');
  const originalRulesOk = forensic.reglas_originales_preservadas === 72 && forensic.reglas_originales_conteo_coincide &&
    forensic.reglas_fase2h_validas === 1 && forensic.reglas_validas === 73 && forensic.duplicados === 0 && physical.duplicateCount === 0;
  if (!originalRulesOk) errors.push('No se verifican exactamente las 72 reglas previas, la regla Fase 2H de 1031 y cero duplicados.');
  if (!residuePattern && !cleanPattern) errors.push('No se pudo confirmar que A1032 carezca de una configuración válida asociada.');
  if (!validation.correcta) errors.push('La validación física de ReglasResponsables!B2:B no está corregida.');

  const auditCtx = ctxCrearV18_();
  const audits = ctxLeerTablaV18_(auditCtx, 'Auditoria');
  const intentRows = audits.filter(row => String(row.evento_id || '') === CONFIG_F2H_RESIDUO_A1032_INTENT_ID_);
  const doneRows = audits.filter(row => String(row.evento_id || '') === CONFIG_F2H_RESIDUO_A1032_DONE_ID_);
  const expectedBefore = JSON.stringify({ A1032: 'SV-SS', B1032: '', C1032: '', D1032: false, E1032: '', F1032: '', G1032: false, H1032: '' });
  const expectedIntentAfter = JSON.stringify({ celda: 'A1032', contenido: '' });
  const intentShapeOk = intentRows.length <= 1 && (!intentRows.length ||
    (intentRows[0].accion === 'INTENCION:LIMPIAR_RESIDUO_CONFIRMADO' && intentRows[0].entidad === 'REGLAS_RESPONSABLES' &&
      intentRows[0].entidad_id === 'A1032' && intentRows[0].valor_anterior === expectedBefore &&
      intentRows[0].valor_nuevo === expectedIntentAfter && intentRows[0].motivo === CONFIG_F2H_RESIDUO_A1032_MOTIVO_));
  const doneShapeOk = doneRows.length <= 1 && (!doneRows.length ||
    (doneRows[0].accion === 'LIMPIAR_RESIDUO_CONFIRMADO' && doneRows[0].entidad === 'REGLAS_RESPONSABLES' &&
      doneRows[0].entidad_id === 'A1032' && doneRows[0].valor_anterior === JSON.stringify({ A1032: 'SV-SS' }) &&
      doneRows[0].motivo === CONFIG_F2H_RESIDUO_A1032_MOTIVO_ && (() => {
        try {
          const result = JSON.parse(doneRows[0].valor_nuevo || '{}');
          return result.celda === 'A1032' && result.contenido === '' &&
            ['LIMPIEZA_EJECUTADA_Y_VERIFICADA', 'YA_LIMPIA_EN_REINTENTO; NO_SE_ATRIBUYE_QUIEN_LIMPIO'].includes(result.verificacion);
        } catch (_) { return false; }
      })()));
  if (!intentShapeOk || !doneShapeOk || (doneRows.length && !intentRows.length)) errors.push('La auditoría previa tiene duplicados, campos incompatibles o una finalización sin intención.');
  if (doneRows.length && residuePattern) errors.push('La auditoría indica finalización, pero el residuo sigue presente.');

  const status = cleanPattern ? 'YA_LIMPIA' : residuePattern ? 'LISTA_PARA_LIMPIAR' : 'BLOQUEADA';
  const preconditions = { admin_global: true, esquema_y_encabezados: schemaReady, motor_desactivado: motorActivo === false,
    fila_1032_patron_confirmado_o_limpio: residuePattern || cleanPattern, sin_formulas: noFormula, regla_1031_intacta: previousRuleOk,
    '72_reglas_previas_y_una_regla_fase2h': originalRulesOk, sin_otras_anomalias: onlyExpectedAnomaly || noAnomalies,
    sin_configuracion_valida_en_1032: residuePattern || cleanPattern, validacion_columna_B_correcta: validation.correcta,
    auditoria_consistente: intentShapeOk && doneShapeOk && !(doneRows.length && residuePattern) };
  return { apta: errors.length === 0, apta_para_ejecutar: errors.length === 0, estado: status, errores: errors, advertencias: warnings, precondiciones: preconditions,
    fila_objetivo: 1032, valores_actuales: values.map(configF2HValorDiagnostico_), formulas_presentes_en: formulas
      .map((formula, i) => formula ? DB.ReglasResponsables[i] : '').filter(Boolean),
    datos_que_se_conservaran: { B: configF2HValorDiagnostico_(values[index.accion]), C: configF2HValorDiagnostico_(values[index.rol_responsable]),
      D: values[index.seleccion_manual], E: configF2HValorDiagnostico_(values[index.alcance_tipo]), F: configF2HValorDiagnostico_(values[index.alcance_id]),
      G: values[index.activo], H: configF2HValorDiagnostico_(values[index.hereda_de_accion]) },
    celda_que_se_limpiar: residuePattern ? 'A1032' : '', regla_1031_intacta: previousRuleOk,
    reglas_originales_preservadas: forensic.reglas_originales_preservadas, regla_fase2h_instalada: forensic.reglas_fase2h_validas,
    validacion_columna_B_correcta: validation.correcta, intencion_existente: intentRows.length === 1,
    auditoria_final_existente: doneRows.length === 1, modificaciones_en_previsualizacion: 0 };
}

/** Previsualiza la limpieza de A1032 sin escrituras; la referencia histórica fue aportada manualmente. */
function previsualizarLimpiezaConfirmadaContinuidadFase2HV19() {
  authExigirAdminGlobal_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('No existe un Spreadsheet activo.');
  const result = configF2HEvaluarLimpiezaResiduoConfirmado_(ss, ctxCrearV18_());
  Logger.log(JSON.stringify(result));
  return result;
}

/** Limpia solo A1032 tras revalidar bajo lock; una intención previa permite reintentar sin duplicarla. */
function limpiarResiduoConfirmadoContinuidadFase2HV19() {
  authExigirAdminGlobal_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('El sistema está procesando otra operación.');
  try {
    authExigirAdminGlobal_();
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) throw new Error('No existe un Spreadsheet activo.');
    const ctx = ctxCrearV18_();
    const check = configF2HEvaluarLimpiezaResiduoConfirmado_(ss, ctx);
    if (!check.apta) throw new Error('Limpieza bloqueada: ' + check.errores.join('; '));
    const auditCtx = ctxCrearV18_();
    const audits = ctxLeerTablaV18_(auditCtx, 'Auditoria');
    const intentRows = audits.filter(row => String(row.evento_id || '') === CONFIG_F2H_RESIDUO_A1032_INTENT_ID_);
    const doneRows = audits.filter(row => String(row.evento_id || '') === CONFIG_F2H_RESIDUO_A1032_DONE_ID_);
    if (check.estado === 'YA_LIMPIA') {
      if (doneRows.length) return { estado: 'YA_LIMPIA', celda: 'A1032', cambios_configuracion: 0, auditoria: 'YA_COMPLETA' };
      if (!intentRows.length) return { estado: 'YA_LIMPIA', celda: 'A1032', cambios_configuracion: 0, auditoria: 'SIN_CAMBIOS' };
      const completion = configF2HEventoLimpiezaResiduo_(false, authPerfilContextoV18_(ctx));
      ctxInsertarFilasV18_(ctxCrearV18_(), 'Auditoria', [completion]);
      const verified = ctxLeerTablaV18_(ctxCrearV18_(), 'Auditoria').filter(row => String(row.evento_id || '') === CONFIG_F2H_RESIDUO_A1032_DONE_ID_);
      const auditCheck = configF2HEvaluarLimpiezaResiduoConfirmado_(ss, ctxCrearV18_());
      if (verified.length !== 1 || !auditCheck.apta || auditCheck.estado !== 'YA_LIMPIA') throw new Error('A1032 ya estaba limpia, pero no se pudo verificar la auditoría final de recuperación.');
      return { estado: 'YA_LIMPIA', celda: 'A1032', cambios_configuracion: 0, auditoria: 'FINALIZACION_RECUPERADA' };
    }
    const actor = authPerfilContextoV18_(ctx);
    if (!intentRows.length) {
      ctxInsertarFilasV18_(ctxCrearV18_(), 'Auditoria', [configF2HEventoIntencionLimpiezaResiduo_(actor)]);
    }
    const persistedIntent = ctxLeerTablaV18_(ctxCrearV18_(), 'Auditoria').filter(row => String(row.evento_id || '') === CONFIG_F2H_RESIDUO_A1032_INTENT_ID_);
    if (persistedIntent.length !== 1 || persistedIntent[0].motivo !== CONFIG_F2H_RESIDUO_A1032_MOTIVO_) {
      throw new Error('La intención administrativa no quedó verificada; A1032 no se modificó.');
    }
    const checkedAgain = configF2HEvaluarLimpiezaResiduoConfirmado_(ss, ctxCrearV18_());
    if (!checkedAgain.apta || checkedAgain.estado !== 'LISTA_PARA_LIMPIAR') throw new Error('El estado cambió después de registrar la intención; A1032 no se modificó.');
    ss.getSheetByName('ReglasResponsables').getRange(1032, 1, 1, 1).clearContent();
    const post = configF2HEvaluarLimpiezaResiduoConfirmado_(ss, ctxCrearV18_());
    if (!post.apta || post.estado !== 'YA_LIMPIA') throw new Error('Se limpió A1032, pero la verificación posterior falló; revise la auditoría antes de reintentar.');
    const completion = configF2HEventoLimpiezaResiduo_(true, actor);
    ctxInsertarFilasV18_(ctxCrearV18_(), 'Auditoria', [completion]);
    const verifiedCompletion = ctxLeerTablaV18_(ctxCrearV18_(), 'Auditoria').filter(row => String(row.evento_id || '') === CONFIG_F2H_RESIDUO_A1032_DONE_ID_);
    const finalCheck = configF2HEvaluarLimpiezaResiduoConfirmado_(ss, ctxCrearV18_());
    if (verifiedCompletion.length !== 1 || !finalCheck.apta || finalCheck.estado !== 'YA_LIMPIA') throw new Error('A1032 quedó limpia, pero no se pudo verificar la auditoría final. Reejecute para recuperar solo la auditoría.');
    return { estado: 'LIMPIEZA_COMPLETADA', celda: 'A1032', cambios_configuracion: 1, auditoria: 'INTENCION_Y_RESULTADO_VERIFICADOS' };
  } finally { lock.releaseLock(); }
}

function configF2HEventoIntencionLimpiezaResiduo_(actor) {
  return { evento_id: CONFIG_F2H_RESIDUO_A1032_INTENT_ID_, fecha_hora: new Date(), usuario: actor.email,
    entidad: 'REGLAS_RESPONSABLES', entidad_id: 'A1032', accion: 'INTENCION:LIMPIAR_RESIDUO_CONFIRMADO',
    valor_anterior: JSON.stringify({ A1032: 'SV-SS', B1032: '', C1032: '', D1032: false, E1032: '', F1032: '', G1032: false, H1032: '' }),
    valor_nuevo: JSON.stringify({ celda: 'A1032', contenido: '' }), motivo: CONFIG_F2H_RESIDUO_A1032_MOTIVO_ };
}

function configF2HEventoLimpiezaResiduo_(clearedByThisRun, actor) {
  return { evento_id: CONFIG_F2H_RESIDUO_A1032_DONE_ID_, fecha_hora: new Date(), usuario: actor.email,
    entidad: 'REGLAS_RESPONSABLES', entidad_id: 'A1032', accion: 'LIMPIAR_RESIDUO_CONFIRMADO',
    valor_anterior: JSON.stringify({ A1032: 'SV-SS' }), valor_nuevo: JSON.stringify({ celda: 'A1032', contenido: '',
      verificacion: clearedByThisRun ? 'LIMPIEZA_EJECUTADA_Y_VERIFICADA' : 'YA_LIMPIA_EN_REINTENTO; NO_SE_ATRIBUYE_QUIEN_LIMPIO' }),
    motivo: CONFIG_F2H_RESIDUO_A1032_MOTIVO_ };
}

/** Recupera únicamente una aplicación auditada sin filas ambiguas; nunca borra ni completa una fila anómala. */
function recuperarEscrituraParcialContinuidadFase2HV19() {
  authExigirAdminGlobal_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('El sistema está procesando otra operación.');
  try {
    authExigirAdminGlobal_();
    return configF2HEjecutarAplicacionBajoLock_(true);
  } finally { lock.releaseLock(); }
}

/** Resumen ADMIN global, compacto y exclusivamente de lectura. */
function resumenConfiguracionContinuidadFase2HV19() {
  authExigirAdminGlobal_();
  const plan = configContinuidadF2HPlanificar_(ctxCrearV18_());
  const { filas_responsabilidades_propuestas: _internalResponsibilityRows, filas_hitos_propuestas: _internalMilestoneRows, ...result } = plan;
  const logResult = Object.assign({}, result, {
    matriz_efectiva_propuesta: result.matriz_efectiva_propuesta.map(row => ({ operacion_id: row.operacion_id,
      acciones_resueltas: row.acciones_resueltas, todas_coinciden: row.todas_coinciden })),
    autorizaciones_por_condicion: result.autorizaciones_por_condicion.map(row => ({ condicion: row.condicion,
      resoluciones: row.resoluciones, correctas: row.correctas }))
  });
  Logger.log(JSON.stringify(logResult));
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
    return configF2HEjecutarAplicacionBajoLock_(false);
  } finally { lock.releaseLock(); }
}

function configF2HEjecutarAplicacionBajoLock_(requireAuditedRecovery) {
  const ctx = ctxCrearV18_();
  const actor = authPerfilContextoV18_(ctx);
  configF2HValidarEsquemaYMotor_(ctx);
  if (requireAuditedRecovery) {
    const recoverySpreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    if (!recoverySpreadsheet) throw new Error('Recuperación bloqueada: no existe un Spreadsheet activo.');
    const forensic = configF2HForenseInterno_(recoverySpreadsheet, ctxCrearV18_());
    if (!forensic.recuperacion_automatica_segura) throw new Error('Recuperación automática bloqueada: ' + forensic.recuperacion_bloqueada_por.join('; '));
  }
  const plan = configContinuidadF2HPlanificar_(ctx);
  if (!plan.aplicacion_administrativa_segura) throw new Error('No se aplicó la configuración: el resumen detecta errores, conflictos o esquema incompleto.');
  const destinos = configF2HValidarPreflightEscritura_(ctx, plan);
  const events = configContinuidadF2HEventos_(plan, actor, new Date());
  const auditCtx = ctxCrearV18_();
  const auditRows = ctxLeerTablaV18_(auditCtx, 'Auditoria');
  const intents = events.map(event => Object.assign({}, event, { evento_id: CONFIG_CONTINUIDAD_F2H_AUDIT_PREFIX_ + 'INTENT-' + event.evento_id,
    accion: 'INTENCION:' + event.accion, motivo: 'Intención registrada antes de agregar reglas; no confirma por sí sola la aplicación.' }));
  const missingIntents = [];
  intents.forEach(intent => {
    const existing = auditRows.filter(audit => String(audit.evento_id) === intent.evento_id);
    if (existing.length > 1) throw new Error('Auditoría duplicada para la intención ' + intent.evento_id + '; no se escribió configuración.');
    if (existing.length === 1) {
      const row = existing[0];
      if (String(row.accion || '') !== intent.accion || String(row.entidad || '') !== intent.entidad || String(row.entidad_id || '') !== intent.entidad_id ||
          String(row.valor_nuevo || '') !== intent.valor_nuevo) throw new Error('Intención de auditoría incompatible para ' + intent.evento_id + '; no se escribió configuración.');
    } else missingIntents.push(intent);
  });
  if (missingIntents.length) {
    try { ctxInsertarFilasV18_(auditCtx, 'Auditoria', missingIntents); }
    catch (_) { throw new Error('No se pudo registrar la intención; no se modificó configuración. Revise Auditoria antes de reintentar.'); }
  }
  try {
    if (plan.responsabilidades_nuevas) configF2HEscribirDestino_(ctx, 'ReglasResponsables', plan.filas_responsabilidades_propuestas, destinos.reglas);
    if (plan.hitos_nuevos) configF2HEscribirDestino_(ctx, 'ReglasHitos', plan.filas_hitos_propuestas, destinos.hitos);
  } catch (error) {
    throw new Error('La configuración puede haberse escrito parcialmente. No se revirtió; la intención quedó auditada. Ejecute primero diagnosticarInterrupcionContinuidadFase2HV19(); no reintente hasta revisar filas, validación y auditoría. Detalle: ' + String(error.message || error));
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
}
