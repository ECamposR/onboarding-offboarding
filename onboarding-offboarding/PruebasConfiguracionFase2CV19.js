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
    assert(preview.solo_lectura && !preview.modelo_activo && preview.cambios_proveedor === 1 && preview.regla_propuesta.alcance_tipo === 'GENERAL',
      'preview read-only propone una sola regla GENERAL con el motor apagado');
    assert(preview.efectivas_actuales.length === 7 && preview.efectivas_actuales.every(row => !row.configurada) &&
      preview.efectivas_propuestas.length === 7 && preview.efectivas_propuestas.every(row => row.coincide && row.origen === 'GENERAL' && row.sistemas.length === 5),
      'la regla general produce el conjunto completo para las siete operaciones mediante el resolver real');
    assert(preview.cambios_reglas_hito === 0 && preview.jefe_inmediato.estado === 'BLOQUEADO' && state.writes === 0,
      'no propone autorizaciones nominativas sin relación autoritativa y no escribe');
    assert(preview.reglas_responsables_existentes === 66 && preview.responsabilidades_continuidad_pendientes === 35 &&
      preview.responsabilidades_ticket_pendientes === 42 && preview.acciones_ticket_pendientes.length === 6,
      'inventario detecta que las operaciones de ticket usan seis acciones nuevas aún no configuradas y no reutilizan silenciosamente la matriz anterior');
    assert(state.tables.ReglasResponsables.length === 66 && JSON.stringify(state.tables.ReglasResponsables) === beforeLegacy,
      'preview conserva las 66 responsabilidades actuales');
    state.tables.Operaciones.push({ operacion_id: 'FUTURE-OP', perfil_proceso_id: 'PP-MX', activa: true });
    const extraOperationPreview = previsualizarConfiguracionFase2CV19();
    assert(!extraOperationPreview.aplicable_sin_conflictos && extraOperationPreview.errores.some(error => error.includes('operaciones activas fuera')),
      'bloquea una regla GENERAL si alcanzaría una operación activa fuera del alcance aprobado');
    state.tables.Operaciones.pop();

    const applied = aplicarConfiguracionProveedorFase2CV19();
    assert(applied.accion === 'CONFIGURACION_APLICADA' && applied.filas_agregadas === 1 && applied.operaciones_verificadas === 7 && !applied.motor_activo,
      'aplicación administrativa añade solo la regla de aplicabilidad del proveedor y deja el motor apagado');
    assert(state.tables.ReglasProveedor.length === 1 && state.tables.Auditoria.length === 1 && state.tables.ReglasHitos.length === 0,
      'aplicación crea una regla general auditada, sin reglas de aprobación de continuidad');
    const writeCount = state.writes;
    const repeat = aplicarConfiguracionProveedorFase2CV19();
    assert(repeat.accion === 'SIN_CAMBIOS' && state.writes === writeCount, 'segunda aplicación es idempotente');
    assert(JSON.stringify(state.tables.ReglasResponsables) === beforeLegacy, 'aplicar no altera las 66 responsabilidades existentes');

    state.tables.ReglasProveedor = [];
    state.tables.Auditoria = [];
    state.auditFailOnce = true;
    let partialAudit = '';
    try { aplicarConfiguracionProveedorFase2CV19(); } catch (error) { partialAudit = error.message; }
    assert(partialAudit.includes('auditoría está pendiente') && state.tables.ReglasProveedor.length === 1 && state.tables.Auditoria.length === 0,
      'fallo posterior a persistir identifica la configuración aplicada con auditoría pendiente');
    const recovered = aplicarConfiguracionProveedorFase2CV19();
    assert(recovered.accion === 'AUDITORIA_RECUPERADA' && state.tables.Auditoria.length === 1 && state.tables.ReglasProveedor.length === 1,
      'reintento recupera auditoría sin duplicar regla');

    state.tables.ReglasProveedor[0].activo = false;
    const conflict = previsualizarConfiguracionFase2CV19();
    assert(!conflict.aplicable_sin_conflictos && conflict.errores.length > 0, 'regla general inactiva no se reescribe ni se presenta como aplicada');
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
    assert(state.tables.Auditoria.every(row => row.entidad === 'REGLA_PROVEEDOR') && state.tables.ReglasProveedor.length === 1,
      'sin tickets, continuidad ni cambios a los movimientos históricos');
    return { ok: true, regla_general: state.tables.ReglasProveedor.length, effective_operations: operations.length, audit_rows: state.tables.Auditoria.length };
  } finally {
    names.forEach(name => { globalThis[name] = saved[name]; });
    LockService.getScriptLock = oldLock;
    Logger.log = oldLog;
  }
}
