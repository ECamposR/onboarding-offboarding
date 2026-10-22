function pruebaConfiguracionContinuidadFase2HV19Pura() {
  const assert = (ok, message) => { if (!ok) throw new Error('Configuración continuidad 2H: ' + message); };
  const names = ['ctxCrearV18_', 'ctxLeerTablaV18_', 'ctxPorIndiceV18_', 'ctxCabecerasV18_', 'ctxInsertarFilasV18_', 'authExigirAdminGlobal_',
    'authPerfilContextoV18_', 'procedimientosV19FlagActivo_'];
  const saved = Object.fromEntries(names.map(name => [name, globalThis[name]]));
  const oldLock = LockService.getScriptLock, oldLog = Logger.log;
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
    tables: { Operaciones: ops, PerfilesProceso: profiles, Sistemas: systems, ReglasResponsables: legacy.concat(normalized, relations),
      ReglasHitos: hitosInitial, ReglasProveedor: ops.map(op => ({ regla_proveedor_id: 'P-' + op.operacion_id, alcance_tipo: 'OPERACION', alcance_id: op.operacion_id,
        proveedor_codigo: 'ARGENTINA_FRANQUICIANTE', aplicable: true, sistemas_ids_json: JSON.stringify(systems.map(row => row.sistema_id)), activo: true })),
      AjustesPlantillas: [], ContinuidadAccesos: [], SolicitudesBajaExterna: [], Auditoria: [],
      Configuracion: [{ clave: 'VERSION_DB', valor: '1.6.0' }, { clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'NO' }],
      Permisos: ops.flatMap(op => ['RRHH','GERENCIA','IT'].map(rol => ({ rol, operacion_id: op.operacion_id }))),
      Movimientos: [{ tipo: 'OFFBOARDING', estado: 'EN_BAJA', operacion_id: 'SV-SS', jefatura_verificacion_estado: 'PENDIENTE_VINCULACION' }] } };
  const legacyBaseline = JSON.stringify(state.tables.ReglasResponsables);
  const hitoBaseline = JSON.stringify(state.tables.ReglasHitos);
  const providerBaseline = JSON.stringify(state.tables.ReglasProveedor);
  try {
    ctxCrearV18_ = () => ({ fixture: true, tables: state.tables });
    ctxLeerTablaV18_ = (_ctx, name) => state.tables[name] || [];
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
    try { resumenConfiguracionContinuidadFase2HV19(); } catch (error) { denied = error.message; }
    try { aplicarConfiguracionContinuidadFase2HV19(); } catch (error) { deniedApply = error.message; }
    assert(denied.includes('ADMIN global') && deniedApply.includes('ADMIN global') && state.writes === 0, 'diagnóstico y aplicación exigen ADMIN global');
    state.admin = true;

    state.failMilestoneBatchOnce = true;
    let partial = ''; try { aplicarConfiguracionContinuidadFase2HV19(); } catch (error) { partial = error.message; }
    assert(partial.includes('escrito parcialmente') && state.tables.ReglasResponsables.length === 121 && state.tables.ReglasHitos.length === 10,
      'interrupción conserva inserciones parciales y las intenciones previas permiten reintento (' + partial + '; ' + state.tables.ReglasResponsables.length + '/' + state.tables.ReglasHitos.length + ')');
    const afterPartial = resumenConfiguracionContinuidadFase2HV19();
    assert(afterPartial.aplicacion_administrativa_segura, 'estado parcial reconocido como reintentable: ' + JSON.stringify({ row: state.tables.ReglasHitos.find(row => String(row.regla_hito_id || '').startsWith('F2H')), errores: afterPartial.errores, conflictos: afterPartial.conflictos, responsables: afterPartial.responsabilidades_nuevas, hitos: afterPartial.hitos_nuevos, res: afterPartial.resoluciones_responsables_simuladas, auth: afterPartial.autorizaciones_efectivas_simuladas }));
    const recovered = aplicarConfiguracionContinuidadFase2HV19();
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
    assert(flagSummary.motor_activo && !flagSummary.aplicacion_administrativa_segura && flagApply.includes('debe permanecer en NO'),
      'el motor activo bloquea resumen seguro y aplicación administrativa');
    state.flag = false;
    assert(state.tables.ReglasResponsables.filter(procedimientosV19EsLegacyResponsabilidad_).length === 42 &&
      JSON.stringify(state.tables.ReglasProveedor) === providerBaseline && !state.tables.Movimientos.some(row => row.movimiento_id === 'OFF-2026-0001'),
      'las reglas legacy, proveedor y movimientos de prueba permanecen intactos');
    return { ok: true, reglasResponsables: state.tables.ReglasResponsables.length, reglasHitos: state.tables.ReglasHitos.length, auditoria: state.tables.Auditoria.length };
  } finally {
    names.forEach(name => { globalThis[name] = saved[name]; });
    LockService.getScriptLock = oldLock;
    Logger.log = oldLog;
  }
}
