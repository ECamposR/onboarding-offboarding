/** Esquema y configuración declarativa preparatorios para salida efectiva V1.9. */
const SALIDA_EFECTIVA_V19_VERSION_ORIGEN_ = '1.6.0';
const SALIDA_EFECTIVA_V19_VERSION_OBJETIVO_ = '1.7.0';
const SALIDA_EFECTIVA_V19_COLUMNAS_NUEVAS_ = Object.freeze([
  'fecha_salida_real_confirmada',
  'salida_efectiva_confirmada_por_usuario_id',
  'salida_efectiva_confirmada_por_email',
  'salida_efectiva_confirmada_at'
]);
const SALIDA_EFECTIVA_V19_OPERACIONES_ = Object.freeze(['SV-SS', 'SV-SA', 'SV-SM', 'MX-AGS', 'MX-GPE', 'MX-01', 'MX-02']);
const SALIDA_EFECTIVA_V19_AUDIT_INTENT_ = 'CFG-2I-B2A-SALIDA-EFECTIVA-INTENT';
const SALIDA_EFECTIVA_V19_AUDIT_DONE_ = 'CFG-2I-B2A-SALIDA-EFECTIVA-DONE';
const SALIDA_EFECTIVA_V19_ACTION_ = 'CONFIRMAR_SALIDA_EFECTIVA';

function salidaEfectivaV19ReglasResponsablePropuestas_(operaciones, reglas) {
  const desired = [];
  const objective = [];
  const conflicts = [];
  SALIDA_EFECTIVA_V19_OPERACIONES_.forEach(operationId => {
    const active = (operaciones || []).filter(row => String(row.operacion_id) === operationId && row.activa === true);
    if (active.length !== 1) {
      conflicts.push('La operación ' + operationId + ' debe existir exactamente una vez y estar activa.');
      return;
    }
    const role = operationId === 'SV-SA' || operationId === 'SV-SM' ? 'GERENCIA' : 'RRHH';
    const matches = (reglas || []).filter(row => !procedimientosV19EsLegacyResponsabilidad_(row) &&
      String(row.alcance_tipo || '').trim().toUpperCase() === 'OPERACION' &&
      String(row.alcance_id || '').trim() === operationId && String(row.accion || '').trim().toUpperCase() === SALIDA_EFECTIVA_V19_ACTION_);
    const expected = { operacion_id: operationId, accion: SALIDA_EFECTIVA_V19_ACTION_, rol_responsable: role,
      seleccion_manual: false, alcance_tipo: 'OPERACION', alcance_id: operationId, activo: true, hereda_de_accion: '' };
    objective.push(expected);
    if (matches.length > 1) conflicts.push('Hay reglas duplicadas para ' + operationId + ' / ' + SALIDA_EFECTIVA_V19_ACTION_ + '.');
    else if (matches.length === 1) {
      if (!configF2HEsIgualFila_(matches[0], expected)) conflicts.push('La regla existente de ' + operationId + ' contradice la propuesta y no se sobrescribirá.');
    } else desired.push(expected);
  });
  const inherited = (reglas || []).filter(row => row.activo === true && String(row.accion || '').trim().toUpperCase() === SALIDA_EFECTIVA_V19_ACTION_ &&
    ['GENERAL', 'PERFIL'].includes(String(row.alcance_tipo || '').trim().toUpperCase()));
  inherited.forEach(row => conflicts.push('Una regla ' + row.alcance_tipo + ' activa para ' + SALIDA_EFECTIVA_V19_ACTION_ + ' extendería la acción fuera de las siete operaciones configuradas.'));
  return { propuestas: desired, objetivo: objective, conflictos: [...new Set(conflicts)] };
}

function salidaEfectivaV19LeerVersionYFlag_(ss) {
  const config = instaladorLeerConfiguracionMigracionV19_(ss);
  if (!config.version_is_literal || config.version_has_formula) throw new Error('VERSION_DB debe ser una versión textual literal sin fórmula.');
  if (!['NO', 'SI'].includes(config.procedimientos_flag)) throw new Error('PROCEDIMIENTOS_V19_ACTIVO debe existir con valor NO o SI.');
  return config;
}

