/** Identidades nominativas de jefatura para aprobaciones V1.9. */

const JEFATURAS_V19_ESTADOS_ = Object.freeze(['VERIFICADA', 'PENDIENTE_VINCULACION', 'PENDIENTE_VERIFICACION', 'REASIGNADA']);

function jefaturaV19UsuarioPorId_(ctx, userId) {
  const id = String(userId || '').trim();
  if (!id) return null;
  const matches = ctxLeerTablaV18_(ctx, 'Usuarios').filter(row => String(row.usuario_id || '') === id);
  if (matches.length > 1) throw new Error('usuario_id duplicado; la identidad nominativa es ambigua.');
  return matches[0] || null;
}

function jefaturaV19UsuarioPorEmail_(ctx, email) {
  const normalized = authNormalizarEmail_(String(email || ''));
  const matches = ctxLeerTablaV18_(ctx, 'Usuarios').filter(row => authNormalizarEmail_(String(row.email || '')) === normalized);
  if (matches.length !== 1) throw new Error(matches.length ? 'El email corresponde a identidades duplicadas.' : 'El jefe inmediato no existe como usuario de la aplicación.');
  const user = matches[0];
  if (user.activo !== true || !String(user.usuario_id || '').trim()) throw new Error('El jefe inmediato no tiene una cuenta activa con identidad estable.');
  return user;
}

function jefaturaV19OperacionPersona_(ctx, personId) {
  const movements = ctxLeerTablaV18_(ctx, 'Movimientos').filter(row => String(row.persona_id || '') === String(personId || ''));
  if (!movements.length) throw new Error('No se puede establecer el alcance: la persona no tiene movimientos registrados.');
  const sorted = movements.slice().sort((a, b) => new Date(b.registrado_at || 0).getTime() - new Date(a.registrado_at || 0).getTime());
  const newest = sorted.filter(row => new Date(row.registrado_at || 0).getTime() === new Date(sorted[0].registrado_at || 0).getTime());
  const operations = [...new Set(newest.map(row => String(row.operacion_id || '')).filter(Boolean))];
  if (operations.length !== 1) throw new Error('El alcance de operación de la persona es ambiguo; no se modificará su jefatura.');
  return operations[0];
}

function jefaturaV19ExigirGestion_(profile, ctx, operationId) {
  if (!['RRHH', 'ADMIN'].some(role => authTienePermisoContextoV18_(profile, role, operationId, ctx))) {
    throw new Error('Se requiere RR. HH. o ADMIN con alcance en la operación para gestionar jefaturas.');
  }
}

function jefaturaV19ValidarJefe_(ctx, userId, operationId) {
  const user = jefaturaV19UsuarioPorId_(ctx, userId);
  if (!user || user.activo !== true) throw new Error('El jefe inmediato debe ser un usuario activo con identidad estable.');
  const email = authNormalizarEmail_(String(user.email || ''));
  if (!email || ctxLeerTablaV18_(ctx, 'Usuarios').filter(row => authNormalizarEmail_(String(row.email || '')) === email).length !== 1) {
    throw new Error('El correo del jefe inmediato debe ser único y estar asociado a una sola identidad.');
  }
  const profile = authConstruirPerfilContextoV18_(ctx, user.email);
  if (profile.usuario_id !== String(userId) || !profile.permisos.some(permission => permission.operacion_id === '*' || permission.operacion_id === operationId)) {
    throw new Error('El jefe inmediato no tiene una cuenta habilitada con alcance suficiente en la operación.');
  }
  return user;
}

function jefaturaV19PrevisualizarAsignacionActual_(personId, managerUserId) {
  const ctx = ctxCrearV18_();
  const profile = authPerfilContextoV18_(ctx);
  const matches = ctxFilasPorIndiceV18_(ctx, 'Personas', 'persona_id', String(personId || '').trim());
  if (matches.length !== 1) throw new Error(matches.length ? 'La persona está duplicada.' : 'La persona no existe.');
  const person = matches[0].data;
  const operationId = jefaturaV19OperacionPersona_(ctx, person.persona_id);
  jefaturaV19ExigirGestion_(profile, ctx, operationId);
  const manager = jefaturaV19ValidarJefe_(ctx, managerUserId, operationId);
  const affected = jefaturaV19MovimientosAfectados_(ctx, person.persona_id);
  return { solo_lectura: true, persona_id: person.persona_id, operacion_id: operationId,
    jefe_actual_usuario_id: String(person.jefe_inmediato_usuario_id || ''),
    jefe_propuesto: { usuario_id: manager.usuario_id, nombre: String(manager.nombre || ''), email: authNormalizarEmail_(manager.email) },
    movimientos_abiertos_a_revisar: affected.length, movimientos: affected };
}

