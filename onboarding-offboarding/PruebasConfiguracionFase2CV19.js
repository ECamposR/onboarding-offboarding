function pruebaConfiguracionFase2CV19Pura() {
  const assert = (ok, message) => { if (!ok) throw new Error('Configuración fase 2C: ' + message); };
  const names = ['ctxCrearV18_', 'ctxLeerTablaV18_', 'ctxInsertarFilasV18_', 'authExigirAdminGlobal_', 'authPerfilContextoV18_', 'dbNuevoId_'];
  const saved = Object.fromEntries(names.map(name => [name, globalThis[name]]));
  const oldLock = LockService.getScriptLock, oldLog = Logger.log;
  const operations = [
    ['SV-SS', 'PP-SV-SS'], ['SV-SA', 'PP-SV-SA-SM'], ['SV-SM', 'PP-SV-SA-SM'],
    ['MX-AGS', 'PP-MX'], ['MX-GPE', 'PP-MX'], ['MX-01', 'PP-MX'], ['MX-02', 'PP-MX']
  ].map(([operacion_id, perfil_proceso_id]) => ({ operacion_id, perfil_proceso_id, activa: true }));
  const systems = ['CORREO', 'PROKEY', 'PROCLOUD', 'ACADEMIA', 'SALESFORCE'].map(sistema_id => ({ sistema_id, activo: true, administracion: 'FRANQUICIANTE' }));
  const state = { writes: 0, id: 0, admin: true, locked: true, auditFailOnce: false, tables: {
    Operaciones: operations,
    PerfilesProceso: [...new Set(operations.map(row => row.perfil_proceso_id))].map(perfil_proceso_id => ({ perfil_proceso_id, activo: true })),
    Sistemas: systems, ReglasProveedor: [], ReglasResponsables: Array.from({ length: 66 }, (_, i) => ({ accion: 'LEGACY-' + i, activo: false })),
    ReglasHitos: [], Configuracion: [{ clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'NO' }], Auditoria: []
  } };
  const beforeLegacy = JSON.stringify(state.tables.ReglasResponsables);
  try {
    ctxCrearV18_ = () => ({ fixture: true });
    ctxLeerTablaV18_ = (_ctx, table) => state.tables[table] || [];
    ctxInsertarFilasV18_ = (_ctx, table, rows) => {
      state.writes++;
      if (table === 'Auditoria' && state.auditFailOnce) { state.auditFailOnce = false; throw new Error('audit failure mock'); }
      state.tables[table].push(...rows.map(row => Object.assign({}, row)));
      return { firstRow: state.tables[table].length, lastRow: state.tables[table].length };
    };
    authExigirAdminGlobal_ = () => { if (!state.admin) throw new Error('ADMIN global requerido.'); return { email: 'admin@example.test' }; };
    authPerfilContextoV18_ = () => ({ email: 'admin@example.test' });
    dbNuevoId_ = () => 'RULE-' + (++state.id);
    LockService.getScriptLock = () => ({ tryLock: () => state.locked, releaseLock: () => {} });
    Logger.log = () => {};

    const preview = previsualizarConfiguracionFase2CV19();
    assert(preview.solo_lectura && !preview.modelo_activo && preview.cambios_proveedor === 7 && preview.reglas_propuestas.length === 7 &&
      preview.reglas_propuestas.every(row => row.alcance_tipo === 'OPERACION' && operations.some(op => op.operacion_id === row.alcance_id) && row.aplicable && row.activo),
      'preview read-only propone siete reglas OPERACION con el motor apagado');
    assert(preview.efectivas_actuales.length === 7 && preview.efectivas_actuales.every(row => !row.configurada) &&
      preview.efectivas_propuestas.length === 7 && preview.efectivas_propuestas.every(row => row.coincide && row.origen === 'OPERACION' && row.sistemas.length === 5),
      'las siete reglas explícitas producen el conjunto aprobado mediante el resolver real');
    assert(preview.reglas_propuestas.every(row => JSON.parse(row.sistemas_ids_json).join(',') === 'CORREO,PROKEY,PROCLOUD,ACADEMIA,SALESFORCE') &&
      preview.reglas_propuestas.every(row => !['GENERAL', 'PERFIL'].includes(row.alcance_tipo)),
      'la propuesta limita exactamente los cinco sistemas y no crea alcances heredables');
    assert(preview.cambios_reglas_hito === 0 && preview.jefe_inmediato.estado === 'BLOQUEADO' && state.writes === 0,
      'no propone autorizaciones nominativas sin relación autoritativa y no escribe');
    assert(preview.reglas_responsables_existentes === 66 && preview.responsabilidades_continuidad_pendientes === 49 &&
      preview.responsabilidades_ticket_pendientes === 42 && preview.acciones_ticket_pendientes.length === 6,
      'inventario refleja las 49 responsabilidades de continuidad aún no instaladas y detecta que seis acciones del ticket requieren configuración explícita');
    assert(state.tables.ReglasResponsables.length === 66 && JSON.stringify(state.tables.ReglasResponsables) === beforeLegacy,
      'preview conserva las 66 responsabilidades actuales');
    let futureResolution = '';
    const futureOperation = { operacion_id: 'FUTURE-OP', perfil_proceso_id: 'PP-MX', activa: true };
    try { bajaProveedorV19ResolverConfiguracionDesdeReglas_({ fixture: true }, futureOperation, []); }
    catch (error) { futureResolution = error.message; }
    assert(futureResolution.includes('Falta configurar expresamente') && futureResolution.includes('FUTURE-OP'),
      'una octava operación sin regla no hereda aplicabilidad del proveedor y recibe diagnóstico explícito');
    state.tables.Operaciones.push(futureOperation);
    const extraOperationPreview = previsualizarConfiguracionFase2CV19();
    assert(!extraOperationPreview.aplicable_sin_conflictos && extraOperationPreview.errores.some(error => error.includes('fuera del conjunto aprobado')),
      'la aplicación inicial se bloquea si aparecen operaciones activas fuera de las siete aprobadas');
    state.tables.Operaciones.pop();

    const applied = aplicarConfiguracionProveedorFase2CV19();
    assert(applied.accion === 'CONFIGURACION_APLICADA' && applied.filas_agregadas === 7 && applied.operaciones_verificadas === 7 && !applied.motor_activo,
      'aplicación administrativa añade siete reglas explícitas y deja el motor apagado');
    assert(state.tables.ReglasProveedor.length === 7 && state.tables.Auditoria.length === 7 && state.tables.ReglasHitos.length === 0 &&
      state.tables.ReglasProveedor.every(row => row.alcance_tipo === 'OPERACION' && row.alcance_id !== 'FUTURE-OP'),
      'aplicación crea solo reglas por operación auditadas, sin reglas heredables ni aprobaciones');
    let futureAfterInstall = '';
    try { bajaProveedorV19ResolverConfiguracionDesdeReglas_({ fixture: true }, futureOperation, state.tables.ReglasProveedor); }
    catch (error) { futureAfterInstall = error.message; }
    assert(futureAfterInstall.includes('Falta configurar expresamente') && futureAfterInstall.includes('FUTURE-OP'),
      'la octava operación no hereda de las siete reglas instaladas y no puede tramitar ticket sin regla propia');
    const writeCount = state.writes;
    const repeat = aplicarConfiguracionProveedorFase2CV19();
    assert(repeat.accion === 'SIN_CAMBIOS' && state.writes === writeCount, 'segunda aplicación es idempotente');
    assert(JSON.stringify(state.tables.ReglasResponsables) === beforeLegacy, 'aplicar no altera las 66 responsabilidades existentes');

    state.tables.ReglasProveedor = [];
    state.tables.Auditoria = [];
    state.auditFailOnce = true;
    let partialAudit = '';
    try { aplicarConfiguracionProveedorFase2CV19(); } catch (error) { partialAudit = error.message; }
    assert(partialAudit.includes('auditoría está pendiente') && state.tables.ReglasProveedor.length === 7 && state.tables.Auditoria.length === 0,
      'fallo posterior a persistir identifica la configuración aplicada con auditoría pendiente');
    const recovered = aplicarConfiguracionProveedorFase2CV19();
    assert(recovered.accion === 'AUDITORIA_RECUPERADA' && state.tables.Auditoria.length === 7 && state.tables.ReglasProveedor.length === 7,
      'reintento recupera auditoría sin duplicar reglas');

    state.tables.ReglasProveedor = state.tables.ReglasProveedor.slice(0, 3);
    state.tables.Auditoria = state.tables.Auditoria.slice(0, 3);
    const partialConfig = aplicarConfiguracionProveedorFase2CV19();
    assert(partialConfig.accion === 'CONFIGURACION_APLICADA' && partialConfig.filas_agregadas === 4 && state.tables.ReglasProveedor.length === 7 && state.tables.Auditoria.length === 7,
      'configuración parcialmente instalada completa solo las cuatro reglas faltantes');
    const partialRepeatWrites = state.writes;
    assert(aplicarConfiguracionProveedorFase2CV19().accion === 'SIN_CAMBIOS' && state.writes === partialRepeatWrites,
      'aplicación repetida tras normalización parcial no escribe ni duplica');

    state.tables.ReglasProveedor[0].activo = false;
    const conflict = previsualizarConfiguracionFase2CV19();
    assert(!conflict.aplicable_sin_conflictos && conflict.errores.length > 0, 'regla por operación inactiva no se reescribe ni se presenta como aplicada');
    state.tables.ReglasProveedor[0].activo = true;
    state.tables.Configuracion[0].valor = 'SI';
    const beforeFlag = state.writes;
    let flagBlocked = '';
    try { aplicarConfiguracionProveedorFase2CV19(); } catch (error) { flagBlocked = error.message; }
    assert(flagBlocked.includes('debe permanecer en NO') && state.writes === beforeFlag, 'feature flag activo bloquea aplicación sin escritura');
    state.tables.Configuracion[0].valor = 'NO';
    state.admin = false;
    let adminBlocked = '';
    try { previsualizarConfiguracionFase2CV19(); } catch (error) { adminBlocked = error.message; }
    assert(adminBlocked.includes('ADMIN global') && state.writes === beforeFlag, 'diagnóstico requiere ADMIN global');
    state.admin = true;
    state.locked = false;
    let lockBlocked = '';
    try { aplicarConfiguracionProveedorFase2CV19(); } catch (error) { lockBlocked = error.message; }
    assert(lockBlocked.includes('procesando otra operación') && state.writes === beforeFlag, 'lock impide aplicar en concurrencia');
    assert(state.tables.Auditoria.every(row => row.entidad === 'REGLA_PROVEEDOR') && state.tables.ReglasProveedor.length === 7,
      'sin tickets, continuidad ni cambios a los movimientos históricos');
    state.locked = true;
    state.tables.ReglasProveedor = [];
    state.tables.Auditoria = [];
    state.auditFailOnce = true;
    let partialWrite = '';
    try { aplicarConfiguracionProveedorFase2CV19(); } catch (error) { partialWrite = error.message; }
    assert(partialWrite.includes('auditoría está pendiente') && state.tables.ReglasProveedor.length === 7 && state.tables.Auditoria.length === 0,
      'fallo de auditoría después del lote deja filas identificables para reintento');
    const recoveredBatch = aplicarConfiguracionProveedorFase2CV19();
    assert(recoveredBatch.accion === 'AUDITORIA_RECUPERADA' && state.tables.ReglasProveedor.length === 7 && state.tables.Auditoria.length === 7,
      'reintento repara auditorías de un lote parcial sin insertar reglas duplicadas');
    state.tables.ReglasProveedor.push(Object.assign({}, state.tables.ReglasProveedor[0], { regla_proveedor_id: 'GENERAL-CONFLICT', alcance_tipo: 'GENERAL', alcance_id: '', comentario: 'fixture' }));
    const generalConflict = previsualizarConfiguracionFase2CV19();
    assert(!generalConflict.aplicable_sin_conflictos && generalConflict.errores.some(error => error.includes('GENERAL activa')),
      'una regla GENERAL existente bloquea la limitación sin eliminar ni sobrescribir datos');
    return { ok: true, reglas_proveedor: state.tables.ReglasProveedor.length, effective_operations: operations.length, audit_rows: state.tables.Auditoria.length };
  } finally {
    names.forEach(name => { globalThis[name] = saved[name]; });
    LockService.getScriptLock = oldLock;
    Logger.log = oldLog;
  }
}