function salidaEfectivaV19LeerPlanMigracion_(ss) {
  const errors = [], warnings = [];
  let config = null, sheet = null, headers = [], state = 'INCOMPATIBLE';
  try {
    config = salidaEfectivaV19LeerVersionYFlag_(ss);
    if (config.procedimientos_flag !== 'NO') errors.push('PROCEDIMIENTOS_V19_ACTIVO debe permanecer en NO.');
    sheet = ss.getSheetByName('Movimientos');
    if (!sheet) throw new Error('No existe la hoja Movimientos.');
    headers = instaladorLeerEncabezados_(sheet);
    const legacyHeaders = INSTALADOR_MOVIMIENTOS_V19_16_;
    const targetHeaders = DB.Movimientos;
    const targetPrefix = JSON.stringify(targetHeaders.slice(0, legacyHeaders.length));
    const headersAreLegacy = JSON.stringify(headers) === JSON.stringify(legacyHeaders);
    const headersAreTarget = JSON.stringify(headers) === JSON.stringify(targetHeaders);
    const headersArePartialTarget = headers.length > legacyHeaders.length && headers.length < targetHeaders.length &&
      JSON.stringify(headers.slice(0, legacyHeaders.length)) === targetPrefix &&
      JSON.stringify(headers.slice(legacyHeaders.length)) === JSON.stringify(SALIDA_EFECTIVA_V19_COLUMNAS_NUEVAS_.slice(0, headers.length - legacyHeaders.length));
    if (config.version === SALIDA_EFECTIVA_V19_VERSION_ORIGEN_ && headersAreLegacy) state = 'LISTA';
    else if (config.version === SALIDA_EFECTIVA_V19_VERSION_ORIGEN_ && (headersAreTarget || headersArePartialTarget)) state = 'RECUPERABLE_PARCIAL';
    else if (config.version === SALIDA_EFECTIVA_V19_VERSION_OBJETIVO_ && headersAreTarget) state = 'YA_MIGRADA';
    else errors.push('VERSION_DB y encabezados de Movimientos no forman un estado 1.6.0/1.7.0 reconocido.');

    if (config.version === SALIDA_EFECTIVA_V19_VERSION_OBJETIVO_ && config.version_format !== '@') errors.push('VERSION_DB 1.7.0 debe estar almacenada con formato de texto @.');
    if (sheet.getMaxColumns() > legacyHeaders.length) {
      const headerWidth = Math.min(SALIDA_EFECTIVA_V19_COLUMNAS_NUEVAS_.length, sheet.getMaxColumns() - legacyHeaders.length);
      if (headerWidth > 0) {
        const headerFormulas = sheet.getRange(1, legacyHeaders.length + 1, 1, headerWidth).getFormulas()[0];
        if (headerFormulas.some(formula => String(formula || '') !== '')) errors.push('Una columna de salida efectiva contiene fórmula en el encabezado.');
      }
    }
    if (headersAreTarget && config.version === SALIDA_EFECTIVA_V19_VERSION_ORIGEN_) warnings.push('Los cuatro encabezados ya existen, pero VERSION_DB sigue en 1.6.0; se verificará y completará solo la versión.');
    if (state !== 'YA_MIGRADA') {
      const firstColumn = legacyHeaders.length + 1;
      const existingColumns = Math.max(0, Math.min(SALIDA_EFECTIVA_V19_COLUMNAS_NUEVAS_.length, sheet.getMaxColumns() - legacyHeaders.length));
      if (existingColumns) {
        const rowCount = Math.max(0, sheet.getMaxRows() - 1);
        const range = rowCount ? sheet.getRange(2, firstColumn, rowCount, existingColumns) : null;
        const values = range ? range.getValues() : [], formulas = range ? range.getFormulas() : [];
        const occupied = [];
        for (let r = 0; r < rowCount; r++) for (let c = 0; c < existingColumns; c++) {
          if ((values[r][c] !== '' && values[r][c] !== null && values[r][c] !== undefined) || String(formulas[r][c] || '') !== '') {
            occupied.push({ fila: r + 2, columna: firstColumn + c, formula: String(formulas[r][c] || '') !== '' });
          }
        }
        if (occupied.length) errors.push('Las columnas reservadas para salida efectiva contienen valores o fórmulas; no se sobrescribirán (' + occupied.length + ' celdas).');
      }
      if (state !== 'INCOMPATIBLE' && sheet.getMaxColumns() < legacyHeaders.length) errors.push('Movimientos tiene menos columnas físicas que el esquema 1.6.0.');
    }
  } catch (error) { errors.push(String(error && error.message || error)); }
  const sourceVersion = config && config.version || '';
  const schemaMigrated = state === 'YA_MIGRADA';
  return { solo_lectura: true, version_actual: sourceVersion, version_objetivo: SALIDA_EFECTIVA_V19_VERSION_OBJETIVO_, estado: state,
    migracion_pendiente: !schemaMigrated, ya_migrada: schemaMigrated, encabezados_actuales: headers,
    columnas_existentes: headers.filter(name => SALIDA_EFECTIVA_V19_COLUMNAS_NUEVAS_.includes(name)),
    columnas_propuestas: SALIDA_EFECTIVA_V19_COLUMNAS_NUEVAS_.slice(), integridad_encabezados: state !== 'INCOMPATIBLE' && !errors.some(error => /encabezados|VERSION_DB/.test(error)),
    filas_movimientos_preservadas: sheet ? Math.max(0, sheet.getLastRow() - 1) : 0,
    movimientos_se_modifican: 0, celdas_historicas_se_pueblan: 0,
    columnas_fisicas: sheet ? sheet.getMaxColumns() : 0, columnas_fisicas_adicionales_necesarias: sheet ? Math.max(0, DB.Movimientos.length - sheet.getMaxColumns()) : DB.Movimientos.length,
    formula_o_datos_en_columnas_destino: errors.some(error => /valores o fórmulas/.test(error)), motor_activo: config ? config.procedimientos_flag === 'SI' : null,
    apta_para_migrar: errors.length === 0 && ['LISTA', 'RECUPERABLE_PARCIAL', 'YA_MIGRADA'].includes(state), errores: [...new Set(errors)], advertencias: warnings };
}

