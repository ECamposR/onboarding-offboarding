/** Configuración y seguimiento interno de un ticket conjunto de baja V1.9. */

const BAJA_PROVEEDOR_V19_CODIGO_ = 'ARGENTINA_FRANQUICIANTE';
const BAJA_PROVEEDOR_V19_SISTEMAS_ = Object.freeze(['CORREO', 'PROKEY', 'PROCLOUD', 'ACADEMIA', 'SALESFORCE']);
function bajaProveedorV19ParsearSistemas_(json, label) {
  let ids;
  try { ids = JSON.parse(String(json || '')); } catch (_) { throw new Error(label + ': sistemas_ids_json no contiene JSON válido.'); }
  if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || !id.trim()) || new Set(ids).size !== ids.length) {
    throw new Error(label + ': sistemas_ids_json debe ser una lista de IDs de sistema sin duplicados.');
  }
  return ids.map(id => id.trim());
}

function bajaProveedorV19ParsearRiesgos_(json, label) {
  let risks;
  try { risks = JSON.parse(String(json || '[]')); } catch (_) { throw new Error(label + ': el snapshot de riesgos no contiene JSON válido.'); }
  if (!Array.isArray(risks) || risks.some(item => !item || typeof item !== 'object' || !String(item.acceso_id || '').trim() || !String(item.sistema_id || '').trim() || typeof item.estado_acceso !== 'string')) throw new Error(label + ': snapshot de riesgos inválido.');
  return risks.map(item => ({ acceso_id: String(item.acceso_id), sistema_id: String(item.sistema_id), estado_acceso: String(item.estado_acceso) }));
}

function bajaProveedorV19ValidarReglas_(rows, operations, profiles, systems) {
  const operationIds = new Set((operations || []).map(row => String(row.operacion_id || '')));
  const profileIds = new Set((profiles || []).map(row => String(row.perfil_proceso_id || '')));
  const systemById = new Map((systems || []).map(row => [String(row.sistema_id || ''), row]));
  const ids = new Set(), keys = new Set();
  (rows || []).forEach(row => {
    const label = 'Regla de proveedor ' + String(row.regla_proveedor_id || '(sin ID)');
    const scope = String(row.alcance_tipo || '').trim().toUpperCase();
    const scopeId = String(row.alcance_id || '').trim();
    const provider = String(row.proveedor_codigo || '').trim().toUpperCase();
    if (!row.regla_proveedor_id || ids.has(String(row.regla_proveedor_id))) throw new Error(label + ': ID vacío o duplicado.');
    ids.add(String(row.regla_proveedor_id));
    if (!['GENERAL', 'PERFIL', 'OPERACION'].includes(scope) || provider !== BAJA_PROVEEDOR_V19_CODIGO_) throw new Error(label + ': alcance o proveedor inválido.');
    if ((scope === 'GENERAL' && scopeId) || (scope === 'PERFIL' && !profileIds.has(scopeId)) || (scope === 'OPERACION' && !operationIds.has(scopeId))) throw new Error(label + ': referencia de alcance inexistente.');
    if (row.activo !== true && row.activo !== false) throw new Error(label + ': activo debe ser booleano.');
    if (typeof row.aplicable !== 'boolean') throw new Error(label + ': aplicable debe ser booleano.');
    const systemsForRule = bajaProveedorV19ParsearSistemas_(row.sistemas_ids_json, label);
    if (row.activo && row.aplicable) {
      if (BAJA_PROVEEDOR_V19_SISTEMAS_.some(id => !systemsForRule.includes(id))) {
        throw new Error(label + ': el procedimiento es indivisible y debe incluir CORREO, PROKEY, PROCLOUD, ACADEMIA y SALESFORCE.');
      }
    } else if (systemsForRule.length) throw new Error(label + ': una regla inactiva o no aplicable debe tener sistemas_ids_json vacío.');
    systemsForRule.forEach(id => {
      const system = systemById.get(id);
      if (!system || system.activo !== true || system.administracion !== 'FRANQUICIANTE') throw new Error(label + ': sistema inexistente, inactivo o no administrado por el proveedor.');
    });
    const key = [scope, scopeId, provider].join('|');
    if (keys.has(key)) throw new Error(label + ': hay reglas duplicadas para el mismo alcance y proveedor.');
    keys.add(key);
  });
  return { reglas: (rows || []).length, errores: [] };
}

