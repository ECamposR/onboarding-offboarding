function pruebaConfiguracionFase2FV19Pura() {
  const assert = (ok, message) => { if (!ok) throw new Error('Configuración fase 2F: ' + message); };
  const names = ['ctxCrearV18_', 'ctxLeerTablaV18_', 'ctxPorIndiceV18_', 'ctxInsertarFilasV18_', 'authExigirAdminGlobal_', 'authPerfilContextoV18_', 'authTienePermisoContextoV18_', 'procedimientosV19FlagActivo_'];
  const saved = Object.fromEntries(names.map(name => [name, globalThis[name]]));
  const oldLock = LockService.getScriptLock, oldLog = Logger.log;
  const operations = [
    ['SV-SS', 'PP-SV-SS'], ['SV-SA', 'PP-SV-SA-SM'], ['SV-SM', 'PP-SV-SA-SM'],
    ['MX-AGS', 'PP-MX'], ['MX-GPE', 'PP-MX'], ['MX-01', 'PP-MX'], ['MX-02', 'PP-MX']
  ].map(([operacion_id, perfil_proceso_id]) => ({ operacion_id, perfil_proceso_id, activa: true }));
  const profiles = [...new Set(operations.map(row => row.perfil_proceso_id))].map(perfil_proceso_id => ({ perfil_proceso_id, codigo: perfil_proceso_id, nombre: perfil_proceso_id, activo: true }));
  const systems = ['CORREO', 'PROKEY', 'PROCLOUD', 'ACADEMIA', 'SALESFORCE'].map(sistema_id => ({ sistema_id, activo: true, administracion: 'FRANQUICIANTE' }));
  const matrix = operationId => {
    if (operationId === 'SV-SS') return ['RRHH', 'RRHH', 'IT', 'RRHH', 'RRHH', 'GERENCIA'];
    if (['SV-SA', 'SV-SM'].includes(operationId)) return Array(6).fill('GERENCIA');
    return ['RRHH', 'RRHH', 'GERENCIA', operationId.startsWith('MX-0') && ['MX-01', 'MX-02'].includes(operationId) ? 'VARIABLE' : 'GERENCIA', operationId.startsWith('MX-0') && ['MX-01', 'MX-02'].includes(operationId) ? 'VARIABLE' : 'GERENCIA', 'GERENCIA'];
  };
  const legacy = operations.flatMap(operation => PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_.map((accion, index) => {
    const role = matrix(operation.operacion_id)[index];
    return { operacion_id: operation.operacion_id, accion, rol_responsable: role, seleccion_manual: role === 'VARIABLE', activo: false, alcance_tipo: '', alcance_id: '' };
  }));
  const normalized = procedimientosV19PlanificarNormalizacionResponsables_({ operaciones: operations, perfiles: profiles, reglas_responsables: legacy }).filas_propuestas;
  const state = { writes: 0, logs: [], admin: true, locked: true, flag: false, allowPermission: true, partialRuleWrite: false, auditFail: false,
    tables: { Operaciones: operations, PerfilesProceso: profiles, Sistemas: systems, ReglasHitos: [],
      ReglasResponsables: legacy.concat(normalized), ReglasProveedor: operations.map(operation => ({
        regla_proveedor_id: 'PROV-' + operation.operacion_id, alcance_tipo: 'OPERACION', alcance_id: operation.operacion_id,
        proveedor_codigo: 'ARGENTINA_FRANQUICIANTE', aplicable: true,
        sistemas_ids_json: JSON.stringify(['CORREO', 'PROKEY', 'PROCLOUD', 'ACADEMIA', 'SALESFORCE']), activo: true
      })), ContinuidadAccesos: [], SolicitudesBajaExterna: [], AjustesPlantillas: [],
      Movimientos: [
        { movimiento_id: 'OFF-A', operacion_id: 'SV-SS', tipo: 'OFFBOARDING', estado: 'EN_BAJA' },
        { movimiento_id: 'OFF-B', operacion_id: 'SV-SA', tipo: 'OFFBOARDING', estado: 'EN_BAJA' },
        { movimiento_id: 'OFF-C', operacion_id: 'MX-AGS', tipo: 'OFFBOARDING', estado: 'EN_BAJA' }
      ],
      Configuracion: [{ clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'NO' }], Auditoria: [] } };
  const beforeResponsibilities = JSON.stringify(state.tables.ReglasResponsables);
  try {
    ctxCrearV18_ = () => ({ fixture: true });
    ctxLeerTablaV18_ = (_ctx, table) => state.tables[table] || [];
    ctxPorIndiceV18_ = (_ctx, table, key, value) => {
      const rows = (state.tables[table] || []).filter(row => row[key] === value);
      if (rows.length > 1) throw new Error('duplicate ' + table + ' key');
      return rows[0] || null;
    };
    ctxInsertarFilasV18_ = (_ctx, table, rows) => {
      state.writes++;
      if (table === 'ReglasHitos' && state.partialRuleWrite) { state.partialRuleWrite = false; state.tables[table].push(...rows.slice(0, 3).map(row => Object.assign({}, row))); throw new Error('partial rule write'); }
      if (table === 'Auditoria' && state.auditFail) { state.auditFail = false; throw new Error('audit failure'); }
      state.tables[table].push(...rows.map(row => Object.assign({}, row)));
      return { firstRow: 2, lastRow: rows.length + 1 };
    };
    authExigirAdminGlobal_ = () => { if (!state.admin) throw new Error('ADMIN global requerido.'); return { email: 'admin@demo.invalid' }; };
    authPerfilContextoV18_ = () => ({ email: 'admin@demo.invalid' });
    authTienePermisoContextoV18_ = () => state.allowPermission;
    procedimientosV19FlagActivo_ = () => state.flag;
    LockService.getScriptLock = () => ({ tryLock: () => state.locked, releaseLock: () => {} });
    Logger.log = (...args) => state.logs.push(args.join(' '));

    const preview = diagnosticarConfiguracionFase2FV19();
    assert(preview.aplicable_sin_conflictos, 'fixture inicial debería ser aplicable: ' + JSON.stringify(preview.errores));
    assert(preview.movimientos_offboarding_objetivo_abiertos === 3 && preview.movimientos_con_aprobador_pendiente === 3 &&
      preview.advertencias.some(item => item.includes('sin jefe inmediato nominativo verificable')),
      'diagnóstico identifica snapshots históricos sin jefatura sin inventar identidad ni bloquear la regla');
    assert(preview.solo_lectura && !preview.motor_activo && preview.reglas_responsables === 66 && preview.reglas_proveedor === 7,
      'diagnóstico muestra inventarios actuales, flag apagado y solo lectura');
    assert(preview.reglas_hito_nuevas === 7 && preview.reglas_hito_propuestas.every(row => row.alcance_tipo === 'OPERACION' && row.rol_aprobador === 'JEFE_INMEDIATO' && row.aprobacion_requerida === true && !row.sistema_id),
      'propone siete reglas nominativas genéricas por operación y ninguna regla para otros hitos');
    assert(preview.autorizaciones_efectivas_propuestas.length === 35 && preview.autorizaciones_efectivas_propuestas.every(row => row.coincide && row.rol_aprobador === 'JEFE_INMEDIATO'),
      'la regla genérica efectiva cubre cinco sistemas por operación y respeta el resolver real');
    assert(preview.configuracion_proveedor_efectiva.length === 7 && preview.configuracion_proveedor_efectiva.every(row => row.configurada && row.sistemas.length === 5),
      'la aplicabilidad actual del ticket conjunto se conserva para las siete operaciones');
    assert(preview.condiciones_de_continuidad_pendientes.join('|') === 'CAMBIO_CUSTODIO_SOLICITADO|LIBERACION_CONTINUIDAD_SOLICITADA' &&
      preview.acciones_ticket_sin_correspondencia.length === 6 && preview.responsabilidades_ticket.every(row => row.acciones.every(item => item.estado === 'BLOQUEADA')),
      'sin relaciones declarativas instaladas las seis acciones del ticket permanecen bloqueadas; no se infiere responsabilidad desde código');
    assert(state.writes === 0 && JSON.stringify(state.tables.ReglasResponsables) === beforeResponsibilities && state.tables.ReglasHitos.length === 0,
      'previsualización no escribe ni altera las 66 responsabilidades');
    state.logs = [];
    const compact = resumenConfiguracionFase2FV19();
    assert(compact.solo_lectura && compact.modelo_activo === false && compact.operaciones === 7 && compact.operaciones_objetivo === 7 &&
      compact.reglas_responsables === 66 && compact.reglas_proveedor === 7 && compact.reglas_hito_actuales === 0 &&
      compact.reglas_nuevas_propuestas === 7 && compact.reglas_propuestas.length === 7 && compact.aprobador === 'JEFE_INMEDIATO' &&
      compact.condicion === 'CONTINUIDAD_SOLICITADA' && compact.resoluciones_efectivas_simuladas === 35 &&
      compact.aplicacion_administrativa_segura && compact.conflictos === 0,
      'resumen compacto representa la simulación completa y concluye seguridad con base en 35 resoluciones efectivas');
    assert(compact.configuraciones_no_resueltas > 0 && compact.pendientes_operativos.some(item => item.tipo === 'IDENTIDAD_JEFE_INMEDIATO') &&
      compact.pendientes_operativos.some(item => item.tipo === 'ACCIONES_TICKET_SIN_RESPONSABLE_APROBADO'),
      'identidades y decisiones operativas pendientes se distinguen de conflictos bloqueantes');
    assert(state.logs.length === 1 && JSON.parse(state.logs[0]).reglas_nuevas_propuestas === 7 && state.writes === 0,
      'el resumen imprime solo un JSON compacto y no escribe; el diagnóstico detallado no imprime otro objeto');
    assert(state.logs[0].length < 8000, 'el JSON del resumen permanece compacto para el registro de Apps Script');
    const savedOperations = state.tables.Operaciones.slice();
    state.tables.Operaciones.push({ operacion_id: 'FUTURE', perfil_proceso_id: 'PP-MX', activa: true });
    const extraOperationSummary = resumenConfiguracionFase2FV19();
    assert(extraOperationSummary.operaciones === 8 && extraOperationSummary.operaciones_activas_no_configuradas.includes('FUTURE') &&
      extraOperationSummary.aplicacion_administrativa_segura && extraOperationSummary.advertencias.some(item => item.includes('FUTURE')),
      'una operación adicional queda explícitamente fuera de configuración sin heredar el proveedor ni bloquear las siete reglas');
    state.tables.Operaciones = savedOperations;
    state.tables.ReglasHitos.push(Object.assign({}, configFase2FReglaJefe_('SV-SS'), { regla_hito_id: 'DUPLICATE-SV-SS' }));
    state.tables.ReglasHitos.push(Object.assign({}, configFase2FReglaJefe_('SV-SS'), { regla_hito_id: 'DUPLICATE-SV-SS-2' }));
    const duplicateSummary = resumenConfiguracionFase2FV19();
    assert(!duplicateSummary.aplicacion_administrativa_segura && duplicateSummary.conflictos > 0 &&
      duplicateSummary.errores_y_conflictos.some(item => item.includes('duplicadas')),
      'una regla duplicada aparece como conflicto concreto y bloquea la aplicación: ' + JSON.stringify(duplicateSummary));
    state.tables.ReglasHitos = [];
    const savedProfiles = state.tables.PerfilesProceso.slice();
    state.tables.PerfilesProceso.push(Object.assign({}, state.tables.PerfilesProceso[0]));
    const invalidConfigurationSummary = resumenConfiguracionFase2FV19();
    assert(!invalidConfigurationSummary.aplicacion_administrativa_segura && invalidConfigurationSummary.conflictos > 0 &&
      invalidConfigurationSummary.errores_y_conflictos.length > 0,
      'un error de configuración estructural impide afirmar que la aplicación es segura');
    state.tables.PerfilesProceso = savedProfiles;
    state.flag = true;
    const activeFlagSummary = resumenConfiguracionFase2FV19();
    assert(activeFlagSummary.modelo_activo && !activeFlagSummary.aplicacion_administrativa_segura &&
      activeFlagSummary.errores_y_conflictos.some(item => item.includes('está en SI')),
      'un motor activo impide la aplicación y aparece como bloqueo explícito');
    state.flag = false;
    state.tables.ReglasHitos.push(Object.assign({}, configFase2FReglaJefe_('SV-SS'), { regla_hito_id: 'SYSTEM-OVERRIDE', sistema_id: 'CORREO', rol_aprobador: 'GERENCIA', comentario: 'existing system rule' }));
    const systemConflict = diagnosticarConfiguracionFase2FV19();
    assert(!systemConflict.aplicable_sin_conflictos && systemConflict.errores.some(error => error.includes('no exige jefe inmediato')),
      'una regla por sistema que contradice al jefe bloquea la propuesta antes de aplicar');
    const incompatibleSummary = resumenConfiguracionFase2FV19();
    assert(!incompatibleSummary.aplicacion_administrativa_segura && incompatibleSummary.conflictos > 0 &&
      incompatibleSummary.errores_y_conflictos.some(error => error.includes('no exige jefe inmediato')),
      'la incompatibilidad detectada por la simulación queda listada y bloquea la aplicación');
    state.tables.ReglasHitos = [];

    const ctx = { fixture: true };
    const originalResponsibilityRows = state.tables.ReglasResponsables;
    const ticketRelations = [
      ['PREPARAR_BAJA_CONJUNTA', 'SOLICITAR_BAJA_EXTERNA'],
      ['REGISTRAR_TICKET_BAJA_CONJUNTA', 'SOLICITAR_BAJA_EXTERNA'],
      ['SEGUIR_TICKET_BAJA_CONJUNTA', 'SOLICITAR_BAJA_EXTERNA'],
      ['CONFIRMAR_BAJA_CONJUNTA', 'CONFIRMAR_BAJA_EXTERNA'],
      ['CONFIRMAR_REDIRECCION_CORREO', 'CONFIRMAR_BAJA_EXTERNA'],
      ['REGISTRAR_INCIDENCIA_TICKET_BAJA', 'SEGUIR_TICKET_BAJA_CONJUNTA']
    ].map(([accion, hereda_de_accion]) => ({ operacion_id: '', accion, rol_responsable: '', seleccion_manual: '', alcance_tipo: 'GENERAL', alcance_id: '', activo: true, hereda_de_accion }));
    state.tables.ReglasResponsables = originalResponsibilityRows.concat(ticketRelations);
    for (const operationId of ['SV-SS','SV-SA','SV-SM','MX-AGS','MX-GPE']) {
      for (const action of ['REGISTRAR_TICKET_BAJA_CONJUNTA','CONFIRMAR_BAJA_CONJUNTA']) {
        const result = continuidadV19ResolverResponsable_(ctx, { operacion_id: operationId }, action, { permisos: [] });
        const expected = operationId === 'SV-SS' ? 'RRHH' : 'GERENCIA';
        assert(result.rol === expected && result.accion_legacy_equivalente, operationId + ' resuelve ' + action + ' a ' + expected);
      }
    }
    state.tables.ReglasResponsables.push({ operacion_id: 'SV-SS', accion: 'REGISTRAR_TICKET_BAJA_CONJUNTA', rol_responsable: 'GERENCIA', seleccion_manual: false,
      alcance_tipo: 'OPERACION', alcance_id: 'SV-SS', activo: true });
    const explicitOverride = continuidadV19ReglaResponsable_(ctx, 'SV-SS', 'REGISTRAR_TICKET_BAJA_CONJUNTA');
    assert(explicitOverride.rol === 'GERENCIA' && !explicitOverride.accion_legacy_equivalente,
      'una responsabilidad explícita de la acción nueva prevalece sobre la correspondencia legacy');
    state.tables.ReglasResponsables.pop();
    state.allowPermission = false;
    let roleDenied = '';
    try { continuidadV19ResolverResponsable_(ctx, { operacion_id: 'SV-SS' }, 'REGISTRAR_TICKET_BAJA_CONJUNTA', { permisos: [] }); } catch (error) { roleDenied = error.message; }
    assert(roleDenied.includes('No tenés permisos'), 'una correspondencia no concede permisos al actor');
    state.allowPermission = true;
    for (const operationId of ['MX-01','MX-02']) {
      let blocked = '';
      try { continuidadV19ResolverResponsable_(ctx, { operacion_id: operationId }, 'REGISTRAR_TICKET_BAJA_CONJUNTA', { permisos: [] }); } catch (error) { blocked = error.message; }
      assert(blocked.includes('selección manual') && blocked.includes('identidad estable'), operationId + ' bloquea VARIABLE sin snapshot nominativo');
    }
    let missingAction = '';
    state.allowPermission = false;
    try { continuidadV19ResolverResponsable_(ctx, { operacion_id: 'SV-SS' }, 'PREPARAR_BAJA_CONJUNTA', { permisos: [] }); } catch (error) { missingAction = error.message; }
    assert(missingAction.includes('No tenés permisos'), 'heredar responsabilidad no otorga permisos al actor');
    state.allowPermission = true;
    const incident = continuidadV19ReglaResponsable_(ctx, 'SV-SS', 'REGISTRAR_INCIDENCIA_TICKET_BAJA');
    assert(incident.rol === 'RRHH' && incident.accion_legacy_equivalente === 'SOLICITAR_BAJA_EXTERNA',
      'la herencia encadenada de incidencias se resuelve mediante seguimiento hasta la acción base configurada');
    state.tables.ReglasResponsables = originalResponsibilityRows;

    const future = { operacion_id: 'FUTURE', perfil_proceso_id: 'PP-MX', activa: true };
    state.tables.Operaciones.push(future);
    let futureHito = '';
    try { continuidadV19ResolverHito_(ctx, future, CONFIG_FASE2F_CONDICION_); } catch (error) { futureHito = error.message; }
    assert(futureHito.includes('Falta configurar'), 'operación futura no hereda la regla nominativa de las siete operaciones');
    let futureProvider = '';
    try { bajaProveedorV19ResolverConfiguracionDesdeReglas_(ctx, future, state.tables.ReglasProveedor); } catch (error) { futureProvider = error.message; }
    assert(futureProvider.includes('Falta configurar expresamente') && state.writes === 0,
      'operación futura no recibe el proveedor y no puede tramitar ticket con una configuración no autorizada');
    state.tables.Operaciones.pop();

    state.partialRuleWrite = true;
    let partial = '';
    try { aplicarAutorizacionJefeContinuidadFase2FV19(); } catch (error) { partial = error.message; }
    assert(partial.includes('persistidas parcialmente') && state.tables.ReglasHitos.length === 3 && state.tables.Auditoria.length === 0,
      'fallo parcial de Sheets se informa y deja filas recuperables, sin rollback arriesgado: ' + JSON.stringify({ partial, rows: state.tables.ReglasHitos.length, audits: state.tables.Auditoria.length }));
    const recovered = aplicarAutorizacionJefeContinuidadFase2FV19();
    assert(recovered.accion === 'CONFIGURACION_APLICADA' && recovered.reglas_agregadas === 4 && state.tables.ReglasHitos.length === 7 && state.tables.Auditoria.length === 7,
      'reintento agrega solo las reglas faltantes y audita las siete');
    state.tables.Operaciones.push(future);
    let futureAfterApply = '';
    try { continuidadV19ResolverHito_(ctx, future, CONFIG_FASE2F_CONDICION_); } catch (error) { futureAfterApply = error.message; }
    assert(futureAfterApply.includes('Falta configurar'), 'las reglas instaladas tampoco se heredan a una operación futura');
    state.tables.Operaciones.pop();
    const writes = state.writes;
    assert(aplicarAutorizacionJefeContinuidadFase2FV19().accion === 'SIN_CAMBIOS' && state.writes === writes,
      'aplicación repetida es idempotente');
    assert(state.tables.ReglasResponsables.length === 66 && JSON.stringify(state.tables.ReglasResponsables) === beforeResponsibilities && state.tables.ReglasProveedor.length === 7,
      'aplicación no modifica responsabilidades ni reglas de proveedor');

    state.tables.ReglasHitos = [];
    state.tables.Auditoria = [];
    state.auditFail = true;
    let auditError = '';
    try { aplicarAutorizacionJefeContinuidadFase2FV19(); } catch (error) { auditError = error.message; }
    assert(auditError.includes('auditoría está pendiente') && state.tables.ReglasHitos.length === 7 && state.tables.Auditoria.length === 0,
      'fallo de auditoría tras persistencia se hace explícito');
    const auditRecovery = aplicarAutorizacionJefeContinuidadFase2FV19();
    assert(auditRecovery.accion === 'AUDITORIA_RECUPERADA' && state.tables.Auditoria.length === 7,
      'reintento recupera auditoría faltante sin duplicar reglas');

    const beforeConflict = state.writes;
    state.tables.ReglasHitos[0].rol_aprobador = 'GERENCIA';
    const conflict = diagnosticarConfiguracionFase2FV19();
    assert(!conflict.aplicable_sin_conflictos && conflict.errores.length > 0, 'una regla incompatible bloquea el plan y no se reescribe');
    state.tables.ReglasHitos[0].rol_aprobador = 'JEFE_INMEDIATO';
    state.admin = false;
    let denied = '';
    try { diagnosticarConfiguracionFase2FV19(); } catch (error) { denied = error.message; }
    assert(denied.includes('ADMIN global'), 'diagnóstico está restringido a ADMIN global');
    state.admin = true;
    state.flag = true;
    let flagDenied = '';
    try { aplicarAutorizacionJefeContinuidadFase2FV19(); } catch (error) { flagDenied = error.message; }
    assert(flagDenied.includes('debe permanecer en NO') && state.writes === beforeConflict, 'motor activo bloquea aplicación antes de escribir');
    state.flag = false;
    state.locked = false;
    let lockDenied = '';
    try { aplicarAutorizacionJefeContinuidadFase2FV19(); } catch (error) { lockDenied = error.message; }
    assert(lockDenied.includes('procesando otra operación'), 'lock protege la aplicación');
    state.locked = true;
    state.tables.ReglasHitos = [Object.assign({}, configFase2FReglaJefe_('SV-SS'), { regla_hito_id: 'PREEXISTING-SV-SS', comentario: 'equivalent existing configuration' })];
    state.tables.Auditoria = [];
    const partialNormalized = diagnosticarConfiguracionFase2FV19();
    assert(partialNormalized.reglas_hito_nuevas === 6 && partialNormalized.aplicable_sin_conflictos,
      'la previsualización reconoce una regla equivalente ya existente y propone solo las seis ausentes');
    const partialApplied = aplicarAutorizacionJefeContinuidadFase2FV19();
    assert(partialApplied.reglas_agregadas === 6 && state.tables.ReglasHitos.length === 7 &&
      state.tables.ReglasHitos.filter(row => row.alcance_tipo === 'OPERACION' && row.alcance_id === 'SV-SS' && row.condicion_codigo === CONFIG_FASE2F_CONDICION_ && !row.sistema_id).length === 1,
      'aplicación conserva una regla equivalente no administrada y no la duplica');
    return { ok: true, proposed_rules: 7, system_resolutions: 35, hito_rows: state.tables.ReglasHitos.length, audits: state.tables.Auditoria.length };
  } finally {
    names.forEach(name => { globalThis[name] = saved[name]; });
    LockService.getScriptLock = oldLock;
    Logger.log = oldLog;
  }
}