/** ADMIN global, solo lectura. Primera previsualización requerida antes de la migración 1.6.0 → 1.7.0. */
function previsualizarMigracionSalidaEfectivaV19() {
  authExigirAdminGlobal_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('No existe un Spreadsheet activo.');
  const result = salidaEfectivaV19LeerPlanMigracion_(ss);
  Logger.log(JSON.stringify(result));
  return result;
}

function salidaEfectivaV19SnapshotMovimientos_(sheet, width) {
  const lastRow = Math.max(1, sheet.getLastRow());
  const range = sheet.getRange(1, 1, lastRow, width);
  return { lastRow, values: range.getValues(), formulas: range.getFormulas() };
}

function salidaEfectivaV19ColumnasObjetivoVacias_(sheet) {
  const start = INSTALADOR_MOVIMIENTOS_V19_16_.length + 1;
  const width = Math.max(0, Math.min(SALIDA_EFECTIVA_V19_COLUMNAS_NUEVAS_.length, sheet.getMaxColumns() - start + 1));
  if (!width) return true;
  const rowCount = Math.max(0, sheet.getMaxRows() - 1);
  if (!rowCount) return true;
  const range = sheet.getRange(2, start, rowCount, width);
  const values = range.getValues(), formulas = range.getFormulas();
  return values.every(row => row.every(value => value === '' || value === null || value === undefined)) &&
    formulas.every(row => row.every(formula => String(formula || '') === ''));
}