/** Lista administrativa de alcance limitado; nunca retorna filas completas de Usuarios o Movimientos. */
function jefaturaV19DatosAdministracion_() {
  const ctx = ctxCrearV18_();
  const profile = authPerfilContextoV18_(ctx);
  const operations = authOperacionesVisiblesContextoV18_(profile, ctx)
    .filter(operation => ['RRHH', 'ADMIN'].some(role => authTienePermisoContextoV18_(profile, role, operation.operacion_id, ctx)));
  const operationIds = new Set(operations.map(item => String(item.operacion_id)));
  const people = ctxLeerTablaV18_(ctx, 'Personas');
  const movements = ctxLeerTablaV18_(ctx, 'Movimientos');
  const users = ctxLeerTablaV18_(ctx, 'Usuarios');
  const audits = ctxLeerTablaV18_(ctx, 'Auditoria');
  const continuity = ctxLeerTablaV18_(ctx, 'ContinuidadAccesos');
  const peopleById = new Map(people.map(person => [String(person.persona_id), person]));
  const movementOperation = movement => String(movement.operacion_id || '');
  const displayUser = id => {
    const user = users.find(row => String(row.usuario_id || '') === String(id || ''));
    return user ? { usuario_id: String(user.usuario_id), nombre: String(user.nombre || ''), email: authNormalizarEmail_(String(user.email || '')) } : null;
  };
  const managersByOperation = Object.create(null);
  operations.forEach(operation => {
    managersByOperation[operation.operacion_id] = users.filter(user => {
      try { jefaturaV19ValidarJefe_(ctx, user.usuario_id, operation.operacion_id); return true; }
      catch (_) { return false; }
    }).map(user => ({ usuario_id: String(user.usuario_id), nombre: String(user.nombre || ''), email: authNormalizarEmail_(String(user.email || '')) }));
  });
  const personRows = [];
  const seenPeople = new Set();
  people.forEach(person => {
    if (seenPeople.has(String(person.persona_id))) return;
    let operationId = '';
    try { operationId = jefaturaV19OperacionPersona_(ctx, person.persona_id); } catch (_) { return; }
    if (!operationIds.has(operationId)) return;
    seenPeople.add(String(person.persona_id));
    const history = jefaturaV19HistorialPersona_(ctx, person.persona_id).map(row => ({ fecha: row.fecha_hora instanceof Date ? row.fecha_hora.toISOString() : String(row.fecha_hora || ''),
      accion: String(row.accion || ''), usuario: String(row.usuario || ''), motivo: String(row.motivo || ''), valor_anterior: String(row.valor_anterior || ''), valor_nuevo: String(row.valor_nuevo || '') }));
    let managerState = person.jefe_inmediato_usuario_id ? 'REFERENCIA_NO_VERIFICADA' : 'SIN_JEFATURA';
    if (person.jefe_inmediato_usuario_id) {
      try { jefaturaV19ValidarJefe_(ctx, person.jefe_inmediato_usuario_id, operationId); managerState = 'VERIFICADA'; } catch (_) {}
    }
    personRows.push({ persona_id: String(person.persona_id), nombre: String(person.nombre_completo || ''), operacion_id: operationId,
      jefe_actual: displayUser(person.jefe_inmediato_usuario_id), estado: managerState,
      puede_editar: true, historial: history });
  });
  const movementRows = movements.filter(movement => operationIds.has(movementOperation(movement))).map(movement => {
    const person = peopleById.get(String(movement.persona_id));
    const discrepancy = jefaturaV19DiscrepanciaMovimiento_(ctx, movement);
    const pending = continuity.filter(row => String(row.movimiento_baja_id) === String(movement.movimiento_id) && row.rol_aprobador === 'JEFE_INMEDIATO' && row.estado_autorizacion === 'PENDIENTE');
    const verificationPending = String(movement.jefatura_verificacion_estado || '') === 'PENDIENTE_VERIFICACION';
    const verificationStatus = String(movement.jefatura_verificacion_estado || 'PENDIENTE_VINCULACION');
    const missingSnapshot = !String(movement.jefe_inmediato_usuario_id_snapshot || '') && String(movement.jefatura_verificacion_estado || 'PENDIENTE_VINCULACION') === 'PENDIENTE_VINCULACION';
    const hasSnapshot = !!String(movement.jefe_inmediato_usuario_id_snapshot || '');
    const inconsistentSnapshot = hasSnapshot && (!JEFATURAS_V19_ESTADOS_.includes(verificationStatus) || verificationStatus === 'PENDIENTE_VINCULACION');
    const relevant = missingSnapshot || verificationPending || inconsistentSnapshot || discrepancy.discrepancia;
    if (!relevant) return null;
    if (!operations.some(operation => operation.operacion_id === movementOperation(movement))) return null;
    return { movimiento_id: String(movement.movimiento_id), codigo: String(movement.codigo || ''), persona_id: String(movement.persona_id || ''),
      persona: String(person && person.nombre_completo || ''), operacion_id: movementOperation(movement), estado: String(movement.estado || ''), terminal: discrepancy.terminal,
      estado_jefatura: verificationStatus, jefatura_estado_inconsistente: inconsistentSnapshot, jefatura_historica_email_informativo: String(movement.jefatura_email || ''),
      snapshot_jefe: displayUser(movement.jefe_inmediato_usuario_id_snapshot), jefe_actual: displayUser(discrepancy.personaJefeUsuarioId),
      discrepancia: discrepancy.discrepancia, vinculacion_inicial_disponible: !discrepancy.terminal && (missingSnapshot || verificationPending), verificacion_pendiente: verificationPending,
      reasignacion_disponible: !discrepancy.terminal && discrepancy.discrepancia && !!discrepancy.personaJefeUsuarioId,
      autorizaciones_pendientes: pending.length, historial: audits.filter(row => row.entidad === 'MOVIMIENTO' && String(row.entidad_id) === String(movement.movimiento_id) && /JEFATURA/.test(String(row.accion || '')))
        .map(row => ({ fecha: row.fecha_hora instanceof Date ? row.fecha_hora.toISOString() : String(row.fecha_hora || ''), accion: String(row.accion || ''), usuario: String(row.usuario || ''), motivo: String(row.motivo || '') })) };
  }).filter(Boolean);
  return { solo_lectura: true, motor_activo: procedimientosV19FlagActivo_(ctx), operaciones: operations, personas: personRows, movimientos: movementRows, usuarios_elegibles_por_operacion: managersByOperation };
}

