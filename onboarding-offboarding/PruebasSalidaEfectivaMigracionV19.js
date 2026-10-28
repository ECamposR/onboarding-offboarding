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