/** PREPARADA, NO AUTORIZADA PARA EJECUCIÓN: migración estructural acotada e idempotente. */
function migrarEsquemaSalidaEfectivaV19() {
  authExigirAdminGlobal_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('El sistema está procesando otra operación.');
  try {
    authExigirAdminGlobal_();
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) throw new Error('No existe un Spreadsheet activo.');
    const plan = salidaEfectivaV19LeerPlanMigracion_(ss);
    if (!plan.apta_para_migrar) throw new Error('Migración bloqueada: ' + plan.errores.join('; '));
    if (plan.ya_migrada) return { accion: 'YA_MIGRADA', cambios_realizados: false, version: SALIDA_EFECTIVA_V19_VERSION_OBJETIVO_ };
    const sheet = ss.getSheetByName('Movimientos');
    const before = salidaEfectivaV19SnapshotMovimientos_(sheet, INSTALADOR_MOVIMIENTOS_V19_16_.length);
    if (!salidaEfectivaV19ColumnasObjetivoVacias_(sheet)) throw new Error('Las columnas nuevas dejaron de estar vacías bajo lock; no se modificó el esquema.');
    const config = salidaEfectivaV19LeerVersionYFlag_(ss);
    if (config.procedimientos_flag !== 'NO' || ![SALIDA_EFECTIVA_V19_VERSION_ORIGEN_, SALIDA_EFECTIVA_V19_VERSION_OBJETIVO_].includes(config.version)) {
      throw new Error('La versión o el flag cambió bajo lock; migración cancelada.');
    }
    if (sheet.getMaxColumns() < DB.Movimientos.length) sheet.insertColumnsAfter(sheet.getMaxColumns(), DB.Movimientos.length - sheet.getMaxColumns());
    sheet.getRange(1, 1, 1, DB.Movimientos.length).setValues([DB.Movimientos]);
    const firstNewColumn = INSTALADOR_MOVIMIENTOS_V19_16_.length + 1;
    const formats = ['yyyy-mm-dd', '@', '@', 'yyyy-mm-dd hh:mm:ss'];
    SALIDA_EFECTIVA_V19_COLUMNAS_NUEVAS_.forEach((_, index) => sheet.getRange(1, firstNewColumn + index, sheet.getMaxRows(), 1).setNumberFormat(formats[index]));
    SpreadsheetApp.flush();
    if (JSON.stringify(instaladorLeerEncabezados_(sheet)) !== JSON.stringify(DB.Movimientos) ||
        JSON.stringify(salidaEfectivaV19SnapshotMovimientos_(sheet, INSTALADOR_MOVIMIENTOS_V19_16_.length)) !== JSON.stringify(before) ||
        !salidaEfectivaV19ColumnasObjetivoVacias_(sheet)) {
      throw new Error('La estructura se escribió parcialmente o los datos anteriores cambiaron; VERSION_DB queda sin actualizar. Revise la previsualización antes de reintentar.');
    }
    const versionRange = config.sheet.getRange(config.version_row, config.value_column, 1, 1);
    instaladorEscribirVersionComoTexto_(versionRange, SALIDA_EFECTIVA_V19_VERSION_OBJETIVO_);
    SpreadsheetApp.flush();
    const finalConfig = salidaEfectivaV19LeerVersionYFlag_(ss);
    if (finalConfig.version !== SALIDA_EFECTIVA_V19_VERSION_OBJETIVO_ || finalConfig.version_format !== '@' ||
        JSON.stringify(instaladorLeerEncabezados_(sheet)) !== JSON.stringify(DB.Movimientos) ||
        JSON.stringify(salidaEfectivaV19SnapshotMovimientos_(sheet, INSTALADOR_MOVIMIENTOS_V19_16_.length)) !== JSON.stringify(before)) {
      throw new Error('La migración pudo persistirse parcialmente; no se revirtió. Repita primero la previsualización.');
    }
    const result = { accion: 'MIGRACION_COMPLETADA', version: finalConfig.version, encabezados_nuevos: SALIDA_EFECTIVA_V19_COLUMNAS_NUEVAS_.slice(),
      movimientos_preservados: before.lastRow - 1, valores_historicos_inferidos: 0, reglas_responsables_modificadas: 0 };
    Logger.log(JSON.stringify(result));
    return result;
  } finally { lock.releaseLock(); }
}