function bajaProveedorV19ResolverConfiguracionDesdeReglas_(ctx, operation, rules) {
  const profiles = ctxLeerTablaV18_(ctx, 'PerfilesProceso');
  const profileId = String(operation.perfil_proceso_id || '');
  if (profileId && !profiles.some(profile => profile.perfil_proceso_id === profileId && profile.activo === true)) throw new Error('El perfil de proceso de la operación no existe o está inactivo.');
  bajaProveedorV19ValidarReglas_(rules, ctxLeerTablaV18_(ctx, 'Operaciones'), profiles, ctxLeerTablaV18_(ctx, 'Sistemas'));
  const scopes = [
    { tipo: 'OPERACION', id: String(operation.operacion_id) },
    { tipo: 'PERFIL', id: profileId },
    { tipo: 'GENERAL', id: '' }
  ].filter(scope => scope.tipo !== 'PERFIL' || scope.id);
  for (const scope of scopes) {
    const match = rules.filter(rule => rule.activo === true && String(rule.alcance_tipo).trim().toUpperCase() === scope.tipo && String(rule.alcance_id || '').trim() === scope.id && String(rule.proveedor_codigo || '').trim().toUpperCase() === BAJA_PROVEEDOR_V19_CODIGO_);
    if (match.length > 1) throw new Error('Configuración ambigua del procedimiento de baja externa para ' + operation.operacion_id + '.');
    if (!match.length) continue;
    return { rule: match[0], scope: scope.tipo, scopeId: scope.id, applies: match[0].aplicable === true,
      systems: match[0].aplicable === true ? bajaProveedorV19ParsearSistemas_(match[0].sistemas_ids_json, 'Regla ' + match[0].regla_proveedor_id) : [] };
  }
  throw new Error('Falta configurar expresamente la aplicabilidad del procedimiento Argentina/franquiciante para ' + operation.operacion_id + '.');
}

function bajaProveedorV19ResolverConfiguracion_(ctx, movement, rulesOverride) {
  const operation = ctxPorIndiceV18_(ctx, 'Operaciones', 'operacion_id', movement.operacion_id);
  if (!operation || operation.activa !== true) throw new Error('La operación del movimiento no está activa.');
  const rules = rulesOverride || ctxLeerTablaV18_(ctx, 'ReglasProveedor');
  return bajaProveedorV19ResolverConfiguracionDesdeReglas_(ctx, operation, rules);
}

function bajaProveedorV19Recurso_(ctx, movement, systemIds) {
  const ids = new Set(systemIds);
  const accesses = ctxLeerTablaV18_(ctx, 'Accesos').filter(row => String(row.persona_id) === String(movement.persona_id) && ids.has(String(row.sistema_id)));
  const seen = new Set();
  accesses.forEach(row => {
    if (!row.acceso_id || seen.has(String(row.acceso_id))) throw new Error('Accesos contiene un identificador vacío o duplicado para un sistema cubierto.');
    seen.add(String(row.acceso_id));
  });
  const ledger = ctxLeerTablaV18_(ctx, 'ContinuidadAccesos').filter(row => String(row.movimiento_baja_id) === String(movement.movimiento_id));
  const ledgerByAccess = new Map();
  ledger.forEach(row => {
    const id = String(row.acceso_id || '');
    if (ledgerByAccess.has(id)) throw new Error('ContinuidadAccesos tiene seguimiento duplicado para una cuenta.');
    ledgerByAccess.set(id, row);
  });
  const conflicts = accesses.filter(access => {
    const continuity = ledgerByAccess.get(String(access.acceso_id));
    return continuity && ['SOLICITADA', 'EN_CONTINUIDAD'].includes(String(continuity.estado_continuidad || ''));
  });
  const risks = accesses.filter(access => {
    const continuity = ledgerByAccess.get(String(access.acceso_id));
    return !continuity || continuity.estado_aseguramiento !== 'ASEGURADO';
  }).map(access => ({ acceso_id: String(access.acceso_id), sistema_id: String(access.sistema_id), estado_acceso: String(access.estado || '') }));
  return { accesses, conflicts, risks };
}

