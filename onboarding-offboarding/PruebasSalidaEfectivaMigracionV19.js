function pruebaSalidaEfectivaMigracionV19Pura() {
  const assert = (ok, message) => { if (!ok) throw new Error('Migración salida efectiva V1.9: ' + message); };
  const saved = {
    auth: authExigirAdminGlobal_, active: SpreadsheetApp.getActiveSpreadsheet, flush: SpreadsheetApp.flush,
    lock: LockService.getScriptLock, log: Logger.log, validation: SpreadsheetApp.newDataValidation
  };
  const state = { admin: true, writes: 0, formats: 0, flushes: 0, lockCalls: 0, logs: [], ss: null, versionFormat: '@' };
  function makeSheet(headers, rows, maxColumns, maxRows) {
    let width = maxColumns || headers.length;
    const height = Math.max(maxRows || 12, rows.length + 1);
    const values = Array.from({ length: height }, () => Array(width).fill(''));
    const formulas = Array.from({ length: height }, () => Array(width).fill(''));
    headers.forEach((value, index) => { values[0][index] = value; });
    rows.forEach((row, index) => row.forEach((value, column) => { values[index + 1][column] = value; }));
    const formats = Array.from({ length: width }, () => 'General');
    return {
      getMaxColumns: () => width, getMaxRows: () => height,
      getLastRow: () => { for (let i = values.length - 1; i >= 0; i--) if (values[i].some(v => v !== '' && v != null) || formulas[i].some(Boolean)) return i + 1; return 0; },
      insertColumnsAfter: (_after, count) => { for (let i = 0; i < count; i++) { width++; values.forEach(row => row.push('')); formulas.forEach(row => row.push('')); formats.push('General'); } },
      getRange: (row, col, h, w) => {
        const range = {
          getValues: () => Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => values[row - 1 + r] && values[row - 1 + r][col - 1 + c] !== undefined ? values[row - 1 + r][col - 1 + c] : '')),
          getFormulas: () => Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => formulas[row - 1 + r] && formulas[row - 1 + r][col - 1 + c] || '')),
          getNumberFormat: () => row === 2 && col === 2 ? state.versionFormat : formats[col - 1],
          setNumberFormat: format => { state.formats++; for (let c = 0; c < w; c++) formats[col - 1 + c] = format; if (row === 2 && col === 2) state.versionFormat = format; },
          setValue: value => { state.writes++; values[row - 1][col - 1] = value; },
          setValues: matrix => { state.writes++; matrix.forEach((line, r) => line.forEach((value, c) => { values[row - 1 + r][col - 1 + c] = value; })); }
        };
        return range;
      },
      _values: values, _formulas: formulas
    };
  }
  function fixture(version, flag, options) {
    state.versionFormat = options && options.versionFormat || '@';
    const config = makeSheet(DB.Configuracion, [['VERSION_DB', version, 'schema'], ['PROCEDIMIENTOS_V19_ACTIVO', flag, 'flag']], DB.Configuracion.length, 8);
    const moveHeaders = options && options.headers || INSTALADOR_MOVIMIENTOS_V19_16_;
    const movementRows = options && options.movementRows || [['OFF-KEEP', 'OFF-2026-0001', 'P-1', 'OFFBOARDING', 'SV-SS', '', '', '', '', '', '', new Date('2026-10-20T12:00:00Z'), '', '', 'EN_BAJA']];
    const movements = makeSheet(moveHeaders, movementRows, options && options.maxColumns || moveHeaders.length, 12);
    if (options && options.formulaCell) movements._formulas[options.formulaCell.row - 1][options.formulaCell.col - 1] = '=IF(1=1,"","")';
    const ss = { getSheetByName: name => name === 'Configuracion' ? config : name === 'Movimientos' ? movements : null };
    return { ss, config, movements };
  }
  try {
    authExigirAdminGlobal_ = () => { if (!state.admin) throw new Error('ADMIN global requerido.'); return { email: 'admin@example.test' }; };
    SpreadsheetApp.getActiveSpreadsheet = () => state.ss && state.ss.ss;
    SpreadsheetApp.flush = () => { state.flushes++; };
    LockService.getScriptLock = () => ({ tryLock: () => { state.lockCalls++; return true; }, releaseLock: () => {} });
    Logger.log = value => state.logs.push(String(value));

    state.ss = fixture('1.6.0', 'NO');
    const preview = previsualizarMigracionSalidaEfectivaV19();
    assert(preview.apta_para_migrar && preview.estado === 'LISTA' && preview.columnas_propuestas.length === 4 && preview.version_objetivo === '1.7.0', 'previsualiza 1.6.0 sin cambios');
    assert(state.writes === 0 && state.formats === 0 && state.flushes === 0 && state.lockCalls === 0, 'la previsualización es de solo lectura');
    const original = JSON.stringify(state.ss.movements._values[1].slice(0, INSTALADOR_MOVIMIENTOS_V19_16_.length));
    const migrated = migrarEsquemaSalidaEfectivaV19();
    assert(migrated.accion === 'MIGRACION_COMPLETADA' && migrated.version === '1.7.0' && migrated.movimientos_preservados === 1, 'aplica únicamente en fixture y verifica migración');
    assert(JSON.stringify(state.ss.movements._values[1].slice(0, INSTALADOR_MOVIMIENTOS_V19_16_.length)) === original &&
      state.ss.movements._values[1].slice(-4).every(value => value === ''), 'preserva la fila histórica del offboarding sin inferir confirmación');
    assert(state.ss.config._values[1][1] === '1.7.0' && state.versionFormat === '@', 'escribe VERSION_DB como texto');
    const writesAfter = state.writes, formatsAfter = state.formats;
    assert(migrarEsquemaSalidaEfectivaV19().accion === 'YA_MIGRADA' && state.writes === writesAfter && state.formats === formatsAfter, 'la migración repetida no escribe');

    state.ss = fixture('1.6.0', 'NO', { headers: INSTALADOR_MOVIMIENTOS_V19_16_.concat(SALIDA_EFECTIVA_V19_COLUMNAS_NUEVAS_.slice(0, 2)), maxColumns: INSTALADOR_MOVIMIENTOS_V19_16_.length + 2 });
    assert(previsualizarMigracionSalidaEfectivaV19().estado === 'RECUPERABLE_PARCIAL' && migrarEsquemaSalidaEfectivaV19().version === '1.7.0', 'recupera cabeceras parciales solo si las columnas de datos están vacías');

    state.ss = fixture('1.6.0', 'NO', { maxColumns: DB.Movimientos.length });
    state.ss.movements._values[1][INSTALADOR_MOVIMIENTOS_V19_16_.length] = 'unexpected';
    const occupied = previsualizarMigracionSalidaEfectivaV19();
    assert(!occupied.apta_para_migrar && occupied.formula_o_datos_en_columnas_destino, 'datos inesperados en destino bloquean antes de escribir');
    const writesBeforeBlocked = state.writes;
    let rejectedOccupied = false; try { migrarEsquemaSalidaEfectivaV19(); } catch (_) { rejectedOccupied = true; }
    assert(rejectedOccupied && state.writes === writesBeforeBlocked, 'la escritura no pisa un valor inesperado');

    state.ss = fixture('1.6.0', 'NO', { maxColumns: DB.Movimientos.length, formulaCell: { row: 2, col: INSTALADOR_MOVIMIENTOS_V19_16_.length + 1 } });
    assert(!previsualizarMigracionSalidaEfectivaV19().apta_para_migrar, 'una fórmula, aunque devuelva vacío, bloquea');
    state.ss = fixture('1.6.0', 'SI');
    assert(!previsualizarMigracionSalidaEfectivaV19().apta_para_migrar, 'motor activo bloquea');
    state.ss = fixture('1.6.0', 'NO', { headers: INSTALADOR_MOVIMIENTOS_V19_16_.slice(0, -1) });
    assert(!previsualizarMigracionSalidaEfectivaV19().apta_para_migrar, 'encabezado incompatible bloquea');
    state.admin = false;
    let unauthorized = false; try { previsualizarMigracionSalidaEfectivaV19(); } catch (_) { unauthorized = true; }
    assert(unauthorized, 'el diagnóstico requiere ADMIN global');
    state.admin = true;

    const operations = SALIDA_EFECTIVA_V19_OPERACIONES_.map(id => ({ operacion_id: id, activa: true, perfil_proceso_id: 'P-' + id }));
    const roles = salidaEfectivaV19ReglasResponsablePropuestas_(operations, []);
    assert(roles.propuestas.length === 7 && roles.conflictos.length === 0 && roles.propuestas.filter(row => row.rol_responsable === 'GERENCIA').map(row => row.operacion_id).join(',') === 'SV-SA,SV-SM', 'prepara exactamente siete reglas y la matriz RRHH/GERENCIA');
    assert(roles.propuestas.every(row => row.alcance_tipo === 'OPERACION' && row.accion === 'CONFIRMAR_SALIDA_EFECTIVA' && row.activo && row.seleccion_manual === false), 'reglas explícitas sin selección manual');
    const unexpected = operations.concat({ operacion_id: 'FUTURA', activa: true, perfil_proceso_id: 'P-F' });
    assert(salidaEfectivaV19ReglasResponsablePropuestas_(unexpected, []).propuestas.length === 7, 'una operación futura no recibe regla implícita');
    const conflict = salidaEfectivaV19ReglasResponsablePropuestas_(operations, [{ ...roles.propuestas[0], rol_responsable: 'GERENCIA' }]);
    assert(conflict.conflictos.length === 1 && conflict.propuestas.length === 6, 'regla existente incompatible se informa y no se sobrescribe');
    const oldActionList = PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_.filter(code => code !== SALIDA_EFECTIVA_V19_ACTION_);
    const validationRule = codes => ({ getCriteriaType: () => 'VALUE_IN_LIST', getCriteriaValues: () => [codes], getAllowInvalid: () => false });
    const validationSheet = codes => ({ getMaxRows: () => 4,
      getRange: (_row, _column, height) => ({ getDataValidations: () => Array.from({ length: height }, () => [validationRule(codes)]) }) });
    const oldValidation = salidaEfectivaV19LeerValidacionAccion_(validationSheet(oldActionList));
    const targetValidation = salidaEfectivaV19LeerValidacionAccion_(validationSheet(PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_));
    const invalidValidation = salidaEfectivaV19LeerValidacionAccion_(validationSheet(oldActionList.filter(code => code !== 'SOLICITAR_BAJA_EXTERNA')));
    assert(oldValidation.estado === 'FALTA_ACCION_NUEVA' && oldValidation.permitida &&
      oldValidation.codigos_faltantes.join(',') === SALIDA_EFECTIVA_V19_ACTION_, 'reconoce solo el catálogo físico anterior y reporta la acción faltante');
    assert(targetValidation.estado === 'ACTUALIZADA' && targetValidation.permitida && !invalidValidation.permitida,
      'reconoce la validación completa y rechaza listas físicas incompatibles');
    return { ok: true, escenarios: 16, version_objetivo: '1.7.0', reglas_propuestas: 7,
      validacion_fisica: [oldValidation.estado, targetValidation.estado, invalidValidation.estado] };
  } finally {
    authExigirAdminGlobal_ = saved.auth; SpreadsheetApp.getActiveSpreadsheet = saved.active; SpreadsheetApp.flush = saved.flush;
    LockService.getScriptLock = saved.lock; Logger.log = saved.log; SpreadsheetApp.newDataValidation = saved.validation;
  }
}

