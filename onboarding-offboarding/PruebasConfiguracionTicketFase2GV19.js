function pruebaConfiguracionTicketFase2GV19Pura() {
  const assert = (condition, message) => { if (!condition) throw new Error('Ticket Fase 2G: ' + message); };
  const globals = ['ctxCrearV18_', 'ctxLeerTablaV18_', 'ctxCabecerasV18_', 'ctxHojaV18_', 'ctxEscribirRangoV18_', 'ctxInsertarFilasV18_',
    'authExigirAdminGlobal_', 'authPerfilContextoV18_', 'procedimientosV19FlagActivo_'];
  const saved = Object.fromEntries(globals.map(key => [key, globalThis[key]]));
  const oldLock = LockService.getScriptLock, oldLog = Logger.log;
  const operations = [
    ['SV-SS','PP-SV-SS'], ['SV-SA','PP-SV-SA-SM'], ['SV-SM','PP-SV-SA-SM'],
    ['MX-AGS','PP-MX'], ['MX-GPE','PP-MX'], ['MX-01','PP-MX'], ['MX-02','PP-MX']
  ].map(([operacion_id, perfil_proceso_id]) => ({ operacion_id, perfil_proceso_id, activa: true }));
  const profiles = [...new Set(operations.map(row => row.perfil_proceso_id))].map(perfil_proceso_id => ({ perfil_proceso_id, activo: true }));
  const current = {
    'SV-SS': ['RRHH','RRHH','IT','RRHH','RRHH','GERENCIA'],
    'SV-SA': Array(6).fill('GERENCIA'), 'SV-SM': Array(6).fill('GERENCIA'),
    'MX-AGS': ['RRHH','RRHH','GERENCIA','GERENCIA','GERENCIA','GERENCIA'],
    'MX-GPE': ['RRHH','RRHH','GERENCIA','GERENCIA','GERENCIA','GERENCIA'],
    'MX-01': ['RRHH','RRHH','GERENCIA','VARIABLE','VARIABLE','GERENCIA'],
    'MX-02': ['RRHH','RRHH','GERENCIA','VARIABLE','VARIABLE','GERENCIA']
  };
  const legacy = operations.flatMap(operation => PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_.map((accion, index) => ({
    operacion_id: operation.operacion_id, accion, rol_responsable: current[operation.operacion_id][index],
    seleccion_manual: current[operation.operacion_id][index] === 'VARIABLE', activo: false, alcance_tipo: '', alcance_id: '', hereda_de_accion: ''
  })));
  const normalized = procedimientosV19PlanificarNormalizacionResponsables_({ operaciones: operations, perfiles: profiles, reglas_responsables: legacy }).filas_propuestas;
  const config = [{ clave: 'VERSION_DB', valor: '1.5.0' }, { clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'NO' }];
  const state = { rules: legacy.concat(normalized), writes: 0, reads: 0, logs: [], admin: true, flag: false, partial: false, allow: true, audits: [],
    physicalHeaders: INSTALADOR_REGLAS_RESPONSABLES_V19_5_.slice(), providerRules: Array.from({ length: 7 }, (_, i) => ({ proveedor_codigo: 'P' + i })),
    milestoneRules: Array.from({ length: 7 }, (_, i) => ({ regla_hito_id: 'H' + i })) };
  const beforeRules = JSON.stringify(state.rules);
  const beforeLegacy = JSON.stringify(state.rules.filter(procedimientosV19EsLegacyResponsabilidad_));
  const beforeProvider = JSON.stringify(state.providerRules), beforeMilestones = JSON.stringify(state.milestoneRules);

  try {
    ctxCrearV18_ = () => {
      const ctx = { tables: Object.create(null), _rows: { ReglasResponsables: state.rules.map((data, index) => ({ rowNumber: index + 2, data })) } };
      return ctx;
    };
    ctxLeerTablaV18_ = (_ctx, table) => {
      state.reads++;
      if (_ctx.tables && Object.prototype.hasOwnProperty.call(_ctx.tables, table)) return _ctx.tables[table];
      if (table === 'Operaciones') return operations;
      if (table === 'PerfilesProceso') return profiles;
      if (table === 'ReglasResponsables') return state.rules;
      if (table === 'ReglasProveedor') return state.providerRules;
      if (table === 'ReglasHitos') return state.milestoneRules;
      if (table === 'Configuracion') return config;
      if (table === 'Auditoria') return state.audits;
      return [];
    };
    ctxCabecerasV18_ = (_ctx, table) => DB[table];
    ctxHojaV18_ = () => ({ getMaxColumns: () => state.physicalHeaders.length,
      getLastRow: () => state.rules.length + 1,
      getRange: (row, column, height, width) => ({ getValues: () => {
        if (row === 1) return [state.physicalHeaders.slice(0, width)];
        return Array.from({ length: height }, (_, r) => {
          const record = state.rules[row - 2 + r] || {};
          return state.physicalHeaders.slice(column - 1, column - 1 + width).map(header => record[header] == null ? '' : record[header]);
        });
      } }) });
    ctxEscribirRangoV18_ = (_ctx, table, rowNumber, _column, rows) => {
      state.writes++;
      if (table !== 'ReglasResponsables') throw new Error('unexpected write');
      state.rules[rowNumber - 2] = Object.fromEntries(DB.ReglasResponsables.map((column, index) => [column, rows[0][index]]));
    };
    ctxInsertarFilasV18_ = (_ctx, table, rows) => {
      state.writes++;
      if (table === 'ReglasResponsables') {
        if (state.partial) { state.partial = false; state.rules.push(...rows.slice(0, 5)); throw new Error('simulated partial insert'); }
        state.rules.push(...rows);
      } else if (table === 'Auditoria') state.audits.push(...rows);
      else throw new Error('unexpected insert ' + table);
    };
    authExigirAdminGlobal_ = () => { if (!state.admin) throw new Error('ADMIN global requerido.'); return { email: 'admin@test.invalid' }; };
    authPerfilContextoV18_ = () => ({ email: 'admin@test.invalid' });
    procedimientosV19FlagActivo_ = () => state.flag;
    LockService.getScriptLock = () => ({ tryLock: () => true, releaseLock: () => {} });
    Logger.log = value => state.logs.push(String(value));

    const preview = resumenResponsabilidadesTicketFase2GV19();
    assert(preview.solo_lectura && preview.esquema_actual === '1.5.0' && preview.esquema_objetivo === '1.6.0', 'diagnóstico separa esquema real del objetivo 1.6.0');
    assert(preview.esquema_instalado === '1.5.0' && preview.migracion_pendiente && preview.configuracion_propuesta_valida &&
      !preview.esquema_listo_para_aplicar && !preview.aplicacion_administrativa_segura,
      'indica explícitamente propuesta válida con migración pendiente y aplicación bloqueada (' + JSON.stringify({ installed: preview.esquema_instalado,
        pending: preview.migracion_pendiente, proposed: preview.configuracion_propuesta_valida, ready: preview.esquema_listo_para_aplicar,
        safe: preview.aplicacion_administrativa_segura, errors: preview.errores, conflicts: preview.conflictos }) + ')');
    const projectedContext = ctxCrearV18_();
    const projectedSchema = configTicketF2GPrepararLecturaDiagnostica_(projectedContext);
    assert(projectedSchema.esquema_fisico === '1.5.0' && projectedContext.tables.ReglasResponsables.length === 66 &&
      projectedContext.tables.ReglasResponsables.every(row => row.hereda_de_accion === '') &&
      state.physicalHeaders.length === 7 && state.writes === 0,
      'la columna 1.6.0 se proyecta vacía únicamente en memoria al leer 1.5.0');
    assert(preview.reglas_responsables === 66 && preview.reglas_legacy_conservadas === 42 && preview.cambios_rol_propuestos.length === 8 &&
      preview.reglas_nuevas_propuestas.length === 6 && preview.relaciones_propuestas.length === 6,
      'la propuesta actualiza por separado solicitud y confirmación en las cuatro operaciones mexicanas y agrega seis relaciones: ' + JSON.stringify({
        rules: preview.reglas_responsables, legacy: preview.reglas_legacy_conservadas, updates: preview.cambios_rol_propuestos,
        additions: preview.reglas_nuevas_propuestas, relations: preview.relaciones_propuestas, errors: preview.errores
      }));
    assert(preview.aplicacion_segura_por_configuracion && !preview.esquema_listo_para_aplicar && !preview.aplicacion_administrativa_segura && preview.acciones_resueltas === 42 && preview.acciones_bloqueadas === 0 &&
      preview.bloqueos_actuales_por_accion.reduce((total, row) => total + row.operaciones_bloqueadas, 0) === 42 && preview.motor_activo === false,
      'distingue configuración sin conflictos del bloqueo actual por falta de migración, simula 42 resoluciones y mantiene el motor apagado');
    const target = Object.fromEntries(preview.matriz_por_operacion.map(row => [row.operacion_id, row.solicitar.propuesto]));
    assert(JSON.stringify(target) === JSON.stringify({ 'SV-SS':'RRHH','SV-SA':'GERENCIA','SV-SM':'GERENCIA','MX-AGS':'RRHH','MX-GPE':'RRHH','MX-01':'RRHH','MX-02':'RRHH' }),
      'matriz simulada coincide exactamente con la distribución aprobada');
    assert(JSON.stringify(state.rules) === beforeRules && state.writes === 0 && state.logs.length === 1 && state.logs[0].length < 12000,
      'el diagnóstico registra un único resumen compacto y no escribe reglas ni auditoría (writes=' + state.writes + ', logs=' + state.logs.length + ', chars=' + (state.logs[0] || '').length + ', same=' + (JSON.stringify(state.rules) === beforeRules) + ')');
    assert(JSON.stringify(state.providerRules) === beforeProvider && JSON.stringify(state.milestoneRules) === beforeMilestones && state.audits.length === 0,
      'la lectura compatible no altera las siete reglas de proveedor, siete reglas de hito ni auditoría');

    let badLegacyHeader = '';
    state.physicalHeaders = INSTALADOR_REGLAS_RESPONSABLES_V19_5_.filter(header => header !== 'activo');
    try { resumenResponsabilidadesTicketFase2GV19(); } catch (error) { badLegacyHeader = error.message; }
    assert(badLegacyHeader.includes('Esquema incompatible') && state.writes === 0,
      'esquema 1.5.0 con cualquier encabezado obligatorio adicional ausente se rechaza');
    state.physicalHeaders = INSTALADOR_REGLAS_RESPONSABLES_V19_5_.slice();

    let schemaError = '';
    const writesBeforeSchemaCheck = state.writes;
    try { aplicarResponsabilidadesTicketFase2GV19(); } catch (error) { schemaError = error.message; }
    assert(schemaError.includes('requiere el esquema 1.6.0') && state.writes === writesBeforeSchemaCheck,
      'la aplicación rechaza sin escribir si Sheets aún no migró a 1.6.0');
    config[0].valor = DB_VERSION;
    state.physicalHeaders = DB.ReglasResponsables.slice();
    const migratedPreview = resumenResponsabilidadesTicketFase2GV19();
    assert(migratedPreview.esquema_listo_para_aplicar && migratedPreview.aplicacion_administrativa_segura,
      'la aplicación administrativa solo figura habilitada tras versionar y verificar los encabezados 1.6.0');

    const currentReads = state.reads;
    let badCurrentHeader = '';
    state.physicalHeaders = DB.ReglasResponsables.map((header, index) => index === 7 ? 'columna_incorrecta' : header);
    try { resumenResponsabilidadesTicketFase2GV19(); } catch (error) { badCurrentHeader = error.message; }
    assert(badCurrentHeader.includes('Esquema incompatible') && state.reads > currentReads,
      'un encabezado 1.6.0 incorrecto se informa de forma explícita');
    state.physicalHeaders = DB.ReglasResponsables.slice();
    const beforeInconsistentApplyWrites = state.writes;
    state.physicalHeaders = INSTALADOR_REGLAS_RESPONSABLES_V19_5_.slice();
    let inconsistentApply = '';
    try { aplicarResponsabilidadesTicketFase2GV19(); } catch (error) { inconsistentApply = error.message; }
    assert(inconsistentApply.includes('encabezados físicos') && state.writes === beforeInconsistentApplyWrites,
      'la aplicación bloquea versión 1.6.0 cuando los encabezados siguen en 1.5.0 y no escribe');
    state.physicalHeaders = DB.ReglasResponsables.slice();

    config[0].valor = '1.5.0';
    let otherMissingHeader = '';
    state.physicalHeaders = ['operacion_id','accion','rol_responsable','seleccion_manual','alcance_tipo','alcance_id','hereda_de_accion'];
    try { resumenResponsabilidadesTicketFase2GV19(); } catch (error) { otherMissingHeader = error.message; }
    assert(otherMissingHeader.includes('Esquema incompatible'), 'versión 1.5.0 no tolera que falte una columna antigua y haya otra en su lugar');
    let applyLegacyError = '';
    try { aplicarResponsabilidadesTicketFase2GV19(); } catch (error) { applyLegacyError = error.message; }
    assert(applyLegacyError.includes('requiere el esquema 1.6.0'), 'la aplicación sigue rechazando estrictamente 1.5.0');
    config[0].valor = DB_VERSION;
    state.physicalHeaders = DB.ReglasResponsables.slice();

    const plan = configTicketF2GPlanificar_(ctxCrearV18_());
    let afterProposal = state.rules.map(row => Object.assign({}, row));
    plan.filas_actualizar.forEach(change => {
      const index = afterProposal.findIndex(row => row.alcance_tipo === 'OPERACION' && row.alcance_id === change.operationId && row.accion === change.action);
      afterProposal[index] = Object.assign({}, change.after);
    });
    afterProposal.push(...plan.filas_agregar);
    const input = { operaciones: operations, perfiles: profiles, reglas_responsables: afterProposal };
    assert(procedimientosV19ResolverResponsable_(input, 'MX-AGS', 'PREPARAR_BAJA_CONJUNTA').rol === 'RRHH' &&
      procedimientosV19ResolverResponsable_(input, 'MX-AGS', 'REGISTRAR_TICKET_BAJA_CONJUNTA').rol === 'RRHH' &&
      procedimientosV19ResolverResponsable_(input, 'MX-AGS', 'SEGUIR_TICKET_BAJA_CONJUNTA').rol === 'RRHH',
      'preparación, registro y seguimiento heredan el responsable configurable de solicitar baja');
    assert(procedimientosV19ResolverResponsable_(input, 'MX-AGS', 'CONFIRMAR_BAJA_CONJUNTA').rol === 'RRHH' &&
      procedimientosV19ResolverResponsable_(input, 'MX-AGS', 'CONFIRMAR_REDIRECCION_CORREO').rol === 'RRHH' &&
      procedimientosV19ResolverResponsable_(input, 'MX-AGS', 'REGISTRAR_INCIDENCIA_TICKET_BAJA').rol === 'RRHH',
      'confirmación, redireccionamiento e incidencia heredan por la relación y cadena configuradas');

    const relationEdit = input.reglas_responsables.map(row => Object.assign({}, row));
    relationEdit.find(row => row.accion === 'SOLICITAR_BAJA_EXTERNA' && row.alcance_tipo === 'OPERACION' && row.alcance_id === 'MX-AGS').rol_responsable = 'GERENCIA';
    relationEdit.find(row => row.accion === 'PREPARAR_BAJA_CONJUNTA' && row.alcance_tipo === 'GENERAL').hereda_de_accion = 'CONFIRMAR_BAJA_EXTERNA';
    assert(procedimientosV19ResolverResponsable_(Object.assign({}, input, { reglas_responsables: relationEdit }), 'MX-AGS', 'PREPARAR_BAJA_CONJUNTA').rol === 'RRHH',
      'editar hereda_de_accion en Sheets cambia la fuente efectiva sin modificar código');

    const mxAguasRole = afterProposal.find(row => row.alcance_tipo === 'OPERACION' && row.alcance_id === 'MX-AGS' && row.accion === 'SOLICITAR_BAJA_EXTERNA');
    mxAguasRole.rol_responsable = 'GERENCIA';
    mxAguasRole.seleccion_manual = false;
    assert(['PREPARAR_BAJA_CONJUNTA','REGISTRAR_TICKET_BAJA_CONJUNTA','SEGUIR_TICKET_BAJA_CONJUNTA','REGISTRAR_INCIDENCIA_TICKET_BAJA']
      .every(action => procedimientosV19ResolverResponsable_(input, 'MX-AGS', action).rol === 'GERENCIA'),
      'cambiar solo la regla operativa MX-AGS desde Sheets propaga a acciones heredadas sin cambiar código');
    const exception = { operacion_id: 'MX-AGS', accion: 'PREPARAR_BAJA_CONJUNTA', rol_responsable: 'RRHH', seleccion_manual: false,
      alcance_tipo: 'OPERACION', alcance_id: 'MX-AGS', activo: true, hereda_de_accion: '' };
    input.reglas_responsables.push(exception);
    const explicitActionOverride = procedimientosV19ResolverResponsable_(input, 'MX-AGS', 'PREPARAR_BAJA_CONJUNTA');
    assert(explicitActionOverride.rol === 'RRHH' && explicitActionOverride.origen === 'OPERACION' &&
      procedimientosV19ResolverResponsable_(input, 'MX-AGS', 'REGISTRAR_TICKET_BAJA_CONJUNTA').rol === 'GERENCIA',
      'la excepción explícita por operación prevalece solo para su acción');
    const permissionError = (() => {
      const old = authTienePermisoContextoV18_;
      const oldRules = state.rules;
      state.rules = afterProposal;
      authTienePermisoContextoV18_ = () => false;
      try { continuidadV19ResolverResponsable_(ctxCrearV18_(), { operacion_id: 'MX-AGS' }, 'REGISTRAR_TICKET_BAJA_CONJUNTA', {}); return ''; }
      catch (error) { return String(error.message || error); }
      finally { authTienePermisoContextoV18_ = old; state.rules = oldRules; }
    })();
    assert(permissionError.includes('No tenés permisos'), 'la regla heredada no concede autorización al usuario ni extiende el alcance (' + permissionError + ')');

    const cycle = afterProposal.filter(row => !['PREPARAR_BAJA_CONJUNTA', 'REGISTRAR_TICKET_BAJA_CONJUNTA'].includes(row.accion) || row.alcance_tipo !== 'GENERAL').concat([
      configTicketF2GReglaHerencia_('PREPARAR_BAJA_CONJUNTA', 'REGISTRAR_TICKET_BAJA_CONJUNTA'),
      configTicketF2GReglaHerencia_('REGISTRAR_TICKET_BAJA_CONJUNTA', 'PREPARAR_BAJA_CONJUNTA')
    ]);
    let cycleError = '';
    try { procedimientosV19ValidarResponsabilidades_(cycle, operations, profiles); } catch (error) { cycleError = error.message; }
    assert(cycleError.includes('circular'), 'rechaza ciclos en relaciones declarativas');
    const badSource = afterProposal.filter(row => row.accion !== 'PREPARAR_BAJA_CONJUNTA' || row.alcance_tipo !== 'GENERAL')
      .concat([configTicketF2GReglaHerencia_('PREPARAR_BAJA_CONJUNTA', 'NO_EXISTE')]);
    let badSourceError = '';
    try { procedimientosV19ValidarResponsabilidades_(badSource, operations, profiles); } catch (error) { badSourceError = error.message; }
    assert(badSourceError.includes('acción inexistente'), 'rechaza acciones fuente desconocidas y no falla abierta');
    const future = { operacion_id: 'FUTURE', perfil_proceso_id: 'PP-MX', activa: true };
    let futureError = '';
    try { procedimientosV19ResolverResponsable_(Object.assign({}, input, { operaciones: operations.concat(future) }), 'FUTURE', 'REGISTRAR_TICKET_BAJA_CONJUNTA'); }
    catch (error) { futureError = error.message; }
    assert(futureError.includes('No existe una resolución completa'), 'la operación futura no gana por defecto una regla de responsabilidad OPERACION');

    const beforeApply = state.rules.length;
    state.partial = true;
    let partialError = '';
    try { aplicarResponsabilidadesTicketFase2GV19(); } catch (error) { partialError = error.message; }
    assert(partialError.includes('escrito parcialmente') && state.rules.length > beforeApply && state.audits.length === 14,
      'una escritura parcial deja intenciones auditables, no revierte datos y permite reintento seguro');
    const recovered = aplicarResponsabilidadesTicketFase2GV19();
    assert(recovered.acciones_verificadas === 42 && state.rules.length === 72 && state.audits.length === 28,
      'reintento completa reglas ausentes y materializa eventos finales vinculados a las intenciones');
    const writes = state.writes;
    const second = aplicarResponsabilidadesTicketFase2GV19();
    assert(second.accion === 'SIN_CAMBIOS' && state.writes === writes && state.rules.length === 72,
      'la aplicación repetida es idempotente');
    const postInstallRule = state.rules.find(row => row.alcance_tipo === 'OPERACION' && row.alcance_id === 'MX-AGS' && row.accion === 'SOLICITAR_BAJA_EXTERNA');
    postInstallRule.rol_responsable = 'GERENCIA';
    let repeatAfterEditError = '';
    try { aplicarResponsabilidadesTicketFase2GV19(); } catch (error) { repeatAfterEditError = error.message; }
    assert(repeatAfterEditError.includes('ya fue aplicada') && postInstallRule.rol_responsable === 'GERENCIA' && state.writes === writes,
      'la función de configuración inicial no revierte una edición posterior de Sheets');
    assert(state.rules.filter(procedimientosV19EsLegacyResponsabilidad_).length === 42 &&
      JSON.stringify(state.rules.filter(procedimientosV19EsLegacyResponsabilidad_)) === beforeLegacy,
      'no se altera ninguna fila legacy durante la aplicación');

    state.admin = false;
    let denied = '';
    try { resumenResponsabilidadesTicketFase2GV19(); } catch (error) { denied = error.message; }
    assert(denied.includes('ADMIN global'), 'la previsualización exige ADMIN global');
    state.admin = true;
    state.flag = true;
    const activeFlag = configTicketF2GPlanificar_(ctxCrearV18_());
    assert(!activeFlag.aplicacion_segura && activeFlag.errores.some(item => item.includes('ACTIVO=SI')), 'el feature flag activo bloquea aplicación');
    return { ok: true, current_rules: 66, proposed_additions: 6, proposed_updates: 8, inherited_actions: 42,
      final_rules: state.rules.length, audit_rows: state.audits.length, writes: state.writes, reads: state.reads };
  } finally {
    globals.forEach(key => { globalThis[key] = saved[key]; });
    LockService.getScriptLock = oldLock;
    Logger.log = oldLog;
  }
}