function bajaProveedorV19Ejecutar_(movementId, action, callback) {
  return continuidadV19EjecutarMutacion_(movementId, action, (ctx, movement, profile, now) => {
    const config = bajaProveedorV19ResolverConfiguracion_(ctx, movement);
    if (!config.applies) throw new Error('El procedimiento Argentina/franquiciante está configurado como no aplicable para esta operación.');
    return callback(ctx, movement, profile, now, config);
  });
}

function bajaProveedorV19Ticket_(ctx, movementId) {
  const matches = ctxFilasPorIndiceV18_(ctx, 'SolicitudesBajaExterna', 'movimiento_id', movementId);
  if (matches.length > 1) throw new Error('Hay más de un ticket de baja conjunta para el mismo movimiento.');
  return matches[0] || null;
}

function bajaProveedorV19Snapshot_(row) {
  return Object.fromEntries(DB.SolicitudesBajaExterna.filter(key => !key.startsWith('ultima_auditoria_') && !['ultima_accion', 'ultima_auditoria_id'].includes(key)).map(key => [key, row[key] == null ? '' : row[key]]));
}

function bajaProveedorV19AuditoriaPendiente_(row) {
  if (!row.ultima_auditoria_id) return null;
  return { evento_id: row.ultima_auditoria_id, fecha_hora: row.actualizado_at, usuario: row.actualizado_por,
    entidad: 'SOLICITUD_BAJA_EXTERNA', entidad_id: row.solicitud_id, accion: row.ultima_auditoria_accion,
    valor_anterior: row.ultima_auditoria_anterior_json || '', valor_nuevo: row.ultima_auditoria_nuevo_json || '', motivo: row.ultima_auditoria_motivo || '' };
}

function bajaProveedorV19RecuperarAuditoria_(ctx, ticket) {
  if (!ticket || !ticket.data.ultima_auditoria_id) return;
  const id = String(ticket.data.ultima_auditoria_id);
  if (!ctxLeerTablaV18_(ctx, 'Auditoria').some(row => String(row.evento_id) === id)) ctxInsertarFilasV18_(ctx, 'Auditoria', [bajaProveedorV19AuditoriaPendiente_(ticket.data)]);
}

function bajaProveedorV19Guardar_(ctx, profile, now, ticket, next, action, reason) {
  const previous = ticket && ticket.data;
  const before = previous ? bajaProveedorV19Snapshot_(previous) : {};
  const after = bajaProveedorV19Snapshot_(Object.assign({}, previous || {}, next));
  if (previous && JSON.stringify(before) === JSON.stringify(after)) return { cambios: 0, ticket: previous };
  const saved = Object.assign({}, previous || {}, next, { actualizado_at: now, actualizado_por: profile.email, ultima_accion: action,
    ultima_auditoria_id: dbNuevoId_(), ultima_auditoria_accion: action, ultima_auditoria_anterior_json: JSON.stringify(before),
    ultima_auditoria_nuevo_json: JSON.stringify(after), ultima_auditoria_motivo: String(reason || '').trim().slice(0, 1000) });
  const event = { evento_id: saved.ultima_auditoria_id, fecha_hora: now, usuario: profile.email, entidad: 'SOLICITUD_BAJA_EXTERNA', entidad_id: saved.solicitud_id,
    accion: action, valor_anterior: JSON.stringify(before), valor_nuevo: JSON.stringify(after), motivo: saved.ultima_auditoria_motivo };
  const headers = ctxCabecerasV18_(ctx, 'SolicitudesBajaExterna');
  try {
    if (ticket) ctxEscribirRangoV18_(ctx, 'SolicitudesBajaExterna', ticket.rowNumber, 1, [headers.map(key => saved[key] == null ? '' : saved[key])]);
    else ctxInsertarFilasV18_(ctx, 'SolicitudesBajaExterna', [saved]);
  } catch (error) {
    throw new Error('No se pudo confirmar la escritura del ticket. Revise el registro antes de reintentar.');
  }
  try { ctxInsertarFilasV18_(ctx, 'Auditoria', [event]); }
  catch (error) { throw new Error('El ticket quedó persistido, pero su auditoría requiere recuperación; reintente la misma operación.'); }
  return { cambios: 1, ticket: saved };
}