function salidaEfectivaV19LeerValidacionAccion_(sheet) {
  const rowCount = Math.max(0, sheet.getMaxRows() - 1);
  if (!rowCount) return { estado: 'INVALIDA', fila_count: 0, permitida: false, codigos: [], incompatibles: 0 };
  const validations = sheet.getRange(2, DB.ReglasResponsables.indexOf('accion') + 1, rowCount, 1).getDataValidations();
  let incompatible = 0, codes = null;
  validations.forEach(line => {
    const rule = line && line[0];
    let type = '', values = [], allowInvalid = true;
    try { type = String(rule && rule.getCriteriaType()); } catch (_) {}
    try { const criteria = rule && rule.getCriteriaValues() || []; values = Array.isArray(criteria[0]) ? criteria[0].map(String) : []; } catch (_) {}
    try { allowInvalid = rule && rule.getAllowInvalid() === true; } catch (_) {}
    if (!rule || type !== 'VALUE_IN_LIST' || allowInvalid) { incompatible++; return; }
    if (codes === null) codes = values;
    else if (JSON.stringify(codes) !== JSON.stringify(values)) incompatible++;
  });
  const target = PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_.slice();
  const previous = target.filter(code => code !== SALIDA_EFECTIVA_V19_ACTION_);
  const equals = candidate => codes && candidate.length === codes.length && candidate.every((code, i) => code === codes[i]);
  const state = incompatible ? 'INCOMPATIBLE' : equals(target) ? 'ACTUALIZADA' : equals(previous) ? 'FALTA_ACCION_NUEVA' : 'INCOMPATIBLE';
  return { estado: state, fila_count: rowCount, permitida: state === 'ACTUALIZADA' || state === 'FALTA_ACCION_NUEVA', codigos: codes || [],
    codigos_faltantes: target.filter(code => !(codes || []).includes(code)), incompatibles: incompatible };
}