function jefaturaV19PrevisualizarVinculacionInicial_(movementId, managerUserId) {
  const ctx = ctxCrearV18_();
  const profile = authPerfilContextoV18_(ctx);
  const matches = ctxFilasPorIndiceV18_(ctx, 'Movimientos', 'movimiento_id', String(movementId || '').trim());
  if (matches.length !== 1) throw new Error(matches.length ? 'El movimiento está duplicado.' : 'El movimiento no existe.');
  const movement = matches[0].data;
  jefaturaV19ExigirGestion_(profile, ctx, movement.operacion_id);
  if (movEstadoTerminalV18_(movement.estado)) throw new Error('Los movimientos terminales son de solo consulta; no se vincula ni verifica su jefatura por este flujo.');
  const snapshotId = String(movement.jefe_inmediato_usuario_id_snapshot || '');
  const verificationPending = String(movement.jefatura_verificacion_estado || '') === 'PENDIENTE_VERIFICACION';
  const initialPending = !snapshotId && String(movement.jefatura_verificacion_estado || 'PENDIENTE_VINCULACION') === 'PENDIENTE_VINCULACION';
  if (!initialPending && !(verificationPending && snapshotId && snapshotId === String(managerUserId || '').trim())) {
    throw new Error('El movimiento no requiere una vinculación inicial ni una verificación nominativa segura.');
  }
  const manager = jefaturaV19ValidarJefe_(ctx, managerUserId, movement.operacion_id);
  const person = ctxPorIndiceV18_(ctx, 'Personas', 'persona_id', movement.persona_id);
  return { solo_lectura: true, movimiento_id: movement.movimiento_id, codigo: movement.codigo, persona: String(person && person.nombre_completo || ''),
    operacion_id: movement.operacion_id, estado: movement.estado, terminal: movEstadoTerminalV18_(movement.estado),
    accion: verificationPending ? 'VERIFICAR_IDENTIDAD_EXISTENTE' : 'VINCULAR_IDENTIDAD_INICIAL',
    jefatura_historica_email_informativo: String(movement.jefatura_email || ''), jefe_actual: displayManagerForPreviewV19_(ctx, person && person.jefe_inmediato_usuario_id),
    jefe_seleccionado: { usuario_id: manager.usuario_id, nombre: String(manager.nombre || ''), email: authNormalizarEmail_(manager.email) },
    efecto: (verificationPending ? 'Verifica la identidad nominativa ya registrada y registra auditoría; no reemplaza el snapshot existente.' : 'Vincula identidad nominativa inicial y registra auditoría.') + ' No cambia la jefatura actual de Personas ni otros datos del movimiento.' };
}

function displayManagerForPreviewV19_(ctx, userId) {
  const user = jefaturaV19UsuarioPorId_(ctx, userId);
  return user ? { usuario_id: String(user.usuario_id), nombre: String(user.nombre || ''), email: authNormalizarEmail_(user.email) } : null;
}

function jefaturaV19RecuperarAuditoriaVinculacion_(ctx, movement) {
  const eventId = String(movement.jefatura_ultima_auditoria_id || '');
  if (!eventId) return false;
  const audits = ctxLeerTablaV18_(ctx, 'Auditoria');
  if (audits.some(row => String(row.evento_id) === eventId)) return false;
  const after = String(movement.jefatura_ultima_auditoria_nuevo_json || '');
  let details = {};
  try { details = JSON.parse(after); } catch (_) {}
  if (!['VINCULAR_JEFATURA_HISTORICA', 'VERIFICAR_JEFATURA_HISTORICA'].includes(details.accion)) return false;
  ctxInsertarFilasV18_(ctx, 'Auditoria', [{ evento_id: eventId, fecha_hora: details.vinculado_at || new Date(), usuario: details.vinculado_por || '',
    entidad: 'MOVIMIENTO', entidad_id: movement.movimiento_id, accion: details.accion,
    valor_anterior: movement.jefatura_ultima_auditoria_anterior_json || '', valor_nuevo: after, motivo: details.motivo || 'Vinculación histórica de jefatura.' }]);
  return true;
}