function bajaProveedorV19ValidarReferencia_(ctx, reference, currentId) {
  const value = String(reference || '').trim();
  if (!value || value.length > 150) throw new Error('La referencia externa del ticket es obligatoria y debe tener hasta 150 caracteres.');
  const duplicate = ctxLeerTablaV18_(ctx, 'SolicitudesBajaExterna').some(row => String(row.referencia_externa || '').trim() === value && String(row.solicitud_id) !== String(currentId || ''));
  if (duplicate) throw new Error('La referencia externa ya está asociada a otra solicitud.');
  return value;
}

function bajaProveedorV19ValidarDestinatario_(ctx, movement, email) {
  const normalized = authNormalizarEmail_(String(email || ''));
  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new Error('El destinatario de redireccionamiento debe ser un usuario autorizado de la aplicación.');
  const user = authConstruirPerfilContextoV18_(ctx, normalized);
  if (!user.permisos.some(permission => permission.operacion_id === '*' || permission.operacion_id === movement.operacion_id || (permission.rol === 'ADMIN' && permission.operacion_id === '*'))) throw new Error('El destinatario no tiene alcance sobre la operación.');
  return normalized;
}

function bajaProveedorV19CrearBorrador_(movementId) {
  return bajaProveedorV19Ejecutar_(movementId, 'PREPARAR_BAJA_CONJUNTA', (ctx, movement, profile, now, config) => {
    const existing = bajaProveedorV19Ticket_(ctx, movement.movimiento_id);
    if (existing) {
      bajaProveedorV19RecuperarAuditoria_(ctx, existing);
      return { cambios: 0, solicitud_id: existing.data.solicitud_id, estado_ticket: existing.data.estado_ticket };
    }
    if (!config.applies) throw new Error('El procedimiento no aplica.');
    const resources = bajaProveedorV19Recurso_(ctx, movement, config.systems);
    const row = Object.fromEntries(DB.SolicitudesBajaExterna.map(key => [key, '']));
    Object.assign(row, { solicitud_id: dbNuevoId_(), movimiento_id: movement.movimiento_id, persona_id: movement.persona_id,
      operacion_id: movement.operacion_id, proveedor_codigo: BAJA_PROVEEDOR_V19_CODIGO_, sistemas_ids_json: JSON.stringify(config.systems),
      estado_ticket: 'PREPARACION', estado_baja_externa: 'PENDIENTE', estado_redireccion: 'PENDIENTE_DECISION',
      riesgos_accesos_no_asegurados_json: JSON.stringify(resources.risks), creado_at: now, creado_por: profile.email });
    const result = bajaProveedorV19Guardar_(ctx, profile, now, null, row, 'CREAR_BORRADOR_BAJA_CONJUNTA', 'Preparación de un único ticket conjunto; sistemas completos configurados.');
    return { cambios: result.cambios, solicitud_id: result.ticket.solicitud_id, estado_ticket: result.ticket.estado_ticket, sistemas: config.systems.slice(), conflictos_continuidad: resources.conflicts.length };
  });
}

function bajaProveedorV19ActualizarBorrador_(movementId, input) {
  return bajaProveedorV19Ejecutar_(movementId, 'PREPARAR_BAJA_CONJUNTA', (ctx, movement, profile, now, config) => {
    const ticket = bajaProveedorV19Ticket_(ctx, movement.movimiento_id);
    if (!ticket || ticket.data.estado_ticket !== 'PREPARACION') throw new Error('Solo se puede editar un ticket en preparación.');
    const data = input || {};
    const decision = String(data.decision_redireccion || '').trim().toUpperCase();
    if (!['SI', 'NO'].includes(decision)) throw new Error('Debe indicar expresamente si solicita redireccionamiento.');
    const recipient = decision === 'SI' ? bajaProveedorV19ValidarDestinatario_(ctx, movement, data.destinatario_email) : '';
    const note = String(data.observaciones_redireccion || '').trim();
    if (note.length > 1000) throw new Error('Las observaciones no pueden exceder 1000 caracteres ni incluir credenciales o contenido de correo.');
    if (decision === 'NO' && note) throw new Error('Las observaciones de redireccionamiento requieren que se haya elegido SI.');
    const currentConfig = JSON.stringify(config.systems);
    if (currentConfig !== String(ticket.data.sistemas_ids_json || '')) throw new Error('La configuración de sistemas cambió desde que se creó el borrador; revise el procedimiento y vuelva a prepararlo.');
    const next = Object.assign({}, ticket.data, { decision_redireccion: decision, destinatario_id: recipient, destinatario_email: recipient,
      observaciones_redireccion: note, estado_redireccion: decision === 'SI' ? 'PENDIENTE' : 'NO_APLICA' });
    bajaProveedorV19RecuperarAuditoria_(ctx, ticket);
    const result = bajaProveedorV19Guardar_(ctx, profile, now, ticket, next, 'ACTUALIZAR_BORRADOR_BAJA_CONJUNTA', 'Actualización de preparación del ticket.');
    return { cambios: result.cambios, solicitud_id: ticket.data.solicitud_id, estado_ticket: result.ticket.estado_ticket };
  });
}

