/**
 * Contrato puro de confirmación de salida efectiva V1.9.
 * No lee Sheets, no autentica usuarios y no persiste ni encola eventos.
 * El futuro servicio debe construir `autorizacion` desde sesión/backend,
 * resolución de ReglasResponsables y permisos vigentes; nunca desde el cliente.
 */
function salidaEfectivaV19FechaISOValida_(value) {
  const text = String(value == null ? '' : value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(text + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

function salidaEfectivaV19TimestampValido_(value) {
  if (value instanceof Date) return !Number.isNaN(value.getTime());
  if (typeof value !== 'string' || !value.trim()) return false;
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:?\d{2})$/.test(value) && !Number.isNaN(Date.parse(value));
}

function salidaEfectivaV19FechaAlmacenadaISO_(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10);
  return String(value == null ? '' : value).trim();
}

/** Estado informativo serializable para dashboard/detalle; jamás infiere confirmación desde fechas o estado laboral. */
function salidaEfectivaV19EstadoResumen_(movimiento) {
  const move = movimiento || {};
  if (!salidaEfectivaV19EsMovimientoGestionado_(move)) return { gestionado: false, estado: 'LEGACY' };
  const values = [move.fecha_salida_real_confirmada, move.salida_efectiva_confirmada_por_usuario_id,
    move.salida_efectiva_confirmada_por_email, move.salida_efectiva_confirmada_at];
  const present = values.map(value => value instanceof Date ? !Number.isNaN(value.getTime()) : String(value == null ? '' : value).trim() !== '');
  if (present.every(Boolean)) return { gestionado: true, estado: 'CONFIRMADA', fecha_real: salidaEfectivaV19FechaAlmacenadaISO_(move.fecha_salida_real_confirmada) };
  if (present.some(Boolean)) return { gestionado: true, estado: 'INTEGRIDAD_PENDIENTE', fecha_real: '' };
  return { gestionado: true, estado: 'PENDIENTE', fecha_real: '' };
}

/** Proyección segura para la UI: autoridad por resolver/permisos actuales, y circuito visible pero cerrado. */
function salidaEfectivaV19EstadoAccionUI_(ctx, movimiento, perfil) {
  const result = { visible: false, autorizada: false, habilitada: false, barrera_abierta: salidaEfectivaV19BarreraAbierta_(),
    motivo: '', fecha_hoy_operacion: '' };
  try {
    if (!salidaEfectivaV19EsMovimientoGestionado_(movimiento)) return result;
    salidaEfectivaV19ValidarSnapshotGestionado_(movimiento);
    if (movimiento.estado !== 'EN_BAJA') return result;
    const confirmacion = salidaEfectivaV19EstadoResumen_(movimiento);
    if (confirmacion.estado !== 'PENDIENTE') return result;
    const email = authNormalizarEmail_(perfil && perfil.email || '');
    const userRows = ctxFilasPorIndiceV18_(ctx, 'Usuarios', 'email', email);
    if (!email || userRows.length !== 1 || userRows[0].data.activo !== true ||
        String(userRows[0].data.usuario_id || '') !== String(perfil.usuario_id || '') ||
        ctxFilasPorIndiceV18_(ctx, 'Usuarios', 'usuario_id', perfil.usuario_id).length !== 1) return result;
    salidaEfectivaV19ExigirResponsableYPermiso_(ctx, perfil, movimiento.operacion_id);
    result.visible = true;
    result.autorizada = true;
    result.habilitada = result.barrera_abierta;
    result.motivo = result.habilitada ? '' : 'La confirmación no está disponible: el circuito prioritario de aviso a IT sigue cerrado.';
    const operationRows = ctxFilasPorIndiceV18_(ctx, 'Operaciones', 'operacion_id', movimiento.operacion_id);
    if (operationRows.length === 1) {
      const zone = operationRows[0].data.zona_horaria || Session.getScriptTimeZone();
      result.fecha_hoy_operacion = Utilities.formatDate(new Date(), zone, 'yyyy-MM-dd');
    }
  } catch (_) { return { ...result, visible: false, autorizada: false, habilitada: false, motivo: '' }; }
  return result;
}

function salidaEfectivaV19TimestampISO_(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString();
  if (!salidaEfectivaV19TimestampValido_(value)) return '';
  return new Date(value).toISOString();
}

/**
 * Valida la futura confirmación sin mutar el movimiento.
 * autorizacion es una atestación interna producida por backend; este helper
 * no convierte ni eleva permisos y no debe exponerse como endpoint.
 */
function salidaEfectivaV19EvaluarConfirmacionPura_(movimiento, solicitud, autorizacion, contextoContinuidad) {
  const move = movimiento || {};
  const request = solicitud || {};
  const auth = autorizacion || {};
  const reject = message => { throw new Error('Salida efectiva V1.9: ' + message); };
  if (move.tipo !== 'OFFBOARDING') reject('solo se admite un movimiento OFFBOARDING.');
  if (String(move.estado || '').toUpperCase() !== 'EN_BAJA') {
    reject('el movimiento debe estar abierto en EN_BAJA; estados terminales o de cancelación no admiten confirmación.');
  }
  if (!String(move.movimiento_id || '').trim() || !String(move.operacion_id || '').trim()) reject('el movimiento carece de identidad u operación.');

  const actorId = String(auth.usuario_id || '').trim();
  const actorEmail = String(auth.email || '').trim().toLowerCase();
  const role = String(auth.rol_resuelto || '').trim().toUpperCase();
  if (auth.comprobada !== true || auth.accion !== 'CONFIRMAR_SALIDA_EFECTIVA' ||
      auth.operacion_id !== move.operacion_id || auth.usuario_activo !== true ||
      auth.permiso_y_alcance_validos !== true || !actorId || !actorEmail || !role) {
    reject('la identidad autenticada no tiene responsabilidad efectiva y permiso vigente en la operación.');
  }

  const realDate = String(request.fecha_salida_real || '').trim();
  const today = String(request.hoy_operacion || '').trim();
  if (!salidaEfectivaV19FechaISOValida_(realDate) || !salidaEfectivaV19FechaISOValida_(today)) reject('la fecha real o la fecha local de operación no es válida.');
  if (realDate > today) reject('la fecha real de salida no puede estar en el futuro.');

  const storedDate = salidaEfectivaV19FechaAlmacenadaISO_(move.fecha_salida_real_confirmada);
  const storedActor = String(move.salida_efectiva_confirmada_por_usuario_id || '').trim();
  const storedEmail = authNormalizarEmail_(String(move.salida_efectiva_confirmada_por_email || ''));
  const storedAt = move.salida_efectiva_confirmada_at || '';
  const storedParts = [storedDate, storedActor, storedEmail, storedAt];
  if (storedParts.some(value => value !== '' && value !== null && value !== undefined)) {
    if (storedParts.every(value => value !== '' && value !== null && value !== undefined) &&
        salidaEfectivaV19FechaISOValida_(storedDate) && storedDate === realDate &&
        storedActor === actorId && storedEmail === actorEmail && salidaEfectivaV19TimestampValido_(storedAt)) {
      return { decision: 'YA_CONFIRMADA', idempotente: true, persistir: false, encolar: false,
        movimiento_id: String(move.movimiento_id), operacion_id: String(move.operacion_id),
        fecha_salida_prevista: move.fecha_efectiva || '', fecha_salida_real: realDate,
        confirmado_por_usuario_id: actorId, confirmado_por_email: actorEmail, rol_resuelto: role,
        continuidad_estado_informativo: String((contextoContinuidad || {}).estado || 'NO_INFORMADO') };
    }
    reject(storedParts.every(value => value !== '' && value !== null && value !== undefined)
      ? 'existe una confirmación previa incompatible; requiere revisión administrativa explícita.'
      : 'la confirmación almacenada está incompleta; requiere diagnóstico administrativo y no se corregirá automáticamente.');
  }

  return { decision: 'LISTA_PARA_PERSISTENCIA_FUTURA', idempotente: false, persistir: false, encolar: false,
    movimiento_id: String(move.movimiento_id), operacion_id: String(move.operacion_id),
    fecha_salida_prevista: move.fecha_efectiva || '', fecha_salida_real: realDate,
    confirmado_por_usuario_id: actorId, confirmado_por_email: actorEmail, rol_resuelto: role,
    continuidad_estado_informativo: String((contextoContinuidad || {}).estado || 'NO_INFORMADO'),
    cambios_propuestos: { fecha_salida_real_confirmada: realDate,
      salida_efectiva_confirmada_por_usuario_id: actorId,
      salida_efectiva_confirmada_por_email: actorEmail,
      salida_efectiva_confirmada_at: 'timestamp generado por backend al confirmar' },
    no_cerrar_movimiento: true, no_completar_tareas: true,
    no_modificar_accesos: true, no_depende_de_jefatura: true,
    estado_laboral_persona_tras_confirmacion: 'INACTIVO' };
}

/**
 * Un snapshot de procedimiento es el marcador persistido que separa un
 * movimiento creado por el flujo configurable de los movimientos legacy.
 * Cualquier marcador parcial se protege también del recálculo legacy.
 */
function salidaEfectivaV19EsMovimientoGestionado_(movimiento) {
  const move = movimiento || {};
  if (String(move.tipo || '').toUpperCase() !== 'OFFBOARDING') return false;
  return !!(String(move.perfil_proceso_id || '').trim() || String(move.procedimiento_snapshot_json || '').trim());
}

function salidaEfectivaV19FechaPuedeAplicarTransicionLegacy_(movimiento) {
  return !salidaEfectivaV19EsMovimientoGestionado_(movimiento);
}

// Habilitación limitada al proyecto actual de desarrollo. Para volver a cerrar
// el circuito, cambiar esta constante a false y sincronizar el proyecto.
const SALIDA_EFECTIVA_V19_CIRCUITO_IT_LISTO_ = true;

/** Única lectura interna de la barrera; los tests pueden simularla sin cambiar la constante. */
function salidaEfectivaV19BarreraAbierta_() {
  return SALIDA_EFECTIVA_V19_CIRCUITO_IT_LISTO_ === true;
}

function salidaEfectivaV19TransicionLegacyPorFecha_(movimiento, hoyLocal, fechaPrevista) {
  return salidaEfectivaV19FechaPuedeAplicarTransicionLegacy_(movimiento) &&
    !!String(fechaPrevista || '').trim() && String(hoyLocal || '') >= String(fechaPrevista || '');
}

function salidaEfectivaV19ValidarSnapshotGestionado_(movimiento) {
  if (!salidaEfectivaV19EsMovimientoGestionado_(movimiento)) {
    throw new Error('El movimiento no pertenece al flujo configurable V1.9.');
  }
  let snapshot;
  try { snapshot = JSON.parse(String(movimiento.procedimiento_snapshot_json || '')); }
  catch (_) { throw new Error('El snapshot del procedimiento V1.9 está incompleto o inválido.'); }
  if (!snapshot || snapshot.schema !== 1 || !movimiento.perfil_proceso_id ||
      snapshot.perfil_proceso_id !== movimiento.perfil_proceso_id ||
      snapshot.operacion_id !== movimiento.operacion_id || snapshot.tipo_movimiento !== 'OFFBOARDING') {
    throw new Error('El snapshot del procedimiento no corresponde al movimiento OFFBOARDING.');
  }
  return snapshot;
}

function salidaEfectivaV19ExigirEsquema17_(ctx) {
  const config = ctxLeerTablaV18_(ctx, 'Configuracion').filter(row => String(row.clave || '') === 'VERSION_DB');
  if (config.length !== 1 || String(config[0].valor || '').trim() !== '1.7.0') {
    throw new Error('La confirmación requiere VERSION_DB textual 1.7.0.');
  }
  const headers = ctxCabecerasV18_(ctx, 'Movimientos');
  if (JSON.stringify(headers) !== JSON.stringify(DB.Movimientos) ||
      JSON.stringify(ctx._physicalHeaders.Movimientos || []) !== JSON.stringify(DB.Movimientos)) {
    throw new Error('Movimientos no tiene los encabezados físicos completos del esquema 1.7.0.');
  }
}

function salidaEfectivaV19IdAuditoria_(tipo, movimientoId) {
  return 'SEV19:' + tipo + ':' + String(movimientoId);
}

function salidaEfectivaV19CrearAuditoria_(eventId, actor, movimiento, action, before, after, timestamp, motivo, entity, entityId) {
  return { evento_id: eventId, fecha_hora: timestamp, usuario: actor.email, entidad: entity || 'MOVIMIENTO',
    entidad_id: entityId || movimiento.movimiento_id, accion: action,
    valor_anterior: JSON.stringify(before), valor_nuevo: JSON.stringify(after), motivo };
}

function salidaEfectivaV19VerificarAuditoria_(ctx, eventId, action, actorId, expected) {
  const rows = ctxLeerTablaV18_(ctx, 'Auditoria').filter(row => row.evento_id === eventId);
  if (rows.length !== 1 || rows[0].accion !== action) throw new Error('No se verificó la escritura única de auditoría ' + eventId + '.');
  let data;
  try { data = JSON.parse(String(rows[0].valor_nuevo || '{}')); } catch (_) { data = null; }
  if (!data || data.usuario_id !== actorId || data.fecha_salida_real !== expected.fecha_salida_real ||
      authNormalizarEmail_(data.email || '') !== expected.email ||
      authNormalizarEmail_(rows[0].usuario || '') !== expected.email ||
      !salidaEfectivaV19TimestampValido_(data.confirmado_at)) {
    throw new Error('La auditoría persistida no coincide con la confirmación esperada.');
  }
  return rows[0];
}

function salidaEfectivaV19ConfirmacionGuardada_(movimiento, actorId, email, fechaReal) {
  const values = [movimiento.fecha_salida_real_confirmada, movimiento.salida_efectiva_confirmada_por_usuario_id,
    movimiento.salida_efectiva_confirmada_por_email, movimiento.salida_efectiva_confirmada_at];
  if (!values.every(value => value !== '' && value !== null && value !== undefined)) return false;
  return salidaEfectivaV19FechaAlmacenadaISO_(values[0]) === fechaReal && String(values[1]).trim() === actorId &&
    authNormalizarEmail_(String(values[2])) === email && salidaEfectivaV19TimestampValido_(values[3]);
}

/** Transición administrativa recuperable, ligada a una intención ya validada. */
function salidaEfectivaV19AplicarEstadoPersonaConfirmada_(ctx, personaRow, perfil, movimiento, plan, timestamp) {
  const stateIndex = DB.Personas.indexOf('estado_laboral');
  if (stateIndex < 0 || !personaRow || !plan || plan.persona_id !== movimiento.persona_id ||
      !['ACTIVO', 'INACTIVO'].includes(plan.estado_laboral_persona_antes)) {
    throw new Error('La intención de transición laboral está incompleta; requiere diagnóstico administrativo.');
  }
  const matches = ctxFilasPorIndiceV18_(ctx, 'Personas', 'persona_id', movimiento.persona_id);
  if (matches.length !== 1) throw new Error('La persona dejó de existir de forma única durante la confirmación.');
  const current = String(matches[0].data.estado_laboral || '').trim().toUpperCase();
  const before = plan.estado_laboral_persona_antes;
  if (plan.estado_laboral_persona_despues !== 'INACTIVO' ||
      salidaEfectivaV19TimestampISO_(plan.confirmado_at) !== salidaEfectivaV19TimestampISO_(timestamp)) {
    throw new Error('La intención no coincide con el cambio laboral previsto.');
  }
  const personEventId = salidaEfectivaV19IdAuditoria_('PERSONA_INACTIVA', movimiento.movimiento_id);
  const auditMatches = ctxLeerTablaV18_(ctx, 'Auditoria').filter(row => row.evento_id === personEventId);
  if (auditMatches.length > 1) throw new Error('La auditoría de transición laboral está duplicada.');

  if (before === 'INACTIVO') {
    if (current !== 'INACTIVO' || auditMatches.length) throw new Error('El estado laboral no coincide con la intención original; requiere revisión.');
    return { estado_laboral: 'INACTIVO', cambiado: false };
  }

  if (current === 'ACTIVO') {
    if (auditMatches.length) throw new Error('Existe auditoría de desactivación, pero la persona sigue ACTIVO; se requiere diagnóstico.');
    const formulas = ctxHojaV18_(ctx, 'Personas').getRange(matches[0].rowNumber, stateIndex + 1, 1, 1).getFormulas()[0];
    if (formulas.some(Boolean)) throw new Error('Personas.estado_laboral contiene una fórmula y no se sobrescribirá.');
    ctxEscribirRangoV18_(ctx, 'Personas', matches[0].rowNumber, stateIndex + 1, [['INACTIVO']]);
    ctxInvalidarTablaV18_(ctx, 'Personas');
  } else if (current !== 'INACTIVO') {
    throw new Error('El estado laboral actual es incompatible con la salida confirmada; requiere revisión.');
  }

  const refreshed = ctxFilasPorIndiceV18_(ctx, 'Personas', 'persona_id', movimiento.persona_id);
  if (refreshed.length !== 1 || String(refreshed[0].data.estado_laboral || '').toUpperCase() !== 'INACTIVO') {
    throw new Error('No se verificó el estado laboral INACTIVO después de la confirmación.');
  }
  if (auditMatches.length) {
    let data;
    try { data = JSON.parse(String(auditMatches[0].valor_nuevo || '{}')); } catch (_) { data = null; }
    if (auditMatches[0].accion !== 'DESACTIVAR_PERSONA_POR_SALIDA_CONFIRMADA' || !data ||
        data.estado_laboral !== 'INACTIVO' || data.movimiento_id !== movimiento.movimiento_id ||
        data.usuario_id !== perfil.usuario_id) throw new Error('La auditoría de estado laboral no coincide con la confirmación.');
  } else {
    const beforeState = { estado_laboral: before, movimiento_id: movimiento.movimiento_id };
    const afterState = { estado_laboral: 'INACTIVO', movimiento_id: movimiento.movimiento_id,
      usuario_id: perfil.usuario_id, email: authNormalizarEmail_(perfil.email), confirmado_at: timestamp };
    ctxInsertarFilasV18_(ctx, 'Auditoria', [salidaEfectivaV19CrearAuditoria_(personEventId, perfil, movimiento,
      'DESACTIVAR_PERSONA_POR_SALIDA_CONFIRMADA', beforeState, afterState, timestamp,
      'Estado laboral actualizado tras confirmación explícita de salida efectiva.', 'PERSONA', movimiento.persona_id)]);
  }
  const verifiedPersonAudit = ctxLeerTablaV18_(ctx, 'Auditoria').filter(row => row.evento_id === personEventId);
  if (before === 'ACTIVO') {
    if (verifiedPersonAudit.length !== 1) throw new Error('No se verificó la auditoría única de transición laboral.');
    let verifiedData;
    try { verifiedData = JSON.parse(String(verifiedPersonAudit[0].valor_nuevo || '{}')); } catch (_) { verifiedData = null; }
    if (!verifiedData || verifiedPersonAudit[0].accion !== 'DESACTIVAR_PERSONA_POR_SALIDA_CONFIRMADA' ||
        verifiedPersonAudit[0].usuario !== authNormalizarEmail_(perfil.email) ||
        verifiedPersonAudit[0].entidad !== 'PERSONA' || verifiedPersonAudit[0].entidad_id !== movimiento.persona_id ||
        verifiedData.estado_laboral !== 'INACTIVO' || verifiedData.movimiento_id !== movimiento.movimiento_id ||
        verifiedData.usuario_id !== perfil.usuario_id || authNormalizarEmail_(verifiedData.email || '') !== authNormalizarEmail_(perfil.email) ||
        salidaEfectivaV19TimestampISO_(verifiedData.confirmado_at) !== salidaEfectivaV19TimestampISO_(timestamp)) {
      throw new Error('La auditoría persistida de transición laboral no coincide con el resultado.');
    }
  } else if (verifiedPersonAudit.length) {
    throw new Error('Se detectó una auditoría de transición laboral que no corresponde a un cambio.');
  }
  return { estado_laboral: 'INACTIVO', cambiado: before === 'ACTIVO' };
}

function salidaEfectivaV19ExigirResponsableYPermiso_(ctx, perfil, operacionId) {
  const resolved = procedimientosV19ResolverResponsableContexto_(ctx, operacionId, 'CONFIRMAR_SALIDA_EFECTIVA');
  const role = String(resolved.rol || '').trim().toUpperCase();
  const exactGrant = perfil.permisos.some(permission => permission.rol === role &&
    (permission.operacion_id === '*' || permission.operacion_id === operacionId));
  if (resolved.seleccion_manual === true || !role || !exactGrant ||
      !authTienePermisoContextoV18_(perfil, role, operacionId, ctx)) {
    throw new Error('La identidad autenticada no tiene el rol efectivo y el permiso de operación requeridos.');
  }
  return resolved;
}

/** Core privado y testeable; el único llamador operativo es el wrapper bloqueado abajo. */
function salidaEfectivaV19ConfirmarEnContexto_(ctx, movimientoId, fechaSalidaReal, perfil, ahora) {
  salidaEfectivaV19ExigirEsquema17_(ctx);
  if (!procedimientosV19FlagActivo_(ctx)) throw new Error('PROCEDIMIENTOS_V19_ACTIVO=NO; no se admiten confirmaciones operativas.');

  if (!perfil || !perfil.usuario_id || !perfil.email || !Array.isArray(perfil.permisos)) throw new Error('No hay una identidad autenticada de backend disponible.');
  const email = authNormalizarEmail_(perfil.email);
  const userRows = ctxFilasPorIndiceV18_(ctx, 'Usuarios', 'email', email);
  if (userRows.length !== 1 || userRows[0].data.activo !== true || !perfil.usuario_id ||
      String(userRows[0].data.usuario_id || '') !== String(perfil.usuario_id) ||
      ctxFilasPorIndiceV18_(ctx, 'Usuarios', 'usuario_id', perfil.usuario_id).length !== 1) {
    throw new Error('La identidad autenticada no tiene un usuario_id activo y único.');
  }

  const matches = ctxFilasPorIndiceV18_(ctx, 'Movimientos', 'movimiento_id', String(movimientoId || '').trim());
  if (matches.length !== 1) throw new Error(matches.length ? 'El movimiento tiene identificadores duplicados.' : 'No existe el movimiento solicitado.');
  const movimiento = matches[0].data;
  salidaEfectivaV19ValidarSnapshotGestionado_(movimiento);
  const operacionRows = ctxFilasPorIndiceV18_(ctx, 'Operaciones', 'operacion_id', movimiento.operacion_id);
  if (operacionRows.length !== 1 || operacionRows[0].data.activa !== true) throw new Error('La operación del movimiento no existe de forma única o está inactiva.');
  const operacion = operacionRows[0].data;
  const personaRows = ctxFilasPorIndiceV18_(ctx, 'Personas', 'persona_id', movimiento.persona_id);
  if (personaRows.length !== 1) throw new Error('La persona vinculada no existe de forma única.');
  const initialLaborState = String(personaRows[0].data.estado_laboral || '').trim().toUpperCase();
  if (!['ACTIVO', 'INACTIVO'].includes(initialLaborState)) throw new Error('El estado laboral actual impide confirmar la salida; requiere revisión administrativa.');
  if (initialLaborState === 'ACTIVO') {
    const personStateIndex = DB.Personas.indexOf('estado_laboral');
    const personStateFormulas = ctxHojaV18_(ctx, 'Personas').getRange(personaRows[0].rowNumber, personStateIndex + 1, 1, 1).getFormulas()[0];
    if (personStateFormulas.some(Boolean)) throw new Error('Personas.estado_laboral contiene una fórmula y no se sobrescribirá.');
  }

  const columnNames = ['fecha_salida_real_confirmada', 'salida_efectiva_confirmada_por_usuario_id',
    'salida_efectiva_confirmada_por_email', 'salida_efectiva_confirmada_at'];
  const indexes = columnNames.map(name => DB.Movimientos.indexOf(name));
  if (indexes.some(index => index < 0) || indexes.some((index, i) => i > 0 && index !== indexes[i - 1] + 1)) {
    throw new Error('Las cuatro columnas de confirmación no forman un rango contiguo válido.');
  }
  const movementRow = matches[0].rowNumber;
  const formulaCells = ctxHojaV18_(ctx, 'Movimientos').getRange(movementRow, indexes[0] + 1, 1, indexes.length).getFormulas()[0];
  if (formulaCells.some(formula => String(formula || '') !== '')) {
    throw new Error('Las columnas de confirmación contienen fórmulas; requieren diagnóstico y no se sobrescribirán.');
  }

  const resolved = salidaEfectivaV19ExigirResponsableYPermiso_(ctx, perfil, movimiento.operacion_id);
  const role = String(resolved.rol || '').trim().toUpperCase();

  const zone = operacion.zona_horaria || Session.getScriptTimeZone();
  const instant = ahora instanceof Date ? ahora : new Date(ahora == null ? Date.now() : ahora);
  if (Number.isNaN(instant.getTime())) throw new Error('El timestamp de confirmación no es válido.');
  let today;
  try { today = Utilities.formatDate(instant, zone, 'yyyy-MM-dd'); }
  catch (_) { throw new Error('La zona horaria de la operación no es válida.'); }
  const request = { fecha_salida_real: String(fechaSalidaReal || '').trim(), hoy_operacion: today };
  const continuityRows = ctxLeerTablaV18_(ctx, 'ContinuidadAccesos').filter(row => String(row.movimiento_id || '') === String(movimiento.movimiento_id));
  if (continuityRows.length > 1) throw new Error('Hay más de un seguimiento de continuidad para el movimiento; requiere revisión.');
  const continuityStatus = continuityRows.length ? continuityRows[0].estado : 'NO_INFORMADO';
  const authorization = { comprobada: true, accion: 'CONFIRMAR_SALIDA_EFECTIVA', operacion_id: movimiento.operacion_id,
    usuario_id: String(perfil.usuario_id), email, usuario_activo: true, permiso_y_alcance_validos: true, rol_resuelto: role };
  const evaluation = salidaEfectivaV19EvaluarConfirmacionPura_(movimiento, request, authorization, { estado: continuityStatus });
  const auditRows = ctxLeerTablaV18_(ctx, 'Auditoria');
  const intentId = salidaEfectivaV19IdAuditoria_('INTENTO', movimiento.movimiento_id);
  const confirmedId = salidaEfectivaV19IdAuditoria_('CONFIRMADA', movimiento.movimiento_id);
  const intentMatches = auditRows.filter(row => row.evento_id === intentId);
  const confirmedMatches = auditRows.filter(row => row.evento_id === confirmedId);
  if (intentMatches.length > 1 || confirmedMatches.length > 1) throw new Error('La auditoría de salida efectiva tiene IDs duplicados; requiere revisión.');

  if (evaluation.decision === 'YA_CONFIRMADA') {
    if (confirmedMatches.length) {
      if (intentMatches.length !== 1 || intentMatches[0].accion !== 'INTENTAR_CONFIRMAR_SALIDA_EFECTIVA' ||
          intentMatches[0].usuario !== email || intentMatches[0].entidad !== 'MOVIMIENTO' ||
          intentMatches[0].entidad_id !== movimiento.movimiento_id) {
        throw new Error('La confirmación final no tiene una intención única y coherente.');
      }
      const done = confirmedMatches[0];
      let logged;
      let intentData;
      try { logged = JSON.parse(String(done.valor_nuevo || '{}')); } catch (_) { logged = null; }
      try { intentData = JSON.parse(String(intentMatches[0].valor_nuevo || '{}')); } catch (_) { intentData = null; }
      if (done.accion !== 'CONFIRMAR_SALIDA_EFECTIVA' || done.usuario !== email || !logged ||
          !intentData || intentData.fecha_salida_real !== logged.fecha_salida_real ||
          intentData.usuario_id !== logged.usuario_id || intentData.persona_id !== logged.persona_id ||
          intentData.estado_laboral_persona_antes !== logged.estado_laboral_persona_antes ||
          salidaEfectivaV19TimestampISO_(intentData.confirmado_at) !== salidaEfectivaV19TimestampISO_(logged.confirmado_at) ||
          logged.fecha_salida_real !== request.fecha_salida_real || logged.usuario_id !== perfil.usuario_id ||
          logged.persona_id !== movimiento.persona_id || !['ACTIVO', 'INACTIVO'].includes(logged.estado_laboral_persona_antes) ||
          logged.estado_laboral_persona_despues !== 'INACTIVO' ||
          authNormalizarEmail_(logged.email || '') !== email ||
          salidaEfectivaV19TimestampISO_(logged.confirmado_at) !== salidaEfectivaV19TimestampISO_(movimiento.salida_efectiva_confirmada_at)) {
        throw new Error('La auditoría no coincide con la confirmación guardada.');
      }
      if (String(personaRows[0].data.estado_laboral || '').toUpperCase() !== 'INACTIVO') {
        throw new Error('La salida está auditada pero el estado laboral no es INACTIVO; requiere diagnóstico administrativo.');
      }
      const personAudit = auditRows.filter(row => row.evento_id === salidaEfectivaV19IdAuditoria_('PERSONA_INACTIVA', movimiento.movimiento_id));
      if (logged.estado_laboral_persona_antes === 'ACTIVO' && personAudit.length !== 1) {
        throw new Error('Falta la auditoría de transición laboral; requiere diagnóstico administrativo.');
      }
      if (logged.estado_laboral_persona_antes === 'INACTIVO' && personAudit.length) {
        throw new Error('Existe una transición laboral inesperada para una persona ya inactiva.');
      }
      if (personAudit.length === 1) {
        let personAfter;
        try { personAfter = JSON.parse(String(personAudit[0].valor_nuevo || '{}')); } catch (_) { personAfter = null; }
        if (personAudit[0].accion !== 'DESACTIVAR_PERSONA_POR_SALIDA_CONFIRMADA' || !personAfter ||
            personAudit[0].entidad !== 'PERSONA' || personAudit[0].entidad_id !== movimiento.persona_id ||
            personAfter.estado_laboral !== 'INACTIVO' || personAfter.movimiento_id !== movimiento.movimiento_id ||
            personAfter.usuario_id !== perfil.usuario_id || authNormalizarEmail_(personAfter.email || '') !== email ||
            salidaEfectivaV19TimestampISO_(personAfter.confirmado_at) !== salidaEfectivaV19TimestampISO_(logged.confirmado_at)) {
          throw new Error('La auditoría de transición laboral no coincide con la confirmación.');
        }
      }
      salidaEfectivaV19VerificarAuditoria_(ctx, confirmedId, 'CONFIRMAR_SALIDA_EFECTIVA', perfil.usuario_id, logged);
      return { decision: 'YA_CONFIRMADA', idempotente: true, evento_id_futuro: 'NEGOCIO:SALIDA_EFECTIVA:' + movimiento.movimiento_id,
        evento_encolado: false, movimiento_id: movimiento.movimiento_id };
    }
    if (intentMatches.length !== 1 || intentMatches[0].accion !== 'INTENTAR_CONFIRMAR_SALIDA_EFECTIVA' ||
        intentMatches[0].usuario !== email || intentMatches[0].entidad !== 'MOVIMIENTO' ||
        intentMatches[0].entidad_id !== movimiento.movimiento_id) {
      throw new Error('La confirmación existe sin una intención única y coherente; requiere diagnóstico administrativo.');
    }
    const intent = intentMatches[0];
    let planned;
    try { planned = JSON.parse(String(intent.valor_nuevo || '{}')); } catch (_) { planned = null; }
    const personStateMatchesIntent = planned && (planned.estado_laboral_persona_antes === initialLaborState ||
      (planned.estado_laboral_persona_antes === 'ACTIVO' && initialLaborState === 'INACTIVO'));
    if (!planned || planned.fecha_salida_real !== request.fecha_salida_real || planned.usuario_id !== perfil.usuario_id ||
        planned.persona_id !== movimiento.persona_id || !personStateMatchesIntent ||
        authNormalizarEmail_(planned.email || '') !== email || !salidaEfectivaV19TimestampValido_(planned.confirmado_at) ||
        salidaEfectivaV19TimestampISO_(planned.confirmado_at) !== salidaEfectivaV19TimestampISO_(movimiento.salida_efectiva_confirmada_at)) {
      throw new Error('La intención no coincide con la confirmación guardada; requiere revisión.');
    }
    salidaEfectivaV19AplicarEstadoPersonaConfirmada_(ctx, personaRows[0], perfil, movimiento, planned,
      new Date(planned.confirmado_at));
    ctxInsertarFilasV18_(ctx, 'Auditoria', [salidaEfectivaV19CrearAuditoria_(confirmedId, perfil, movimiento,
      'CONFIRMAR_SALIDA_EFECTIVA', {}, planned, instant, 'Recuperación idempotente de auditoría posterior a la persistencia.')]);
    salidaEfectivaV19VerificarAuditoria_(ctx, confirmedId, 'CONFIRMAR_SALIDA_EFECTIVA', perfil.usuario_id, planned);
    return { decision: 'AUDITORIA_RECUPERADA', idempotente: true, evento_id_futuro: 'NEGOCIO:SALIDA_EFECTIVA:' + movimiento.movimiento_id,
      evento_encolado: false, movimiento_id: movimiento.movimiento_id };
  }

  let timestamp = instant;
  if (intentMatches.length) {
    let prior;
    try { prior = JSON.parse(String(intentMatches[0].valor_nuevo || '{}')); } catch (_) { prior = null; }
    if (!prior || prior.fecha_salida_real !== request.fecha_salida_real || prior.usuario_id !== perfil.usuario_id ||
        prior.persona_id !== movimiento.persona_id || prior.estado_laboral_persona_antes !== initialLaborState ||
        authNormalizarEmail_(prior.email || '') !== email || !salidaEfectivaV19TimestampValido_(prior.confirmado_at)) {
      throw new Error('Existe una intención previa incompatible; requiere diagnóstico administrativo.');
    }
    timestamp = new Date(prior.confirmado_at);
  } else {
    const planned = { fecha_salida_real: request.fecha_salida_real, usuario_id: perfil.usuario_id, email,
      persona_id: movimiento.persona_id, estado_laboral_persona_antes: initialLaborState,
      estado_laboral_persona_despues: 'INACTIVO', confirmado_at: timestamp };
    ctxInsertarFilasV18_(ctx, 'Auditoria', [salidaEfectivaV19CrearAuditoria_(intentId, perfil, movimiento,
      'INTENTAR_CONFIRMAR_SALIDA_EFECTIVA', {}, planned, instant, 'Intención previa a persistir la confirmación nominativa.')]);
    salidaEfectivaV19VerificarAuditoria_(ctx, intentId, 'INTENTAR_CONFIRMAR_SALIDA_EFECTIVA', perfil.usuario_id, planned);
  }

  ctxEscribirRangoV18_(ctx, 'Movimientos', movementRow, indexes[0] + 1,
    [[new Date(request.fecha_salida_real + 'T12:00:00.000Z'), perfil.usuario_id, email, timestamp]]);
  ctxInvalidarTablaV18_(ctx, 'Movimientos');
  const verifiedMatches = ctxFilasPorIndiceV18_(ctx, 'Movimientos', 'movimiento_id', movimiento.movimiento_id);
  if (verifiedMatches.length !== 1 || !salidaEfectivaV19ConfirmacionGuardada_(verifiedMatches[0].data, perfil.usuario_id, email, request.fecha_salida_real)) {
    throw new Error('La escritura de confirmación pudo quedar parcial; no se reescribirá automáticamente. Ejecute diagnóstico administrativo.');
  }
  const intentData = JSON.parse(String(ctxLeerTablaV18_(ctx, 'Auditoria').find(row => row.evento_id === intentId).valor_nuevo || '{}'));
  salidaEfectivaV19AplicarEstadoPersonaConfirmada_(ctx, personaRows[0], perfil, movimiento, intentData, timestamp);
  const after = { fecha_salida_real: request.fecha_salida_real, usuario_id: perfil.usuario_id, email, confirmado_at: timestamp,
    persona_id: movimiento.persona_id,
    estado_laboral_persona_antes: intentData.estado_laboral_persona_antes,
    estado_laboral_persona_despues: 'INACTIVO' };
  const audited = ctxLeerTablaV18_(ctx, 'Auditoria').filter(row => row.evento_id === confirmedId);
  if (audited.length > 1) throw new Error('La auditoría final de confirmación está duplicada.');
  if (!audited.length) {
    ctxInsertarFilasV18_(ctx, 'Auditoria', [salidaEfectivaV19CrearAuditoria_(confirmedId, perfil,
      verifiedMatches[0].data, 'CONFIRMAR_SALIDA_EFECTIVA', {}, after, instant, 'Salida efectiva confirmada explícitamente.')]);
    salidaEfectivaV19VerificarAuditoria_(ctx, confirmedId, 'CONFIRMAR_SALIDA_EFECTIVA', perfil.usuario_id, after);
  }
  return { decision: 'CONFIRMADA', idempotente: false, evento_id_futuro: 'NEGOCIO:SALIDA_EFECTIVA:' + movimiento.movimiento_id,
    evento_encolado: false, movimiento_id: movimiento.movimiento_id, fecha_salida_real: request.fecha_salida_real,
    confirmado_por_usuario_id: perfil.usuario_id };
}

/**
 * Servicio no expuesto a google.script.run. Permanece cerrado hasta que el
 * motor esté activo y 2I-B2C instale el productor idempotente del evento IT.
 */
function salidaEfectivaV19ConfirmarInterno_(movimientoId, fechaSalidaReal) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('Salida efectiva V1.9: no se pudo adquirir ScriptLock.');
  try {
    const ctx = ctxCrearV18_();
    salidaEfectivaV19ExigirEsquema17_(ctx);
    if (!procedimientosV19FlagActivo_(ctx)) throw new Error('PROCEDIMIENTOS_V19_ACTIVO=NO; no se admiten confirmaciones operativas.');
    if (!salidaEfectivaV19BarreraAbierta_()) {
      throw new Error('La confirmación permanece cerrada hasta completar y validar el despacho prioritario a IT.');
    }
    if (typeof NOTIFICACION_V19_EVENTOS === 'undefined' || !NOTIFICACION_V19_EVENTOS.includes('SALIDA_EFECTIVA_CONFIRMADA') ||
        typeof notificacionV19EncolarSalidaEfectivaSeguro_ !== 'function') {
      throw new Error('La confirmación permanece cerrada hasta implementar el outbox idempotente de IT en Fase 2I-B2C.');
    }
    const perfil = authPerfilContextoV18_(ctx);
    const result = salidaEfectivaV19ConfirmarEnContexto_(ctx, movimientoId, fechaSalidaReal, perfil, new Date());
    const eventResult = notificacionV19EncolarSalidaEfectivaSeguro_(ctx, result);
    if (!eventResult || eventResult.ok !== true) {
      result.evento_encolado = false;
      result.evento_pendiente_recuperacion = true;
      return result;
    }
    result.evento_encolado = true;
    result.evento_id = eventResult.evento_id || '';
    return result;
  } finally { lock.releaseLock(); }
}