function jefaturaV19ConfirmarVinculacionInicial_(movementId, managerUserId, justification) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('El sistema está procesando otra operación.');
  try {
    const ctx = ctxCrearV18_();
    const profile = authPerfilContextoV18_(ctx);
    const matches = ctxFilasPorIndiceV18_(ctx, 'Movimientos', 'movimiento_id', String(movementId || '').trim());
    if (matches.length !== 1) throw new Error(matches.length ? 'El movimiento está duplicado.' : 'El movimiento no existe.');
    const record = matches[0], movement = record.data;
    jefaturaV19ExigirGestion_(profile, ctx, movement.operacion_id);
    if (movEstadoTerminalV18_(movement.estado)) throw new Error('Los movimientos terminales son de solo consulta; no se modifica su jefatura por este flujo.');
    const selectedId = String(managerUserId || '').trim();
    if (String(movement.jefe_inmediato_usuario_id_snapshot || '')) {
      try { jefaturaV19RecuperarAuditoriaVinculacion_(ctx, movement); } catch (_) { throw new Error('La vinculación quedó registrada, pero falta completar su auditoría; reintente la misma operación.'); }
      if (movement.jefe_inmediato_usuario_id_snapshot === selectedId && /\"accion\":\"(?:VINCULAR|VERIFICAR)_JEFATURA_HISTORICA\"/.test(String(movement.jefatura_ultima_auditoria_nuevo_json || ''))) return { cambios: 0, accion: 'VINCULACION_YA_REGISTRADA' };
      if (String(movement.jefatura_verificacion_estado || '') !== 'PENDIENTE_VERIFICACION' || movement.jefe_inmediato_usuario_id_snapshot !== selectedId) throw new Error('El movimiento ya tiene un snapshot nominativo y no puede sobrescribirse mediante una vinculación inicial.');
    }
    const verificationPending = String(movement.jefatura_verificacion_estado || '') === 'PENDIENTE_VERIFICACION';
    if (verificationPending && String(movement.jefe_inmediato_usuario_id_snapshot || '') !== selectedId) throw new Error('La identidad pendiente debe verificarse contra el snapshot existente; no se permite reemplazarlo.');
    if (!verificationPending && (String(movement.jefe_inmediato_usuario_id_snapshot || '') || String(movement.jefatura_verificacion_estado || 'PENDIENTE_VINCULACION') !== 'PENDIENTE_VINCULACION')) throw new Error('El movimiento no está pendiente de vinculación inicial.');
    const manager = jefaturaV19ValidarJefe_(ctx, selectedId, movement.operacion_id);
    const reason = String(justification || '').trim();
    if (!reason || reason.length > 500) throw new Error('La vinculación requiere una justificación de hasta 500 caracteres.');
    const now = new Date(), eventId = dbNuevoId_();
    const action = verificationPending ? 'VERIFICAR_JEFATURA_HISTORICA' : 'VINCULAR_JEFATURA_HISTORICA';
    const before = { jefe_snapshot_usuario_id: String(movement.jefe_inmediato_usuario_id_snapshot || ''), verificacion_estado: movement.jefatura_verificacion_estado || 'PENDIENTE_VINCULACION', jefatura_email_legacy_no_verificado: String(movement.jefatura_email || '') };
    const after = { accion: action, jefe_snapshot_usuario_id: manager.usuario_id, jefe_snapshot_email: authNormalizarEmail_(manager.email), autoridad_usuario_id: manager.usuario_id,
      vinculado_por: profile.email, vinculado_at: now.toISOString(), motivo: reason };
    const next = Object.assign({}, movement, { jefe_inmediato_usuario_id_snapshot: manager.usuario_id, jefe_inmediato_email_snapshot: authNormalizarEmail_(manager.email),
      jefatura_autorizador_actual_usuario_id: manager.usuario_id, jefatura_verificacion_estado: 'VERIFICADA',
      jefatura_ultima_auditoria_id: eventId, jefatura_ultima_auditoria_anterior_json: JSON.stringify(before), jefatura_ultima_auditoria_nuevo_json: JSON.stringify(after) });
    const headers = ctxCabecerasV18_(ctx, 'Movimientos');
    ctxEscribirRangoV18_(ctx, 'Movimientos', record.rowNumber, 1, [headers.map(header => next[header] == null ? '' : next[header])]);
    try { jefaturaV19RecuperarAuditoriaVinculacion_(ctx, next); }
    catch (_) { throw new Error('La vinculación quedó registrada, pero su auditoría está pendiente; reintente la misma vinculación.'); }
    return { cambios: 1, movimiento_id: movement.movimiento_id, jefe_usuario_id: manager.usuario_id, terminal: movEstadoTerminalV18_(movement.estado) };
  } finally { lock.releaseLock(); }
}

function jefaturaV19DiscrepanciaMovimiento_(ctx, movement) {
  const person = ctxPorIndiceV18_(ctx, 'Personas', 'persona_id', movement.persona_id);
  const currentId = String(person && person.jefe_inmediato_usuario_id || '');
  const expectedId = String(movement.jefatura_autorizador_actual_usuario_id || movement.jefe_inmediato_usuario_id_snapshot || '');
  const terminal = movEstadoTerminalV18_(movement.estado);
  return { discrepancia: !terminal && currentId !== expectedId, terminal, personaJefeUsuarioId: currentId, autoridadMovimientoUsuarioId: expectedId,
    estado: String(movement.jefatura_verificacion_estado || 'PENDIENTE_VINCULACION') };
}

/** Mismo criterio de conteo que el resumen Fase 2H, extraído para evitar divergencias. */
function jefaturaV19MovimientosConIdentidadPendienteF2H_(ctx) {
  return ctxLeerTablaV18_(ctx, 'Movimientos').filter(movement => movement.tipo === 'OFFBOARDING' &&
    !movEstadoTerminalV18_(movement.estado) &&
    (!['VERIFICADA', 'REASIGNADA'].includes(String(movement.jefatura_verificacion_estado || '')) ||
      !String(movement.jefatura_autorizador_actual_usuario_id || movement.jefe_inmediato_usuario_id_snapshot || '')));
}