function salidaEfectivaV19ReglasResponsablePlan_(ss, ctx) {
  const errors = [], conflicts = [], warnings = [];
  const configRows = ctxLeerTablaV18_(ctx, 'Configuracion').filter(row => String(row.clave || '') === 'VERSION_DB');
  const version = configRows.length === 1 ? String(configRows[0].valor || '').trim() : '';
  if (configRows.length !== 1 || ![SALIDA_EFECTIVA_V19_VERSION_ORIGEN_, SALIDA_EFECTIVA_V19_VERSION_OBJETIVO_].includes(version)) errors.push('VERSION_DB debe ser 1.6.0 o 1.7.0 para previsualizar esta instalación.');
  const rulesSheet = ss.getSheetByName('ReglasResponsables');
  if (!rulesSheet) errors.push('No existe ReglasResponsables.');
  else if (JSON.stringify(instaladorLeerEncabezados_(rulesSheet)) !== JSON.stringify(DB.ReglasResponsables)) errors.push('Encabezados de ReglasResponsables deben corresponder a ocho columnas del esquema 1.6.0/1.7.0.');
  let motorActivo = null;
  try { motorActivo = procedimientosV19FlagActivo_(ctx); if (motorActivo) errors.push('PROCEDIMIENTOS_V19_ACTIVO=SI bloquea la aplicación administrativa.'); }
  catch (error) { errors.push('No se pudo validar el estado del motor: ' + String(error.message || error)); }
  const operations = ctxLeerTablaV18_(ctx, 'Operaciones');
  const rules = ctxLeerTablaV18_(ctx, 'ReglasResponsables');
  const proposed = salidaEfectivaV19ReglasResponsablePropuestas_(operations, rules);
  conflicts.push(...proposed.conflictos);
  let physical = null;
  try { physical = configF2HLeerForenseReglas_(ss, ctx); }
  catch (error) { errors.push('No se pudo clasificar el estado físico de ReglasResponsables: ' + String(error.message || error)); }
  if (physical && (physical.incomplete || physical.duplicateCount || physical.unknownActions)) errors.push('ReglasResponsables tiene ' + physical.incomplete + ' filas incompletas, ' + physical.unknownActions + ' acciones desconocidas y ' + physical.duplicateCount + ' duplicados.');
  const alreadyTargeted = rules.filter(row => !procedimientosV19EsLegacyResponsabilidad_(row) && String(row.accion || '').trim().toUpperCase() === SALIDA_EFECTIVA_V19_ACTION_);
  const baseCount = physical ? physical.valid - alreadyTargeted.length : 0;
  if (physical && baseCount !== 121) errors.push('Se esperaban 121 reglas previas conservadas; se observan ' + baseCount + '.');
  try { procedimientosV19ValidarResponsabilidades_(rules, operations, ctxLeerTablaV18_(ctx, 'PerfilesProceso')); }
  catch (error) { errors.push('La configuración existente de responsabilidades es inválida: ' + String(error.message || error)); }
  const validation = rulesSheet ? salidaEfectivaV19LeerValidacionAccion_(rulesSheet) : { estado: 'INVALIDA', permitida: false, codigos: [], codigos_faltantes: [], incompatibles: 1 };
  if (!validation.permitida) errors.push('La validación física de ReglasResponsables.accion no coincide exactamente con la lista 1.6/1.7 compatible.');
  const simulated = rules.concat(proposed.propuestas);
  const matrix = [];
  SALIDA_EFECTIVA_V19_OPERACIONES_.forEach(operationId => {
    const role = operationId === 'SV-SA' || operationId === 'SV-SM' ? 'GERENCIA' : 'RRHH';
    try {
      const resolved = procedimientosV19ResolverResponsable_({ operaciones: operations, perfiles: ctxLeerTablaV18_(ctx, 'PerfilesProceso'), reglas_responsables: simulated }, operationId, SALIDA_EFECTIVA_V19_ACTION_);
      const ok = resolved.rol === role && resolved.seleccion_manual === false && resolved.origen === 'OPERACION';
      matrix.push({ operacion_id: operationId, rol_actual: alreadyTargeted.find(row => row.operacion_id === operationId)?.rol_responsable || '',
        rol_propuesto: role, rol_simulado: resolved.rol, origen: resolved.origen, coincide: ok });
      if (!ok) conflicts.push('La resolución simulada no coincide con la matriz aprobada para ' + operationId + '.');
    } catch (error) { conflicts.push(operationId + ': ' + String(error.message || error)); }
  });
  const capacity = rulesSheet && validation.permitida
    ? configF2HMedirCapacidadHoja_(ss, ctx, 'ReglasResponsables', proposed.propuestas.length, physical, { aceptarValidacionAnteriorSalidaEfectiva: true })
    : null;
  if (capacity && (!capacity.capacidad_fisica_suficiente || !capacity.integridad_configuracion_segura)) errors.push(capacity.condicion_preflight_bloqueante || 'Capacidad o integridad física insuficiente.');
  if (validation.estado === 'FALTA_ACCION_NUEVA') warnings.push('La validación física admite el catálogo 1.6.0; la aplicación actualiza B2:B antes de insertar la acción nueva.');
  if (version !== SALIDA_EFECTIVA_V19_VERSION_OBJETIVO_) warnings.push('La migración de esquema 1.7.0 debe completarse antes de aplicar responsabilidades.');
  const safe = errors.length === 0 && conflicts.length === 0 && matrix.length === 7 && matrix.every(row => row.coincide) &&
    version === SALIDA_EFECTIVA_V19_VERSION_OBJETIVO_ && motorActivo === false && !!capacity && capacity.capacidad_fisica_suficiente;
  return { solo_lectura: true, esquema_actual: version, esquema_objetivo: SALIDA_EFECTIVA_V19_VERSION_OBJETIVO_, motor_activo: motorActivo,
    reglas_responsables_actuales: physical ? physical.valid : null, reglas_anteriores_preservadas: baseCount === 121,
    reglas_propuestas: proposed.propuestas, reglas_objetivo: proposed.objetivo, reglas_propuestas_cantidad: proposed.propuestas.length,
    reglas_ya_instaladas: alreadyTargeted.length, matriz_efectiva_simulada: matrix,
    resoluciones_efectivas_simuladas: matrix.filter(row => row.coincide).length,
    integridad: physical ? { incompletas: physical.incomplete, acciones_desconocidas: physical.unknownActions, duplicados: physical.duplicateCount } : null,
    validacion_fisica: validation, validacion_se_actualizaria: validation.estado === 'FALTA_ACCION_NUEVA', capacidad: capacity,
    apta_para_instalar: safe, errores: [...new Set(errors)], conflictos: [...new Set(conflicts)], advertencias: warnings };
}

