function pruebaContinuidadAccesosV19Pura() {
  const assert = (condition, message) => { if (!condition) throw new Error('Continuidad V1.9: ' + message); };
  const names = ['ctxCrearV18_', 'ctxLeerTablaV18_', 'ctxPorIndiceV18_', 'ctxFilasPorIndiceV18_', 'ctxCabecerasV18_', 'ctxEscribirRangoV18_', 'ctxInsertarFilasV18_', 'authPerfilContextoV18_', 'authTienePermisoContextoV18_', 'authConstruirPerfilContextoV18_', 'authExigirAdminGlobal_', 'procedimientosV19ResolverResponsableContexto_', 'procedimientosV19FlagActivo_', 'procedimientosV19ValidarInstaladorPreflight_', 'dbNuevoId_', 'calendarioV19HoyOperacion_'];
  const saved = Object.fromEntries(names.map(name => [name, globalThis[name]]));
  const oldLock = LockService.getScriptLock;
  const oldMail = MailApp.sendEmail;
  const oldLogger = Logger.log;
  const state = { actor: 'rrhh@example.test', roles: ['RRHH'], flag: false, lock: true, auditFailOnce: false, ledgerFailOnce: false, id: 0,
    tables: {
      Movimientos: [{ movimiento_id: 'OFF-1', codigo: 'OFF-2026-0001', tipo: 'OFFBOARDING', persona_id: 'P-1', operacion_id: 'SV-SS', estado: 'EN_BAJA' }],
      Personas: [{ persona_id: 'P-1', jefe_inmediato_usuario_id: '' }],
      Operaciones: [{ operacion_id: 'SV-SS', perfil_proceso_id: 'PP-SS', zona_horaria: 'America/El_Salvador', activa: true }],
      PerfilesProceso: [{ perfil_proceso_id: 'PP-SS', codigo: 'PP-SS', nombre: 'San Salvador', activo: true }],
      Usuarios: [
        { usuario_id: 'U-RRHH', email: 'rrhh@example.test', nombre: 'RRHH', activo: true },
        { usuario_id: 'U-IT', email: 'it@example.test', nombre: 'IT', activo: true },
        { usuario_id: 'U-MANAGER', email: 'manager@example.test', nombre: 'Jefatura', activo: true },
        { usuario_id: 'U-OTHER-MANAGER', email: 'other-manager@example.test', nombre: 'Gerencia distinta', activo: true },
        { usuario_id: 'U-OUTSIDER', email: 'outsider@example.test', nombre: 'Fuera', activo: true }
      ],
      Permisos: [
        { email: 'rrhh@example.test', rol: 'RRHH', operacion_id: 'SV-SS' },
        { email: 'it@example.test', rol: 'IT', operacion_id: 'SV-SS' },
        { email: 'manager@example.test', rol: 'GERENCIA', operacion_id: 'SV-SS' },
        { email: 'other-manager@example.test', rol: 'GERENCIA', operacion_id: 'SV-SS' },
        { email: 'outsider@example.test', rol: 'IT', operacion_id: 'SV-SA' }
      ],
      Sistemas: [{ sistema_id: 'SYS-A', nombre: 'Correo', activo: true }, { sistema_id: 'SYS-B', nombre: 'Drive', activo: true }],
      Accesos: [
        { acceso_id: 'A-1', persona_id: 'P-1', sistema_id: 'SYS-A', usuario_sistema: 'no-se-expone', estado: 'HABILITADO', movimiento_alta_id: 'ONB-1' },
        { acceso_id: 'A-2', persona_id: 'P-1', sistema_id: 'SYS-A', usuario_sistema: 'no-se-expone-2', estado: 'HABILITADO', movimiento_alta_id: 'ONB-1' },
        { acceso_id: 'A-3', persona_id: 'P-1', sistema_id: 'SYS-B', estado: 'REPORTADO' },
        { acceso_id: 'A-4', persona_id: 'P-1', sistema_id: 'SYS-B', estado: 'HABILITADO' },
        { acceso_id: 'A-5', persona_id: 'P-1', sistema_id: 'SYS-B', estado: 'HABILITADO' },
        { acceso_id: 'A-6', persona_id: 'P-1', sistema_id: 'SYS-B', estado: 'HABILITADO' },
        { acceso_id: 'A-FOREIGN', persona_id: 'P-OTHER', sistema_id: 'SYS-A', estado: 'HABILITADO' }
      ],
      ContinuidadAccesos: [], Auditoria: [], ReglasHitos: [
        { regla_hito_id: 'H-1', alcance_tipo: 'OPERACION', alcance_id: 'SV-SS', tipo_movimiento: 'OFFBOARDING', hito_codigo: 'CONTINUIDAD_CUENTA', condicion_codigo: 'CONTINUIDAD_SOLICITADA', rol_aprobador: 'GERENCIA', aprobacion_requerida: true, orden: 1, activo: true },
        { regla_hito_id: 'H-2', alcance_tipo: 'OPERACION', alcance_id: 'SV-SS', tipo_movimiento: 'OFFBOARDING', hito_codigo: 'CONTINUIDAD_CUENTA', condicion_codigo: 'CAMBIO_CUSTODIO_SOLICITADO', rol_aprobador: 'GERENCIA', aprobacion_requerida: true, orden: 1, activo: true },
        { regla_hito_id: 'H-3', alcance_tipo: 'OPERACION', alcance_id: 'SV-SS', tipo_movimiento: 'OFFBOARDING', hito_codigo: 'CONTINUIDAD_CUENTA', condicion_codigo: 'LIBERACION_CONTINUIDAD_SOLICITADA', rol_aprobador: 'GERENCIA', aprobacion_requerida: true, orden: 1, activo: true }
      ],
      ReglasResponsables: PROCEDIMIENTOS_V19_ACCIONES_CONTINUIDAD_.map((action, index) => ({ operacion_id: 'SV-SS', accion: action,
        rol_responsable: action === 'SOLICITAR_CONTINUIDAD_ACCESO' ? 'RRHH' : action === 'CAMBIAR_CUSTODIO_CONTINUIDAD' || action === 'LIBERAR_CONTINUIDAD_ACCESO' ? 'GERENCIA' : 'IT',
        seleccion_manual: false, alcance_tipo: 'OPERACION', alcance_id: 'SV-SS', activo: true }))
    }
  };
  const baseline = JSON.stringify({ movement: state.tables.Movimientos, access: state.tables.Accesos });
  const responsibilityBaseline = JSON.stringify(state.tables.ReglasResponsables);
  let mailCalls = 0;
  try {
    ctxCrearV18_ = () => ({ fixture: true });
    ctxLeerTablaV18_ = (_ctx, table) => state.tables[table] || [];
    ctxPorIndiceV18_ = (_ctx, table, key, value) => {
      const rows = (state.tables[table] || []).filter(row => row[key] === value);
      if (rows.length > 1) throw new Error('Se encontraron identificadores duplicados en ' + table);
      return rows[0] || null;
    };
    ctxFilasPorIndiceV18_ = (_ctx, table, key, value) => (state.tables[table] || []).map((data, index) => ({ data, rowNumber: index + 2 })).filter(row => row.data[key] === value);
    ctxCabecerasV18_ = (_ctx, table) => DB[table].slice();
    ctxEscribirRangoV18_ = (_ctx, table, row, _column, matrix) => matrix.forEach((values, offset) => {
      const headers = DB[table];
      state.tables[table][row - 2 + offset] = Object.fromEntries(headers.map((header, index) => [header, values[index]]));
    });
    ctxInsertarFilasV18_ = (_ctx, table, rows) => {
      if (table === 'Auditoria' && state.auditFailOnce) { state.auditFailOnce = false; throw new Error('simulated audit write failure'); }
      if (table === 'ContinuidadAccesos' && state.ledgerFailOnce) { state.ledgerFailOnce = false; state.tables[table].push(Object.assign({}, rows[0])); throw new Error('simulated partial ledger write'); }
      state.tables[table].push(...rows.map(row => Object.assign({}, row)));
      return { firstRow: 2, lastRow: state.tables[table].length + 1 };
    };
    authPerfilContextoV18_ = () => ({ email: state.actor, usuario_id: (state.tables.Usuarios.find(row => row.email === state.actor) || {}).usuario_id || '', roles: state.roles, permisos: state.tables.Permisos.filter(row => row.email === state.actor) });
    authTienePermisoContextoV18_ = (profile, role, operationId) => profile.permisos.some(row => row.rol === role && (row.operacion_id === '*' || row.operacion_id === operationId)) || profile.permisos.some(row => row.rol === 'ADMIN' && row.operacion_id === '*');
    authConstruirPerfilContextoV18_ = (_ctx, email) => {
      const user = state.tables.Usuarios.find(row => row.email === email && row.activo === true);
      if (!user) throw new Error('custodio no activo');
      const permissions = state.tables.Permisos.filter(row => row.email === email);
      if (!permissions.length) throw new Error('custodio sin permisos');
      return { email, usuario_id: user.usuario_id || '', permisos: permissions };
    };
    procedimientosV19ResolverResponsableContexto_ = (ctx, operation, action) => procedimientosV19ResolverResponsable_({
      operaciones: ctxLeerTablaV18_(ctx, 'Operaciones'), perfiles: ctxLeerTablaV18_(ctx, 'PerfilesProceso'), reglas_responsables: ctxLeerTablaV18_(ctx, 'ReglasResponsables')
    }, operation, action);
    procedimientosV19FlagActivo_ = () => state.flag;
    authExigirAdminGlobal_ = () => ({ email: 'admin@example.test', roles: ['ADMIN'], permisos: [{ rol: 'ADMIN', operacion_id: '*' }] });
    // Keep date validation deterministic as wall-clock time advances.
    calendarioV19HoyOperacion_ = () => '2026-10-02';
    Logger.log = () => {};
    dbNuevoId_ = () => 'CONT-' + (++state.id);
    LockService.getScriptLock = () => ({ tryLock: () => state.lock, releaseLock: () => {} });
    MailApp.sendEmail = () => { mailCalls++; throw new Error('Mail is forbidden in tests'); };

    const ctx = { fixture: true };
    assert(Object.keys(DB).length === 27 && DB.ReglasHitos.at(-1) === 'sistema_id' && DB.Accesos.join('|') === 'acceso_id|persona_id|sistema_id|usuario_sistema|estado|movimiento_alta_id|fecha_alta|movimiento_baja_id|fecha_revocacion|confirmado_por|movimiento_cancelacion_id' && DB.ContinuidadAccesos.includes('acceso_id'),
      'la migración agrega catálogo y ledger de ticket más selector por sistema, preservando Accesos');
    const responsibilityColumns = DB.ReglasResponsables;
    const responsibilityRows = [
      ['SV-SS', 'CONFIRMAR_CREDENCIALES', 'RRHH', false, '', '', false],
      ['', 'CONFIRMAR_CREDENCIALES', 'RRHH', false, 'PERFIL', 'PP-SS', false],
      ['', 'ASIGNAR_EQUIPO', 'IT', false, 'GENERAL', '', false]
    ].map(row => row);
    assert(dbV19ContarRegistrosLogicos_('ReglasResponsables', responsibilityRows, responsibilityColumns) === 3,
      'el conteo lógico incluye reglas explícitas cuyo operacion_id está vacío');
    const responsibilitySheetRows = [responsibilityColumns, ...responsibilityRows];
    const responsibilitySheet = {
      getLastRow: () => responsibilitySheetRows.length,
      getRange: (row, column, count) => ({ getValues: () => responsibilitySheetRows.slice(row - 1, row - 1 + count).map(values => [values[column - 1]]) })
    };
    assert(dbV19ContarFilasLogicasHoja_('ReglasResponsables', responsibilitySheet, responsibilityColumns) === 3,
      'el contador usado por verificarInstalacion incluye filas por perfil/general');
    const legacyHitoHeaders = ['regla_hito_id','alcance_tipo','alcance_id','tipo_movimiento','hito_codigo','condicion_codigo','rol_aprobador','aprobacion_requerida','orden','activo','comentario'];
    const legacyHitoValues = legacyHitoHeaders.concat(Array(15).fill(''));
    const migrationSheet = {
      headers: legacyHitoValues,
      getName: () => 'ReglasHitos', getLastRow: () => 1, getMaxColumns: () => 26,
      getRange: (row, column, _rows, width) => ({
        getValues: () => [migrationSheet.headers.slice(column - 1, column - 1 + width)],
        setValues: values => values[0].forEach((value, index) => { migrationSheet.headers[column - 1 + index] = value; })
      })
    };
    procedimientosV19ValidarInstaladorPreflight_ = () => {};
    const migrationPlan = verificarDestino_({ getSheets: () => [migrationSheet], getSheetByName: name => name === 'ReglasHitos' ? migrationSheet : null });
    assert(migrationPlan.length === 1, 'preflight reconoce el schema 1.3.0 de ReglasHitos como migración aditiva');
    migrationPlan[0]();
    assert(migrationSheet.headers.slice(0, legacyHitoHeaders.length).join('|') === legacyHitoHeaders.join('|') && migrationSheet.headers[11] === 'sistema_id',
      'migración agrega sistema_id al final y preserva columnas anteriores');
    const afterMigrationPlan = verificarDestino_({ getSheets: () => [migrationSheet], getSheetByName: name => name === 'ReglasHitos' ? migrationSheet : null });
    assert(afterMigrationPlan.length === 0 && migrationSheet.headers[11] === 'sistema_id', 'la migración de ReglasHitos se reconoce como aplicada en reintentos sin duplicar columnas');
    const noSheetsPlan = verificarDestino_({ getSheets: () => [], getSheetByName: () => null });
    assert(Array.isArray(noSheetsPlan) && noSheetsPlan.length === 0, 'la prevalidación reconoce ContinuidadAccesos ausente como hoja aditiva y no escribe');

    const headersConfig = ['clave', 'valor', 'descripcion'];
    const configRows = [headersConfig, ['VERSION_DB', new Date('2000-05-01T00:00:00.000Z'), 'schema'], ['PROCEDIMIENTOS_V19_ACTIVO', 'NO', 'flag']];
    const configFormats = {};
    const configSheet = {
      getLastRow: () => configRows.length,
      getMaxColumns: () => headersConfig.length,
      getRange: (row, column, count, width) => ({
        getValues: () => configRows.slice(row - 1, row - 1 + (count || 1)).map(values => values.slice(column - 1, column - 1 + (width || 1))),
        getValue: () => configRows[row - 1][column - 1],
        setNumberFormat: value => { configFormats[row + ':' + column] = value; },
        setValue: value => { configRows[row - 1][column - 1] = value; },
        setValues: values => values.forEach((line, offset) => { configRows[row - 1 + offset] = line.slice(); })
      })
    };
    instaladorActualizarVersionDB_({ getSheetByName: () => configSheet });
    assert(configRows[1][1] === DB_VERSION && configFormats['2:2'] === '@' && configRows[2][1] === 'NO' && configRows[2][0] === 'PROCEDIMIENTOS_V19_ACTIVO', 'corrige VERSION_DB previamente interpretada como fecha, fuerza texto y conserva el resto');
    const versionRowCount = configRows.filter(row => row[0] === 'VERSION_DB').length;
    instaladorActualizarVersionDB_({ getSheetByName: () => configSheet });
    assert(configRows.filter(row => row[0] === 'VERSION_DB').length === versionRowCount, 'reejecución mantiene VERSION_DB idempotente');
    const configWithoutVersion = [headersConfig, ['PROCEDIMIENTOS_V19_ACTIVO', 'NO', 'flag']];
    const configWithoutVersionFormats = {};
    const configMissingVersionSheet = Object.assign({}, configSheet, {
      getLastRow: () => configWithoutVersion.length,
      getRange: (row, column, count, width) => ({
        getValues: () => configWithoutVersion.slice(row - 1, row - 1 + (count || 1)).map(values => values.slice(column - 1, column - 1 + (width || 1))),
        getValue: () => configWithoutVersion[row - 1][column - 1],
        setNumberFormat: value => { configWithoutVersionFormats[row + ':' + column] = value; },
        setValue: value => { configWithoutVersion[row - 1][column - 1] = value; },
        setValues: values => values.forEach((line, offset) => { configWithoutVersion[row - 1 + offset] = line.slice(); })
      })
    });
    instaladorActualizarVersionDB_({ getSheetByName: () => configMissingVersionSheet });
    assert(configWithoutVersion[1][0] === 'PROCEDIMIENTOS_V19_ACTIVO' && configWithoutVersion[1][1] === 'NO' && configWithoutVersion[2][0] === 'VERSION_DB' && configWithoutVersion[2][1] === DB_VERSION && configWithoutVersionFormats['3:2'] === '@',
      'si VERSION_DB falta, la migración la agrega sin modificar flags ni otras claves');
    const emptyConfigRows = [headersConfig.slice()];
    const emptyConfigFormats = {};
    const emptyConfigSheet = { getLastRow: () => emptyConfigRows.length, getMaxColumns: () => headersConfig.length, getRange: (row, column, count, width) => ({
      getValues: () => emptyConfigRows.slice(row - 1, row - 1 + (count || 1)).map(values => values.slice(column - 1, column - 1 + (width || 1))),
      setNumberFormat: value => { emptyConfigFormats[row + ':' + column] = value; },
      setValue: value => { emptyConfigRows[row - 1][column - 1] = value; },
      setValues: values => values.forEach((line, offset) => { emptyConfigRows[row - 1 + offset] = line.slice(); })
    }) };
    instaladorActualizarVersionDB_({ getSheetByName: () => emptyConfigSheet });
    assert(emptyConfigRows.length === 2 && emptyConfigRows[1][0] === 'VERSION_DB' && emptyConfigRows[1][1] === DB_VERSION && emptyConfigFormats['2:2'] === '@',
      'hoja Configuracion solo con encabezados agrega VERSION_DB como texto sin crear una lectura de cero filas');
    const existingTextRows = [headersConfig.slice(), ['VERSION_DB', '1.4.0', 'schema'], ['ANTICIPACION_ONBOARDING', 5, 'config']];
    const existingTextFormats = {};
    const existingTextSheet = { getLastRow: () => existingTextRows.length, getMaxColumns: () => headersConfig.length, getRange: (row, column, count, width) => ({
      getValues: () => existingTextRows.slice(row - 1, row - 1 + (count || 1)).map(values => values.slice(column - 1, column - 1 + (width || 1))),
      setNumberFormat: value => { existingTextFormats[row + ':' + column] = value; },
      setValue: value => { existingTextRows[row - 1][column - 1] = value; }
    }) };
    instaladorActualizarVersionDB_({ getSheetByName: () => existingTextSheet });
    assert(existingTextRows[1][1] === DB_VERSION && existingTextFormats['2:2'] === '@' && existingTextRows[2][1] === 5,
      'actualización desde versión textual conserva el resto de valores de configuración');

    const savedMilestones = state.tables.ReglasHitos.slice();
    state.tables.ReglasHitos.push(
      { regla_hito_id: 'H-PROFILE', alcance_tipo: 'PERFIL', alcance_id: 'PP-SS', tipo_movimiento: 'OFFBOARDING', hito_codigo: 'CONTINUIDAD_CUENTA', condicion_codigo: 'CONTINUIDAD_SOLICITADA', rol_aprobador: 'IT', aprobacion_requerida: false, activo: true },
      { regla_hito_id: 'H-GENERAL', alcance_tipo: 'GENERAL', alcance_id: '', tipo_movimiento: 'OFFBOARDING', hito_codigo: 'CONTINUIDAD_CUENTA', condicion_codigo: 'CONTINUIDAD_SOLICITADA', rol_aprobador: 'RRHH', aprobacion_requerida: false, activo: true }
    );
    assert(continuidadV19ResolverHito_(ctx, state.tables.Movimientos[0], 'CONTINUIDAD_SOLICITADA').scope === 'OPERACION', 'hito de operación tiene precedencia sobre perfil y general');
    state.tables.ReglasHitos = state.tables.ReglasHitos.filter(rule => rule.regla_hito_id !== 'H-1');
    assert(continuidadV19ResolverHito_(ctx, state.tables.Movimientos[0], 'CONTINUIDAD_SOLICITADA').scope === 'PERFIL', 'hito de perfil sustituye al general cuando no hay excepción de operación');
    state.tables.ReglasHitos = state.tables.ReglasHitos.filter(rule => rule.regla_hito_id !== 'H-PROFILE');
    assert(continuidadV19ResolverHito_(ctx, state.tables.Movimientos[0], 'CONTINUIDAD_SOLICITADA').scope === 'GENERAL', 'hito general funciona como fallback');
    state.tables.ReglasHitos = savedMilestones;

    state.tables.ReglasHitos = state.tables.ReglasHitos.filter(rule => rule.regla_hito_id !== 'H-1');
    state.tables.ReglasHitos.push(
      { regla_hito_id: 'H-OP-GENERIC', alcance_tipo: 'OPERACION', alcance_id: 'SV-SS', tipo_movimiento: 'OFFBOARDING', hito_codigo: 'CONTINUIDAD_CUENTA', condicion_codigo: 'CONTINUIDAD_SOLICITADA', rol_aprobador: 'GERENCIA', aprobacion_requerida: true, orden: 1, activo: true, sistema_id: '' },
      { regla_hito_id: 'H-OP-A', alcance_tipo: 'OPERACION', alcance_id: 'SV-SS', tipo_movimiento: 'OFFBOARDING', hito_codigo: 'CONTINUIDAD_CUENTA', condicion_codigo: 'CONTINUIDAD_SOLICITADA', rol_aprobador: 'IT', aprobacion_requerida: true, orden: 1, activo: true, sistema_id: 'SYS-A' },
      { regla_hito_id: 'H-PROFILE-B', alcance_tipo: 'PERFIL', alcance_id: 'PP-SS', tipo_movimiento: 'OFFBOARDING', hito_codigo: 'CONTINUIDAD_CUENTA', condicion_codigo: 'CONTINUIDAD_SOLICITADA', rol_aprobador: 'RRHH', aprobacion_requerida: true, orden: 1, activo: true, sistema_id: 'SYS-B' }
    );
    assert(continuidadV19ResolverHito_(ctx, state.tables.Movimientos[0], 'CONTINUIDAD_SOLICITADA', 'SYS-A').role === 'IT', 'regla específica de sistema prevalece sobre regla genérica dentro del mismo alcance');
    assert(continuidadV19ResolverHito_(ctx, state.tables.Movimientos[0], 'CONTINUIDAD_SOLICITADA', 'SYS-B').role === 'GERENCIA', 'alcance OPERACION genérico prevalece sobre sistema más específico en PERFIL');
    state.tables.ReglasHitos = state.tables.ReglasHitos.filter(rule => !['H-OP-GENERIC', 'H-OP-A'].includes(rule.regla_hito_id));
    assert(continuidadV19ResolverHito_(ctx, state.tables.Movimientos[0], 'CONTINUIDAD_SOLICITADA', 'SYS-B').role === 'RRHH', 'sistema específico de PERFIL hereda cuando no existe regla de OPERACION');
    state.tables.ReglasHitos = savedMilestones;

    const listing = continuidadV19ListarRecursos_(ctx, 'OFF-1');
    assert(listing.length === 6 && listing[0].acceso_id === 'A-1' && listing[1].acceso_id === 'A-2', 'la lectura conserva cuentas separadas aunque compartan sistema');
    assert(!JSON.stringify(listing).includes('no-se-expone') && state.tables.ContinuidadAccesos.length === 0, 'lectura no expone usuario del sistema ni crea registros');

    let disabled = '';
    try { continuidadV19AsegurarAcceso_('OFF-1', 'A-1', 'REVISION_SESIONES'); } catch (error) { disabled = error.message; }
    assert(disabled.includes('todavía no está habilitada') && state.tables.ContinuidadAccesos.length === 0, 'el servicio rechaza mutaciones con el motor apagado');
    state.flag = true;

    state.actor = 'it@example.test'; state.roles = ['IT'];
    const ensured = continuidadV19AsegurarAcceso_('OFF-1', 'A-1', 'REVISION_SESIONES', 'REF-SEC-001: sesiones revocadas y acceso personal bloqueado');
    assert(ensured.cambios === 1 && state.tables.ContinuidadAccesos[0].estado_aseguramiento === 'ASEGURADO', 'aseguramiento explícito crea seguimiento con actor y fecha');
    assert(state.tables.Accesos[0].estado === 'HABILITADO', 'asegurar no modifica el estado compartido del onboarding');
    const ledgerBeforeMissingEvidence = state.tables.ContinuidadAccesos.length;
    let missingEvidence = '';
    try { continuidadV19AsegurarAcceso_('OFF-1', 'A-6', 'REVISION_SESIONES', ''); } catch (error) { missingEvidence = error.message; }
    assert(missingEvidence.includes('evidencia') && state.tables.ContinuidadAccesos.length === ledgerBeforeMissingEvidence,
      'no se registra el aseguramiento técnico sin evidencia');

    state.actor = 'rrhh@example.test'; state.roles = ['RRHH'];
    const validRequest = accessId => ({ acceso_id: accessId, custodio_email: 'it@example.test', justificacion: 'Continuidad', proxima_revision: '2026-11-15' });
    const invalidBatchCases = [
      [validRequest('NO-EXISTE'), validRequest('A-2')],
      [validRequest('A-1'), validRequest('NO-EXISTE'), validRequest('A-2')],
      [validRequest('A-1'), validRequest('NO-EXISTE')]
    ];
    invalidBatchCases.forEach((requests, index) => {
      const ledgerBefore = JSON.stringify(state.tables.ContinuidadAccesos);
      const auditBefore = JSON.stringify(state.tables.Auditoria);
      let invalidBatch = '';
      try { continuidadV19SolicitarLote_('OFF-1', requests); } catch (error) { invalidBatch = error.message; }
      assert(invalidBatch.includes('no existe') && JSON.stringify(state.tables.ContinuidadAccesos) === ledgerBefore && JSON.stringify(state.tables.Auditoria) === auditBefore,
        'elemento inválido en posición ' + (index === 0 ? 'inicial' : index === 1 ? 'intermedia' : 'final') + ' bloquea el lote antes de escribir');
    });

    const batchRequest = ['A-1', 'A-2'].map(id => ({ acceso_id: id, custodio_email: 'it@example.test', justificacion: 'Continuidad operativa de la cuenta', proxima_revision: '2026-11-15' }));
    state.ledgerFailOnce = true;
    let partialBatchError = '';
    try { continuidadV19SolicitarLote_('OFF-1', batchRequest); } catch (error) { partialBatchError = error.message; }
    assert(partialBatchError.includes('simulated partial ledger write') && state.tables.ContinuidadAccesos.length === 2 && state.tables.Auditoria.length === 1 &&
      state.tables.ContinuidadAccesos.every(row => row.estado_continuidad === 'SOLICITADA'),
      'fallo parcial puede persistir filas de ledger antes de fallar auditoría: ' + partialBatchError);
    const batch = continuidadV19SolicitarLote_('OFF-1', batchRequest);
    assert(batch.cambios === 0 && state.tables.ContinuidadAccesos.length === 2 && state.tables.ContinuidadAccesos.every(row => row.estado_autorizacion === 'PENDIENTE') && state.tables.Auditoria.length === 3,
      'reintento completa las auditorías faltantes y no duplica filas ni transiciones');
    state.actor = 'manager@example.test'; state.roles = ['GERENCIA'];
    const auditBeforeInvalidApproval = state.tables.Auditoria.length;
    let invalidApprovalBatch = '';
    try { continuidadV19AutorizarLote_('OFF-1', [{ acceso_id: 'A-1', decision: 'AUTORIZAR' }, { acceso_id: 'NO-REQUEST', decision: 'AUTORIZAR' }]); } catch (error) { invalidApprovalBatch = error.message; }
    assert(invalidApprovalBatch.includes('No existe una solicitud') && state.tables.Auditoria.length === auditBeforeInvalidApproval && state.tables.ContinuidadAccesos.every(row => row.estado_autorizacion === 'PENDIENTE'),
      'una cuenta inválida bloquea el lote de autorizaciones sin aplicar decisiones parciales');
    continuidadV19AutorizarLote_('OFF-1', [{ acceso_id: 'A-1', decision: 'AUTORIZAR' }, { acceso_id: 'A-2', decision: 'AUTORIZAR' }]);
    assert(state.tables.ContinuidadAccesos[0].estado_continuidad === 'EN_CONTINUIDAD' && state.tables.ContinuidadAccesos[1].estado_continuidad === 'SOLICITADA', 'aprobación no implica continuidad operativa hasta asegurar el acceso personal');
    let duplicateApproval = '';
    try { continuidadV19AutorizarLote_('OFF-1', [{ acceso_id: 'A-1', decision: 'AUTORIZAR' }]); } catch (error) { duplicateApproval = error.message; }
    assert(!duplicateApproval && state.tables.ContinuidadAccesos[0].estado_continuidad === 'EN_CONTINUIDAD', 'reintento de aprobación idéntica es idempotente');

    state.actor = 'it@example.test'; state.roles = ['IT'];
    continuidadV19AsegurarAcceso_('OFF-1', 'A-2', 'CAMBIO_CREDENCIALES', 'REF-SEC-002: credenciales rotadas');
    assert(state.tables.ContinuidadAccesos[1].estado_continuidad === 'EN_CONTINUIDAD' && state.tables.ContinuidadAccesos[1].estado_aseguramiento === 'ASEGURADO', 'asegurar después de aprobar habilita seguimiento bajo custodia');
    const beforeIdempotent = state.tables.Auditoria.length;
    state.actor = 'rrhh@example.test'; state.roles = ['RRHH'];
    assert(continuidadV19SolicitarLote_('OFF-1', [{ acceso_id: 'A-1', custodio_email: 'it@example.test', justificacion: 'Continuidad operativa de la cuenta', proxima_revision: '2026-11-15' }]).cambios === 0 && state.tables.Auditoria.length === beforeIdempotent,
      'repetir una solicitud ya resuelta no duplica auditoría');

    state.actor = 'it@example.test'; state.roles = ['IT'];
    continuidadV19Revisar_('OFF-1', 'A-1', { proxima_revision: '2026-12-01' });
    assert(state.tables.ContinuidadAccesos[0].estado_continuidad === 'EN_CONTINUIDAD' && state.tables.ContinuidadAccesos[0].proxima_revision_propuesta, 'renovación pendiente conserva continuidad vigente y su fecha anterior');
    state.actor = 'manager@example.test'; state.roles = ['GERENCIA'];
    continuidadV19AutorizarLote_('OFF-1', [{ acceso_id: 'A-1', decision: 'AUTORIZAR' }]);
    assert(calendarioV19FechaClave_(state.tables.ContinuidadAccesos[0].proxima_revision, 'UTC') === '2026-12-01', 'aprobación aplica la nueva fecha de revisión');

    state.actor = 'manager@example.test'; state.roles = ['GERENCIA'];
    continuidadV19CambiarCustodio_('OFF-1', 'A-1', 'rrhh@example.test', 'Cambio de responsable');
    assert(state.tables.ContinuidadAccesos[0].custodio_email === 'it@example.test' && state.tables.ContinuidadAccesos[0].custodio_propuesto_email === 'rrhh@example.test', 'el custodio actual se mantiene hasta autorizar el cambio');
    assert(continuidadV19CambiarCustodio_('OFF-1', 'A-1', 'rrhh@example.test', 'Cambio de responsable').cambios === 0, 'reintentar la misma propuesta no duplica auditoría');
    let executeBeforeApproval = '';
    state.actor = 'it@example.test'; state.roles = ['IT'];
    try { continuidadV19EjecutarCambioCustodio_('OFF-1', 'A-1', 'REF-CUST-001: cambio aplicado'); } catch (error) { executeBeforeApproval = error.message; }
    assert(executeBeforeApproval.includes('no tiene una autorización empresarial válida') && state.tables.ContinuidadAccesos[0].custodio_email === 'it@example.test', 'IT no puede ejecutar antes de la aprobación');
    state.actor = 'manager@example.test'; state.roles = ['GERENCIA'];
    continuidadV19AutorizarLote_('OFF-1', [{ acceso_id: 'A-1', decision: 'AUTORIZAR' }]);
    assert(state.tables.ContinuidadAccesos[0].custodio_email === 'it@example.test' && state.tables.ContinuidadAccesos[0].custodio_propuesto_email === 'rrhh@example.test' && state.tables.ContinuidadAccesos[0].estado_autorizacion === 'AUTORIZADA', 'la aprobación conserva la propuesta y no ejecuta el cambio de custodio');
    state.actor = 'it@example.test'; state.roles = ['IT'];
    continuidadV19EjecutarCambioCustodio_('OFF-1', 'A-1', 'REF-CUST-001: custodio actualizado en repositorio empresarial');
    assert(state.tables.ContinuidadAccesos[0].custodio_email === 'rrhh@example.test' && !state.tables.ContinuidadAccesos[0].custodio_propuesto_email, 'IT aplica el cambio aprobado y deja evidencia en auditoría');
    assert(state.tables.Auditoria.some(row => row.accion === 'EJECUTAR_CAMBIO_CUSTODIO_CONTINUIDAD' && row.motivo.includes('REF-CUST-001')),
      'la evidencia técnica se conserva en el evento de auditoría');
    state.actor = 'manager@example.test'; state.roles = ['GERENCIA'];
    continuidadV19Liberar_('OFF-1', 'A-1', 'DESACTIVACION_EXTERNA', 'Cuenta ya no requerida');
    assert(state.tables.ContinuidadAccesos[0].estado_continuidad === 'EN_CONTINUIDAD' && !state.tables.ContinuidadAccesos[0].destino_final, 'destino con autorización pendiente no finge liberación');
    let releaseBeforeApproval = '';
    state.actor = 'it@example.test'; state.roles = ['IT'];
    try { continuidadV19EjecutarLiberacion_('OFF-1', 'A-1', 'REF-LIB-001: solicitado al proveedor'); } catch (error) { releaseBeforeApproval = error.message; }
    assert(releaseBeforeApproval.includes('no tiene una autorización empresarial válida') && state.tables.ContinuidadAccesos[0].estado_continuidad === 'EN_CONTINUIDAD', 'IT no puede liberar antes de aprobación');
    state.actor = 'manager@example.test'; state.roles = ['GERENCIA'];
    continuidadV19AutorizarLote_('OFF-1', [{ acceso_id: 'A-1', decision: 'AUTORIZAR' }]);
    assert(state.tables.ContinuidadAccesos[0].estado_continuidad === 'EN_CONTINUIDAD' && state.tables.ContinuidadAccesos[0].destino_final_propuesto === 'DESACTIVACION_EXTERNA' && state.tables.ContinuidadAccesos[0].estado_autorizacion === 'AUTORIZADA', 'la aprobación de liberación no cambia el estado de continuidad ni afirma una baja técnica');
    state.actor = 'it@example.test'; state.roles = ['IT'];
    continuidadV19EjecutarLiberacion_('OFF-1', 'A-1', 'REF-LIB-001: solicitud técnica enviada al proveedor, pendiente de confirmación');
    assert(state.tables.ContinuidadAccesos[0].estado_continuidad === 'LIBERADA' && state.tables.ContinuidadAccesos[0].destino_final_estado === 'PENDIENTE_RESOLUCION', 'IT registra ejecución y evidencia; la baja externa continúa pendiente de confirmación');
    assert(state.tables.Auditoria.some(row => row.accion === 'EJECUTAR_LIBERACION_CONTINUIDAD' && row.motivo.includes('pendiente de confirmación')),
      'la liberación conserva evidencia y no afirma que el proveedor desactivó la cuenta');
    state.actor = 'manager@example.test'; state.roles = ['GERENCIA'];
    assert(continuidadV19Liberar_('OFF-1', 'A-1', 'DESACTIVACION_EXTERNA', 'Cuenta ya no requerida').cambios === 0, 'reintentar liberación no crea cambios');

    // Nominative approval uses the verified movement snapshot, not the generic GERENCIA role.
    state.tables.Movimientos[0].jefe_inmediato_usuario_id_snapshot = 'U-MANAGER';
    state.tables.Movimientos[0].jefatura_autorizador_actual_usuario_id = 'U-MANAGER';
    state.tables.Movimientos[0].jefatura_verificacion_estado = 'VERIFICADA';
    state.tables.Personas[0].jefe_inmediato_usuario_id = 'U-MANAGER';
    const continuityRule = state.tables.ReglasHitos.find(row => row.condicion_codigo === 'CONTINUIDAD_SOLICITADA');
    const oldApproverRole = continuityRule.rol_aprobador;
    continuityRule.rol_aprobador = 'JEFE_INMEDIATO';
    state.actor = 'rrhh@example.test'; state.roles = ['RRHH'];
    const beforeNominativeRequest = state.tables.ContinuidadAccesos.length;
    state.tables.Movimientos[0].jefatura_verificacion_estado = 'PENDIENTE_VINCULACION';
    let unverifiedManager = '';
    try { continuidadV19SolicitarLote_('OFF-1', [{ acceso_id: 'A-6', custodio_email: 'it@example.test', justificacion: 'Continuidad de prueba', proxima_revision: '2026-11-15' }]); }
    catch (error) { unverifiedManager = error.message; }
    assert(unverifiedManager.includes('no tiene una jefatura nominativa verificada') && state.tables.ContinuidadAccesos.length === beforeNominativeRequest,
      'la solicitud con jefe inmediato queda bloqueada si el snapshot no está verificado');
    state.tables.Movimientos[0].jefatura_verificacion_estado = 'VERIFICADA';
    continuidadV19SolicitarLote_('OFF-1', [{ acceso_id: 'A-6', custodio_email: 'it@example.test', justificacion: 'Continuidad de prueba', proxima_revision: '2026-11-15' }]);
    state.actor = 'other-manager@example.test'; state.roles = ['GERENCIA'];
    let wrongManager = '';
    try { continuidadV19AutorizarLote_('OFF-1', [{ acceso_id: 'A-6', decision: 'AUTORIZAR' }]); } catch (error) { wrongManager = error.message; }
    assert(wrongManager.includes('únicamente al jefe inmediato') && state.tables.ContinuidadAccesos.find(row => row.acceso_id === 'A-6').estado_autorizacion === 'PENDIENTE',
      'otro gerente no puede autorizar por pertenecer a GERENCIA');
    state.actor = 'manager@example.test'; state.roles = ['GERENCIA'];
    continuidadV19AutorizarLote_('OFF-1', [{ acceso_id: 'A-6', decision: 'AUTORIZAR' }]);
    assert(state.tables.ContinuidadAccesos.find(row => row.acceso_id === 'A-6').decidida_por === 'manager@example.test',
      'la identidad nominativa del snapshot puede aprobar con permisos vigentes');
    continuityRule.rol_aprobador = oldApproverRole;
    delete state.tables.Movimientos[0].jefe_inmediato_usuario_id_snapshot;
    delete state.tables.Movimientos[0].jefatura_autorizador_actual_usuario_id;
    delete state.tables.Movimientos[0].jefatura_verificacion_estado;
    state.tables.Personas[0].jefe_inmediato_usuario_id = '';

    state.actor = 'rrhh@example.test'; state.roles = ['RRHH'];
    let invalidCustodian = '';
    try { continuidadV19SolicitarLote_('OFF-1', [{ acceso_id: 'A-4', custodio_email: 'outsider@example.test', justificacion: 'Continuidad de prueba', proxima_revision: '2026-11-15' }]); } catch (error) { invalidCustodian = error.message; }
    assert(invalidCustodian.includes('no tiene alcance') && !state.tables.ContinuidadAccesos.some(row => row.acceso_id === 'A-4'), 'custodio fuera de operación bloquea la solicitud');
    let invalidDate = '';
    try { continuidadV19SolicitarLote_('OFF-1', [{ acceso_id: 'A-4', custodio_email: 'it@example.test', justificacion: 'Continuidad de prueba', proxima_revision: '2026-10-01' }]); } catch (error) { invalidDate = error.message; }
    assert(invalidDate.includes('no puede estar en el pasado') && !state.tables.ContinuidadAccesos.some(row => row.acceso_id === 'A-4'), 'fecha de revisión vencida se rechaza sin escrituras');
    let duplicateIds = '';
    try { continuidadV19SolicitarLote_('OFF-1', [{ acceso_id: 'A-3' }, { acceso_id: 'A-3' }]); } catch (error) { duplicateIds = error.message; }
    assert(duplicateIds.includes('duplicados') && !state.tables.ContinuidadAccesos.some(row => row.acceso_id === 'A-3'), 'duplicados de acceso bloquean el lote');
    const savedHitoRules = state.tables.ReglasHitos.slice();
    state.tables.ReglasHitos = state.tables.ReglasHitos.filter(rule => rule.condicion_codigo !== 'CONTINUIDAD_SOLICITADA');
    let missingHito = '';
    try { continuidadV19SolicitarLote_('OFF-1', [{ acceso_id: 'A-5', custodio_email: 'it@example.test', justificacion: 'Continuidad de prueba', proxima_revision: '2026-11-15' }]); } catch (error) { missingHito = error.message; }
    assert(missingHito.includes('Falta configurar el hito') && !state.tables.ContinuidadAccesos.some(row => row.acceso_id === 'A-5'), 'falta de regla de aprobación bloquea la solicitud antes de escribir');
    state.tables.ReglasHitos = savedHitoRules;
    let missingCustodian = '';
    try { continuidadV19SolicitarLote_('OFF-1', [{ acceso_id: 'A-5', justificacion: 'Continuidad de prueba', proxima_revision: '2026-11-15' }]); } catch (error) { missingCustodian = error.message; }
    assert(missingCustodian.includes('custodio') && !state.tables.ContinuidadAccesos.some(row => row.acceso_id === 'A-5'), 'custodio ausente bloquea la solicitud');
    let reportedRequest = '';
    try { continuidadV19SolicitarLote_('OFF-1', [{ acceso_id: 'A-3', custodio_email: 'it@example.test', justificacion: 'Continuidad de prueba', proxima_revision: '2026-11-15' }]); } catch (error) { reportedRequest = error.message; }
    assert(reportedRequest.includes('habilitada o con baja externa solicitada') && !state.tables.ContinuidadAccesos.some(row => row.acceso_id === 'A-3'), 'estado REPORTADO no se trata como una cuenta habilitada para conservación');

    state.tables.ReglasHitos[0].aprobacion_requerida = false;
    const withoutApproval = continuidadV19SolicitarLote_('OFF-1', [{ acceso_id: 'A-4', custodio_email: 'it@example.test', justificacion: 'Continuidad sin aprobación requerida', proxima_revision: '2026-11-15' }]);
    assert(withoutApproval.cambios === 1 && state.tables.ContinuidadAccesos.find(row => row.acceso_id === 'A-4').estado_autorizacion === 'NO_REQUERIDA' && state.tables.ContinuidadAccesos.find(row => row.acceso_id === 'A-4').estado_continuidad === 'SOLICITADA', 'configuración puede declarar que no se requiere aprobación, pero la solicitud sigue pendiente de aseguramiento');
    state.actor = 'it@example.test'; state.roles = ['IT'];
    continuidadV19AsegurarAcceso_('OFF-1', 'A-4', 'REVISION_SESIONES', 'REF-SEC-004: sesiones verificadas');
    assert(state.tables.ContinuidadAccesos.find(row => row.acceso_id === 'A-4').estado_continuidad === 'EN_CONTINUIDAD', 'sin aprobación requerida, la continuidad se activa solo tras asegurar el acceso personal');
    state.tables.ReglasHitos[0].aprobacion_requerida = true;
    state.actor = 'rrhh@example.test'; state.roles = ['RRHH'];
    continuidadV19SolicitarLote_('OFF-1', [{ acceso_id: 'A-5', custodio_email: 'it@example.test', justificacion: 'Continuidad operativa', proxima_revision: '2026-11-15' }]);
    state.actor = 'manager@example.test'; state.roles = ['GERENCIA'];
    continuidadV19AutorizarLote_('OFF-1', [{ acceso_id: 'A-5', decision: 'RECHAZAR', motivo: 'No se requiere conservar la cuenta.' }]);
    assert(state.tables.ContinuidadAccesos.find(row => row.acceso_id === 'A-5').estado_continuidad === 'RECHAZADA', 'rechazo de una solicitud individual queda auditado y no activa continuidad');
    let foreignAccess = '';
    state.actor = 'it@example.test'; state.roles = ['IT'];
    try { continuidadV19AsegurarAcceso_('OFF-1', 'A-FOREIGN', 'REVISION_SESIONES', 'REF-SEC-X: prueba'); } catch (error) { foreignAccess = error.message; }
    assert(foreignAccess.includes('no pertenece') && !state.tables.ContinuidadAccesos.some(row => row.acceso_id === 'A-FOREIGN'), 'acceso de otra persona se rechaza');

    state.actor = 'rrhh@example.test'; state.roles = ['RRHH'];
    let unauthorized = '';
    try { continuidadV19AsegurarAcceso_('OFF-1', 'A-3', 'REVISION_SESIONES', 'REF-SEC-X: prueba'); } catch (error) { unauthorized = error.message; }
    assert(unauthorized.includes('permisos') && !state.tables.ContinuidadAccesos.some(row => row.acceso_id === 'A-3'), 'rol sin responsabilidad de aseguramiento no puede mutar');
    state.actor = 'outsider@example.test'; state.roles = ['IT'];
    let outOfScope = '';
    try { continuidadV19ListarRecursos_(ctx, 'OFF-1'); } catch (error) { outOfScope = error.message; }
    assert(outOfScope.includes('acceso') && !state.tables.ContinuidadAccesos.some(row => row.acceso_id === 'A-3'), 'consulta deniega operación fuera de alcance');
    state.actor = 'it@example.test'; state.roles = ['IT'];

    state.auditFailOnce = true;
    let auditFailure = '';
    try { continuidadV19AsegurarAcceso_('OFF-1', 'A-3', 'REVISION_SESIONES', 'REF-SEC-003: sesiones revocadas'); } catch (error) { auditFailure = error.message; }
    assert(auditFailure.includes('auditoría requiere recuperación') && state.tables.ContinuidadAccesos.some(row => row.acceso_id === 'A-3' && row.estado_aseguramiento === 'ASEGURADO'), 'escritura parcial deja marcador recuperable y reporta claramente');
    const auditCountBeforeUnauthorizedRecovery = state.tables.Auditoria.length;
    state.actor = 'rrhh@example.test'; state.roles = ['RRHH'];
    let unauthorizedRecovery = '';
    try { continuidadV19AutorizarLote_('OFF-1', [{ acceso_id: 'A-1', decision: 'AUTORIZAR' }]); } catch (error) { unauthorizedRecovery = error.message; }
    assert(unauthorizedRecovery.includes('autorización') && state.tables.Auditoria.length === auditCountBeforeUnauthorizedRecovery,
      'un aprobador no autorizado no dispara la recuperación de auditoría como efecto lateral');
    state.actor = 'it@example.test'; state.roles = ['IT'];
    continuidadV19AsegurarAcceso_('OFF-1', 'A-3', 'REVISION_SESIONES', 'REF-SEC-003: sesiones revocadas');
    assert(state.tables.Auditoria.some(row => row.evento_id === state.tables.ContinuidadAccesos.find(item => item.acceso_id === 'A-3').ultima_auditoria_id), 'reintento recupera la auditoría sin duplicar la continuidad');

    let wrongType = '';
    state.tables.Movimientos[0].tipo = 'ONBOARDING';
    try { continuidadV19AsegurarAcceso_('OFF-1', 'A-3', 'REVISION_SESIONES', 'REF-SEC-X: prueba'); } catch (error) { wrongType = error.message; }
    assert(wrongType.includes('solo corresponde a un offboarding'), 'movimiento de onboarding se rechaza');
    state.tables.Movimientos[0].tipo = 'OFFBOARDING';
    state.tables.Movimientos[0].estado = 'COMPLETADO';
    let terminal = '';
    try { continuidadV19AsegurarAcceso_('OFF-1', 'A-3', 'REVISION_SESIONES', 'REF-SEC-X: prueba'); } catch (error) { terminal = error.message; }
    assert(terminal.includes('movimiento cerrado'), 'movimiento terminal rechaza mutaciones');
    state.tables.Movimientos[0].estado = 'EN_BAJA';
    state.lock = false;
    let lockError = '';
    try { continuidadV19AsegurarAcceso_('OFF-1', 'A-3', 'REVISION_SESIONES', 'REF-SEC-X: prueba'); } catch (error) { lockError = error.message; }
    assert(lockError.includes('procesando otra operación'), 'el servicio protege concurrencia con ScriptLock');
    state.lock = true;

    const ledgerBeforeDiagnostic = JSON.stringify(state.tables.ContinuidadAccesos);
    const auditBeforeDiagnostic = JSON.stringify(state.tables.Auditoria);
    const diagnostic = diagnosticarContinuidadAccesosV19();
    assert(diagnostic.solo_lectura === true && diagnostic.schema_disponible === true && diagnostic.errores.length === 0 && diagnostic.modelo_activo === true,
      'diagnóstico valida referencias y configuración con un resumen legible');
    assert(JSON.stringify(state.tables.ContinuidadAccesos) === ledgerBeforeDiagnostic && JSON.stringify(state.tables.Auditoria) === auditBeforeDiagnostic,
      'diagnóstico no escribe ledger ni Auditoría');

    assert(JSON.stringify({ movement: state.tables.Movimientos, access: state.tables.Accesos }) === baseline, 'ningún estado de movimiento ni acceso original fue alterado');
    assert(JSON.stringify(state.tables.ReglasResponsables) === responsibilityBaseline, 'la matriz de responsabilidades existente no se altera');
    assert(mailCalls === 0, 'no hay correos reales');
    return { ok: true, ledgerRows: state.tables.ContinuidadAccesos.length, auditRows: state.tables.Auditoria.length };
  } finally {
    names.forEach(name => { globalThis[name] = saved[name]; });
    LockService.getScriptLock = oldLock;
    MailApp.sendEmail = oldMail;
    Logger.log = oldLogger;
  }
}