/** Diagnóstico nominativo ADMIN; reutiliza la misma validación que crea aprobaciones reales. */
function diagnosticarIdentidadesJefesContinuidadV19() {
  authExigirAdminGlobal_();
  const ctx = ctxCrearV18_();
  const allOpen = ctxLeerTablaV18_(ctx, 'Movimientos').filter(movement => movement.tipo === 'OFFBOARDING' &&
    !movEstadoTerminalV18_(movement.estado));
  const summaryPending = new Set(jefaturaV19MovimientosConIdentidadPendienteF2H_(ctx).map(row => String(row.movimiento_id || '')));
  const affected = [];
  allOpen.forEach(movement => {
    let error = '';
    try {
      continuidadV19AprobadorEsperado_(ctx, movement, { approvalRequired: true, role: 'JEFE_INMEDIATO' });
    } catch (cause) {
      error = String(cause && cause.message || cause);
    }
    if (!error && !summaryPending.has(String(movement.movimiento_id || ''))) return;
    const state = String(movement.jefatura_verificacion_estado || 'PENDIENTE_VINCULACION');
    const assignedId = String(movement.jefatura_autorizador_actual_usuario_id || movement.jefe_inmediato_usuario_id_snapshot || '');
    const hasAssigned = !!assignedId;
    let assignedUser = null;
    if (assignedId) {
      try { assignedUser = jefaturaV19UsuarioPorId_(ctx, assignedId); } catch (_) {}
    }
    let motivo;
    if (!hasAssigned) motivo = 'SIN_IDENTIDAD_NOMINATIVA';
    else if (!['VERIFICADA', 'REASIGNADA'].includes(state)) motivo = 'VINCULACION_NO_VERIFICADA';
    else if (error.includes('difiere') || error.includes('cambió')) motivo = 'DISCREPANCIA_JEFATURA';
    else if (!assignedUser) motivo = 'IDENTIDAD_INEXISTENTE_O_AMBIGUA';
    else if (assignedUser.activo !== true) motivo = 'IDENTIDAD_INACTIVA';
    else if (error.includes('permisos') || error.includes('alcance')) motivo = 'SIN_PERMISO_O_ALCANCE';
    else motivo = 'AUTORIDAD_NO_VALIDABLE';
    let intervencion = 'Revisar la vinculación nominativa en Administración > Jefaturas; no usar el correo histórico como identidad.';
    if (motivo === 'DISCREPANCIA_JEFATURA') intervencion = 'RR. HH. debe revisar y confirmar expresamente la reasignación de autoridad pendiente.';
    else if (motivo === 'IDENTIDAD_INACTIVA' || motivo === 'IDENTIDAD_INEXISTENTE_O_AMBIGUA' || motivo === 'SIN_PERMISO_O_ALCANCE') intervencion = 'Verificar que exista una única identidad nominativa activa y conserve permisos vigentes con alcance en la operación.';
    else if (motivo === 'VINCULACION_NO_VERIFICADA') intervencion = 'Completar la vinculación o verificación nominativa expresa del snapshot.';
    affected.push({ movimiento_id: String(movement.movimiento_id || ''), codigo: String(movement.codigo || ''),
      operacion_id: String(movement.operacion_id || ''), tipo: String(movement.tipo || ''), estado_movimiento: String(movement.estado || ''),
      estado_jefatura: state, motivo_tecnico: motivo, detalle: error || 'La autoridad no supera las precondiciones nominativas.',
      contado_como_pendiente_en_resumen_fase2h: summaryPending.has(String(movement.movimiento_id || '')), intervencion_sugerida: intervencion });
  });
  const result = { solo_lectura: true, motor_activo: procedimientosV19FlagActivo_(ctx),
    movimientos_offboarding_abiertos_examinados: allOpen.length,
    identidades_jefe_pendientes_segun_resumen_fase2h: summaryPending.size, autoridades_no_validables: affected.length,
    movimientos_afectados: affected, escrituras: 0 };
  Logger.log(JSON.stringify(result));
  return result;
}

function jefaturaV19CapturarSnapshotMovimiento_(ctx, person, operationId, legacyEmail, now, createdBy, personIsNew) {
  let managerId = String(person && person.jefe_inmediato_usuario_id || '');
  let manager = null;
  if (managerId) {
    try {
      const candidate = jefaturaV19UsuarioPorId_(ctx, managerId);
      if (candidate && candidate.activo === true) {
        const candidateProfile = authConstruirPerfilContextoV18_(ctx, candidate.email);
        if (candidateProfile.usuario_id === managerId && candidateProfile.permisos.some(permission => permission.operacion_id === '*' || permission.operacion_id === operationId)) {
          manager = candidate;
        }
      }
    } catch (_) {
      // Existing personnel data must not break legacy movement creation.
      // The unresolved identity is snapshotted but cannot authorize approvals.
    }
  }
  if (personIsNew && !managerId) {
    // Legacy creation already accepted jefatura_email as descriptive data.
    // Resolve it to an app identity only when that mapping is unambiguous,
    // active, and scoped to the operation; never make the legacy create flow
    // depend on the new nominative model while the feature remains disabled.
    try {
      const candidate = jefaturaV19UsuarioPorEmail_(ctx, legacyEmail);
      const candidateProfile = authConstruirPerfilContextoV18_(ctx, candidate.email);
      if (candidateProfile.usuario_id === String(candidate.usuario_id) &&
          candidateProfile.permisos.some(permission => permission.operacion_id === '*' || permission.operacion_id === operationId)) {
        manager = candidate;
        managerId = String(manager.usuario_id);
        person.jefe_inmediato_usuario_id = managerId;
        person.jefatura_actualizado_por = createdBy;
        person.jefatura_actualizada_at = now;
      }
    } catch (_) {
      // Keep the movement usable in legacy mode but leave nominative approval
      // explicitly pending until HR links a verifiable manager.
    }
  }
  const verified = !!manager;
  return {
    jefe_inmediato_usuario_id_snapshot: managerId,
    jefe_inmediato_email_snapshot: verified ? authNormalizarEmail_(manager.email) : '',
    jefatura_verificacion_estado: verified ? 'VERIFICADA' : managerId ? 'PENDIENTE_VERIFICACION' : 'PENDIENTE_VINCULACION',
    jefatura_autorizador_actual_usuario_id: managerId,
    jefatura_reasignada_por: '', jefatura_reasignada_at: '', jefatura_reasignacion_motivo: '',
    jefatura_ultima_auditoria_id: '', jefatura_ultima_auditoria_anterior_json: '', jefatura_ultima_auditoria_nuevo_json: ''
  };
}

function jefaturaV19HistorialPersona_(ctx, personId) {
  return ctxLeerTablaV18_(ctx, 'Auditoria').filter(row => row.entidad === 'JEFATURA_PERSONA' && String(row.entidad_id) === String(personId))
    .sort((a, b) => new Date(a.fecha_hora || 0).getTime() - new Date(b.fecha_hora || 0).getTime());
}