/** Regresión integrada: invoca la misma ruta pública que falló en Apps Script. */
function pruebaPrevisualizacionResponsabilidadSalidaEfectivaV19Pura() {
  const assert = (ok, message) => { if (!ok) throw new Error('Previsualización salida efectiva V1.9: ' + message); };
  const saved = {
    auth: authExigirAdminGlobal_, active: SpreadsheetApp.getActiveSpreadsheet, log: Logger.log,
    create: ctxCrearV18_, read: ctxLeerTablaV18_, validate: procedimientosV19ValidarResponsabilidades_,
    resolve: procedimientosV19ResolverResponsable_, forensics: configF2HLeerForenseReglas_
  };
  const state = { admin: true, writes: 0, logs: [], operations: [], profiles: [], rules: [], version: '1.7.0', flag: 'NO' };
  const actions = PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_.slice();
  const rolesByOperation = {
    'SV-SS': ['RRHH','RRHH','IT','RRHH','RRHH','GERENCIA'],
    'SV-SA': Array(6).fill('GERENCIA'), 'SV-SM': Array(6).fill('GERENCIA'),
    'MX-AGS': ['RRHH','RRHH','GERENCIA','GERENCIA','GERENCIA','GERENCIA'],
    'MX-GPE': ['RRHH','RRHH','GERENCIA','GERENCIA','GERENCIA','GERENCIA'],
    'MX-01': ['RRHH','RRHH','GERENCIA','VARIABLE','VARIABLE','GERENCIA'],
    'MX-02': ['RRHH','RRHH','GERENCIA','VARIABLE','VARIABLE','GERENCIA']
  };
  function explicit(action, role, scope, id, manual) {
    return { operacion_id: scope === 'OPERACION' ? id : '', accion: action, rol_responsable: role || '',
      seleccion_manual: role ? manual === true : '', alcance_tipo: scope, alcance_id: id || '',
      activo: true, hereda_de_accion: '' };
  }
  function buildRules(includeNewRules) {
    const rows = [];
    state.operations.forEach(operation => actions.forEach((action, index) => rows.push({
      operacion_id: operation.operacion_id, accion: action, rol_responsable: rolesByOperation[operation.operacion_id][index],
      seleccion_manual: rolesByOperation[operation.operacion_id][index] === 'VARIABLE', alcance_tipo: '', alcance_id: '', activo: false, hereda_de_accion: ''
    })));
    const profileRoles = {
      'PP-SV-SS': rolesByOperation['SV-SS'], 'PP-SV-SA-SM': rolesByOperation['SV-SA'],
      'PP-MX': ['RRHH','RRHH','GERENCIA','', '', 'GERENCIA']
    };
    Object.entries(profileRoles).forEach(([profileId, roles]) => roles.forEach((role, index) => {
      if (role) rows.push(explicit(actions[index], role, 'PERFIL', profileId, role === 'VARIABLE'));
    }));
    ['MX-AGS','MX-GPE','MX-01','MX-02'].forEach(operationId => ['SOLICITAR_BAJA_EXTERNA','CONFIRMAR_BAJA_EXTERNA'].forEach(action => {
      const actionIndex = actions.indexOf(action), role = rolesByOperation[operationId][actionIndex];
      rows.push(explicit(action, role, 'OPERACION', operationId, role === 'VARIABLE'));
    }));
    CONFIG_TICKET_F2G_ACCIONES_HEREDADAS_.forEach(([action, source]) => rows.push({
      operacion_id: '', accion: action, rol_responsable: '', seleccion_manual: '', alcance_tipo: 'GENERAL', alcance_id: '', activo: true, hereda_de_accion: source
    }));
    state.operations.forEach(operation => {
      CONFIG_CONTINUIDAD_F2H_ACCIONES_IT_.forEach(action => rows.push(explicit(action, 'IT', 'OPERACION', operation.operacion_id, false)));
      CONFIG_CONTINUIDAD_F2H_ACCIONES_ADMIN_.forEach(action => rows.push(explicit(action, configContinuidadF2HRolAdmin_(operation.operacion_id), 'OPERACION', operation.operacion_id, false)));
    });
    if (includeNewRules) rows.push(...salidaEfectivaV19ReglasResponsablePropuestas_(state.operations, []).objetivo);
    return rows;
  }
  const oldCodes = PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_.filter(code => code !== SALIDA_EFECTIVA_V19_ACTION_);
  const physical = { values: [], formulas: [], validaciones: [] };
  const maxRows = 170;
  function ruleRow(row) { return DB.ReglasResponsables.map(name => row[name] == null ? '' : row[name]); }
  function makeSheet() {
    physical.values = [DB.ReglasResponsables.slice(), ...state.rules.map(ruleRow)];
    while (physical.values.length < maxRows) {
      const blank = Array(DB.ReglasResponsables.length).fill('');
      blank[DB.ReglasResponsables.indexOf('seleccion_manual')] = false;
      blank[DB.ReglasResponsables.indexOf('activo')] = false;
      physical.values.push(blank);
    }
    physical.formulas = physical.values.map(row => row.map(() => ''));
    physical.validaciones = Array.from({ length: maxRows - 1 }, () => [{ getCriteriaType: () => 'VALUE_IN_LIST',
      getCriteriaValues: () => [oldCodes], getAllowInvalid: () => false }]);
    return {
      getMaxColumns: () => DB.ReglasResponsables.length,
      getMaxRows: () => maxRows,
      getLastRow: () => maxRows,
      getRange: (row, column, height, width) => ({
        getValues: () => Array.from({ length: height }, (_, r) => Array.from({ length: width }, (_, c) => physical.values[row - 1 + r]?.[column - 1 + c] ?? '')),
        getFormulas: () => Array.from({ length: height }, (_, r) => Array.from({ length: width }, (_, c) => physical.formulas[row - 1 + r]?.[column - 1 + c] || '')),
        getDataValidations: () => physical.validaciones.slice(row - 2, row - 2 + height).map(line => [line[0]]),
        setDataValidation: () => { state.writes++; }
      })
    };
  }
  function prepare(options) {
    state.operations = SALIDA_EFECTIVA_V19_OPERACIONES_.map((id, index) => ({ operacion_id: id, activa: true,
      perfil_proceso_id: ['PP-SV-SS','PP-SV-SA-SM','PP-SV-SA-SM','PP-MX','PP-MX','PP-MX','PP-MX'][index] }));
    state.profiles = [...new Set(state.operations.map(row => row.perfil_proceso_id))].map(perfil_proceso_id => ({ perfil_proceso_id, activo: true }));
    state.rules = buildRules(!!(options && options.installed));
    state.version = options && options.version || '1.7.0';
    state.flag = options && options.flag || 'NO';
    const sheet = makeSheet();
    state.ss = { getSheetByName: name => name === 'ReglasResponsables' ? sheet : null };
  }
  try {
    authExigirAdminGlobal_ = () => { if (!state.admin) throw new Error('ADMIN global requerido.'); };
    SpreadsheetApp.getActiveSpreadsheet = () => state.ss;
    Logger.log = value => state.logs.push(String(value));
    ctxCrearV18_ = () => ({ tables: Object.create(null) });
    ctxLeerTablaV18_ = (_ctx, table) => {
      if (table === 'Configuracion') return [{ clave: 'VERSION_DB', valor: state.version }, { clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: state.flag }];
      if (table === 'Operaciones') return state.operations;
      if (table === 'PerfilesProceso') return state.profiles;
      if (table === 'ReglasResponsables') return state.rules;
      if (table === 'Auditoria') return [];
      return [];
    };
    prepare();
    const first = previsualizarResponsabilidadSalidaEfectivaV19();
    assert(state.rules.length === 121 && first.reglas_responsables_actuales === 121 && first.reglas_anteriores_preservadas,
      'la ruta pública conserva las 121 reglas anteriores');
    assert(first.matriz_efectiva_simulada.length === 7 && first.resoluciones_efectivas_simuladas === 7 && first.apta_para_instalar,
      'resuelve las siete responsabilidades con el resolver declarativo: ' + JSON.stringify(first.conflictos));
    assert(first.matriz_efectiva_simulada.every(row => row.coincide && row.rol_simulado === row.rol_propuesto) &&
      JSON.stringify(first.matriz_efectiva_simulada.map(row => [row.operacion_id, row.rol_simulado])) === JSON.stringify([
        ['SV-SS','RRHH'],['SV-SA','GERENCIA'],['SV-SM','GERENCIA'],['MX-AGS','RRHH'],['MX-GPE','RRHH'],['MX-01','RRHH'],['MX-02','RRHH']
      ]), 'la matriz efectiva coincide 7/7 con RRHH/GERENCIA');
    assert(first.reglas_propuestas_cantidad === 7 && first.capacidad.capacidad_disponible_algoritmo_actual === 48 &&
      first.capacidad.filas_destino.length === 7 && first.validacion_se_actualizaria && state.writes === 0,
      'previsualiza las siete filas, capacidad semántica 48, validación legacy y cero escrituras');
    assert(first.reglas_responsables_actuales + first.reglas_propuestas_cantidad === 128 && first.integridad.duplicados === 0 &&
      state.logs.length === 1 && state.logs[0].length < 12000, 'objetivo 128, sin duplicados y JSON de previsualización compacto');

    prepare({ installed: true });
    const repeated = previsualizarResponsabilidadSalidaEfectivaV19();
    assert(repeated.reglas_propuestas_cantidad === 0 && repeated.reglas_ya_instaladas === 7 &&
      repeated.reglas_responsables_actuales === 128 && repeated.resoluciones_efectivas_simuladas === 7 && repeated.apta_para_instalar,
      'una configuración ya instalada se reconoce sin duplicados');

    prepare();
    state.rules.push(explicit(SALIDA_EFECTIVA_V19_ACTION_, 'GERENCIA', 'OPERACION', 'SV-SS', false));
    makeSheet();
    const conflict = previsualizarResponsabilidadSalidaEfectivaV19();
    assert(!conflict.apta_para_instalar && conflict.conflictos.length > 0 && conflict.matriz_efectiva_simulada.length === 7 &&
      !conflict.matriz_efectiva_simulada.find(row => row.operacion_id === 'SV-SS').coincide,
      'una regla contradictoria conserva la simulación y bloquea');
    const writesBeforeConflictApply = state.writes;
    let installConflictRejected = false;
    try { instalarResponsabilidadesSalidaEfectivaV19(); } catch (_) { installConflictRejected = true; }
    assert(installConflictRejected && state.writes === writesBeforeConflictApply,
      'el aplicador reutiliza el plan efectivo y rechaza conflictos antes de modificar validaciones, auditoría o reglas');

    prepare();
    state.operations.find(row => row.operacion_id === 'SV-SS').perfil_proceso_id = 'PERFIL_INEXISTENTE';
    const resolverError = previsualizarResponsabilidadSalidaEfectivaV19();
    assert(!resolverError.apta_para_instalar && resolverError.conflictos.some(message => /perfil.*no existe|inactivo/i.test(message)),
      'los errores del resolver se reportan y bloquean');

    prepare(); state.admin = false;
    let noAdmin = false; try { previsualizarResponsabilidadSalidaEfectivaV19(); } catch (_) { noAdmin = true; }
    assert(noAdmin, 'rechaza usuario sin ADMIN global');
    state.admin = true; prepare({ flag: 'SI' });
    assert(!previsualizarResponsabilidadSalidaEfectivaV19().apta_para_instalar, 'motor activo bloquea la instalación');
    return { ok: true, escenarios: 6, resoluciones: 7, filas_anteriores: 121, objetivo: 128, capacidad_libre: 48, escrituras_preview: 0 };
  } finally {
    authExigirAdminGlobal_ = saved.auth; SpreadsheetApp.getActiveSpreadsheet = saved.active; Logger.log = saved.log;
    ctxCrearV18_ = saved.create; ctxLeerTablaV18_ = saved.read; procedimientosV19ValidarResponsabilidades_ = saved.validate;
    procedimientosV19ResolverResponsable_ = saved.resolve; configF2HLeerForenseReglas_ = saved.forensics;
  }
}
