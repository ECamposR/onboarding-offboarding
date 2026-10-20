function pruebaBajasProveedorV19Pura() {
  const assert = (ok, message) => { if (!ok) throw new Error('Baja proveedor V1.9: ' + message); };
  const names = ['ctxCrearV18_', 'ctxLeerTablaV18_', 'ctxPorIndiceV18_', 'ctxFilasPorIndiceV18_', 'ctxCabecerasV18_', 'ctxEscribirRangoV18_', 'ctxInsertarFilasV18_', 'authPerfilContextoV18_', 'authTienePermisoContextoV18_', 'authConstruirPerfilContextoV18_', 'authNormalizarEmail_', 'authExigirAdminGlobal_', 'procedimientosV19ResolverResponsableContexto_', 'procedimientosV19FlagActivo_', 'dbNuevoId_'];
  const saved = Object.fromEntries(names.map(name => [name, globalThis[name]]));
  const oldLock = LockService.getScriptLock, oldLogger = Logger.log, oldMail = MailApp.sendEmail;
  const systemIds = ['CORREO', 'PROKEY', 'PROCLOUD', 'ACADEMIA', 'SALESFORCE'];
  const providerSystems = systemIds.map(id => ({ sistema_id: id, administracion: 'FRANQUICIANTE', activo: true }));
  providerSystems.push({ sistema_id: 'PROKEY-ROUTE', administracion: 'FRANQUICIANTE', activo: true });
  const responsibilities = {
    PREPARAR_BAJA_CONJUNTA: 'RRHH', REGISTRAR_TICKET_BAJA_CONJUNTA: 'RRHH',
    SEGUIR_TICKET_BAJA_CONJUNTA: 'RRHH', CONFIRMAR_BAJA_CONJUNTA: 'IT',
    CONFIRMAR_REDIRECCION_CORREO: 'IT', REGISTRAR_INCIDENCIA_TICKET_BAJA: 'RRHH'
  };
  const state = { actor: 'rrhh@example.test', flag: true, lock: true, id: 0, auditFailOnce: false, mail: 0, writes: 0,
    tables: {
      Movimientos: [
        { movimiento_id: 'OFF-A', tipo: 'OFFBOARDING', persona_id: 'P-A', operacion_id: 'SV-SS', estado: 'EN_BAJA' },
        { movimiento_id: 'OFF-B', tipo: 'OFFBOARDING', persona_id: 'P-B', operacion_id: 'SV-SS', estado: 'EN_BAJA' },
        { movimiento_id: 'OFF-X', tipo: 'OFFBOARDING', persona_id: 'P-X', operacion_id: 'SV-SA', estado: 'CANCELADO' }
      ],
      Operaciones: [{ operacion_id: 'SV-SS', perfil_proceso_id: 'PP-SS', activa: true }, { operacion_id: 'SV-SA', perfil_proceso_id: 'PP-SA', activa: true }],
      PerfilesProceso: [{ perfil_proceso_id: 'PP-SS', activo: true }, { perfil_proceso_id: 'PP-SA', activo: true }],
      Sistemas: providerSystems,
      ReglasProveedor: [{ regla_proveedor_id: 'RP-SS', alcance_tipo: 'OPERACION', alcance_id: 'SV-SS', proveedor_codigo: 'ARGENTINA_FRANQUICIANTE', aplicable: true, sistemas_ids_json: JSON.stringify(systemIds), activo: true }],
      Accesos: systemIds.map((id, index) => ({ acceso_id: 'ACC-' + index, persona_id: 'P-A', sistema_id: id, estado: 'HABILITADO' })),
      ContinuidadAccesos: [],
      Usuarios: ['rrhh@example.test', 'it@example.test', 'manager@example.test', 'outside@example.test'].map(email => ({ email, activo: true })),
      Permisos: [
        { email: 'rrhh@example.test', rol: 'RRHH', operacion_id: 'SV-SS' },
        { email: 'rrhh@example.test', rol: 'RRHH', operacion_id: 'SV-SA' },
        { email: 'it@example.test', rol: 'IT', operacion_id: 'SV-SS' },
        { email: 'manager@example.test', rol: 'GERENCIA', operacion_id: 'SV-SS' },
        { email: 'outside@example.test', rol: 'IT', operacion_id: 'SV-SA' }
      ],
      SolicitudesBajaExterna: [], Auditoria: [], Configuracion: [{ clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'SI' }]
    }
  };
  const base = JSON.stringify({ movements: state.tables.Movimientos, accesses: state.tables.Accesos });
  try {
    ctxCrearV18_ = () => ({ fixture: true });
    ctxLeerTablaV18_ = (_ctx, table) => state.tables[table] || [];
    ctxPorIndiceV18_ = (_ctx, table, key, value) => {
      const rows = (state.tables[table] || []).filter(row => String(row[key]) === String(value));
      if (rows.length > 1) throw new Error('duplicate indexed value');
      return rows[0] || null;
    };
    ctxFilasPorIndiceV18_ = (_ctx, table, key, value) => (state.tables[table] || []).map((data, index) => ({ data, rowNumber: index + 2 })).filter(record => String(record.data[key]) === String(value));
    ctxCabecerasV18_ = (_ctx, table) => DB[table].slice();
    ctxEscribirRangoV18_ = (_ctx, table, rowNumber, _column, matrix) => {
      state.writes++;
      matrix.forEach((values, offset) => { state.tables[table][rowNumber - 2 + offset] = Object.fromEntries(DB[table].map((key, index) => [key, values[index]])); });
    };
    ctxInsertarFilasV18_ = (_ctx, table, rows) => {
      state.writes++;
      if (table === 'Auditoria' && state.auditFailOnce) { state.auditFailOnce = false; throw new Error('simulated audit failure before write'); }
      state.tables[table].push(...rows.map(row => Object.assign({}, row)));
      return { firstRow: 2, lastRow: state.tables[table].length + 1 };
    };
    authPerfilContextoV18_ = () => ({ email: state.actor, permisos: state.tables.Permisos.filter(row => row.email === state.actor) });
    authTienePermisoContextoV18_ = (profile, role, operationId) => profile.permisos.some(row => row.rol === role && (row.operacion_id === '*' || row.operacion_id === operationId));
    authConstruirPerfilContextoV18_ = (_ctx, email) => {
      if (!state.tables.Usuarios.some(row => row.email === email && row.activo)) throw new Error('user not active');
      const permissions = state.tables.Permisos.filter(row => row.email === email);
      if (!permissions.length) throw new Error('user has no scope');
      return { email, permisos: permissions };
    };
    authNormalizarEmail_ = email => String(email || '').trim().toLowerCase();
    authExigirAdminGlobal_ = () => ({ email: 'admin@example.test', roles: ['ADMIN'], permisos: [{ rol: 'ADMIN', operacion_id: '*' }] });
    procedimientosV19ResolverResponsableContexto_ = (_ctx, operationId, action) => {
      if (!responsibilities[action]) throw new Error('unconfigured action');
      return { rol: responsibilities[action], origen: 'OPERACION', operationId };
    };
    procedimientosV19FlagActivo_ = () => state.flag;
    dbNuevoId_ = () => 'TICKET-' + (++state.id);
    LockService.getScriptLock = () => ({ tryLock: () => state.lock, releaseLock: () => {} });
    Logger.log = () => {};
    MailApp.sendEmail = () => { state.mail++; throw new Error('mail disabled in tests'); };

    assert(DB.ReglasHitos.includes('sistema_id') && DB.ReglasProveedor && DB.SolicitudesBajaExterna,
      'esquema aditivo incluye resolución por sistema y un ledger de ticket conjunto');
    assert(bajaProveedorV19ValidarReglas_(state.tables.ReglasProveedor, state.tables.Operaciones, state.tables.PerfilesProceso, state.tables.Sistemas).reglas === 1,
      'configuración por operación acepta el conjunto completo de sistemas reales');
    const extendedSystemsRule = Object.assign({}, state.tables.ReglasProveedor[0], { sistemas_ids_json: JSON.stringify(systemIds.concat('PROKEY-ROUTE')) });
    assert(bajaProveedorV19ValidarReglas_([extendedSystemsRule], state.tables.Operaciones, state.tables.PerfilesProceso, state.tables.Sistemas).reglas === 1,
      'la asociación configurable admite sistemas adicionales explícitos del mismo proveedor sin inferirlos');
    const savedProviderRules = state.tables.ReglasProveedor.slice();
    state.tables.ReglasProveedor.push(
      { regla_proveedor_id: 'RP-PROFILE', alcance_tipo: 'PERFIL', alcance_id: 'PP-SS', proveedor_codigo: 'ARGENTINA_FRANQUICIANTE', aplicable: false, sistemas_ids_json: '[]', activo: true },
      { regla_proveedor_id: 'RP-GENERAL', alcance_tipo: 'GENERAL', alcance_id: '', proveedor_codigo: 'ARGENTINA_FRANQUICIANTE', aplicable: true, sistemas_ids_json: JSON.stringify(systemIds), activo: true }
    );
    assert(bajaProveedorV19ResolverConfiguracion_({ fixture: true }, state.tables.Movimientos[0]).scope === 'OPERACION', 'la regla de OPERACION prevalece sobre PERFIL y GENERAL');
    state.tables.ReglasProveedor = state.tables.ReglasProveedor.filter(rule => rule.regla_proveedor_id !== 'RP-SS');
    assert(bajaProveedorV19ResolverConfiguracion_({ fixture: true }, state.tables.Movimientos[0]).scope === 'PERFIL' && !bajaProveedorV19ResolverConfiguracion_({ fixture: true }, state.tables.Movimientos[0]).applies,
      'PERFIL puede declarar que el proveedor no aplica, antes de GENERAL');
    state.tables.ReglasProveedor = state.tables.ReglasProveedor.filter(rule => rule.regla_proveedor_id !== 'RP-PROFILE');
    assert(bajaProveedorV19ResolverConfiguracion_({ fixture: true }, state.tables.Movimientos[0]).scope === 'GENERAL', 'GENERAL se utiliza cuando no existen excepciones más específicas');
    state.tables.ReglasProveedor = savedProviderRules;
    let partialRule = '';
    try { bajaProveedorV19ValidarReglas_([Object.assign({}, state.tables.ReglasProveedor[0], { sistemas_ids_json: '["CORREO"]' })], state.tables.Operaciones, state.tables.PerfilesProceso, state.tables.Sistemas); } catch (error) { partialRule = error.message; }
    assert(partialRule.includes('indivisible'), 'configuración rechaza un conjunto parcial del proveedor');
    let missingRule = '';
    try { bajaProveedorV19ValidarReglas_([], state.tables.Operaciones, state.tables.PerfilesProceso, state.tables.Sistemas); } catch (error) { missingRule = error.message; }
    assert(!missingRule, 'la ausencia de defaults no se convierte en una configuración implícita');
    let duplicateRule = '';
    try { bajaProveedorV19ValidarReglas_([state.tables.ReglasProveedor[0], Object.assign({}, state.tables.ReglasProveedor[0], { regla_proveedor_id: 'RP-DUP' })], state.tables.Operaciones, state.tables.PerfilesProceso, state.tables.Sistemas); } catch (error) { duplicateRule = error.message; }
    assert(duplicateRule.includes('duplicadas'), 'dos reglas para el mismo alcance se rechazan');

    const lockBefore = state.writes;
    let disabled = '';
    state.flag = false;
    try { bajaProveedorV19CrearBorrador_('OFF-A'); } catch (error) { disabled = error.message; }
    assert(disabled.includes('no está habilitada') && state.writes === lockBefore, 'flag NO bloquea mutaciones sin escribir');
    state.flag = true;
    state.lock = false;
    let concurrent = '';
    try { bajaProveedorV19CrearBorrador_('OFF-A'); } catch (error) { concurrent = error.message; }
    assert(concurrent.includes('procesando otra operación') && state.tables.SolicitudesBajaExterna.length === 0, 'el lock impide concurrencia sin crear solicitudes');
    state.lock = true;

    state.tables.ContinuidadAccesos.push({ movimiento_baja_id: 'OFF-A', acceso_id: 'ACC-0', estado_continuidad: 'SOLICITADA' });
    const draft = bajaProveedorV19CrearBorrador_('OFF-A');
    assert(draft.conflictos_continuidad === 1 && state.tables.SolicitudesBajaExterna.length === 1 && JSON.parse(state.tables.SolicitudesBajaExterna[0].sistemas_ids_json).length === 5,
      'el borrador sigue siendo un ticket conjunto y reporta conflicto sin simular una solicitud parcial');
    const updated = bajaProveedorV19ActualizarBorrador_('OFF-A', { decision_redireccion: 'SI', destinatario_email: 'manager@example.test', observaciones_redireccion: 'Continuidad temporal' });
    assert(updated.cambios === 1 && state.tables.SolicitudesBajaExterna[0].estado_redireccion === 'PENDIENTE', 'redireccionamiento se define por ticket y exige destinatario autorizado');
    let conflict = '';
    try { bajaProveedorV19RegistrarEnviado_('OFF-A', 'AR-123'); } catch (error) { conflict = error.message; }
    assert(conflict.includes('conservación solicitada') && state.tables.SolicitudesBajaExterna[0].estado_ticket === 'PREPARACION', 'conflicto de conservación impide registrar el ticket como enviado');
    state.tables.ContinuidadAccesos = [];
    let missingRecipient = '';
    try { bajaProveedorV19ActualizarBorrador_('OFF-A', { decision_redireccion: 'SI', destinatario_email: '' }); } catch (error) { missingRecipient = error.message; }
    assert(missingRecipient.includes('destinatario'), 'destinatario vacío se rechaza');
    let outOfScopeRecipient = '';
    try { bajaProveedorV19ActualizarBorrador_('OFF-A', { decision_redireccion: 'SI', destinatario_email: 'outside@example.test' }); } catch (error) { outOfScopeRecipient = error.message; }
    assert(outOfScopeRecipient.includes('alcance'), 'destinatario autorizado en otra operación no se admite');

    state.auditFailOnce = true;
    let partialAudit = '';
    try { bajaProveedorV19RegistrarEnviado_('OFF-A', 'AR-123'); } catch (error) { partialAudit = error.message; }
    assert(partialAudit.includes('auditoría requiere recuperación') && state.tables.SolicitudesBajaExterna[0].estado_ticket === 'ENVIADA', 'falla de auditoría informa que el ticket ya quedó persistido');
    const auditsAfterPartial = state.tables.Auditoria.length;
    const retry = bajaProveedorV19RegistrarEnviado_('OFF-A', 'AR-123');
    assert(retry.cambios === 0 && retry.estado_ticket === 'ENVIADA' && state.tables.Auditoria.length === auditsAfterPartial + 1,
      'reintento recupera auditoría idempotentemente y no duplica ticket');
    const ticketId = state.tables.SolicitudesBajaExterna[0].solicitud_id;
    assert(bajaProveedorV19CrearBorrador_('OFF-A').cambios === 0 && state.tables.SolicitudesBajaExterna.length === 1 && state.tables.SolicitudesBajaExterna[0].solicitud_id === ticketId,
      'crear/reintentar mantiene una sola cabecera por movimiento');
    const readsBefore = state.writes;
    assert(bajaProveedorV19Leer_({ fixture: true }, 'OFF-A').riesgos_accesos_no_asegurados.length === 5 && state.writes === readsBefore,
      'lectura devuelve snapshot de riesgos sin convertirlo en estado de aseguramiento');

    state.actor = 'it@example.test';
    const redirect = bajaProveedorV19ConfirmarRedireccion_('OFF-A');
    assert(redirect.estado_redireccion === 'CONFIRMADA' && state.tables.SolicitudesBajaExterna[0].estado_baja_externa === 'PENDIENTE',
      'confirmar redireccionamiento no confirma la baja externa');
    const external = bajaProveedorV19ConfirmarBaja_('OFF-A');
    assert(external.estado_baja_externa === 'CONFIRMADA' && external.estado_redireccion === 'CONFIRMADA', 'baja y redireccionamiento mantienen confirmaciones separadas');
    const auditCount = state.tables.Auditoria.length;
    assert(bajaProveedorV19ConfirmarBaja_('OFF-A').cambios === 0 && state.tables.Auditoria.length === auditCount, 'reintento de confirmación es idempotente');
    state.actor = 'rrhh@example.test';
    const confirmedRecipient = state.tables.SolicitudesBajaExterna[0].destinatario_email;
    let confirmedRedirectCorrection = '';
    try { bajaProveedorV19CorregirTicket_('OFF-A', { observaciones_redireccion: 'Cambio de destino', destinatario_email: 'rrhh@example.test', motivo: 'Intento de cambiar luego de confirmar' }); } catch (error) { confirmedRedirectCorrection = error.message; }
    assert(confirmedRedirectCorrection.includes('ya fue confirmado') && state.tables.SolicitudesBajaExterna[0].destinatario_email === confirmedRecipient,
      'no se puede cambiar el destinatario dejando vigente una confirmación de redireccionamiento previa');

    state.actor = 'rrhh@example.test';
    const secondDraft = bajaProveedorV19CrearBorrador_('OFF-B');
    assert(secondDraft.cambios === 1, 'segundo movimiento mantiene su ticket independiente');
    bajaProveedorV19ActualizarBorrador_('OFF-B', { decision_redireccion: 'NO' });
    const noRedirect = bajaProveedorV19RegistrarEnviado_('OFF-B', 'AR-456');
    const ticketB = state.tables.SolicitudesBajaExterna.find(row => row.movimiento_id === 'OFF-B');
    assert(noRedirect.estado_ticket === 'ENVIADA' && ticketB.estado_redireccion === 'NO_APLICA' && !ticketB.destinatario_email,
      'decisión NO genera baja conjunta sin destinatario y redireccionamiento NO_APLICA');
    state.actor = 'it@example.test';
    let notApplicable = '';
    try { bajaProveedorV19ConfirmarRedireccion_('OFF-B'); } catch (error) { notApplicable = error.message; }
    assert(notApplicable.includes('NO_APLICA'), 'redireccionamiento no solicitado no puede confirmarse');
    state.actor = 'rrhh@example.test';
    const incident = bajaProveedorV19RegistrarSeguimiento_('OFF-B', 'El proveedor solicita aclaración', true);
    assert(incident.estado_ticket === 'INCIDENCIA' && state.tables.SolicitudesBajaExterna.find(row => row.movimiento_id === 'OFF-B').incidencia_actual,
      'incidencia queda documentada en el ticket único');
    assert(bajaProveedorV19RegistrarSeguimiento_('OFF-B', 'Respuesta enviada manualmente', false).estado_ticket === 'EN_SEGUIMIENTO',
      'seguimiento puede continuar después de documentar una incidencia');
    bajaProveedorV19CorregirTicket_('OFF-B', { referencia_externa: 'AR-457', motivo: 'Corrección confirmada en el portal del proveedor' });
    assert(state.tables.SolicitudesBajaExterna.find(row => row.movimiento_id === 'OFF-B').referencia_externa === 'AR-457',
      'corrección posterior al envío actualiza la referencia con motivo auditado');
    let duplicateCorrection = '';
    try { bajaProveedorV19CorregirTicket_('OFF-B', { referencia_externa: 'AR-123', motivo: 'Referencia duplicada' }); } catch (error) { duplicateCorrection = error.message; }
    assert(duplicateCorrection.includes('ya está asociada'), 'corrección de referencia duplicada se rechaza');

    state.actor = 'outside@example.test';
    let outOfScope = '';
    try { bajaProveedorV19CrearBorrador_('OFF-A'); } catch (error) { outOfScope = error.message; }
    assert(outOfScope.includes('acceso'), 'usuario fuera de alcance no puede leer ni mutar por movimiento');
    state.actor = 'it@example.test';
    let wrongRole = '';
    try { bajaProveedorV19CrearBorrador_('OFF-B'); } catch (error) { wrongRole = error.message; }
    assert(wrongRole.includes('permisos'), 'rol IT no hereda la responsabilidad RRHH para preparar');
    state.actor = 'rrhh@example.test';
    let terminal = '';
    try { bajaProveedorV19CrearBorrador_('OFF-X'); } catch (error) { terminal = error.message; }
    assert(terminal.includes('cerrado'), 'movimiento terminal no admite nuevas actuaciones');
    state.actor = 'rrhh@example.test';
    let duplicateRef = '';
    try { bajaProveedorV19ValidarReferencia_({ fixture: true }, 'AR-123', 'OTHER'); } catch (error) { duplicateRef = error.message; }
    assert(duplicateRef.includes('ya está asociada'), 'referencia externa duplicada se rechaza');

    const unchanged = JSON.stringify({ movements: state.tables.Movimientos, accesses: state.tables.Accesos });
    assert(unchanged === base, 'no se alteran movimientos ni accesos de origen');
    assert(state.tables.SolicitudesBajaExterna.length === 2 && new Set(state.tables.SolicitudesBajaExterna.map(row => row.movimiento_id)).size === 2,
      'persistencia mantiene una sola solicitud por movimiento y no crea tickets por sistema');
    const beforeDiagnostic = JSON.stringify({ tickets: state.tables.SolicitudesBajaExterna, audit: state.tables.Auditoria });
    const diagnostic = diagnosticarBajasProveedorV19();
    assert(diagnostic.solo_lectura === true && diagnostic.tickets === 2 && diagnostic.errores.includes('SV-SA: Falta configurar expresamente la aplicabilidad del procedimiento Argentina/franquiciante para SV-SA.'),
      'diagnóstico administrativo informa configuración faltante sin inventar aplicabilidad: ' + JSON.stringify(diagnostic));
    assert(JSON.stringify({ tickets: state.tables.SolicitudesBajaExterna, audit: state.tables.Auditoria }) === beforeDiagnostic,
      'diagnóstico de configuración y tickets es estrictamente de solo lectura');
    assert(state.mail === 0, 'no se ejecutan servicios externos ni correo');
    return { ok: true, tickets: state.tables.SolicitudesBajaExterna.length, auditRows: state.tables.Auditoria.length };
  } finally {
    names.forEach(name => { globalThis[name] = saved[name]; });
    LockService.getScriptLock = oldLock;
    Logger.log = oldLogger;
    MailApp.sendEmail = oldMail;
  }
}