function jefaturaV19RecuperarAuditoriaPersona_(ctx, person) {
  const eventId = String(person.jefatura_ultima_auditoria_id || '');
  if (!eventId) return false;
  const audits = ctxLeerTablaV18_(ctx, 'Auditoria');
  if (audits.some(row => String(row.evento_id) === eventId)) return false;
  ctxInsertarFilasV18_(ctx, 'Auditoria', [{ evento_id: eventId, fecha_hora: person.jefatura_actualizada_at, usuario: person.jefatura_actualizado_por,
    entidad: 'JEFATURA_PERSONA', entidad_id: person.persona_id, accion: 'ASIGNAR_JEFE_INMEDIATO',
    valor_anterior: JSON.stringify({ usuario_id: person.jefatura_ultima_anterior_id || '' }),
    valor_nuevo: JSON.stringify({ usuario_id: person.jefe_inmediato_usuario_id || '' }), motivo: person.jefatura_ultima_motivo || 'Recuperación de auditoría de jefatura.' }]);
  return true;
}

function jefaturaV19AsignarActual_(personId, managerUserId, justification) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('El sistema está procesando otra operación.');
  try {
    const ctx = ctxCrearV18_();
    const profile = authPerfilContextoV18_(ctx);
    const matches = ctxFilasPorIndiceV18_(ctx, 'Personas', 'persona_id', String(personId || '').trim());
    if (matches.length !== 1) throw new Error(matches.length ? 'La persona está duplicada.' : 'La persona no existe.');
    const record = matches[0];
    const current = record.data;
    const operationId = jefaturaV19OperacionPersona_(ctx, current.persona_id);
    jefaturaV19ExigirGestion_(profile, ctx, operationId);
    jefaturaV19RecuperarAuditoriaPersona_(ctx, current);
    const user = jefaturaV19ValidarJefe_(ctx, managerUserId, operationId);
    const reason = String(justification || '').trim();
    if (!reason || reason.length > 500) throw new Error('La asignación requiere una justificación de hasta 500 caracteres.');
    if (String(current.jefe_inmediato_usuario_id || '') === String(user.usuario_id)) return { cambios: 0, usuario_id: user.usuario_id };
    const now = new Date();
    const eventId = dbNuevoId_();
    const next = Object.assign({}, current, { jefe_inmediato_usuario_id: user.usuario_id, jefatura_actualizado_por: profile.email,
      jefatura_actualizada_at: now, jefatura_ultima_auditoria_id: eventId, jefatura_ultima_anterior_id: current.jefe_inmediato_usuario_id || '', jefatura_ultima_motivo: reason });
    const headers = ctxCabecerasV18_(ctx, 'Personas');
    ctxEscribirRangoV18_(ctx, 'Personas', record.rowNumber, 1, [headers.map(header => next[header] == null ? '' : next[header])]);
    try { jefaturaV19RecuperarAuditoriaPersona_(ctx, next); }
    catch (_) { throw new Error('La jefatura quedó actualizada, pero la auditoría está pendiente; reintente la misma asignación para recuperarla.'); }
    return { cambios: 1, usuario_id: user.usuario_id, operaciones_a_revisar: jefaturaV19MovimientosAfectados_(ctx, current.persona_id).length };
  } finally { lock.releaseLock(); }
}

function jefaturaV19MovimientosAfectados_(ctx, personId) {
  const continuity = ctxLeerTablaV18_(ctx, 'ContinuidadAccesos');
  return ctxLeerTablaV18_(ctx, 'Movimientos').filter(movement => String(movement.persona_id) === String(personId) && !movEstadoTerminalV18_(movement.estado))
    .map(movement => ({ movement, discrepancy: jefaturaV19DiscrepanciaMovimiento_(ctx, movement) }))
    .filter(item => item.discrepancy.discrepancia).map(item => ({ movimiento_id: item.movement.movimiento_id, codigo: item.movement.codigo,
      estado: item.movement.estado, estado_jefatura: item.discrepancy.estado, autorizaciones_pendientes: continuity.filter(row => row.movimiento_baja_id === item.movement.movimiento_id && row.rol_aprobador === 'JEFE_INMEDIATO' && row.estado_autorizacion === 'PENDIENTE').length }));
}

function jefaturaV19RecuperarAuditoriaMovimiento_(ctx, movement) {
  const eventId = String(movement.jefatura_ultima_auditoria_id || '');
  if (!eventId) return false;
  if (String(movement.jefatura_ultima_auditoria_nuevo_json || '').includes('JEFATURA_HISTORICA')) {
    return jefaturaV19RecuperarAuditoriaVinculacion_(ctx, movement);
  }
  const audits = ctxLeerTablaV18_(ctx, 'Auditoria');
  if (audits.some(row => String(row.evento_id) === eventId)) return false;
  ctxInsertarFilasV18_(ctx, 'Auditoria', [{
    evento_id: eventId,
    fecha_hora: movement.jefatura_reasignada_at,
    usuario: movement.jefatura_reasignada_por,
    entidad: 'MOVIMIENTO',
    entidad_id: movement.movimiento_id,
    accion: 'REASIGNAR_JEFATURA',
    valor_anterior: movement.jefatura_ultima_auditoria_anterior_json || '',
    valor_nuevo: movement.jefatura_ultima_auditoria_nuevo_json || '',
    motivo: movement.jefatura_reasignacion_motivo || 'Recuperación de auditoría de reasignación de jefatura.'
  }]);
  return true;
}