function bajaProveedorV19RegistrarEnviado_(movementId, reference) {
  return bajaProveedorV19Ejecutar_(movementId, 'REGISTRAR_TICKET_BAJA_CONJUNTA', (ctx, movement, profile, now, config) => {
    const ticket = bajaProveedorV19Ticket_(ctx, movement.movimiento_id);
    if (!ticket) throw new Error('Primero debe preparar el ticket conjunto.');
    if (ticket.data.estado_ticket !== 'PREPARACION') {
      if (String(ticket.data.referencia_externa || '') === String(reference || '').trim()) {
        bajaProveedorV19RecuperarAuditoria_(ctx, ticket);
        return { cambios: 0, estado_ticket: ticket.data.estado_ticket };
      }
      throw new Error('El ticket ya fue registrado; use la operación auditada de corrección si la referencia debe cambiar.');
    }
    const row = ticket.data;
    if (!['SI', 'NO'].includes(row.decision_redireccion) || (row.decision_redireccion === 'SI' && !row.destinatario_email)) throw new Error('Complete la decisión de redireccionamiento y su destinatario antes de registrar el envío.');
    if (JSON.stringify(config.systems) !== String(row.sistemas_ids_json || '')) throw new Error('La configuración aplicable cambió; no se registrará un ticket con una lista obsoleta.');
    const resources = bajaProveedorV19Recurso_(ctx, movement, config.systems);
    if (resources.conflicts.length) throw new Error('No se puede registrar la baja conjunta: una o más cuentas tienen conservación solicitada o activa. Resuelva el conflicto de manera autorizada; no se enviará una solicitud parcial.');
    const validatedReference = bajaProveedorV19ValidarReferencia_(ctx, reference, row.solicitud_id);
    const next = Object.assign({}, row, { estado_ticket: 'ENVIADA', referencia_externa: validatedReference, solicitado_at: now,
      solicitado_por: profile.email, estado_baja_externa: 'PENDIENTE', estado_redireccion: row.decision_redireccion === 'SI' ? 'PENDIENTE' : 'NO_APLICA',
      riesgos_accesos_no_asegurados_json: JSON.stringify(resources.risks) });
    bajaProveedorV19RecuperarAuditoria_(ctx, ticket);
    const result = bajaProveedorV19Guardar_(ctx, profile, now, ticket, next, 'REGISTRAR_TICKET_ENVIADO', 'El ticket fue enviado manualmente por el usuario; no se llamó a un proveedor.');
    return { cambios: result.cambios, estado_ticket: result.ticket.estado_ticket, riesgos_no_asegurados: resources.risks.length };
  });
}

function bajaProveedorV19RegistrarSeguimiento_(movementId, note, incidence) {
  const isIncidence = incidence === true;
  const action = isIncidence ? 'REGISTRAR_INCIDENCIA_TICKET_BAJA' : 'SEGUIR_TICKET_BAJA_CONJUNTA';
  return bajaProveedorV19Ejecutar_(movementId, action, (ctx, movement, profile, now) => {
    const ticket = bajaProveedorV19Ticket_(ctx, movement.movimiento_id);
    if (!ticket || !['ENVIADA', 'EN_SEGUIMIENTO', 'INCIDENCIA'].includes(ticket.data.estado_ticket)) throw new Error('El ticket todavía no está enviado.');
    const text = String(note || '').trim();
    if (!text || text.length > 1000) throw new Error('El seguimiento requiere una nota breve, sin credenciales ni contenido de correo.');
    const next = Object.assign({}, ticket.data, { estado_ticket: isIncidence ? 'INCIDENCIA' : 'EN_SEGUIMIENTO',
      incidencia_actual: isIncidence ? text : '', observaciones_ticket: text });
    bajaProveedorV19RecuperarAuditoria_(ctx, ticket);
    const result = bajaProveedorV19Guardar_(ctx, profile, now, ticket, next, isIncidence ? 'REGISTRAR_INCIDENCIA' : 'REGISTRAR_SEGUIMIENTO', text);
    return { cambios: result.cambios, estado_ticket: result.ticket.estado_ticket };
  });
}