/** ADMIN global, solo lectura. Previsualiza las siete reglas sin tocar hojas ni auditoría. */
function previsualizarResponsabilidadSalidaEfectivaV19() {
  authExigirAdminGlobal_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('No existe un Spreadsheet activo.');
  const result = salidaEfectivaV19ReglasResponsablePlan_(ss, ctxCrearV18_());
  Logger.log(JSON.stringify(result));
  return result;
}

function salidaEfectivaV19AuditoriaPlan_(ctx, actor, plan, fase) {
  const encoded = JSON.stringify({ operacion: SALIDA_EFECTIVA_V19_ACTION_, reglas: plan.reglas_objetivo || [],
    validacion_objetivo: PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_ });
  const auditCtx = ctxCrearV18_();
  const audit = ctxLeerTablaV18_(auditCtx, 'Auditoria');
  const intentId = SALIDA_EFECTIVA_V19_AUDIT_INTENT_;
  const doneId = SALIDA_EFECTIVA_V19_AUDIT_DONE_;
  const existingIntent = audit.filter(row => String(row.evento_id || '') === intentId);
  const existingDone = audit.filter(row => String(row.evento_id || '') === doneId);
  if (existingIntent.length > 1 || existingDone.length > 1) throw new Error('Auditoria contiene identificadores duplicados para la configuración de salida efectiva.');
  if (existingIntent.length && (String(existingIntent[0].accion || '') !== 'INTENCION_CONFIGURAR_RESPONSABILIDAD_SALIDA_EFECTIVA' || String(existingIntent[0].valor_nuevo || '') !== encoded)) {
    throw new Error('La intención auditada no coincide con la propuesta vigente; aplicación bloqueada.');
  }
  if (existingDone.length && String(existingDone[0].valor_nuevo || '') !== encoded) throw new Error('El cierre de auditoría existente no coincide con la propuesta.');
  const now = new Date();
  if (fase === 'INTENCION' && !existingIntent.length) {
    ctxInsertarFilasV18_(auditCtx, 'Auditoria', [{ evento_id: intentId, fecha_hora: now, usuario: actor.email, entidad: 'REGLAS_RESPONSABLES',
      entidad_id: SALIDA_EFECTIVA_V19_ACTION_, accion: 'INTENCION_CONFIGURAR_RESPONSABILIDAD_SALIDA_EFECTIVA', valor_anterior: '{}', valor_nuevo: encoded,
      motivo: 'Configuración administrativa inicial de responsabilidades para la confirmación explícita de salida efectiva.' }]);
  }
  if (fase === 'FINAL' && !existingDone.length) {
    if (!existingIntent.length && !audit.some(row => String(row.evento_id || '') === intentId)) throw new Error('Falta la intención auditada previa; no se registrará una finalización huérfana.');
    ctxInsertarFilasV18_(auditCtx, 'Auditoria', [{ evento_id: doneId, fecha_hora: now, usuario: actor.email, entidad: 'REGLAS_RESPONSABLES',
      entidad_id: SALIDA_EFECTIVA_V19_ACTION_, accion: 'CONFIGURAR_RESPONSABILIDAD_SALIDA_EFECTIVA', valor_anterior: '{}', valor_nuevo: encoded,
      motivo: 'Siete resoluciones efectivas verificadas después de la aplicación idempotente.' }]);
  }
}