function pruebaMigracionHerenciaResponsablesV19Pura() {
  const assert = (condition, message) => { if (!condition) throw new Error('Migración responsabilidades ticket: ' + message); };
  const initial = INSTALADOR_REGLAS_RESPONSABLES_V19_5_.slice();
  const cells = [initial.concat([''])];
  for (let index = 0; index < 66; index++) cells.push(['op-' + index, 'SOLICITAR_CREDENCIALES', 'RRHH', false, 'OPERACION', 'op-' + index, true, '']);
  let writes = 0;
  const sheet = {
    getMaxColumns: () => 8,
    getLastRow: () => cells.length,
    getRange: (row, column, height, width) => ({
      getValues: () => Array.from({ length: height }, (_, r) => Array.from({ length: width }, (_, c) => cells[row - 1 + r] && cells[row - 1 + r][column - 1 + c] !== undefined ? cells[row - 1 + r][column - 1 + c] : '')),
      getFormulas: () => Array.from({ length: height }, () => Array(width).fill('')),
      setValues: matrix => { writes++; matrix.forEach((values, r) => { cells[row - 1 + r] = cells[row - 1 + r] || Array(8).fill(''); values.forEach((value, c) => { cells[row - 1 + r][column - 1 + c] = value; }); }); }
    })
  };
  const before = JSON.stringify(cells.slice(1).map(row => row.slice(0, 7)));
  instaladorMigrarHerenciaResponsablesV19_(sheet, DB.ReglasResponsables);
  assert(JSON.stringify(instaladorLeerEncabezados_(sheet)) === JSON.stringify(DB.ReglasResponsables) && writes === 1,
    'migra de siete a ocho columnas mediante append aditivo');
  assert(JSON.stringify(cells.slice(1).map(row => row.slice(0, 7))) === before && cells.slice(1).every(row => row[7] === ''),
    'preserva las 66 reglas y deja vacía la nueva columna');
  instaladorMigrarHerenciaResponsablesV19_(sheet, DB.ReglasResponsables);
  assert(writes === 1, 'la migración repetida no vuelve a escribir');
  const occupied = cells.map(row => row.slice());
  occupied[0] = initial.slice();
  occupied[1][7] = 'unexpected';
  const badSheet = Object.assign({}, sheet, { getRange: (row, column, height, width) => {
    const range = sheet.getRange(row, column, height, width);
    return { getValues: range.getValues, getFormulas: range.getFormulas, setValues: range.setValues };
  } });
  // A separate sheet mock verifies that a populated would-be column is rejected before header mutation.
  const unsafeCells = occupied;
  badSheet.getRange = (row, column, height, width) => ({
    getValues: () => Array.from({ length: height }, (_, r) => Array.from({ length: width }, (_, c) => unsafeCells[row - 1 + r] && unsafeCells[row - 1 + r][column - 1 + c] !== undefined ? unsafeCells[row - 1 + r][column - 1 + c] : '')),
    getFormulas: () => Array.from({ length: height }, () => Array(width).fill('')),
    setValues: matrix => { matrix.forEach((values, r) => values.forEach((value, c) => { unsafeCells[row - 1 + r][column - 1 + c] = value; })); }
  });
  let error = '';
  try { instaladorMigrarHerenciaResponsablesV19_(badSheet, DB.ReglasResponsables); } catch (caught) { error = caught.message; }
  assert(error.includes('contiene datos') && JSON.stringify(unsafeCells[0]) === JSON.stringify(initial),
    'rechaza cualquier dato en la columna nueva y deja intacto el encabezado anterior');
  return { ok: true, headers: DB.ReglasResponsables.length, preserved_rows: 66, writes };
}