function bajaProveedorV19ConfirmarBaja_(movementId) {
  return bajaProveedorV19Ejecutar_(movementId, 'CONFIRMAR_BAJA_CONJUNTA', (ctx, movement, profile, now) => {
    const ticket = bajaProveedorV19Ticket_(ctx, movement.movimiento_id);
    if (!ticket || !['ENVIADA', 'EN_SEGUIMIENTO'].includes(ticket.data.estado_ticket)) throw new Error('La baja solo puede confirmarse después del envío manual y mientras el ticket esté en seguimiento.');
    if (ticket.data.estado_baja_externa === 'CONFIRMADA') {
      bajaProveedorV19RecuperarAuditoria_(ctx, ticket);
      return { cambios: 0, estado_baja_externa: 'CONFIRMADA' };
    }
    const next = Object.assign({}, ticket.data, { estado_baja_externa: 'CONFIRMADA', baja_confirmada_at: now, baja_confirmada_por: profile.email });
    bajaProveedorV19RecuperarAuditoria_(ctx, ticket);
    const result = bajaProveedorV19Guardar_(ctx, profile, now, ticket, next, 'CONFIRMAR_BAJA_PROVEEDOR', 'Confirmación externa registrada manualmente.');
    return { cambios: result.cambios, estado_baja_externa: result.ticket.estado_baja_externa, estado_redireccion: result.ticket.estado_redireccion };
  });
}

function bajaProveedorV19ConfirmarRedireccion_(movementId) {
  return bajaProveedorV19Ejecutar_(movementId, 'CONFIRMAR_REDIRECCION_CORREO', (ctx, movement, profile, now) => {
    const ticket = bajaProveedorV19Ticket_(ctx, movement.movimiento_id);
    if (!ticket || !['ENVIADA', 'EN_SEGUIMIENTO'].includes(ticket.data.estado_ticket)) throw new Error('El redireccionamiento solo puede confirmarse después del envío manual.');
    if (ticket.data.decision_redireccion !== 'SI') throw new Error('El redireccionamiento es NO_APLICA porque no fue solicitado.');
    if (ticket.data.estado_redireccion === 'CONFIRMADA') {
      bajaProveedorV19RecuperarAuditoria_(ctx, ticket);
      return { cambios: 0, estado_redireccion: 'CONFIRMADA' };
    }
    const next = Object.assign({}, ticket.data, { estado_redireccion: 'CONFIRMADA', redireccion_confirmada_at: now, redireccion_confirmada_por: profile.email });
    bajaProveedorV19RecuperarAuditoria_(ctx, ticket);
    const result = bajaProveedorV19Guardar_(ctx, profile, now, ticket, next, 'CONFIRMAR_REDIRECCION_PROVEEDOR', 'Confirmación externa de redireccionamiento registrada manualmente.');
    return { cambios: result.cambios, estado_baja_externa: result.ticket.estado_baja_externa, estado_redireccion: result.ticket.estado_redireccion };
  });
}

