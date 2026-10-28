function pruebaJefaturasV19Pura() {
  const assert = (condition, message) => { if (!condition) throw new Error('Jefaturas V1.9: ' + message); };
  const names = ['ctxCrearV18_', 'ctxLeerTablaV18_', 'ctxPorIndiceV18_', 'ctxFilasPorIndiceV18_', 'ctxCabecerasV18_', 'ctxEscribirRangoV18_', 'ctxInsertarFilasV18_',
    'authPerfilContextoV18_', 'authTienePermisoContextoV18_', 'authConstruirPerfilContextoV18_', 'authExigirAdminGlobal_', 'movEstadoTerminalV18_', 'continuidadV19Guardar_',
    'continuidadV19RecuperarAuditoriasPendientes_', 'dbNuevoId_', 'jefaturaV19AsignarActual_', 'jefaturaV19ConfirmarReasignacion_', 'jefaturaV19PrevisualizarReasignacion_',
    'jefaturaV19CapturarSnapshotMovimiento_', 'jefaturaV19DiscrepanciaMovimiento_', 'jefaturaV19MovimientosConIdentidadPendienteF2H_', 'diagnosticarIdentidadesJefesContinuidadV19', 'jefaturaV19ExigirAutorizador_', 'jefaturaV19RecuperarAuditoriaMovimiento_', 'diagnosticarJefaturasV19',
    'procedimientosV19FlagActivo_', 'procedimientosV19ValidarInstaladorPreflight_', 'jefaturaV19DatosAdministracion_', 'jefaturaV19PrevisualizarAsignacionActual_',
    'jefaturaV19PrevisualizarVinculacionInicial_', 'jefaturaV19ConfirmarVinculacionInicial_', 'jefaturaV19RecuperarAuditoriaVinculacion_'];
  const saved = Object.fromEntries(names.map(name => [name, globalThis[name]]));
  const oldLock = LockService.getScriptLock;
  const oldLog = Logger.log;
  const state = {
    actor: 'rrhh@demo.invalid', lock: true, flag: false, id: 0, failMovementWrite: false, failAuditInsert: false,
    tables: {
      Usuarios: [
        { email: 'rrhh@demo.invalid', usuario_id: 'U-HR', activo: true, nombre: 'RRHH' },
        { email: 'jefe1@demo.invalid', usuario_id: 'U-M1', activo: true, nombre: 'Jefe 1' },
        { email: 'jefe2@demo.invalid', usuario_id: 'U-M2', activo: true, nombre: 'Jefe 2' },
        { email: 'gerente@demo.invalid', usuario_id: 'U-M3', activo: true, nombre: 'Gerente' },
        { email: 'coordinador@demo.invalid', usuario_id: 'U-COORD', activo: true, nombre: 'Coordinador' },
        { email: 'inactivo@demo.invalid', usuario_id: 'U-X', activo: false, nombre: 'Inactivo' },
        { email: 'sin-permiso@demo.invalid', usuario_id: 'U-NONE', activo: true, nombre: 'Sin permiso' }
      ],
      Permisos: [
        { email: 'rrhh@demo.invalid', rol: 'RRHH', operacion_id: 'SV-SS' },
        { email: 'jefe1@demo.invalid', rol: 'GERENCIA', operacion_id: 'SV-SS' },
        { email: 'jefe2@demo.invalid', rol: 'GERENCIA', operacion_id: 'SV-SS' },
        { email: 'gerente@demo.invalid', rol: 'GERENCIA', operacion_id: 'SV-SA' },
        { email: 'coordinador@demo.invalid', rol: 'IT', operacion_id: 'SV-SS' },
        { email: 'inactivo@demo.invalid', rol: 'GERENCIA', operacion_id: 'SV-SS' }
      ],
      Operaciones: [{ operacion_id: 'SV-SS', activa: true }, { operacion_id: 'SV-SA', activa: true }],
      Personas: [{ persona_id: 'P-1', nombre_completo: 'Persona prueba', jefe_inmediato_usuario_id: 'U-M1' },
        { persona_id: 'P-OLD', nombre_completo: 'Histórica', jefe_inmediato_usuario_id: '' }],
      Movimientos: [{ movimiento_id: 'OFF-1', codigo: 'OFF-2026-0001', persona_id: 'P-1', operacion_id: 'SV-SS', tipo: 'OFFBOARDING', estado: 'EN_BAJA', registrado_at: new Date('2026-10-01T10:00:00Z'),
        jefe_inmediato_usuario_id_snapshot: 'U-M1', jefe_inmediato_email_snapshot: 'jefe1@demo.invalid', jefatura_verificacion_estado: 'VERIFICADA',
        jefatura_autorizador_actual_usuario_id: 'U-M1', jefatura_ultima_auditoria_id: '', jefatura_ultima_auditoria_anterior_json: '', jefatura_ultima_auditoria_nuevo_json: '' },
        { movimiento_id: 'OLD-1', codigo: 'ONB-2024-0001', persona_id: 'P-OLD', operacion_id: 'SV-SS', tipo: 'ONBOARDING', estado: 'ACTIVO', registrado_at: new Date('2024-01-01T10:00:00Z'), jefatura_email: 'jefe-antiguo@demo.invalid', jefatura_verificacion_estado: 'PENDIENTE_VINCULACION' },
        { movimiento_id: 'OLD-VERIFY', codigo: 'ONB-2024-0002', persona_id: 'P-OLD', operacion_id: 'SV-SS', tipo: 'ONBOARDING', estado: 'ACTIVO', registrado_at: new Date('2024-01-02T10:00:00Z'), jefatura_email: 'jefe-antiguo@demo.invalid', jefe_inmediato_usuario_id_snapshot: 'U-M1', jefe_inmediato_email_snapshot: '', jefatura_verificacion_estado: 'PENDIENTE_VERIFICACION', jefatura_autorizador_actual_usuario_id: 'U-M1' },
        { movimiento_id: 'OLD-CLOSED', codigo: 'OFF-2023-0001', persona_id: 'P-OLD', operacion_id: 'SV-SS', tipo: 'OFFBOARDING', estado: 'COMPLETADO', registrado_at: new Date('2023-01-01T10:00:00Z'), jefatura_email: 'jefe-cierre@demo.invalid', jefatura_verificacion_estado: 'PENDIENTE_VINCULACION' }],
      ContinuidadAccesos: [
        { continuidad_id: 'C-PENDING', movimiento_baja_id: 'OFF-1', acceso_id: 'A-1', rol_aprobador: 'JEFE_INMEDIATO', estado_autorizacion: 'PENDIENTE', aprobador_esperado_usuario_id: 'U-M1', aprobador_esperado_email: 'jefe1@demo.invalid' },
        { continuidad_id: 'C-APPROVED', movimiento_baja_id: 'OFF-1', acceso_id: 'A-2', rol_aprobador: 'JEFE_INMEDIATO', estado_autorizacion: 'AUTORIZADA', aprobador_esperado_usuario_id: 'U-M1', aprobador_esperado_email: 'jefe1@demo.invalid', decidida_por: 'jefe1@demo.invalid', decidida_at: new Date('2026-10-02T10:00:00Z') }
      ],
      Auditoria: []
    }
  };
    const ctx = { test: true };
    const allOperations = ['SV-SS', 'SV-SA', 'SV-SM', 'MX-AGS', 'MX-GPE', 'MX-01', 'MX-02'];
    state.tables.Operaciones = allOperations.map(operacion_id => ({ operacion_id, activa: true }));
    allOperations.forEach(operacion_id => {
      state.tables.Permisos.push({ email: 'rrhh@demo.invalid', rol: 'RRHH', operacion_id });
      state.tables.Permisos.push({ email: 'jefe1@demo.invalid', rol: 'GERENCIA', operacion_id });
      state.tables.Permisos.push({ email: 'jefe2@demo.invalid', rol: 'GERENCIA', operacion_id });
    });
  const profileFor = email => {
    const user = state.tables.Usuarios.find(row => row.email === email && row.activo === true);
    if (!user) throw new Error('usuario inactivo o inexistente');
    const permissions = state.tables.Permisos.filter(row => row.email === email);
    if (!permissions.length) throw new Error('sin permisos');
    return { email, usuario_id: user.usuario_id, roles: permissions.map(row => row.rol), permisos: permissions.map(row => ({ rol: row.rol, operacion_id: row.operacion_id })) };
  };
  try {
    ctxCrearV18_ = () => ctx;
    ctxLeerTablaV18_ = (_ctx, table) => state.tables[table] || [];
    ctxPorIndiceV18_ = (_ctx, table, key, value) => (state.tables[table] || []).find(row => String(row[key] || '') === String(value || '')) || null;
    ctxFilasPorIndiceV18_ = (_ctx, table, key, value) => (state.tables[table] || []).map((data, index) => ({ data, rowNumber: index + 2 })).filter(record => String(record.data[key] || '') === String(value || ''));
    ctxCabecerasV18_ = (_ctx, table) => DB[table];
    ctxEscribirRangoV18_ = (_ctx, table, rowNumber, _col, values) => {
      if (table === 'Movimientos' && state.failMovementWrite) { state.failMovementWrite = false; throw new Error('simulated movement write failure'); }
      const target = state.tables[table][rowNumber - 2];
      DB[table].forEach((header, index) => { target[header] = values[0][index]; });
    };
    ctxInsertarFilasV18_ = (_ctx, table, rows) => {
      if (table === 'Auditoria' && state.failAuditInsert) { state.failAuditInsert = false; throw new Error('simulated audit insert failure'); }
      state.tables[table].push(...rows.map(row => Object.assign({}, row)));
    };
    authPerfilContextoV18_ = () => profileFor(state.actor);
    authConstruirPerfilContextoV18_ = (_ctx, email) => profileFor(email);
    const authenticatedManagerProfile = saved.authConstruirPerfilContextoV18_(ctx, 'jefe1@demo.invalid');
    assert(authenticatedManagerProfile.usuario_id === 'U-M1', 'el perfil backend expone la identidad estable del usuario autenticado');
    authTienePermisoContextoV18_ = (profile, role, operation) => profile.permisos.some(permission =>
      (permission.rol === role || (permission.rol === 'ADMIN' && permission.operacion_id === '*')) && (permission.operacion_id === '*' || permission.operacion_id === operation));
    authExigirAdminGlobal_ = () => { if (state.actor !== 'admin@demo.invalid') throw new Error('ADMIN global requerido'); return { email: state.actor }; };
    movEstadoTerminalV18_ = status => ['COMPLETADO', 'CANCELADO'].includes(status);
    continuidadV19RecuperarAuditoriasPendientes_ = () => 0;
    procedimientosV19FlagActivo_ = () => state.flag;
    procedimientosV19ValidarInstaladorPreflight_ = () => {};
    continuidadV19Guardar_ = (_ctx, profile, now, changes) => {
      let changed = 0;
      changes.forEach(change => {
        const target = state.tables.ContinuidadAccesos.find(row => row.continuidad_id === change.record.data.continuidad_id);
        if (target.aprobador_esperado_usuario_id === change.next.aprobador_esperado_usuario_id) return;
        Object.assign(target, change.next);
        state.tables.Auditoria.push({ evento_id: 'AUD-' + (++state.id), fecha_hora: now, usuario: profile.email, entidad: 'CONTINUIDAD_ACCESO', entidad_id: target.continuidad_id, accion: change.action, motivo: change.auditReason });
        changed++;
      });
      return { cambios: changed };
    };
    dbNuevoId_ = () => 'AUD-' + (++state.id);
    LockService.getScriptLock = () => ({ tryLock: () => state.lock, releaseLock: () => {} });
    Logger.log = () => {};

    let rejected = false;
    state.actor = 'jefe2@demo.invalid';
    try { jefaturaV19AsignarActual_('P-1', 'U-M2', 'cambio autorizado'); } catch (error) { rejected = /RR\. HH\.|ADMIN/.test(error.message); }
    assert(rejected && state.tables.Personas[0].jefe_inmediato_usuario_id === 'U-M1', 'usuario sin RRHH/ADMIN no cambia jefatura');

    state.actor = 'rrhh@demo.invalid';
    allOperations.forEach(operationId => {
      jefaturaV19ExigirGestion_(profileFor(state.actor), ctx, operationId);
      assert(jefaturaV19ValidarJefe_(ctx, 'U-M1', operationId).usuario_id === 'U-M1', 'identidad de jefe validada dentro del alcance ' + operationId);
    });
    const assigned = jefaturaV19AsignarActual_('P-1', 'U-M2', 'cambio autorizado');
    assert(assigned.cambios === 1 && state.tables.Personas[0].jefe_inmediato_usuario_id === 'U-M2' && state.tables.Auditoria.some(row => row.entidad === 'JEFATURA_PERSONA'), 'RRHH con alcance cambia jefatura y deja auditoría');
    assert(jefaturaV19MovimientosAfectados_(ctx, 'P-1').length === 1, 'cambio de jefatura marca movimiento abierto para revisión');
    const personAuditCount = state.tables.Auditoria.filter(row => row.entidad === 'JEFATURA_PERSONA').length;
    assert(jefaturaV19AsignarActual_('P-1', 'U-M2', 'reintento')?.cambios === 0 && state.tables.Auditoria.filter(row => row.entidad === 'JEFATURA_PERSONA').length === personAuditCount, 'reintento de asignación idéntica es idempotente');

    rejected = false;
    try { jefaturaV19ValidarJefe_(ctx, 'U-M3', 'SV-SS'); } catch (_) { rejected = true; }
    assert(rejected, 'jefe sin alcance de operación no se acepta aunque tenga rol GERENCIA en otra operación');
    rejected = false;
    try { jefaturaV19ValidarJefe_(ctx, 'U-X', 'SV-SS'); } catch (_) { rejected = true; }
    assert(rejected, 'usuario inactivo no se acepta como jefe verificable');
    rejected = false;
    try { jefaturaV19ValidarJefe_(ctx, 'U-NONE', 'SV-SS'); } catch (_) { rejected = true; }
    assert(rejected, 'jefe sin permisos de aplicación o alcance de operación no se acepta');
    rejected = false;
    try { jefaturaV19UsuarioPorEmail_(ctx, 'missing@demo.invalid'); } catch (_) { rejected = true; }
    assert(rejected, 'identidad inexistente se rechaza sin crear usuario');

    const existingPersonWithoutManager = { persona_id: 'P-OLD', jefe_inmediato_usuario_id: '' };
    const legacySnapshot = jefaturaV19CapturarSnapshotMovimiento_(ctx, existingPersonWithoutManager, 'SV-SS', 'jefe1@demo.invalid', new Date(), 'rrhh@demo.invalid', false);
    assert(legacySnapshot.jefatura_verificacion_estado === 'PENDIENTE_VINCULACION' && !legacySnapshot.jefe_inmediato_usuario_id_snapshot && !existingPersonWithoutManager.jefe_inmediato_usuario_id,
      'un jefatura_email legacy no se convierte en autoridad nominativa para una persona existente');
    const inactiveManagerPerson = { persona_id: 'P-INACTIVE', jefe_inmediato_usuario_id: 'U-X' };
    const inactiveManagerSnapshot = jefaturaV19CapturarSnapshotMovimiento_(ctx, inactiveManagerPerson, 'SV-SS', 'jefe1@demo.invalid', new Date(), 'rrhh@demo.invalid', false);
    assert(inactiveManagerSnapshot.jefatura_verificacion_estado === 'PENDIENTE_VERIFICACION' && inactiveManagerSnapshot.jefe_inmediato_usuario_id_snapshot === 'U-X',
      'jefatura existente inactiva queda pendiente de verificación sin impedir crear el movimiento ni autorizar aprobaciones');
    const newPerson = { persona_id: 'P-NEW' };
    const newSnapshot = jefaturaV19CapturarSnapshotMovimiento_(ctx, newPerson, 'SV-SS', 'jefe1@demo.invalid', new Date(), 'rrhh@demo.invalid', true);
    assert(newSnapshot.jefatura_verificacion_estado === 'VERIFICADA' && newPerson.jefe_inmediato_usuario_id === 'U-M1', 'alta nueva captura identidad estable explícitamente validada por RRHH');
    const coordinatorPerson = { persona_id: 'P-COORD' };
    const coordinatorSnapshot = jefaturaV19CapturarSnapshotMovimiento_(ctx, coordinatorPerson, 'SV-SS', 'coordinador@demo.invalid', new Date(), 'rrhh@demo.invalid', true);
    assert(coordinatorSnapshot.jefatura_verificacion_estado === 'VERIFICADA' && coordinatorPerson.jefe_inmediato_usuario_id === 'U-COORD', 'jefatura nominativa no requiere una asignación artificial del rol GERENCIA');
    const unresolvedPerson = { persona_id: 'P-UNRESOLVED' };
    const unresolvedSnapshot = jefaturaV19CapturarSnapshotMovimiento_(ctx, unresolvedPerson, 'SV-SS', 'external-manager@demo.invalid', new Date(), 'rrhh@demo.invalid', true);
    assert(unresolvedSnapshot.jefatura_verificacion_estado === 'PENDIENTE_VINCULACION' && !unresolvedPerson.jefe_inmediato_usuario_id, 'un email legacy no vinculable no bloquea el alta existente y no crea una autoridad nominativa');

    const beforeAdminRead = JSON.stringify(state.tables);
    state.actor = 'rrhh@demo.invalid';
    const adminData = jefaturaV19DatosAdministracion_();
    assert(adminData.solo_lectura && adminData.motor_activo === false && adminData.movimientos.some(row => row.movimiento_id === 'OLD-1' && row.vinculacion_inicial_disponible && row.jefatura_historica_email_informativo === 'jefe-antiguo@demo.invalid'), 'panel administrativo expone movimiento pendiente en alcance y deja el email legacy como pista no verificada');
    const closedAdminRow = adminData.movimientos.find(row => row.movimiento_id === 'OLD-CLOSED');
    assert(closedAdminRow && closedAdminRow.terminal && !closedAdminRow.vinculacion_inicial_disponible && !closedAdminRow.reasignacion_disponible, 'movimiento terminal se informa únicamente para consulta');
    assert(adminData.usuarios_elegibles_por_operacion['SV-SS'].some(row => row.usuario_id === 'U-M1') && JSON.stringify(state.tables) === beforeAdminRead, 'catálogo de identidades elegibles es verificado y la consulta no escribe');
    const linkPreview = jefaturaV19PrevisualizarVinculacionInicial_('OLD-1', 'U-M2');
    assert(linkPreview.solo_lectura && linkPreview.jefatura_historica_email_informativo === 'jefe-antiguo@demo.invalid' && linkPreview.jefe_seleccionado.usuario_id === 'U-M2' && JSON.stringify(state.tables) === beforeAdminRead,
      'previsualización histórica no infiere la identidad desde jefatura_email ni escribe');
    rejected = false;
    try { jefaturaV19PrevisualizarVinculacionInicial_('OLD-1', 'U-M3'); } catch (_) { rejected = true; }
    assert(rejected, 'identidad con GERENCIA pero fuera de alcance no es una opción de autoridad');
    rejected = false;
    try { jefaturaV19PrevisualizarVinculacionInicial_('OLD-VERIFY', 'U-M2'); } catch (_) { rejected = true; }
    assert(rejected, 'verificación pendiente no permite sustituir el ID snapshot con otra identidad');
    rejected = false;
    try { jefaturaV19PrevisualizarVinculacionInicial_('OLD-CLOSED', 'U-M1'); } catch (error) { rejected = /terminales son de solo consulta/.test(error.message); }
    assert(rejected, 'previsualización de mutación terminal se rechaza en backend');
    const verifyPreview = jefaturaV19PrevisualizarVinculacionInicial_('OLD-VERIFY', 'U-M1');
    assert(verifyPreview.accion === 'VERIFICAR_IDENTIDAD_EXISTENTE' && verifyPreview.jefe_seleccionado.usuario_id === 'U-M1', 'snapshot nominativo existente se verifica únicamente contra la identidad exacta');
    const verifyResult = jefaturaV19ConfirmarVinculacionInicial_('OLD-VERIFY', 'U-M1', 'identidad comprobada');
    assert(verifyResult.cambios === 1 && state.tables.Movimientos.find(row => row.movimiento_id === 'OLD-VERIFY').jefatura_verificacion_estado === 'VERIFICADA', 'verificación nominativa registra el estado sin reemplazar el snapshot');
    const beforeUnauthorizedLink = JSON.stringify(state.tables);
    state.actor = 'jefe2@demo.invalid';
    rejected = false;
    try { jefaturaV19ConfirmarVinculacionInicial_('OLD-1', 'U-M2', 'revisión'); } catch (_) { rejected = true; }
    assert(rejected && JSON.stringify(state.tables) === beforeUnauthorizedLink, 'actor sin RRHH/ADMIN no puede vincular snapshots históricos');
    state.actor = 'rrhh@demo.invalid';
    state.failAuditInsert = true;
    rejected = false;
    try { jefaturaV19ConfirmarVinculacionInicial_('OLD-1', 'U-M2', 'evidencia revisada'); } catch (error) { rejected = error.message.includes('auditoría está pendiente'); }
    assert(rejected && state.tables.Movimientos.find(row => row.movimiento_id === 'OLD-1').jefe_inmediato_usuario_id_snapshot === 'U-M2' && state.tables.Movimientos.find(row => row.movimiento_id === 'OLD-1').jefatura_email === 'jefe-antiguo@demo.invalid',
      'si la auditoría falla, la vinculación persiste con marcador recuperable y el dato legacy queda intacto');
    const linkedMovement = state.tables.Movimientos.find(row => row.movimiento_id === 'OLD-1');
    const linkedEventId = linkedMovement.jefatura_ultima_auditoria_id;
    assert(jefaturaV19ConfirmarVinculacionInicial_('OLD-1', 'U-M2', 'reintento')?.cambios === 0 && state.tables.Auditoria.filter(row => row.evento_id === linkedEventId).length === 1,
      'reintento recupera auditoría e idempotencia sin reescribir el movimiento');
    assert(state.tables.Personas.find(row => row.persona_id === 'P-OLD').jefe_inmediato_usuario_id === '' && linkedMovement.estado === 'ACTIVO',
      'vinculación histórica no cambia la jefatura vigente de Persona ni el estado del movimiento');
    const beforeTerminalLink = JSON.stringify(state.tables);
    rejected = false;
    try { jefaturaV19ConfirmarVinculacionInicial_('OLD-CLOSED', 'U-M1', 'vínculo histórico verificado'); } catch (error) { rejected = /terminales son de solo consulta/.test(error.message); }
    assert(rejected && JSON.stringify(state.tables) === beforeTerminalLink, 'endpoint rechaza modificación terminal y preserva íntegramente el snapshot histórico');

    const previewBefore = JSON.stringify(state.tables);
    const preview = jefaturaV19PrevisualizarReasignacion_('OFF-1');
    assert(preview.solo_lectura && preview.discrepancia && preview.autorizaciones_pendientes.length === 1 && preview.listo_para_reasignar, 'previsualización enumera autoridad actual y solo aprobaciones pendientes');
    assert(JSON.stringify(state.tables) === previewBefore, 'previsualización de reasignación no escribe ni audita');
    state.actor = 'jefe2@demo.invalid';
    rejected = false;
    try { jefaturaV19ConfirmarReasignacion_('OFF-1', 'no autorizado'); } catch (error) { rejected = /RR\. HH\.|ADMIN/.test(error.message); }
    assert(rejected && JSON.stringify(state.tables) === previewBefore, 'usuario sin permiso RRHH no reasigna aprobaciones');
    state.actor = 'rrhh@demo.invalid';

    const managerProfile = profileFor('jefe1@demo.invalid');
    rejected = false;
    try { continuidadV19ExigirAutorizador_(ctx, managerProfile, state.tables.Movimientos[0], state.tables.ContinuidadAccesos[0]); } catch (error) { rejected = error.message.includes('difiere'); }
    assert(rejected, 'aprobación queda bloqueada mientras RRHH revisa discrepancia');
    const wrongManager = profileFor('jefe2@demo.invalid');
    rejected = false;
    try { continuidadV19ExigirAutorizador_(ctx, wrongManager, Object.assign({}, state.tables.Movimientos[0], { jefatura_autorizador_actual_usuario_id: 'U-M2' }), Object.assign({}, state.tables.ContinuidadAccesos[0], { aprobador_esperado_usuario_id: 'U-M1' })); } catch (_) { rejected = true; }
    assert(rejected, 'otro usuario con rol GERENCIA no aprueba una solicitud nominativa');
    const personManagerBeforeScopeCase = state.tables.Personas[0].jefe_inmediato_usuario_id;
    state.tables.Personas[0].jefe_inmediato_usuario_id = 'U-M3';
    rejected = false;
    try { continuidadV19ExigirAutorizador_(ctx, profileFor('gerente@demo.invalid'), Object.assign({}, state.tables.Movimientos[0], { jefatura_autorizador_actual_usuario_id: 'U-M3' }), Object.assign({}, state.tables.ContinuidadAccesos[0], { aprobador_esperado_usuario_id: 'U-M3' })); } catch (error) { rejected = error.message.includes('alcance'); }
    state.tables.Personas[0].jefe_inmediato_usuario_id = personManagerBeforeScopeCase;
    assert(rejected, 'una identidad nominativa sin permisos actuales para la operación no puede aprobar');

    const movement = state.tables.Movimientos[0];
    const continuity = state.tables.ContinuidadAccesos;
    const approvedBefore = Object.assign({}, continuity.find(row => row.continuidad_id === 'C-APPROVED'));
    const oldMovementWrite = ctxEscribirRangoV18_;
    state.failMovementWrite = true;
    rejected = false;
    try { jefaturaV19ConfirmarReasignacion_('OFF-1', 'reasignación confirmada por RRHH'); } catch (_) { rejected = true; }
    assert(rejected && continuity[0].aprobador_esperado_usuario_id === 'U-M2' && movement.jefatura_autorizador_actual_usuario_id === 'U-M1', 'si falla escritura del movimiento las aprobaciones nuevas quedan bloqueadas por discrepancia y el reintento puede continuar');
    const reassigned = jefaturaV19ConfirmarReasignacion_('OFF-1', 'reasignación confirmada por RRHH');
    assert(reassigned.cambios === 1 && movement.jefatura_autorizador_actual_usuario_id === 'U-M2' && movement.jefatura_verificacion_estado === 'REASIGNADA', 'RRHH confirma snapshot nuevo bajo lock');
    assert(continuity[0].aprobador_esperado_usuario_id === 'U-M2' && continuity.find(row => row.continuidad_id === 'C-APPROVED').aprobador_esperado_usuario_id === 'U-M1', 'solo la autorización pendiente se reasigna; la decisión histórica no cambia');
    assert(JSON.stringify(continuity.find(row => row.continuidad_id === 'C-APPROVED')) === JSON.stringify(approvedBefore), 'datos de aprobación ya completada se preservan íntegros');
    const exactApproverResult = continuidadV19ExigirAutorizador_(ctx, profileFor('jefe2@demo.invalid'), movement, continuity[0]);
    assert(exactApproverResult === undefined, 'el jefe actual identificado puede resolver la aprobación nominativa después de reasignación');
    const manager2User = state.tables.Usuarios.find(user => user.usuario_id === 'U-M2');
    const oldManager2Email = manager2User.email;
    const oldExpectedEmail = continuity[0].aprobador_esperado_email;
    manager2User.email = 'jefe2-actualizado@demo.invalid';
    state.tables.Permisos.filter(permission => permission.email === oldManager2Email).forEach(permission => { permission.email = manager2User.email; });
    const emailChangeApproval = continuidadV19ExigirAutorizador_(ctx, profileFor(manager2User.email), movement, continuity[0]);
    continuity[0].aprobador_esperado_email = oldExpectedEmail;
    manager2User.email = oldManager2Email;
    state.tables.Permisos.filter(permission => permission.email === 'jefe2-actualizado@demo.invalid').forEach(permission => { permission.email = oldManager2Email; });
    assert(emailChangeApproval === undefined, 'cambio de correo conserva autoridad cuando usuario_id autenticado coincide');
    state.tables.Personas[0].jefe_inmediato_usuario_id = 'U-M1';
    rejected = false;
    try { continuidadV19ExigirAutorizador_(ctx, profileFor('jefe2@demo.invalid'), Object.assign({}, movement, { jefatura_autorizador_actual_usuario_id: 'U-M1' }), continuity[0]); } catch (error) { rejected = error.message.includes('no coincide'); }
    assert(rejected, 'una discrepancia temporal entre fila de aprobación y autoridad del movimiento bloquea ambos aprobadores');
    state.tables.Personas[0].jefe_inmediato_usuario_id = 'U-M2';
    const auditCount = state.tables.Auditoria.length;
    assert(jefaturaV19ConfirmarReasignacion_('OFF-1', 'reintento')?.cambios === 0 && state.tables.Auditoria.length === auditCount, 'reintento sin discrepancia es idempotente');
    ctxEscribirRangoV18_ = oldMovementWrite;

    state.tables.Personas[0].jefe_inmediato_usuario_id = 'U-M1';
    state.failAuditInsert = true;
    rejected = false;
    try { jefaturaV19ConfirmarReasignacion_('OFF-1', 'reasignación para recuperación'); } catch (_) { rejected = true; }
    assert(rejected && movement.jefatura_ultima_auditoria_id && !state.tables.Auditoria.some(row => row.evento_id === movement.jefatura_ultima_auditoria_id), 'fallo de auditoría deja marcador durable para recuperación');
    const pendingAuditId = movement.jefatura_ultima_auditoria_id;
    const recovered = jefaturaV19ConfirmarReasignacion_('OFF-1', 'reintento de recuperación');
    assert(recovered.cambios === 0 && state.tables.Auditoria.filter(row => row.evento_id === pendingAuditId).length === 1, 'reintento recupera una auditoría faltante sin duplicarla');

    state.tables.Personas[0].jefe_inmediato_usuario_id = 'U-M1';
    const existingTerminal = Object.assign({}, movement, { estado: 'COMPLETADO', jefe_inmediato_usuario_id_snapshot: 'U-M2' });
    assert(!jefaturaV19DiscrepanciaMovimiento_(ctx, existingTerminal).discrepancia, 'movimiento terminal no se modifica ni genera reasignación por jefatura actual');
    const openStatus = movement.estado;
    movement.estado = 'COMPLETADO';
    rejected = false;
    try { jefaturaV19ConfirmarReasignacion_('OFF-1', 'no permitido'); } catch (error) { rejected = error.message.includes('cerrados'); }
    movement.estado = openStatus;
    assert(rejected, 'un intento de reasignación para un movimiento cerrado es rechazado');
    state.lock = false;
    const beforeLock = JSON.stringify(state.tables);
    rejected = false;
    try { jefaturaV19AsignarActual_('P-1', 'U-M2', 'concurrencia'); } catch (_) { rejected = true; }
    assert(rejected && JSON.stringify(state.tables) === beforeLock, 'falta de ScriptLock bloquea cambios concurrentes');

    state.lock = true;
    state.failAuditInsert = true;
    rejected = false;
    try { jefaturaV19AsignarActual_('P-1', 'U-M2', 'recuperar auditoría persona'); } catch (error) { rejected = error.message.includes('auditoría está pendiente'); }
    assert(rejected && state.tables.Personas[0].jefe_inmediato_usuario_id === 'U-M2', 'fallo parcial de auditoría mantiene el cambio con marcador durable');
    const personRecoveryId = state.tables.Personas[0].jefatura_ultima_auditoria_id;
    assert(jefaturaV19AsignarActual_('P-1', 'U-M2', 'reintento')?.cambios === 0 && state.tables.Auditoria.filter(row => row.evento_id === personRecoveryId).length === 1,
      'reintento completa la auditoría de la jefatura sin duplicarla');

    state.actor = 'admin@demo.invalid';
    const beforeDiagnostic = JSON.stringify(state.tables);
    const diagnostic = diagnosticarJefaturasV19();
    assert(diagnostic.solo_lectura && diagnostic.escrituras === 0 && diagnostic.motor_activo === false && JSON.stringify(state.tables) === beforeDiagnostic,
      'diagnóstico autorizado es solo lectura y respeta flag apagado');
    assert(state.tables.ContinuidadAccesos.find(row => row.continuidad_id === 'C-APPROVED').decidida_por === 'jefe1@demo.invalid', 'la auditoría histórica conserva al aprobador original');

    const diagnosticPeople = [
      { persona_id: 'P-DIAG-MISSING', jefe_inmediato_usuario_id: '' },
      { persona_id: 'P-DIAG-INACTIVE', jefe_inmediato_usuario_id: 'U-X' },
      { persona_id: 'P-DIAG-UNKNOWN', jefe_inmediato_usuario_id: 'U-MISSING' },
      { persona_id: 'P-DIAG-SCOPE', jefe_inmediato_usuario_id: 'U-NONE' }
    ];
    state.tables.Personas.push(...diagnosticPeople);
    const diagnosticStates = [
      ['', 'PENDIENTE_VINCULACION'], ['U-X', 'VERIFICADA'], ['U-MISSING', 'VERIFICADA'], ['U-NONE', 'VERIFICADA']
    ];
    state.tables.Personas[0].jefe_inmediato_usuario_id = state.tables.Movimientos[0].jefatura_autorizador_actual_usuario_id;
    diagnosticStates.forEach(([assignedId, verification], index) => state.tables.Movimientos.push({
      movimiento_id: 'OFF-DIAG-' + index, codigo: 'OFF-DIAG-' + index, persona_id: diagnosticPeople[index].persona_id,
      operacion_id: 'SV-SS', tipo: 'OFFBOARDING', estado: 'EN_BAJA',
      jefe_inmediato_usuario_id_snapshot: assignedId, jefatura_autorizador_actual_usuario_id: assignedId,
      jefatura_verificacion_estado: verification
    }));
    const beforeIdentityDiagnostic = JSON.stringify(state.tables);
    const identityDiagnostic = diagnosticarIdentidadesJefesContinuidadV19();
    assert(identityDiagnostic.solo_lectura && identityDiagnostic.escrituras === 0 && identityDiagnostic.movimientos_offboarding_abiertos_examinados === 5 &&
      identityDiagnostic.identidades_jefe_pendientes_segun_resumen_fase2h === 1 && JSON.stringify(state.tables) === beforeIdentityDiagnostic,
      'diagnóstico de identidades coincide con el contador Fase 2H y no escribe');
    assert(identityDiagnostic.autoridades_no_validables === 4 && identityDiagnostic.movimientos_afectados.some(row => row.motivo_tecnico === 'SIN_IDENTIDAD_NOMINATIVA') &&
      identityDiagnostic.movimientos_afectados.some(row => row.motivo_tecnico === 'IDENTIDAD_INACTIVA') &&
      identityDiagnostic.movimientos_afectados.some(row => row.motivo_tecnico === 'IDENTIDAD_INEXISTENTE_O_AMBIGUA') &&
      identityDiagnostic.movimientos_afectados.some(row => row.motivo_tecnico === 'SIN_PERMISO_O_ALCANCE'),
      'diagnóstico distingue falta de identidad, identidad inactiva/inexistente y permisos insuficientes: ' + JSON.stringify(identityDiagnostic));
    state.actor = 'rrhh@demo.invalid';
    let identityDiagnosticRejected = false;
    try { diagnosticarIdentidadesJefesContinuidadV19(); } catch (error) { identityDiagnosticRejected = /ADMIN global/.test(error.message); }
    assert(identityDiagnosticRejected && JSON.stringify(state.tables) === beforeIdentityDiagnostic, 'diagnóstico nominativo exige ADMIN global');
    state.actor = 'admin@demo.invalid';
    state.tables.Personas.splice(state.tables.Personas.length - diagnosticPeople.length, diagnosticPeople.length);
    state.tables.Movimientos.splice(state.tables.Movimientos.length - diagnosticStates.length, diagnosticStates.length);

    // Exercise the additive migration from the installed 1.4.0 Users schema,
    // including a safely retryable partial append before the identifier value.
    const legacyRows = [['email', 'nombre', 'activo'], ['jefe1@demo.invalid', 'Jefe 1', true], ['', '', false]];
    let maxColumns = 4;
    const usersSheet = {
      getName: () => 'Usuarios', getLastRow: () => legacyRows.length, getMaxColumns: () => maxColumns,
      insertColumnsAfter: (_after, count) => { maxColumns += count; legacyRows.forEach(row => { while (row.length < maxColumns) row.push(''); }); },
      getRange: (row, column, rowCount, colCount) => ({
        getValues: () => Array.from({ length: rowCount }, (_, offset) => Array.from({ length: colCount }, (_, colOffset) => (legacyRows[row - 1 + offset] || [])[column - 1 + colOffset] ?? '')),
        setValues: values => values.forEach((line, rowOffset) => line.forEach((value, colOffset) => { legacyRows[row - 1 + rowOffset][column - 1 + colOffset] = value; })),
        setValue: value => { legacyRows[row - 1][column - 1] = value; }
      })
    };
    const migrationSs = { getSheets: () => [usersSheet], getSheetByName: name => name === 'Usuarios' ? usersSheet : null };
    const migrationPlan = verificarDestino_(migrationSs);
    assert(migrationPlan.length === 1 && legacyRows[1][0] === 'jefe1@demo.invalid', 'el preflight de 1.4.0 reconoce solo la extensión aditiva de Usuarios');
    migrationPlan.forEach(migrate => migrate());
    assert(legacyRows[0].join('|') === 'email|nombre|activo|usuario_id' && !!legacyRows[1][3] && !legacyRows[2][3], 'migración añade ID solo al usuario lógico, ignora checkbox FALSE sin identidad y conserva los campos existentes');
    const stableId = legacyRows[1][3];
    const retryPlan = verificarDestino_(migrationSs);
    retryPlan.forEach(migrate => migrate());
    assert(legacyRows[1][3] === stableId, 'reintento conserva el ID generado y no vuelve a escribir identidades');
    const partialRows = [['email', 'nombre', 'activo', 'usuario_id'], ['jefe1@demo.invalid', 'Jefe 1', true, '']];
    const partialSheet = Object.assign({}, usersSheet, {
      getLastRow: () => partialRows.length,
      getRange: (row, column, rowCount, colCount) => ({
        getValues: () => Array.from({ length: rowCount }, (_, offset) => Array.from({ length: colCount }, (_, colOffset) => (partialRows[row - 1 + offset] || [])[column - 1 + colOffset] ?? '')),
        setValues: values => values.forEach((line, rowOffset) => line.forEach((value, colOffset) => { partialRows[row - 1 + rowOffset][column - 1 + colOffset] = value; })),
        setValue: value => { partialRows[row - 1][column - 1] = value; }
      })
    });
    const partialSs = { getSheets: () => [partialSheet], getSheetByName: name => name === 'Usuarios' ? partialSheet : null };
    verificarDestino_(partialSs).forEach(migrate => migrate());
    assert(!!partialRows[1][3] && partialRows[1][0] === 'jefe1@demo.invalid', 'interrupción parcial con columna añadida se recupera sin alterar el usuario');
    [
      ['Personas', DB.Personas.slice(0, 4), ['persona_id', 'nombre_completo', 'correo_corporativo', 'estado_laboral']],
      ['Movimientos', DB.Movimientos.slice(0, DB.Movimientos.indexOf('jefe_inmediato_usuario_id_snapshot')), DB.Movimientos.slice(0, DB.Movimientos.indexOf('jefe_inmediato_usuario_id_snapshot'))],
      ['ContinuidadAccesos', DB.ContinuidadAccesos.slice(0, DB.ContinuidadAccesos.indexOf('aprobador_esperado_usuario_id')), DB.ContinuidadAccesos.slice(0, DB.ContinuidadAccesos.indexOf('aprobador_esperado_usuario_id'))]
    ].forEach(([table, oldHeaders, expectedOld]) => {
      const rows = [oldHeaders.slice(), oldHeaders.map((_header, index) => 'legacy-' + index)];
      let width = oldHeaders.length;
      const sheet = {
        getName: () => table, getLastRow: () => rows.length, getMaxColumns: () => width,
        insertColumnsAfter: (_after, count) => { width += count; rows.forEach(row => { while (row.length < width) row.push(''); }); },
        getRange: (row, column, rowCount, colCount) => ({
          getValues: () => Array.from({ length: rowCount }, (_, offset) => Array.from({ length: colCount }, (_, colOffset) => (rows[row - 1 + offset] || [])[column - 1 + colOffset] ?? '')),
          setValues: values => values.forEach((line, rowOffset) => line.forEach((value, colOffset) => { rows[row - 1 + rowOffset][column - 1 + colOffset] = value; }))
        })
      };
      const ss = { getSheets: () => [sheet], getSheetByName: name => name === table ? sheet : null };
      const beforeData = rows[1].slice();
      const plan = verificarDestino_(ss);
      assert(plan.length === 1, table + ' acepta únicamente el prefijo 1.4.0 reconocido');
      plan.forEach(migrate => migrate());
      assert(rows[0].slice(0, expectedOld.length).join('|') === expectedOld.join('|') && rows[1].slice(0, expectedOld.length).join('|') === beforeData.join('|'), table + ' conserva encabezados y datos históricos al agregar columnas');
      assert(rows[0].join('|') === DB[table].join('|') && rows[1].slice(expectedOld.length).every(value => value === ''), table + ' completa solo las columnas nominativas nuevas sin rellenar historial');
    });
    const duplicateRows = [['email', 'nombre', 'activo'], ['same@demo.invalid', 'A', true], ['SAME@demo.invalid', 'B', true]];
    const duplicateSheet = Object.assign({}, usersSheet, { getLastRow: () => duplicateRows.length,
      getRange: (row, column, rowCount, colCount) => ({ getValues: () => Array.from({ length: rowCount }, (_, offset) => Array.from({ length: colCount }, (_, colOffset) => (duplicateRows[row - 1 + offset] || [])[column - 1 + colOffset] ?? '')) }) });
    let duplicateRejected = false;
    try { verificarDestino_({ getSheets: () => [duplicateSheet], getSheetByName: name => name === 'Usuarios' ? duplicateSheet : null }); } catch (_) { duplicateRejected = true; }
    assert(duplicateRejected && duplicateRows[0].length === 3, 'emails ambiguos bloquean el preflight antes de ampliar el esquema');
    const unknownRows = [['email', 'nombre', 'activo', 'campo_desconocido']];
    const unknownSheet = Object.assign({}, usersSheet, { getLastRow: () => 1, getMaxColumns: () => 4,
      getRange: (row, column, rowCount, colCount) => ({ getValues: () => Array.from({ length: rowCount }, (_, offset) => Array.from({ length: colCount }, (_, colOffset) => (unknownRows[row - 1 + offset] || [])[column - 1 + colOffset] ?? '')) }) });
    let unknownRejected = false;
    try { verificarDestino_({ getSheets: () => [unknownSheet], getSheetByName: name => name === 'Usuarios' ? unknownSheet : null }); } catch (_) { unknownRejected = true; }
    assert(unknownRejected && unknownRows[0].join('|') === 'email|nombre|activo|campo_desconocido', 'schema desconocido se rechaza sin tocar encabezados');
    const dirtyRows = [['persona_id', 'nombre_completo', 'correo_corporativo', 'estado_laboral', '', '', '', '', '', ''], ['P-1', 'Persona', '', 'ACTIVO', 'valor ajeno', '', '', '', '', '']];
    const dirtySheet = {
      getName: () => 'Personas', getLastRow: () => dirtyRows.length, getMaxColumns: () => DB.Personas.length,
      getRange: (row, column, rowCount, colCount) => ({
        getValues: () => Array.from({ length: rowCount }, (_, offset) => Array.from({ length: colCount }, (_, colOffset) => (dirtyRows[row - 1 + offset] || [])[column - 1 + colOffset] ?? ''))
      })
    };
    let dirtyRejected = false;
    try { verificarDestino_({ getSheets: () => [dirtySheet], getSheetByName: name => name === 'Personas' ? dirtySheet : null }); } catch (_) { dirtyRejected = true; }
    assert(dirtyRejected && dirtyRows[0].slice(0, 4).join('|') === 'persona_id|nombre_completo|correo_corporativo|estado_laboral', 'datos en columnas de destino bloquean migración antes de escrituras');
  } finally {
    names.forEach(name => { globalThis[name] = saved[name]; });
    LockService.getScriptLock = oldLock;
    Logger.log = oldLog;
  }
}