function jefaturaV19PrevisualizarReasignacion_(movementId) {
  const ctx = ctxCrearV18_();
  const profile = authPerfilContextoV18_(ctx);
  const matches = ctxFilasPorIndiceV18_(ctx, 'Movimientos', 'movimiento_id', String(movementId || '').trim());
  if (matches.length !== 1) throw new Error(matches.length ? 'El movimiento está duplicado.' : 'El movimiento no existe.');
  const movement = matches[0].data;
  jefaturaV19ExigirGestion_(profile, ctx, movement.operacion_id);
  if (movEstadoTerminalV18_(movement.estado)) throw new Error('No se reasignan autoridades de movimientos cerrados.');
  const person = ctxPorIndiceV18_(ctx, 'Personas', 'persona_id', movement.persona_id);
  const pending = ctxLeerTablaV18_(ctx, 'ContinuidadAccesos').filter(row => row.movimiento_baja_id === movement.movimiento_id && row.rol_aprobador === 'JEFE_INMEDIATO' && row.estado_autorizacion === 'PENDIENTE');
  const currentId = String(person && person.jefe_inmediato_usuario_id || '');
  const currentManager = currentId ? jefaturaV19UsuarioPorId_(ctx, currentId) : null;
  let managerAuthorized = false;
  if (currentId) {
    try { jefaturaV19ValidarJefe_(ctx, currentId, movement.operacion_id); managerAuthorized = true; } catch (_) { managerAuthorized = false; }
  }
  const conflict = jefaturaV19DiscrepanciaMovimiento_(ctx, movement).discrepancia;
  return { solo_lectura: true, movimiento_id: movement.movimiento_id, jefatura_original_usuario_id: movement.jefe_inmediato_usuario_id_snapshot || '',
    autoridad_asignada_usuario_id: movement.jefatura_autorizador_actual_usuario_id || '', jefatura_actual_usuario_id: currentId,
    jefatura_actual_habilitada: managerAuthorized && !!(currentManager && currentManager.activo === true), discrepancia: conflict,
    autorizaciones_pendientes: pending.map(row => ({ continuidad_id: row.continuidad_id, acceso_id: row.acceso_id, sistema_id: row.sistema_id,
      estado_autorizacion: row.estado_autorizacion, aprobador_esperado_usuario_id: row.aprobador_esperado_usuario_id || '' })),
    listo_para_reasignar: conflict && managerAuthorized && !!(currentManager && currentManager.activo === true) };
}

function jefaturaV19ConfirmarReasignacion_(movementId, justification) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('El sistema está procesando otra operación.');
  try {
    const ctx = ctxCrearV18_();
    const profile = authPerfilContextoV18_(ctx);
    const matches = ctxFilasPorIndiceV18_(ctx, 'Movimientos', 'movimiento_id', String(movementId || '').trim());
    if (matches.length !== 1) throw new Error(matches.length ? 'El movimiento está duplicado.' : 'El movimiento no existe.');
    const movementRecord = matches[0];
    const movement = movementRecord.data;
    if (movEstadoTerminalV18_(movement.estado)) throw new Error('No se reasignan autoridades de movimientos cerrados.');
    jefaturaV19ExigirGestion_(profile, ctx, movement.operacion_id);
    continuidadV19RecuperarAuditoriasPendientes_(ctx);
    try { jefaturaV19RecuperarAuditoriaMovimiento_(ctx, movement); }
    catch (_) { throw new Error('La reasignación anterior quedó persistida y su auditoría está pendiente; reintente para recuperar el registro antes de continuar.'); }
    const person = ctxPorIndiceV18_(ctx, 'Personas', 'persona_id', movement.persona_id);
    const managerId = String(person && person.jefe_inmediato_usuario_id || '');
    const manager = jefaturaV19ValidarJefe_(ctx, managerId, movement.operacion_id);
    const reason = String(justification || '').trim();
    if (!reason || reason.length > 500) throw new Error('La reasignación requiere una justificación de hasta 500 caracteres.');
    if (!jefaturaV19DiscrepanciaMovimiento_(ctx, movement).discrepancia) return { cambios: 0, accion: 'SIN_CAMBIOS' };
    const continuityRecords = ctxFilasPorIndiceV18_(ctx, 'ContinuidadAccesos', 'movimiento_baja_id', movement.movimiento_id)
      .filter(record => record.data.rol_aprobador === 'JEFE_INMEDIATO' && record.data.estado_autorizacion === 'PENDIENTE');
    const changes = continuityRecords.map(record => ({ record, base: record.data, next: Object.assign({}, record.data,
      { aprobador_esperado_usuario_id: manager.usuario_id, aprobador_esperado_email: authNormalizarEmail_(manager.email) }),
      action: 'REASIGNAR_JEFATURA_CONTINUIDAD', auditReason: reason }));
    if (changes.length) continuidadV19Guardar_(ctx, profile, new Date(), changes);
    const now = new Date();
    const auditId = dbNuevoId_();
    const before = { autorizador_usuario_id: movement.jefatura_autorizador_actual_usuario_id || movement.jefe_inmediato_usuario_id_snapshot || '' };
    const after = { autorizador_usuario_id: manager.usuario_id, autorizaciones_pendientes_reasignadas: continuityRecords.map(record => record.data.continuidad_id) };
    const next = Object.assign({}, movement, { jefatura_autorizador_actual_usuario_id: manager.usuario_id, jefatura_verificacion_estado: 'REASIGNADA',
      jefatura_reasignada_por: profile.email, jefatura_reasignada_at: now, jefatura_reasignacion_motivo: reason,
      jefatura_ultima_auditoria_id: auditId, jefatura_ultima_auditoria_anterior_json: JSON.stringify(before), jefatura_ultima_auditoria_nuevo_json: JSON.stringify(after) });
    const headers = ctxCabecerasV18_(ctx, 'Movimientos');
    ctxEscribirRangoV18_(ctx, 'Movimientos', movementRecord.rowNumber, 1, [headers.map(header => next[header] == null ? '' : next[header])]);
    try {
      const audits = ctxLeerTablaV18_(ctx, 'Auditoria');
      if (!audits.some(row => row.evento_id === auditId)) ctxInsertarFilasV18_(ctx, 'Auditoria', [{ evento_id: auditId, fecha_hora: now, usuario: profile.email,
        entidad: 'MOVIMIENTO', entidad_id: movement.movimiento_id, accion: 'REASIGNAR_JEFATURA', valor_anterior: JSON.stringify(before), valor_nuevo: JSON.stringify(after), motivo: reason }]);
    } catch (_) { throw new Error('La reasignación quedó persistida, pero su auditoría está pendiente; reintente la misma confirmación.'); }
    return { cambios: 1, autorizaciones_reasignadas: changes.length, nuevo_jefe_usuario_id: manager.usuario_id };
  } finally { lock.releaseLock(); }
}