function bajaProveedorV19CorregirTicket_(movementId, input) {
  return bajaProveedorV19Ejecutar_(movementId, 'SEGUIR_TICKET_BAJA_CONJUNTA', (ctx, movement, profile, now) => {
    const ticket = bajaProveedorV19Ticket_(ctx, movement.movimiento_id);
    if (!ticket || ticket.data.estado_ticket === 'PREPARACION') throw new Error('Solo se corrigen datos de un ticket ya enviado.');
    const data = input || {};
    const reason = String(data.motivo || '').trim();
    if (!reason || reason.length > 1000) throw new Error('La corrección requiere un motivo documentado.');
    const next = Object.assign({}, ticket.data);
    if (Object.prototype.hasOwnProperty.call(data, 'referencia_externa')) next.referencia_externa = bajaProveedorV19ValidarReferencia_(ctx, data.referencia_externa, ticket.data.solicitud_id);
    if (Object.prototype.hasOwnProperty.call(data, 'observaciones_redireccion')) {
      if (ticket.data.decision_redireccion !== 'SI') throw new Error('No se puede agregar redireccionamiento a un ticket enviado sin esa opción.');
      if (ticket.data.estado_redireccion === 'CONFIRMADA') throw new Error('El redireccionamiento ya fue confirmado; no se puede cambiar su destinatario sin un proceso explícito de corrección del proveedor.');
      const recipient = bajaProveedorV19ValidarDestinatario_(ctx, movement, data.destinatario_email);
      next.destinatario_id = recipient; next.destinatario_email = recipient;
      next.observaciones_redireccion = String(data.observaciones_redireccion || '').trim();
      if (next.observaciones_redireccion.length > 1000) throw new Error('Las observaciones exceden 1000 caracteres.');
      if (ticket.data.estado_redireccion === 'NO_APLICA') throw new Error('No se puede modificar una decisión de redireccionamiento enviada sin una corrección explícita del proveedor.');
    }
    bajaProveedorV19RecuperarAuditoria_(ctx, ticket);
    const result = bajaProveedorV19Guardar_(ctx, profile, now, ticket, next, 'CORREGIR_DATOS_TICKET', reason);
    return { cambios: result.cambios, estado_ticket: result.ticket.estado_ticket };
  });
}

function bajaProveedorV19Leer_(ctx, movementId) {
  const movement = continuidadV19Movimiento_(ctx, movementId);
  const profile = authPerfilContextoV18_(ctx);
  continuidadV19ExigirAcceso_(ctx, movement, profile);
  const ticket = bajaProveedorV19Ticket_(ctx, movement.movimiento_id);
  if (!ticket) return null;
  const row = Object.assign({}, ticket.data);
  return { solicitud_id: row.solicitud_id, movimiento_id: row.movimiento_id, operacion_id: row.operacion_id,
    proveedor_codigo: row.proveedor_codigo, sistemas_ids_json: row.sistemas_ids_json, estado_ticket: row.estado_ticket,
    referencia_externa: row.referencia_externa, solicitado_at: row.solicitado_at, solicitado_por: row.solicitado_por,
    decision_redireccion: row.decision_redireccion, destinatario_id: row.destinatario_id, destinatario_email: row.destinatario_email,
    observaciones_redireccion: row.observaciones_redireccion, observaciones_ticket: row.observaciones_ticket,
    estado_baja_externa: row.estado_baja_externa, baja_confirmada_at: row.baja_confirmada_at, baja_confirmada_por: row.baja_confirmada_por,
    estado_redireccion: row.estado_redireccion, redireccion_confirmada_at: row.redireccion_confirmada_at,
    redireccion_confirmada_por: row.redireccion_confirmada_por, riesgos_accesos_no_asegurados: bajaProveedorV19ParsearRiesgos_(row.riesgos_accesos_no_asegurados_json || '[]', 'Snapshot de riesgos') };
}