/** PREPARADA, NO AUTORIZADA PARA EJECUCIÓN: instala siete reglas bajo lock y audita cambios/reintentos. */
function instalarResponsabilidadesSalidaEfectivaV19() {
  authExigirAdminGlobal_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('El sistema está procesando otra operación.');
  try {
    authExigirAdminGlobal_();
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) throw new Error('No existe un Spreadsheet activo.');
    const ctx = ctxCrearV18_();
    const plan = salidaEfectivaV19ReglasResponsablePlan_(ss, ctx);
    if (!plan.apta_para_instalar) throw new Error('Aplicación bloqueada: ' + [...plan.errores, ...plan.conflictos].join('; '));
    const actor = authPerfilContextoV18_(ctx);
    const changed = plan.reglas_propuestas_cantidad > 0 || plan.validacion_se_actualizaria;
    const hasPendingIntent = ctxLeerTablaV18_(ctxCrearV18_(), 'Auditoria').some(row => String(row.evento_id || '') === SALIDA_EFECTIVA_V19_AUDIT_INTENT_);
    if (changed || hasPendingIntent) salidaEfectivaV19AuditoriaPlan_(ctx, actor, plan, 'INTENCION');
    const rulesSheet = ss.getSheetByName('ReglasResponsables');
    if (plan.validacion_se_actualizaria) {
      const validationRule = SpreadsheetApp.newDataValidation()
        .requireValueInList(PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_, true)
        .setAllowInvalid(false).build();
      rulesSheet.getRange(2, DB.ReglasResponsables.indexOf('accion') + 1, rulesSheet.getMaxRows() - 1, 1).setDataValidation(validationRule);
    }
    let capacity = configF2HMedirCapacidadHoja_(ss, ctx, 'ReglasResponsables', plan.reglas_propuestas_cantidad,
      configF2HLeerForenseReglas_(ss, ctx));
    if (!capacity.capacidad_fisica_suficiente || !capacity.integridad_configuracion_segura) throw new Error('La validación cambió o la capacidad dejó de ser segura bajo lock. Revisión necesaria antes de reintentar.');
    if (plan.reglas_propuestas_cantidad) configF2HEscribirDestino_(ctx, 'ReglasResponsables', plan.reglas_propuestas, capacity);
    const finalPlan = salidaEfectivaV19ReglasResponsablePlan_(ss, ctxCrearV18_());
    if (!finalPlan.apta_para_instalar || finalPlan.reglas_responsables_actuales !== 128 || finalPlan.reglas_propuestas_cantidad !== 0 ||
        finalPlan.resoluciones_efectivas_simuladas !== 7) throw new Error('La verificación posterior no confirma 128 reglas y siete responsables efectivos. Revise el estado antes de reintentar.');
    if (changed || hasPendingIntent) salidaEfectivaV19AuditoriaPlan_(ctxCrearV18_(), actor, finalPlan, 'FINAL');
    const result = { accion: changed ? 'RESPONSABILIDADES_INSTALADAS' : (hasPendingIntent ? 'AUDITORIA_RECUPERADA' : 'YA_INSTALADAS'),
      responsabilidades_agregadas: plan.reglas_propuestas_cantidad, reglas_finales: finalPlan.reglas_responsables_actuales,
      validacion_actualizada: plan.validacion_se_actualizaria, resoluciones_verificadas: finalPlan.resoluciones_efectivas_simuladas,
      motor_activo: false };
    Logger.log(JSON.stringify(result));
    return result;
  } catch (error) {
    throw new Error('La instalación declarativa puede haberse aplicado parcialmente; no se revirtió. Revise primero previsualizarResponsabilidadSalidaEfectivaV19(). Detalle: ' + String(error.message || error));
  } finally { lock.releaseLock(); }
}
