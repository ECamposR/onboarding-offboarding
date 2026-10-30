function pruebaMigracionEsquemaResponsablesV19Pura() {
  const assert = (ok, message) => { if (!ok) throw new Error('Migración esquema 1.6.0: ' + message); };
  const oldAuth = authExigirAdminGlobal_, oldSpreadsheet = SpreadsheetApp.getActiveSpreadsheet, oldFlush = SpreadsheetApp.flush;
  const oldLock = LockService.getScriptLock, oldLog = Logger.log;
  const state = { admin: true, lockCalls: 0, lockAvailable: true, writes: 0, formats: 0, flushes: 0, logs: [],
    failFlushOnce: false, failVersionValueOnce: false, versionFormat: 'General' };
  function makeSheet(headers, rows, maxColumns) {
    const values = [headers.slice(), ...rows.map(row => row.slice())];
    const formulas = values.map(row => row.map(() => ''));
    let width = maxColumns || Math.max(8, headers.length);
    const sheet = {
      getMaxColumns: () => width,
      getLastRow: () => {
        for (let i = values.length - 1; i >= 0; i--) {
          if ((values[i] || []).some(value => value !== '' && value != null) || (formulas[i] || []).some(value => value !== '')) return i + 1;
        }
        return 0;
      },
      insertColumnsAfter: (_after, count) => { width += count; values.forEach(row => { while (row.length < width) row.push(''); }); formulas.forEach(row => { while (row.length < width) row.push(''); }); },
      getRange: (row, column, height, columns) => {
        const h = height || 1, w = columns || 1;
        const ensure = grid => { while (grid.length < row - 1 + h) grid.push(Array(width).fill('')); grid.forEach(line => { while (line.length < column - 1 + w) line.push(''); }); };
        const range = {
          getValues: () => { ensure(values); return Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => values[row - 1 + r][column - 1 + c])); },
          getFormulas: () => { ensure(formulas); return Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => formulas[row - 1 + r][column - 1 + c])); },
          setValues: matrix => {
            state.writes++;
            ensure(values);
            matrix.forEach((line, r) => line.forEach((value, c) => { values[row - 1 + r][column - 1 + c] = value; }));
            if (row === 1 && column === 8 && state.failFlushOnce === 'header-write') { state.failFlushOnce = false; throw new Error('simulated header write response failure'); }
          },
          setNumberFormat: format => { state.formats++; if (row === 2 && column === 2) state.versionFormat = format; },
          getNumberFormat: () => row === 2 && column === 2 ? state.versionFormat : 'General',
          setValue: value => {
            if (state.failVersionValueOnce && row > 1 && column === 2) { state.failVersionValueOnce = false; throw new Error('simulated VERSION_DB write interruption'); }
            state.writes++; ensure(values); values[row - 1][column - 1] = value;
          },
          _format: ''
        };
        return range;
      },
      _values: values,
      _formulas: formulas
    };
    return sheet;
  }
  function fixture(version, headers, ruleRows, options) {
    state.versionFormat = version === DB_VERSION ? '@' : 'General';
    const confRows = [['VERSION_DB', version, 'schema'], ['PROCEDIMIENTOS_V19_ACTIVO', options && options.flag || 'NO', 'flag']];
    const config = makeSheet(DB.Configuracion, confRows, DB.Configuracion.length);
    const rules = makeSheet(headers, ruleRows, options && options.maxColumns || 8);
    const other = {
      ReglasResponsables: rules,
      Configuracion: config,
      getSheetByName: name => name === 'ReglasResponsables' ? rules : name === 'Configuracion' ? config : null
    };
    return { ss: other, config, rules };
  }
  const ruleRows = Array.from({ length: 66 }, (_, i) => ['OP-' + i, 'ACCION_' + i, 'RRHH', false, '', '', false]);
  const originalRows = JSON.stringify(ruleRows);
  try {
    authExigirAdminGlobal_ = () => { if (!state.admin) throw new Error('ADMIN global requerido.'); return { email: 'admin@example.test' }; };
    SpreadsheetApp.getActiveSpreadsheet = () => state.fixture && state.fixture.ss;
    LockService.getScriptLock = () => ({ tryLock: () => { state.lockCalls++; return state.lockAvailable; }, releaseLock: () => {} });
    SpreadsheetApp.flush = () => { state.flushes++; if (state.failFlushOnce === true) { state.failFlushOnce = false; throw new Error('simulated interruption after header'); } };
    Logger.log = value => state.logs.push(String(value));

    state.fixture = fixture('1.5.0', INSTALADOR_REGLAS_RESPONSABLES_V19_5_, ruleRows);
    const pre = previsualizarMigracionHerenciaResponsablesV19();
    assert(pre.apta_para_migrar && pre.registros_existentes === 66 && pre.estado === 'LISTA' && pre.columna_h_disponible,
      '1.5.0 con siete encabezados y 66 filas ofrece migración apta');
    assert(state.writes === 0 && state.formats === 0 && state.flushes === 0 && state.lockCalls === 0,
      'previsualización no escribe, formatea, hace flush ni toma lock');

    const beforeRules = JSON.stringify(state.fixture.rules._values.slice(1).map(row => row.slice(0, 7)));
    const migrated = migrarHerenciaResponsablesV19();
    assert(migrated.ok && migrated.migrado && migrated.version === INSTALADOR_VERSION_HERENCIA_RESP_OBJETIVO_V19_ && migrated.reglas_preservadas === 66,
      'migración normal completa y reporta estructura');
    assert(JSON.stringify(instaladorLeerEncabezados_(state.fixture.rules)) === JSON.stringify(DB.ReglasResponsables) &&
      JSON.stringify(state.fixture.rules._values.slice(1).map(row => row.slice(0, 7))) === beforeRules &&
      JSON.stringify(state.fixture.rules._values.slice(1).map(row => row[7] || '')) === JSON.stringify(Array(66).fill('')),
      'agrega solo el encabezado H y conserva íntegros los 66 registros');
    assert(state.fixture.config._values[1][1] === INSTALADOR_VERSION_HERENCIA_RESP_OBJETIVO_V19_ && state.fixture.config.getRange(2, 2).getNumberFormat() === '@',
      'VERSION_DB se escribe como texto con formato literal @');
    const writesAfterMigration = state.writes, formatsAfterMigration = state.formats;
    const repeated = migrarHerenciaResponsablesV19();
    assert(repeated.ya_migrada && !repeated.cambios_realizados && state.writes === writesAfterMigration && state.formats === formatsAfterMigration,
      'repetición 1.6.0 no modifica celdas ni formatos');
    const alreadyPreview = previsualizarMigracionHerenciaResponsablesV19();
    assert(alreadyPreview.ya_migrada && alreadyPreview.apta_para_migrar,
      '1.6.0 con ocho encabezados se reconoce como migración ya completada');

    state.fixture = fixture('1.5.0', INSTALADOR_REGLAS_RESPONSABLES_V19_5_, ruleRows, { maxColumns: 7 });
    const insertColumnPreview = previsualizarMigracionHerenciaResponsablesV19();
    assert(insertColumnPreview.apta_para_migrar && !insertColumnPreview.columna_h_disponible && insertColumnPreview.requiere_insertar_columna,
      'previsualiza la inserción de H cuando la hoja tiene solo siete columnas físicas');
    assert(migrarHerenciaResponsablesV19().migrado && state.fixture.rules.getMaxColumns() === 8,
      'inserta la columna H faltante sin tocar las siete columnas de datos');

    state.fixture = fixture('1.5.0', DB.ReglasResponsables, ruleRows);
    const recovery = previsualizarMigracionHerenciaResponsablesV19();
    assert(recovery.apta_para_migrar && recovery.migracion_parcial_recuperable && recovery.ya_migrada === false,
      '1.5.0 con encabezado nuevo y H2:H vacío reconoce recuperación segura');
    const recoveryResult = migrarHerenciaResponsablesV19();
    assert(recoveryResult.migrado && state.fixture.config._values[1][1] === INSTALADOR_VERSION_HERENCIA_RESP_OBJETIVO_V19_,
      'recuperación termina actualizando VERSION_DB sin reescribir filas');
    state.fixture = fixture('1.5.0', DB.ReglasResponsables, ruleRows);
    state.fixture.rules._formulas[0][7] = '="hereda_de_accion"';
    assert(!previsualizarMigracionHerenciaResponsablesV19().apta_para_migrar,
      'un encabezado H1 generado por fórmula no se acepta como migración parcial');

    state.fixture = fixture('1.6.0', INSTALADOR_REGLAS_RESPONSABLES_V19_5_, ruleRows);
    assert(!previsualizarMigracionHerenciaResponsablesV19().apta_para_migrar, '1.6.0 con siete encabezados se rechaza');
    state.fixture = fixture('9.9.9', INSTALADOR_REGLAS_RESPONSABLES_V19_5_, ruleRows);
    assert(!previsualizarMigracionHerenciaResponsablesV19().apta_para_migrar, 'versiones desconocidas se rechazan');
    state.fixture = fixture('1.5.0', ['operacion_id','accion','rol_responsable','seleccion_manual','alcance_tipo','activo','alcance_id'], ruleRows);
    assert(!previsualizarMigracionHerenciaResponsablesV19().apta_para_migrar, 'encabezados incorrectos se rechazan');

    state.fixture = fixture('1.5.0', INSTALADOR_REGLAS_RESPONSABLES_V19_5_, ruleRows);
    state.fixture.rules._values[1][7] = 'ocupado';
    assert(!previsualizarMigracionHerenciaResponsablesV19().apta_para_migrar, 'valor existente en H2 bloquea sin sobrescribir');
    state.fixture = fixture('1.5.0', INSTALADOR_REGLAS_RESPONSABLES_V19_5_, ruleRows);
    state.fixture.rules._formulas[1][7] = '=""';
    assert(!previsualizarMigracionHerenciaResponsablesV19().apta_para_migrar, 'fórmula vacía en H2 bloquea');
    state.fixture = fixture('1.5.0', INSTALADOR_REGLAS_RESPONSABLES_V19_5_, ruleRows);
    state.fixture.rules._formulas[0][7] = '=""';
    assert(!previsualizarMigracionHerenciaResponsablesV19().apta_para_migrar, 'fórmula vacía en H1 bloquea aunque el valor se vea vacío');
    state.fixture = fixture('1.5.0', INSTALADOR_REGLAS_RESPONSABLES_V19_5_, ruleRows);
    state.fixture.rules._formulas[1][7] = '=""';
    let helperFormulaError = '';
    try { instaladorMigrarHerenciaResponsablesV19_(state.fixture.rules, DB.ReglasResponsables); } catch (error) { helperFormulaError = error.message; }
    assert(helperFormulaError.includes('contiene fórmulas') && !state.fixture.rules._values[0][7],
      'el helper reutilizado vuelve a comprobar fórmulas antes de agregar el encabezado');
    state.fixture = fixture('1.5.0', INSTALADOR_REGLAS_RESPONSABLES_V19_5_, ruleRows);
    state.fixture.config._formulas[1][1] = '="1.5.0"';
    assert(!previsualizarMigracionHerenciaResponsablesV19().apta_para_migrar, 'VERSION_DB derivada por fórmula no se sobrescribe');

    state.fixture = fixture('1.5.0', INSTALADOR_REGLAS_RESPONSABLES_V19_5_, ruleRows);
    state.fixture.rules.insertColumnsAfter = () => { throw new Error('should not need insertion'); };
    state.failFlushOnce = true;
    let interrupted = '';
    try { migrarHerenciaResponsablesV19(); } catch (error) { interrupted = error.message; }
    assert(interrupted.includes('simulated interruption') && state.fixture.config._values[1][1] === '1.5.0' &&
      previsualizarMigracionHerenciaResponsablesV19().migracion_parcial_recuperable,
      'interrupción tras escribir encabezado queda en estado recuperable');
    assert(migrarHerenciaResponsablesV19().migrado, 'reintento completa el estado parcial de encabezado');

    state.fixture = fixture('1.5.0', INSTALADOR_REGLAS_RESPONSABLES_V19_5_, ruleRows);
    state.failVersionValueOnce = true;
    let versionInterrupted = '';
    try { migrarHerenciaResponsablesV19(); } catch (error) { versionInterrupted = error.message; }
    assert(versionInterrupted.includes('VERSION_DB write interruption') && state.fixture.config._values[1][1] === '1.5.0' &&
      previsualizarMigracionHerenciaResponsablesV19().migracion_parcial_recuperable,
      'interrupción al escribir VERSION_DB conserva una recuperación segura');
    assert(migrarHerenciaResponsablesV19().migrado, 'reintento completa la actualización textual de VERSION_DB');

    state.fixture = fixture('1.5.0', INSTALADOR_REGLAS_RESPONSABLES_V19_5_, ruleRows, { flag: 'SI' });
    assert(!previsualizarMigracionHerenciaResponsablesV19().apta_para_migrar, 'flag activo bloquea previsualización de aplicación');
    let flagError = '';
    try { migrarHerenciaResponsablesV19(); } catch (error) { flagError = error.message; }
    assert(flagError.includes('PROCEDIMIENTOS_V19_ACTIVO') && state.fixture.rules._values[0][7] === '', 'flag activo bloquea sin escritura');

    state.fixture = fixture('1.5.0', INSTALADOR_REGLAS_RESPONSABLES_V19_5_, ruleRows);
    state.lockAvailable = false;
    let lockError = '';
    try { migrarHerenciaResponsablesV19(); } catch (error) { lockError = error.message; }
    assert(lockError.includes('otra operación administrativa') && !state.fixture.rules._values[0][7], 'lock no disponible bloquea la escritura (' + lockError + ')');
    state.lockAvailable = true;

    state.admin = false;
    let deniedPreview = '', deniedApply = '';
    try { previsualizarMigracionHerenciaResponsablesV19(); } catch (error) { deniedPreview = error.message; }
    try { migrarHerenciaResponsablesV19(); } catch (error) { deniedApply = error.message; }
    assert(deniedPreview.includes('ADMIN global') && deniedApply.includes('ADMIN global'), 'ambas funciones requieren ADMIN global');
    assert(JSON.stringify(ruleRows) === originalRows, 'los fixtures fuente se conservan');
    return { ok: true, escenarios: 16, filas_preservadas: 66, escrituras_preview: 0, recuperaciones: 2 };
  } finally {
    authExigirAdminGlobal_ = oldAuth;
    SpreadsheetApp.getActiveSpreadsheet = oldSpreadsheet;
    LockService.getScriptLock = oldLock;
    SpreadsheetApp.flush = oldFlush;
    Logger.log = oldLog;
  }
}