function diagnosticarBajasProveedorV19() {
  authExigirAdminGlobal_();
  const ctx = ctxCrearV18_();
  const errors = [];
  let rules = [], tickets = [], operations = [], systems = [], profiles = [];
  try {
    rules = ctxLeerTablaV18_(ctx, 'ReglasProveedor');
    tickets = ctxLeerTablaV18_(ctx, 'SolicitudesBajaExterna');
    operations = ctxLeerTablaV18_(ctx, 'Operaciones');
    systems = ctxLeerTablaV18_(ctx, 'Sistemas');
    profiles = ctxLeerTablaV18_(ctx, 'PerfilesProceso');
    bajaProveedorV19ValidarReglas_(rules, operations, profiles, systems);
    const movements = new Map(ctxLeerTablaV18_(ctx, 'Movimientos').map(row => [String(row.movimiento_id), row]));
    const seen = new Set();
    const requestIds = new Set();
    const references = new Set();
    const validTicketStates = ['PREPARACION', 'ENVIADA', 'EN_SEGUIMIENTO', 'INCIDENCIA'];
    tickets.forEach(row => {
      if (!row.solicitud_id || requestIds.has(String(row.solicitud_id)) || !row.movimiento_id || seen.has(String(row.movimiento_id))) errors.push('Ticket sin ID o duplicado por solicitud/movimiento.');
      requestIds.add(String(row.solicitud_id || ''));
      seen.add(String(row.movimiento_id || ''));
      const movement = movements.get(String(row.movimiento_id));
      if (!movement || movement.tipo !== 'OFFBOARDING' || movement.persona_id !== row.persona_id || movement.operacion_id !== row.operacion_id) errors.push('Ticket con referencia de movimiento/persona/operación inválida.');
      try {
        const ticketSystems = bajaProveedorV19ParsearSistemas_(row.sistemas_ids_json, 'Ticket ' + row.solicitud_id);
        if (BAJA_PROVEEDOR_V19_SISTEMAS_.some(id => !ticketSystems.includes(id))) errors.push('Ticket con un conjunto parcial o incompleto de sistemas.');
        ticketSystems.forEach(id => {
          const system = systems.find(item => String(item.sistema_id) === id);
          if (!system || system.administracion !== 'FRANQUICIANTE') errors.push('Ticket con sistema inexistente o no administrado por el proveedor.');
        });
      } catch (error) { errors.push(error.message); }
      if (!validTicketStates.includes(String(row.estado_ticket || '')) || !['PENDIENTE', 'CONFIRMADA'].includes(String(row.estado_baja_externa || '')) || !['PENDIENTE_DECISION', 'NO_APLICA', 'PENDIENTE', 'CONFIRMADA'].includes(String(row.estado_redireccion || ''))) errors.push('Ticket con estado fuera del catálogo permitido.');
      if (row.referencia_externa && references.has(String(row.referencia_externa).trim())) errors.push('Referencia externa duplicada.');
      if (row.referencia_externa) references.add(String(row.referencia_externa).trim());
      if (row.estado_ticket !== 'PREPARACION' && (!row.referencia_externa || !row.solicitado_at || !row.solicitado_por)) errors.push('Ticket registrado sin referencia, fecha o responsable de solicitud.');
      if (row.decision_redireccion === 'SI' && (!row.destinatario_email || row.estado_redireccion === 'NO_APLICA')) errors.push('Ticket con redireccionamiento solicitado sin destinatario o con estado contradictorio.');
      if (row.decision_redireccion === 'NO' && row.estado_ticket !== 'PREPARACION' && row.estado_redireccion !== 'NO_APLICA') errors.push('Redireccionamiento no solicitado debe quedar NO_APLICA.');
      if (row.estado_baja_externa === 'CONFIRMADA' && (!row.baja_confirmada_at || !row.baja_confirmada_por)) errors.push('Confirmación de baja sin fecha o responsable.');
      if (row.estado_redireccion === 'CONFIRMADA' && (!row.redireccion_confirmada_at || !row.redireccion_confirmada_por || row.decision_redireccion !== 'SI')) errors.push('Confirmación de redireccionamiento sin fecha, responsable o solicitud previa.');
      try { bajaProveedorV19ParsearRiesgos_(row.riesgos_accesos_no_asegurados_json || '[]', 'Ticket ' + row.solicitud_id); } catch (error) { errors.push(error.message); }
    });
  } catch (error) { errors.push(String(error.message || error)); }
  const effective = [];
  operations.forEach(operation => {
    try {
      const movement = { operacion_id: operation.operacion_id };
      const fakeCtx = ctx;
      const config = bajaProveedorV19ResolverConfiguracion_(fakeCtx, movement);
      effective.push({ operacion_id: operation.operacion_id, aplicable: config.applies, sistemas: config.systems });
    } catch (error) { errors.push(operation.operacion_id + ': ' + String(error.message || error)); }
  });
  const result = { solo_lectura: true, modelo_activo: procedimientosV19FlagActivo_(ctx), reglas: rules.length,
    tickets: tickets.length, operaciones: operations.length, sistemas_requeridos: BAJA_PROVEEDOR_V19_SISTEMAS_.slice(), efectivas: effective,
    errores: [...new Set(errors)], advertencias: procedimientosV19FlagActivo_(ctx) ? [] : ['PROCEDIMIENTOS_V19_ACTIVO=NO; no se pueden ejecutar mutaciones.'] };
  Logger.log(JSON.stringify(result));
  return result;
}
