function pruebaConfiguracionContinuidadFase2HV19Pura() {
  const assert = (ok, message) => { if (!ok) throw new Error('Configuración continuidad 2H: ' + message); };
  const names = ['ctxCrearV18_', 'ctxLeerTablaV18_', 'ctxPorIndiceV18_', 'ctxCabecerasV18_', 'ctxInsertarFilasV18_', 'ctxHojaV18_', 'authExigirAdminGlobal_',
    'authPerfilContextoV18_', 'procedimientosV19FlagActivo_'];
  const saved = Object.fromEntries(names.map(name => [name, globalThis[name]]));
  const oldLock = LockService.getScriptLock, oldLog = Logger.log;
  const oldGetActiveSpreadsheet = SpreadsheetApp.getActiveSpreadsheet, oldNewDataValidation = SpreadsheetApp.newDataValidation;
  const ops = [['SV-SS','PP-SV-SS'],['SV-SA','PP-SV-SA-SM'],['SV-SM','PP-SV-SA-SM'],['MX-AGS','PP-MX'],['MX-GPE','PP-MX'],['MX-01','PP-MX'],['MX-02','PP-MX']]
    .map(([operacion_id, perfil_proceso_id]) => ({ operacion_id, perfil_proceso_id, activa: true }));
  const profiles = [...new Set(ops.map(row => row.perfil_proceso_id))].map(perfil_proceso_id => ({ perfil_proceso_id, codigo: perfil_proceso_id, nombre: perfil_proceso_id, activo: true }));
  const roleByOp = operationId => operationId === 'SV-SS' || operationId.startsWith('MX-') ? 'RRHH' : 'GERENCIA';
  const legacyRole = op => op === 'SV-SS' ? ['RRHH','RRHH','IT','RRHH','RRHH','GERENCIA'] :
    ['SV-SA','SV-SM'].includes(op) ? Array(6).fill('GERENCIA') :
      ['RRHH','RRHH','GERENCIA', ['MX-01','MX-02'].includes(op) ? 'VARIABLE' : 'GERENCIA', ['MX-01','MX-02'].includes(op) ? 'VARIABLE' : 'GERENCIA', 'GERENCIA'];
  const legacy = ops.flatMap(op => PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_.map((action,index) => ({ operacion_id: op.operacion_id,
    accion: action, rol_responsable: legacyRole(op.operacion_id)[index], seleccion_manual: legacyRole(op.operacion_id)[index] === 'VARIABLE', alcance_tipo: '', alcance_id: '', activo: false, hereda_de_accion: '' })));
  const normalized = procedimientosV19PlanificarNormalizacionResponsables_({ operaciones: ops, perfiles: profiles, reglas_responsables: legacy }).filas_propuestas;
  const relations = CONFIG_TICKET_F2G_ACCIONES_HEREDADAS_.map(([accion,hereda_de_accion]) => configTicketF2GReglaHerencia_(accion,hereda_de_accion));
  const hitosInitial = ops.map(op => configFase2FReglaJefe_(op.operacion_id));
  const systems = ['CORREO','PROKEY','PROCLOUD','ACADEMIA','SALESFORCE'].map(sistema_id => ({ sistema_id, nombre: sistema_id, activo: true }));
  const state = { admin: true, writes: 0, logs: [], flag: false, lock: true, failMilestoneBatchOnce: false, snapshotRules: null,
    validationActions: PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_.slice(), formulaCell: null,
    tables: { Operaciones: ops, PerfilesProceso: profiles, Sistemas: systems, ReglasResponsables: legacy.concat(normalized, relations),
      ReglasHitos: hitosInitial, ReglasProveedor: ops.map(op => ({ regla_proveedor_id: 'P-' + op.operacion_id, alcance_tipo: 'OPERACION', alcance_id: op.operacion_id,
        proveedor_codigo: 'ARGENTINA_FRANQUICIANTE', aplicable: true, sistemas_ids_json: JSON.stringify(systems.map(row => row.sistema_id)), activo: true })),
      AjustesPlantillas: [], ContinuidadAccesos: [], SolicitudesBajaExterna: [], Auditoria: [],
      Configuracion: [{ clave: 'VERSION_DB', valor: '1.6.0' }, { clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'NO' }],
      Permisos: ops.flatMap(op => ['RRHH','GERENCIA','IT'].map(rol => ({ rol, operacion_id: op.operacion_id }))),
      Movimientos: [{ tipo: 'OFFBOARDING', estado: 'EN_BAJA', operacion_id: 'SV-SS', jefatura_verificacion_estado: 'PENDIENTE_VINCULACION' }] } };
  const legacyBaseline = JSON.stringify(state.tables.ReglasResponsables);
  const auditBaseline = JSON.stringify(state.tables.Auditoria);
  const hitoBaseline = JSON.stringify(state.tables.ReglasHitos);
  const providerBaseline = JSON.stringify(state.tables.ReglasProveedor);
  try {
    const validationRule = actions => ({ getCriteriaType: () => 'VALUE_IN_LIST', getCriteriaValues: () => [actions, true], getAllowInvalid: () => false });
    const physicalSheet = table => ({
      getMaxRows: () => 1100,
      getLastRow: () => (state.tables[table] || []).length + 1,
      getRange: (row, col, numRows, numCols) => ({
        getValues: () => {
          if (row === 1) return [DB[table].slice(col - 1, col - 1 + numCols)];
          const source = state.tables[table] || [];
          return Array.from({ length: numRows }, (_, offset) => {
            const item = source[row + offset - 2] || {};
            return DB[table].slice(col - 1, col - 1 + numCols).map(key => item[key] === undefined ? '' : item[key]);
          });
        },
        getFormulas: () => Array.from({ length: numRows }, (_, offset) => Array.from({ length: numCols }, (_, colOffset) =>
          state.formulaCell && state.formulaCell.row === row + offset && state.formulaCell.col === col + colOffset ? '=IF(1=1,"","x")' : '')),
        getDataValidations: () => Array.from({ length: numRows }, () => [state.validationActions ? validationRule(state.validationActions) : null]),
        setDataValidation: rule => { state.writes++; state.validationActions = rule.getCriteriaValues()[0].slice(); }
      })
    });
    const rulesPhysical = physicalSheet('ReglasResponsables');
    const milestonesPhysical = physicalSheet('ReglasHitos');
    ctxHojaV18_ = (_ctx, table) => table === 'ReglasResponsables' ? rulesPhysical : table === 'ReglasHitos' ? milestonesPhysical : null;
    SpreadsheetApp.getActiveSpreadsheet = () => ({ getSheetByName: name => name === 'ReglasResponsables' ? rulesPhysical : name === 'ReglasHitos' ? milestonesPhysical : null });
    SpreadsheetApp.newDataValidation = () => {
      let actions = [];
      const builder = { requireValueInList: list => { actions = list.slice(); return builder; }, setAllowInvalid: () => builder,
        build: () => validationRule(actions) };
      return builder;
    };
    ctxCrearV18_ = () => ({ fixture: true, tables: state.tables });
    ctxLeerTablaV18_ = (_ctx, name) => name === 'ReglasResponsables'
      ? (state.tables[name] || []).filter(row => !procedimientosV19FilaResponsabilidadVacia_(row))
      : (state.tables[name] || []);
    ctxPorIndiceV18_ = (_ctx, table, key, value) => {
      const matches = (state.tables[table] || []).filter(row => row[key] === value);
      if (matches.length > 1) throw new Error('duplicate ' + table + ' key');
      return matches[0] || null;
    };
    ctxCabecerasV18_ = (_ctx, name) => DB[name].slice();
    ctxInsertarFilasV18_ = (_ctx, name, rows) => {
      state.writes++;
      if (name === 'ReglasHitos' && state.failMilestoneBatchOnce) {
        state.failMilestoneBatchOnce = false;
        state.tables[name].push(...rows.slice(0, 3).map(row => Object.assign({}, row)));
        throw new Error('interrupción simulada');
      }
      state.tables[name].push(...rows.map(row => Object.assign({}, row)));
      return { firstRow: 2, lastRow: rows.length + 1 };
    };
    authExigirAdminGlobal_ = () => { if (!state.admin) throw new Error('ADMIN global requerido.'); return true; };
    authPerfilContextoV18_ = () => ({ email: 'admin@test.invalid' });
    procedimientosV19FlagActivo_ = () => state.flag;
    LockService.getScriptLock = () => ({ tryLock: () => state.lock, releaseLock: () => {} });
    Logger.log = value => state.logs.push(String(value));

    const preview = resumenConfiguracionContinuidadFase2HV19();
    assert(preview.solo_lectura && preview.esquema === '1.6.0' && !preview.motor_activo && preview.aplicacion_administrativa_segura,
      'previsualización parte del esquema real esperado y está libre de conflictos: ' + JSON.stringify(preview));
    assert(preview.reglas_responsables_actuales === 72 && preview.reglas_responsables_legacy_preservadas === 42 && preview.reglas_hito_actuales === 7 && preview.reglas_proveedor === 7,
      'identifica 72 responsabilidades, 42 legacy y conserva 7 hitos y 7 reglas de proveedor');
    assert(preview.responsabilidades_nuevas === 49 && preview.resoluciones_responsables_simuladas === 49 && preview.matriz_efectiva_propuesta.length === 7 &&
      preview.matriz_efectiva_propuesta.every(row => row.acciones_resueltas === 7 && row.todas_coinciden), 'simula las siete responsabilidades en las siete operaciones');
    assert(preview.hitos_nuevos === 14 && preview.autorizaciones_efectivas_simuladas === 105 && preview.autorizaciones_por_condicion.every(row => row.resoluciones === 35 && row.correctas === 35),
      'simula las tres condiciones nominativas por operación y sistema, preservando CONTINUIDAD_SOLICITADA');
    const mx = preview.matriz_efectiva_propuesta.filter(row => row.operacion_id.startsWith('MX-'));
    assert(mx.every(row => ['SOLICITAR_CONTINUIDAD_ACCESO','REVISAR_CONTINUIDAD_ACCESO','CAMBIAR_CUSTODIO_CONTINUIDAD','LIBERAR_CONTINUIDAD_ACCESO'].every(action => row.roles_efectivos[action] === 'RRHH') &&
      ['ASEGURAR_ACCESO_PERSONAL','EJECUTAR_CAMBIO_CUSTODIO_CONTINUIDAD','EJECUTAR_LIBERACION_CONTINUIDAD'].every(action => row.roles_efectivos[action] === 'IT')),
      'México refleja responsables administrativos provisionales y ejecución técnica IT');
    const editedRule = { operacion_id: 'MX-AGS', accion: 'SOLICITAR_CONTINUIDAD_ACCESO', rol_responsable: 'GERENCIA', seleccion_manual: false,
      alcance_tipo: 'OPERACION', alcance_id: 'MX-AGS', activo: true, hereda_de_accion: '' };
    const editedRows = configContinuidadF2HResponsabilidades_(ops, state.tables.ReglasResponsables)
      .filter(row => !row.conflicto && !(row.operacion_id === editedRule.operacion_id && row.accion === editedRule.accion));
    const editedResolution = procedimientosV19ResolverResponsable_({ operaciones: ops, perfiles: state.tables.PerfilesProceso, reglas_responsables: legacy.concat(normalized, relations, editedRows, editedRule) },
      'MX-AGS', 'SOLICITAR_CONTINUIDAD_ACCESO');
    assert(editedResolution.rol === 'GERENCIA' && editedResolution.origen === 'OPERACION',
      'el motor resuelve el cambio de rol declarado en Sheets en forma dinámica, sin constante por operación');
    assert(state.logs[0].length < 8000, 'resumen compacto no se trunca en Logger (' + state.logs[0].length + ' chars)');
    assert(state.writes === 0 && JSON.stringify(state.tables.ReglasResponsables) === legacyBaseline && JSON.stringify(state.tables.ReglasHitos) === hitoBaseline &&
      JSON.stringify(state.tables.ReglasProveedor) === providerBaseline && state.logs.length === 1, 'el resumen es de solo lectura y emite un único JSON compacto');
    assert(PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_.includes('EJECUTAR_CAMBIO_CUSTODIO_CONTINUIDAD') &&
      PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_.includes('EJECUTAR_LIBERACION_CONTINUIDAD'),
      'el catálogo canónico incluye las dos acciones técnicas y alimenta la validación del instalador');

    const oldActionList = PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_.filter(action => !['EJECUTAR_CAMBIO_CUSTODIO_CONTINUIDAD','EJECUTAR_LIBERACION_CONTINUIDAD'].includes(action));
    state.validationActions = oldActionList;
    const staleValidation = resumenConfiguracionContinuidadFase2HV19();
    assert(!staleValidation.aplicacion_administrativa_segura && !staleValidation.validacion_fisica_accion.correcta &&
      staleValidation.validacion_fisica_accion.codigos_faltantes.length === 2, 'validación física anterior bloquea aplicación antes de cualquier escritura');
    const writesBeforeBlockedApply = state.writes;
    let staleApplyError = '';
    try { aplicarConfiguracionContinuidadFase2HV19(); } catch (error) { staleApplyError = error.message; }
    assert(staleApplyError.includes('resumen detecta') && state.writes === writesBeforeBlockedApply,
      'el preflight rechaza la lista física antigua sin auditoría ni configuración parcial');
    const writesBeforeValidationPreview = state.writes;
    const logsBeforeValidationPreview = state.logs.length;
    const rulesBeforeValidationPreview = JSON.stringify(state.tables.ReglasResponsables);
    const auditBeforeValidationPreview = JSON.stringify(state.tables.Auditoria);
    const validationPreview = previsualizarReparacionValidacionContinuidadFase2HV19();
    assert(validationPreview.solo_lectura && validationPreview.apta_para_reparar && !validationPreview.motor_activo &&
      !validationPreview.validacion_actual.correcta && validationPreview.codigos_actualmente_admitidos.length === oldActionList.length &&
      validationPreview.codigos_faltantes.length === 2 && validationPreview.codigos_que_conservara.length === oldActionList.length &&
      validationPreview.codigos_que_admitira_despues.length === PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_.length &&
      validationPreview.cambios_propuestos.length === 1 && validationPreview.filas_afectadas === 1099 &&
      state.writes === writesBeforeValidationPreview && JSON.stringify(state.tables.ReglasResponsables) === rulesBeforeValidationPreview &&
      JSON.stringify(state.tables.Auditoria) === auditBeforeValidationPreview && state.logs.length === logsBeforeValidationPreview + 1 &&
      state.logs[logsBeforeValidationPreview].length < 8000 && JSON.parse(state.logs[logsBeforeValidationPreview]).solo_lectura,
      'previsualización informa códigos y cambio propuesto en un JSON compacto sin modificar datos ni auditoría');
    state.admin = false;
    let previewPermissionError = '';
    try { previsualizarReparacionValidacionContinuidadFase2HV19(); } catch (error) { previewPermissionError = error.message; }
    state.admin = true;
    assert(previewPermissionError.includes('ADMIN global') && state.writes === writesBeforeValidationPreview,
      'la previsualización conserva el requisito ADMIN global');
    state.flag = true;
    const writesBeforeActiveFlagPreview = state.writes;
    const activeFlagPreview = previsualizarReparacionValidacionContinuidadFase2HV19();
    state.flag = false;
    assert(!activeFlagPreview.apta_para_reparar && activeFlagPreview.motor_activo && activeFlagPreview.errores.some(message => message.includes('PROCEDIMIENTOS_V19_ACTIVO')) &&
      state.writes === writesBeforeActiveFlagPreview, 'el flag activo bloquea la reparación propuesta sin escrituras');
    const rulesBeforeValidationRepair = JSON.stringify(state.tables.ReglasResponsables);
    const milestonesBeforeValidationRepair = JSON.stringify(state.tables.ReglasHitos);
    const providersBeforeValidationRepair = JSON.stringify(state.tables.ReglasProveedor);
    const validationRepair = repararValidacionContinuidadFase2HV19();
    assert(validationRepair.accion === 'VALIDACION_REPARADA' && validationRepair.validacion_verificada &&
      state.validationActions.length === PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_.length &&
      JSON.stringify(state.tables.ReglasResponsables) === rulesBeforeValidationRepair && JSON.stringify(state.tables.ReglasHitos) === milestonesBeforeValidationRepair &&
      JSON.stringify(state.tables.ReglasProveedor) === providersBeforeValidationRepair,
      'reparación específica solo reemplaza la validación de columna B y conserva datos de ReglasResponsables, hitos y proveedores');

    state.tables.ReglasResponsables.push({ operacion_id: 'SV-SS', accion: 'ASEGURAR_ACCESO_PERSONAL', rol_responsable: 'IT', seleccion_manual: false,
      alcance_tipo: 'OPERACION', alcance_id: 'SV-SS', activo: true, hereda_de_accion: '' });
    state.tables.ReglasResponsables.push({ operacion_id: 'MX-02', accion: '', rol_responsable: 'IT', seleccion_manual: false,
      alcance_tipo: '', alcance_id: '', activo: '', hereda_de_accion: '' });
    const interruptedSummary = resumenConfiguracionContinuidadFase2HV19();
    assert(interruptedSummary.reglas_responsables_actuales === 74 && interruptedSummary.reglas_responsables_legacy_preservadas === 42 &&
      interruptedSummary.responsabilidades_nuevas === 48 && interruptedSummary.resoluciones_responsables_simuladas === 0 &&
      interruptedSummary.matriz_efectiva_propuesta.every(row => row.acciones_resueltas === 0) && !interruptedSummary.aplicacion_administrativa_segura &&
      interruptedSummary.errores.length <= 2,
      'reproduce resumen 74/42/48 sin contar vacía como legacy ni generar cascada de conflictos');
    const beforeForensicData = JSON.stringify(state.tables);
    const beforeForensicWrites = state.writes;
    const forensic = diagnosticarInterrupcionContinuidadFase2HV19();
    assert(forensic.solo_lectura && forensic.reglas_incompletas === 1 && forensic.reglas_legacy_validas === 42 &&
      forensic.reglas_fase2h_validas === 1 && forensic.reglas_fase2h_pendientes === 48 &&
      forensic.hitos_iniciales_preservados === 7 && forensic.hitos_actuales === 7 && forensic.estado_hitos_por_operacion.length === 7 &&
      forensic.filas_sospechosas.length === 1 && forensic.filas_sospechosas[0].valores_A_H[1] === '' &&
      state.writes === beforeForensicWrites && JSON.stringify(state.tables) === beforeForensicData,
      'diagnóstico forense lee la fila incompleta sin clasificarla como legacy ni modificar datos');
    assert(!forensic.recuperacion_automatica_segura && forensic.recuperacion_bloqueada_por.length > 0,
      'una fila incompleta sin identidad demostrable bloquea recuperación automática');
    let recoveryError = '';
    const writesBeforeRecovery = state.writes;
    try { recuperarEscrituraParcialContinuidadFase2HV19(); } catch (error) { recoveryError = error.message; }
    assert(recoveryError.includes('bloqueada') && state.writes === writesBeforeRecovery,
      'la recuperación rechaza la fila ambigua sin alterar reglas ni auditoría');
    state.tables.ReglasResponsables.pop();
    state.tables.ReglasResponsables.pop();

    state.tables.ReglasResponsables.push({ operacion_id: 'MX-02', accion: 'ASEGURAR_ACCESO_PERSONAL', rol_responsable: 'IT', seleccion_manual: false,
      alcance_tipo: 'OPERACION', alcance_id: 'MX-02', activo: true, hereda_de_accion: '' });
    state.formulaCell = { row: state.tables.ReglasResponsables.length + 1, col: 3 };
    const formulaForensic = diagnosticarInterrupcionContinuidadFase2HV19();
    assert(formulaForensic.reglas_incompletas === 1 && formulaForensic.filas_sospechosas[0].razones.includes('formula_en_fila_de_configuracion'),
      'una fórmula en una fila de configuración se detecta aunque su resultado parezca válido');
    const writesBeforeFormulaApply = state.writes;
    let formulaApplyError = '';
    try { aplicarConfiguracionContinuidadFase2HV19(); } catch (error) { formulaApplyError = error.message; }
    assert((formulaApplyError.includes('No se aplicó') || formulaApplyError.includes('Preflight')) && state.writes === writesBeforeFormulaApply,
      'preflight bloquea fórmula preexistente antes de crear intención o configuración');
    state.formulaCell = null;
    state.tables.ReglasResponsables.pop();

    const beforeSparseRules = state.tables.ReglasResponsables.slice();
    const generalResponsibleRule = { operacion_id: '', accion: 'ASEGURAR_ACCESO_PERSONAL', rol_responsable: 'IT', seleccion_manual: false,
      alcance_tipo: 'GENERAL', alcance_id: '', activo: true, hereda_de_accion: '' };
    const inactiveResponsibleRule = { operacion_id: 'SV-SS', accion: 'ASEGURAR_ACCESO_PERSONAL', rol_responsable: 'IT', seleccion_manual: false,
      alcance_tipo: 'OPERACION', alcance_id: 'SV-SS', activo: false, hereda_de_accion: '' };
    assert(procedimientosV19ValidarResponsabilidades_([generalResponsibleRule], ops, profiles).reglas === 1 &&
      procedimientosV19ValidarResponsabilidades_([inactiveResponsibleRule], ops, profiles).reglas === 1,
      'las reglas GENERAL sin operacion_id y explícitas inactivas siguen siendo configuraciones válidas');
    const emptyCheckboxRow = { operacion_id: '', accion: '', rol_responsable: '', seleccion_manual: false,
      alcance_tipo: '', alcance_id: '', activo: false, hereda_de_accion: '' };
    const sparseMatrix = [DB.ReglasResponsables.slice()].concat(beforeSparseRules.map(rule => DB.ReglasResponsables.map(field => rule[field] == null ? '' : rule[field])));
    while (sparseMatrix.length < 1078) sparseMatrix.push(DB.ReglasResponsables.map(field => emptyCheckboxRow[field]));
    sparseMatrix.push(DB.ReglasResponsables.map(field => generalResponsibleRule[field] == null ? '' : generalResponsibleRule[field]));
    sparseMatrix.push(DB.ReglasResponsables.map(field => ({ rol_responsable: 'IT', seleccion_manual: false, activo: false })[field] === undefined
      ? '' : ({ rol_responsable: 'IT', seleccion_manual: false, activo: false })[field]));
    const sparseSheet = ctxPruebaHojaDBV18_(sparseMatrix);
    sparseSheet.getMaxRows = () => 1100;
    const realDbReadContext = saved.ctxCrearV18_({ esquemas: { ReglasResponsables: DB.ReglasResponsables },
      spreadsheetFactory: () => ({ getSheetByName: name => name === 'ReglasResponsables' ? sparseSheet : null }) });
    const fixtureSheetResolver = ctxHojaV18_;
    ctxHojaV18_ = saved.ctxHojaV18_;
    const realDbRead = saved.ctxLeerTablaV18_(realDbReadContext, 'ReglasResponsables');
    ctxHojaV18_ = fixtureSheetResolver;
    assert(realDbRead.length === 74 && realDbRead.every(row => !procedimientosV19FilaResponsabilidadVacia_(row)) &&
      realDbRead.some(row => row.alcance_tipo === 'GENERAL' && !row.operacion_id) && realDbRead.some(row => row.rol_responsable === 'IT' && !row.accion),
      'el lector real del contexto DB omite 1000+ huecos false y conserva reglas generales y parciales sin columna A');
    let realDbPartialError = '';
    try { procedimientosV19ValidarResponsabilidades_(realDbRead, ops, profiles); } catch (error) { realDbPartialError = error.message; }
    assert(realDbPartialError.includes('acción no admitida') && realDbPartialError.includes('(vacía)'),
      'el lector no oculta la fila parcial sin clave A y el validador la rechaza');
    while (state.tables.ReglasResponsables.length < 1029) state.tables.ReglasResponsables.push(Object.assign({}, emptyCheckboxRow));
    const validF2HRule = { operacion_id: 'SV-SS', accion: 'ASEGURAR_ACCESO_PERSONAL', rol_responsable: 'IT', seleccion_manual: false,
      alcance_tipo: 'OPERACION', alcance_id: 'SV-SS', activo: true, hereda_de_accion: '' };
    state.tables.ReglasResponsables.push(validF2HRule); // Fila física 1031 en este fixture.
    const partialIncidentRow = { operacion_id: 'SV-SS', accion: '', rol_responsable: '', seleccion_manual: false,
      alcance_tipo: '', alcance_id: '', activo: false, hereda_de_accion: '' };
    state.tables.ReglasResponsables.push(partialIncidentRow); // Fila física 1032; no se atribuye a una acción.
    while (state.tables.ReglasResponsables.length < 1078) state.tables.ReglasResponsables.push(Object.assign({}, emptyCheckboxRow));
    const sparseContextRules = ctxLeerTablaV18_({}, 'ReglasResponsables');
    assert(sparseContextRules.length === 74 && procedimientosV19FilaResponsabilidadVacia_(emptyCheckboxRow) &&
      !procedimientosV19EsLegacyResponsabilidad_(emptyCheckboxRow),
      'huecos con checkboxes false se omiten como filas, pero la regla y parcial se conservan (' + sparseContextRules.length + ')');
    assert(!procedimientosV19FilaResponsabilidadVacia_(partialIncidentRow) && !procedimientosV19EsLegacyResponsabilidad_(partialIncidentRow),
      'una fila parcial con operacion_id se conserva como anomalía, no se filtra');
    assert(!procedimientosV19FilaResponsabilidadVacia_(Object.assign({}, emptyCheckboxRow, { activo: true })),
      'un booleano true aislado también es contenido relevante, no un hueco vacío');
    let sparsePartialError = '';
    try { procedimientosV19ValidarResponsabilidades_(ctxLeerTablaV18_({}, 'ReglasResponsables'), ops, profiles); }
    catch (error) { sparsePartialError = error.message; }
    assert(sparsePartialError.includes('acción no admitida') && sparsePartialError.includes('(vacía)'),
      'una fila parcial real sigue bloqueando el resolutor');
    state.tables.ReglasResponsables.splice(1030, 1);
    assert(procedimientosV19ValidarResponsabilidades_(ctxLeerTablaV18_({}, 'ReglasResponsables'), ops, profiles).reglas === 73,
      'el validador y resolutor ignoran huecos semánticamente vacíos en una hoja extensa');
    state.tables.ReglasResponsables.splice(1030, 0, partialIncidentRow);
    const sparseBeforeDiagnostic = JSON.stringify(state.tables.ReglasResponsables);
    const sparseBeforeWrites = state.writes;
    const intendedRules = configF2HEsperadasResponsabilidades_(ops);
    const intendedMilestones = ops.flatMap(op => CONFIG_CONTINUIDAD_F2H_CONDICIONES_.map(condition => configContinuidadF2HReglaHito_(op.operacion_id, condition)));
    const intendedEvents = configContinuidadF2HEventos_({ filas_responsabilidades_propuestas: intendedRules, filas_hitos_propuestas: intendedMilestones },
      { email: 'admin@test.invalid' }, new Date(0));
    state.tables.Auditoria = intendedEvents.map(event => Object.assign({}, event, { evento_id: 'CFG-F2H-INTENT-' + event.evento_id,
      accion: 'INTENCION:' + event.accion, motivo: 'Intención previa; no evidencia escritura.' }));
    const sparseForensic = diagnosticarInterrupcionContinuidadFase2HV19();
    assert(sparseForensic.filas_logicas === 74 && sparseForensic.filas_semanticamente_vacias === 1004 &&
      sparseForensic.reglas_validas === 73 && sparseForensic.filas_genuinamente_incompletas === 1 &&
      sparseForensic.filas_con_accion_desconocida === 0 && sparseForensic.numeros_fila_anomalias[0] === 1032 &&
      sparseForensic.reglas_fase2h_validas === 1 && sparseForensic.reglas_fase2h_pendientes === 48 &&
      sparseForensic.reglas_originales_preservadas === 72 && sparseForensic.intenciones_identificadas === 63 &&
      sparseForensic.intenciones_coincidentes_con_plan === 63 && sparseForensic.auditorias_completadas === 0 &&
      sparseForensic.intenciones_no_equivalen_a_escrituras_completadas &&
      JSON.stringify(state.tables.ReglasResponsables) === sparseBeforeDiagnostic && state.writes === sparseBeforeWrites,
      'forense distingue 1004 huecos false de la anomalía, preserva 72 reglas base y es estrictamente de solo lectura');
    const sparseRecovery = previsualizarRecuperacionContinuidadFase2HV19();
    assert(!sparseRecovery.recuperacion_automatica_segura && sparseRecovery.bloqueos.some(reason => reason.includes('filas incompletas')) &&
      state.writes === sparseBeforeWrites,
      'la recuperación automática se bloquea por la fila parcial aunque existan 63 intenciones coincidentes');
    assert(state.logs[state.logs.length - 1].length < 8000 && JSON.parse(state.logs[state.logs.length - 1]).solo_lectura,
      'la previsualización de recuperación registra un resumen acotado');
    state.tables.ReglasResponsables.push(Object.assign({}, validF2HRule));
    const duplicateForensic = diagnosticarInterrupcionContinuidadFase2HV19();
    assert(duplicateForensic.duplicados === 1 && !duplicateForensic.recuperacion_automatica_segura,
      'el diagnóstico detecta un duplicado lógico sin convertirlo en regla pendiente o fila vacía');
    state.tables.ReglasResponsables.pop();
    const unknownAction = Object.assign({}, validF2HRule, { accion: 'ACCION_NO_CATALOGADA', alcance_id: 'SV-SS' });
    state.tables.ReglasResponsables.push(unknownAction);
    const unknownForensic = diagnosticarInterrupcionContinuidadFase2HV19();
    assert(unknownForensic.filas_con_accion_desconocida === 1 && unknownForensic.filas_genuinamente_incompletas === 2,
      'las acciones desconocidas se cuentan y muestran como anomalías distintas de huecos y duplicados');
    state.tables.ReglasResponsables.pop();
    const cleanupPreview = previsualizarLimpiezaResiduoContinuidadFase2HV19();
    assert(!cleanupPreview.limpieza_automatica_segura && cleanupPreview.filas_anomalas_total === 1 &&
      cleanupPreview.filas_anomalas[0].fila === 1032 && cleanupPreview.filas_anomalas[0].candidatos_de_regla_por_campos_no_vacios.length === 7 &&
      cleanupPreview.filas_anomalas[0].atribucion_probada === false && cleanupPreview.comprobacion_manual_requerida.includes('respaldo'),
      'la fila 1032 no se atribuye automáticamente: hay siete acciones candidatas y se exige contrastar respaldo');
    assert(state.logs[state.logs.length - 1].length < 8000 && JSON.parse(state.logs[state.logs.length - 1]).solo_lectura,
      'la previsualización de limpieza registra un resumen acotado');
    const unrelatedPartial = { operacion_id: 'OPERACION_AJENA', accion: '', rol_responsable: 'IT', seleccion_manual: false,
      alcance_tipo: '', alcance_id: '', activo: false, hereda_de_accion: '' };
    state.tables.ReglasResponsables.push(unrelatedPartial);
    const foreignPreviewBefore = JSON.stringify(state.tables.ReglasResponsables);
    const foreignCleanupPreview = previsualizarLimpiezaResiduoContinuidadFase2HV19();
    assert(!foreignCleanupPreview.limpieza_automatica_segura && foreignCleanupPreview.filas_anomalas_total === 2 &&
      foreignCleanupPreview.filas_anomalas.some(row => row.candidatos_de_regla_por_campos_no_vacios.length === 0) &&
      JSON.stringify(state.tables.ReglasResponsables) === foreignPreviewBefore,
      'un residuo con operación ajena se preserva y la previsualización no escribe');
    state.tables.ReglasResponsables.pop();
    state.tables.Auditoria = JSON.parse(auditBaseline);
    state.tables.ReglasResponsables = beforeSparseRules;

    state.tables.ReglasResponsables.push({ operacion_id: '', accion: '', rol_responsable: 'IT', seleccion_manual: '',
      alcance_tipo: '', alcance_id: '', activo: '', hereda_de_accion: '' });
    const missingKeySummary = resumenConfiguracionContinuidadFase2HV19();
    assert(!missingKeySummary.aplicacion_administrativa_segura && missingKeySummary.resoluciones_responsables_simuladas === 0 &&
      missingKeySummary.errores.some(message => message.includes('filas incompletas/formuladas')),
      'el preflight del resumen detecta una fila parcial que el contexto tabular habría omitido por su primera columna vacía');
    state.tables.ReglasResponsables.pop();

    state.tables.Operaciones.push({ operacion_id: 'FUTURA', perfil_proceso_id: 'PP-MX', activa: true });
    const future = resumenConfiguracionContinuidadFase2HV19();
    let futureResolve = '';
    try { procedimientosV19ResolverResponsable_({ operaciones: state.tables.Operaciones, perfiles: profiles, reglas_responsables: state.tables.ReglasResponsables }, 'FUTURA', 'ASEGURAR_ACCESO_PERSONAL'); } catch (error) { futureResolve = error.message; }
    let futureApproval = '';
    try { continuidadV19ResolverHito_({ fixture: true, tables: state.tables }, state.tables.Operaciones.at(-1), 'CAMBIO_CUSTODIO_SOLICITADO', 'CORREO'); } catch (error) { futureApproval = error.message; }
    assert(future.advertencias.some(message => message.includes('FUTURA')) && futureResolve.includes('No existe una resolución completa') &&
      futureApproval.includes('Falta configurar'), 'la operación futura no hereda una responsabilidad ni aprobación implícita');
    state.tables.Operaciones.pop();

    const bad = { operacion_id: 'MX-AGS', accion: 'ASEGURAR_ACCESO_PERSONAL', rol_responsable: 'GERENCIA', seleccion_manual: false,
      alcance_tipo: 'OPERACION', alcance_id: 'MX-AGS', activo: true, hereda_de_accion: '' };
    state.tables.ReglasResponsables.push(bad);
    const conflict = resumenConfiguracionContinuidadFase2HV19();
    assert(!conflict.aplicacion_administrativa_segura && conflict.conflictos.length > 0, 'una regla incompatible bloquea la aplicación sin corregirse silenciosamente');
    const incompatibleRecovery = previsualizarRecuperacionContinuidadFase2HV19();
    assert(!incompatibleRecovery.recuperacion_automatica_segura && incompatibleRecovery.bloqueos.some(message => message.includes('incompatibles')),
      'una fila completa incompatible se conserva y bloquea recuperación en lugar de atribuirla al intento');
    state.tables.ReglasResponsables.pop();
    const broadHito = { regla_hito_id: 'H-GENERAL-CHANGE', alcance_tipo: 'GENERAL', alcance_id: '', tipo_movimiento: 'OFFBOARDING',
      hito_codigo: 'CONTINUIDAD_CUENTA', condicion_codigo: 'CAMBIO_CUSTODIO_SOLICITADO', rol_aprobador: 'JEFE_INMEDIATO',
      aprobacion_requerida: true, orden: 1, activo: true, comentario: '', sistema_id: '' };
    state.tables.ReglasHitos.push(broadHito);
    const broadConflict = resumenConfiguracionContinuidadFase2HV19();
    assert(!broadConflict.aplicacion_administrativa_segura && broadConflict.conflictos.some(message => message.includes('extendería la autoridad')),
      'regla GENERAL que concedería autoridad a operaciones futuras bloquea la propuesta');
    state.tables.ReglasHitos.pop();

    state.admin = false;
    let denied = '', deniedApply = '';
    const writesBeforePermissionChecks = state.writes;
    try { resumenConfiguracionContinuidadFase2HV19(); } catch (error) { denied = error.message; }
    try { aplicarConfiguracionContinuidadFase2HV19(); } catch (error) { deniedApply = error.message; }
    let deniedForensic = '', deniedValidationRepair = '';
    try { diagnosticarInterrupcionContinuidadFase2HV19(); } catch (error) { deniedForensic = error.message; }
    try { repararValidacionContinuidadFase2HV19(); } catch (error) { deniedValidationRepair = error.message; }
    assert(denied.includes('ADMIN global') && deniedApply.includes('ADMIN global') && deniedForensic.includes('ADMIN global') &&
      deniedValidationRepair.includes('ADMIN global') && state.writes === writesBeforePermissionChecks,
      'diagnósticos, aplicación y reparación requieren ADMIN global');
    state.admin = true;

    state.failMilestoneBatchOnce = true;
    let partial = ''; try { aplicarConfiguracionContinuidadFase2HV19(); } catch (error) { partial = error.message; }
    assert(partial.includes('escrito parcialmente') && state.tables.ReglasResponsables.length === 121 && state.tables.ReglasHitos.length === 10,
      'interrupción conserva inserciones parciales y las intenciones previas permiten reintento (' + partial + '; ' + state.tables.ReglasResponsables.length + '/' + state.tables.ReglasHitos.length + ')');
    const afterPartial = resumenConfiguracionContinuidadFase2HV19();
    assert(afterPartial.aplicacion_administrativa_segura, 'estado parcial reconocido como reintentable: ' + JSON.stringify({ row: state.tables.ReglasHitos.find(row => String(row.regla_hito_id || '').startsWith('F2H')), errores: afterPartial.errores, conflictos: afterPartial.conflictos, responsables: afterPartial.responsabilidades_nuevas, hitos: afterPartial.hitos_nuevos, res: afterPartial.resoluciones_responsables_simuladas, auth: afterPartial.autorizaciones_efectivas_simuladas }));
    const recoveryPreview = previsualizarRecuperacionContinuidadFase2HV19();
    assert(recoveryPreview.recuperacion_automatica_segura && recoveryPreview.reglas_completas_reconocidas === 49,
      'forense reconoce reglas completas auditadas y permite reintento de las faltantes: ' + JSON.stringify(recoveryPreview));
    const intentToTamper = state.tables.Auditoria.find(row => String(row.evento_id || '').includes('INTENT-CFG-F2H-RESP-'));
    const priorIntentValue = intentToTamper.valor_nuevo;
    intentToTamper.valor_nuevo = '{"corrupto":true}';
    const auditMismatch = previsualizarRecuperacionContinuidadFase2HV19();
    assert(!auditMismatch.recuperacion_automatica_segura && auditMismatch.bloqueos.some(message => message.includes('intenciones')),
      'una intención de auditoría contradictoria bloquea la recuperación');
    intentToTamper.valor_nuevo = priorIntentValue;
    const recovered = recuperarEscrituraParcialContinuidadFase2HV19();
    assert(recovered.hitos_agregados === 11 && recovered.responsabilidades_agregadas === 0 && state.tables.ReglasHitos.length === 21 && state.tables.ReglasResponsables.length === 121,
      'reintento completa únicamente reglas faltantes sin duplicar');
    assert(JSON.stringify(state.tables.ReglasResponsables.slice(0, 72)) === legacyBaseline && JSON.stringify(state.tables.ReglasHitos.slice(0, 7)) === hitoBaseline,
      'las 72 responsabilidades existentes y las siete autorizaciones iniciales quedan byte a byte preservadas');
    const auditCount = state.tables.Auditoria.length;
    const repeated = aplicarConfiguracionContinuidadFase2HV19();
    assert(repeated.accion === 'SIN_CAMBIOS' && state.tables.Auditoria.length === auditCount && state.tables.ReglasHitos.length === 21,
      'repetición completa no duplica reglas ni auditoría');

    state.flag = true;
    const flagSummary = resumenConfiguracionContinuidadFase2HV19();
    let flagApply = '';
    try { aplicarConfiguracionContinuidadFase2HV19(); } catch (error) { flagApply = error.message; }
    let flagRepair = '';
    const writesBeforeFlagRepair = state.writes;
    try { repararValidacionContinuidadFase2HV19(); } catch (error) { flagRepair = error.message; }
    assert(flagSummary.motor_activo && !flagSummary.aplicacion_administrativa_segura && flagApply.includes('debe permanecer en NO'),
      'el motor activo bloquea resumen seguro y aplicación administrativa');
    assert(flagRepair.includes('debe permanecer en NO') && state.writes === writesBeforeFlagRepair,
      'el motor activo también bloquea la reparación de validación sin escritura');
    state.flag = false;
    assert(state.tables.ReglasResponsables.filter(procedimientosV19EsLegacyResponsabilidad_).length === 42 &&
      JSON.stringify(state.tables.ReglasProveedor) === providerBaseline && !state.tables.Movimientos.some(row => row.movimiento_id === 'OFF-2026-0001'),
      'las reglas legacy, proveedor y movimientos de prueba permanecen intactos');
    return { ok: true, reglasResponsables: state.tables.ReglasResponsables.length, reglasHitos: state.tables.ReglasHitos.length, auditoria: state.tables.Auditoria.length };
  } finally {
    names.forEach(name => { globalThis[name] = saved[name]; });
    LockService.getScriptLock = oldLock;
    Logger.log = oldLog;
    SpreadsheetApp.getActiveSpreadsheet = oldGetActiveSpreadsheet;
    SpreadsheetApp.newDataValidation = oldNewDataValidation;
  }
}