function diagnosticarJefaturasV19() {
  authExigirAdminGlobal_();
  const ctx = ctxCrearV18_();
  const people = ctxLeerTablaV18_(ctx, 'Personas');
  const users = ctxLeerTablaV18_(ctx, 'Usuarios');
  const movements = ctxLeerTablaV18_(ctx, 'Movimientos');
  const continuity = ctxLeerTablaV18_(ctx, 'ContinuidadAccesos');
  const permissions = ctxLeerTablaV18_(ctx, 'Permisos');
  const userIdCounts = new Map();
  const emailCounts = new Map();
  users.forEach(user => {
    const id = String(user.usuario_id || '').trim();
    const email = authNormalizarEmail_(String(user.email || ''));
    if (id) userIdCounts.set(id, (userIdCounts.get(id) || 0) + 1);
    if (email) emailCounts.set(email, (emailCounts.get(email) || 0) + 1);
  });
  const movementsByPerson = new Map();
  movements.forEach(movement => {
    const key = String(movement.persona_id || '');
    if (!movementsByPerson.has(key)) movementsByPerson.set(key, []);
    movementsByPerson.get(key).push(movement);
  });
  const referencesInvalid = people.filter(person => {
    const managerId = String(person.jefe_inmediato_usuario_id || '');
    if (!managerId) return false;
    if (userIdCounts.get(managerId) !== 1) return true;
    const user = users.find(item => String(item.usuario_id || '') === managerId);
    if (!user || user.activo !== true || emailCounts.get(authNormalizarEmail_(String(user.email || ''))) !== 1) return true;
    const history = movementsByPerson.get(String(person.persona_id || '')) || [];
    if (!history.length) return true;
    history.sort((a, b) => new Date(b.registrado_at || 0).getTime() - new Date(a.registrado_at || 0).getTime());
    const operationId = String(history[0].operacion_id || '');
    return !operationId || !permissions.some(permission => AUTH_ROLES.includes(permission.rol) && authNormalizarEmail_(String(permission.email || '')) === authNormalizarEmail_(String(user.email || '')) && (permission.operacion_id === '*' || permission.operacion_id === operationId));
  }).length;
  const checks = movements.filter(row => !movEstadoTerminalV18_(row.estado)).map(row => jefaturaV19DiscrepanciaMovimiento_(ctx, row));
  const openById = new Map(movements.filter(row => !movEstadoTerminalV18_(row.estado)).map(row => [String(row.movimiento_id), row]));
  const blockedApprovals = continuity.filter(row => row.rol_aprobador === 'JEFE_INMEDIATO' && row.estado_autorizacion === 'PENDIENTE').filter(row => {
    const movement = openById.get(String(row.movimiento_baja_id || ''));
    if (!movement) return true;
    const assignedId = String(movement.jefatura_autorizador_actual_usuario_id || movement.jefe_inmediato_usuario_id_snapshot || '');
    const person = people.find(item => String(item.persona_id) === String(movement.persona_id));
    const user = users.find(item => String(item.usuario_id || '') === String(row.aprobador_esperado_usuario_id || ''));
    const userHasScope = user && permissions.some(permission => AUTH_ROLES.includes(permission.rol) && authNormalizarEmail_(String(permission.email || '')) === authNormalizarEmail_(String(user.email || '')) &&
      (permission.operacion_id === '*' || permission.operacion_id === movement.operacion_id));
    return !assignedId || assignedId !== String(row.aprobador_esperado_usuario_id || '') ||
      !['VERIFICADA', 'REASIGNADA'].includes(String(movement.jefatura_verificacion_estado || '')) ||
      !person || String(person.jefe_inmediato_usuario_id || '') !== assignedId || !user || user.activo !== true || !userHasScope;
  }).length;
  const duplicateIds = [...userIdCounts.values()].filter(count => count > 1).length;
  const duplicateEmails = [...emailCounts.values()].filter(count => count > 1).length;
  const result = { solo_lectura: true, version_esquema_objetivo: DB_VERSION, usuarios_con_identidad: users.filter(row => !!row.usuario_id).length,
    personas_con_jefe: people.filter(row => !!row.jefe_inmediato_usuario_id).length, movimientos_abiertos: checks.length,
    pendientes_vinculacion: movements.filter(row => !movEstadoTerminalV18_(row.estado) && !row.jefe_inmediato_usuario_id_snapshot).length,
    pendientes_verificacion: movements.filter(row => !movEstadoTerminalV18_(row.estado) && row.jefatura_verificacion_estado === 'PENDIENTE_VERIFICACION').length,
    discrepancias_jefatura: checks.filter(item => item.discrepancia).length, referencias_jefatura_no_verificables: referencesInvalid,
    usuario_id_duplicados: duplicateIds, emails_usuario_duplicados: duplicateEmails,
    autorizaciones_jefe_pendientes: continuity.filter(row => row.rol_aprobador === 'JEFE_INMEDIATO' && row.estado_autorizacion === 'PENDIENTE').length,
    autorizaciones_jefe_bloqueadas: blockedApprovals, motor_activo: procedimientosV19FlagActivo_(ctx), escrituras: 0 };
  Logger.log(JSON.stringify(result));
  return result;
}
