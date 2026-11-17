/** Modelo y entrega manual V1.9. No instala triggers ni integra flujos de negocio. */
const NOTIFICACION_V19_EVENTOS = Object.freeze([
  'ALTA_CREADA', 'BAJA_CREADA', 'MOVIMIENTO_CANCELADO',
  'FECHA_EFECTIVA_CAMBIADA', 'MOVIMIENTO_BLOQUEADO_CRITICO',
  'INGRESO_CONFIRMADO', 'INGRESO_NO_REALIZADO', 'CANCELACION_INICIADA',
  'ALTA_PROXIMA_ACCESOS_PENDIENTES', 'BAJA_PROXIMA_ACCESOS_ACTIVOS',
  'TAREA_OBLIGATORIA_VENCIDA', 'SALIDA_EFECTIVA_CONFIRMADA'
]);
const NOTIFICACION_V19_DESTINATARIOS = Object.freeze([
  'AUDIENCIA', 'RESPONSABLE_MOVIMIENTO', 'RESPONSABLE_OPERATIVO',
  'RESPONSABLE_TAREA', 'RESPONSABLE_ACCESOS', 'RESPONSABLE_DESACTIVACION'
]);
const NOTIFICACION_V19_ESTADOS_EVENTO = Object.freeze(['PENDIENTE', 'PROCESANDO', 'PROCESADO', 'ERROR', 'DESCARTADO']);
const NOTIFICACION_V19_ORIGENES = Object.freeze(['NEGOCIO', 'ALERTA', 'PRUEBA']);
const NOTIFICACION_V19_ESTADOS = Object.freeze(['PENDIENTE', 'ENVIANDO', 'ENVIADA', 'ERROR', 'INCIERTA', 'DESCARTADA']);
const NOTIFICACION_V19_MAX_INTENTOS = 3;
const NOTIFICACION_V19_MAX_LOTE = 20;
const NOTIFICACION_V19_EMAIL_PRUEBA_ALLOWLIST_ = Object.freeze(['jaime.campos@prohygiene.com']);
const NOTIFICACION_V19_SALIDA_MAX_RACHA_PRIORITARIA_ = 3;
const NOTIFICACION_V19_SALIDA_OPERACIONES_OBJETIVO_DIAGNOSTICO_ = Object.freeze(['SV-SS', 'SV-SA', 'SV-SM', 'MX-AGS', 'MX-GPE', 'MX-01', 'MX-02']);
const NOTIFICACION_V19_RESIDUO_REGLA_ID_ = '26d34fbf-2c04-42fe-b65b-24da02eac547';
const NOTIFICACION_V19_UMBRAL_INCIERTA_MS = 20 * 60 * 1000;
const NOTIFICACION_V19_DATOS = Object.freeze({
  ALTA_CREADA: [], BAJA_CREADA: [],
  FECHA_EFECTIVA_CAMBIADA: ['fecha_anterior', 'fecha_nueva'],
  INGRESO_CONFIRMADO: ['fecha_programada', 'fecha_real', 'obligatorias_pendientes_count', 'accesos_habilitados_count', 'accesos_total_count', 'equipo_estado'],
  INGRESO_NO_REALIZADO: [],
  CANCELACION_INICIADA: ['motivo_codigo', 'accesos_pendientes_count', 'activos_pendientes_count'],
  MOVIMIENTO_CANCELADO: ['motivo_codigo'],
  MOVIMIENTO_BLOQUEADO_CRITICO: ['tarea_id', 'tarea_codigo'],
  ALTA_PROXIMA_ACCESOS_PENDIENTES: ['accesos_pendientes_count'],
  BAJA_PROXIMA_ACCESOS_ACTIVOS: ['accesos_activos_count'],
  TAREA_OBLIGATORIA_VENCIDA: ['fecha_vencimiento'],
  SALIDA_EFECTIVA_CONFIRMADA: ['confirmacion_id', 'fecha_salida_real', 'confirmado_at',
    'confirmado_por_usuario_id', 'confirmado_por_email', 'continuidad_estado_resumen']
});

function notificacionV19Error_(mensaje) { throw new Error('Notificaciones V1.9: ' + mensaje); }
function notificacionV19Texto_(valor) { return String(valor == null ? '' : valor).trim(); }
function notificacionV19Email_(valor) {
  const email = authNormalizarEmail_(valor);
  return email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}
function notificacionV19EmailUnicoEstricto_(valor) {
  if (typeof valor !== 'string') return '';
  const email = valor.trim().toLowerCase();
  return /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(email) ? email : '';
}
function notificacionV19AllowlistCorreoPruebaEstado_(configurado, allowlist) {
  const source = allowlist === undefined ? NOTIFICACION_V19_EMAIL_PRUEBA_ALLOWLIST_ : allowlist;
  const normalized = Array.isArray(source) ? source.map(notificacionV19EmailUnicoEstricto_).filter(Boolean) : [];
  const unique = [...new Set(normalized)];
  const configured = notificacionV19EmailUnicoEstricto_(configurado);
  const listReady = Array.isArray(source) && source.length > 0 && normalized.length === source.length && unique.length === source.length;
  return { allowlist_definida: listReady, destinatarios_autorizados_cantidad: listReady ? unique.length : 0,
    correo_configurado_autorizado: listReady && !!configured && unique.includes(configured),
    transporte_prueba_habilitado: listReady && !!configured && unique.includes(configured) };
}
function notificacionV19CorreoPruebaEntregaPermitida_(entrega, config) {
  if (!entrega || entrega.modo !== 'PRUEBA' || !config || config.modo !== 'PRUEBA') return false;
  const cfg = config.allowlistCorreoPrueba || notificacionV19AllowlistCorreoPruebaEstado_(config.emailPrueba);
  const configured = notificacionV19EmailUnicoEstricto_(config.emailPrueba);
  const recipient = notificacionV19EmailUnicoEstricto_(entrega.destinatario);
  return cfg.transporte_prueba_habilitado === true && !!configured && recipient === configured &&
    !entrega.cc && !entrega.bcc && !entrega.to;
}
function notificacionV19Activo_(valor) { return valor === true || String(valor).trim().toUpperCase() === 'SI'; }
function notificacionV19CodigoAudiencia_(valor) { return notificacionV19Texto_(valor).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, ''); }
function notificacionV19RequerirContexto_(ctx) { if (!ctx) notificacionV19Error_('se requiere contexto DB V1.8.'); }
function notificacionV19PorId_(ctx, tabla, campo, valor) { return ctxPorIndiceV18_(ctx, tabla, campo, valor); }

function notificacionV19ValidarAudiencia_(ctx, entrada) {
  notificacionV19RequerirContexto_(ctx);
  const codigo = notificacionV19CodigoAudiencia_(entrada.codigo);
  const nombre = notificacionV19Texto_(entrada.nombre);
  if (!codigo || !nombre || typeof entrada.activo !== 'boolean') notificacionV19Error_('audiencia requiere código, nombre y activo booleano.');
  const filas = ctxLeerTablaV18_(ctx, 'Audiencias');
  if (filas.some(r => notificacionV19CodigoAudiencia_(r.codigo) === codigo && r.audiencia_id !== entrada.audiencia_id)) notificacionV19Error_('código de audiencia duplicado.');
  return { ...entrada, codigo, nombre };
}

function notificacionV19ValidarMiembro_(ctx, entrada) {
  notificacionV19RequerirContexto_(ctx);
  const audienciaId = notificacionV19Texto_(entrada.audiencia_id);
  const email = notificacionV19Email_(entrada.email);
  const alcance = notificacionV19Texto_(entrada.alcance_tipo).toUpperCase();
  const operacionId = notificacionV19Texto_(entrada.operacion_id);
  if (!notificacionV19PorId_(ctx, 'Audiencias', 'audiencia_id', audienciaId)) notificacionV19Error_('audiencia inexistente.');
  if (!email) notificacionV19Error_('email inválido.');
  if (typeof entrada.activo !== 'boolean') notificacionV19Error_('activo debe ser booleano.');
  if (alcance === 'GLOBAL' && operacionId) notificacionV19Error_('un miembro GLOBAL no puede tener operación.');
  if (alcance === 'OPERACION' && (!operacionId || !notificacionV19PorId_(ctx, 'Operaciones', 'operacion_id', operacionId))) notificacionV19Error_('operación del miembro inexistente o vacía.');
  if (!['GLOBAL', 'OPERACION'].includes(alcance)) notificacionV19Error_('alcance_tipo inválido.');
  if (ctxLeerTablaV18_(ctx, 'MiembrosAudiencia').some(r => r.miembro_id !== entrada.miembro_id && r.audiencia_id === audienciaId && notificacionV19Email_(r.email) === email && r.alcance_tipo === alcance && notificacionV19Texto_(r.operacion_id) === operacionId)) notificacionV19Error_('miembro duplicado.');
  return { ...entrada, audiencia_id: audienciaId, email, alcance_tipo: alcance, operacion_id: operacionId };
}

function notificacionV19ValidarRegla_(ctx, entrada) {
  notificacionV19RequerirContexto_(ctx);
  const evento = notificacionV19Texto_(entrada.evento_codigo).toUpperCase();
  const tipo = notificacionV19Texto_(entrada.destinatario_tipo).toUpperCase();
  const canal = notificacionV19Texto_(entrada.canal).toUpperCase();
  const referencia = notificacionV19Texto_(entrada.destinatario_ref);
  const operacion = notificacionV19Texto_(entrada.operacion_id);
  if (!NOTIFICACION_V19_EVENTOS.includes(evento)) notificacionV19Error_('evento desconocido.');
  if (!NOTIFICACION_V19_DESTINATARIOS.includes(tipo)) notificacionV19Error_('tipo de destinatario desconocido.');
  if (canal !== 'EMAIL') notificacionV19Error_('canal desconocido.');
  if (typeof entrada.activo !== 'boolean') notificacionV19Error_('activo debe ser booleano.');
  if (tipo === 'AUDIENCIA' && (!referencia || !notificacionV19PorId_(ctx, 'Audiencias', 'audiencia_id', referencia))) notificacionV19Error_('audiencia referenciada inexistente.');
  if (operacion && operacion !== '*' && !notificacionV19PorId_(ctx, 'Operaciones', 'operacion_id', operacion)) notificacionV19Error_('operación de regla inexistente.');
  return { ...entrada, evento_codigo: evento, destinatario_tipo: tipo, destinatario_ref: referencia, operacion_id: operacion, canal };
}

function notificacionV19ValidarEvento_(ctx, entrada) {
  notificacionV19RequerirContexto_(ctx);
  const codigo = notificacionV19Texto_(entrada.evento_codigo).toUpperCase();
  if (!NOTIFICACION_V19_EVENTOS.includes(codigo)) notificacionV19Error_('evento desconocido.');
  const operacion = notificacionV19Texto_(entrada.operacion_id);
  if (!operacion || !notificacionV19PorId_(ctx, 'Operaciones', 'operacion_id', operacion)) notificacionV19Error_('operación inexistente.');
  const movimiento = notificacionV19Texto_(entrada.movimiento_id);
  const eventosMovimiento = ['ALTA_CREADA', 'BAJA_CREADA', 'MOVIMIENTO_CANCELADO', 'FECHA_EFECTIVA_CAMBIADA', 'MOVIMIENTO_BLOQUEADO_CRITICO', 'INGRESO_CONFIRMADO', 'INGRESO_NO_REALIZADO', 'CANCELACION_INICIADA', 'ALTA_PROXIMA_ACCESOS_PENDIENTES', 'BAJA_PROXIMA_ACCESOS_ACTIVOS', 'TAREA_OBLIGATORIA_VENCIDA', 'SALIDA_EFECTIVA_CONFIRMADA'];
  if (eventosMovimiento.includes(codigo) && !movimiento) notificacionV19Error_('movimiento_id es requerido para este evento.');
  const alerta = notificacionV19Texto_(entrada.alerta_id);
  if (['ALTA_PROXIMA_ACCESOS_PENDIENTES', 'BAJA_PROXIMA_ACCESOS_ACTIVOS', 'TAREA_OBLIGATORIA_VENCIDA'].includes(codigo) && !alerta) notificacionV19Error_('evento de alerta requiere alerta_id.');
  const datos = entrada.datos_json == null ? {} : (typeof entrada.datos_json === 'string' ? JSON.parse(entrada.datos_json) : entrada.datos_json);
  if (!datos || Array.isArray(datos) || typeof datos !== 'object') notificacionV19Error_('datos_json debe ser un objeto.');
  const permitidos = NOTIFICACION_V19_DATOS[codigo];
  Object.keys(datos).forEach(k => { if (!permitidos.includes(k)) notificacionV19Error_('campo no permitido en datos_json: ' + k); });
  if (codigo === 'FECHA_EFECTIVA_CAMBIADA' && (!notificacionV19FechaISOValida_(datos.fecha_anterior) || !notificacionV19FechaISOValida_(datos.fecha_nueva))) notificacionV19Error_('se requieren fecha_anterior y fecha_nueva válidas (YYYY-MM-DD).');
  if (codigo === 'INGRESO_CONFIRMADO' && (!notificacionV19FechaISOValida_(datos.fecha_programada) || !notificacionV19FechaISOValida_(datos.fecha_real))) notificacionV19Error_('se requieren fecha_programada y fecha_real válidas.');
  if (codigo === 'INGRESO_CONFIRMADO') {
    ['obligatorias_pendientes_count', 'accesos_habilitados_count', 'accesos_total_count'].forEach(k => {
      if (datos[k] !== undefined && (!Number.isInteger(Number(datos[k])) || Number(datos[k]) < 0)) notificacionV19Error_('cantidad de preparación inválida.');
    });
    if (datos.equipo_estado !== undefined && !['ASIGNADO', 'PENDIENTE', 'IDENTIFICADOR_PENDIENTE', 'INCOMPLETO', 'AMBIGUO', 'NO_REQUERIDO'].includes(datos.equipo_estado)) notificacionV19Error_('estado de equipo inválido.');
    if (datos.accesos_habilitados_count !== undefined && datos.accesos_total_count !== undefined && Number(datos.accesos_habilitados_count) > Number(datos.accesos_total_count)) notificacionV19Error_('cantidad de accesos habilitados inválida.');
  }
  if (codigo === 'TAREA_OBLIGATORIA_VENCIDA' && (!notificacionV19Texto_(entrada.tarea_id) || !notificacionV19FechaISOValida_(datos.fecha_vencimiento))) notificacionV19Error_('evento de tarea requiere tarea_id y fecha_vencimiento válida.');
  if (codigo === 'SALIDA_EFECTIVA_CONFIRMADA' &&
      (!notificacionV19Texto_(datos.confirmacion_id) || !notificacionV19FechaISOValida_(datos.fecha_salida_real) ||
       !salidaEfectivaV19TimestampValido_(datos.confirmado_at) || !notificacionV19Texto_(datos.confirmado_por_usuario_id) ||
       !notificacionV19Email_(datos.confirmado_por_email) || !notificacionV19Texto_(datos.continuidad_estado_resumen))) {
    notificacionV19Error_('el evento de salida efectiva requiere referencia y snapshot completo de confirmación.');
  }
  ['accesos_pendientes_count', 'accesos_activos_count', 'activos_pendientes_count'].forEach(k => {
    if (datos[k] !== undefined && (!Number.isInteger(Number(datos[k])) || Number(datos[k]) < 0)) notificacionV19Error_('cantidad de accesos inválida.');
  });
  const dedupe = notificacionV19Texto_(entrada.dedupe_key);
  if (!dedupe) notificacionV19Error_('dedupe_key es obligatorio.');
  const origen = notificacionV19Texto_(entrada.origen || 'PRUEBA').toUpperCase();
  if (!NOTIFICACION_V19_ORIGENES.includes(origen)) notificacionV19Error_('origen de evento inválido.');
  if (entrada.estado && entrada.estado !== 'PENDIENTE') notificacionV19Error_('los eventos nuevos deben iniciar PENDIENTE.');
  return { ...entrada, evento_codigo: codigo, movimiento_id: movimiento, operacion_id: operacion, tarea_id: notificacionV19Texto_(entrada.tarea_id), alerta_id: alerta, datos_json: JSON.stringify(datos), dedupe_key: dedupe, origen, estado: 'PENDIENTE', intentos: 0 };
}

function notificacionV19CrearEvento_(ctx, entrada) {
  const evento = notificacionV19ValidarEvento_(ctx, entrada);
  if (evento.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_) {
    notificacionV19Error_('SALIDA_EFECTIVA_CONFIRMADA requiere el productor que valida los cuatro campos y la auditoría persistida.');
  }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) notificacionV19Error_('no se pudo adquirir el lock para deduplicar.');
  try {
    const existente = ctxLeerTablaV18_(ctx, 'EventosNotificacion').find(e => e.dedupe_key === evento.dedupe_key);
    if (existente) return { creado: false, evento: existente };
    if (evento.evento_id && ctxLeerTablaV18_(ctx, 'EventosNotificacion').some(e => e.evento_id === evento.evento_id)) notificacionV19Error_('evento_id duplicado.');
    evento.evento_id = evento.evento_id || dbNuevoId_();
    evento.creado_en = evento.creado_en || new Date();
    evento.procesado_en = evento.procesado_en || '';
    evento.ultimo_error = evento.ultimo_error || '';
    notificacionV19InsertarFilasLogicas_(ctx, 'EventosNotificacion', [evento]);
    return { creado: true, evento };
  } finally { lock.releaseLock(); }
}

function notificacionV19EncolarNegocioSeguro_(ctx, entrada) {
  try {
    const resultado = notificacionV19CrearEvento_(ctx, { ...entrada, origen: 'NEGOCIO' });
    return { ok: true, creado: resultado.creado, evento_id: resultado.evento.evento_id };
  } catch (error) {
    Logger.log('Notificaciones V1.9: evento de negocio no encolado (' + notificacionV19SanitizarError_(error) + ').');
    return { ok: false, error: notificacionV19SanitizarError_(error) };
  }
}

const NOTIFICACION_V19_SALIDA_EVENTO_ = 'SALIDA_EFECTIVA_CONFIRMADA';
const NOTIFICACION_V19_SALIDA_DEDUPE_PREFIX_ = 'NEGOCIO:SALIDA_EFECTIVA:';

function notificacionV19SalidaEstadoContinuidad_(ctx, movimientoId) {
  const rows = ctxLeerTablaV18_(ctx, 'ContinuidadAccesos').filter(row => String(row.movimiento_baja_id || '') === movimientoId);
  if (!rows.length) return 'SIN_SOLICITUD';
  const validStates = ['NO_SOLICITADA', 'SOLICITADA', 'EN_CONTINUIDAD', 'RECHAZADA', 'LIBERADA'];
  const validAuth = ['NO_REQUERIDA', 'PENDIENTE', 'AUTORIZADA', 'RECHAZADA'];
  const pairs = [];
  for (const row of rows) {
    const state = String(row.estado_continuidad || '').trim();
    const auth = String(row.estado_autorizacion || '').trim();
    if (!validStates.includes(state) || !validAuth.includes(auth)) return 'REQUIERE_REVISION';
    pairs.push(state + '/' + auth);
  }
  return [...new Set(pairs)].sort().join('|');
}

/** Reconstituye únicamente evidencia explícita de B2B; no infiere por estado laboral ni fecha prevista. */
function notificacionV19SalidaValidarConfirmacionPersistida_(ctx, movimiento) {
  const move = movimiento || {};
  const fields = [move.fecha_salida_real_confirmada, move.salida_efectiva_confirmada_por_usuario_id,
    move.salida_efectiva_confirmada_por_email, move.salida_efectiva_confirmada_at];
  const present = fields.map(value => value !== '' && value !== null && value !== undefined);
  if (!present.some(Boolean)) return { estado: 'SIN_CONFIRMACION' };
  if (!present.every(Boolean)) return { estado: 'CONFIRMACION_PARCIAL', motivo: 'Campos explícitos de confirmación incompletos.' };
  if (move.tipo !== 'OFFBOARDING' || !move.movimiento_id || !move.operacion_id) {
    return { estado: 'CONFIRMACION_INVALIDA', motivo: 'Movimiento u operación no corresponden a una salida efectiva.' };
  }
  try { salidaEfectivaV19ValidarSnapshotGestionado_(move); }
  catch (error) { return { estado: 'CONFIRMACION_INVALIDA', motivo: 'Snapshot V1.9 inválido.' }; }
  const fecha = salidaEfectivaV19FechaAlmacenadaISO_(move.fecha_salida_real_confirmada);
  const actorId = String(move.salida_efectiva_confirmada_por_usuario_id || '').trim();
  const email = authNormalizarEmail_(String(move.salida_efectiva_confirmada_por_email || ''));
  const timestamp = salidaEfectivaV19TimestampISO_(move.salida_efectiva_confirmada_at);
  if (!salidaEfectivaV19FechaISOValida_(fecha) || !actorId || !notificacionV19Email_(email) || !timestamp) {
    return { estado: 'CONFIRMACION_INVALIDA', motivo: 'Snapshot nominativo o fechas inválidas.' };
  }
  const confirmationId = salidaEfectivaV19IdAuditoria_('CONFIRMADA', move.movimiento_id);
  const auditRows = ctxLeerTablaV18_(ctx, 'Auditoria').filter(row => row.evento_id === confirmationId);
  if (auditRows.length !== 1) return { estado: 'CONFIRMACION_INVALIDA', motivo: 'La auditoría determinista no es única.' };
  const audit = auditRows[0];
  let data;
  try { data = JSON.parse(String(audit.valor_nuevo || '{}')); } catch (_) { data = null; }
  if (audit.accion !== 'CONFIRMAR_SALIDA_EFECTIVA' || audit.entidad !== 'MOVIMIENTO' ||
      audit.entidad_id !== move.movimiento_id || authNormalizarEmail_(audit.usuario || '') !== email || !data ||
      data.fecha_salida_real !== fecha || String(data.usuario_id || '') !== actorId ||
      authNormalizarEmail_(data.email || '') !== email || data.persona_id !== move.persona_id ||
      salidaEfectivaV19TimestampISO_(data.confirmado_at) !== timestamp ||
      salidaEfectivaV19TimestampISO_(audit.fecha_hora) !== timestamp ||
      !['ACTIVO', 'INACTIVO'].includes(String(data.estado_laboral_persona_antes || '')) ||
      data.estado_laboral_persona_despues !== 'INACTIVO') {
    return { estado: 'CONFIRMACION_INVALIDA', motivo: 'La auditoría determinista contradice los campos persistidos.' };
  }
  const operationRows = ctxFilasPorIndiceV18_(ctx, 'Operaciones', 'operacion_id', move.operacion_id);
  if (operationRows.length !== 1) return { estado: 'CONFIRMACION_INVALIDA', motivo: 'La operación no es única.' };
  return { estado: 'CONFIRMACION_COMPLETA', movimiento: move, confirmacion_id: confirmationId,
    fecha_salida_real: fecha, confirmado_at: timestamp, confirmado_por_usuario_id: actorId,
    confirmado_por_email: email, continuidad_estado_resumen: notificacionV19SalidaEstadoContinuidad_(ctx, move.movimiento_id),
    transicion_laboral_pendiente: String(ctxFilasPorIndiceV18_(ctx, 'Personas', 'persona_id', move.persona_id)[0]?.data.estado_laboral || '').toUpperCase() !== 'INACTIVO' };
}

function notificacionV19SalidaEventoEsperado_(ctx, confirmacion) {
  const move = confirmacion.movimiento;
  return notificacionV19ValidarEvento_(ctx, {
    evento_id: 'EV19:SALIDA_EFECTIVA:' + move.movimiento_id,
    evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, movimiento_id: move.movimiento_id,
    operacion_id: move.operacion_id, datos_json: {
      confirmacion_id: confirmacion.confirmacion_id, fecha_salida_real: confirmacion.fecha_salida_real,
      confirmado_at: confirmacion.confirmado_at, confirmado_por_usuario_id: confirmacion.confirmado_por_usuario_id,
      confirmado_por_email: confirmacion.confirmado_por_email,
      continuidad_estado_resumen: confirmacion.continuidad_estado_resumen
    }, dedupe_key: NOTIFICACION_V19_SALIDA_DEDUPE_PREFIX_ + move.movimiento_id, origen: 'NEGOCIO'
  });
}

function notificacionV19SalidaPayloadCanonico_(event) {
  try {
    const parsed = typeof event.datos_json === 'string' ? JSON.parse(event.datos_json) : event.datos_json;
    return JSON.stringify(Object.keys(parsed || {}).sort().reduce((out, key) => { out[key] = parsed[key]; return out; }, {}));
  } catch (_) { return ''; }
}

function notificacionV19SalidaCoincideEvento_(actual, expected) {
  return actual.evento_id === expected.evento_id && actual.evento_codigo === expected.evento_codigo &&
    actual.movimiento_id === expected.movimiento_id && actual.operacion_id === expected.operacion_id &&
    !actual.tarea_id && !actual.alerta_id && actual.dedupe_key === expected.dedupe_key && actual.origen === 'NEGOCIO' &&
    notificacionV19SalidaPayloadCanonico_(actual) === notificacionV19SalidaPayloadCanonico_(expected) &&
    NOTIFICACION_V19_ESTADOS_EVENTO.includes(actual.estado);
}

/** Incluye filas físicas parciales que el lector lógico omite por carecer de evento_id. */
function notificacionV19SalidaCandidatosFisicos_(ctx, movimientoId, expected) {
  const sheet = ctxHojaV18_(ctx, 'EventosNotificacion');
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const width = DB.EventosNotificacion.length;
  const range = sheet.getRange(2, 1, lastRow - 1, width);
  const values = range.getValues();
  const formulas = range.getFormulas();
  const index = name => DB.EventosNotificacion.indexOf(name);
  const candidates = [];
  values.forEach((row, offset) => {
    const eventId = String(row[index('evento_id')] || '');
    const code = String(row[index('evento_codigo')] || '');
    const moveId = String(row[index('movimiento_id')] || '');
    const dedupe = String(row[index('dedupe_key')] || '');
    const match = dedupe === expected.dedupe_key || eventId === expected.evento_id ||
      (moveId === movimientoId && (code === expected.evento_codigo || !code)) ||
      (code === expected.evento_codigo && !moveId);
    if (!match) return;
    const record = {};
    DB.EventosNotificacion.forEach((name, column) => { record[name] = row[column]; });
    candidates.push({ rowNumber: offset + 2, data: record,
      has_formula: (formulas[offset] || []).some(value => String(value || '') !== '') });
  });
  return candidates;
}

function notificacionV19ExigirValidacionEventoFisica_(ctx, eventCode, rowNumber) {
  const sheet = ctxHojaV18_(ctx, 'EventosNotificacion');
  const column = DB.EventosNotificacion.indexOf('evento_codigo') + 1;
  const rule = sheet.getRange(rowNumber || 2, column, 1, 1).getDataValidation();
  if (!rule || typeof rule.getCriteriaType !== 'function' || typeof rule.getCriteriaValues !== 'function' ||
      String(rule.getCriteriaType()) !== 'VALUE_IN_LIST') {
    notificacionV19Error_('la validación física de EventosNotificacion.evento_codigo no permite verificar el código nuevo.');
  }
  const criteria = rule.getCriteriaValues() || [];
  const list = Array.isArray(criteria[0]) ? criteria[0] : [];
  if (!list.includes(eventCode)) notificacionV19Error_('la validación física de EventosNotificacion.evento_codigo aún no admite ' + eventCode + '.');
}

/** Debe llamarse solo bajo ScriptLock ya adquirido; nunca materializa ni despacha el evento. */
function notificacionV19EncolarSalidaEfectivaBajoLock_(ctx, movimientoId) {
  ctxInvalidarTablaV18_(ctx, 'Movimientos');
  const matches = ctxFilasPorIndiceV18_(ctx, 'Movimientos', 'movimiento_id', String(movimientoId || ''));
  if (matches.length !== 1) notificacionV19Error_('movimiento para salida efectiva inexistente o duplicado.');
  const confirmation = notificacionV19SalidaValidarConfirmacionPersistida_(ctx, matches[0].data);
  if (confirmation.estado !== 'CONFIRMACION_COMPLETA') notificacionV19Error_('no existe confirmación explícita válida; no se creará el evento.');
  const expected = notificacionV19SalidaEventoEsperado_(ctx, confirmation);
  const events = ctxLeerTablaV18_(ctx, 'EventosNotificacion');
  const related = notificacionV19SalidaCandidatosFisicos_(ctx, expected.movimiento_id, expected);
  if (related.length > 1) notificacionV19Error_('hay varios eventos candidatos para la confirmación; requiere revisión administrativa.');
  if (related.length === 1) {
    if (related[0].has_formula || !notificacionV19SalidaCoincideEvento_(related[0].data, expected)) notificacionV19Error_('el evento existente contiene fórmulas o contradice la confirmación persistida.');
    return { ok: true, creado: false, evento_id: related[0].data.evento_id, estado: related[0].data.estado };
  }
  if (events.some(event => event.evento_id === expected.evento_id)) notificacionV19Error_('evento_id determinista colisiona con otro registro.');
  const eventSheet = ctxHojaV18_(ctx, 'EventosNotificacion');
  const firstRow = Math.max(2, Number(ctx._rowBounds.EventosNotificacion.lastDataRow || 1) + 1);
  if (firstRow > eventSheet.getMaxRows()) notificacionV19Error_('la hoja EventosNotificacion no tiene filas físicas disponibles; no se expandirá automáticamente.');
  notificacionV19ExigirValidacionEventoFisica_(ctx, NOTIFICACION_V19_SALIDA_EVENTO_, firstRow);
  const now = new Date();
  const row = { ...expected, creado_en: now, procesado_en: '', ultimo_error: '', intentos: 0 };
  notificacionV19InsertarFilasLogicas_(ctx, 'EventosNotificacion', [row]);
  ctxInvalidarTablaV18_(ctx, 'EventosNotificacion');
  const after = ctxLeerTablaV18_(ctx, 'EventosNotificacion').filter(event => event.dedupe_key === expected.dedupe_key);
  if (after.length !== 1 || !notificacionV19SalidaCoincideEvento_(after[0], expected)) {
    notificacionV19Error_('la escritura del outbox no pudo verificarse; el reintento se resolverá por clave estable.');
  }
  return { ok: true, creado: true, evento_id: after[0].evento_id, estado: after[0].estado };
}

function notificacionV19EncolarSalidaEfectivaSeguro_(ctx, resultadoConfirmacion) {
  try {
    const movementId = String(resultadoConfirmacion && resultadoConfirmacion.movimiento_id || '').trim();
    if (!movementId) throw new Error('resultado de confirmación sin movimiento_id.');
    return { ...notificacionV19EncolarSalidaEfectivaBajoLock_(ctx, movementId), error: '' };
  } catch (error) {
    notificacionV19RegistrarFalloEncolado_(error);
    return { ok: false, error: notificacionV19SanitizarError_(error) };
  }
}

function notificacionV19DiagnosticarSalidaEfectiva_(ctx) {
  salidaEfectivaV19ExigirEsquema17_(ctx);
  const movements = ctxLeerTablaV18_(ctx, 'Movimientos').filter(move => move.tipo === 'OFFBOARDING' &&
    (String(move.perfil_proceso_id || '').trim() || String(move.procedimiento_snapshot_json || '').trim()));
  const result = { solo_lectura: true, evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, movimientos_gestionados: movements.length,
    sin_confirmacion: 0, confirmacion_parcial_o_invalida: 0, confirmacion_completa: 0, outbox_ausente: 0,
    outbox_correcto: 0, outbox_duplicado_o_contradictorio: 0, transicion_laboral_pendiente: 0,
    entregas: { pendientes: 0, enviando: 0, enviadas: 0, error: 0, inciertas: 0, descartadas: 0 },
    casos: [], casos_totales: 0, casos_omitidos: 0,
    estados_evento: { PENDIENTE: 0, PROCESANDO: 0, PROCESADO: 0, ERROR: 0, DESCARTADO: 0 },
    prioridad_urgente_soportada: true, despacho_automatico: false };
  const addCase = item => {
    result.casos_totales++;
    if (result.casos.length < 20) result.casos.push(item);
    else result.casos_omitidos++;
  };
  const events = ctxLeerTablaV18_(ctx, 'EventosNotificacion');
  const deliveries = ctxLeerTablaV18_(ctx, 'Notificaciones');
  events.filter(event => event.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_).forEach(event => {
    if (Object.prototype.hasOwnProperty.call(result.estados_evento, event.estado)) result.estados_evento[event.estado]++;
  });
  movements.forEach(move => {
    const confirmation = notificacionV19SalidaValidarConfirmacionPersistida_(ctx, move);
    if (confirmation.estado === 'SIN_CONFIRMACION') {
      result.sin_confirmacion++;
      if (events.some(event => event.movimiento_id === move.movimiento_id && event.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_)) {
        result.outbox_duplicado_o_contradictorio++;
        addCase({ movimiento_id: move.movimiento_id, estado: 'EVENTO_SIN_CONFIRMACION' });
      }
      return;
    }
    if (confirmation.estado !== 'CONFIRMACION_COMPLETA') {
      result.confirmacion_parcial_o_invalida++;
      addCase({ movimiento_id: move.movimiento_id, estado: confirmation.estado, motivo: confirmation.motivo });
      return;
    }
    result.confirmacion_completa++;
    if (confirmation.transicion_laboral_pendiente) result.transicion_laboral_pendiente++;
    const expected = notificacionV19SalidaEventoEsperado_(ctx, confirmation);
    const related = notificacionV19SalidaCandidatosFisicos_(ctx, expected.movimiento_id, expected);
    if (!related.length) { result.outbox_ausente++; addCase({ movimiento_id: move.movimiento_id, estado: 'CONFIRMACION_SIN_EVENTO' }); return; }
    if (related.length !== 1 || related[0].has_formula || !notificacionV19SalidaCoincideEvento_(related[0].data, expected)) {
      result.outbox_duplicado_o_contradictorio++;
      addCase({ movimiento_id: move.movimiento_id, estado: related.length > 1 ? 'EVENTO_DUPLICADO' : 'EVENTO_CONTRADICTORIO' });
      return;
    }
    result.outbox_correcto++;
    const statusField = { PENDIENTE: 'pendientes', ENVIANDO: 'enviando', ENVIADA: 'enviadas', ERROR: 'error', INCIERTA: 'inciertas', DESCARTADA: 'descartadas' };
    deliveries.filter(delivery => delivery.evento_id === related[0].data.evento_id).forEach(delivery => {
      const key = statusField[delivery.estado]; if (key) result.entregas[key]++;
    });
  });
  events.filter(event => event.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_ &&
    !movements.some(move => move.movimiento_id === event.movimiento_id)).forEach(event => {
    result.outbox_duplicado_o_contradictorio++;
    addCase({ movimiento_id: String(event.movimiento_id || '').slice(0, 80), estado: 'EVENTO_SIN_MOVIMIENTO_GESTIONADO' });
  });
  const configRows = ctxLeerTablaV18_(ctx, 'Configuracion');
  const flagRows = configRows.filter(row => row.clave === 'PROCEDIMIENTOS_V19_ACTIVO');
  result.modelo_activo = flagRows.length === 1 && String(flagRows[0].valor || '').trim().toUpperCase() === 'SI';
  const sheet = ctxHojaV18_(ctx, 'EventosNotificacion');
  const nextRow = Math.max(2, Number(ctx._rowBounds.EventosNotificacion.lastDataRow || 1) + 1);
  const validation = nextRow <= sheet.getMaxRows()
    ? sheet.getRange(nextRow, DB.EventosNotificacion.indexOf('evento_codigo') + 1, 1, 1).getDataValidation() : null;
  const criteria = validation && validation.getCriteriaValues ? validation.getCriteriaValues() || [] : [];
  const allowed = Array.isArray(criteria[0]) ? criteria[0] : [];
  result.validacion_fisica_admite_evento = allowed.includes(NOTIFICACION_V19_SALIDA_EVENTO_);
  result.fila_destino_proxima = nextRow;
  result.capacidad_fisica_suficiente = nextRow <= sheet.getMaxRows();
  const triggers = verificarTriggersNotificacionesV19();
  const notificationsActive = notificacionV19FlagExacto_(ctx, 'NOTIFICACIONES_V19_ACTIVAS') === 'SI';
  result.prioridad = { seleccion_eventos: 'PONDERADA_3_A_1_ANTES_DE_MATERIALIZAR',
    materializacion: 'ORDEN_DE_EVENTOS_SELECCIONADOS', reserva_envio: 'PONDERADA_3_A_1',
    racha_prioritaria_maxima: NOTIFICACION_V19_SALIDA_MAX_RACHA_PRIORITARIA_, lote_maximo: NOTIFICACION_V19_MAX_LOTE,
    trigger_intervalo_minutos: 5, inmediatez_garantizada: false, algoritmo_disponible: true,
    algoritmo_activo: result.modelo_activo && notificationsActive && notificacionV19SalidaDespachoHabilitado_(ctx) };
  result.prioridad_urgente_soportada = true;
  result.despacho_automatico = triggers.completo && notificationsActive && result.prioridad.algoritmo_activo;
  result.capacidad_despacho_automatico = result.despacho_automatico ? 'TRIGGER_INSTALADO; LOTE_LIMITADO' : 'NO_ACTIVO';
  result.advertencias = [];
  if (!result.validacion_fisica_admite_evento) result.advertencias.push('La validación física de Sheets debe admitir el evento antes de crear el outbox.');
  result.advertencias.push('La selección de eventos elegibles aplica 3:1 antes de materializar; la reserva de entregas también aplica 3:1.');
  result.advertencias.push('PROCESADO indica materialización, no entrega; ENVIADA confirma que MailApp retornó, no la recepción; INCIERTA no se reenvía automáticamente.');
  return result;
}

function notificacionV19FlagExacto_(ctx, key) {
  const rows = ctxLeerTablaV18_(ctx, 'Configuracion').filter(row => row.clave === key);
  return rows.length === 1 ? String(rows[0].valor || '').trim().toUpperCase() : '';
}

function notificacionV19ColumnaA1_(column) {
  let n = Number(column), label = '';
  while (n > 0) { const digit = (n - 1) % 26; label = String.fromCharCode(65 + digit) + label; n = Math.floor((n - 1) / 26); }
  return label;
}

function notificacionV19AuditoriaPorId_(ctx, eventId) {
  const matches = ctxLeerTablaV18_(ctx, 'Auditoria').filter(row => row.evento_id === eventId);
  if (matches.length > 1) throw new Error('La auditoría de validación tiene IDs deterministas duplicados; requiere revisión administrativa.');
  return matches[0] || null;
}

function notificacionV19ValidarIntencionReparacion_(intent, plan) {
  if (!intent) return {};
  if (intent.accion !== 'REPARAR_VALIDACION_EVENTO_SALIDA_V19_INTENCION' || intent.entidad !== 'CONFIGURACION' || intent.entidad_id !== 'EventosNotificacion!') {
    throw new Error('La intención de auditoría existe con contenido incompatible.');
  }
  let prior;
  try { prior = JSON.parse(intent.valor_nuevo || '{}'); } catch (_) { throw new Error('La intención de auditoría no se puede leer; requiere revisión.'); }
  const priorCodes = Array.isArray(prior.codigos_antes) ? prior.codigos_antes.slice().sort() : [];
  const currentCodesWithoutNew = plan.codigos_actuales.filter(code => code !== NOTIFICACION_V19_SALIDA_EVENTO_).sort();
  if (prior.rango !== plan.rango_objetivo || prior.version_db !== plan.version_db || prior.filas_fisicas !== plan.filas_fisicas_datos ||
      prior.codigo_agregado !== NOTIFICACION_V19_SALIDA_EVENTO_ || JSON.stringify(priorCodes) !== JSON.stringify(currentCodesWithoutNew)) {
    throw new Error('La intención previa no coincide con el estado de validación; requiere revisión manual.');
  }
  return prior;
}

function notificacionV19RegistrarAuditoriaValidacion_(ctx, profile, eventId, action, before, after, reason) {
  const existing = notificacionV19AuditoriaPorId_(ctx, eventId);
  const beforeJson = JSON.stringify(before || {}), afterJson = JSON.stringify(after || {});
  if (existing) {
    if (existing.accion !== action || existing.entidad !== 'CONFIGURACION' || existing.entidad_id !== 'EventosNotificacion!') {
      throw new Error('La auditoría determinista existe con contenido incompatible.');
    }
    return { created: false, row: existing };
  }
  notificacionV19InsertarFilasLogicas_(ctx, 'Auditoria', [{
    evento_id: eventId, fecha_hora: new Date(), usuario: profile.email,
    entidad: 'CONFIGURACION', entidad_id: 'EventosNotificacion!', accion: action,
    valor_anterior: beforeJson, valor_nuevo: afterJson,
    motivo: reason + (profile.usuario_id ? ' usuario_id=' + profile.usuario_id : '')
  }]);
  ctxInvalidarTablaV18_(ctx, 'Auditoria');
  return { created: true };
}

/** Lee versión, datos y reglas existentes; nunca escribe ni audita. */
function notificacionV19PrevisualizarValidacionEventoSalida_(ctx) {
  const errors = [];
  const repairBlockers = [];
  const warnings = [];
  const version = notificacionV19FlagExacto_(ctx, 'VERSION_DB');
  if (version !== '1.7.0') errors.push('VERSION_DB debe ser 1.7.0 textual.');
  let headers = [];
  let physicalHeaders = [];
  try { headers = ctxCabecerasV18_(ctx, 'EventosNotificacion'); } catch (_) { errors.push('No se pudieron leer los encabezados lógicos de EventosNotificacion.'); }
  physicalHeaders = (ctx._physicalHeaders && ctx._physicalHeaders.EventosNotificacion) || [];
  if (JSON.stringify(headers) !== JSON.stringify(DB.EventosNotificacion) || JSON.stringify(physicalHeaders) !== JSON.stringify(DB.EventosNotificacion)) {
    errors.push('Los encabezados físicos de EventosNotificacion no coinciden con el esquema 1.7.0.');
  }
  const sheet = ctxHojaV18_(ctx, 'EventosNotificacion');
  const rowCount = Math.max(0, Number(sheet.getMaxRows()) - 1);
  if (!rowCount) errors.push('No existen filas físicas de datos para validar.');
  const column = DB.EventosNotificacion.indexOf('evento_codigo') + 1;
  const range = rowCount ? sheet.getRange(2, column, rowCount, 1) : null;
  const values = range ? range.getValues() : [];
  const formulas = range && range.getFormulas ? range.getFormulas() : Array.from({ length: rowCount }, () => ['']);
  const validations = range && range.getDataValidations ? range.getDataValidations() : Array.from({ length: rowCount }, () => [null]);
  if (range && (!range.getDataValidations || !range.getValues)) errors.push('La hoja no permite inspeccionar validaciones y valores antes de reparar.');
  const allowedCatalog = NOTIFICACION_V19_EVENTOS.slice();
  const allowedSet = new Set(allowedCatalog);
  const currentUnion = new Set();
  const unknownOptions = new Set();
  const unknownValues = [];
  const missingRows = [];
  let formulaCount = 0;
  let incompatibleCount = 0;
  let emptyValidationCount = 0;
  for (let i = 0; i < rowCount; i++) {
    const value = String(values[i] && values[i][0] || '').trim();
    const formula = String(formulas[i] && formulas[i][0] || '');
    if (formula) formulaCount++;
    if (value && !allowedSet.has(value) && unknownValues.length < 20) unknownValues.push({ fila: i + 2, valor: value.slice(0, 80), formula: !!formula });
    const validation = validations[i] && validations[i][0];
    if (!validation) {
      emptyValidationCount++;
      missingRows.push(i);
      continue;
    }
    if (typeof validation.getCriteriaType !== 'function' || String(validation.getCriteriaType()) !== 'VALUE_IN_LIST' || typeof validation.getCriteriaValues !== 'function') {
      incompatibleCount++;
      errors.push('Hay validaciones físicas incompatibles en EventosNotificacion.evento_codigo.');
      continue;
    }
    const criteria = validation.getCriteriaValues() || [];
    const list = Array.isArray(criteria[0]) ? criteria[0].map(item => String(item)) : [];
    if (!list.length || new Set(list).size !== list.length) {
      incompatibleCount++;
      errors.push('Hay una lista física vacía o con códigos duplicados.');
      continue;
    }
    list.forEach(code => { currentUnion.add(code); if (!allowedSet.has(code)) unknownOptions.add(code); });
    if (!list.includes(NOTIFICACION_V19_SALIDA_EVENTO_)) missingRows.push(i);
  }
  if (unknownOptions.size) errors.push('La validación física contiene códigos adicionales no catalogados.');
  if (unknownValues.length) errors.push('La columna evento_codigo contiene valores no incluidos en el catálogo.');
  const flag = notificacionV19FlagExacto_(ctx, 'PROCEDIMIENTOS_V19_ACTIVO');
  const notificationsFlag = notificacionV19FlagExacto_(ctx, 'NOTIFICACIONES_V19_ACTIVAS');
  if (flag !== 'NO') repairBlockers.push('La reparación solo está disponible con PROCEDIMIENTOS_V19_ACTIVO=NO.');
  if (notificationsFlag === 'SI') repairBlockers.push('La reparación queda bloqueada mientras NOTIFICACIONES_V19_ACTIVAS=SI.');
  if (formulaCount) warnings.push('Hay fórmulas en evento_codigo; la reparación propuesta solo cambia validaciones y preserva fórmulas.');
  const missingRowsCount = missingRows.length;
  const alreadyApplied = missingRowsCount === 0 && rowCount > 0;
  const rangeA1 = rowCount ? 'EventosNotificacion!' + notificacionV19ColumnaA1_(column) + '2:' + notificacionV19ColumnaA1_(column) + (rowCount + 1) : '';
  return {
    solo_lectura: true, version_db: version, esquema_requerido: '1.7.0', encabezados_correctos: !errors.some(error => /encabezados físicos/.test(error)),
    filas_fisicas_datos: rowCount, ultima_fila_fisica: rowCount + 1, columna: column, rango_objetivo: rangeA1,
    codigo_nuevo: NOTIFICACION_V19_SALIDA_EVENTO_, catalogo_codigos: allowedCatalog,
    codigos_actuales: [...currentUnion].sort(), codigos_adicionales_no_catalogados: [...unknownOptions].sort(),
    valores_no_catalogados_muestra: unknownValues, formulas_en_columna: formulaCount,
    validaciones_incompatibles: incompatibleCount, celdas_sin_validacion: emptyValidationCount,
    celdas_que_se_actualizarian: missingRowsCount, celdas_afectadas_muestra: missingRows.slice(0, 20).map(i => i + 2),
    celdas_afectadas_omitidas: Math.max(0, missingRowsCount - 20), ya_aplicada: alreadyApplied,
    cambios_propuestos: alreadyApplied ? [] : ['Agregar el código nuevo a listas compatibles o aplicar el catálogo vigente donde no existe validación, solo en EventosNotificacion.evento_codigo desde fila 2.'],
    motor_flag: flag || 'AUSENTE_O_DUPLICADO', notificaciones_activas: notificationsFlag || 'AUSENTE_O_DUPLICADO',
    errores: [...new Set(errors)], bloqueos_reparacion: [...new Set(repairBlockers)], advertencias: warnings,
    apta_para_reparar: errors.length === 0 && repairBlockers.length === 0 && !alreadyApplied,
    fisicamente_lista: errors.length === 0 && alreadyApplied
  };
}

function previsualizarValidacionSalidaEfectivaV19() {
  authExigirAdminGlobal_();
  const result = notificacionV19PrevisualizarValidacionEventoSalida_(ctxCrearV18_());
  Logger.log(JSON.stringify(result));
  return result;
}

/** Repara únicamente DataValidation de la columna evento_codigo; nunca cambia contenidos ni estados. */
function repararValidacionSalidaEfectivaV19() {
  authExigirAdminGlobal_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) notificacionV19Error_('no se pudo adquirir ScriptLock para reparar validación.');
  try {
    const ctx = ctxCrearV18_();
    const profile = authExigirAdminGlobal_();
    if (!profile || !profile.email) notificacionV19Error_('no fue posible identificar al administrador autenticado para la auditoría.');
    const plan = notificacionV19PrevisualizarValidacionEventoSalida_(ctx);
    if (plan.errores.length || plan.bloqueos_reparacion.length) notificacionV19Error_('preflight bloqueó la reparación: ' + [...plan.errores, ...plan.bloqueos_reparacion].join(' '));
    const intentId = 'EV19:ADMIN:VALIDACION_SALIDA:INTENCION';
    const completedId = 'EV19:ADMIN:VALIDACION_SALIDA:VERIFICADA';
    const intent = notificacionV19AuditoriaPorId_(ctx, intentId);
    const completed = notificacionV19AuditoriaPorId_(ctx, completedId);
    if (completed && !plan.ya_aplicada) notificacionV19Error_('la reparación figura como completada, pero la validación actual difiere; requiere revisión manual.');
    if (plan.ya_aplicada) {
      if (intent && !completed) {
        notificacionV19ValidarIntencionReparacion_(intent, plan);
        const afterState = { rango: plan.rango_objetivo, codigo_agregado: NOTIFICACION_V19_SALIDA_EVENTO_, codigos_antes: plan.codigos_actuales.filter(code => code !== NOTIFICACION_V19_SALIDA_EVENTO_), verificado: true };
        notificacionV19RegistrarAuditoriaValidacion_(ctx, profile, completedId, 'REPARAR_VALIDACION_EVENTO_SALIDA_V19_VERIFICADA',
          { rango: plan.rango_objetivo }, afterState, 'Reintento: validación ya aplicada tras intención registrada.');
      }
      return { ok: true, cambios: 0, estado: 'YA_APLICADA' };
    }
    const intentData = { rango: plan.rango_objetivo, version_db: plan.version_db, filas_fisicas: plan.filas_fisicas_datos,
      codigos_antes: plan.codigos_actuales, codigo_agregado: NOTIFICACION_V19_SALIDA_EVENTO_ };
    if (intent) {
      notificacionV19ValidarIntencionReparacion_(intent, plan);
    } else {
      notificacionV19RegistrarAuditoriaValidacion_(ctx, profile, intentId, 'REPARAR_VALIDACION_EVENTO_SALIDA_V19_INTENCION',
        { rango: plan.rango_objetivo, codigos: plan.codigos_actuales }, intentData, 'Intención administrativa para agregar SALIDA_EFECTIVA_CONFIRMADA a la validación física.');
    }
    const sheet = ctxHojaV18_(ctx, 'EventosNotificacion');
    const range = sheet.getRange(2, plan.columna, plan.filas_fisicas_datos, 1);
    const current = range.getDataValidations();
    const next = current.map(([validation]) => {
      if (validation && validation.getCriteriaValues && validation.getCriteriaType &&
          String(validation.getCriteriaType()) === 'VALUE_IN_LIST') {
        const oldList = validation.getCriteriaValues()[0] || [];
        if (oldList.includes(NOTIFICACION_V19_SALIDA_EVENTO_)) return [validation];
        const list = oldList.map(String).concat([NOTIFICACION_V19_SALIDA_EVENTO_]);
        const showDropdown = typeof validation.getShowDropdown === 'function' ? validation.getShowDropdown() : true;
        const allowInvalid = typeof validation.getAllowInvalid === 'function' ? validation.getAllowInvalid() : false;
        const builder = SpreadsheetApp.newDataValidation().requireValueInList(list, showDropdown).setAllowInvalid(allowInvalid);
        if (typeof validation.getHelpText === 'function' && validation.getHelpText()) builder.setHelpText(validation.getHelpText());
        return [builder.build()];
      }
      return [SpreadsheetApp.newDataValidation().requireValueInList(NOTIFICACION_V19_EVENTOS, true).setAllowInvalid(false).build()];
    });
    range.setDataValidations(next);
    const after = notificacionV19PrevisualizarValidacionEventoSalida_(ctxCrearV18_());
    if (after.errores.length || !after.ya_aplicada) notificacionV19Error_('la validación escrita no pudo verificarse; contenidos no fueron reparados.');
    const completedState = { rango: after.rango_objetivo, codigos_admitidos: after.codigos_actuales, verificado: true,
      celdas_actualizadas: plan.celdas_que_se_actualizarian };
    notificacionV19RegistrarAuditoriaValidacion_(ctxCrearV18_(), profile, completedId, 'REPARAR_VALIDACION_EVENTO_SALIDA_V19_VERIFICADA',
      { rango: plan.rango_objetivo }, completedState, 'Validación de salida efectiva verificada después de la reparación.');
    const result = { ok: true, cambios: plan.celdas_que_se_actualizarian, estado: 'REPARADA', filas: plan.filas_fisicas_datos,
      valores_preservados: true, otras_hojas_modificadas: false };
    Logger.log(JSON.stringify(result));
    return result;
  } finally { lock.releaseLock(); }
}

function notificacionV19DiagnosticoDespachoSalida_(ctx) {
  const validation = notificacionV19PrevisualizarValidacionEventoSalida_(ctx);
  const operations = ctxLeerTablaV18_(ctx, 'Operaciones').filter(operation => operation.activa === true);
  const recipientMatrix = operations.map(operation => {
    const result = notificacionV19ResolverAudienciaITSalida_(ctx, { evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, operacion_id: operation.operacion_id });
    return { operacion_id: operation.operacion_id, configurada: result.errores.length === 0 && result.destinatarios.length > 0,
      destinatarios_autorizados: result.destinatarios.length, miembros_inactivos: result.miembros_inactivos || 0,
      alcance_regla: result.regla_alcance || '', errores: result.errores || [] };
  });
  const flag = notificacionV19FlagExacto_(ctx, 'PROCEDIMIENTOS_V19_ACTIVO');
  const notificationConfig = notificacionV19Config_(ctx);
  const triggerStatus = verificarTriggersNotificacionesV19();
  const recipientErrors = recipientMatrix.reduce((count, row) => count + row.errores.length, 0);
  const recipientsComplete = operations.length === NOTIFICACION_V19_SALIDA_OPERACIONES_OBJETIVO_DIAGNOSTICO_.length &&
    recipientMatrix.every(row => row.configurada && row.destinatarios_autorizados > 0);
  return {
    solo_lectura: true, evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, evento_en_catalogo: NOTIFICACION_V19_EVENTOS.includes(NOTIFICACION_V19_SALIDA_EVENTO_),
    esquema: validation.version_db, encabezados_correctos: validation.encabezados_correctos,
    validacion_fisica: { admite_evento: validation.fisicamente_lista === true, celdas_que_requieren_reparacion: validation.celdas_que_se_actualizarian,
      errores: validation.errores },
    operaciones_activas: operations.length, destinatarios: recipientMatrix, configuracion_destinatarios_completa: recipientsComplete,
    prioridad: { seleccion_eventos: 'PONDERADA_3_A_1_ANTES_DE_MATERIALIZAR', materializacion: 'ORDEN_SELECCIONADO',
      reserva_envio: 'PONDERADA_3_A_1', selector_disponible: true,
      racha_maxima_antes_de_atender_ordinarios: NOTIFICACION_V19_SALIDA_MAX_RACHA_PRIORITARIA_, lote_maximo: NOTIFICACION_V19_MAX_LOTE,
      intervalo_trigger_minutos: 5, inmediatez_garantizada: false,
      activo: flag === 'SI' && notificationConfig.activas && notificacionV19SalidaDespachoHabilitado_(ctx) },
    barrera: { flag_procedimientos: flag || 'AUSENTE_O_DUPLICADO', motor_activo: flag === 'SI',
      circuito_prioritario_listo_en_codigo: salidaEfectivaV19BarreraAbierta_(),
      habilitado: notificacionV19SalidaDespachoHabilitado_(ctx), notificaciones_activas: notificationConfig.activas },
    triggers: triggerStatus,
    riesgos_entrega: ['MailApp no ofrece confirmación de recepción.', 'INCIERTA no se reenvía automáticamente; requiere revisión.',
      'La prioridad opera dentro de lotes limitados; cada ciclo automático depende del intervalo del trigger.'],
    componentes_pendientes: [...(!recipientsComplete || recipientErrors ? ['Completar regla de audiencia IT verificable por operación y miembros activos con permiso IT.'] : []),
      ...(validation.celdas_que_se_actualizarian ? ['Reparar la validación física de EventosNotificacion.evento_codigo.'] : []),
      ...(triggerStatus.completo ? [] : ['Instalar y verificar los triggers deliberadamente pendientes.']),
      'Completar revisión operacional de prioridad y ventana de despacho.',
      'Mantener el circuito deshabilitado hasta validar destinatarios, cola y triggers.'],
    no_escribe: true, no_envia: true
  };
}

function previsualizarDespachoSalidaEfectivaV19() {
  authExigirAdminGlobal_();
  const result = notificacionV19DiagnosticoDespachoSalida_(ctxCrearV18_());
  Logger.log(JSON.stringify(result));
  return result;
}

function notificacionV19AuditarAudienciasITSalida_(ctx) {
  const operations = NOTIFICACION_V19_SALIDA_OPERACIONES_OBJETIVO_DIAGNOSTICO_.map(id =>
    ctxFilasPorIndiceV18_(ctx, 'Operaciones', 'operacion_id', id));
  const operationsStatus = NOTIFICACION_V19_SALIDA_OPERACIONES_OBJETIVO_DIAGNOSTICO_.map((id, index) => ({
    operacion_id: id,
    existe_activa: operations[index].length === 1 && operations[index][0].data.activa === true
  }));
  const audiences = ctxLeerTablaV18_(ctx, 'Audiencias');
  const members = ctxLeerTablaV18_(ctx, 'MiembrosAudiencia');
  const rules = ctxLeerTablaV18_(ctx, 'ReglasNotificacion');
  const audit = audiences.map(audience => {
    const audienceMembers = members.filter(member => member.audiencia_id === audience.audiencia_id);
    const activeMembers = audienceMembers.filter(member => notificacionV19Activo_(member.activo));
    const invalidMembers = activeMembers.filter(member => {
      try { notificacionV19ValidarMiembro_(ctx, member); return false; } catch (_) { return true; }
    }).length;
    const explicitITUsers = new Set();
    const explicitITMembers = new Set();
    const allUsers = ctxLeerTablaV18_(ctx, 'Usuarios');
    const allPermissions = ctxLeerTablaV18_(ctx, 'Permisos');
    activeMembers.forEach(member => {
      const email = notificacionV19Email_(member.email);
      if (email && allPermissions.some(permission => notificacionV19Email_(permission.email) === email && permission.rol === 'IT')) {
        explicitITMembers.add(String(member.miembro_id || member.email));
      }
      const matched = allUsers.filter(user => notificacionV19Email_(user.email) === email && user.activo === true && String(user.usuario_id || '').trim());
      if (matched.length !== 1) return;
      const id = String(matched[0].usuario_id).trim();
      if (allUsers.filter(user => String(user.usuario_id || '').trim() === id).length !== 1) return;
      if (allPermissions.some(permission => notificacionV19Email_(permission.email) === email && permission.rol === 'IT' &&
          (permission.operacion_id === '*' || NOTIFICACION_V19_SALIDA_OPERACIONES_OBJETIVO_DIAGNOSTICO_.includes(permission.operacion_id)))) explicitITUsers.add(id);
    });
    const byOperation = operationsStatus.map(operation => {
      if (!operation.existe_activa) return { operacion_id: operation.operacion_id, destinatarios_it_autorizados: 0, errores: ['operacion_objetivo_inexistente_o_inactiva'] };
      const result = notificacionV19ResolverMiembrosAudienciaITSalida_(ctx, audience.audiencia_id, operation.operacion_id);
      return { operacion_id: operation.operacion_id, destinatarios_it_autorizados: result.destinatarios.length,
        miembros_inactivos: result.miembros_inactivos || 0, errores: result.errores };
    });
    const applicableRules = rules.filter(rule => rule.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_ &&
      notificacionV19Activo_(rule.activo) && (!rule.operacion_id || rule.operacion_id === '*' ||
      NOTIFICACION_V19_SALIDA_OPERACIONES_OBJETIVO_DIAGNOSTICO_.includes(rule.operacion_id)));
    const coversAll = byOperation.every(item => item.destinatarios_it_autorizados > 0 && item.errores.length === 0);
    return { audiencia_id: audience.audiencia_id, codigo: audience.codigo, activa: notificacionV19Activo_(audience.activo),
      miembros_activos: activeMembers.length, miembros_inactivos: audienceMembers.length - activeMembers.length,
      miembros_incompatibles: invalidMembers, miembros_con_permiso_it_explicito: explicitITMembers.size,
      identidades_it_explicitas_unicas: explicitITUsers.size,
      identidades_con_it_y_cobertura: byOperation.filter(item => item.destinatarios_it_autorizados > 0 && !item.errores.length).length,
    cobertura_por_operacion: byOperation,
      reglas_evento_aplicables: applicableRules.filter(rule => rule.destinatario_ref === audience.audiencia_id)
        .map(rule => ({ regla_id: rule.regla_id, operacion_id: rule.operacion_id || 'GENERAL', destinatario_tipo: rule.destinatario_tipo }))
    };
  });
  const relevant = audit.filter(item => String(item.codigo || '').toUpperCase().includes('IT') ||
    String(item.audiencia_id || '').toUpperCase().includes('IT') || item.miembros_con_permiso_it_explicito > 0 ||
    item.identidades_it_explicitas_unicas > 0 ||
    item.identidades_con_it_y_cobertura > 0);
  const reusable = relevant.filter(item => item.activa && item.miembros_incompatibles === 0 && item.identidades_con_it_y_cobertura === NOTIFICACION_V19_SALIDA_OPERACIONES_OBJETIVO_DIAGNOSTICO_.length &&
    item.cobertura_por_operacion.every(op => op.errores.length === 0));
  const ruleMatrix = NOTIFICACION_V19_SALIDA_OPERACIONES_OBJETIVO_DIAGNOSTICO_.map(operationId => {
    const current = notificacionV19ResolverAudienciaITSalida_(ctx, { evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, operacion_id: operationId });
    const applicable = rules.filter(rule => rule.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_ && notificacionV19Activo_(rule.activo) &&
      (!rule.operacion_id || rule.operacion_id === '*' || rule.operacion_id === operationId));
    return { operacion_id: operationId, reglas_generales: applicable.filter(rule => !rule.operacion_id || rule.operacion_id === '*').length,
      reglas_operacion: applicable.filter(rule => rule.operacion_id === operationId).length,
      audiencia_resuelta: current.errores.length === 0 && current.destinatarios.length > 0 ? current.audiencia_id : '',
      destinatarios_it_autorizados: current.destinatarios.length, errores: current.errores };
  });
  const operationsMissing = ruleMatrix.filter(item => !item.destinatarios_it_autorizados).map(item => item.operacion_id);
  const duplicateMemberships = members.filter(member => notificacionV19Activo_(member.activo)).reduce((sum, member, index, list) =>
    sum + (list.findIndex(other => other.audiencia_id === member.audiencia_id && notificacionV19Email_(other.email) === notificacionV19Email_(member.email) &&
      other.alcance_tipo === member.alcance_tipo && other.operacion_id === member.operacion_id) === index ? 0 : 1), 0);
  const applicableEventRules = rules.filter(rule => rule.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_ && notificacionV19Activo_(rule.activo));
  return { solo_lectura: true, evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, operaciones_objetivo: operationsStatus,
    audiencias_total: audiences.length, audiencias_it_relevantes_total: relevant.length, audiencias_it_relevantes: relevant.slice(0, 20),
    audiencias_omitidas: Math.max(0, relevant.length - 20),
    reglas_evento_actuales_total: applicableEventRules.length, reglas_evento_actuales: applicableEventRules.slice(0, 30)
      .map(rule => ({ regla_id: rule.regla_id, operacion_id: rule.operacion_id || 'GENERAL', destinatario_tipo: rule.destinatario_tipo,
        destinatario_ref: rule.destinatario_ref })),
    reglas_evento_omitidas: Math.max(0, applicableEventRules.length - 30),
    resolucion_actual_por_operacion: ruleMatrix, operaciones_sin_destinatario_autorizado: operationsMissing,
    duplicados_membresia_activa: duplicateMemberships,
    audiencias_reutilizables_para_las_siete: reusable.map(item => item.audiencia_id),
    recomendacion: reusable.length === 1 ? 'REUTILIZAR_AUDIENCIA_EXISTENTE' : reusable.length > 1 ? 'SELECCION_ADMINISTRATIVA_REQUERIDA' : 'CREAR_O_CORREGIR_AUDIENCIA_MANUALMENTE',
    no_crea_audiencias: true, no_modifica_permisos: true };
}

function diagnosticarAudienciasITSalidaEfectivaV19() {
  authExigirAdminGlobal_();
  const result = notificacionV19AuditarAudienciasITSalida_(ctxCrearV18_());
  Logger.log(JSON.stringify(result));
  return result;
}

function notificacionV19InspeccionarValidacionColumnaEvento_(ctx, table) {
  const columnName = 'evento_codigo';
  const headers = ctxCabecerasV18_(ctx, table);
  const physicalHeaders = (ctx._physicalHeaders && ctx._physicalHeaders[table]) || [];
  const column = headers.indexOf(columnName) + 1;
  const sheet = ctxHojaV18_(ctx, table);
  const rows = Math.max(0, sheet.getMaxRows() - 1);
  const range = rows && column > 0 ? sheet.getRange(2, column, rows, 1) : null;
  const validations = range && range.getDataValidations ? range.getDataValidations() : [];
  let missing = 0, incompatible = 0, unknownOptions = 0;
  const code = NOTIFICACION_V19_SALIDA_EVENTO_;
  for (let i = 0; i < rows; i++) {
    const validation = validations[i] && validations[i][0];
    if (!validation) { missing++; continue; }
    if (typeof validation.getCriteriaType !== 'function' || String(validation.getCriteriaType()) !== 'VALUE_IN_LIST' ||
        typeof validation.getCriteriaValues !== 'function') { incompatible++; continue; }
    const criteria = validation.getCriteriaValues() || [];
    const list = Array.isArray(criteria[0]) ? criteria[0].map(String) : [];
    if (!list.length || new Set(list).size !== list.length) { incompatible++; continue; }
    if (!list.includes(code)) missing++;
    if (list.some(value => !NOTIFICACION_V19_EVENTOS.includes(value))) unknownOptions++;
  }
  const headersCorrect = JSON.stringify(headers) === JSON.stringify(DB[table]) && JSON.stringify(physicalHeaders) === JSON.stringify(DB[table]);
  return { tabla: table, encabezados_correctos: headersCorrect,
    celdas_de_datos: rows, celdas_sin_o_sin_codigo: missing, validaciones_incompatibles: incompatible,
    opciones_fuera_catalogo: unknownOptions, admite_codigo: headersCorrect && rows > 0 && missing === 0 && incompatible === 0 && unknownOptions === 0 };
}

/** Cuenta una cola contigua de filas semánticamente vacías sin confiar en getLastRow(). */
function notificacionV19PlanificarColaReglasIT_(ctx, cantidad) {
  const errors = [];
  ctxLeerTablaV18_(ctx, 'ReglasNotificacion');
  const bounds = ctx._rowBounds.ReglasNotificacion;
  const sheet = ctxHojaV18_(ctx, 'ReglasNotificacion');
  const maxRows = Number(sheet.getMaxRows());
  const lastLogical = Math.max(1, Number(bounds.lastDataRow || 1));
  const firstRow = lastLogical + 1;
  const rows = Math.max(0, maxRows - lastLogical);
  if (!Number.isInteger(maxRows) || maxRows < lastLogical) errors.push('El rango físico de ReglasNotificacion es inválido o menor que su última regla lógica.');
  const headers = ctxCabecerasV18_(ctx, 'ReglasNotificacion');
  const physicalHeaders = (ctx._physicalHeaders && ctx._physicalHeaders.ReglasNotificacion) || [];
  const headersCorrect = JSON.stringify(headers) === JSON.stringify(DB.ReglasNotificacion) &&
    JSON.stringify(physicalHeaders) === JSON.stringify(DB.ReglasNotificacion);
  if (!headersCorrect) errors.push('Encabezados de ReglasNotificacion incorrectos para seleccionar destinos.');
  let values = [], formulas = [];
  if (rows && firstRow <= maxRows) {
    const range = sheet.getRange(firstRow, 1, rows, DB.ReglasNotificacion.length);
    if (!range.getValues || !range.getFormulas) errors.push('No se pudieron inspeccionar valores y fórmulas de la cola física.');
    else { values = range.getValues(); formulas = range.getFormulas(); }
  }
  if (rows && (values.length !== rows || formulas.length !== rows)) errors.push('La inspección de la cola física fue incompleta.');
  const activeColumn = DB.ReglasNotificacion.indexOf('activo');
  const incompatibleRows = [];
  let reusableRows = 0;
  let stopped = false;
  for (let offset = 0; offset < rows; offset++) {
    const rowNumber = firstRow + offset;
    const valueRow = values[offset] || [];
    const formulaRow = formulas[offset] || [];
    if (valueRow.length !== DB.ReglasNotificacion.length || formulaRow.length !== DB.ReglasNotificacion.length) {
      errors.push('La fila ' + rowNumber + ' no pudo leerse completa en el ancho del esquema.');
    }
    const hasFormula = formulaRow.some(formula => String(formula || '') !== '');
    const hasUnexpectedValue = valueRow.some((value, column) => value !== '' && value != null &&
      !(column === activeColumn && value === false));
    if (hasFormula || hasUnexpectedValue) {
      incompatibleRows.push({ fila: rowNumber, formula: hasFormula, dato: hasUnexpectedValue });
      stopped = true;
    }
    if (!stopped) reusableRows++;
  }
  if (incompatibleRows.length) errors.push('La cola física posterior a la última regla lógica contiene fórmulas, residuos o datos inesperados.');
  const proposedCount = Math.max(0, Number(cantidad) || 0);
  const sufficient = !errors.length && proposedCount <= reusableRows && firstRow + proposedCount - 1 <= maxRows;
  if (proposedCount && !sufficient && !errors.length) errors.push('Capacidad física insuficiente: la cola semánticamente vacía no tiene capacidad contigua suficiente.');
  const selectedEnd = proposedCount && sufficient ? firstRow + proposedCount - 1 : null;
  return { errores: errors, max_rows: maxRows, get_last_row: sheet.getLastRow(), ultima_fila_logica: lastLogical,
    filas_fisicas_posteriores: rows, filas_semanticamente_vacias_contiguas: reusableRows,
    filas_incompatibles: incompatibleRows.slice(0, 20), filas_incompatibles_omitidas: Math.max(0, incompatibleRows.length - 20),
    cantidad_propuesta: proposedCount, fila_inicial: proposedCount ? firstRow : null, fila_final: selectedEnd,
    capacidad_suficiente: sufficient, filas_faltantes: Math.max(0, proposedCount - reusableRows),
    inspeccion_completa: values.length === rows && formulas.length === rows &&
      values.every(row => row.length === DB.ReglasNotificacion.length) && formulas.every(row => row.length === DB.ReglasNotificacion.length) };
}

function notificacionV19HashValidacionReglas_(summary) {
  const source = JSON.stringify(summary);
  let hash = 2166136261;
  for (let i = 0; i < source.length; i++) { hash ^= source.charCodeAt(i); hash = Math.imul(hash, 16777619); }
  return (hash >>> 0).toString(16);
}

/** Preflight dedicado a ReglasNotificacion.evento_codigo; no modifica hojas ni auditoría. */
function notificacionV19PrevisualizarValidacionReglasIT_(ctx) {
  const errors = [], repairBlockers = [], rowsSummary = new Map(), actualUnion = new Set(), unknownOptions = new Set(), unknownValues = [];
  const version = notificacionV19FlagExacto_(ctx, 'VERSION_DB');
  if (version !== '1.7.0') errors.push('VERSION_DB debe ser 1.7.0 textual.');
  let headers = [];
  try { headers = ctxCabecerasV18_(ctx, 'ReglasNotificacion'); } catch (_) { errors.push('No se pudieron leer los encabezados lógicos de ReglasNotificacion.'); }
  const physicalHeaders = (ctx._physicalHeaders && ctx._physicalHeaders.ReglasNotificacion) || [];
  const headersCorrect = JSON.stringify(headers) === JSON.stringify(DB.ReglasNotificacion) && JSON.stringify(physicalHeaders) === JSON.stringify(DB.ReglasNotificacion);
  if (!headersCorrect) errors.push('Los encabezados físicos de ReglasNotificacion no coinciden con el esquema 1.7.0.');
  const sheet = ctxHojaV18_(ctx, 'ReglasNotificacion');
  const rowCount = Math.max(0, Number(sheet.getMaxRows()) - 1);
  const column = DB.ReglasNotificacion.indexOf('evento_codigo') + 1;
  const range = rowCount ? sheet.getRange(2, column, rowCount, 1) : null;
  const values = range && range.getValues ? range.getValues() : [];
  const formulas = range && range.getFormulas ? range.getFormulas() : [];
  const validations = range && range.getDataValidations ? range.getDataValidations() : [];
  if (rowCount && (!range || !range.getValues || !range.getFormulas || !range.getDataValidations)) errors.push('No se pudieron leer valores, fórmulas y validaciones físicas completas.');
  const allowed = NOTIFICACION_V19_EVENTOS.slice();
  const allowedSet = new Set(allowed);
  let missingValidation = 0, missingCode = 0, incompatible = 0, formulaCount = 0;
  for (let offset = 0; offset < rowCount; offset++) {
    const value = values[offset] && values[offset][0];
    const formula = String(formulas[offset] && formulas[offset][0] || '');
    if (formula) formulaCount++;
    if (value !== '' && value != null && !allowedSet.has(String(value).trim()) && unknownValues.length < 20) {
      unknownValues.push({ fila: offset + 2, valor: String(value).slice(0, 80), formula: !!formula });
    }
    const validation = validations[offset] && validations[offset][0];
    let normalized;
    if (!validation) {
      missingValidation++;
      normalized = { tipo: 'VALUE_IN_LIST', lista: allowed, dropdown: true, allowInvalid: false, help: '' };
    } else if (typeof validation.getCriteriaType !== 'function' || String(validation.getCriteriaType()) !== 'VALUE_IN_LIST' ||
        typeof validation.getCriteriaValues !== 'function') {
      incompatible++;
      errors.push('Hay validaciones físicas incompatibles en ReglasNotificacion.evento_codigo.');
      normalized = { tipo: 'INCOMPATIBLE' };
    } else {
      const criteria = validation.getCriteriaValues() || [];
      const list = Array.isArray(criteria[0]) ? criteria[0].map(String) : [];
      if (!list.length || new Set(list).size !== list.length) {
        incompatible++;
        errors.push('Hay una lista física vacía o con códigos duplicados en evento_codigo.');
      }
      list.forEach(code => { actualUnion.add(code); if (!allowedSet.has(code)) unknownOptions.add(code); });
      if (!list.includes(NOTIFICACION_V19_SALIDA_EVENTO_)) missingCode++;
      normalized = { tipo: 'VALUE_IN_LIST', lista: list.filter(code => code !== NOTIFICACION_V19_SALIDA_EVENTO_),
        dropdown: typeof validation.getShowDropdown === 'function' ? validation.getShowDropdown() : true,
        allowInvalid: typeof validation.getAllowInvalid === 'function' ? validation.getAllowInvalid() : false,
        help: typeof validation.getHelpText === 'function' ? String(validation.getHelpText() || '') : '' };
    }
    const key = JSON.stringify(normalized);
    rowsSummary.set(key, (rowsSummary.get(key) || 0) + 1);
  }
  if (unknownOptions.size) errors.push('La validación física contiene códigos adicionales no catalogados.');
  if (unknownValues.length) errors.push('La columna evento_codigo contiene valores no catalogados.');
  if (formulaCount) repairBlockers.push('La columna evento_codigo contiene fórmulas; la reparación se bloquea para evitar cambiar reglas calculadas.');
  const flag = notificacionV19FlagExacto_(ctx, 'PROCEDIMIENTOS_V19_ACTIVO');
  if (flag !== 'NO') repairBlockers.push('La reparación solo está disponible con PROCEDIMIENTOS_V19_ACTIVO=NO.');
  const notificationsFlag = notificacionV19FlagExacto_(ctx, 'NOTIFICACIONES_V19_ACTIVAS');
  if (notificationsFlag === 'SI') repairBlockers.push('La reparación queda bloqueada mientras NOTIFICACIONES_V19_ACTIVAS=SI.');
  const unknownAll = [...unknownValues];
  const missingCells = missingValidation + missingCode;
  const afterUnion = new Set([...actualUnion, ...allowed]);
  const fingerprint = notificacionV19HashValidacionReglas_([...rowsSummary.entries()].sort((a, b) => a[0].localeCompare(b[0])));
  const rangeA1 = rowCount ? 'ReglasNotificacion!' + notificacionV19ColumnaA1_(column) + '2:' + notificacionV19ColumnaA1_(column) + (rowCount + 1) : '';
  const alreadyApplied = rowCount > 0 && missingCells === 0;
  return { solo_lectura: true, version_db: version, esquema_requerido: '1.7.0', encabezados_correctos: headersCorrect,
    filas_fisicas_datos: rowCount, columna: column, rango_objetivo: rangeA1,
    codigo_nuevo: NOTIFICACION_V19_SALIDA_EVENTO_, codigos_actuales: [...actualUnion].sort(),
    codigos_admitidos_despues: [...afterUnion].sort(), codigos_faltantes: [...new Set([...allowed].filter(code => !actualUnion.has(code)))].sort(),
    codigos_adicionales_no_catalogados: [...unknownOptions].sort(), valores_no_catalogados_muestra: unknownAll,
    celdas_sin_validacion: missingValidation, celdas_sin_codigo_nuevo: missingCode, celdas_que_se_actualizarian: missingCells,
    celdas_afectadas_muestra: missingCells ? { inicio: 2, fin: rowCount + 1 } : null,
    formulas_en_columna: formulaCount, validaciones_incompatibles: incompatible,
    cambios_propuestos: alreadyApplied ? [] : ['Agregar SALIDA_EFECTIVA_CONFIRMADA a las listas VALUE_IN_LIST compatibles de ReglasNotificacion.evento_codigo; en celdas sin regla aplicar catálogo aprobado.'],
    firma_base_validacion: fingerprint, motor_flag: flag || 'AUSENTE_O_DUPLICADO', notificaciones_activas: notificationsFlag || 'AUSENTE_O_DUPLICADO',
    errores: [...new Set(errors)], bloqueos_reparacion: [...new Set(repairBlockers)], ya_aplicada: alreadyApplied,
    apta_para_reparar: errors.length === 0 && repairBlockers.length === 0 && !alreadyApplied,
    fisicamente_lista: errors.length === 0 && alreadyApplied };
}

function notificacionV19ReparacionReglasAuditoriaPorId_(ctx, eventId) {
  const matches = ctxLeerTablaV18_(ctx, 'Auditoria').filter(row => row.evento_id === eventId);
  if (matches.length > 1) throw new Error('La auditoría determinista de validación de ReglasNotificacion está duplicada.');
  return matches[0] || null;
}

function notificacionV19RegistrarAuditoriaValidacionReglas_(ctx, profile, eventId, action, before, after, reason) {
  const current = notificacionV19ReparacionReglasAuditoriaPorId_(ctx, eventId);
  if (current) {
    if (current.accion !== action || current.entidad !== 'CONFIGURACION' || current.entidad_id !== 'ReglasNotificacion!' ||
        current.valor_anterior !== JSON.stringify(before || {}) || current.valor_nuevo !== JSON.stringify(after || {}) || !current.usuario || !current.fecha_hora) {
      throw new Error('La auditoría determinista existe con contenido incompatible.');
    }
    return { created: false, row: current };
  }
  notificacionV19InsertarFilasLogicas_(ctx, 'Auditoria', [{ evento_id: eventId, fecha_hora: new Date(), usuario: profile.email,
    entidad: 'CONFIGURACION', entidad_id: 'ReglasNotificacion!', accion: action, valor_anterior: JSON.stringify(before || {}),
    valor_nuevo: JSON.stringify(after || {}), motivo: reason + (profile.usuario_id ? ' usuario_id=' + profile.usuario_id : '') }]);
  ctxInvalidarTablaV18_(ctx, 'Auditoria');
  return { created: true };
}

function notificacionV19ValidarIntencionValidacionReglas_(intent, plan) {
  if (!intent) return;
  let previous;
  try { previous = JSON.parse(intent.valor_nuevo || '{}'); } catch (_) { throw new Error('La intención de validación no se puede leer.'); }
  if (intent.accion !== 'REPARAR_VALIDACION_REGLAS_IT_SALIDA_V19_INTENCION' || intent.entidad !== 'CONFIGURACION' ||
      intent.entidad_id !== 'ReglasNotificacion!' || previous.rango !== plan.rango_objetivo || previous.version_db !== plan.version_db ||
      previous.codigo_agregado !== NOTIFICACION_V19_SALIDA_EVENTO_ || previous.firma_base_validacion !== plan.firma_base_validacion) {
    throw new Error('La validación actual no coincide con la intención previa; requiere revisión manual.');
  }
  return previous;
}

function previsualizarReparacionValidacionReglasITSalidaEfectivaV19() {
  authExigirAdminGlobal_();
  const result = notificacionV19PrevisualizarValidacionReglasIT_(ctxCrearV18_());
  Logger.log(JSON.stringify(result));
  return result;
}

/** PREPARADA, NO AUTORIZADA: cambia solamente las validaciones de ReglasNotificacion.evento_codigo. */
function repararValidacionReglasITSalidaEfectivaV19() {
  authExigirAdminGlobal_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) notificacionV19Error_('no se pudo adquirir ScriptLock para reparar validación de reglas IT.');
  try {
    const profile = authExigirAdminGlobal_();
    if (!profile || !profile.email) notificacionV19Error_('no se pudo identificar al administrador autenticado.');
    let ctx = ctxCrearV18_();
    let plan = notificacionV19PrevisualizarValidacionReglasIT_(ctx);
    if (plan.errores.length || plan.bloqueos_reparacion.length) notificacionV19Error_('preflight bloqueó la reparación: ' + [...plan.errores, ...plan.bloqueos_reparacion].join(' '));
    const intentId = 'EV19:ADMIN:VALIDACION_REGLAS_IT_SALIDA:INTENCION';
    const completedId = 'EV19:ADMIN:VALIDACION_REGLAS_IT_SALIDA:VERIFICADA';
    const intent = notificacionV19ReparacionReglasAuditoriaPorId_(ctx, intentId);
    const completed = notificacionV19ReparacionReglasAuditoriaPorId_(ctx, completedId);
    if (completed && !intent) notificacionV19Error_('hay auditoría de finalización sin intención correlacionada.');
    if (intent) notificacionV19ValidarIntencionValidacionReglas_(intent, plan);
    if (completed && !plan.ya_aplicada) notificacionV19Error_('la auditoría indica finalización pero las validaciones actuales difieren.');
    if (plan.ya_aplicada) {
      if (intent) {
        const priorIntent = notificacionV19ValidarIntencionValidacionReglas_(intent, plan);
        notificacionV19RegistrarAuditoriaValidacionReglas_(ctx, profile, completedId,
          'REPARAR_VALIDACION_REGLAS_IT_SALIDA_V19_VERIFICADA', { rango: plan.rango_objetivo },
          { rango: plan.rango_objetivo, codigos_admitidos: plan.codigos_admitidos_despues,
            celdas_actualizadas: priorIntent.filas_fisicas, verificado: true },
          'Reintento: la validación ya estaba aplicada y fue verificada.');
      }
      return { ok: true, cambios: 0, estado: 'YA_APLICADA' };
    }
    const intentData = { rango: plan.rango_objetivo, version_db: plan.version_db, filas_fisicas: plan.filas_fisicas_datos,
      codigo_agregado: NOTIFICACION_V19_SALIDA_EVENTO_, firma_base_validacion: plan.firma_base_validacion,
      codigos_antes: plan.codigos_actuales, codigos_despues: plan.codigos_admitidos_despues };
    if (!intent) notificacionV19RegistrarAuditoriaValidacionReglas_(ctx, profile, intentId,
      'REPARAR_VALIDACION_REGLAS_IT_SALIDA_V19_INTENCION', { rango: plan.rango_objetivo, codigos: plan.codigos_actuales },
      intentData, 'Intención administrativa para habilitar SALIDA_EFECTIVA_CONFIRMADA en ReglasNotificacion.');

    const sheet = ctxHojaV18_(ctx, 'ReglasNotificacion');
    const range = sheet.getRange(2, DB.ReglasNotificacion.indexOf('evento_codigo') + 1, plan.filas_fisicas_datos, 1);
    const current = range.getDataValidations();
    const next = current.map(([validation]) => {
      if (validation) {
        const oldList = (validation.getCriteriaValues()[0] || []).map(String);
        if (oldList.includes(NOTIFICACION_V19_SALIDA_EVENTO_)) return [validation];
        const newList = oldList.concat([NOTIFICACION_V19_SALIDA_EVENTO_]);
        const builder = SpreadsheetApp.newDataValidation().requireValueInList(newList,
          typeof validation.getShowDropdown === 'function' ? validation.getShowDropdown() : true)
          .setAllowInvalid(typeof validation.getAllowInvalid === 'function' ? validation.getAllowInvalid() : false);
        const help = typeof validation.getHelpText === 'function' ? validation.getHelpText() : '';
        if (help) builder.setHelpText(help);
        return [builder.build()];
      }
      return [SpreadsheetApp.newDataValidation().requireValueInList(NOTIFICACION_V19_EVENTOS, true).setAllowInvalid(false).build()];
    });
    range.setDataValidations(next);

    ctx = ctxCrearV18_();
    plan = notificacionV19PrevisualizarValidacionReglasIT_(ctx);
    if (plan.errores.length || !plan.ya_aplicada) notificacionV19Error_('la validación escrita no pudo verificarse completamente; revise estado antes de reintentar.');
    const verifiedIntent = notificacionV19ReparacionReglasAuditoriaPorId_(ctx, intentId);
    if (!verifiedIntent) notificacionV19Error_('la intención de reparación no quedó verificable en auditoría.');
    notificacionV19ValidarIntencionValidacionReglas_(verifiedIntent, plan);
    notificacionV19RegistrarAuditoriaValidacionReglas_(ctx, profile, completedId,
      'REPARAR_VALIDACION_REGLAS_IT_SALIDA_V19_VERIFICADA', { rango: plan.rango_objetivo },
      { rango: plan.rango_objetivo, codigos_admitidos: plan.codigos_admitidos_despues,
        celdas_actualizadas: intentData.filas_fisicas, verificado: true },
      'Validación física de ReglasNotificacion verificada después de la reparación.');
    const result = { ok: true, cambios: intentData.filas_fisicas, estado: 'REPARADA', rango: plan.rango_objetivo,
      valores_preservados: true, otras_hojas_modificadas: false };
    Logger.log(JSON.stringify(result));
    return result;
  } finally { lock.releaseLock(); }
}

function notificacionV19PrevisualizarInstalacionReglasITSalida_(ctx, audienceId, noInferAudience) {
  const errors = [];
  const version = notificacionV19FlagExacto_(ctx, 'VERSION_DB');
  if (version !== '1.7.0') errors.push('VERSION_DB debe ser 1.7.0 textual para instalar reglas IT.');
  const procedureFlag = notificacionV19FlagExacto_(ctx, 'PROCEDIMIENTOS_V19_ACTIVO');
  const notificationsFlag = notificacionV19FlagExacto_(ctx, 'NOTIFICACIONES_V19_ACTIVAS');
  if (procedureFlag !== 'NO') errors.push('El motor de procedimientos debe permanecer en NO para preparar esta configuración.');
  if (notificationsFlag !== 'NO') errors.push('Las notificaciones deben permanecer desactivadas durante la preparación.');
  const audit = notificacionV19AuditarAudienciasITSalida_(ctx);
  const reusable = audit.audiencias_reutilizables_para_las_siete;
  const selectedAudience = audienceId || (!noInferAudience && reusable.length === 1 ? reusable[0] : '');
  if (!selectedAudience) errors.push(reusable.length ? 'Se requiere selección administrativa entre varias audiencias válidas.' : 'No hay una audiencia activa con identidades IT autorizadas para las siete operaciones.');
  if (selectedAudience && !reusable.includes(selectedAudience)) errors.push('La audiencia indicada no es elegible para todas las operaciones objetivo.');
  const activeRules = ctxLeerTablaV18_(ctx, 'ReglasNotificacion').filter(rule => rule.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_ && notificacionV19Activo_(rule.activo));
  const allEventRules = ctxLeerTablaV18_(ctx, 'ReglasNotificacion').filter(rule => rule.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_);
  if (allEventRules.some(rule => !notificacionV19Activo_(rule.activo))) errors.push('Existe una regla previa inactiva para el evento; requiere revisión antes de instalar.');
  if (activeRules.some(rule => !rule.operacion_id || rule.operacion_id === '*')) errors.push('Existe una regla GENERAL activa para el evento; la instalación explícita por operación requiere revisión.');
  if (activeRules.some(rule => !NOTIFICACION_V19_SALIDA_OPERACIONES_OBJETIVO_DIAGNOSTICO_.includes(rule.operacion_id))) {
    errors.push('Existe una regla activa del evento fuera de las siete operaciones autorizadas; requiere revisión.');
  }
  activeRules.forEach(rule => {
    try { notificacionV19ValidarRegla_(ctx, rule); } catch (_) { errors.push('Existe una regla activa del evento con contenido inválido.'); }
  });
  const proposed = [];
  const simulation = [];
  NOTIFICACION_V19_SALIDA_OPERACIONES_OBJETIVO_DIAGNOSTICO_.forEach(operationId => {
    const exact = activeRules.filter(rule => rule.operacion_id === operationId);
    if (exact.length > 1) errors.push(operationId + ': hay reglas exactas duplicadas.');
    if (exact.length === 1 && (exact[0].destinatario_tipo !== 'AUDIENCIA' || exact[0].destinatario_ref !== selectedAudience)) {
      errors.push(operationId + ': existe una regla exacta incompatible; requiere revisión manual.');
    }
    const already = exact.length === 1 && exact[0].destinatario_tipo === 'AUDIENCIA' && exact[0].destinatario_ref === selectedAudience;
    if (!already && selectedAudience) proposed.push({ evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, destinatario_tipo: 'AUDIENCIA',
      destinatario_ref: selectedAudience, operacion_id: operationId, canal: 'EMAIL', activo: true });
    const extra = already ? [] : [{ evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, destinatario_tipo: 'AUDIENCIA',
      destinatario_ref: selectedAudience, operacion_id: operationId, canal: 'EMAIL', activo: true }];
    const resolved = notificacionV19ResolverAudienciaITSalida_(ctx, { evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, operacion_id: operationId }, extra);
    simulation.push({ operacion_id: operationId, destinatarios_it_autorizados: resolved.destinatarios.length,
      audiencia_id: resolved.errores.length ? '' : resolved.audiencia_id, errores: resolved.errores });
    if (resolved.errores.length) errors.push(operationId + ': la simulación efectiva no resuelve destinatarios autorizados.');
  });
  const rulesTable = ctxLeerTablaV18_(ctx, 'ReglasNotificacion');
  const ids = rulesTable.map(rule => String(rule.regla_id || ''));
  if (new Set(ids).size !== ids.length) errors.push('ReglasNotificacion contiene IDs de regla duplicados.');
  const invalidExistingRules = [];
  (ctx._rows.ReglasNotificacion || []).forEach(record => {
    try { notificacionV19ValidarRegla_(ctx, record.data); }
    catch (_) { invalidExistingRules.push(record.rowNumber); }
  });
  if (invalidExistingRules.length) errors.push('ReglasNotificacion contiene ' + invalidExistingRules.length + ' regla(s) incompleta(s) o inválida(s); filas de muestra: ' + invalidExistingRules.slice(0, 10).join(', ') + '.');
  const sheet = ctxHojaV18_(ctx, 'ReglasNotificacion');
  const capacity = notificacionV19PlanificarColaReglasIT_(ctx, proposed.length);
  errors.push(...capacity.errores);
  const validation = notificacionV19InspeccionarValidacionColumnaEvento_(ctx, 'ReglasNotificacion');
  if (!validation.admite_codigo) errors.push('La validación física de ReglasNotificacion.evento_codigo no admite el evento nuevo.');
  const destinationInspection = { filas_inspeccionadas: 0, filas_con_datos: [], filas_con_formulas: [], inspeccion_completa: proposed.length === 0 };
  if (proposed.length && capacity.capacidad_suficiente) {
    const destinationRange = sheet.getRange(capacity.fila_inicial, 1, proposed.length, DB.ReglasNotificacion.length);
    if (!destinationRange.getValues || !destinationRange.getFormulas) {
      errors.push('No se pudieron inspeccionar valores y fórmulas del rango de destino.');
    } else {
      const values = destinationRange.getValues(), formulas = destinationRange.getFormulas();
      destinationInspection.filas_inspeccionadas = proposed.length;
      destinationInspection.inspeccion_completa = values.length === proposed.length && formulas.length === proposed.length;
      for (let row = 0; row < proposed.length; row++) {
        const formulaRow = formulas[row] || [];
        const valueRow = values[row] || [];
        if (formulaRow.some(formula => String(formula || '') !== '')) destinationInspection.filas_con_formulas.push(capacity.fila_inicial + row);
        const meaningful = valueRow.some((value, column) => value !== '' && value != null &&
          !(DB.ReglasNotificacion[column] === 'activo' && value === false));
        if (meaningful) destinationInspection.filas_con_datos.push(capacity.fila_inicial + row);
      }
      if (!destinationInspection.inspeccion_completa || destinationInspection.filas_con_datos.length || destinationInspection.filas_con_formulas.length) {
        errors.push('El rango candidato contiene datos, fórmulas o no pudo inspeccionarse por completo.');
      }
    }
  }
  if (rulesTable.some(rule => rule.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_ && notificacionV19Activo_(rule.activo) &&
    (!rule.operacion_id || rule.operacion_id === '*') && (rule.destinatario_tipo !== 'AUDIENCIA' || !rule.destinatario_ref))) {
    errors.push('Existe una regla GENERAL inválida que podría interferir con la resolución.');
  }
  return { solo_lectura: true, version_db: version || 'AUSENTE_O_DUPLICADO', esquema_requerido: '1.7.0', audiencia: selectedAudience || null, motor_v19: procedureFlag || 'AUSENTE_O_DUPLICADO',
    notificaciones_v19: notificationsFlag || 'AUSENTE_O_DUPLICADO', reglas_actuales_total: audit.reglas_evento_actuales_total,
    reglas_actuales: audit.reglas_evento_actuales, reglas_actuales_omitidas: audit.reglas_evento_omitidas,
    reglas_propuestas: proposed, reglas_pendientes: proposed.length, destinatarios_autorizados_simulados: simulation,
    validacion_fisica: validation, capacidad: { ...capacity, filas_propuestas: proposed.length,
      suficiente_sin_expandir: capacity.capacidad_suficiente, filas_a_expandir_si_se_requiere: capacity.filas_faltantes }, rango_destino: destinationInspection,
    errores: [...new Set(errors)], apta_para_instalar: errors.length === 0 && proposed.length > 0,
    configuracion_completa: errors.length === 0 && proposed.length === 0 };
}

function previsualizarInstalacionReglasITSalidaEfectivaV19(audienciaId) {
  authExigirAdminGlobal_();
  const result = notificacionV19PrevisualizarInstalacionReglasITSalida_(ctxCrearV18_(), audienciaId);
  Logger.log(JSON.stringify(result));
  return result;
}

/** Previsualización ejecutable: selecciona solo la audiencia activa con código exacto IT; nunca escribe. */
function previsualizarInstalacionReglasITActualV19() {
  authExigirAdminGlobal_();
  const ctx = ctxCrearV18_();
  const audit = notificacionV19AuditarAudienciasITSalida_(ctx);
  const exactRows = ctxLeerTablaV18_(ctx, 'Audiencias').filter(row => String(row.codigo || '') === 'IT');
  const reusable = audit.audiencias_reutilizables_para_las_siete;
  const errors = [];
  let audienceId = '';
  let noInferAudience = false;

  if (exactRows.length !== 1) {
    errors.push(exactRows.length ? 'Hay varias audiencias con código exacto IT; se requiere revisión.' : 'No existe una audiencia con código exacto IT.');
    noInferAudience = true;
  } else {
    audienceId = String(exactRows[0].audiencia_id || '');
    if (!notificacionV19Activo_(exactRows[0].activo)) errors.push('La audiencia con código exacto IT está inactiva.');
    if (reusable.length !== 1 || reusable[0] !== audienceId) {
      errors.push(reusable.includes(audienceId)
        ? 'Hay más de una audiencia candidata válida; se requiere revisión.'
        : 'La audiencia IT no tiene identidad y permiso explícito válidos para las siete operaciones.');
      noInferAudience = true;
    }
  }

  const preview = notificacionV19PrevisualizarInstalacionReglasITSalida_(ctx, audienceId, noInferAudience);
  const result = { ...preview,
    audiencia_codigo_requerido: 'IT',
    audiencias_codigo_it_encontradas: exactRows.length,
    audiencias_reutilizables: reusable,
    errores: [...new Set(errors.concat(preview.errores))],
    conflictos: [...new Set(errors.concat(preview.errores))],
    apta_para_instalar: errors.length === 0 && preview.apta_para_instalar
  };
  const targetRules = ctxLeerTablaV18_(ctx, 'ReglasNotificacion').filter(row => row.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_);
  if (result.errores.length) result.estado_instalacion = targetRules.length ? 'CONFIGURACION_CONFLICTIVA' : 'BLOQUEADA';
  else if (!targetRules.length) result.estado_instalacion = 'PENDIENTE_INSTALACION';
  else if (targetRules.length === NOTIFICACION_V19_SALIDA_OPERACIONES_OBJETIVO_DIAGNOSTICO_.length && preview.configuracion_completa) {
    result.estado_instalacion = notificacionV19InstalarITAuditoriaCompletaCoherente_(ctx, audienceId)
      ? 'INSTALACION_COMPLETA' : 'CONFIGURACION_CONFLICTIVA';
    if (result.estado_instalacion !== 'INSTALACION_COMPLETA') result.errores = [...result.errores, 'Las siete reglas existen, pero no hay intención y cierre de auditoría coherentes.'];
    result.apta_para_instalar = false;
  } else {
    let resumable = false;
    try {
      const intent = notificacionV19InstalarITAuditoriaPorId_(ctx, NOTIFICACION_V19_INSTALAR_IT_INTENT_ID_);
      if (intent) {
        const payload = notificacionV19InstalarITValidarIntencion_(intent, audienceId, ctx);
        resumable = notificacionV19InstalarITValidarEstadoDestino_(ctx, payload).pending.length > 0;
      }
    } catch (_) { resumable = false; }
    result.estado_instalacion = resumable ? 'INSTALACION_PARCIAL' : 'CONFIGURACION_CONFLICTIVA';
    result.recuperacion_auditada_posible = resumable;
    result.apta_para_instalar = false;
    if (!resumable) result.errores = [...result.errores, 'Hay reglas parciales sin una intención de instalación verificable.'];
  }
  Logger.log(JSON.stringify(result));
  return result;
}

const NOTIFICACION_V19_INSTALAR_IT_INTENT_ID_ = 'EV19:ADMIN:INSTALAR_REGLAS_IT_SALIDA:INTENCION';
const NOTIFICACION_V19_INSTALAR_IT_COMPLETED_ID_ = 'EV19:ADMIN:INSTALAR_REGLAS_IT_SALIDA:VERIFICADA';
const NOTIFICACION_V19_INSTALAR_IT_ACTION_INTENT_ = 'INSTALAR_REGLAS_IT_SALIDA_V19_INTENCION';
const NOTIFICACION_V19_INSTALAR_IT_ACTION_COMPLETED_ = 'INSTALAR_REGLAS_IT_SALIDA_V19_VERIFICADA';

function notificacionV19ResolverAudienciaActualIT_(ctx) {
  const audit = notificacionV19AuditarAudienciasITSalida_(ctx);
  const exactRows = ctxLeerTablaV18_(ctx, 'Audiencias').filter(row => String(row.codigo || '') === 'IT');
  if (exactRows.length !== 1 || !notificacionV19Activo_(exactRows[0].activo)) {
    notificacionV19Error_('se requiere exactamente una audiencia activa con código exacto IT.');
  }
  const audienceId = String(exactRows[0].audiencia_id || '');
  if (!audienceId || audit.audiencias_reutilizables_para_las_siete.length !== 1 || audit.audiencias_reutilizables_para_las_siete[0] !== audienceId) {
    notificacionV19Error_('la audiencia IT no tiene una identidad única y permisos explícitos para las siete operaciones.');
  }
  return { audiencia_id: audienceId, audit };
}

function notificacionV19InstalarITAuditoriaPorId_(ctx, eventId) {
  const matches = ctxLeerTablaV18_(ctx, 'Auditoria').filter(row => row.evento_id === eventId);
  if (matches.length > 1) notificacionV19Error_('hay IDs deterministas de auditoría duplicados para la instalación IT.');
  return matches[0] || null;
}

function notificacionV19InstalarITAuditoriaCompletaCoherente_(ctx, audienceId) {
  try {
    const intent = notificacionV19InstalarITAuditoriaPorId_(ctx, NOTIFICACION_V19_INSTALAR_IT_INTENT_ID_);
    const completed = notificacionV19InstalarITAuditoriaPorId_(ctx, NOTIFICACION_V19_INSTALAR_IT_COMPLETED_ID_);
    if (!intent || !completed || completed.accion !== NOTIFICACION_V19_INSTALAR_IT_ACTION_COMPLETED_ ||
        completed.entidad !== 'CONFIGURACION' || completed.entidad_id !== 'ReglasNotificacion' ||
        completed.valor_anterior !== JSON.stringify({ intencion: NOTIFICACION_V19_INSTALAR_IT_INTENT_ID_ }) ||
        !completed.usuario || !completed.fecha_hora) return false;
    const payload = notificacionV19InstalarITValidarIntencion_(intent, audienceId, ctx);
    if (notificacionV19InstalarITValidarEstadoDestino_(ctx, payload).pending.length) return false;
    const ruleSheet = ctxHojaV18_(ctx, 'ReglasNotificacion');
    const residue = ruleSheet.getRange(22, 1, 1, DB.ReglasNotificacion.length);
    if (!notificacionV19InstalarITFilaVacia_(residue.getValues()[0], residue.getFormulas()[0])) return false;
    const oldCount = (ctx._rows.ReglasNotificacion || []).filter(record => !payload.regla_ids.includes(String(record.data.regla_id || ''))).length;
    if (oldCount !== 31) return false;
    const expected = { audiencia_id: payload.audiencia_id, evento_codigo: payload.evento_codigo, operaciones: payload.operaciones,
      regla_ids: payload.regla_ids, rango: [payload.fila_inicial, payload.fila_final], reglas_verificadas: 7,
      reglas_historicas_preservadas: 31, resoluciones_it: 7, verificado: true };
    return completed.valor_nuevo === JSON.stringify(expected);
  } catch (_) { return false; }
}

function notificacionV19InstalarITHashReglasBase_(ctx, excludedIds) {
  return notificacionV19HashValidacionReglas_(JSON.parse(notificacionV19InstalarITSnapshotReglasBase_(ctx, excludedIds)));
}

function notificacionV19InstalarITSnapshotReglasBase_(ctx, excludedIds) {
  ctxLeerTablaV18_(ctx, 'ReglasNotificacion');
  const excluded = new Set(excludedIds || []);
  const rows = (ctx._rows.ReglasNotificacion || [])
    .filter(record => !excluded.has(String(record.data.regla_id || '')))
    .map(record => [record.rowNumber, record.data]);
  return JSON.stringify(rows);
}

function notificacionV19InstalarITNormalizarCelda_(value) {
  if (value instanceof Date) return value.toISOString();
  return value == null ? '' : value;
}

function notificacionV19InstalarITFilaCoincide_(actual, formulas, expected) {
  if (!actual || actual.length !== expected.length || !formulas || formulas.length !== expected.length || formulas.some(value => String(value || '') !== '')) return false;
  return actual.every((value, index) => notificacionV19InstalarITNormalizarCelda_(value) === notificacionV19InstalarITNormalizarCelda_(expected[index]));
}

function notificacionV19InstalarITFilaVacia_(actual, formulas) {
  if (!actual || actual.length !== DB.ReglasNotificacion.length || !formulas || formulas.length !== DB.ReglasNotificacion.length || formulas.some(value => String(value || '') !== '')) return false;
  const activeColumn = DB.ReglasNotificacion.indexOf('activo');
  return actual.every((value, index) => value === '' || value == null || (index === activeColumn && value === false));
}

function notificacionV19InstalarITLeerFilasDestino_(ctx, payload) {
  const sheet = ctxHojaV18_(ctx, 'ReglasNotificacion');
  if (payload.fila_inicial < 2 || payload.fila_final > sheet.getMaxRows()) notificacionV19Error_('el rango de la intención excede las filas físicas actuales.');
  const range = sheet.getRange(payload.fila_inicial, 1, payload.filas_previstas.length, DB.ReglasNotificacion.length);
  if (!range.getValues || !range.getFormulas) notificacionV19Error_('no se pueden volver a leer los destinos y sus fórmulas.');
  const values = range.getValues(), formulas = range.getFormulas();
  if (values.length !== payload.filas_previstas.length || formulas.length !== payload.filas_previstas.length) notificacionV19Error_('la lectura del rango de destino quedó incompleta.');
  return values.map((row, index) => ({ row: payload.fila_inicial + index, values: row, formulas: formulas[index] || [], expected: payload.filas_previstas[index] }));
}

function notificacionV19InstalarITValidarIntencion_(intent, audienceId, ctx) {
  if (!intent || intent.accion !== NOTIFICACION_V19_INSTALAR_IT_ACTION_INTENT_ || intent.entidad !== 'CONFIGURACION' ||
      intent.entidad_id !== 'ReglasNotificacion' || !intent.usuario || !intent.fecha_hora) {
    notificacionV19Error_('la intención de instalación está incompleta o contradice el contrato.');
  }
  let payload;
  try { payload = JSON.parse(intent.valor_nuevo || '{}'); } catch (_) { notificacionV19Error_('la intención de instalación no puede interpretarse.'); }
  const ops = NOTIFICACION_V19_SALIDA_OPERACIONES_OBJETIVO_DIAGNOSTICO_;
  if (!Array.isArray(payload.operaciones) || !Array.isArray(payload.regla_ids) || !Array.isArray(payload.filas_previstas)) {
    notificacionV19Error_('la intención no contiene las siete operaciones, IDs y filas previstos.');
  }
  if (payload.version_db !== '1.7.0' || payload.evento_codigo !== NOTIFICACION_V19_SALIDA_EVENTO_ ||
      payload.audiencia_id !== audienceId || JSON.stringify(payload.operaciones) !== JSON.stringify(ops) ||
      !Number.isInteger(payload.fila_inicial) || payload.filas_previstas.length !== ops.length ||
      payload.filas_previstas.some((row, i) => !Array.isArray(row) || row.length !== DB.ReglasNotificacion.length ||
        row[DB.ReglasNotificacion.indexOf('operacion_id')] !== ops[i] || row[DB.ReglasNotificacion.indexOf('regla_id')] !== payload.regla_ids[i])) {
    notificacionV19Error_('la intención no coincide con las siete reglas, el rango o la audiencia actual.');
  }
  if (!Array.isArray(payload.regla_ids) || payload.regla_ids.length !== ops.length || new Set(payload.regla_ids).size !== ops.length ||
      payload.regla_ids.some(id => !id) || payload.fila_final !== payload.fila_inicial + ops.length - 1) {
    notificacionV19Error_('la intención contiene IDs o rango no válidos.');
  }
  let before;
  try { before = JSON.parse(intent.valor_anterior || '{}'); } catch (_) { notificacionV19Error_('la firma de estado previo de la intención no puede leerse.'); }
  if (before.firma_reglas_base !== payload.firma_reglas_base || before.reglas_actuales !== 31) {
    notificacionV19Error_('la firma o el conteo de reglas previo no coincide con la intención durable.');
  }
  const currentSnapshot = notificacionV19InstalarITSnapshotReglasBase_(ctx, payload.regla_ids);
  const currentHash = notificacionV19HashValidacionReglas_(JSON.parse(currentSnapshot));
  if (currentHash !== payload.firma_reglas_base || currentSnapshot !== payload.snapshot_reglas_base) {
    notificacionV19Error_('las reglas preexistentes cambiaron desde la intención; se bloquea la recuperación.');
  }
  return payload;
}

function notificacionV19InstalarITValidarEstadoDestino_(ctx, payload) {
  const slots = notificacionV19InstalarITLeerFilasDestino_(ctx, payload);
  const byId = new Map();
  (ctx._rows.ReglasNotificacion || []).forEach(record => {
    const id = String(record.data.regla_id || '');
    if (payload.regla_ids.includes(id)) {
      if (byId.has(id)) notificacionV19Error_('un ID previsto aparece duplicado en ReglasNotificacion.');
      byId.set(id, record);
    }
  });
  const pending = [];
  slots.forEach((slot, index) => {
    const expected = payload.filas_previstas[index];
    const id = payload.regla_ids[index];
    const existing = byId.get(id);
    if (existing && existing.rowNumber !== slot.row) notificacionV19Error_('una regla prevista aparece fuera de su fila auditada.');
    if (notificacionV19InstalarITFilaCoincide_(slot.values, slot.formulas, expected)) {
      if (!existing) notificacionV19Error_('el contenido previsto no está indexado como regla; requiere revisión.');
      return;
    }
    if (notificacionV19InstalarITFilaVacia_(slot.values, slot.formulas)) {
      if (existing) notificacionV19Error_('el ID previsto existe, pero su fila no coincide con el contenido auditado.');
      pending.push({ row: slot.row, values: expected });
      return;
    }
    notificacionV19Error_('la fila de destino ' + slot.row + ' no está vacía ni coincide exactamente con la intención auditada.');
  });
  const plannedIds = new Set(payload.regla_ids);
  const eventRules = ctxLeerTablaV18_(ctx, 'ReglasNotificacion').filter(row => row.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_);
  const unexpected = eventRules.filter(row => !plannedIds.has(String(row.regla_id || '')));
  if (unexpected.length) notificacionV19Error_('hay reglas del evento fuera de la intención auditada; requiere revisión administrativa.');
  if (byId.size !== slots.filter(slot => !notificacionV19InstalarITFilaVacia_(slot.values, slot.formulas)).length) {
    notificacionV19Error_('la cantidad de reglas escritas no coincide con las filas auditadas.');
  }
  return { slots, pending };
}

function notificacionV19InstalarITCrearPayload_(ctx, audienceId, preview) {
  if (!preview.apta_para_instalar || preview.reglas_propuestas.length !== NOTIFICACION_V19_SALIDA_OPERACIONES_OBJETIVO_DIAGNOSTICO_.length) {
    notificacionV19Error_('la previsualización no autoriza la instalación inicial.');
  }
  if (ctxLeerTablaV18_(ctx, 'ReglasNotificacion').length !== 31) {
    notificacionV19Error_('el instalador requiere las 31 reglas preexistentes confirmadas antes de crear la intención.');
  }
  const range = preview.capacidad;
  if (!range || !range.capacidad_suficiente || !range.inspeccion_completa || !preview.rango_destino.inspeccion_completa ||
      preview.rango_destino.filas_con_datos.length || preview.rango_destino.filas_con_formulas.length || !preview.validacion_fisica.admite_codigo) {
    notificacionV19Error_('la capacidad, destino o validación física no está verificada.');
  }
  const timestamp = new Date();
  const ids = NOTIFICACION_V19_SALIDA_OPERACIONES_OBJETIVO_DIAGNOSTICO_.map(() => String(dbNuevoId_() || ''));
  if (ids.some(id => !id) || new Set(ids).size !== ids.length) notificacionV19Error_('no se pudieron generar siete IDs únicos para las reglas.');
  const rows = NOTIFICACION_V19_SALIDA_OPERACIONES_OBJETIVO_DIAGNOSTICO_.map((operationId, index) => {
    const rule = { regla_id: ids[index], evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, destinatario_tipo: 'AUDIENCIA',
      destinatario_ref: audienceId, operacion_id: operationId, canal: 'EMAIL', activo: true,
      comentario: 'V1.9: notificación IT de salida efectiva; regla específica para ' + operationId,
      creado_en: timestamp, actualizado_en: timestamp };
    notificacionV19ValidarRegla_(ctx, rule);
    return DB.ReglasNotificacion.map(column => rule[column] == null ? '' : rule[column]);
  });
  const snapshot = notificacionV19InstalarITSnapshotReglasBase_(ctx, []);
  const existingIds = new Set(ctxLeerTablaV18_(ctx, 'ReglasNotificacion').map(rule => String(rule.regla_id || '')));
  if (ids.some(id => existingIds.has(id))) notificacionV19Error_('un ID generado ya existe en ReglasNotificacion.');
  return { version_db: '1.7.0', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, audiencia_id: audienceId,
    operaciones: NOTIFICACION_V19_SALIDA_OPERACIONES_OBJETIVO_DIAGNOSTICO_.slice(),
    fila_inicial: range.fila_inicial, fila_final: range.fila_final, regla_ids: ids, filas_previstas: rows,
    firma_reglas_base: notificacionV19HashValidacionReglas_(JSON.parse(snapshot)), snapshot_reglas_base: snapshot, cantidad_esperada: 7 };
}

/** PREPARADA, NO AUTORIZADA: instala siete reglas IT bajo lock y con recuperación auditada. */
function instalarReglasITSalidaEfectivaV19() {
  let profile = authExigirAdminGlobal_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) notificacionV19Error_('no se pudo adquirir ScriptLock para instalar reglas IT.');
  try {
    profile = authExigirAdminGlobal_();
    let ctx = ctxCrearV18_();
    const procedureFlag = notificacionV19FlagExacto_(ctx, 'PROCEDIMIENTOS_V19_ACTIVO');
    const notificationsFlag = notificacionV19FlagExacto_(ctx, 'NOTIFICACIONES_V19_ACTIVAS');
    if (procedureFlag !== 'NO' || notificationsFlag !== 'NO') notificacionV19Error_('el instalador exige ambos motores desactivados.');
    if (!profile || !profile.email) notificacionV19Error_('no se pudo identificar al administrador autenticado.');
    const audience = notificacionV19ResolverAudienciaActualIT_(ctx);
    const intent = notificacionV19InstalarITAuditoriaPorId_(ctx, NOTIFICACION_V19_INSTALAR_IT_INTENT_ID_);
    const completed = notificacionV19InstalarITAuditoriaPorId_(ctx, NOTIFICACION_V19_INSTALAR_IT_COMPLETED_ID_);
    if (completed && !intent) notificacionV19Error_('hay auditoría de finalización sin intención correlacionada.');

    if (!intent) {
      const preview = notificacionV19PrevisualizarInstalacionReglasITSalida_(ctx, audience.audiencia_id, false);
      if (preview.errores.length) notificacionV19Error_('preflight bloqueó la instalación: ' + preview.errores.join(' '));
      const payload = notificacionV19InstalarITCrearPayload_(ctx, audience.audiencia_id, preview);
      const before = { firma_reglas_base: payload.firma_reglas_base, reglas_actuales: ctxLeerTablaV18_(ctx, 'ReglasNotificacion').length };
      notificacionV19InsertarFilasLogicas_(ctx, 'Auditoria', [{ evento_id: NOTIFICACION_V19_INSTALAR_IT_INTENT_ID_, fecha_hora: new Date(),
        usuario: profile.email, entidad: 'CONFIGURACION', entidad_id: 'ReglasNotificacion', accion: NOTIFICACION_V19_INSTALAR_IT_ACTION_INTENT_,
        valor_anterior: JSON.stringify(before), valor_nuevo: JSON.stringify(payload),
        motivo: 'Intención de instalar siete reglas específicas de audiencia IT para SALIDA_EFECTIVA_CONFIRMADA.' + (profile.usuario_id ? ' usuario_id=' + profile.usuario_id : '') }]);
      ctxInvalidarTablaV18_(ctx, 'Auditoria');
      ctx = ctxCrearV18_();
      const persistedIntent = notificacionV19InstalarITAuditoriaPorId_(ctx, NOTIFICACION_V19_INSTALAR_IT_INTENT_ID_);
      notificacionV19InstalarITValidarIntencion_(persistedIntent, audience.audiencia_id, ctx);
    }

    const persistedIntent = notificacionV19InstalarITAuditoriaPorId_(ctx, NOTIFICACION_V19_INSTALAR_IT_INTENT_ID_);
    const payload = notificacionV19InstalarITValidarIntencion_(persistedIntent, audience.audiencia_id, ctx);
    if (completed) {
      if (completed.accion !== NOTIFICACION_V19_INSTALAR_IT_ACTION_COMPLETED_ || completed.entidad !== 'CONFIGURACION' ||
          completed.entidad_id !== 'ReglasNotificacion' || completed.valor_anterior !== JSON.stringify({ intencion: NOTIFICACION_V19_INSTALAR_IT_INTENT_ID_ }) ||
          !completed.usuario || !completed.fecha_hora) notificacionV19Error_('la auditoría de finalización contradice la intención.');
    }
    const state = notificacionV19InstalarITValidarEstadoDestino_(ctx, payload);
    if (completed && state.pending.length) notificacionV19Error_('la auditoría indica finalización, pero faltan reglas previstas.');

    const currentPreview = notificacionV19PrevisualizarInstalacionReglasITSalida_(ctx, audience.audiencia_id, false);
    if (currentPreview.errores.length || currentPreview.reglas_propuestas.length !== state.pending.length) {
      notificacionV19Error_('la previsualización actual detectó una inconsistencia o un plan distinto al de la intención: ' + currentPreview.errores.join(' '));
    }
    if (state.pending.length === payload.filas_previstas.length) {
      const underLockPlan = notificacionV19PlanificarColaReglasIT_(ctx, payload.filas_previstas.length);
      if (underLockPlan.fila_inicial !== payload.fila_inicial || underLockPlan.fila_final !== payload.fila_final || !underLockPlan.capacidad_suficiente) {
        notificacionV19Error_('el rango semántico disponible cambió desde la intención.');
      }
      const validation = notificacionV19InspeccionarValidacionColumnaEvento_(ctx, 'ReglasNotificacion');
      if (!validation.admite_codigo) notificacionV19Error_('la validación física ya no admite el código del evento.');
    }

    let written = 0;
    for (const pending of state.pending) {
      ctx = ctxCrearV18_();
      const refreshedAudience = notificacionV19ResolverAudienciaActualIT_(ctx);
      if (refreshedAudience.audiencia_id !== payload.audiencia_id ||
          notificacionV19FlagExacto_(ctx, 'PROCEDIMIENTOS_V19_ACTIVO') !== 'NO' ||
          notificacionV19FlagExacto_(ctx, 'NOTIFICACIONES_V19_ACTIVAS') !== 'NO') {
        notificacionV19Error_('la barrera, la audiencia o los permisos cambiaron durante la escritura.');
      }
      const expectedState = notificacionV19InstalarITValidarEstadoDestino_(ctx, payload);
      if (!expectedState.pending.some(item => item.row === pending.row)) continue;
      if (notificacionV19InstalarITHashReglasBase_(ctx, payload.regla_ids) !== payload.firma_reglas_base) {
        notificacionV19Error_('las reglas históricas cambiaron bajo lock antes de escribir.');
      }
      if (!notificacionV19InspeccionarValidacionColumnaEvento_(ctx, 'ReglasNotificacion').admite_codigo) {
        notificacionV19Error_('la validación física cambió antes de escribir la regla pendiente.');
      }
      notificacionV19ValidarRegla_(ctx, Object.fromEntries(DB.ReglasNotificacion.map((key, i) => [key, pending.values[i]])));
      const physicalRow = pending.values.slice();
      ['creado_en', 'actualizado_en'].forEach(column => {
        const index = DB.ReglasNotificacion.indexOf(column);
        if (index >= 0 && typeof physicalRow[index] === 'string' && physicalRow[index]) physicalRow[index] = new Date(physicalRow[index]);
      });
      ctxEscribirRangoV18_(ctx, 'ReglasNotificacion', pending.row, 1, [physicalRow]);
      written++;
    }

    ctx = ctxCrearV18_();
    const finalAudience = notificacionV19ResolverAudienciaActualIT_(ctx);
    if (finalAudience.audiencia_id !== payload.audiencia_id || notificacionV19FlagExacto_(ctx, 'PROCEDIMIENTOS_V19_ACTIVO') !== 'NO' ||
        notificacionV19FlagExacto_(ctx, 'NOTIFICACIONES_V19_ACTIVAS') !== 'NO') notificacionV19Error_('el estado de seguridad cambió durante la instalación; revisar manualmente.');
    const finalState = notificacionV19InstalarITValidarEstadoDestino_(ctx, payload);
    if (finalState.pending.length) notificacionV19Error_('la verificación posterior detectó reglas pendientes; no se declara instalación completa.');
    if (notificacionV19InstalarITHashReglasBase_(ctx, payload.regla_ids) !== payload.firma_reglas_base) notificacionV19Error_('las reglas históricas cambiaron durante la instalación.');
    const verifiedPreview = notificacionV19PrevisualizarInstalacionReglasITSalida_(ctx, payload.audiencia_id, false);
    if (verifiedPreview.errores.length || verifiedPreview.reglas_actuales.length !== 7 || verifiedPreview.reglas_propuestas.length !== 0 ||
        verifiedPreview.destinatarios_autorizados_simulados.length !== 7 || verifiedPreview.destinatarios_autorizados_simulados.some(item => item.destinatarios_it_autorizados !== 1)) {
      notificacionV19Error_('la verificación de resoluciones efectivas no confirmó exactamente una audiencia IT por operación.');
    }
    if (notificacionV19InstalarITFilaVacia_(ctxHojaV18_(ctx, 'ReglasNotificacion').getRange(22, 1, 1, DB.ReglasNotificacion.length).getValues()[0],
        ctxHojaV18_(ctx, 'ReglasNotificacion').getRange(22, 1, 1, DB.ReglasNotificacion.length).getFormulas()[0]) === false) {
      notificacionV19Error_('la fila 22 dejó de estar semánticamente vacía; se bloquea la finalización.');
    }
    const oldCount = (ctx._rows.ReglasNotificacion || []).filter(record => !payload.regla_ids.includes(String(record.data.regla_id || ''))).length;
    if (oldCount !== 31) notificacionV19Error_('la cantidad de reglas históricas no coincide con las 31 confirmadas.');
    const completionAfter = { intencion: NOTIFICACION_V19_INSTALAR_IT_INTENT_ID_ };
    const completionPayload = { audiencia_id: payload.audiencia_id, evento_codigo: payload.evento_codigo, operaciones: payload.operaciones,
      regla_ids: payload.regla_ids, rango: [payload.fila_inicial, payload.fila_final], reglas_verificadas: 7,
      reglas_historicas_preservadas: oldCount, resoluciones_it: verifiedPreview.destinatarios_autorizados_simulados.length, verificado: true };
    const existingCompletion = notificacionV19InstalarITAuditoriaPorId_(ctx, NOTIFICACION_V19_INSTALAR_IT_COMPLETED_ID_);
    if (existingCompletion) {
      if (existingCompletion.accion !== NOTIFICACION_V19_INSTALAR_IT_ACTION_COMPLETED_ || existingCompletion.valor_anterior !== JSON.stringify(completionAfter) ||
          existingCompletion.valor_nuevo !== JSON.stringify(completionPayload) || !existingCompletion.usuario || !existingCompletion.fecha_hora) {
        notificacionV19Error_('la auditoría final existente no coincide con la verificación actual.');
      }
    } else {
      notificacionV19InsertarFilasLogicas_(ctx, 'Auditoria', [{ evento_id: NOTIFICACION_V19_INSTALAR_IT_COMPLETED_ID_, fecha_hora: new Date(),
        usuario: profile.email, entidad: 'CONFIGURACION', entidad_id: 'ReglasNotificacion', accion: NOTIFICACION_V19_INSTALAR_IT_ACTION_COMPLETED_,
        valor_anterior: JSON.stringify(completionAfter), valor_nuevo: JSON.stringify(completionPayload),
        motivo: 'Siete reglas IT verificadas después de instalación auditada.' + (profile.usuario_id ? ' usuario_id=' + profile.usuario_id : '') }]);
    }
    return { ok: true, estado: completed ? 'INSTALACION_PREVIAMENTE_COMPLETADA' : 'INSTALACION_COMPLETA', reglas_escritas: written, reglas_verificadas: 7,
      reglas_historicas_preservadas: oldCount, rango: [payload.fila_inicial, payload.fila_final] };
  } finally {
    lock.releaseLock();
  }
}

/** Diagnóstico visible, ADMIN global, estrictamente de solo lectura y sin datos personales. */
function diagnosticarOutboxSalidaEfectivaV19() {
  authExigirAdminGlobal_();
  const result = notificacionV19DiagnosticarSalidaEfectiva_(ctxCrearV18_());
  Logger.log(JSON.stringify(result));
  return result;
}

/** Previsualización integral ADMIN del outbox; solo lee y nunca materializa ni despacha. */
function previsualizarOutboxGeneralV19() {
  authExigirAdminGlobal_();
  const result = notificacionV19PrevisualizarOutboxGeneral_(ctxCrearV18_());
  Logger.log(JSON.stringify(result));
  return result;
}

function notificacionV19PrevisualizarOutboxGeneral_(ctx) {
  notificacionV19ExigirEsquemaRecuperacion_(ctx);
  const clip = (value, max) => String(value == null ? '' : value).slice(0, max || 120);
  ['ReglasNotificacion', 'Audiencias', 'MiembrosAudiencia', 'Usuarios', 'Permisos'].forEach(table => {
    if (JSON.stringify(ctxCabecerasV18_(ctx, table)) !== JSON.stringify(DB[table]) ||
        JSON.stringify(ctx._physicalHeaders[table] || []) !== JSON.stringify(DB[table])) {
      throw new Error('Encabezados incompatibles en ' + table + '.');
    }
  });
  const events = ctxLeerTablaV18_(ctx, 'EventosNotificacion');
  const deliveries = ctxLeerTablaV18_(ctx, 'Notificaciones');
  const movements = ctxLeerTablaV18_(ctx, 'Movimientos');
  const configRows = ctxLeerTablaV18_(ctx, 'Configuracion');
  const config = notificacionV19Config_(ctx);
  const configValue = key => {
    const rows = configRows.filter(row => row.clave === key);
    return { count: rows.length, value: rows.length === 1 ? String(rows[0].valor == null ? '' : rows[0].valor).trim() : '' };
  };
  const procedures = configValue('PROCEDIMIENTOS_V19_ACTIVO');
  const notifications = configValue('NOTIFICACIONES_V19_ACTIVAS');
  const cutoff = configValue('NOTIFICACIONES_V19_DESDE');
  const typeStatus = Object.create(null), eventStatus = Object.fromEntries(NOTIFICACION_V19_ESTADOS_EVENTO.map(state => [state, 0]));
  let unknownEventStates = 0;
  events.forEach(event => {
    const type = NOTIFICACION_V19_EVENTOS.includes(String(event.evento_codigo || '')) ? String(event.evento_codigo) : '(CODIGO_DESCONOCIDO)';
    const state = NOTIFICACION_V19_ESTADOS_EVENTO.includes(String(event.estado || '')) ? String(event.estado) : '(ESTADO_DESCONOCIDO)';
    if (!typeStatus[type]) typeStatus[type] = Object.create(null);
    typeStatus[type][state] = (typeStatus[type][state] || 0) + 1;
    if (Object.prototype.hasOwnProperty.call(eventStatus, state)) eventStatus[state]++;
    else unknownEventStates++;
  });
  const deliveryStatus = Object.fromEntries(NOTIFICACION_V19_ESTADOS.map(state => [state, 0]));
  let unknownDeliveryStates = 0;
  deliveries.forEach(delivery => {
    const state = NOTIFICACION_V19_ESTADOS.includes(String(delivery.estado || '')) ? String(delivery.estado) : '(ESTADO_DESCONOCIDO)';
    if (Object.prototype.hasOwnProperty.call(deliveryStatus, state)) deliveryStatus[state]++;
    else unknownDeliveryStates++;
  });

  const inconsistencies = [];
  let inconsistencyCount = 0;
  const sampleIssue = (kind, id) => {
    inconsistencyCount++;
    if (inconsistencies.length < 20) inconsistencies.push({ tipo: kind, id: String(id || '').slice(0, 100) });
  };
  const eventById = new Map();
  const eventIds = new Map(), dedupeKeys = new Map();
  const addIndex = (map, key, event) => { const k = String(key || ''); if (!k) return; if (!map.has(k)) map.set(k, []); map.get(k).push(event); };
  events.forEach(event => { addIndex(eventIds, event.evento_id, event); addIndex(dedupeKeys, event.dedupe_key, event); });
  eventIds.forEach((rows, id) => { if (rows.length !== 1) sampleIssue('evento_id_duplicado', id); else eventById.set(id, rows[0]); });
  dedupeKeys.forEach((rows, key) => { if (rows.length !== 1) sampleIssue('clave_evento_duplicada', key); });
  events.forEach(event => {
    if (!NOTIFICACION_V19_EVENTOS.includes(String(event.evento_codigo || ''))) sampleIssue('evento_codigo_desconocido', event.evento_id);
    if (!NOTIFICACION_V19_ESTADOS_EVENTO.includes(String(event.estado || ''))) sampleIssue('estado_evento_desconocido', event.evento_id);
    if (!event.evento_id || !event.dedupe_key || !event.creado_en) sampleIssue('evento_sin_identidad_o_fecha', event.evento_id);
    try { notificacionV19ValidarEvento_(ctx, { ...event, estado: '', procesado_en: '', ultimo_error: '' }); }
    catch (_) { sampleIssue('evento_contenido_invalido', event.evento_id); }
  });
  const deliveryIds = new Map(), deliveryKeys = new Map();
  deliveries.forEach(delivery => {
    addIndex(deliveryIds, delivery.notificacion_id, delivery);
    addIndex(deliveryKeys, delivery.clave_deduplicacion, delivery);
    if (!eventById.has(String(delivery.evento_id || ''))) sampleIssue('entrega_sin_evento', delivery.notificacion_id);
    if (!NOTIFICACION_V19_ESTADOS.includes(String(delivery.estado || ''))) sampleIssue('estado_entrega_desconocido', delivery.notificacion_id);
    const linkedEvent = eventById.get(String(delivery.evento_id || ''));
    if (linkedEvent && (delivery.movimiento_id !== linkedEvent.movimiento_id || delivery.evento_codigo !== linkedEvent.evento_codigo || delivery.canal !== 'EMAIL')) {
      sampleIssue('entrega_con_relacion_o_canal_contradictorio', delivery.notificacion_id);
    }
    if (linkedEvent && ['ENVIANDO', 'ENVIADA', 'INCIERTA'].includes(String(delivery.estado || '')) && linkedEvent.estado !== 'PROCESADO') {
      sampleIssue('entrega_activa_sin_evento_materializado', delivery.notificacion_id);
    }
  });
  deliveryIds.forEach((rows, id) => { if (rows.length !== 1) sampleIssue('notificacion_id_duplicado', id); });
  deliveryKeys.forEach((rows, key) => { if (rows.length !== 1) sampleIssue('clave_entrega_duplicada', key); });
  const deliveriesByEvent = new Map();
  deliveries.forEach(delivery => {
    const id = String(delivery.evento_id || '');
    if (!deliveriesByEvent.has(id)) deliveriesByEvent.set(id, []);
    deliveriesByEvent.get(id).push(delivery);
  });
  events.forEach(event => {
    const related = deliveriesByEvent.get(String(event.evento_id || '')) || [];
    if (event.estado === 'PENDIENTE' && related.length) sampleIssue('evento_pendiente_con_entregas_parciales', event.evento_id);
    if (event.estado === 'PROCESADO' && !event.procesado_en) sampleIssue('evento_procesado_sin_timestamp', event.evento_id);
    if (event.estado === 'ERROR' && !String(event.ultimo_error || '').trim()) sampleIssue('evento_error_sin_detalle', event.evento_id);
    if (event.estado === 'PROCESADO' && related.some(row => !['PENDIENTE', 'ENVIANDO', 'ENVIADA', 'ERROR', 'INCIERTA', 'DESCARTADA'].includes(String(row.estado || '')))) {
      sampleIssue('evento_procesado_con_entrega_invalida', event.evento_id);
    }
  });

  const eligibleAll = events.filter(event => event.estado === 'PENDIENTE' && ['NEGOCIO', 'ALERTA'].includes(event.origen) &&
    notificacionV19EventoDentroCorte_(event, config.desde) &&
    (event.evento_codigo !== NOTIFICACION_V19_SALIDA_EVENTO_ || notificacionV19SalidaDespachoHabilitado_(ctx)));
  const estimatedBatch = notificacionV19OrdenarEventosCola_(eligibleAll, NOTIFICACION_V19_MAX_LOTE);
  const audienceRows = ctxLeerTablaV18_(ctx, 'Audiencias');
  const batchPreviews = estimatedBatch.map(event => {
    try {
      const ruleResolution = notificacionV19ResolverReglas_(ctx, event);
      const recipientResolution = notificacionV19ResolverDestinatarios_(ctx, event);
      const resolved = recipientResolution.destinatarios || [];
      const modeRecipients = config.modo === 'PRUEBA'
        ? (config.emailPrueba ? [config.emailPrueba] : [])
        : resolved.map(row => row.email);
      const eventRules = ruleResolution.reglas.map(rule => ({ regla_id: clip(rule.regla_id, 100), operacion_id: clip(rule.operacion_id || 'GENERAL', 80),
        destinatario_tipo: clip(rule.destinatario_tipo, 40), audiencia_id: rule.destinatario_tipo === 'AUDIENCIA' ? clip(rule.destinatario_ref, 120) : '', canal: clip(rule.canal, 20) }));
      const allAudienceIds = [...new Set(eventRules.filter(rule => rule.audiencia_id).map(rule => rule.audiencia_id))];
      const audiences = allAudienceIds.slice(0, 10).map(id => {
        const audience = audienceRows.find(row => String(row.audiencia_id || '') === id);
        return { audiencia_id: clip(id), codigo: clip(audience && audience.codigo || '(AUSENTE)', 80) };
      });
      const existing = deliveriesByEvent.get(String(event.evento_id || '')) || [];
      const problems = (ruleResolution.diagnosticos || []).map(row => row.tipo).concat((recipientResolution.diagnosticos || []).map(row => row.tipo));
      return { evento_id: clip(event.evento_id), evento_codigo: clip(event.evento_codigo, 80), movimiento_id: clip(event.movimiento_id), operacion_id: clip(event.operacion_id, 80),
        estado: event.estado, reglas_aplicables_total: eventRules.length, reglas_aplicables: eventRules.slice(0, 10), reglas_omitidas: Math.max(0, eventRules.length - 10),
        audiencias_total: allAudienceIds.length, audiencias: audiences, audiencias_omitidas: Math.max(0, allAudienceIds.length - 10), destinatarios_resueltos_count: resolved.length,
        destinatarios_resueltos: resolved.slice(0, 5).map(row => clip(row.email, 254)), destinatarios_resueltos_omitidos: Math.max(0, resolved.length - 5),
        modo_entrega_estimado: config.modo || 'INVALIDO', destinatarios_entrega_estimada: [...new Set(modeRecipients)].slice(0, 5).map(email => clip(email, 254)),
        entregas_existentes: existing.length, entregas_pendientes_envio: existing.filter(row => ['PENDIENTE', 'ERROR'].includes(row.estado)).length,
        diagnosticos: [...new Set(problems)].slice(0, 8) };
    } catch (error) {
      sampleIssue('no_se_pudo_resolver_evento_para_previsualizacion', event.evento_id);
      return { evento_id: clip(event.evento_id), evento_codigo: clip(event.evento_codigo, 80), operacion_id: clip(event.operacion_id, 80),
        estado: event.estado, bloqueado: true, motivo: notificacionV19SanitizarError_(error) };
    }
  });

  const statusDeliveryByEvent = event => {
    const related = deliveriesByEvent.get(String(event.evento_id || '')) || [];
    const counts = Object.fromEntries(NOTIFICACION_V19_ESTADOS.map(state => [state, 0]));
    counts.DESCONOCIDO = 0;
    related.forEach(row => { const state = String(row.estado || ''); counts[Object.prototype.hasOwnProperty.call(counts, state) ? state : 'DESCONOCIDO']++; });
    return counts;
  };
  const targetMoves = movements.filter(move => String(move.codigo || '') === 'OFF-2026-0007');
  const targetMoveIds = new Set(targetMoves.map(move => String(move.movimiento_id || '')));
  const targetEvents = events.filter(event => targetMoveIds.has(String(event.movimiento_id || '')) && event.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_);
  const remainingTries = delivery => Number(delivery.intentos || 0) < NOTIFICACION_V19_MAX_INTENTOS;
  const candidateDeliveries = deliveries.filter(delivery => {
    if (delivery.modo !== config.modo || !['PENDIENTE', 'ERROR'].includes(delivery.estado) || !remainingTries(delivery)) return false;
    const event = eventById.get(String(delivery.evento_id || ''));
    if (!event || event.estado !== 'PROCESADO' || !['NEGOCIO', 'ALERTA'].includes(event.origen) ||
        !notificacionV19EventoDentroCorte_(event, config.desde)) return false;
    if (event.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_ &&
        (!notificacionV19SalidaDespachoHabilitado_(ctx) || !notificacionV19EntregaSalidaDestinatarioAutorizado_(ctx, event, delivery))) return false;
    return true;
  });
  const urgentDeliveries = candidateDeliveries.filter(delivery => eventById.get(String(delivery.evento_id)).evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_);
  const ordinaryDeliveries = candidateDeliveries.filter(delivery => eventById.get(String(delivery.evento_id)).evento_codigo !== NOTIFICACION_V19_SALIDA_EVENTO_);
  const orderedDeliveryPreview = [];
  let urgentStreak = 0;
  while (orderedDeliveryPreview.length < NOTIFICACION_V19_MAX_LOTE && (urgentDeliveries.length || ordinaryDeliveries.length)) {
    const takeUrgent = urgentDeliveries.length && (urgentStreak < NOTIFICACION_V19_SALIDA_MAX_RACHA_PRIORITARIA_ || !ordinaryDeliveries.length);
    const delivery = takeUrgent ? urgentDeliveries.shift() : ordinaryDeliveries.shift();
    const event = eventById.get(String(delivery.evento_id || ''));
    orderedDeliveryPreview.push({ evento_id: clip(event.evento_id), evento_codigo: clip(event.evento_codigo, 80), notificacion_id: clip(delivery.notificacion_id),
      estado: clip(delivery.estado, 40), intentos: Number(delivery.intentos || 0), destinatario: clip(delivery.destinatario, 254), modo: clip(delivery.modo, 20) });
    urgentStreak = takeUrgent ? urgentStreak + 1 : 0;
  }
  const targetConfirmation = targetMoves.length === 1 ? notificacionV19SalidaValidarConfirmacionPersistida_(ctx, targetMoves[0]) : null;
  const targetExpected = targetConfirmation && targetConfirmation.estado === 'CONFIRMACION_COMPLETA'
    ? notificacionV19SalidaEventoEsperado_(ctx, targetConfirmation) : null;
  const exitOutbox = notificacionV19DiagnosticarSalidaEfectiva_(ctx);
  const targetOutbox = targetEvents.length ? targetEvents.slice(0, 20).map(event => ({ evento_id: clip(event.evento_id), estado: event.estado,
    operacion_id: event.operacion_id, entregas: statusDeliveryByEvent(event),
    coincide_con_confirmacion: !!(targetExpected && notificacionV19SalidaCoincideEvento_(event, targetExpected)),
    eventos_con_mismo_id: (eventIds.get(String(event.evento_id || '')) || []).length,
    eventos_con_misma_clave: (dedupeKeys.get(String(event.dedupe_key || '')) || []).length })) : null;
  const triggerState = verificarTriggersNotificacionesV19();
  const exactConfig = ['PROCEDIMIENTOS_V19_ACTIVO', 'NOTIFICACIONES_V19_ACTIVAS', 'NOTIFICACIONES_V19_MODO', 'NOTIFICACIONES_V19_DESDE']
    .map(key => { const state = configValue(key); return { clave: key, filas: state.count, valor: state.count === 1 ? state.value : null }; });
  const blockers = [];
  const hasPendingExit = estimatedBatch.some(event => event.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_);
  if (hasPendingExit && (procedures.count !== 1 || procedures.value.toUpperCase() !== 'SI')) {
    blockers.push('PROCEDIMIENTOS_V19_ACTIVO no está exactamente en SI; el evento prioritario de salida no sería elegible.');
  }
  if (notifications.count !== 1 || notifications.value.toUpperCase() !== 'SI') blockers.push('NOTIFICACIONES_V19_ACTIVAS no está exactamente en SI.');
  if (config.problemas.length) blockers.push(...config.problemas);
  if (!notificacionV19FechaDesde_(config.desde)) blockers.push('NOTIFICACIONES_V19_DESDE no contiene un corte válido.');
  if (!triggerState.completo) blockers.push('No están instalados ambos triggers; el despacho automático está deshabilitado (el procesador manual sigue siendo un escritor y no se debe ejecutar en esta fase).');
  if (estimatedBatch.some(event => event.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_) && !notificacionV19SalidaDespachoHabilitado_(ctx)) {
    blockers.push('La barrera del circuito de salida efectiva impide el despacho de sus eventos.');
  }
  const automaticDispatchAvailable = triggerState.completo && notifications.count === 1 && notifications.value.toUpperCase() === 'SI' && !config.problemas.length &&
    !!notificacionV19FechaDesde_(config.desde) &&
    (!hasPendingExit || notificacionV19SalidaDespachoHabilitado_(ctx));
  const result = {
    solo_lectura: true, esquema: '1.7.0', encabezados_verificados: true,
    eventos_total: events.length, eventos_por_tipo_y_estado: typeStatus,
    eventos: { pendientes_materializacion: eventStatus.PENDIENTE, procesados_materializados: eventStatus.PROCESADO,
      fallidos: eventStatus.ERROR, procesando: eventStatus.PROCESANDO, descartados: eventStatus.DESCARTADO, estados_desconocidos: unknownEventStates,
      elegibles_por_corte_y_origen_si_se_habilita: eligibleAll.length, fuera_del_lote_por_limite: Math.max(0, eligibleAll.length - estimatedBatch.length),
      lote_estimado: estimatedBatch.length, lote_maximo: NOTIFICACION_V19_MAX_LOTE },
    entregas: { total: deliveries.length, por_estado: deliveryStatus, estados_desconocidos: unknownDeliveryStates,
      pendientes_envio: deliveryStatus.PENDIENTE, errores: deliveryStatus.ERROR,
      pendientes_o_error: deliveryStatus.PENDIENTE + deliveryStatus.ERROR, inciertas: deliveryStatus.INCIERTA,
      enviando: deliveryStatus.ENVIANDO, enviadas: deliveryStatus.ENVIADA,
      muestra: deliveries.slice(0, 20).map(delivery => ({ notificacion_id: clip(delivery.notificacion_id), evento_id: clip(delivery.evento_id),
        estado: clip(delivery.estado, 40), intentos: Number(delivery.intentos || 0), destinatario: clip(delivery.destinatario, 254), modo: clip(delivery.modo, 20) })),
      muestra_omitida: Math.max(0, deliveries.length - 20) },
    inconsistencias: { total: inconsistencyCount, muestras_limitadas: inconsistencies },
    evento_salida_off_2026_0007: targetEvents.length ? { total: targetEvents.length, omitidos: Math.max(0, targetEvents.length - 20), eventos: targetOutbox } :
      { encontrado: false, movimiento_encontrado: targetMoves.length === 1,
        confirmacion: targetConfirmation ? targetConfirmation.estado : 'NO_VERIFICABLE',
        outbox_ausente: !!(targetConfirmation && targetConfirmation.estado === 'CONFIRMACION_COMPLETA'),
        motivo: targetConfirmation && targetConfirmation.motivo || '' },
    integridad_outbox_salida: { confirmaciones_completas: exitOutbox.confirmacion_completa,
      confirmaciones_sin_evento: exitOutbox.outbox_ausente, confirmaciones_parciales_o_invalidas: exitOutbox.confirmacion_parcial_o_invalida,
      eventos_duplicados_o_contradictorios: exitOutbox.outbox_duplicado_o_contradictorio,
      transiciones_laborales_pendientes: exitOutbox.transicion_laboral_pendiente,
      casos: exitOutbox.casos.slice(0, 10), casos_omitidos: Math.max(0, exitOutbox.casos_totales - Math.min(10, exitOutbox.casos.length)) },
    lote_estimado_detalle: batchPreviews,
    entregas_que_podrian_reservarse: { candidatas: candidateDeliveries.length, lote_estimado: orderedDeliveryPreview.length,
      lote_maximo: NOTIFICACION_V19_MAX_LOTE, detalle: orderedDeliveryPreview },
    bloqueos_actuales: { configuracion_requerida: exactConfig, notificaciones_activas: notifications.count === 1 && notifications.value.toUpperCase() === 'SI',
      triggers: triggerState, automatizacion_disponible: automaticDispatchAvailable,
      procesador_manual_disponible: true, barrera_salida_efectiva_abierta: salidaEfectivaV19BarreraAbierta_(), motivos: [...new Set(blockers)] },
    distinciones: { evento_pendiente: 'espera materialización; todavía no es una entrega', evento_procesado: 'entregas materializadas, no enviadas necesariamente',
      entrega_pendiente: 'espera reserva/envío; ERROR solo es reintentable según la política vigente', enviada: 'MailApp retornó, no confirma recepción', incierta: 'no se reenvía automáticamente' }
  };
  return result;
}

const NOTIFICACION_V19_RECUPERAR_SALIDA_INTENT_ACTION_ = 'RECUPERAR_MATERIALIZACION_SALIDA_V19_INTENCION';
const NOTIFICACION_V19_RECUPERAR_SALIDA_DONE_ACTION_ = 'RECUPERAR_MATERIALIZACION_SALIDA_V19_VERIFICADA';

/** Solo inspecciona filas físicas relacionadas con el evento; recoge también restos sin ID lógico. */
function notificacionV19FilasFisicasEntregaEvento_(ctx, event) {
  const sheet = ctxHojaV18_(ctx, 'Notificaciones');
  const last = Number(sheet.getLastRow());
  if (last < 2) return [];
  const width = DB.Notificaciones.length;
  const range = sheet.getRange(2, 1, last - 1, width);
  const values = range.getValues(), formulas = range.getFormulas();
  const idx = Object.fromEntries(DB.Notificaciones.map((column, i) => [column, i]));
  const rows = [];
  values.forEach((row, offset) => {
    const eventId = String(row[idx.evento_id] || '');
    const movementId = String(row[idx.movimiento_id] || '');
    const code = String(row[idx.evento_codigo] || '');
    const key = String(row[idx.clave_deduplicacion] || '');
    if (eventId !== event.evento_id && !(movementId === event.movimiento_id && (!code || code === event.evento_codigo)) &&
        !key.startsWith(String(event.evento_id) + '|EMAIL|')) return;
    const data = {};
    DB.Notificaciones.forEach((name, column) => { data[name] = row[column]; });
    rows.push({ rowNumber: offset + 2, data, has_formula: (formulas[offset] || []).some(value => String(value || '') !== '') });
  });
  return rows;
}

function notificacionV19FilasEntregaSinEventoFisico_(ctx) {
  const sheet = ctxHojaV18_(ctx, 'Notificaciones');
  const last = Number(sheet.getLastRow());
  if (last < 2) return [];
  const range = sheet.getRange(2, 1, last - 1, DB.Notificaciones.length);
  const values = range.getValues(), formulas = range.getFormulas();
  const eventIndex = DB.Notificaciones.indexOf('evento_id');
  return values.reduce((rows, row, offset) => {
    const formula = (formulas[offset] || []).some(value => String(value || '') !== '');
    const present = row.some(value => value !== '' && value !== null && value !== undefined);
    if (!String(row[eventIndex] || '').trim() && (present || formula)) rows.push(offset + 2);
    return rows;
  }, []);
}

function notificacionV19RecuperacionAuditIds_(eventId) {
  return { intent: 'EV19:ADMIN:RECUPERAR_MATERIALIZACION_SALIDA:' + eventId + ':INTENCION',
    done: 'EV19:ADMIN:RECUPERAR_MATERIALIZACION_SALIDA:' + eventId + ':VERIFICADA' };
}

function notificacionV19ExigirEsquemaRecuperacion_(ctx) {
  salidaEfectivaV19ExigirEsquema17_(ctx);
  ['EventosNotificacion', 'Notificaciones', 'Auditoria', 'Configuracion', 'Personas', 'Operaciones', 'ContinuidadAccesos'].forEach(table => {
    const headers = ctxCabecerasV18_(ctx, table);
    if (JSON.stringify(headers) !== JSON.stringify(DB[table]) || JSON.stringify(ctx._physicalHeaders[table] || []) !== JSON.stringify(DB[table])) {
      throw new Error('Encabezados incompatibles en ' + table + '.');
    }
  });
}

function notificacionV19InsertarEntregaRecuperacion_(ctx, delivery) {
  ctxLeerTablaV18_(ctx, 'Notificaciones');
  const sheet = ctxHojaV18_(ctx, 'Notificaciones');
  const row = Math.max(2, Number(ctx._rowBounds.Notificaciones.lastDataRow || 1) + 1);
  if (row > Number(sheet.getMaxRows())) throw new Error('No hay fila física disponible para la entrega faltante; no se ampliará la hoja.');
  const range = sheet.getRange(row, 1, 1, DB.Notificaciones.length);
  const values = range.getValues()[0] || [], formulas = range.getFormulas()[0] || [];
  if (values.some(value => value !== '' && value !== null && value !== undefined) || formulas.some(value => String(value || '') !== '')) {
    throw new Error('La fila física de destino contiene datos o fórmulas; no se sobrescribirá.');
  }
  notificacionV19InsertarFilasLogicas_(ctx, 'Notificaciones', [delivery]);
}

function notificacionV19RecuperacionPlan_(ctx, eventId, profile) {
  const result = { evento_id: String(eventId || ''), estado: 'BLOQUEADA', recuperable: false,
    motivo_bloqueo: [], entregas_existentes: 0, entregas_esperadas: 0, entregas_faltantes: 0,
    entregas_compatibles: 0, evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_ };
  try {
    notificacionV19ExigirEsquemaRecuperacion_(ctx);
    const flags = ctxLeerTablaV18_(ctx, 'Configuracion');
    const flag = name => flags.filter(row => row.clave === name);
    const proc = flag('PROCEDIMIENTOS_V19_ACTIVO'), notifications = flag('NOTIFICACIONES_V19_ACTIVAS');
    if (proc.length !== 1 || String(proc[0].valor || '').trim().toUpperCase() !== 'NO') result.motivo_bloqueo.push('La barrera de procedimientos debe permanecer exactamente en NO.');
    if (notifications.length !== 1 || String(notifications[0].valor || '').trim().toUpperCase() !== 'NO') result.motivo_bloqueo.push('La barrera de notificaciones debe permanecer exactamente en NO.');
    if (salidaEfectivaV19BarreraAbierta_()) result.motivo_bloqueo.push('La barrera de código del circuito IT debe permanecer cerrada.');
    const config = notificacionV19Config_(ctx);
    if (config.problemas.length || config.modo !== 'PRODUCCION') result.motivo_bloqueo.push('La configuración vigente no permite reconstruir una materialización de producción sin ambigüedad.');

    const allEvents = ctxLeerTablaV18_(ctx, 'EventosNotificacion');
    const idMatches = allEvents.filter(row => String(row.evento_id || '') === result.evento_id);
    if (idMatches.length !== 1) throw new Error('El ID exacto no identifica un único evento lógico.');
    const event = idMatches[0];
    result.estado_evento = event.estado;
    if (event.estado === 'ERROR') {
      result.error_clasificacion = 'ERROR_DE_MATERIALIZACION';
      result.error_materializacion = notificacionV19SanitizarError_(event.ultimo_error || '');
    }
    if (event.evento_codigo !== NOTIFICACION_V19_SALIDA_EVENTO_) throw new Error('El evento no corresponde a SALIDA_EFECTIVA_CONFIRMADA.');
    if (!['ERROR', 'PROCESADO'].includes(event.estado)) throw new Error('Solo se admite ERROR o el cierre de una recuperación previa verificable.');
    if (event.estado === 'ERROR' && !String(event.ultimo_error || '').trim()) throw new Error('ERROR carece de evidencia textual del fallo de materialización.');
    if (event.estado === 'PROCESADO' && !event.procesado_en) throw new Error('PROCESADO no tiene timestamp y no puede atribuirse a una recuperación interrumpida.');
    if (event.procesado_en && event.estado === 'ERROR') throw new Error('El evento combina ERROR con procesado_en; requiere investigación.');
    const physicalEvents = notificacionV19SalidaCandidatosFisicos_(ctx, event.movimiento_id, event);
    if (physicalEvents.length !== 1 || physicalEvents[0].has_formula || physicalEvents[0].data.evento_id !== event.evento_id) {
      throw new Error('La fila física del evento está duplicada, incompleta o contiene fórmulas.');
    }
    const movementRows = ctxFilasPorIndiceV18_(ctx, 'Movimientos', 'movimiento_id', event.movimiento_id);
    if (movementRows.length !== 1) throw new Error('El movimiento de origen no es único.');
    const confirmation = notificacionV19SalidaValidarConfirmacionPersistida_(ctx, movementRows[0].data);
    if (confirmation.estado !== 'CONFIRMACION_COMPLETA') throw new Error('La confirmación explícita y su auditoría no son válidas: ' + confirmation.estado + '.');
    const expectedEvent = notificacionV19SalidaEventoEsperado_(ctx, confirmation);
    if (!notificacionV19SalidaCoincideEvento_(event, expectedEvent)) throw new Error('El evento no coincide con la clave determinista y el snapshot confirmado.');
    result.clave_negocio = expectedEvent.dedupe_key;
    result.confirmacion_validada = true;

    const related = notificacionV19FilasFisicasEntregaEvento_(ctx, event);
    result.entregas_existentes = related.length;
    const unattributedDeliveryRows = notificacionV19FilasEntregaSinEventoFisico_(ctx);
    if (unattributedDeliveryRows.length) throw new Error('Existen filas físicas de entrega sin evento_id; no se puede descartar que correspondan a la materialización interrumpida.');
    if (related.some(row => row.has_formula)) throw new Error('Hay fórmulas en filas de entrega relacionadas.');
    const deliveryRows = ctxLeerTablaV18_(ctx, 'Notificaciones');
    const resolver = notificacionV19ResolverDestinatarios_(ctx, event);
    if (!resolver.destinatarios.length || resolver.diagnosticos.length) throw new Error('El resolvedor actual no puede validar inequívocamente la audiencia IT.');
    const expectedDeliveries = resolver.destinatarios.map(recipient => ({
      email: notificacionV19Email_(recipient.email), modo: 'PRODUCCION',
      key: [event.evento_id, 'EMAIL', notificacionV19Email_(recipient.email)].join('|')
    })).sort((a, b) => a.key.localeCompare(b.key));
    if (expectedDeliveries.some(row => !row.email) || new Set(expectedDeliveries.map(row => row.email)).size !== expectedDeliveries.length) {
      throw new Error('Destinatarios esperados vacíos o duplicados.');
    }
    result.entregas_esperadas = expectedDeliveries.length;
    const relatedData = related.map(row => row.data);
    const ids = relatedData.map(row => String(row.notificacion_id || ''));
    const keys = relatedData.map(row => String(row.clave_deduplicacion || ''));
    if (ids.some(id => !id) || new Set(ids).size !== ids.length || new Set(keys).size !== keys.length) throw new Error('IDs o claves de deduplicación duplicados o vacíos en entregas relacionadas.');
    const byKey = new Map();
    relatedData.forEach(row => {
      if (byKey.has(String(row.clave_deduplicacion || ''))) throw new Error('Clave de deduplicación repetida.');
      byKey.set(String(row.clave_deduplicacion || ''), row);
    });
    for (const row of relatedData) {
      if (!expectedDeliveries.some(expected => expected.key === row.clave_deduplicacion)) throw new Error('Existe una entrega extra o con clave ajena a la resolución actual.');
      const expectedRow = expectedDeliveries.find(expected => expected.key === row.clave_deduplicacion);
      if (row.evento_id !== event.evento_id || row.movimiento_id !== event.movimiento_id || row.evento_codigo !== event.evento_codigo ||
          !expectedRow || notificacionV19Email_(row.destinatario) !== expectedRow.email || row.canal !== 'EMAIL' || row.modo !== 'PRODUCCION') {
        throw new Error('Una entrega existente contradice el evento o el canal esperado.');
      }
      if (deliveryRows.filter(candidate => candidate.notificacion_id === row.notificacion_id).length !== 1) throw new Error('ID de entrega repetido fuera del evento relacionado.');
      if (row.estado === 'ERROR') throw new Error('Una entrega tiene ERROR propio de envío; no se reintentará como fallo de materialización.');
      if (row.estado !== 'PENDIENTE' || Number(row.intentos || 0) !== 0 || row.procesando_at || row.enviado_at) {
        throw new Error('Una entrega está ' + String(row.estado || 'SIN_ESTADO') + ' o tiene intentos; no se reintentará.');
      }
    }
    result.entregas_compatibles = relatedData.length;
    result.entregas_faltantes = expectedDeliveries.filter(row => !byKey.has(row.key)).length;
    const allKeys = deliveryRows.filter(row => row.clave_deduplicacion && expectedDeliveries.some(exp => exp.key === row.clave_deduplicacion));
    if (allKeys.length !== relatedData.length) throw new Error('Hay claves de entrega duplicadas u ocultas en el lector lógico.');

    const auditIds = notificacionV19RecuperacionAuditIds_(event.evento_id);
    const audits = ctxLeerTablaV18_(ctx, 'Auditoria');
    const intentRows = audits.filter(row => row.evento_id === auditIds.intent);
    const doneRows = audits.filter(row => row.evento_id === auditIds.done);
    if (intentRows.length > 1 || doneRows.length > 1) throw new Error('Auditoría de recuperación duplicada.');
    const intent = intentRows[0] || null, done = doneRows[0] || null;
    if (intent && (intent.accion !== NOTIFICACION_V19_RECUPERAR_SALIDA_INTENT_ACTION_ || intent.entidad !== 'EVENTO_NOTIFICACION' || intent.entidad_id !== event.evento_id)) throw new Error('Intención de recuperación contradictoria.');
    if (done && (done.accion !== NOTIFICACION_V19_RECUPERAR_SALIDA_DONE_ACTION_ || done.entidad !== 'EVENTO_NOTIFICACION' || done.entidad_id !== event.evento_id)) throw new Error('Resultado de recuperación contradictorio.');
    let intentData = null;
    if (intent) {
      try { intentData = JSON.parse(String(intent.valor_nuevo || '{}')); } catch (_) { throw new Error('No se puede leer la intención previa de recuperación.'); }
      let intentBefore;
      try { intentBefore = JSON.parse(String(intent.valor_anterior || '{}')); } catch (_) { intentBefore = null; }
      if (!intent.usuario || !Number.isFinite(new Date(intent.fecha_hora).getTime()) || !intentBefore || intentBefore.estado !== 'ERROR' ||
          !intentData.actor_usuario_id || intentData.evento_id !== event.evento_id || intentData.clave_negocio !== expectedEvent.dedupe_key ||
          JSON.stringify((intentData.entregas || []).map(row => row.clave_hash).sort()) !== JSON.stringify(expectedDeliveries.map(row => notificacionV19HashValidacionReglas_(row.key)).sort())) {
        throw new Error('La intención previa no coincide con la confirmación o los destinatarios actuales.');
      }
      const plannedByHash = new Map((intentData.entregas || []).map(row => [row.clave_hash, row.notificacion_id]));
      if (plannedByHash.size !== expectedDeliveries.length || [...plannedByHash.values()].some(id => !id) || new Set(plannedByHash.values()).size !== plannedByHash.size) {
        throw new Error('La intención contiene IDs vacíos o duplicados.');
      }
      const relatedIds = new Set(relatedData.map(row => row.notificacion_id));
      for (const id of plannedByHash.values()) {
        const matches = deliveryRows.filter(row => row.notificacion_id === id);
        if (matches.length > 1 || matches.length === 1 && !relatedIds.has(id)) throw new Error('Un ID comprometido en la intención colisiona con otra entrega.');
      }
      for (const row of relatedData) {
        if (plannedByHash.get(notificacionV19HashValidacionReglas_(row.clave_deduplicacion)) !== row.notificacion_id) throw new Error('Una entrega física no coincide con el ID comprometido en la intención.');
      }
    }
    if (done) {
      let doneData;
      try { doneData = JSON.parse(String(done.valor_nuevo || '{}')); } catch (_) { doneData = null; }
      let doneBefore;
      try { doneBefore = JSON.parse(String(done.valor_anterior || '{}')); } catch (_) { doneBefore = null; }
      if (!intent || !doneData || doneData.intencion_id !== auditIds.intent || doneData.evento_estado !== 'PROCESADO' ||
          doneData.verificado !== true || doneData.entregas_pendientes_verificadas !== expectedDeliveries.length ||
          !doneBefore || doneBefore.intencion_id !== auditIds.intent ||
          !Number.isFinite(new Date(done.fecha_hora).getTime()) || doneData.actor_usuario_id !== intentData.actor_usuario_id ||
          intent.usuario !== done.usuario || new Date(done.fecha_hora).getTime() < new Date(intent.fecha_hora).getTime() ||
          event.estado !== 'PROCESADO' || relatedData.length !== expectedDeliveries.length) throw new Error('La auditoría de resultado no demuestra una recuperación completa.');
      result.estado = 'RECUPERACION_VERIFICADA';
      result.recuperable = false;
      result.audit_intencion = true;
      result.audit_resultado = true;
      return result;
    }
    if (event.estado === 'PROCESADO' && !intent) throw new Error('PROCESADO sin intención no puede atribuirse a una recuperación segura.');
    if (event.estado === 'PROCESADO' && result.entregas_faltantes) throw new Error('PROCESADO no tiene todas las entregas esperadas.');
    if (profile && intent && intent.usuario !== authNormalizarEmail_(profile.email || '')) throw new Error('La recuperación iniciada por otra identidad administrativa requiere revisión.');
    result.audit_intencion = !!intent;
    result.audit_resultado = false;
    result.estado = event.estado === 'PROCESADO' ? 'RECUPERACION_AUDITADA_PENDIENTE_DE_CIERRE' : 'RECUPERABLE';
    result.recuperable = !result.motivo_bloqueo.length && (event.estado === 'ERROR' || !!intent);
    result.entregas_faltantes = Math.max(0, result.entregas_esperadas - result.entregas_compatibles);
  } catch (error) {
    result.motivo_bloqueo.push(notificacionV19SanitizarError_(error));
  }
  if (result.motivo_bloqueo.length) { result.estado = 'BLOQUEADA'; result.recuperable = false; }
  return result;
}

/** Función pública de lectura. No crea auditorías, entregas ni eventos, y nunca llama al worker. */
function previsualizarRecuperacionEventosErrorSalidaEfectivaV19() {
  authExigirAdminGlobal_();
  const ctx = ctxCrearV18_();
  const result = { solo_lectura: true, esquema_requerido: '1.7.0', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_,
    flags_cerrados: false, candidatos_error: 0, recuperables: 0, bloqueados: 0, casos: [], errores: [] };
  try {
    notificacionV19ExigirEsquemaRecuperacion_(ctx);
    const config = ctxLeerTablaV18_(ctx, 'Configuracion');
    const proc = config.filter(row => row.clave === 'PROCEDIMIENTOS_V19_ACTIVO');
    const notif = config.filter(row => row.clave === 'NOTIFICACIONES_V19_ACTIVAS');
    result.flags_cerrados = proc.length === 1 && notif.length === 1 && String(proc[0].valor || '').trim().toUpperCase() === 'NO' && String(notif[0].valor || '').trim().toUpperCase() === 'NO' && !salidaEfectivaV19BarreraAbierta_();
    const events = ctxLeerTablaV18_(ctx, 'EventosNotificacion').filter(event => event.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_ && event.estado === 'ERROR');
    result.candidatos_error = events.length;
    result.casos = events.slice(0, 20).map(event => notificacionV19RecuperacionPlan_(ctx, event.evento_id));
    result.recuperables = result.casos.filter(item => item.recuperable).length;
    result.bloqueados = result.casos.filter(item => !item.recuperable).length + Math.max(0, events.length - result.casos.length);
    result.casos_omitidos = Math.max(0, events.length - result.casos.length);
    if (!events.length) result.estado = 'SIN_EVENTOS_ERROR';
    else result.estado = result.bloqueados ? 'REVISION_REQUERIDA' : 'RECUPERACION_PREPARABLE';
  } catch (error) {
    result.errores.push(notificacionV19SanitizarError_(error));
    result.estado = 'DIAGNOSTICO_BLOQUEADO';
  }
  Logger.log(JSON.stringify(result));
  return result;
}

/**
 * Recuperación interna, no endpoint ni función de menú. Solo crea las entregas
 * PENDIENTE faltantes y cierra el evento tras verificarlas; nunca despacha.
 */
function notificacionV19RecuperarEventoErrorSalidaInterno_(eventId) {
  const initialProfile = authExigirAdminGlobal_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) notificacionV19Error_('no se pudo adquirir ScriptLock para recuperación.');
  try {
    const profile = authExigirAdminGlobal_();
    if (authNormalizarEmail_(profile.email || '') !== authNormalizarEmail_(initialProfile.email || '') ||
        String(profile.usuario_id || '') !== String(initialProfile.usuario_id || '')) {
      notificacionV19Error_('la identidad ADMIN cambió durante la adquisición del lock.');
    }
    if (!String(profile.usuario_id || '').trim() || !notificacionV19Email_(profile.email)) notificacionV19Error_('la sesión ADMIN carece de identidad nominativa verificable.');
    const ctx = ctxCrearV18_();
    const plan = notificacionV19RecuperacionPlan_(ctx, eventId, profile);
    if (!plan.recuperable && plan.estado !== 'RECUPERACION_VERIFICADA') notificacionV19Error_('recuperación bloqueada: ' + plan.motivo_bloqueo.join('; '));
    if (plan.estado === 'RECUPERACION_VERIFICADA') return { ok: true, estado: 'YA_RECUPERADA', evento_id: plan.evento_id };
    const event = notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', String(eventId));
    const confirmation = notificacionV19SalidaValidarConfirmacionPersistida_(ctx,
      notificacionV19PorId_(ctx, 'Movimientos', 'movimiento_id', event.movimiento_id));
    const expected = notificacionV19SalidaEventoEsperado_(ctx, confirmation);
    const recipients = notificacionV19ResolverDestinatarios_(ctx, event);
    if (!recipients.destinatarios.length || recipients.diagnosticos.length) notificacionV19Error_('no se pudo resolver destinatario IT bajo lock.');
    const expectedDeliveries = recipients.destinatarios.map(recipient => {
      const email = notificacionV19Email_(recipient.email);
      return { email, key: [event.evento_id, 'EMAIL', email].join('|'), modo: 'PRODUCCION' };
    }).sort((a, b) => a.key.localeCompare(b.key));
    const related = notificacionV19FilasFisicasEntregaEvento_(ctx, event).map(row => row.data);
    const byKey = new Map(related.map(row => [row.clave_deduplicacion, row]));
    const allDeliveryRows = ctxLeerTablaV18_(ctx, 'Notificaciones');
    const auditIds = notificacionV19RecuperacionAuditIds_(event.evento_id);
    let audits = ctxLeerTablaV18_(ctx, 'Auditoria');
    let intent = audits.find(row => row.evento_id === auditIds.intent);
    let intentData;
    if (intent) intentData = JSON.parse(String(intent.valor_nuevo || '{}'));
    else {
      const idByKey = new Map();
      expectedDeliveries.forEach(row => {
        const existing = byKey.get(row.key);
        const id = existing ? existing.notificacion_id : dbNuevoId_();
        if (!existing && allDeliveryRows.some(deliveryRow => deliveryRow.notificacion_id === id)) {
          notificacionV19Error_('el generador de IDs colisionó con una entrega existente.');
        }
        idByKey.set(row.key, id);
      });
      if (new Set([...idByKey.values()]).size !== idByKey.size) notificacionV19Error_('el generador de IDs produjo duplicados.');
      intentData = { evento_id: event.evento_id, movimiento_id: event.movimiento_id, clave_negocio: expected.dedupe_key,
        confirmacion_id: confirmation.confirmacion_id, actor_usuario_id: profile.usuario_id, entregas: expectedDeliveries.map(row => ({
          notificacion_id: idByKey.get(row.key), clave_hash: notificacionV19HashValidacionReglas_(row.key)
        })).sort((a, b) => a.clave_hash.localeCompare(b.clave_hash)) };
      ctxInsertarFilasV18_(ctx, 'Auditoria', [{ evento_id: auditIds.intent, fecha_hora: new Date(), usuario: profile.email,
        entidad: 'EVENTO_NOTIFICACION', entidad_id: event.evento_id, accion: NOTIFICACION_V19_RECUPERAR_SALIDA_INTENT_ACTION_,
        valor_anterior: JSON.stringify({ estado: event.estado, entregas_existentes: related.length }), valor_nuevo: JSON.stringify(intentData),
        motivo: 'Recuperar únicamente la materialización ERROR; no implica envío de correo.' }]);
      ctxInvalidarTablaV18_(ctx, 'Auditoria');
      audits = ctxLeerTablaV18_(ctx, 'Auditoria');
      const matches = audits.filter(row => row.evento_id === auditIds.intent);
      if (matches.length !== 1 || matches[0].accion !== NOTIFICACION_V19_RECUPERAR_SALIDA_INTENT_ACTION_ || matches[0].usuario !== profile.email) notificacionV19Error_('no se verificó la intención durable.');
      intent = matches[0];
    }
    const idsByHash = new Map((intentData.entregas || []).map(row => [row.clave_hash, row.notificacion_id]));
    if (intentData.actor_usuario_id !== profile.usuario_id) notificacionV19Error_('la intención pertenece a otra identidad administrativa.');
    for (const expectedDelivery of expectedDeliveries) {
      const keyHash = notificacionV19HashValidacionReglas_(expectedDelivery.key);
      const plannedId = idsByHash.get(keyHash);
      if (!plannedId) notificacionV19Error_('la intención no contiene ID para una entrega esperada.');
      const existing = byKey.get(expectedDelivery.key);
      if (existing) {
        if (existing.notificacion_id !== plannedId) notificacionV19Error_('la entrega existente contradice el ID de intención.');
        continue;
      }
      const delivery = notificacionV19CrearEntregaObjeto_(event, expectedDelivery.email, 'PRODUCCION');
      delivery.notificacion_id = plannedId;
      if (delivery.clave_deduplicacion !== expectedDelivery.key) notificacionV19Error_('la clave generada no coincide con el plan.');
      notificacionV19InsertarEntregaRecuperacion_(ctx, delivery);
      ctxInvalidarTablaV18_(ctx, 'Notificaciones');
      byKey.set(expectedDelivery.key, notificacionV19PorId_(ctx, 'Notificaciones', 'notificacion_id', plannedId));
    }
    const finalDeliveries = notificacionV19FilasFisicasEntregaEvento_(ctx, event).map(row => row.data);
    const exact = finalDeliveries.length === expectedDeliveries.length && expectedDeliveries.every(exp => {
      const rows = finalDeliveries.filter(row => row.clave_deduplicacion === exp.key);
      return rows.length === 1 && rows[0].notificacion_id === idsByHash.get(notificacionV19HashValidacionReglas_(exp.key)) &&
        rows[0].evento_id === event.evento_id && rows[0].movimiento_id === event.movimiento_id &&
        rows[0].evento_codigo === event.evento_codigo && notificacionV19Email_(rows[0].destinatario) === exp.email &&
        rows[0].canal === 'EMAIL' && rows[0].modo === 'PRODUCCION';
    });
    if (!exact || finalDeliveries.some(row => row.estado !== 'PENDIENTE' || Number(row.intentos || 0) !== 0)) notificacionV19Error_('materialización posterior incompleta o con estado de entrega no seguro.');
    ctxInvalidarTablaV18_(ctx, 'EventosNotificacion');
    const currentEvent = notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', event.evento_id);
    if (currentEvent.estado === 'ERROR') notificacionV19ActualizarFila_(ctx, 'EventosNotificacion', 'evento_id', event.evento_id,
      { estado: 'PROCESADO', procesado_en: new Date(), ultimo_error: '' });
    ctxInvalidarTablaV18_(ctx, 'EventosNotificacion');
    const verifiedEvent = notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', event.evento_id);
    const finalPlan = notificacionV19RecuperacionPlan_(ctx, event.evento_id, profile);
    if (!verifiedEvent || verifiedEvent.estado !== 'PROCESADO' || finalPlan.motivo_bloqueo.length) notificacionV19Error_('no se pudo verificar el cierre del evento.');
    const doneExisting = ctxLeerTablaV18_(ctx, 'Auditoria').filter(row => row.evento_id === auditIds.done);
    if (!doneExisting.length) {
      ctxInsertarFilasV18_(ctx, 'Auditoria', [{ evento_id: auditIds.done, fecha_hora: new Date(), usuario: profile.email,
        entidad: 'EVENTO_NOTIFICACION', entidad_id: event.evento_id, accion: NOTIFICACION_V19_RECUPERAR_SALIDA_DONE_ACTION_,
        valor_anterior: JSON.stringify({ intencion_id: auditIds.intent }), valor_nuevo: JSON.stringify({ intencion_id: auditIds.intent,
          evento_estado: 'PROCESADO', entregas_pendientes_verificadas: finalDeliveries.length,
          actor_usuario_id: profile.usuario_id, verificado: true }),
        motivo: 'Materialización y evento verificadas; no se realizó despacho.' }]);
    }
    ctxInvalidarTablaV18_(ctx, 'Auditoria');
    const done = ctxLeerTablaV18_(ctx, 'Auditoria').filter(row => row.evento_id === auditIds.done);
    if (done.length !== 1 || done[0].accion !== NOTIFICACION_V19_RECUPERAR_SALIDA_DONE_ACTION_ || done[0].usuario !== profile.email) notificacionV19Error_('resultado de recuperación no verificable.');
    return { ok: true, estado: 'RECUPERADA_Y_VERIFICADA', evento_id: event.evento_id, entregas_pendientes: finalDeliveries.length, correo_enviado: false };
  } finally { lock.releaseLock(); }
}

function notificacionV19AuditoriaIntervencion_(ctx, intentId, completedId, intentAction, completedAction, entity, entityId) {
  const rows = ctxLeerTablaV18_(ctx, 'Auditoria');
  const get = id => {
    const matches = rows.filter(row => String(row.evento_id || '') === id);
    return matches.length > 1 ? { duplicate: true } : matches[0] || null;
  };
  const intent = get(intentId), completed = get(completedId);
  const validRow = (row, action) => !!row && !row.duplicate && row.accion === action && row.entidad === entity &&
    row.entidad_id === entityId && !!row.usuario && !!row.fecha_hora;
  const intentOk = validRow(intent, intentAction), completedOk = validRow(completed, completedAction);
  const parse = row => { try { return JSON.parse(String(row && row.valor_nuevo || '{}')); } catch (_) { return null; } };
  const intentData = parse(intent), completedData = parse(completed), completedBefore = (() => {
    try { return JSON.parse(String(completed && completed.valor_anterior || '{}')); } catch (_) { return null; }
  })();
  const validTime = row => { const time = new Date(row && row.fecha_hora).getTime(); return Number.isFinite(time); };
  let linked = false;
  if (intentOk && completedOk && intent.usuario === completed.usuario && intentData && completedData && completedBefore &&
      validTime(intent) && validTime(completed) && new Date(completed.fecha_hora).getTime() >= new Date(intent.fecha_hora).getTime()) {
    if (intentAction === NOTIFICACION_V19_INSTALAR_IT_ACTION_INTENT_) {
      linked = completedBefore.intencion === intentId && completedData.audiencia_id === intentData.audiencia_id &&
        JSON.stringify(completedData.operaciones) === JSON.stringify(intentData.operaciones) && completedData.verificado === true;
    } else if (intentAction === 'SANEAR_RESIDUO_REGLAS_NOTIFICACION_V19_INTENCION') {
      linked = completedBefore.intencion_id === intentId && completedData.celda === 'ReglasNotificacion!A22' &&
        completedData.uuid === intentData.uuid && completedData.fila_semanticamente_vacia === true;
    } else {
      linked = completedBefore.rango === intentData.rango && completedData.rango === intentData.rango &&
        completedData.verificado === true && (completedData.codigo_agregado === intentData.codigo_agregado ||
          completedData.codigos_admitidos && Array.isArray(completedData.codigos_admitidos) &&
          completedData.codigos_admitidos.includes(intentData.codigo_agregado));
    }
  }
  let state = 'EVIDENCIA_NO_VERIFICABLE';
  if (intent && intent.duplicate || completed && completed.duplicate) state = 'AUDITORIA_DUPLICADA';
  else if (intent && !intentOk || completed && !completedOk || completedOk && !intent) state = 'AUDITORIA_CONTRADICTORIA';
  else if (intentOk && completedOk) state = linked ? 'INTENCION_Y_RESULTADO_REGISTRADOS' : 'AUDITORIA_CONTRADICTORIA';
  else if (intentOk) state = 'INTENCION_SIN_RESULTADO';
  else if (!intent && !completed) state = 'SIN_EVIDENCIA_DE_AUDITORIA';
  return { estado: state, intencion_registrada: intentOk, resultado_registrado: completedOk,
    resultado_vinculado_a_intencion: linked, ids_duplicados: !!(intent && intent.duplicate || completed && completed.duplicate) };
}

/** ADMIN, solo lectura: contrasta las auditorías administrativas y el estado físico visible del circuito IT. */
function diagnosticarIntegridadCircuitoSalidaEfectivaV19() {
  authExigirAdminGlobal_();
  const ctx = ctxCrearV18_();
  const result = { solo_lectura: true, esquema: notificacionV19FlagExacto_(ctx, 'VERSION_DB'),
    estado_fisico: {}, destinatarios: {}, outbox: {}, prioridad: {}, barreras: {},
    riesgos: [], errores: [], evidencia_no_verificable_no_equivale_a_ausencia: true };
  const safe = (name, fn) => {
    try { result[name] = fn(); }
    catch (error) { result.errores.push(name + ': ' + notificacionV19SanitizarError_(error)); }
  };
  safe('reglas_notificacion', () => notificacionV19PrevisualizarValidacionReglasIT_(ctx));
  safe('validacion_eventos', () => notificacionV19PrevisualizarValidacionEventoSalida_(ctx));
  safe('auditoria_reglas_it', () => notificacionV19AuditoriaIntervencion_(ctx,
    'EV19:ADMIN:VALIDACION_REGLAS_IT_SALIDA:INTENCION', 'EV19:ADMIN:VALIDACION_REGLAS_IT_SALIDA:VERIFICADA',
    'REPARAR_VALIDACION_REGLAS_IT_SALIDA_V19_INTENCION', 'REPARAR_VALIDACION_REGLAS_IT_SALIDA_V19_VERIFICADA',
    'CONFIGURACION', 'ReglasNotificacion!'));
  safe('auditoria_saneamiento_a22', () => notificacionV19AuditoriaIntervencion_(ctx,
    NOTIFICACION_V19_RESIDUO_INTENT_ID_, NOTIFICACION_V19_RESIDUO_VERIFIED_ID_,
    'SANEAR_RESIDUO_REGLAS_NOTIFICACION_V19_INTENCION', 'SANEAR_RESIDUO_REGLAS_NOTIFICACION_V19_VERIFICADA',
    'CONFIGURACION', 'ReglasNotificacion!A22'));
  safe('auditoria_instalacion_it', () => notificacionV19AuditoriaIntervencion_(ctx,
    NOTIFICACION_V19_INSTALAR_IT_INTENT_ID_, NOTIFICACION_V19_INSTALAR_IT_COMPLETED_ID_,
    NOTIFICACION_V19_INSTALAR_IT_ACTION_INTENT_, NOTIFICACION_V19_INSTALAR_IT_ACTION_COMPLETED_,
    'CONFIGURACION', 'ReglasNotificacion'));
  safe('auditoria_validacion_eventos', () => notificacionV19AuditoriaIntervencion_(ctx,
    'EV19:ADMIN:VALIDACION_SALIDA:INTENCION', 'EV19:ADMIN:VALIDACION_SALIDA:VERIFICADA',
    'REPARAR_VALIDACION_EVENTO_SALIDA_V19_INTENCION', 'REPARAR_VALIDACION_EVENTO_SALIDA_V19_VERIFICADA',
    'CONFIGURACION', 'EventosNotificacion!'));
  safe('estado_fisico', () => {
    const rules = notificacionV19DiagnosticarFilasReglasNotificacion_(ctx);
    const ruleSheet = ctxHojaV18_(ctx, 'ReglasNotificacion');
    const row22 = ruleSheet.getRange(22, 1, 1, DB.ReglasNotificacion.length);
    const values = row22.getValues()[0], formulas = row22.getFormulas()[0];
    const notificationRules = ctxLeerTablaV18_(ctx, 'ReglasNotificacion');
    const installed = notificationRules.filter(rule => rule.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_ &&
      NOTIFICACION_V19_SALIDA_OPERACIONES_OBJETIVO_DIAGNOSTICO_.includes(rule.operacion_id) && rule.activo === true);
    let audienceId = '';
    try { audienceId = notificacionV19ResolverAudienciaActualIT_(ctx).audiencia_id; } catch (_) {}
    const installedExactly = !!audienceId && installed.length === 7 &&
      NOTIFICACION_V19_SALIDA_OPERACIONES_OBJETIVO_DIAGNOSTICO_.every(operationId => {
        const matches = installed.filter(rule => rule.operacion_id === operationId);
        return matches.length === 1 && matches[0].destinatario_tipo === 'AUDIENCIA' &&
          matches[0].destinatario_ref === audienceId && matches[0].canal === 'EMAIL';
      });
    const installAudited = result.auditoria_instalacion_it && result.auditoria_instalacion_it.estado === 'INTENCION_Y_RESULTADO_REGISTRADOS';
    return { reglas_notificacion_validas: rules.reglas_validas, filas_incompletas: (rules.filas_incompletas || []).length,
      fila_22_semanticamente_vacia: notificacionV19InstalarITFilaVacia_(values, formulas),
      reglas_it_activas: installed.length, operaciones_it_cubiertas: [...new Set(installed.filter(rule =>
        rule.destinatario_tipo === 'AUDIENCIA' && rule.canal === 'EMAIL' && rule.destinatario_ref).map(rule => rule.operacion_id))].length,
      audiencia_it_resuelta_y_autorizada: !!audienceId, instalacion_fisica_exacta: installedExactly,
      instalacion_auditada: !!installAudited };
  });
  safe('destinatarios', () => {
    const audit = notificacionV19AuditarAudienciasITSalida_(ctx);
    return { operaciones_cubiertas: audit.operaciones_objetivo.filter(operation => operation.existe_activa).length,
      reutilizables: audit.audiencias_reutilizables_para_las_siete.length,
      operaciones_sin_destinatario: audit.operaciones_sin_destinatario_autorizado.length };
  });
  safe('outbox', () => {
    const diagnostic = notificacionV19DiagnosticarSalidaEfectiva_(ctx);
    return { movimientos_gestionados: diagnostic.movimientos_gestionados, confirmaciones_completas: diagnostic.confirmacion_completa,
      eventos_ausentes: diagnostic.outbox_ausente, eventos_correctos: diagnostic.outbox_correcto,
      eventos_contradictorios_o_duplicados: diagnostic.outbox_duplicado_o_contradictorio,
      entregas: diagnostic.entregas };
  });
  safe('prioridad', () => ({ seleccion_eventos: 'PONDERADA_3_A_1_ANTES_DE_MATERIALIZAR',
    reserva_entregas: 'PONDERADA_3_A_1', racha_maxima_prioritaria: NOTIFICACION_V19_SALIDA_MAX_RACHA_PRIORITARIA_,
    lote_maximo: NOTIFICACION_V19_MAX_LOTE, trigger_minutos: 5, inmediatez_garantizada: false,
    prioridad_configurada_y_activada: notificacionV19SalidaDespachoHabilitado_(ctx) &&
      notificacionV19FlagExacto_(ctx, 'NOTIFICACIONES_V19_ACTIVAS') === 'SI' && verificarTriggersNotificacionesV19().completo }));
  result.barreras = { procedimientos: notificacionV19FlagExacto_(ctx, 'PROCEDIMIENTOS_V19_ACTIVO'),
    notificaciones: notificacionV19FlagExacto_(ctx, 'NOTIFICACIONES_V19_ACTIVAS'),
    circuito_codigo_abierto: salidaEfectivaV19BarreraAbierta_(),
    triggers: verificarTriggersNotificacionesV19() };
  result.riesgos.push('MailApp no confirma recepción; ENVIADA solo significa que la llamada retornó.',
    'INCIERTA conserva resultado ambiguo y no se reenvía automáticamente.',
    'Una confirmación persistida puede requerir reconciliación administrativa si el proceso se interrumpe antes de crear el evento.',
    'La ausencia de auditoría no demuestra que una intervención no haya ocurrido; se contrasta con estado físico actual.');
  const physical = {
    reglas_notificacion: result.reglas_notificacion && typeof result.reglas_notificacion.fisicamente_lista === 'boolean'
      ? result.reglas_notificacion.fisicamente_lista : null,
    saneamiento_a22: result.estado_fisico && typeof result.estado_fisico.fila_22_semanticamente_vacia === 'boolean'
      ? result.estado_fisico.fila_22_semanticamente_vacia : null,
    instalacion_it: result.estado_fisico && typeof result.estado_fisico.instalacion_fisica_exacta === 'boolean'
      ? result.estado_fisico.instalacion_fisica_exacta : null,
    validacion_eventos: result.validacion_eventos && typeof result.validacion_eventos.fisicamente_lista === 'boolean'
      ? result.validacion_eventos.fisicamente_lista : null
  };
  result.auditorias = Object.fromEntries(['reglas_it', 'saneamiento_a22', 'instalacion_it', 'validacion_eventos'].map((key, index) => {
    const names = ['auditoria_reglas_it', 'auditoria_saneamiento_a22', 'auditoria_instalacion_it', 'auditoria_validacion_eventos'];
    const audit = result[names[index]] || { estado: 'EVIDENCIA_NO_VERIFICABLE', intencion_registrada: false, resultado_registrado: false };
    const physicalKey = ['reglas_notificacion', 'saneamiento_a22', 'instalacion_it', 'validacion_eventos'][index];
    let state;
    if (physical[physicalKey] === true) state = audit.resultado_registrado
      ? (audit.resultado_vinculado_a_intencion ? 'RESULTADO_Y_ESTADO_FISICO_VERIFICADOS' : 'AUDITORIA_NO_COHERENTE')
      : (audit.intencion_registrada ? 'INTENCION_SIN_RESULTADO_FISICO_APLICADO' : 'ESTADO_FISICO_PRESENTE_SIN_EVIDENCIA_AUDITABLE');
    else if (physical[physicalKey] === false) state = audit.resultado_registrado
      ? 'AUDITORIA_CONTRADICE_ESTADO_FISICO'
      : (audit.intencion_registrada ? 'INTERVENCION_PARCIAL_O_ESTADO_FISICO_NO_APLICADO' : 'ESTADO_FISICO_NO_COINCIDE_SIN_AUDITORIA');
    else state = audit.resultado_registrado ? 'RESULTADO_REGISTRADO_EVIDENCIA_FISICA_NO_VERIFICABLE'
      : (audit.intencion_registrada ? 'INTENCION_SIN_VERIFICACION_FISICA' : 'EVIDENCIA_NO_VERIFICABLE');
    return [key, { ...audit, verificacion_fisica: physical[physicalKey], estado_integridad: state }];
  }));
  const contradictoryAuditStates = new Set(['AUDITORIA_CONTRADICE_ESTADO_FISICO', 'AUDITORIA_NO_COHERENTE',
    'AUDITORIA_CONTRADICTORIA', 'AUDITORIA_DUPLICADA']);
  Object.entries(result.auditorias).forEach(([key, audit]) => {
    if (contradictoryAuditStates.has(audit.estado_integridad)) {
      result.errores.push('auditorias.' + key + ': ' + audit.estado_integridad + '.');
    }
  });
  ['auditoria_reglas_it', 'auditoria_saneamiento_a22', 'auditoria_instalacion_it', 'auditoria_validacion_eventos'].forEach(key => delete result[key]);
  result.errores = [...new Set(result.errores)];
  Logger.log(JSON.stringify(result));
  return result;
}

/** Inspección física de solo lectura de filas incompletas de ReglasNotificacion. */
function diagnosticarRegistrosIncompletosReglasNotificacionV19() {
  authExigirAdminGlobal_();
  const result = notificacionV19DiagnosticarFilasReglasNotificacion_(ctxCrearV18_());
  Logger.log(JSON.stringify(result));
  return result;
}

const NOTIFICACION_V19_RESIDUO_INTENT_ID_ = 'EV19:ADMIN:REGLAS_NOTIFICACION_RESIDUO:26d34fbf-2c04-42fe-b65b-24da02eac547:INTENCION';
const NOTIFICACION_V19_RESIDUO_VERIFIED_ID_ = 'EV19:ADMIN:REGLAS_NOTIFICACION_RESIDUO:26d34fbf-2c04-42fe-b65b-24da02eac547:VERIFICADA';
const NOTIFICACION_V19_RESIDUO_MOTIVO_ = 'Saneamiento excepcional de identificador de regla sin configuración. El historial consultado muestra la fila vacía el 2026-10-07 y el UUID aislado el 2026-10-12; el origen continúa no determinado.';

function notificacionV19LeerAuditoriasResiduo_(ctx) {
  const auditRows = ctxLeerTablaV18_(ctx, 'Auditoria');
  const matches = [];
  auditRows.forEach((row, i) => {
    ['entidad_id', 'valor_anterior', 'valor_nuevo', 'motivo'].forEach(field => {
      const raw = String(row[field] == null ? '' : row[field]);
      let found = raw.indexOf(NOTIFICACION_V19_RESIDUO_REGLA_ID_) >= 0;
      if (!found && (field === 'valor_anterior' || field === 'valor_nuevo')) {
        try { found = notificacionV19ContieneValorExacto_(JSON.parse(raw), NOTIFICACION_V19_RESIDUO_REGLA_ID_); } catch (_) {}
      }
      if (found) matches.push({ fila: i + 2, evento_id: String(row.evento_id || ''), entidad: String(row.entidad || ''),
        accion: String(row.accion || ''), campo: field });
    });
  });
  return matches;
}

function notificacionV19AuditoriaResiduoPorId_(ctx, eventId) {
  const matches = ctxLeerTablaV18_(ctx, 'Auditoria').filter(row => row.evento_id === eventId);
  if (matches.length > 1) throw new Error('La auditoría determinista del saneamiento está duplicada.');
  return matches[0] || null;
}

function notificacionV19FilaResiduoEsperada_(values, formulas) {
  if (!Array.isArray(values) || values.length !== DB.ReglasNotificacion.length ||
      !Array.isArray(formulas) || formulas.length !== DB.ReglasNotificacion.length || formulas.some(value => String(value || '') !== '')) return false;
  const index = Object.fromEntries(DB.ReglasNotificacion.map((name, i) => [name, i]));
  return values[index.regla_id] === NOTIFICACION_V19_RESIDUO_REGLA_ID_ &&
    ['evento_codigo', 'destinatario_tipo', 'destinatario_ref', 'operacion_id', 'canal', 'comentario', 'creado_en', 'actualizado_en']
      .every(name => values[index[name]] === '' || values[index[name]] == null) && values[index.activo] === false;
}

function notificacionV19FilaResiduoVacia_(values, formulas) {
  return Array.isArray(values) && values.length === DB.ReglasNotificacion.length &&
    Array.isArray(formulas) && formulas.length === DB.ReglasNotificacion.length &&
    values.every((value, i) => (value === '' || value == null || (DB.ReglasNotificacion[i] === 'activo' && value === false)) && String(formulas[i] || '') === '');
}

function notificacionV19ContenidoResiduoOriginal_() {
  return DB.ReglasNotificacion.map(column => column === 'regla_id' ? NOTIFICACION_V19_RESIDUO_REGLA_ID_ :
    (column === 'activo' ? false : ''));
}

function notificacionV19ResumenSaneamientoResiduo_(ctx, profile) {
  const errors = [], warnings = [];
  const diagnostic = notificacionV19DiagnosticarFilasReglasNotificacion_(ctx);
  const sheet = ctxHojaV18_(ctx, 'ReglasNotificacion');
  const targetRow = 22;
  const targetRange = sheet.getRange(targetRow, 1, 1, DB.ReglasNotificacion.length);
  const targetValues = targetRange.getValues()[0] || [];
  const targetFormulas = targetRange.getFormulas()[0] || [];
  const raw = sheet.getRange(2, 1, Math.max(0, sheet.getMaxRows() - 1), DB.ReglasNotificacion.length);
  const allValues = raw.getValues(), allFormulas = raw.getFormulas();
  const unaffectedRows = allValues.map((row, offset) => offset + 2 === targetRow ? null : [row, allFormulas[offset] || []]).filter(Boolean);
  const unaffectedFingerprint = notificacionV19HashValidacionReglas_(unaffectedRows);
  const occurrences = [];
  allValues.forEach((row, offset) => { if (row[0] === NOTIFICACION_V19_RESIDUO_REGLA_ID_) occurrences.push(offset + 2); });
  const incomplete = diagnostic.filas_incompletas || [];
  const targetIssue = incomplete.find(issue => issue.fila === targetRow && issue.regla_id === NOTIFICACION_V19_RESIDUO_REGLA_ID_);
  const validIssueCount = diagnostic.reglas_validas;
  const intent = notificacionV19AuditoriaResiduoPorId_(ctx, NOTIFICACION_V19_RESIDUO_INTENT_ID_);
  const completed = notificacionV19AuditoriaResiduoPorId_(ctx, NOTIFICACION_V19_RESIDUO_VERIFIED_ID_);
  const auditRefs = notificacionV19LeerAuditoriasResiduo_(ctx);
  const expectedAuditIds = new Set([NOTIFICACION_V19_RESIDUO_INTENT_ID_, NOTIFICACION_V19_RESIDUO_VERIFIED_ID_]);
  const externalAuditRefs = auditRefs.filter(ref => !expectedAuditIds.has(ref.evento_id));
  const administrativeAuditRefs = externalAuditRefs.filter(ref => ref.entidad === 'CONFIGURACION' && /DIAGNOSTIC|PREVISUALIZ/i.test(ref.accion));
  const ambiguousAuditRefs = externalAuditRefs.filter(ref => !administrativeAuditRefs.includes(ref));
  const functionalRefs = [], relationTablesUnverified = [];
  // alcance_regla_id guarda el ID del alcance (operación/perfil), no el ID de una regla de notificación.
  const relationPattern = /^(?:regla_notificacion_id|notificacion_regla_id)$/i;
  const relationTables = Object.keys(DB).filter(table => table !== 'ReglasNotificacion' && Array.isArray(DB[table]) && DB[table].some(name => relationPattern.test(String(name))));
  relationTables
    .forEach(table => {
      try {
        const records = ctxLeerTablaV18_(ctx, table);
        const fields = DB[table].filter(name => relationPattern.test(String(name)));
        records.forEach(record => fields.forEach(field => {
          if (String(record[field] == null ? '' : record[field]) === NOTIFICACION_V19_RESIDUO_REGLA_ID_) {
            functionalRefs.push({ tabla: table, campo: field });
          }
        }));
      } catch (_) { relationTablesUnverified.push(table); }
    });
  if (!diagnostic.encabezados_correctos || diagnostic.esquema_instalado !== '1.7.0') errors.push('Esquema o encabezados incompatibles con 1.7.0.');
  if (occurrences.length > 1) errors.push('El UUID objetivo aparece más de una vez.');
  if (occurrences.length === 1 && occurrences[0] !== targetRow) errors.push('El UUID objetivo fue desplazado de la fila 22.');
  const targetClean = notificacionV19FilaResiduoVacia_(targetValues, targetFormulas);
  const targetExact = notificacionV19FilaResiduoEsperada_(targetValues, targetFormulas);
  if (occurrences.length === 1 && !targetExact) errors.push('La fila objetivo contiene valores o fórmulas distintos del patrón confirmado.');
  if (occurrences.length === 0 && !targetClean) errors.push('La fila 22 no contiene el UUID y tampoco está semánticamente vacía.');
  if (occurrences.length === 0 && incomplete.length) errors.push('Persisten otros registros incompletos; no se puede sanear automáticamente.');
  if (occurrences.length === 1 && (!targetIssue || incomplete.length !== 1)) errors.push('La fila objetivo no es la única anomalía estructural.');
  if (validIssueCount !== 31) errors.push('El número de reglas válidas cambió respecto del estado revisado (esperado: 31).');
  if (diagnostic.duplicados_regla_id.length) errors.push('Hay identificadores duplicados en ReglasNotificacion.');
  if (diagnostic.referencias_no_verificables.length || relationTablesUnverified.length) errors.push('No se pudieron verificar todas las tablas de referencia.');
  if (functionalRefs.length) errors.push('Existe una referencia funcional explícita al UUID objetivo.');
  if (ambiguousAuditRefs.length) errors.push('Hay referencias de auditoría no clasificables como diagnóstico administrativo; requiere revisión.');
  if (targetIssue && targetIssue.clasificacion === 'REGLA_HISTORICA_RECUPERABLE') errors.push('La auditoría conserva una regla histórica completa asociada al UUID.');
  if (notificacionV19FlagExacto_(ctx, 'PROCEDIMIENTOS_V19_ACTIVO') !== 'NO') errors.push('PROCEDIMIENTOS_V19_ACTIVO debe ser NO.');
  if (notificacionV19FlagExacto_(ctx, 'NOTIFICACIONES_V19_ACTIVAS') !== 'NO') errors.push('NOTIFICACIONES_V19_ACTIVAS debe ser NO.');
  if (completed && !intent) errors.push('Existe auditoría de resultado sin intención correlacionada.');
  if (intent && (intent.accion !== 'SANEAR_RESIDUO_REGLAS_NOTIFICACION_V19_INTENCION' || intent.entidad !== 'CONFIGURACION' ||
      intent.entidad_id !== 'ReglasNotificacion!A22' || !intent.usuario || !intent.fecha_hora)) errors.push('La intención administrativa previa es incompatible o incompleta.');
  if (completed && (completed.accion !== 'SANEAR_RESIDUO_REGLAS_NOTIFICACION_V19_VERIFICADA' || completed.entidad !== 'CONFIGURACION' ||
      completed.entidad_id !== 'ReglasNotificacion!A22' || !completed.usuario || !completed.fecha_hora)) errors.push('La auditoría final previa es incompatible o incompleta.');
  if (intent && completed && intent.usuario !== completed.usuario) errors.push('La intención y el resultado final atribuyen actores distintos.');
  if (intent && profile && intent.usuario !== profile.email) errors.push('La recuperación debe efectuarla el mismo administrador autenticado que registró la intención.');
  if (completed && !targetClean) errors.push('La auditoría indica saneamiento finalizado pero la fila no está vacía.');
  if (intent && !completed && occurrences.length === 0 && !targetClean) errors.push('La intención previa existe pero el estado físico no permite recuperar automáticamente.');
  if (intent && !completed && occurrences.length === 1 && !targetExact) errors.push('La fila cambió después de registrar la intención.');
  if (intent) {
    try {
      const previous = JSON.parse(intent.valor_nuevo || '{}');
      if (previous.uuid !== NOTIFICACION_V19_RESIDUO_REGLA_ID_ || previous.fila !== targetRow ||
          previous.valor_anterior !== JSON.stringify(notificacionV19ContenidoResiduoOriginal_()) || previous.celda_a_limpiar !== 'A22' ||
          previous.valores_preservados.G !== false || previous.motivo !== NOTIFICACION_V19_RESIDUO_MOTIVO_ ||
          previous.firma_reglas_preservadas !== unaffectedFingerprint ||
          intent.valor_anterior !== JSON.stringify({ fila: targetRow, uuid: NOTIFICACION_V19_RESIDUO_REGLA_ID_, contenido: notificacionV19ContenidoResiduoOriginal_() })) {
        errors.push('La intención no coincide con la evidencia y el contenido original esperado.');
      }
    } catch (_) { errors.push('No se pudo leer el contenido de la intención administrativa.'); }
  }
  if (completed) {
    const expectedBefore = { intencion_id: NOTIFICACION_V19_RESIDUO_INTENT_ID_ };
    let expectedFingerprint = '';
    try { expectedFingerprint = JSON.parse(intent.valor_nuevo || '{}').firma_reglas_preservadas || ''; } catch (_) {}
    const expectedAfter = { celda: 'ReglasNotificacion!A22', uuid: NOTIFICACION_V19_RESIDUO_REGLA_ID_, fila_semanticamente_vacia: true,
      reglas_validas: 31, firma_reglas_preservadas: expectedFingerprint };
    if (completed.valor_anterior !== JSON.stringify(expectedBefore) || completed.valor_nuevo !== JSON.stringify(expectedAfter)) {
      errors.push('La auditoría final previa no coincide con el saneamiento esperado.');
    }
  }
  const actor = profile ? { usuario_id: profile.usuario_id || null, email: profile.email || null } : null;
  if (occurrences.length === 0 && !completed && !intent) warnings.push('La fila ya está vacía, pero no hay auditoría de saneamiento; no se atribuye el cambio a esta herramienta.');
  if (occurrences.length === 1) warnings.push('El origen del UUID continúa no determinado; la revisión histórica solo confirma que la fila estaba vacía el 2026-10-07 y contenía el UUID aislado el 2026-10-12.');
  if (administrativeAuditRefs.length) warnings.push('Hay coincidencias de auditoría administrativa de diagnóstico; se conservan y no se interpretan como uso funcional.');
  if (externalAuditRefs.length && !administrativeAuditRefs.length) warnings.push('Se encontraron coincidencias de auditoría; revise su clasificación antes de cualquier saneamiento.');
  return { solo_lectura: true, esquema_instalado: diagnostic.esquema_instalado, esquema_requerido: '1.7.0', encabezados_correctos: diagnostic.encabezados_correctos,
    fila_objetivo: targetRow, uuid_objetivo: NOTIFICACION_V19_RESIDUO_REGLA_ID_, apariciones_uuid: occurrences,
    contenido_actual: targetValues, formulas_presentes: targetFormulas.some(value => String(value || '') !== ''), firma_reglas_preservadas: unaffectedFingerprint,
    valores_que_se_conservaran: { G: targetValues[DB.ReglasNotificacion.indexOf('activo')] },
    celda_unica_a_limpiar: occurrences.length ? 'ReglasNotificacion!A22' : null,
    cambios_no_realizados: ['no eliminar filas', 'no desplazar registros', 'no cambiar validaciones', 'no cambiar formatos', 'no cambiar casillas'],
    reglas_validas: validIssueCount, reglas_incompletas: incomplete.map(issue => ({ fila: issue.fila, regla_id: issue.regla_id })),
    duplicados: diagnostic.duplicados_regla_id, referencias_funcionales: functionalRefs,
    columnas_referenciales_notificacion_declaradas: relationTables.flatMap(table => DB[table]
      .filter(name => relationPattern.test(String(name))).map(campo => ({ tabla: table, campo }))),
    antecedentes_auditoria: auditRefs.map(ref => ({ fila: ref.fila, evento_id: ref.evento_id, entidad: ref.entidad, accion: ref.accion, campo: ref.campo,
      clase: expectedAuditIds.has(ref.evento_id) ? 'AUDITORIA_DE_ESTA_INTERVENCION' : (administrativeAuditRefs.includes(ref) ? 'ANTECEDENTE_ADMINISTRATIVO' : 'REFERENCIA_FUNCIONAL_O_HISTORIAL_REQUIERE_REVISION') })),
    referencias_no_verificables: [...new Set(diagnostic.referencias_no_verificables.concat(relationTablesUnverified))],
    historial_aportado: '2026-10-07: fila 22 vacía; 2026-10-12: UUID aislado; origen no determinado.',
    auditoria_propuesta: { actor, accion_intencion: 'SANEAR_RESIDUO_REGLAS_NOTIFICACION_V19_INTENCION', accion_resultado: 'SANEAR_RESIDUO_REGLAS_NOTIFICACION_V19_VERIFICADA', entidad: 'CONFIGURACION', entidad_id: 'ReglasNotificacion!A22', motivo: NOTIFICACION_V19_RESIDUO_MOTIVO_ },
    intencion_existente: !!intent, resultado_auditado: !!completed, estado: completed && targetClean ? 'YA_SANEADA' : (intent ? 'RECUPERACION_AUDITADA' : (targetClean ? 'YA_VACIA_SIN_AUDITORIA' : 'PENDIENTE')),
    errores: [...new Set(errors)], advertencias: [...new Set(warnings)], apta_para_sanear: errors.length === 0 };
}

/** Previsualización ADMIN de solo lectura del saneamiento de A22. */
function previsualizarSaneamientoResiduoReglasNotificacionV19() {
  authExigirAdminGlobal_();
  const result = notificacionV19ResumenSaneamientoResiduo_(ctxCrearV18_());
  Logger.log(JSON.stringify(result));
  return result;
}

function notificacionV19ValidarAuditoriaSaneamiento_(row, eventId, action, before, after) {
  if (!row) return false;
  if (row.accion !== action || row.entidad !== 'CONFIGURACION' || row.entidad_id !== 'ReglasNotificacion!A22' ||
      row.valor_anterior !== JSON.stringify(before) || row.valor_nuevo !== JSON.stringify(after) || !row.usuario || !row.fecha_hora) {
    throw new Error('La auditoría determinista ' + eventId + ' existe con contenido incompatible.');
  }
  return true;
}

function notificacionV19RegistrarAuditoriaSaneamiento_(ctx, profile, eventId, action, before, after, reason) {
  const existing = notificacionV19AuditoriaResiduoPorId_(ctx, eventId);
  if (existing) { notificacionV19ValidarAuditoriaSaneamiento_(existing, eventId, action, before, after); return false; }
  notificacionV19InsertarFilasLogicas_(ctx, 'Auditoria', [{ evento_id: eventId, fecha_hora: new Date(), usuario: profile.email,
    entidad: 'CONFIGURACION', entidad_id: 'ReglasNotificacion!A22', accion: action,
    valor_anterior: JSON.stringify(before), valor_nuevo: JSON.stringify(after),
    motivo: reason + (profile.usuario_id ? ' usuario_id=' + profile.usuario_id : '') }]);
  ctxInvalidarTablaV18_(ctx, 'Auditoria');
  const verifyCtx = ctxCrearV18_();
  const written = notificacionV19AuditoriaResiduoPorId_(verifyCtx, eventId);
  notificacionV19ValidarAuditoriaSaneamiento_(written, eventId, action, before, after);
  return true;
}

/** PREPARADA, NO AUTORIZADA: vacía exclusivamente ReglasNotificacion!A22 después de auditar la intención. */
function sanearResiduoReglasNotificacionV19() {
  const initialProfile = authExigirAdminGlobal_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) notificacionV19Error_('no se pudo adquirir ScriptLock para sanear el residuo.');
  try {
    const profile = authExigirAdminGlobal_();
    if (!profile || !profile.email || profile.email !== initialProfile.email) notificacionV19Error_('la identidad ADMIN cambió durante la operación.');
    let ctx = ctxCrearV18_();
    let plan = notificacionV19ResumenSaneamientoResiduo_(ctx, profile);
    if (!plan.apta_para_sanear) notificacionV19Error_('preflight bloqueó el saneamiento: ' + plan.errores.join(' '));
    const intentBefore = { fila: 22, uuid: NOTIFICACION_V19_RESIDUO_REGLA_ID_, contenido: notificacionV19ContenidoResiduoOriginal_() };
    const intentAfter = { uuid: NOTIFICACION_V19_RESIDUO_REGLA_ID_, fila: 22, valor_anterior: JSON.stringify(notificacionV19ContenidoResiduoOriginal_()),
      celda_a_limpiar: 'A22', valores_preservados: { G: false }, firma_reglas_preservadas: plan.firma_reglas_preservadas, motivo: NOTIFICACION_V19_RESIDUO_MOTIVO_ };
    const intent = notificacionV19AuditoriaResiduoPorId_(ctx, NOTIFICACION_V19_RESIDUO_INTENT_ID_);
    const completed = notificacionV19AuditoriaResiduoPorId_(ctx, NOTIFICACION_V19_RESIDUO_VERIFIED_ID_);
    if (intent) notificacionV19ValidarAuditoriaSaneamiento_(intent, NOTIFICACION_V19_RESIDUO_INTENT_ID_,
      'SANEAR_RESIDUO_REGLAS_NOTIFICACION_V19_INTENCION', intentBefore, intentAfter);
    if (completed) notificacionV19ValidarAuditoriaSaneamiento_(completed, NOTIFICACION_V19_RESIDUO_VERIFIED_ID_,
      'SANEAR_RESIDUO_REGLAS_NOTIFICACION_V19_VERIFICADA', { intencion_id: NOTIFICACION_V19_RESIDUO_INTENT_ID_ },
      { celda: 'ReglasNotificacion!A22', uuid: NOTIFICACION_V19_RESIDUO_REGLA_ID_, fila_semanticamente_vacia: true,
        reglas_validas: 31, firma_reglas_preservadas: intentAfter.firma_reglas_preservadas });
    if (completed) return { ok: true, estado: 'YA_SANEADA', cambios: 0 };
    if (!plan.intencion_existente && plan.estado === 'YA_VACIA_SIN_AUDITORIA') return { ok: true, estado: 'YA_VACIA_SIN_AUDITORIA', cambios: 0 };
    if (!intent) {
      notificacionV19RegistrarAuditoriaSaneamiento_(ctx, profile, NOTIFICACION_V19_RESIDUO_INTENT_ID_,
        'SANEAR_RESIDUO_REGLAS_NOTIFICACION_V19_INTENCION', intentBefore, intentAfter, NOTIFICACION_V19_RESIDUO_MOTIVO_);
      ctx = ctxCrearV18_();
      plan = notificacionV19ResumenSaneamientoResiduo_(ctx, profile);
      if (!plan.apta_para_sanear || !plan.intencion_existente || plan.resultado_auditado) notificacionV19Error_('el estado cambió después de registrar la intención; no se modificó la regla.');
    }
    const sheet = ctxHojaV18_(ctx, 'ReglasNotificacion');
    const beforeClearRange = sheet.getRange(2, 1, Math.max(0, sheet.getMaxRows() - 1), DB.ReglasNotificacion.length);
    const beforeClearValues = beforeClearRange.getValues(), beforeClearFormulas = beforeClearRange.getFormulas();
    const beforeClearFingerprint = notificacionV19HashValidacionReglas_(beforeClearValues
      .map((row, offset) => offset + 2 === 22 ? null : [row, beforeClearFormulas[offset] || []]).filter(Boolean));
    if (beforeClearFingerprint !== intentAfter.firma_reglas_preservadas) notificacionV19Error_('las reglas fuera de A22 cambiaron antes de la limpieza.');
    const currentRange = sheet.getRange(22, 1, 1, DB.ReglasNotificacion.length);
    const currentValues = currentRange.getValues()[0], currentFormulas = currentRange.getFormulas()[0];
    if (notificacionV19FilaResiduoEsperada_(currentValues, currentFormulas)) {
      const uuidCell = sheet.getRange(22, 1, 1, 1);
      if (typeof uuidCell.clearContent !== 'function') notificacionV19Error_('la API no permite limpiar solo A22; no se modificó la fila.');
      uuidCell.clearContent();
    } else if (!notificacionV19FilaResiduoVacia_(currentValues, currentFormulas)) {
      notificacionV19Error_('la fila cambió bajo lock; se requiere revisión y no se limpiará contenido.');
    }
    const verifyCtx = ctxCrearV18_();
    const finalPlan = notificacionV19ResumenSaneamientoResiduo_(verifyCtx, profile);
    if (!notificacionV19FilaResiduoVacia_(ctxHojaV18_(verifyCtx, 'ReglasNotificacion').getRange(22, 1, 1, DB.ReglasNotificacion.length).getValues()[0],
        ctxHojaV18_(verifyCtx, 'ReglasNotificacion').getRange(22, 1, 1, DB.ReglasNotificacion.length).getFormulas()[0]) ||
        finalPlan.reglas_validas !== 31 || finalPlan.reglas_incompletas.length || finalPlan.duplicados.length || finalPlan.errores.length) {
      notificacionV19Error_('la verificación posterior detectó cambios o inconsistencias; revise antes de reintentar.');
    }
    notificacionV19RegistrarAuditoriaSaneamiento_(verifyCtx, profile, NOTIFICACION_V19_RESIDUO_VERIFIED_ID_,
      'SANEAR_RESIDUO_REGLAS_NOTIFICACION_V19_VERIFICADA', { intencion_id: NOTIFICACION_V19_RESIDUO_INTENT_ID_ },
      { celda: 'ReglasNotificacion!A22', uuid: NOTIFICACION_V19_RESIDUO_REGLA_ID_, fila_semanticamente_vacia: true,
        reglas_validas: 31, firma_reglas_preservadas: intentAfter.firma_reglas_preservadas },
      'Resultado verificado tras limpiar exclusivamente A22.');
    const result = { ok: true, estado: 'SANEADO_Y_VERIFICADO', cambios: 1, celda: 'ReglasNotificacion!A22', filas_eliminadas: 0 };
    Logger.log(JSON.stringify(result));
    return result;
  } finally { lock.releaseLock(); }
}

function notificacionV19DiagnosticarFilasReglasNotificacion_(ctx) {
  const result = { solo_lectura: true, esquema_requerido: '1.7.0', esquema_instalado: '',
    encabezados_correctos: false, filas_fisicas: 0, filas_datos_fisicas: 0, filas_vacias: 0, reglas_validas: 0,
    filas_incompletas: [], duplicados_regla_id: [], tablas_referencia_inspeccionadas: [],
    columnas_de_relacion_declaradas: [], errores_esquema: [], referencias_no_verificables: [] };
  const columns = DB.ReglasNotificacion;
  const sheet = ctxHojaV18_(ctx, 'ReglasNotificacion');
  const headers = ctxCabecerasV18_(ctx, 'ReglasNotificacion');
  const rawHeaders = sheet.getRange(1, 1, 1, columns.length).getValues()[0];
  result.encabezados_correctos = JSON.stringify(headers) === JSON.stringify(columns) &&
    JSON.stringify(ctx._physicalHeaders.ReglasNotificacion || []) === JSON.stringify(columns) &&
    JSON.stringify(rawHeaders) === JSON.stringify(columns);
  if (!result.encabezados_correctos) throw new Error('Encabezados físicos de ReglasNotificacion incompatibles con esquema 1.7.0.');
  const config = ctxLeerTablaV18_(ctx, 'Configuracion').filter(row => row.clave === 'VERSION_DB');
  if (config.length !== 1) throw new Error('VERSION_DB ausente o duplicada; no se puede validar esquema 1.7.0.');
  result.esquema_instalado = String(config[0].valor == null ? '' : config[0].valor).trim();
  if (result.esquema_instalado !== '1.7.0') throw new Error('Se requiere esquema 1.7.0; instalado: ' + (result.esquema_instalado || 'vacío') + '.');

  const maxRows = Number(sheet.getMaxRows());
  const maxColumns = Number(sheet.getMaxColumns());
  if (!Number.isInteger(maxRows) || maxRows < 1 || maxColumns < columns.length) throw new Error('Dimensiones físicas incompatibles en ReglasNotificacion.');
  result.filas_fisicas = maxRows;
  result.filas_datos_fisicas = Math.max(0, maxRows - 1);
  const rows = result.filas_datos_fisicas;
  if (!rows) return result;
  const range = sheet.getRange(2, 1, rows, columns.length);
  const values = range.getValues();
  const formulas = range.getFormulas();
  const byId = Object.create(null);
  const validRowsById = Object.create(null);
  const issues = [];
  const index = Object.fromEntries(columns.map((name, i) => [name, i]));
  const required = ['regla_id', 'evento_codigo', 'destinatario_tipo', 'canal', 'activo'];
  const isEmptyValue = v => v === '' || v === null || v === undefined;

  values.forEach((row, offset) => {
    const formulaRow = formulas[offset] || [];
    const formulaFields = columns.filter((_, i) => String(formulaRow[i] || '') !== '');
    const id = notificacionV19Texto_(row[index.regla_id]);
    const configFields = columns;
    const present = configFields.filter(name => {
      const value = row[index[name]];
      return !isEmptyValue(value) && !(name === 'activo' && value === false);
    });
    const semanticallyEmpty = present.length === 0 && formulaFields.length === 0;
    if (semanticallyEmpty) { result.filas_vacias++; return; }
    if (id) (byId[id] || (byId[id] = [])).push(offset + 2);

    const missing = required.filter(name => isEmptyValue(row[index[name]]));
    if (String(row[index.destinatario_tipo] || '').trim().toUpperCase() === 'AUDIENCIA' && isEmptyValue(row[index.destinatario_ref])) missing.push('destinatario_ref');
    const reasons = [];
    if (!id) reasons.push('regla_id ausente');
    if (missing.length) reasons.push('campos obligatorios vacíos: ' + [...new Set(missing)].join(', '));
    if (formulaFields.length) reasons.push('fórmula presente en campos de configuración: ' + formulaFields.join(', '));
    let valida = false;
    if (!reasons.length) {
      try { notificacionV19ValidarRegla_(ctx, Object.fromEntries(columns.map((name, i) => [name, row[i]]))); valida = true; }
      catch (error) { reasons.push('regla inválida: ' + notificacionV19SanitizarError_(error)); }
    }
    if (valida) {
      result.reglas_validas++;
      (validRowsById[id] || (validRowsById[id] = [])).push(offset + 2);
      return;
    }
    const missingFields = [...new Set(missing.concat(id ? [] : ['regla_id']))];
    issues.push({ fila: offset + 2, regla_id: id || null,
      campos_presentes: present,
      campos_faltantes: missingFields,
      valores_configuracion: { evento_codigo: row[index.evento_codigo] || '', destinatario_tipo: row[index.destinatario_tipo] || '',
        destinatario_ref: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(row[index.destinatario_ref] || '')) ? '[REDACTADO]' : (row[index.destinatario_ref] || ''),
        operacion_id: row[index.operacion_id] || '', canal: row[index.canal] || '' },
      activo: row[index.activo] === false ? false : row[index.activo] === true ? true : 'NO_DETERMINADO',
      formulas: formulaFields, motivo_invalidez: reasons,
      referencias: { estado: 'PENDIENTE_DE_VERIFICACION' } });
  });
  result.duplicados_regla_id = Object.keys(byId).filter(id => byId[id].length > 1).map(id => ({ regla_id: id, filas: byId[id] }));
  result.reglas_validas -= Object.keys(validRowsById).reduce((total, id) => total + (byId[id] && byId[id].length > 1 ? validRowsById[id].length : 0), 0);

  const explicitRefs = Object.keys(DB).filter(table => Array.isArray(DB[table]) && DB[table].some(h => /(?:^|_)(?:regla|regla_notificacion|notificacion_regla)_id$/i.test(String(h))))
    .map(table => ({ tabla: table, campos: DB[table].filter(h => /(?:^|_)(?:regla|regla_notificacion|notificacion_regla)_id$/i.test(String(h))) }));
  result.columnas_de_relacion_declaradas = explicitRefs.filter(item => item.tabla !== 'ReglasNotificacion');
  explicitRefs.filter(item => item.tabla !== 'ReglasNotificacion').forEach(item => {
    const table = item.tabla;
    try {
      const records = ctxLeerTablaV18_(ctx, table);
      result.tablas_referencia_inspeccionadas.push(table);
      const refFields = item.campos;
      issues.forEach(issue => {
        const matches = records.filter(record => refFields.some(field => String(record[field] || '') === issue.regla_id));
        if (matches.length) issue.referencias = { estado: 'REFERENCIAS_EXPLICITAS_ENCONTRADAS', tablas: [table], cantidad: matches.length };
      });
    } catch (_) { result.referencias_no_verificables.push(table); }
  });
  try {
    const audits = ctxLeerTablaV18_(ctx, 'Auditoria');
    result.tablas_referencia_inspeccionadas.push('Auditoria');
    issues.forEach(issue => {
      if (!issue.regla_id) { issue.referencias = { estado: 'NO_VERIFICABLE_SIN_ID' }; return; }
      const matches = [];
      audits.forEach((audit, i) => {
        const fields = ['entidad_id', 'valor_anterior', 'valor_nuevo', 'motivo'];
        fields.forEach(field => {
          const value = String(audit[field] == null ? '' : audit[field]);
          let exact = value === issue.regla_id;
          let archivedRule = null;
          if (!exact && (field === 'valor_anterior' || field === 'valor_nuevo')) {
            try {
              const parsed = JSON.parse(value);
              archivedRule = notificacionV19BuscarReglaAuditada_(parsed, issue.regla_id);
              if (archivedRule) {
                try { notificacionV19ValidarRegla_(ctx, archivedRule); } catch (_) { archivedRule = null; }
              }
              exact = !!archivedRule || notificacionV19ContieneValorExacto_(parsed, issue.regla_id);
            } catch (_) {}
          }
          if (exact) matches.push({ fila: i + 2, campo: field,
            tipo: archivedRule ? 'CONFIGURACION_COMPLETA_COTEJABLE' : 'COINCIDENCIA_EXACTA_EN_AUDITORIA_NO_PRUEBA_ORIGEN',
            configuracion_completa: !!archivedRule });
        });
      });
      const prior = issue.referencias && issue.referencias.estado === 'REFERENCIAS_EXPLICITAS_ENCONTRADAS' ? issue.referencias : null;
      if (matches.length) issue.referencias = { estado: matches.some(match => match.configuracion_completa) ? 'CONFIGURACION_HISTORICA_COMPLETA_VERIFICADA' :
        (prior ? 'REFERENCIAS_EXPLICITAS_E_HISTORICAS_ENCONTRADAS' : 'REFERENCIAS_HISTORICAS_ENCONTRADAS'),
        ...(prior ? { relaciones_explicitas: prior } : {}), evidencia: matches.slice(0, 10), omitidas: Math.max(0, matches.length - 10) };
      else if (!prior) issue.referencias = { estado: result.referencias_no_verificables.length ? 'REFERENCIAS_PARCIALMENTE_NO_VERIFICABLES' : 'SIN_REFERENCIAS_EN_TABLAS_INSPECCIONADAS' };
    });
  } catch (_) {
    result.referencias_no_verificables.push('Auditoria');
    issues.forEach(issue => { if (!issue.referencias || issue.referencias.estado === 'PENDIENTE_DE_VERIFICACION') issue.referencias = { estado: 'NO_VERIFICABLE' }; });
  }
  issues.forEach(issue => {
    const recoverable = issue.referencias && issue.referencias.estado === 'CONFIGURACION_HISTORICA_COMPLETA_VERIFICADA';
    const idOnly = !!issue.regla_id && issue.campos_presentes.length === 1 && issue.campos_presentes[0] === 'regla_id' && !issue.formulas.length;
    if (recoverable) {
      issue.clasificacion = 'REGLA_HISTORICA_RECUPERABLE';
      issue.evidencia_clasificacion = 'Auditoría contiene una configuración completa asociada al mismo ID y validada contra catálogos actuales; requiere cotejo administrativo antes de recuperación.';
    } else if (idOnly && issue.referencias.estado === 'SIN_REFERENCIAS_EN_TABLAS_INSPECCIONADAS') {
      issue.clasificacion = 'RESIDUO_SIN_USO_APARENTE';
      issue.evidencia_clasificacion = 'Solo hay regla_id y no se hallaron referencias en las tablas inspeccionadas; el origen sigue sin determinarse.';
    } else {
      issue.clasificacion = 'INCONSISTENCIA_REQUIERE_INVESTIGACION';
      issue.evidencia_clasificacion = 'La fila contiene configuración incompleta, fórmula, referencia o incertidumbre que no permite atribuirle origen.';
    }
    issue.origen = 'origen_no_determinado';
    issue.intervencion_recomendada = issue.clasificacion === 'REGLA_HISTORICA_RECUPERABLE' ?
      'Contrastar la auditoría y respaldos; recuperar solo con evidencia independiente.' :
      issue.clasificacion === 'RESIDUO_SIN_USO_APARENTE' ? 'Comparar con historial de versiones y respaldos; no limpiar hasta confirmar origen y ausencia de uso.' :
      'Investigar historial de versiones, auditoría y referencias antes de editar.';
  });
  result.filas_incompletas = issues;
  result.referencias_no_verificables = [...new Set(result.referencias_no_verificables)];
  return result;
}

function notificacionV19ContieneValorExacto_(value, target) {
  if (value === target) return true;
  if (!value || typeof value !== 'object') return false;
  return (Array.isArray(value) ? value : Object.keys(value).map(key => value[key])).some(item => notificacionV19ContieneValorExacto_(item, target));
}

function notificacionV19BuscarReglaAuditada_(value, targetId) {
  if (!value || typeof value !== 'object') return null;
  if (!Array.isArray(value) && String(value.regla_id || value.regla_notificacion_id || '') === targetId &&
      typeof value.activo === 'boolean' && value.evento_codigo && value.destinatario_tipo && value.canal) return value;
  const children = Array.isArray(value) ? value : Object.keys(value).map(key => value[key]);
  for (let i = 0; i < children.length; i++) {
    const match = notificacionV19BuscarReglaAuditada_(children[i], targetId);
    if (match) return match;
  }
  return null;
}

/** Reconciliación interna para administración: crea solo eventos PENDIENTE, nunca los despacha. */
function notificacionV19ReconciliarOutboxSalidaEfectivaInterno_() {
  const admin = authExigirAdminGlobal_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) notificacionV19Error_('no se pudo adquirir ScriptLock para reconciliación.');
  try {
    const ctx = ctxCrearV18_();
    salidaEfectivaV19ExigirEsquema17_(ctx);
    const config = ctxLeerTablaV18_(ctx, 'Configuracion').filter(row => row.clave === 'PROCEDIMIENTOS_V19_ACTIVO');
    if (config.length !== 1 || String(config[0].valor || '').trim().toUpperCase() !== 'NO') {
      notificacionV19Error_('la reconciliación administrativa requiere PROCEDIMIENTOS_V19_ACTIVO=NO.');
    }
    const report = { admin: !!admin, solo_crea_eventos_pendientes: true, creados: 0, existentes: 0, bloqueados: 0, casos: [], casos_omitidos: 0 };
    const addCase = item => { if (report.casos.length < 20) report.casos.push(item); else report.casos_omitidos++; };
    const movements = ctxLeerTablaV18_(ctx, 'Movimientos').filter(move => move.tipo === 'OFFBOARDING' &&
      (String(move.perfil_proceso_id || '').trim() || String(move.procedimiento_snapshot_json || '').trim()));
    movements.forEach(move => {
      const confirmation = notificacionV19SalidaValidarConfirmacionPersistida_(ctx, move);
      if (confirmation.estado === 'SIN_CONFIRMACION') return;
      if (confirmation.estado !== 'CONFIRMACION_COMPLETA') {
        report.bloqueados++;
        addCase({ movimiento_id: move.movimiento_id, estado: confirmation.estado });
        return;
      }
      try {
        const result = notificacionV19EncolarSalidaEfectivaBajoLock_(ctx, move.movimiento_id);
        if (result.creado) report.creados++; else report.existentes++;
      } catch (error) {
        report.bloqueados++;
        addCase({ movimiento_id: move.movimiento_id, estado: 'BLOQUEADO', motivo: notificacionV19SanitizarError_(error) });
      }
    });
    return report;
  } finally { lock.releaseLock(); }
}

function notificacionV19RegistrarFalloEncolado_(error) {
  try { Logger.log('Notificaciones V1.9: evento no encolado tras commit (' + notificacionV19SanitizarError_(error) + ').'); } catch (_) {}
}

function notificacionV19EncolarMovimientoCreadoSeguro_(ctx, movimientoId, eventoCodigo) {
  try {
    ctxInvalidarTablaV18_(ctx, 'Movimientos');
    const movimiento = notificacionV19PorId_(ctx, 'Movimientos', 'movimiento_id', movimientoId);
    if (!movimiento) throw new Error('Movimiento no disponible para encolar evento.');
    const dedupe = eventoCodigo === 'ALTA_CREADA' ? 'NEGOCIO:ALTA:' : 'NEGOCIO:BAJA:';
    return notificacionV19EncolarNegocioSeguro_(ctx, {
      evento_codigo: eventoCodigo, movimiento_id: movimiento.movimiento_id,
      operacion_id: movimiento.operacion_id, datos_json: {}, dedupe_key: dedupe + movimiento.movimiento_id
    });
  } catch (error) { notificacionV19RegistrarFalloEncolado_(error); return { ok: false, error: notificacionV19SanitizarError_(error) }; }
}

function notificacionV19EncolarBloqueoCriticoSeguro_(ctx, transicion) {
  try {
    const movimiento = notificacionV19PorId_(ctx, 'Movimientos', 'movimiento_id', transicion.movimiento_id);
    if (!movimiento || !transicion.tarea_id || !transicion.transicion_id) throw new Error('Transición crítica incompleta.');
    return notificacionV19EncolarNegocioSeguro_(ctx, {
      evento_codigo: 'MOVIMIENTO_BLOQUEADO_CRITICO', movimiento_id: movimiento.movimiento_id,
      operacion_id: movimiento.operacion_id, tarea_id: transicion.tarea_id,
      datos_json: { tarea_id: transicion.tarea_id, tarea_codigo: transicion.tarea_codigo || '' },
      dedupe_key: 'NEGOCIO:BLOQUEO:' + transicion.transicion_id
    });
  } catch (error) { notificacionV19RegistrarFalloEncolado_(error); return { ok: false, error: notificacionV19SanitizarError_(error) }; }
}

function notificacionV19ResolverReglas_(ctx, evento) {
  notificacionV19RequerirContexto_(ctx);
  const codigo = notificacionV19Texto_(evento.evento_codigo).toUpperCase();
  if (!NOTIFICACION_V19_EVENTOS.includes(codigo)) notificacionV19Error_('evento desconocido.');
  const reglas = ctxLeerTablaV18_(ctx, 'ReglasNotificacion');
  const diagnosticos = [];
  const aplicables = reglas.filter(r => {
    try {
      notificacionV19ValidarRegla_(ctx, r);
      return notificacionV19Activo_(r.activo) && r.evento_codigo === codigo && (!r.operacion_id || r.operacion_id === '*' || r.operacion_id === evento.operacion_id);
    } catch (e) { diagnosticos.push({ tipo: 'regla_invalida', regla_id: r.regla_id || '', mensaje: e.message }); return false; }
  });
  return { reglas: aplicables, diagnosticos };
}

function notificacionV19ResolverAudiencia_(ctx, audienciaId, operacionId) {
  const audiencia = notificacionV19PorId_(ctx, 'Audiencias', 'audiencia_id', audienciaId);
  if (!audiencia || !notificacionV19Activo_(audiencia.activo)) return { destinatarios: [], diagnosticos: [{ tipo: 'audiencia_inexistente_o_inactiva' }] };
  const diagnosticos = [];
  const destinatarios = ctxLeerTablaV18_(ctx, 'MiembrosAudiencia').filter(m => m.audiencia_id === audienciaId && notificacionV19Activo_(m.activo) && (m.alcance_tipo === 'GLOBAL' || (m.alcance_tipo === 'OPERACION' && m.operacion_id === operacionId))).reduce((acc, m) => {
    const email = notificacionV19Email_(m.email);
    if (email) acc.push({ email, fuente_tipo: 'AUDIENCIA', fuente_ref: audienciaId, alcance: m.alcance_tipo });
    else diagnosticos.push({ tipo: 'email_invalido', miembro_id: m.miembro_id || '' });
    return acc;
  }, []);
  return { destinatarios, diagnosticos };
}

/** Para salida efectiva solo admite una audiencia cuyos miembros acrediten identidad activa y permiso IT efectivo. */
function notificacionV19ResolverAudienciaITSalida_(ctx, evento, reglasAdicionales) {
  const operationId = notificacionV19Texto_(evento.operacion_id);
  const operationRows = ctxFilasPorIndiceV18_(ctx, 'Operaciones', 'operacion_id', operationId);
  if (operationRows.length !== 1 || operationRows[0].data.activa !== true) {
    return { destinatarios: [], errores: ['operacion_inexistente_o_inactiva'], miembros_inactivos: 0 };
  }
  const allRules = ctxLeerTablaV18_(ctx, 'ReglasNotificacion').concat(reglasAdicionales || []);
  const rulesForCode = allRules.filter(rule => String(rule.evento_codigo || '').trim().toUpperCase() === NOTIFICACION_V19_SALIDA_EVENTO_ &&
    notificacionV19Activo_(rule.activo) && (!rule.operacion_id || rule.operacion_id === '*' || rule.operacion_id === operationId));
  const invalidRules = [];
  rulesForCode.forEach(rule => {
    try { notificacionV19ValidarRegla_(ctx, rule); }
    catch (_) { invalidRules.push('regla_aplicable_invalida'); }
  });
  if (invalidRules.length) return { destinatarios: [], errores: [...new Set(invalidRules)], miembros_inactivos: 0 };
  const exact = rulesForCode.filter(rule => rule.operacion_id === operationId);
  const global = rulesForCode.filter(rule => !rule.operacion_id || rule.operacion_id === '*');
  const selected = exact.length ? exact : global;
  if (!selected.length) return { destinatarios: [], errores: ['regla_destinatario_it_ausente'], miembros_inactivos: 0 };
  if (selected.length !== 1) return { destinatarios: [], errores: ['reglas_destinatario_it_duplicadas_o_ambiguas'], miembros_inactivos: 0 };
  const rule = selected[0];
  if (rule.destinatario_tipo !== 'AUDIENCIA' || notificacionV19Texto_(rule.destinatario_ref) === '') {
    return { destinatarios: [], errores: ['destinatario_debe_ser_una_audiencia_verificable'], miembros_inactivos: 0 };
  }
  const resolved = notificacionV19ResolverMiembrosAudienciaITSalida_(ctx, rule.destinatario_ref, operationId);
  const ruleScope = rule.operacion_id || 'GLOBAL';
  if (resolved.errores.length) return { ...resolved, regla_alcance: ruleScope };
  return { ...resolved, destinatarios: resolved.destinatarios.map(recipient => ({ ...recipient, alcance: ruleScope })), regla_alcance: ruleScope };
}

function notificacionV19ResolverMiembrosAudienciaITSalida_(ctx, audienceId, operationId) {
  const audience = notificacionV19PorId_(ctx, 'Audiencias', 'audiencia_id', audienceId);
  if (!audience || !notificacionV19Activo_(audience.activo)) {
    return { destinatarios: [], errores: ['audiencia_it_inexistente_o_inactiva'], miembros_inactivos: 0 };
  }
  const allAudienceMembers = ctxLeerTablaV18_(ctx, 'MiembrosAudiencia').filter(member => member.audiencia_id === audience.audiencia_id);
  const audienceMembers = allAudienceMembers.filter(member => member.alcance_tipo === 'GLOBAL' ||
    (member.alcance_tipo === 'OPERACION' && member.operacion_id === operationId));
  const activeMembers = audienceMembers.filter(member => notificacionV19Activo_(member.activo));
  const inactiveMembers = audienceMembers.length - activeMembers.length;
  if (!activeMembers.length) return { destinatarios: [], errores: ['audiencia_it_sin_miembros_activos'], miembros_inactivos: inactiveMembers };

  const users = ctxLeerTablaV18_(ctx, 'Usuarios');
  const permissions = ctxLeerTablaV18_(ctx, 'Permisos');
  const emails = new Set();
  const result = [];
  const errors = [];
  for (const member of activeMembers) {
    const email = notificacionV19Email_(member.email);
    if (!email) { errors.push('miembro_it_con_email_invalido'); continue; }
    if (emails.has(email)) { errors.push('miembro_it_duplicado'); continue; }
    emails.add(email);
    const matchingUsers = users.filter(user => notificacionV19Email_(user.email) === email);
    if (matchingUsers.length !== 1) { errors.push(matchingUsers.length ? 'identidad_usuario_ambigua' : 'miembro_sin_usuario_habilitado'); continue; }
    const user = matchingUsers[0];
    if (user.activo !== true || !String(user.usuario_id || '').trim()) { errors.push('miembro_sin_usuario_habilitado'); continue; }
    const sameId = users.filter(candidate => String(candidate.usuario_id || '').trim() === String(user.usuario_id).trim());
    if (sameId.length !== 1) { errors.push('identidad_usuario_ambigua'); continue; }
    const userPermissions = permissions.filter(permission => notificacionV19Email_(permission.email) === email)
      .map(permission => ({ rol: permission.rol, operacion_id: permission.operacion_id }));
    const profile = { permisos: userPermissions };
    const effective = userPermissions.filter(permission => permission.rol === 'IT' &&
      (permission.operacion_id === '*' || permission.operacion_id === operationId));
    if (!effective.length || !authTienePermisoContextoV18_(profile, 'IT', operationId, ctx)) { errors.push('miembro_sin_permiso_it_en_operacion'); continue; }
    const permissionKeys = effective.map(permission => String(permission.operacion_id || '')).sort();
    if (new Set(permissionKeys).size !== permissionKeys.length) { errors.push('permisos_it_duplicados'); continue; }
    result.push({ email, fuente_tipo: 'AUDIENCIA_IT_AUTORIZADA', fuente_ref: audience.audiencia_id });
  }
  if (errors.length) return { destinatarios: [], errores: [...new Set(errors)], miembros_inactivos: inactiveMembers };
  return { destinatarios: result, errores: [], miembros_inactivos: inactiveMembers, audiencia_id: audience.audiencia_id };
}

function notificacionV19ResolverDestinatariosSalida_(ctx, evento) {
  const resolution = notificacionV19ResolverAudienciaITSalida_(ctx, evento);
  return { destinatarios: resolution.destinatarios, diagnosticos: resolution.errores.map(tipo => ({ tipo })),
    miembros_inactivos: resolution.miembros_inactivos || 0, regla_alcance: resolution.regla_alcance || '' };
}

function notificacionV19EntregaSalidaDestinatarioAutorizado_(ctx, evento, entrega) {
  const resolved = notificacionV19ResolverDestinatariosSalida_(ctx, evento);
  if (resolved.diagnosticos.length || !resolved.destinatarios.length) return false;
  const email = notificacionV19Email_(entrega && entrega.destinatario);
  return !!email && resolved.destinatarios.some(recipient => recipient.email === email);
}

function notificacionV19ResolverResponsable_(ctx, tipo, evento) {
  const mov = evento.movimiento_id ? notificacionV19PorId_(ctx, 'Movimientos', 'movimiento_id', evento.movimiento_id) : null;
  const tarea = evento.tarea_id ? notificacionV19PorId_(ctx, 'Tareas', 'tarea_id', evento.tarea_id) : null;
  if (tipo === 'RESPONSABLE_TAREA' && tarea) return [tarea.responsable_email];
  // Los movimientos guardan responsables explícitos al crearse; se reutilizan esos valores.
  if (tipo === 'RESPONSABLE_MOVIMIENTO' && mov) return [mov.rrhh_email, mov.it_email, mov.jefatura_email];
  if (tipo === 'RESPONSABLE_OPERATIVO' && mov) return [mov.jefatura_email];
  if ((tipo === 'RESPONSABLE_ACCESOS' || tipo === 'RESPONSABLE_DESACTIVACION') && mov) {
    const tareas = ctxLeerTablaV18_(ctx, 'Tareas').filter(t => t.movimiento_id === mov.movimiento_id);
    const esTareaAcceso = t => {
      const codigo = String(t.codigo_catalogo || '');
      if (tipo === 'RESPONSABLE_ACCESOS') return t.categoria === 'CREDENCIALES' && /^ON-(005|030)-/.test(codigo);
      return /^OFF-(004|005|01[0-4])$/.test(codigo);
    };
    return tareas.filter(esTareaAcceso).map(t => t.responsable_email);
  }
  return null;
}

function notificacionV19ResolverDestinatarios_(ctx, evento) {
  if (evento && evento.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_) {
    return notificacionV19ResolverDestinatariosSalida_(ctx, evento);
  }
  const resReglas = notificacionV19ResolverReglas_(ctx, evento);
  const diagnosticos = resReglas.diagnosticos.slice();
  const porEmail = new Map();
  resReglas.reglas.forEach(regla => {
    let emails = [];
    if (regla.destinatario_tipo === 'AUDIENCIA') {
      const res = notificacionV19ResolverAudiencia_(ctx, regla.destinatario_ref, evento.operacion_id);
      emails = res.destinatarios;
      diagnosticos.push(...res.diagnosticos);
    } else {
      const resueltos = notificacionV19ResolverResponsable_(ctx, regla.destinatario_tipo, evento);
      if (resueltos === null) { diagnosticos.push({ tipo: 'responsable_no_resuelto', responsable_tipo: regla.destinatario_tipo, regla_id: regla.regla_id || '' }); return; }
      resueltos.forEach(email => {
        const normalizado = notificacionV19Email_(email);
        if (normalizado) emails.push({ email: normalizado, fuente_tipo: regla.destinatario_tipo, fuente_ref: regla.destinatario_ref || '', alcance: regla.operacion_id || 'GLOBAL' });
        else diagnosticos.push({ tipo: 'email_invalido', responsable_tipo: regla.destinatario_tipo, regla_id: regla.regla_id || '' });
      });
      if (!emails.length) diagnosticos.push({ tipo: 'responsable_no_resuelto', responsable_tipo: regla.destinatario_tipo, regla_id: regla.regla_id || '' });
    }
    emails.forEach(d => {
      if (!porEmail.has(d.email)) porEmail.set(d.email, d);
    });
  });
  return { destinatarios: [...porEmail.values()], diagnosticos };
}

function diagnosticarNotificacionesV19_(ctx) {
  notificacionV19RequerirContexto_(ctx);
  const config = ctxLeerTablaV18_(ctx, 'Configuracion');
  const valor = clave => config.find(r => r.clave === clave)?.valor;
  const modo = String(valor('NOTIFICACIONES_V19_MODO') || '').toUpperCase();
  const corte = notificacionV19FechaDesde_(valor('NOTIFICACIONES_V19_DESDE'));
  const emailPrueba = notificacionV19Email_(String(valor('NOTIFICACIONES_V19_EMAIL_PRUEBA') || ''));
  const audiencias = ctxLeerTablaV18_(ctx, 'Audiencias');
  const miembros = ctxLeerTablaV18_(ctx, 'MiembrosAudiencia');
  const reglas = ctxLeerTablaV18_(ctx, 'ReglasNotificacion');
  const eventos = ctxLeerTablaV18_(ctx, 'EventosNotificacion');
  const problemas = [];
  miembros.forEach(m => { try { notificacionV19ValidarMiembro_(ctx, m); } catch (_) { problemas.push({ tipo: 'miembro_invalido', id: m.miembro_id || '' }); } });
  reglas.forEach(r => { try { notificacionV19ValidarRegla_(ctx, r); } catch (_) { problemas.push({ tipo: 'regla_invalida', id: r.regla_id || '' }); } });
  if (!['PRUEBA', 'PRODUCCION'].includes(modo)) problemas.push({ tipo: 'modo_invalido' });
  if (modo === 'PRUEBA' && !emailPrueba) problemas.push({ tipo: 'email_prueba_invalido_o_ausente' });
  const notificaciones = ctxLeerTablaV18_(ctx, 'Notificaciones');
  const alertas = ctxLeerTablaV18_(ctx, 'Alertas');
  const porOrigen = { NEGOCIO: 0, ALERTA: 0, PRUEBA: 0, LEGACY_SIN_ORIGEN: 0 };
  eventos.forEach(e => { if (porOrigen[e.origen] !== undefined) porOrigen[e.origen]++; else porOrigen.LEGACY_SIN_ORIGEN++; });
  const elegibles = eventos.filter(e => ['NEGOCIO', 'ALERTA'].includes(e.origen) && e.estado === 'PENDIENTE' && notificacionV19EventoDentroCorte_(e, valor('NOTIFICACIONES_V19_DESDE')));
  const ahora = Date.now();
  const enviandoAntiguas = notificaciones.filter(n => n.estado === 'ENVIANDO' && n.procesando_at && ahora - new Date(n.procesando_at).getTime() >= NOTIFICACION_V19_UMBRAL_INCIERTA_MS).length;
  const cuenta = estado => notificaciones.filter(n => n.estado === estado).length;
  return {
    configuracion: { activas: String(valor('NOTIFICACIONES_V19_ACTIVAS') || 'NO').toUpperCase() === 'SI', modo, email_prueba_configurado: !!emailPrueba, corte_configurado: !!corte },
    audiencias: { total: audiencias.length, activas: audiencias.filter(a => notificacionV19Activo_(a.activo)).length },
    miembros: { total: miembros.length, activos: miembros.filter(m => notificacionV19Activo_(m.activo)).length, invalidos: problemas.filter(p => p.tipo === 'miembro_invalido').length },
    reglas: { total: reglas.length, activas: reglas.filter(r => notificacionV19Activo_(r.activo)).length, invalidas: problemas.filter(p => p.tipo === 'regla_invalida').length },
    eventos: { pendientes: eventos.filter(e => e.estado === 'PENDIENTE').length, pendientes_elegibles: elegibles.length, procesando: eventos.filter(e => e.estado === 'PROCESANDO').length, procesados: eventos.filter(e => e.estado === 'PROCESADO').length, descartados: eventos.filter(e => e.estado === 'DESCARTADO').length, error: eventos.filter(e => e.estado === 'ERROR').length, por_origen: porOrigen, historicos_excluidos: eventos.filter(e => e.estado === 'PENDIENTE' && (!['NEGOCIO', 'ALERTA'].includes(e.origen) || !notificacionV19EventoDentroCorte_(e, valor('NOTIFICACIONES_V19_DESDE')))).length },
    alertas: { abiertas: alertas.filter(a => a.estado === 'ABIERTA').length, resueltas: alertas.filter(a => a.estado === 'RESUELTA').length, sin_evento: alertas.filter(a => a.estado === 'ABIERTA' && !a.evento_id).length, abiertas_evento_pendiente: alertas.filter(a => a.estado === 'ABIERTA' && a.evento_id && eventos.some(e => e.evento_id === a.evento_id && e.estado === 'PENDIENTE')).length, resueltas_pendientes: alertas.filter(a => a.estado === 'RESUELTA' && a.evento_id && (eventos.some(e => e.evento_id === a.evento_id && e.estado === 'PENDIENTE') || notificaciones.some(n => n.evento_id === a.evento_id && ['PENDIENTE', 'ERROR'].includes(n.estado)))).length },
    notificaciones: { pendientes: cuenta('PENDIENTE'), enviando: cuenta('ENVIANDO'), enviadas: cuenta('ENVIADA'), error: cuenta('ERROR'), inciertas: cuenta('INCIERTA'), descartadas: cuenta('DESCARTADA'), enviando_antiguas: enviandoAntiguas },
    triggers: verificarTriggersNotificacionesV19(),
    problemas
  };
}

function notificacionV19SanitizarError_(error) {
  return String(error && error.message || error || 'Error desconocido')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/ig, '[correo]')
    .replace(/[\r\n\t]+/g, ' ')
    .slice(0, 300);
}

function notificacionV19Config_(ctx) {
  const filas = ctxLeerTablaV18_(ctx, 'Configuracion');
  const valor = clave => {
    const fila = filas.find(r => r.clave === clave);
    return fila ? String(fila.valor == null ? '' : fila.valor).trim() : '';
  };
  const modo = valor('NOTIFICACIONES_V19_MODO').toUpperCase();
  const emailPrueba = notificacionV19Email_(valor('NOTIFICACIONES_V19_EMAIL_PRUEBA'));
  const problemas = [];
  if (!['PRUEBA', 'PRODUCCION'].includes(modo)) problemas.push('modo_inválido');
  if (modo === 'PRUEBA' && !emailPrueba) problemas.push('email_prueba_inválido_o_ausente');
  return {
    activas: valor('NOTIFICACIONES_V19_ACTIVAS').toUpperCase() === 'SI',
    modo,
    emailPrueba,
    allowlistCorreoPrueba: notificacionV19AllowlistCorreoPruebaEstado_(valor('NOTIFICACIONES_V19_EMAIL_PRUEBA')),
    desde: valor('NOTIFICACIONES_V19_DESDE'),
    problemas
  };
}

function notificacionV19FechaDesde_(valor) {
  if (valor instanceof Date && !isNaN(valor.getTime())) return valor;
  const texto = notificacionV19Texto_(valor);
  if (!texto) return null;
  const d = new Date(texto);
  return isNaN(d.getTime()) ? null : d;
}

function notificacionV19EventoDentroCorte_(evento, desde) {
  const corte = notificacionV19FechaDesde_(desde);
  const creado = evento && (evento.creado_en instanceof Date ? evento.creado_en : new Date(evento && evento.creado_en));
  return !!(corte && creado && !isNaN(creado.getTime()) && creado.getTime() >= corte.getTime());
}

function notificacionV19DescartarEvento_(ctx, eventoId, motivo) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return false;
  try {
    ctxInvalidarTablaV18_(ctx, 'EventosNotificacion');
    const evento = notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', eventoId);
    if (!evento || evento.estado === 'DESCARTADO') return false;
    return notificacionV19ActualizarFila_(ctx, 'EventosNotificacion', 'evento_id', eventoId, {
      estado: 'DESCARTADO', ultimo_error: notificacionV19SanitizarError_(motivo || 'Evento no elegible para procesamiento.')
    });
  } finally { lock.releaseLock(); }
}

function notificacionV19ActualizarFila_(ctx, tabla, idColumna, id, cambios) {
  const filas = ctxLeerTablaV18_(ctx, tabla);
  const registros = ctx._rows[tabla] || [];
  const indice = filas.findIndex(f => f[idColumna] === id);
  if (indice < 0) return false;
  const filaActual = filas[indice];
  const nueva = { ...filaActual, ...cambios };
  const valores = ctxCabecerasV18_(ctx, tabla).map(c => nueva[c] === undefined || nueva[c] === null ? '' : nueva[c]);
  ctxEscribirRangoV18_(ctx, tabla, registros[indice].rowNumber, 1, [valores]);
  ctxInvalidarTablaV18_(ctx, tabla);
  return true;
}

function notificacionV19InsertarFilasLogicas_(ctx, tabla, objetos) {
  if (!Array.isArray(objetos) || !objetos.length) return { firstRow: null, lastRow: null };
  const columnas = ctxCabecerasV18_(ctx, tabla);
  const valores = objetos.map(objeto => {
    Object.keys(objeto).forEach(k => { if (!columnas.includes(k)) notificacionV19Error_('campo desconocido en ' + tabla + ': ' + k); });
    return columnas.map(k => objeto[k] == null ? '' : objeto[k]);
  });
  ctxLeerTablaV18_(ctx, tabla);
  const primera = Math.max(2, ctx._rowBounds[tabla].lastDataRow + 1);
  const ultima = primera + valores.length - 1;
  ctxAsegurarFilasV18_(ctx, tabla, ultima);
  ctxEscribirRangoV18_(ctx, tabla, primera, 1, valores);
  ctxInvalidarTablaV18_(ctx, tabla);
  return { firstRow: primera, lastRow: ultima };
}

function notificacionV19MaterializarEvento_(ctx, eventoEntrada, opciones) {
  notificacionV19RequerirContexto_(ctx);
  let evento = typeof eventoEntrada === 'string'
    ? notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', eventoEntrada)
    : eventoEntrada;
  if (!evento || !evento.evento_id) return { ok: false, error: 'evento_inexistente', entregas: 0 };
  if (opciones && opciones.exigirMotorActivo === true &&
      (evento.evento_id !== PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_ || opciones.idEntregaDeterminista !== pruebaEnvioDirigidoIdEntrega_())) {
    return { ok: false, bloqueado: true, error: 'materializacion_dirigida_fuera_de_alcance', entregas: 0 };
  }
  ctxInvalidarTablaV18_(ctx, 'EventosNotificacion');
  evento = notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', evento.evento_id) || evento;
  if (opciones && opciones.exigirMotorActivo === true) {
    const gate = pruebaEnvioDirigidoRequisitosMotor_(ctx, evento);
    if (!gate.ok) return { ok: false, bloqueado: true, error: 'motor_dirigido_bloqueado', diagnosticos: gate.blockers, entregas: 0 };
  }
  if (evento.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_ && !notificacionV19SalidaDespachoHabilitado_(ctx)) {
    return { ok: false, bloqueado: true, error: 'despacho_prioritario_IT_pendiente', entregas: 0 };
  }
  if (evento.estado === 'PROCESADO') return { ok: true, ya_materializado: true, entregas: ctxLeerTablaV18_(ctx, 'Notificaciones').filter(n => n.evento_id === evento.evento_id).length };
  const configInicial = notificacionV19Config_(ctx);
  if (!evento.origen || !NOTIFICACION_V19_ORIGENES.includes(evento.origen)) {
    notificacionV19DescartarEvento_(ctx, evento.evento_id, 'Evento legacy sin origen autorizado.');
    return { ok: false, descartado: true, error: 'origen_legacy_no_elegible', entregas: 0 };
  }
  if (evento.origen === 'PRUEBA' && (configInicial.modo !== 'PRUEBA' || !(opciones && opciones.permitir_prueba_manual === true))) {
    notificacionV19DescartarEvento_(ctx, evento.evento_id, 'Evento sintético requiere la ruta manual explícita en modo PRUEBA.');
    return { ok: false, descartado: true, error: 'evento_prueba_no_elegible', entregas: 0 };
  }
  if (!notificacionV19EventoDentroCorte_(evento, configInicial.desde) && !(opciones && opciones.omitirCorte === true && evento.origen === 'PRUEBA' && configInicial.modo === 'PRUEBA')) {
    notificacionV19DescartarEvento_(ctx, evento.evento_id, 'Evento anterior al corte de procesamiento o corte no configurado.');
    return { ok: false, descartado: true, error: 'fuera_del_corte', entregas: 0 };
  }
  const vigenciaAlerta = notificacionV19RevalidarAlertaEvento_(ctx, evento);
  if (!vigenciaAlerta.vigente) {
    notificacionV19ResolverAlertaObsoleta_(ctx, evento);
    notificacionV19DescartarEvento_(ctx, evento.evento_id, vigenciaAlerta.motivo);
    return { ok: false, descartado: true, error: 'alerta_no_vigente', entregas: 0 };
  }
  const bloqueo = LockService.getScriptLock();
  if (!bloqueo.tryLock(30000)) return { ok: false, error: 'lock_no_disponible', entregas: 0 };
  try {
    ctxInvalidarTablaV18_(ctx, 'EventosNotificacion');
    ctxInvalidarTablaV18_(ctx, 'Notificaciones');
    const actual = notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', evento.evento_id);
    if (!actual) return { ok: false, error: 'evento_inexistente', entregas: 0 };
    if (opciones && opciones.exigirMotorActivo === true) {
      const gate = pruebaEnvioDirigidoRequisitosMotor_(ctx, actual);
      if (!gate.ok) return { ok: false, bloqueado: true, error: 'motor_dirigido_bloqueado', diagnosticos: gate.blockers, entregas: 0 };
      if (actual.evento_id !== PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_) return { ok: false, bloqueado: true, error: 'evento_fuera_de_alcance', entregas: 0 };
      const physicalEvents = ctxLeerTablaV18_(ctx, 'EventosNotificacion');
      if (physicalEvents.filter(row => row.evento_id === actual.evento_id).length !== 1 ||
          physicalEvents.filter(row => row.dedupe_key === actual.dedupe_key).length !== 1) {
        return { ok: false, bloqueado: true, error: 'evento_no_unico', entregas: 0 };
      }
      const moveRows = ctxFilasPorIndiceV18_(ctx, 'Movimientos', 'movimiento_id', PRUEBA_ENVIO_DIRIGIDO_V19_MOVIMIENTO_ID_);
      if (moveRows.length !== 1 || moveRows[0].data.codigo !== PRUEBA_ENVIO_DIRIGIDO_V19_MOVIMIENTO_CODIGO_ ||
          moveRows[0].data.tipo !== 'OFFBOARDING' || moveRows[0].data.operacion_id !== 'MX-01') {
        return { ok: false, bloqueado: true, error: 'movimiento_objetivo_no_coincide', entregas: 0 };
      }
      let confirmation, expected, linked;
      try {
        confirmation = notificacionV19SalidaValidarConfirmacionPersistida_(ctx, moveRows[0].data);
        if (confirmation.estado === 'CONFIRMACION_COMPLETA') {
          expected = notificacionV19SalidaEventoEsperado_(ctx, confirmation);
          linked = notificacionV19SalidaCandidatosFisicos_(ctx, expected.movimiento_id, expected);
        }
      } catch (_) { return { ok: false, bloqueado: true, error: 'confirmacion_no_verificable', entregas: 0 }; }
      if (!confirmation || confirmation.estado !== 'CONFIRMACION_COMPLETA') return { ok: false, bloqueado: true, error: 'confirmacion_no_verificable', entregas: 0 };
      if (!linked || linked.length !== 1 || linked[0].has_formula || !notificacionV19SalidaCoincideEvento_(actual, expected)) {
        return { ok: false, bloqueado: true, error: 'evento_no_coincide_con_confirmacion', entregas: 0 };
      }
      const eventRecord = ctx._rows.EventosNotificacion.find(row => row.data.evento_id === actual.evento_id);
      if (!eventRecord) return { ok: false, bloqueado: true, error: 'fila_fisica_evento_no_encontrada', entregas: 0 };
      try { notificacionV19ExigirValidacionEventoFisica_(ctx, NOTIFICACION_V19_SALIDA_EVENTO_, eventRecord.rowNumber); }
      catch (_) { return { ok: false, bloqueado: true, error: 'validacion_fisica_evento_incompatible', entregas: 0 }; }
    }
    if (actual.estado === 'PROCESADO') {
      return { ok: true, ya_materializado: true, entregas: ctxLeerTablaV18_(ctx, 'Notificaciones').filter(n => n.evento_id === actual.evento_id).length };
    }
    notificacionV19ValidarEvento_(ctx, { ...actual, estado: '' });
    const config = notificacionV19Config_(ctx);
    if (!config.modo || config.problemas.length) {
      notificacionV19ActualizarFila_(ctx, 'EventosNotificacion', 'evento_id', actual.evento_id, {
        estado: 'ERROR', ultimo_error: config.problemas.join(', ').slice(0, 300)
      });
      return { ok: false, error: 'configuracion_invalida', entregas: 0, diagnosticos: config.problemas };
    }
    const destinatarios = notificacionV19ResolverDestinatarios_(ctx, actual);
    if (actual.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_ &&
        (!destinatarios.destinatarios.length || destinatarios.diagnosticos.length)) {
      throw new Error('destinatarios_IT_no_configurados_o_no_autorizados: ' + [...new Set(destinatarios.diagnosticos.map(d => d.tipo))].join(','));
    }
    const filas = [];
    if (config.modo === 'PRUEBA') {
      if (destinatarios.destinatarios.length) {
        const deterministicId = opciones && opciones.idEntregaDeterminista || '';
        if (deterministicId && (actual.evento_id !== PRUEBA_ENVIO_DIRIGIDO_V19_EVENTO_ID_ || config.modo !== 'PRUEBA')) {
          return { ok: false, bloqueado: true, error: 'id_determinista_fuera_de_alcance', entregas: 0 };
        }
        filas.push(notificacionV19CrearEntregaObjeto_(actual, config.emailPrueba, 'PRUEBA', deterministicId));
      }
    } else {
      destinatarios.destinatarios.forEach(d => filas.push(notificacionV19CrearEntregaObjeto_(actual, d.email, 'PRODUCCION')));
    }
    const existentes = ctxLeerTablaV18_(ctx, 'Notificaciones');
    if (opciones && opciones.exigirMotorActivo === true) {
      for (const row of filas) {
        const sameKey = existentes.filter(existing => existing.clave_deduplicacion === row.clave_deduplicacion);
        const sameId = existentes.filter(existing => existing.notificacion_id === row.notificacion_id);
        if (sameKey.length > 1 || sameId.some(existing => existing.clave_deduplicacion !== row.clave_deduplicacion) ||
            sameKey.some(existing => existing.notificacion_id !== row.notificacion_id)) {
          return { ok: false, bloqueado: true, error: 'entrega_determinista_en_conflicto', entregas: 0 };
        }
      }
    }
    const claves = new Set(existentes.map(n => n.clave_deduplicacion));
    const nuevas = filas.filter(f => !claves.has(f.clave_deduplicacion));
    if (nuevas.length) notificacionV19InsertarFilasLogicas_(ctx, 'Notificaciones', nuevas);
    notificacionV19ActualizarFila_(ctx, 'EventosNotificacion', 'evento_id', actual.evento_id, {
      estado: 'PROCESADO', procesado_en: new Date(), ultimo_error: ''
    });
    return { ok: true, creadas: nuevas.length, ya_existentes: filas.length - nuevas.length, destinatarios_resueltos: destinatarios.destinatarios.length, modo: config.modo, diagnosticos: destinatarios.diagnosticos };
  } catch (error) {
    ctxInvalidarTablaV18_(ctx, 'EventosNotificacion');
    const actual = notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', evento.evento_id);
    if (actual) notificacionV19ActualizarFila_(ctx, 'EventosNotificacion', 'evento_id', evento.evento_id, { estado: 'ERROR', ultimo_error: notificacionV19SanitizarError_(error) });
    return { ok: false, error: notificacionV19SanitizarError_(error), entregas: 0 };
  } finally { bloqueo.releaseLock(); }
}

function notificacionV19SalidaDespachoHabilitado_(ctx) {
  if (!salidaEfectivaV19BarreraAbierta_()) return false;
  const flags = ctxLeerTablaV18_(ctx, 'Configuracion').filter(row => row.clave === 'PROCEDIMIENTOS_V19_ACTIVO');
  return flags.length === 1 && String(flags[0].valor || '').trim().toUpperCase() === 'SI';
}

function notificacionV19FechaCola_(value) {
  const date = value instanceof Date ? value : new Date(value || 0);
  return Number.isNaN(date.getTime()) ? Number.MAX_SAFE_INTEGER : date.getTime();
}

/** FIFO estable por clase; un evento de salida antecede a la cola normal, con servicio ordinario cada cuatro turnos. */
function notificacionV19OrdenarEventosCola_(events, limit) {
  const stable = (a, b) => notificacionV19FechaCola_(a.creado_en) - notificacionV19FechaCola_(b.creado_en) ||
    String(a.evento_id || '').localeCompare(String(b.evento_id || ''));
  const urgent = events.filter(event => event.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_).sort(stable);
  // Mantiene el orden de llegada que ya usa el despachador para la cola ordinaria.
  const ordinary = events.filter(event => event.evento_codigo !== NOTIFICACION_V19_SALIDA_EVENTO_);
  const ordered = [];
  let urgentStreak = 0;
  const maximum = Math.max(0, Number(limit) || 0);
  while (ordered.length < maximum && (urgent.length || ordinary.length)) {
    if (urgent.length && (urgentStreak < NOTIFICACION_V19_SALIDA_MAX_RACHA_PRIORITARIA_ || !ordinary.length)) {
      ordered.push(urgent.shift());
      urgentStreak++;
    } else {
      ordered.push(ordinary.shift());
      urgentStreak = 0;
    }
  }
  return ordered;
}

/** Predicado común del ciclo y de su preflight para eventos materializables. */
function notificacionV19EventoCandidatoMaterializacion_(ctx, event, config) {
  return !!event && event.estado === 'PENDIENTE' && ['NEGOCIO', 'ALERTA'].includes(event.origen) &&
    notificacionV19EventoDentroCorte_(event, config && config.desde) &&
    (event.evento_codigo !== NOTIFICACION_V19_SALIDA_EVENTO_ || notificacionV19SalidaDespachoHabilitado_(ctx));
}

/** Predicado compartido por el worker y los diagnósticos de cola; solo consulta estado. */
function notificacionV19EntregaBaseCandidataReserva_(ctx, entrega, evento, config, permitirPruebas) {
  if (!entrega || entrega.modo !== config.modo || !['PENDIENTE', 'ERROR'].includes(entrega.estado) ||
      Number(entrega.intentos || 0) >= NOTIFICACION_V19_MAX_INTENTOS) return false;
  if (!evento || evento.estado !== 'PROCESADO') return false;
  if (evento.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_ &&
      (!notificacionV19SalidaDespachoHabilitado_(ctx) || !notificacionV19EntregaSalidaDestinatarioAutorizado_(ctx, evento, entrega))) return false;
  const sourceAllowed = ['NEGOCIO', 'ALERTA'].includes(evento.origen) ||
    (permitirPruebas === true && evento.origen === 'PRUEBA' && config.modo === 'PRUEBA');
  return sourceAllowed && notificacionV19EventoDentroCorte_(evento, config.desde);
}

function notificacionV19EntregaEsCandidataReserva_(ctx, entrega, evento, config, permitirPruebas) {
  if (!notificacionV19EntregaBaseCandidataReserva_(ctx, entrega, evento, config, permitirPruebas)) return false;
  return config.modo !== 'PRUEBA' || notificacionV19CorreoPruebaEntregaPermitida_(entrega, config);
}

/** Registro idempotente y sin dirección de correo para un rechazo de allowlist antes de reservar. */
function notificacionV19AuditarBloqueoAllowlistPrueba_(ctx, entrega, motivo) {
  const id = 'EV19:ALLOWLIST:RECHAZO:' + String(entrega.notificacion_id || 'SIN_ID');
  const rows = ctxLeerTablaV18_(ctx, 'Auditoria').filter(row => row.evento_id === id);
  const next = { estado: entrega.estado, motivo_codigo: motivo };
  if (rows.length) {
    const row = rows[0];
    if (rows.length !== 1 || row.accion !== 'BLOQUEO_ALLOWLIST_CORREO_PRUEBA' || row.entidad !== 'NOTIFICACION' ||
        row.entidad_id !== entrega.notificacion_id || row.usuario !== 'SISTEMA_NOTIFICACIONES_V19' ||
        String(row.valor_nuevo || '') !== JSON.stringify(next)) {
      notificacionV19Error_('auditoría contradictoria del bloqueo de correo PRUEBA.');
    }
    return false;
  }
  notificacionV19InsertarFilasLogicas_(ctx, 'Auditoria', [{ evento_id: id, fecha_hora: new Date(),
    usuario: 'SISTEMA_NOTIFICACIONES_V19', entidad: 'NOTIFICACION', entidad_id: entrega.notificacion_id,
    accion: 'BLOQUEO_ALLOWLIST_CORREO_PRUEBA', valor_anterior: JSON.stringify({ estado: entrega.estado }),
    valor_nuevo: JSON.stringify(next), motivo: 'Envío bloqueado antes de reservar: destinatario de prueba no autorizado.' }]);
  return true;
}

function notificacionV19AuditarBloqueoAllowlistPruebaConLock_(ctx, entrega, motivo) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) notificacionV19Error_('no se pudo adquirir lock para auditar rechazo de correo PRUEBA.');
  try {
    ctxInvalidarTablaV18_(ctx, 'Auditoria');
    return notificacionV19AuditarBloqueoAllowlistPrueba_(ctx, entrega, motivo);
  } finally { lock.releaseLock(); }
}

function notificacionV19AuditarRechazosAllowlistPrueba_(ctx, config) {
  if (!config || config.modo === 'PRODUCCION') return 0;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) notificacionV19Error_('no se pudo adquirir lock para auditar rechazos de correo PRUEBA.');
  try {
    ctxInvalidarTablaV18_(ctx, 'Notificaciones'); ctxInvalidarTablaV18_(ctx, 'EventosNotificacion');
    const events = new Map(ctxLeerTablaV18_(ctx, 'EventosNotificacion').map(event => [event.evento_id, event]));
    const candidates = ctxLeerTablaV18_(ctx, 'Notificaciones').filter(row => {
      const event = events.get(row.evento_id);
      return row.modo === 'PRUEBA' && ['PENDIENTE', 'ERROR'].includes(row.estado) &&
        Number(row.intentos || 0) < NOTIFICACION_V19_MAX_INTENTOS && event && event.estado === 'PROCESADO' &&
        ['NEGOCIO', 'ALERTA', 'PRUEBA'].includes(event.origen) && notificacionV19EventoDentroCorte_(event, config.desde) &&
        (event.evento_codigo !== NOTIFICACION_V19_SALIDA_EVENTO_ || notificacionV19SalidaDespachoHabilitado_(ctx)) &&
        !notificacionV19CorreoPruebaEntregaPermitida_(row, config);
    });
    candidates.forEach(row => notificacionV19AuditarBloqueoAllowlistPrueba_(ctx, row,
      config.modo !== 'PRUEBA' ? 'MODO_PRUEBA_INVALIDO' :
        (config.allowlistCorreoPrueba && config.allowlistCorreoPrueba.allowlist_definida
          ? 'DESTINATARIO_NO_AUTORIZADO' : 'ALLOWLIST_AUSENTE_O_INVALIDA')));
    return candidates.length;
  } finally { lock.releaseLock(); }
}

/** Elección pura de una reserva; mantiene exactamente la política 3:1 del worker. */
function notificacionV19ElegirSiguienteEntregaCola_(urgent, ordinary, rachaPrioritaria) {
  const urgentAllowed = Number(rachaPrioritaria || 0) < NOTIFICACION_V19_SALIDA_MAX_RACHA_PRIORITARIA_;
  return urgent.length && (urgentAllowed || !ordinary.length) ? urgent[0] : ordinary[0] || urgent[0] || null;
}

function notificacionV19RevalidarAlertaEvento_(ctx, evento) {
  if (!evento.alerta_id) return { vigente: true };
  const alerta = notificacionV19PorId_(ctx, 'Alertas', 'alerta_id', evento.alerta_id);
  if (!alerta || alerta.estado !== 'ABIERTA') return { vigente: false, motivo: 'La alerta asociada no está ABIERTA.' };
  const plan = alertasV19Evaluar_(ctx, { movimiento_id: alerta.movimiento_id, dryRun: true });
  if (!plan || plan.configuracion_invalida) return { vigente: false, motivo: 'No fue posible validar la condición actual de la alerta.' };
  const decision = (plan.detalle || []).find(d => d.condition_key === alerta.condition_key);
  if (!decision || ['RESOLVER', 'SIN_CAMBIO'].includes(decision.accion_prevista)) return { vigente: false, motivo: 'La condición de la alerta ya no existe.' };
  return { vigente: true, alerta };
}

function notificacionV19ResolverAlertaObsoleta_(ctx, evento) {
  if (!evento.alerta_id) return;
  const alerta = notificacionV19PorId_(ctx, 'Alertas', 'alerta_id', evento.alerta_id);
  if (!alerta || alerta.estado !== 'ABIERTA') return;
  const filas = ctxLeerTablaV18_(ctx, 'Configuracion');
  if (String(filas.find(r => r.clave === 'ALERTAS_V19_ACTIVAS')?.valor || '').trim().toUpperCase() !== 'SI') return;
  try { alertasV19Evaluar_(ctx, { movimiento_id: alerta.movimiento_id, origen_evento: 'ALERTA' }); }
  catch (_) { Logger.log('Notificaciones V1.9: no se pudo reconciliar una alerta obsoleta.'); }
}

function notificacionV19CrearEntregaObjeto_(evento, destinatario, modo, notificacionId) {
  const email = notificacionV19Email_(destinatario);
  const clave = modo === 'PRUEBA'
    ? [evento.evento_id, 'EMAIL', 'PRUEBA', email].join('|')
    : [evento.evento_id, 'EMAIL', email].join('|');
  return {
    notificacion_id: notificacionId || dbNuevoId_(), evento_id: evento.evento_id,
    movimiento_id: evento.movimiento_id || '', evento_codigo: evento.evento_codigo,
    destinatario: email, canal: 'EMAIL', modo, estado: 'PENDIENTE', intentos: 0,
    creado_at: new Date(), procesando_at: '', enviado_at: '',
    clave_deduplicacion: clave, error: ''
  };
}

function notificacionV19ConstruirEmail_(ctx, evento, entrega) {
  if (evento && evento.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_) {
    return notificacionV19ConstruirCorreoSalidaEfectiva_(ctx, evento, entrega);
  }
  const movimiento = evento.movimiento_id ? notificacionV19PorId_(ctx, 'Movimientos', 'movimiento_id', evento.movimiento_id) : null;
  const persona = movimiento && movimiento.persona_id ? notificacionV19PorId_(ctx, 'Personas', 'persona_id', movimiento.persona_id) : null;
  const operacion = evento.operacion_id ? notificacionV19PorId_(ctx, 'Operaciones', 'operacion_id', evento.operacion_id) : null;
  const nombre = notificacionV19Texto_(persona && persona.nombre_completo) || 'Persona';
  const nombreOperacion = notificacionV19Texto_(operacion && operacion.nombre) || evento.operacion_id || 'Operación';
  const datosSalida = evento.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_ ? notificacionV19DatosEvento_(evento) : {};
  const fecha = notificacionV19FechaTexto_(evento.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_
    ? datosSalida.fecha_salida_real : movimiento && movimiento.fecha_efectiva);
  const codigo = notificacionV19Texto_(movimiento && movimiento.codigo);
  const tipo = notificacionV19Texto_(movimiento && movimiento.tipo);
  const descripcion = {
    ALTA_CREADA: 'Nueva alta', BAJA_CREADA: 'Nueva baja',
    INGRESO_CONFIRMADO: 'Incorporación confirmada', INGRESO_NO_REALIZADO: 'Ingreso no realizado',
    CANCELACION_INICIADA: 'Cancelación de ingreso iniciada',
    MOVIMIENTO_CANCELADO: 'Movimiento cancelado',
    FECHA_EFECTIVA_CAMBIADA: 'Cambio de fecha',
    MOVIMIENTO_BLOQUEADO_CRITICO: 'Atención · Movimiento bloqueado',
    ALTA_PROXIMA_ACCESOS_PENDIENTES: 'Alta próxima · accesos pendientes',
    BAJA_PROXIMA_ACCESOS_ACTIVOS: 'Baja próxima · accesos activos',
    TAREA_OBLIGATORIA_VENCIDA: 'Tarea obligatoria vencida',
    SALIDA_EFECTIVA_CONFIRMADA: 'Salida efectiva confirmada · atención prioritaria de IT'
  }[evento.evento_codigo] || 'Actualización de movimiento';
  let subjectFecha = fecha;
  if (evento.evento_codigo === 'FECHA_EFECTIVA_CAMBIADA') {
    const datos = notificacionV19DatosEvento_(evento);
    subjectFecha = notificacionV19FechaTexto_(datos.fecha_anterior) + ' → ' + notificacionV19FechaTexto_(datos.fecha_nueva);
  }
  let subject = [descripcion, nombre, nombreOperacion, subjectFecha].filter(Boolean).join(' · ');
  subject = subject.slice(0, 180);
  const lineas = [descripcion + ': ' + nombre, 'Operación: ' + nombreOperacion];
  if (codigo) lineas.push('Movimiento: ' + codigo);
  if (tipo) lineas.push('Tipo: ' + (tipo === 'ONBOARDING' ? 'Alta' : tipo === 'OFFBOARDING' ? 'Baja' : tipo));
  if (movimiento && movimiento.puesto_id) lineas.push('Puesto: ' + movimiento.puesto_id);
  if (movimiento && movimiento.departamento_id) lineas.push('Departamento: ' + movimiento.departamento_id);
  if (fecha) lineas.push(evento.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_
    ? 'Fecha real de salida confirmada: ' + fecha : 'Fecha efectiva: ' + fecha);
  if (evento.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_) {
    lineas.push('La salida fue confirmada explícitamente. Revise y registre las medidas técnicas de seguridad aplicables.');
    lineas.push('Este aviso no confirma que los accesos hayan sido bloqueados ni que la ejecución técnica esté completa.');
  }
  if (evento.evento_codigo === 'INGRESO_CONFIRMADO') {
    const d = notificacionV19DatosEvento_(evento);
    lineas.push('Fecha programada: ' + notificacionV19FechaTexto_(d.fecha_programada));
    lineas.push('Fecha real: ' + notificacionV19FechaTexto_(d.fecha_real));
    lineas.push('Resultado: incorporación efectiva.');
    if (Number(d.obligatorias_pendientes_count || 0) > 0) {
      lineas.push('Preparación pendiente: ' + Number(d.obligatorias_pendientes_count) + ' tareas obligatorias.');
      lineas.push('Accesos habilitados: ' + Number(d.accesos_habilitados_count || 0) + ' de ' + Number(d.accesos_total_count || 0) + '.');
      lineas.push('Equipo: ' + ({ ASIGNADO: 'asignado', PENDIENTE: 'pendiente', IDENTIFICADOR_PENDIENTE: 'identificador pendiente', INCOMPLETO: 'asignación incompleta', AMBIGUO: 'asignación ambigua', NO_REQUERIDO: 'no requerido' }[d.equipo_estado] || 'pendiente de revisar') + '.');
      lineas.push('El onboarding continuará abierto hasta resolver las tareas pendientes.');
    }
  }
  if (evento.evento_codigo === 'INGRESO_NO_REALIZADO') lineas.push('Resultado: la persona no se presentó. El ingreso queda pendiente de reprogramación o cancelación.');
  if (evento.evento_codigo === 'CANCELACION_INICIADA') {
    const d = notificacionV19DatosEvento_(evento);
    lineas.push('Resultado: decisión administrativa registrada; cancelación en proceso de seguridad.');
    lineas.push('Accesos por resolver: ' + Number(d.accesos_pendientes_count || 0) + '. Activos por resolver: ' + Number(d.activos_pendientes_count || 0) + '.');
  }
  if (evento.evento_codigo === 'MOVIMIENTO_CANCELADO') lineas.push('Resultado: la cancelación se cerró después de resolver accesos y activos aplicables.');
  if (evento.evento_codigo === 'FECHA_EFECTIVA_CAMBIADA') {
    const datos = notificacionV19DatosEvento_(evento);
    lineas.push('Fecha anterior: ' + notificacionV19FechaTexto_(datos.fecha_anterior));
    lineas.push('Fecha nueva: ' + notificacionV19FechaTexto_(datos.fecha_nueva));
  }
  if (evento.evento_codigo === 'MOVIMIENTO_BLOQUEADO_CRITICO') lineas.push('Un movimiento está bloqueado por una tarea crítica pendiente.');
  const datosEvento = notificacionV19DatosEvento_(evento);
  if (evento.evento_codigo === 'ALTA_PROXIMA_ACCESOS_PENDIENTES' && datosEvento.accesos_pendientes_count != null) lineas.push('Quedan ' + Number(datosEvento.accesos_pendientes_count) + ' accesos pendientes.');
  if (evento.evento_codigo === 'BAJA_PROXIMA_ACCESOS_ACTIVOS' && datosEvento.accesos_activos_count != null) lineas.push('Quedan ' + Number(datosEvento.accesos_activos_count) + ' accesos activos.');
  if (entrega && entrega.modo === 'PRUEBA') {
    const res = notificacionV19ResolverDestinatarios_(ctx, evento);
    const fuentes = [...new Set(res.destinatarios.map(d => d.fuente_tipo))];
    subject = '[PRUEBA] ' + subject;
    lineas.unshift('[PRUEBA] Mensaje de validación; los destinatarios reales no recibieron este correo.');
    lineas.push('Destinatarios que se habrían resuelto: ' + res.destinatarios.length);
    if (fuentes.length) lineas.push('Fuentes: ' + fuentes.join(', '));
  }
  lineas.push('', 'Revise el estado del movimiento en la aplicación Onboarding / Offboarding.');
  return { subject, textBody: lineas.join('\n') };
}

function notificacionV19ConstruirCorreoSalidaEfectiva_(ctx, evento, entrega) {
  const datos = notificacionV19DatosEvento_(evento);
  const movimiento = evento.movimiento_id ? notificacionV19PorId_(ctx, 'Movimientos', 'movimiento_id', evento.movimiento_id) : null;
  const persona = movimiento && movimiento.persona_id ? notificacionV19PorId_(ctx, 'Personas', 'persona_id', movimiento.persona_id) : null;
  const operacion = evento.operacion_id ? notificacionV19PorId_(ctx, 'Operaciones', 'operacion_id', evento.operacion_id) : null;
  const nombre = notificacionV19CorreoTextoSeguro_(persona && persona.nombre_completo);
  const codigo = notificacionV19CorreoTextoSeguro_(movimiento && movimiento.codigo);
  const operacionId = notificacionV19CorreoTextoSeguro_(evento.operacion_id);
  const nombreOperacion = notificacionV19CorreoTextoSeguro_(operacion && operacion.nombre) || operacionId;
  const tipo = notificacionV19CorreoTextoSeguro_(movimiento && movimiento.tipo);
  const fechaSalida = notificacionV19CorreoFechaCompleta_(datos.fecha_salida_real, operacion);
  const modo = entrega && entrega.modo === 'PRUEBA' ? 'PRUEBA' : 'PRODUCCION';
  const subjectParts = [modo === 'PRUEBA' ? '[PRUEBA][IT]' : '[IT]', 'Salida confirmada', codigo, nombreOperacion]
    .map(notificacionV19CorreoTextoSeguro_).filter(Boolean);
  const subject = notificacionV19CorreoAsunto_(subjectParts.join(' · '), 160);
  const puesto = notificacionV19CorreoCatalogo_(ctx, 'PUESTO', movimiento && movimiento.puesto_id);
  const departamento = notificacionV19CorreoCatalogo_(ctx, 'DEPARTAMENTO', movimiento && movimiento.departamento_id);
  const momentoTareas = new Date();
  const tareas = notificacionV19CorreoEstadoTareas_(ctx, evento.movimiento_id, operacion, momentoTareas);
  const avisos = [];
  if (!nombre) avisos.push('nombre_colaborador_no_disponible');
  if (!codigo) avisos.push('codigo_movimiento_no_disponible');
  if (!nombreOperacion) avisos.push('operacion_no_disponible');
  if (!fechaSalida) avisos.push('fecha_real_confirmada_no_disponible');
  if (!tareas.disponible) avisos.push('estado_tareas_no_verificable_omitido');
  const plain = [
    'ONBOARDING / OFFBOARDING',
    'SALIDA EFECTIVA CONFIRMADA',
    'ACCIÓN REQUERIDA POR IT',
    'Revise los accesos asociados y registre en la aplicación las medidas técnicas que correspondan. La confirmación laboral no acredita que las cuentas estén desactivadas.',
    modo === 'PRUEBA' ? 'PRUEBA: mensaje de validación dirigido a un destinatario autorizado para pruebas; no se usa la audiencia real de producción.' : '',
    '',
    'INFORMACIÓN DEL MOVIMIENTO',
    nombre ? 'Colaborador: ' + nombre : '',
    codigo ? 'Movimiento: ' + codigo : '',
    nombreOperacion ? 'Operación: ' + nombreOperacion + (operacionId && operacionId !== nombreOperacion ? ' (' + operacionId + ')' : '') : '',
    tipo ? 'Tipo: ' + (tipo === 'OFFBOARDING' ? 'Baja (OFFBOARDING)' : tipo) : '',
    fechaSalida ? 'Fecha real de salida confirmada: ' + fechaSalida : '',
    puesto ? 'Puesto: ' + puesto : '',
    departamento ? 'Departamento: ' + departamento : '',
    tareas.disponible ? 'TAREAS AL CONSULTAR (' + tareas.consultado_en + ')' : '',
    tareas.disponible ? 'Por resolver: ' + tareas.por_resolver : '',
    tareas.disponible ? 'Pendientes: ' + tareas.pendientes + ' · En proceso: ' + tareas.en_proceso + ' · Bloqueadas: ' + tareas.bloqueadas : '',
    tareas.disponible ? 'Completadas: ' + tareas.completadas : '',
    tareas.disponible && tareas.it.length ? 'TAREAS IT POR RESOLVER' : '',
    ...(tareas.disponible ? tareas.it.map(task => '- ' + task.codigo + (task.descripcion ? ' · ' + task.descripcion : '') + ' [' + task.estado_etiqueta + ']') : []),
    '',
    tareas.disponible ? 'El estado de tareas corresponde a la consulta indicada y puede cambiar posteriormente.' : ''
  ].filter(line => line !== '');
  const e = notificacionV19CorreoEscaparHtml_;
  const rows = [
    ['Colaborador', nombre], ['Código del movimiento', codigo], ['Operación', nombreOperacion],
    ['Tipo', tipo === 'OFFBOARDING' ? 'Baja (OFFBOARDING)' : tipo], ['Fecha real confirmada', fechaSalida],
    ['Puesto', puesto], ['Departamento', departamento]
  ].filter(row => row[1]).map(row => '<tr><th style="width:35%;padding:9px 10px;text-align:left;color:#475569;border-bottom:1px solid #e2e8f0;font-weight:600;vertical-align:top;word-break:break-word">' + e(row[0]) +
    '</th><td style="width:65%;padding:9px 10px;color:#0f172a;border-bottom:1px solid #e2e8f0;vertical-align:top;word-break:break-word;overflow-wrap:anywhere">' + e(row[1]) + '</td></tr>').join('');
  const taskHtml = tareas.disponible ? '<section style="margin-top:22px;padding:16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px">' +
    '<h2 style="margin:0 0 8px;font-size:16px;color:#0f172a">Tareas al consultar</h2>' +
    '<p style="margin:0 0 4px;color:#334155">Consulta: ' + e(tareas.consultado_en) + '.</p>' +
    '<p style="margin:0 0 10px;color:#334155">Por resolver: <strong>' + tareas.por_resolver + '</strong> · Pendientes: ' + tareas.pendientes +
    ' · En proceso: ' + tareas.en_proceso + ' · Bloqueadas: ' + tareas.bloqueadas + ' · Completadas: ' + tareas.completadas + '.</p>' +
    (tareas.it.length ? '<p style="margin:10px 0 6px;font-weight:600;color:#0f172a">Tareas IT por resolver</p><ul style="margin:0;padding-left:20px;color:#334155;overflow-wrap:anywhere;word-break:break-word">' +
      tareas.it.map(task => '<li style="margin:5px 0"><strong>' + e(task.codigo) + '</strong>' + (task.descripcion ? ' · ' + e(task.descripcion) : '') +
        ' <span>(' + e(task.estado_etiqueta) + ')</span></li>').join('') + '</ul>' : '') +
    '<p style="margin:10px 0 0;color:#64748b;font-size:12px">Este estado puede cambiar después de la consulta.</p></section>' : '';
  const htmlBody = '<!doctype html><html lang="es"><body style="margin:0;padding:16px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a">' +
    '<div style="max-width:680px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden">' +
    '<div style="padding:20px 22px;background:#0f2747;color:#ffffff"><div style="font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#cbd5e1">Onboarding / Offboarding</div>' +
    '<h1 style="margin:8px 0 0;font-size:22px;line-height:1.3">Salida efectiva confirmada</h1>' + (modo === 'PRUEBA' ? '<span style="display:inline-block;margin-top:10px;padding:4px 8px;border-radius:12px;background:#fef3c7;color:#854d0e;font-size:12px;font-weight:700">PRUEBA</span>' : '') +
    '</div><main style="padding:20px 22px;min-width:0"><section style="margin:0 0 18px;padding:15px;border-left:4px solid #b45309;background:#fffbeb;border-radius:4px;overflow-wrap:anywhere;word-break:break-word">' +
    '<h2 style="margin:0 0 6px;font-size:16px;color:#78350f">Acción requerida por IT</h2>' +
    '<p style="margin:0;color:#422006"><strong>Revise los accesos asociados y registre en la aplicación las medidas técnicas que correspondan. La confirmación laboral no acredita que las cuentas estén desactivadas.</strong></p></section>' +
    (modo === 'PRUEBA' ? '<p style="margin:0 0 16px;color:#854d0e;font-size:13px">PRUEBA: destinatario autorizado para validación; no se utiliza la audiencia real de producción.</p>' : '') +
    '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;table-layout:fixed;border-collapse:collapse;font-size:14px"><tbody>' + rows + '</tbody></table>' + taskHtml +
    '</main>' +
    '</div></body></html>';
  return { subject, textBody: plain.join('\n'), htmlBody, contentMeta: {
    campos_incluidos: ['codigo', 'operacion', 'tipo', 'fecha_salida_real_confirmada'].concat(nombre ? ['nombre_colaborador'] : [])
      .concat(puesto ? ['puesto'] : []).concat(departamento ? ['departamento'] : []).concat(tareas.disponible ? ['estado_tareas_consultado_en_generacion'] : []),
    tareas_disponibles: tareas.disponible, tareas_consultado_en: tareas.consultado_en || '', avisos
  } };
}

function notificacionV19CorreoTextoSeguro_(value) {
  return String(value == null ? '' : value).replace(/[\r\n\t\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function notificacionV19CorreoAsunto_(value, maxLength) {
  const clean = notificacionV19CorreoTextoSeguro_(value);
  return clean.length <= maxLength ? clean : clean.slice(0, maxLength).replace(/[\s·]+$/g, '');
}

function notificacionV19CorreoEscaparHtml_(value) {
  return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function notificacionV19CorreoCatalogo_(ctx, tipo, codigo) {
  const key = notificacionV19CorreoTextoSeguro_(codigo);
  if (!key) return '';
  try {
    const matches = ctxLeerTablaV18_(ctx, 'Catalogos').filter(row => row.tipo === tipo && String(row.codigo || '') === key);
    return matches.length === 1 ? notificacionV19CorreoTextoSeguro_(matches[0].nombre) : '';
  } catch (_) { return ''; }
}

function notificacionV19CorreoFechaCompleta_(value, operacion) {
  let iso = '';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    if (!notificacionV19FechaISOValida_(value)) return '';
    iso = value;
  }
  else if (value instanceof Date && !isNaN(value.getTime())) {
    try {
      const zone = operacion && operacion.zona_horaria || Session.getScriptTimeZone();
      iso = Utilities.formatDate(value, zone, 'yyyy-MM-dd');
    } catch (_) { iso = value.toISOString().slice(0, 10); }
  } else if (value) {
    const parsed = new Date(value);
    if (!isNaN(parsed.getTime())) {
      try { iso = Utilities.formatDate(parsed, operacion && operacion.zona_horaria || Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
      catch (_) { iso = parsed.toISOString().slice(0, 10); }
    }
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m || !notificacionV19FechaISOValida_(iso)) return '';
  const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  return Number(m[3]) + ' de ' + months[Number(m[2]) - 1] + ' de ' + m[1];
}

function notificacionV19CorreoFechaHoraZona_(date, operacion) {
  const zones = [operacion && operacion.zona_horaria, Session.getScriptTimeZone()].filter((value, index, list) => value && list.indexOf(value) === index);
  const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  for (const zone of zones) {
    try {
      const formatted = Utilities.formatDate(date, zone, 'yyyy-MM-dd HH:mm');
      const match = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})(?::\d{2})?$/.exec(formatted);
      if (match) return Number(match[3]) + ' de ' + months[Number(match[2]) - 1] + ' de ' + match[1] + ', ' + match[4] + ' (' + zone + ')';
    } catch (_) { /* probar la zona horaria de respaldo */ }
  }
  return date.toISOString();
}

function notificacionV19CorreoEstadoTareas_(ctx, movimientoId, operacion, consultado) {
  const validStates = ['PENDIENTE', 'EN_PROCESO', 'BLOQUEADA', 'COMPLETADA', 'NO_APLICA'];
  try {
    const rows = ctxLeerTablaV18_(ctx, 'Tareas').filter(task => String(task.movimiento_id || '') === String(movimientoId || ''));
    const ids = new Set();
    for (const task of rows) {
      const id = String(task.tarea_id || '');
      if (!id || ids.has(id) || !validStates.includes(String(task.estado || ''))) return { disponible: false, it: [] };
      ids.add(id);
    }
    const pendientes = rows.filter(task => task.estado === 'PENDIENTE').length;
    const enProceso = rows.filter(task => task.estado === 'EN_PROCESO').length;
    const bloqueadas = rows.filter(task => task.estado === 'BLOQUEADA').length;
    const completadas = rows.filter(task => task.estado === 'COMPLETADA').length;
    const noAplica = rows.filter(task => task.estado === 'NO_APLICA').length;
    const it = rows.filter(task => task.responsable_rol === 'IT' && ['PENDIENTE', 'EN_PROCESO', 'BLOQUEADA'].includes(task.estado))
      .slice(0, 8).map(task => ({ codigo: notificacionV19CorreoTextoSeguro_(task.codigo_catalogo || task.tarea_id),
        descripcion: notificacionV19CorreoTextoSeguro_(task.descripcion).slice(0, 140), estado_etiqueta: task.estado === 'BLOQUEADA' ? 'bloqueada' :
          task.estado === 'EN_PROCESO' ? 'en proceso' : 'pendiente' }));
    return { disponible: true, total: rows.length, pendientes, en_proceso: enProceso, bloqueadas,
      completadas, no_aplica: noAplica, por_resolver: pendientes + enProceso + bloqueadas,
      it, consultado_en: notificacionV19CorreoFechaHoraZona_(consultado, operacion) };
  } catch (_) { return { disponible: false, it: [] }; }
}

function notificacionV19DatosEvento_(evento) {
  try { return typeof evento.datos_json === 'string' ? JSON.parse(evento.datos_json || '{}') : evento.datos_json || {}; }
  catch (_) { return {}; }
}

function notificacionV19FechaTexto_(valor) {
  if (!valor) return '';
  if (valor instanceof Date && !isNaN(valor.getTime())) return Utilities.formatDate(valor, Session.getScriptTimeZone(), 'd MMM');
  const texto = String(valor).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  return m ? Number(m[3]) + ' ' + ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][Number(m[2]) - 1] : texto;
}

function notificacionV19FechaISOValida_(valor) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(notificacionV19Texto_(valor));
  if (!m) return false;
  const fecha = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return fecha.getUTCFullYear() === Number(m[1]) && fecha.getUTCMonth() === Number(m[2]) - 1 && fecha.getUTCDate() === Number(m[3]);
}

function notificacionV19EnviarEmail_(entrega, contenido, ctx) {
  if (!entrega || entrega.canal !== 'EMAIL' || !notificacionV19Email_(entrega.destinatario)) throw new Error('Destino de correo inválido.');
  if (entrega.modo === 'PRUEBA') {
    let currentConfig;
    try { currentConfig = notificacionV19Config_(ctx || ctxCrearV18_()); }
    catch (_) { throw notificacionV19FalloAllowlist_("No se pudo validar la autorización del correo de prueba."); }
    if (!notificacionV19CorreoPruebaEntregaPermitida_(entrega, currentConfig)) {
      throw notificacionV19FalloAllowlist_('El destinatario de prueba no está autorizado.');
    }
  }
  const message = { to: entrega.destinatario, subject: contenido.subject, body: contenido.textBody };
  if (contenido.htmlBody) message.htmlBody = contenido.htmlBody;
  MailApp.sendEmail(message);
}

function notificacionV19FalloAllowlist_(message) {
  const error = new Error(message);
  error.notificacionV19KnownFailure = true;
  return error;
}

function notificacionV19ResolverEnviosAntiguos_(ctx, ahora) {
  const tiempo = ahora instanceof Date ? ahora : new Date(ahora || Date.now());
  const bloqueos = [];
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return { resueltos: 0, lock_no_disponible: true };
  try {
    ctxInvalidarTablaV18_(ctx, 'Notificaciones');
    ctxLeerTablaV18_(ctx, 'Notificaciones').forEach(n => {
      if (n.estado !== 'ENVIANDO' || !n.procesando_at) return;
      const inicio = n.procesando_at instanceof Date ? n.procesando_at : new Date(n.procesando_at);
      if (isNaN(inicio.getTime()) || tiempo.getTime() - inicio.getTime() < NOTIFICACION_V19_UMBRAL_INCIERTA_MS) return;
      bloqueos.push(n.notificacion_id);
    });
    bloqueos.forEach(id => notificacionV19ActualizarFila_(ctx, 'Notificaciones', 'notificacion_id', id, { estado: 'INCIERTA', error: 'No se pudo confirmar el resultado del intento anterior.' }));
    return { resueltos: bloqueos.length };
  } finally { lock.releaseLock(); }
}

function procesarNotificacionesPendientesV19_(opciones) {
  const opts = opciones || {};
  const ctx = opts.ctx || ctxCrearV18_();
  const config = notificacionV19Config_(ctx);
  if (!config.activas) return { disabled: true, enviados: 0, error: '', reservadas: 0, reservas_prioritarias: 0,
    reservas_ordinarias: 0, intentos_transporte: 0, transportes_retorno_correcto: 0, inciertas: 0, bloqueos_lock: 0 };
  if (config.problemas.length) {
    if (config.modo !== 'PRODUCCION') {
      notificacionV19AuditarRechazosAllowlistPrueba_(ctx, config);
    }
    return { disabled: false, configuracion_invalida: true, enviados: 0, problemas: config.problemas, reservadas: 0,
      reservas_prioritarias: 0, reservas_ordinarias: 0, intentos_transporte: 0, transportes_retorno_correcto: 0, inciertas: 0, bloqueos_lock: 0 };
  }
  const limiteSolicitado = Number(opts.limite || NOTIFICACION_V19_MAX_LOTE);
  const limite = Math.max(1, Math.min(NOTIFICACION_V19_MAX_LOTE, isFinite(limiteSolicitado) ? Math.floor(limiteSolicitado) : NOTIFICACION_V19_MAX_LOTE));
  const permitirPruebas = opts.permitir_pruebas !== false && config.modo === 'PRUEBA';
  const recuperar = notificacionV19ResolverEnviosAntiguos_(ctx, new Date());
  let enviados = 0, errores = 0, descartadas = 0, inciertas = 0, reservadas = 0, reservasOrdinarias = 0;
  let bloqueosLock = recuperar.lock_no_disponible ? 1 : 0;
  let intentosTransporte = 0, transportesRetornoCorrecto = 0, finalizacionesNoConfirmadas = 0, salidasPrioritarias = 0;
  let rachaPrioritaria = 0;
  const enviar = typeof opts.enviarEmail === 'function' ? opts.enviarEmail : notificacionV19EnviarEmail_;
  for (let i = 0; i < limite; i++) {
    const reserva = notificacionV19ReservarEntrega_(ctx, new Date(), config.modo, permitirPruebas, rachaPrioritaria);
    if (reserva && reserva.lock_no_disponible) { bloqueosLock++; break; }
    if (!reserva) break;
    reservadas++;
    if (reserva.prioridad_salida_efectiva) { rachaPrioritaria++; salidasPrioritarias++; }
    else { reservasOrdinarias++; rachaPrioritaria = 0; }
    let contenido;
    try {
      const evento = notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', reserva.evento_id);
      if (!evento) throw new Error('Evento asociado inexistente.');
      const elegibleOrigen = ['NEGOCIO', 'ALERTA'].includes(evento.origen) || (permitirPruebas && evento.origen === 'PRUEBA');
      if (!elegibleOrigen || !notificacionV19EventoDentroCorte_(evento, config.desde)) {
        if (evento.alerta_id) notificacionV19DescartarEntregasAlerta_(ctx, evento, 'Evento no elegible al llegar al worker.', reserva);
        else notificacionV19FinalizarEntrega_(ctx, reserva, 'DESCARTADA', 'Evento anterior al corte o de origen no elegible.', new Date());
        descartadas++;
        continue;
      }
      const vigencia = notificacionV19RevalidarAlertaEvento_(ctx, evento);
      if (!vigencia.vigente) {
        notificacionV19ResolverAlertaObsoleta_(ctx, evento);
        notificacionV19DescartarEntregasAlerta_(ctx, evento, vigencia.motivo, reserva);
        descartadas++;
        continue;
      }
      contenido = notificacionV19ConstruirEmail_(ctx, evento, reserva);
    } catch (error) {
      const resultado = notificacionV19FinalizarFallo_(ctx, reserva, error, new Date(), true);
      if (resultado === 'DESCARTADA') descartadas++;
      else if (resultado === 'ERROR') errores++;
      continue;
    }
    try {
      const latestConfig = notificacionV19Config_(ctx);
      if (reserva.modo === 'PRUEBA' && !notificacionV19CorreoPruebaEntregaPermitida_(reserva, latestConfig)) {
        try {
          notificacionV19AuditarBloqueoAllowlistPruebaConLock_(ctx, reserva,
            latestConfig.allowlistCorreoPrueba && latestConfig.allowlistCorreoPrueba.allowlist_definida
              ? 'REVALIDACION_DESTINATARIO_NO_AUTORIZADO' : 'REVALIDACION_ALLOWLIST_AUSENTE_O_INVALIDA');
        } catch (_) {
          throw notificacionV19FalloAllowlist_('No se pudo auditar el bloqueo del correo PRUEBA; transporte cancelado.');
        }
        throw notificacionV19FalloAllowlist_('El envío de prueba fue bloqueado por la allowlist antes del transporte.');
      }
      intentosTransporte++;
      enviar(reserva, contenido, ctx);
      transportesRetornoCorrecto++;
    } catch (error) {
      const conocido = notificacionV19EsFalloConocido_(error);
      const resultado = conocido
        ? notificacionV19FinalizarFallo_(ctx, reserva, error, new Date(), true)
        : notificacionV19FinalizarEntrega_(ctx, reserva, 'INCIERTA', notificacionV19SanitizarError_(error), new Date()) ? 'INCIERTA' : '';
      if (!resultado) finalizacionesNoConfirmadas++;
      if (resultado === 'INCIERTA') inciertas++;
      if (resultado === 'DESCARTADA') descartadas++;
      else if (resultado === 'ERROR') errores++;
      continue;
    }
    // Sheets y MailApp no comparten transacción: si MailApp retornó pero la
    // confirmación no se pudo persistir, queda ENVIANDO y luego INCIERTA.
    // Esto evita reenvío automático, pero no ofrece exactly-once.
    try {
      const confirmado = notificacionV19FinalizarEntrega_(ctx, reserva, 'ENVIADA', '', new Date());
      if (confirmado) enviados++;
      else finalizacionesNoConfirmadas++;
    } catch (_) {
      // Conserva ENVIANDO para recuperación segura como INCIERTA.
      finalizacionesNoConfirmadas++;
    }
  }
  return { disabled: false, limite, enviados, errores, descartadas, inciertas, reservadas,
    reservas_prioritarias: salidasPrioritarias, reservas_ordinarias: reservasOrdinarias,
    intentos_transporte: intentosTransporte, transportes_retorno_correcto: transportesRetornoCorrecto,
    finalizaciones_no_confirmadas: finalizacionesNoConfirmadas,
    salidas_prioritarias: salidasPrioritarias, enviando_antiguas_resueltas: recuperar.resueltos || 0,
    bloqueos_lock: bloqueosLock };
}

function notificacionV19ReservarEntrega_(ctx, ahora, modo, permitirPruebas, rachaPrioritaria) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return { lock_no_disponible: true };
  try {
    ctxInvalidarTablaV18_(ctx, 'Notificaciones');
    const filas = ctxLeerTablaV18_(ctx, 'Notificaciones');
    const eventos = new Map(ctxLeerTablaV18_(ctx, 'EventosNotificacion').map(e => [e.evento_id, e]));
    const config = notificacionV19Config_(ctx);
    const baseCandidates = filas.filter(n => notificacionV19EntregaBaseCandidataReserva_(ctx, n, eventos.get(n.evento_id), config, permitirPruebas));
    const rejected = config.modo === 'PRUEBA'
      ? baseCandidates.filter(n => !notificacionV19CorreoPruebaEntregaPermitida_(n, config)) : [];
    rejected.forEach(row => notificacionV19AuditarBloqueoAllowlistPrueba_(ctx, row,
      config.allowlistCorreoPrueba && config.allowlistCorreoPrueba.allowlist_definida ? 'DESTINATARIO_NO_AUTORIZADO' : 'ALLOWLIST_AUSENTE_O_INVALIDA'));
    const elegibles = baseCandidates.filter(n => notificacionV19EntregaEsCandidataReserva_(ctx, n,
      eventos.get(n.evento_id), config, permitirPruebas));
    const urgent = elegibles.filter(row => eventos.get(row.evento_id).evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_);
    const ordinary = elegibles.filter(row => eventos.get(row.evento_id).evento_codigo !== NOTIFICACION_V19_SALIDA_EVENTO_);
    const elegible = notificacionV19ElegirSiguienteEntregaCola_(urgent, ordinary, rachaPrioritaria);
    if (!elegible) return null;
    const priority = eventos.get(elegible.evento_id).evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_;
    const cambios = { estado: 'ENVIANDO', intentos: Number(elegible.intentos || 0) + 1, procesando_at: ahora, error: '' };
    notificacionV19ActualizarFila_(ctx, 'Notificaciones', 'notificacion_id', elegible.notificacion_id, cambios);
    return { ...elegible, ...cambios, prioridad_salida_efectiva: priority };
  } finally { lock.releaseLock(); }
}

function notificacionV19FinalizarEntrega_(ctx, reserva, estado, error, ahora) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return false;
  try {
    ctxInvalidarTablaV18_(ctx, 'Notificaciones');
    const actual = notificacionV19PorId_(ctx, 'Notificaciones', 'notificacion_id', reserva.notificacion_id);
    if (!actual || actual.estado !== 'ENVIANDO' || Number(actual.intentos) !== Number(reserva.intentos)) return false;
    const cambios = { estado, error: error || '' };
    if (estado === 'ENVIADA') cambios.enviado_at = ahora;
    return notificacionV19ActualizarFila_(ctx, 'Notificaciones', 'notificacion_id', actual.notificacion_id, cambios);
  } finally { lock.releaseLock(); }
}

function notificacionV19DescartarEntregasAlerta_(ctx, evento, motivo, reservaActual) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return false;
  try {
    ctxInvalidarTablaV18_(ctx, 'Notificaciones');
    ctxInvalidarTablaV18_(ctx, 'EventosNotificacion');
    const entregas = ctxLeerTablaV18_(ctx, 'Notificaciones').filter(n => n.evento_id === evento.evento_id);
    entregas.forEach(n => {
      const propia = reservaActual && n.notificacion_id === reservaActual.notificacion_id && n.estado === 'ENVIANDO' && Number(n.intentos) === Number(reservaActual.intentos);
      if (propia || ['PENDIENTE', 'ERROR'].includes(n.estado)) {
        notificacionV19ActualizarFila_(ctx, 'Notificaciones', 'notificacion_id', n.notificacion_id, { estado: 'DESCARTADA', error: notificacionV19SanitizarError_(motivo) });
      }
    });
    const actual = notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', evento.evento_id);
    if (actual && actual.estado !== 'DESCARTADO') notificacionV19ActualizarFila_(ctx, 'EventosNotificacion', 'evento_id', evento.evento_id, { estado: 'DESCARTADO', ultimo_error: notificacionV19SanitizarError_(motivo) });
    return true;
  } finally { lock.releaseLock(); }
}

function notificacionV19FinalizarFallo_(ctx, reserva, error, ahora, falloConocido) {
  if (!falloConocido) {
    return notificacionV19FinalizarEntrega_(ctx, reserva, 'INCIERTA', notificacionV19SanitizarError_(error), ahora) ? 'INCIERTA' : '';
  }
  const agotados = Number(reserva.intentos) >= NOTIFICACION_V19_MAX_INTENTOS;
  const estado = agotados ? 'DESCARTADA' : 'ERROR';
  const actualizado = notificacionV19FinalizarEntrega_(ctx, reserva, estado, notificacionV19SanitizarError_(error), ahora);
  return actualizado ? estado : '';
}

function notificacionV19EsFalloConocido_(error) {
  if (error && error.notificacionV19KnownFailure === true) return true;
  const mensaje = String(error && error.message || error || '').toLowerCase();
  return /invalid email|quota|too many times|service invoked too many|address rejected/.test(mensaje);
}

/** Punto manual visible en el editor; el worker interno sigue protegido por el feature flag. */
function procesarNotificacionesManualV19() {
  const ctx = ctxCrearV18_();
  const config = notificacionV19Config_(ctx);
  return procesarNotificacionesPendientesV19_({ ctx, permitir_pruebas: config.modo === 'PRUEBA' });
}

function diagnosticarNotificacionesManualV19() {
  const resultado = diagnosticarNotificacionesV19_(ctxCrearV18_());
  Logger.log(JSON.stringify(resultado, null, 2));
  return resultado;
}

/** Crea solo un evento sintético en modo PRUEBA; nunca acepta una dirección como argumento ni envía. */
function probarNotificacionV19() {
  return notificacionV19CrearPruebaManual_(ctxCrearV18_());
}

function notificacionV19CrearPruebaManual_(ctx) {
  const config = notificacionV19Config_(ctx);
  if (config.modo !== 'PRUEBA' || !config.emailPrueba || config.problemas.length) notificacionV19Error_('la prueba manual requiere MODO=PRUEBA y EMAIL_PRUEBA válido.');
  if (!config.activas) notificacionV19Error_('la prueba manual requiere NOTIFICACIONES_V19_ACTIVAS=SI.');
  const operacion = ctxLeerTablaV18_(ctx, 'Operaciones').find(o => o.activa === true);
  if (!operacion) notificacionV19Error_('no hay operación activa para el evento sintético.');
  const token = dbNuevoId_();
  const creado = notificacionV19CrearEvento_(ctx, {
    evento_codigo: 'ALTA_CREADA', movimiento_id: 'PRUEBA-V19-' + token,
    operacion_id: operacion.operacion_id, datos_json: {},
    dedupe_key: 'PRUEBA_MANUAL:' + token
  });
  const materializado = notificacionV19MaterializarEvento_(ctx, creado.evento, { omitirCorte: true, permitir_prueba_manual: true });
  return { evento_id: creado.evento.evento_id, entregas_creadas: materializado.creadas || 0, modo: 'PRUEBA' };
}

const NOTIFICACION_V19_TRIGGER_CICLO = 'procesarCicloNotificacionesV19';
const NOTIFICACION_V19_TRIGGER_DIARIO = 'mantenimientoDiarioV19';
const NOTIFICACION_V19_TZ_TRIGGER = 'America/El_Salvador';

function procesarCicloNotificacionesV19(opciones) {
  const inicio = new Date();
  const correlacion = notificacionV19IdCiclo_();
  let resultado;
  try {
    resultado = procesarCicloNotificacionesV19Interno_(opciones);
    const resumen = notificacionV19ResumenCiclo_(resultado, opciones, correlacion, inicio, new Date(), 'COMPLETADO');
    resultado.resumen_ciclo = resumen;
    if (typeof Logger !== 'undefined' && Logger.log) Logger.log(JSON.stringify(resumen));
    return resultado;
  } catch (error) {
    const fallo = { disabled: false, error: notificacionV19SanitizarError_(error) };
    const resumen = notificacionV19ResumenCiclo_(fallo, opciones, correlacion, inicio, new Date(), 'ERROR_CRITICO');
    if (typeof Logger !== 'undefined' && Logger.log) Logger.log(JSON.stringify(resumen));
    throw error;
  }
}

function notificacionV19IdCiclo_() {
  try {
    if (typeof Utilities !== 'undefined' && Utilities.getUuid) return 'CICLO-V19:' + Utilities.getUuid();
  } catch (_) {}
  return 'CICLO-V19:' + Date.now().toString(36) + ':' + Math.random().toString(36).slice(2, 10);
}

function notificacionV19ResumenCiclo_(resultado, opciones, correlacion, inicio, fin, estado) {
  const result = resultado || {};
  const internal = result.observabilidad || {};
  const config = internal.configuracion || (opciones && opciones.ctx ? notificacionV19Config_(opciones.ctx) : null);
  const worker = result.entregas || {};
  const final = result.error ? 'ERROR_CRITICO' : result.configuracion_invalida ? 'CONFIGURACION_INVALIDA' :
    result.disabled || result.motor_desactivado ? 'DESACTIVADO' :
      (Number(result.errores || 0) + Number(worker.errores || 0) + Number(worker.inciertas || 0) + Number(worker.bloqueos_lock || 0) > 0 ? 'COMPLETADO_CON_ERRORES' :
        (Number(result.eventos_seleccionados || 0) === 0 && Number(worker.reservadas || 0) === 0 ? 'SIN_TRABAJO' : estado));
  return {
    tipo: 'RESUMEN_CICLO_NOTIFICACIONES_V19', correlacion_id: correlacion,
    inicio_utc: inicio.toISOString(), fin_utc: fin.toISOString(), duracion_ms: Math.max(0, fin.getTime() - inicio.getTime()),
    modo: config ? config.modo : '', flag_activo: config ? config.activas : null,
    resultado_final: final,
    eventos: {
      examinados: Number(internal.eventos_examinados || 0), candidatos: Number(internal.eventos_candidatos || 0),
      seleccionados: Number(result.eventos_seleccionados || 0), seleccionados_prioritarios: Number(internal.seleccionados_prioritarios || 0),
      seleccionados_ordinarios: Number(internal.seleccionados_ordinarios || 0), intentos_materializacion: Number(internal.intentos_materializacion || 0),
      materializados: Number(result.materializados || 0), llamadas_materializador_exitosas: Number(result.materializados || 0),
      materializaciones_nuevas: Number(internal.materializaciones_nuevas || 0),
      ya_materializados: Number(internal.ya_materializados || 0), entregas_creadas: Number(internal.entregas_creadas || 0),
      descartados: Number(result.descartados || 0), errores: Number(result.errores || 0),
      sin_destinatarios: Number(result.sin_destinatarios || 0), verificacion_fisica_posterior: false,
      omitidos: internal.omitidos || {}, muestras: internal.muestras || {}
    },
    entregas: {
      reservadas: Number(worker.reservadas || 0), prioritarias: Number(worker.reservas_prioritarias || worker.salidas_prioritarias || 0),
      ordinarias: Number(worker.reservas_ordinarias || 0), intentos_transporte: Number(worker.intentos_transporte || 0),
      transporte_retorno_correcto: Number(worker.transportes_retorno_correcto || 0), enviadas: Number(worker.enviados || 0),
      errores: Number(worker.errores || 0), inciertas: Number(worker.inciertas || 0), descartadas: Number(worker.descartadas || 0),
      finalizaciones_no_confirmadas: Number(worker.finalizaciones_no_confirmadas || 0),
      enviando_antiguas_resueltas: Number(worker.enviando_antiguas_resueltas || 0), bloqueos_lock: Number(worker.bloqueos_lock || 0),
      recepcion_confirmada: false
    },
    errores_relevantes: (result.problemas || []).slice(0, 3), error_critico: result.error || ''
  };
}

function procesarCicloNotificacionesV19Interno_(opciones) {
  const ctx = opciones && opciones.ctx || ctxCrearV18_();
  const config = notificacionV19Config_(ctx);
  const observabilidadInicial = { configuracion: { modo: config.modo, activas: config.activas } };
  if (!config.activas) return { disabled: true, eventos: 0, entregas: { enviados: 0 }, observabilidad: observabilidadInicial };
  if (config.problemas.length) return { disabled: false, configuracion_invalida: true, problemas: config.problemas, eventos: 0, entregas: { enviados: 0 }, observabilidad: observabilidadInicial };
  if (!notificacionV19FechaDesde_(config.desde)) return { disabled: false, configuracion_invalida: true, problemas: ['NOTIFICACIONES_V19_DESDE debe contener fecha/hora de corte.'], eventos: 0, entregas: { enviados: 0 }, observabilidad: observabilidadInicial };
  const todosEventos = ctxLeerTablaV18_(ctx, 'EventosNotificacion');
  const pendientesCandidatos = todosEventos.filter(e => notificacionV19EventoCandidatoMaterializacion_(ctx, e, config));
  const pendientes = notificacionV19OrdenarEventosCola_(pendientesCandidatos, NOTIFICACION_V19_MAX_LOTE);
  const omitidos = { no_pendientes: 0, origen_no_elegible: 0, fuera_de_corte: 0, barrera_salida_cerrada: 0, fuera_de_lote: Math.max(0, pendientesCandidatos.length - pendientes.length) };
  todosEventos.forEach(evento => {
    if (evento.estado !== 'PENDIENTE') { omitidos.no_pendientes++; return; }
    if (!['NEGOCIO', 'ALERTA'].includes(evento.origen)) { omitidos.origen_no_elegible++; return; }
    if (!notificacionV19EventoDentroCorte_(evento, config.desde)) { omitidos.fuera_de_corte++; return; }
    if (evento.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_ && !notificacionV19SalidaDespachoHabilitado_(ctx)) omitidos.barrera_salida_cerrada++;
  });
  const resumen = { disabled: false, eventos_seleccionados: pendientes.length, materializados: 0, descartados: 0, errores: 0, sin_destinatarios: 0, entregas: null, problemas: [],
    observabilidad: { ...observabilidadInicial, eventos_examinados: todosEventos.length, eventos_candidatos: pendientesCandidatos.length,
      seleccionados_prioritarios: pendientes.filter(e => e.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_).length,
      seleccionados_ordinarios: pendientes.filter(e => e.evento_codigo !== NOTIFICACION_V19_SALIDA_EVENTO_).length,
      intentos_materializacion: pendientes.length, materializaciones_nuevas: 0, ya_materializados: 0, entregas_creadas: 0,
      omitidos, muestras: { materializados: [], descartados: [], errores: [] } } };
  pendientes.forEach(e => {
    try {
      const r = notificacionV19MaterializarEvento_(ctx, e.evento_id);
      if (r.ok) {
        resumen.materializados++;
        if (r.ya_materializado) resumen.observabilidad.ya_materializados++;
        else resumen.observabilidad.materializaciones_nuevas++;
        resumen.observabilidad.entregas_creadas += Number(r.creadas || 0);
        if (r.destinatarios_resueltos === 0) resumen.sin_destinatarios++;
        if (r.ok && resumen.observabilidad.muestras.materializados.length < 3) resumen.observabilidad.muestras.materializados.push(e.evento_id);
        (r.diagnosticos || []).forEach(d => resumen.problemas.push({ evento_id: e.evento_id, tipo: d.tipo }));
      } else if (r.descartado) {
        resumen.descartados++;
        if (resumen.observabilidad.muestras.descartados.length < 3) resumen.observabilidad.muestras.descartados.push({ evento_id: e.evento_id, motivo: r.error || 'descartado' });
      } else {
        resumen.errores++;
        if (resumen.observabilidad.muestras.errores.length < 3) resumen.observabilidad.muestras.errores.push({ evento_id: e.evento_id, motivo: r.error || 'error_materializacion' });
      }
    } catch (error) {
      resumen.errores++;
      if (resumen.observabilidad.muestras.errores.length < 3) resumen.observabilidad.muestras.errores.push({ evento_id: e.evento_id, motivo: notificacionV19SanitizarError_(error) });
    }
  });
  resumen.entregas = procesarNotificacionesPendientesV19_({ ctx, limite: NOTIFICACION_V19_MAX_LOTE, permitir_pruebas: false });
  return resumen;
}

/** Materializa eventos recientes elegibles en modo PRUEBA, sin ejecutar el worker. */
function materializarEventosPendientesManualV19(opciones) {
  const ctx = opciones && opciones.ctx || ctxCrearV18_();
  const config = notificacionV19Config_(ctx);
  if (!config.activas) throw new Error('Active NOTIFICACIONES_V19_ACTIVAS=SI deliberadamente para esta prueba.');
  if (config.modo !== 'PRUEBA' || config.problemas.length) throw new Error('La materialización manual requiere configuración válida en modo PRUEBA.');
  if (!config.emailPrueba || !notificacionV19Email_(config.emailPrueba)) throw new Error('Configure NOTIFICACIONES_V19_EMAIL_PRUEBA con un email válido.');
  const corte = notificacionV19FechaDesde_(config.desde);
  if (!corte) throw new Error('Configure NOTIFICACIONES_V19_DESDE antes de materializar.');
  const pendientesCandidatos = ctxLeerTablaV18_(ctx, 'EventosNotificacion')
    .filter(e => notificacionV19EventoCandidatoMaterializacion_(ctx, e, config));
  const pendientes = notificacionV19OrdenarEventosCola_(pendientesCandidatos, NOTIFICACION_V19_MAX_LOTE);
  const resultado = { modo: 'PRUEBA', eventos_seleccionados: pendientes.length, materializados: 0, descartados: 0, errores: 0, entregas_creadas: 0, worker_ejecutado: false };
  pendientes.forEach(e => {
    try {
      const r = notificacionV19MaterializarEvento_(ctx, e.evento_id);
      if (r.ok) { resultado.materializados++; resultado.entregas_creadas += r.creadas || 0; }
      else if (r.descartado) resultado.descartados++;
      else resultado.errores++;
    } catch (error) {
      resultado.errores++;
      Logger.log('Notificaciones V1.9: materialización manual fallida (' + notificacionV19SanitizarError_(error) + ').');
    }
  });
  Logger.log(JSON.stringify(resultado, null, 2));
  return resultado;
}

function notificacionV19EventoValidarAlerta_(ctx, eventoId) {
  const evento = notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', eventoId);
  if (!evento || !evento.alerta_id) return { vigente: true };
  return notificacionV19RevalidarAlertaEvento_(ctx, evento);
}

function verificarTriggersNotificacionesV19() {
  const triggers = typeof ScriptApp === 'undefined' ? [] : ScriptApp.getProjectTriggers();
  const propios = triggers.filter(t => [NOTIFICACION_V19_TRIGGER_CICLO, NOTIFICACION_V19_TRIGGER_DIARIO].includes(t.getHandlerFunction()));
  const porHandler = Object.fromEntries([NOTIFICACION_V19_TRIGGER_CICLO, NOTIFICACION_V19_TRIGGER_DIARIO].map(h => [h, propios.filter(t => t.getHandlerFunction() === h).length]));
  return { instalados: propios.length, esperados: 2, por_handler: porHandler, completo: Object.values(porHandler).every(n => n === 1) };
}

function instalarTriggersNotificacionesV19() {
  authExigirAdminGlobal_();
  if (typeof ScriptApp === 'undefined') throw new Error('ScriptApp no está disponible.');
  const antes = verificarTriggersNotificacionesV19();
  const handlers = [NOTIFICACION_V19_TRIGGER_CICLO, NOTIFICACION_V19_TRIGGER_DIARIO];
  handlers.forEach(handler => {
    const existentes = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === handler);
    existentes.slice(1).forEach(t => ScriptApp.deleteTrigger(t));
    if (existentes.length) return;
    const builder = ScriptApp.newTrigger(handler).timeBased();
    if (handler === NOTIFICACION_V19_TRIGGER_CICLO) builder.everyMinutes(5).create();
    else builder.atHour(7).everyDays(1).inTimezone(NOTIFICACION_V19_TZ_TRIGGER).create();
  });
  const despues = verificarTriggersNotificacionesV19();
  Logger.log(JSON.stringify({ antes, despues }, null, 2));
  return despues;
}

function desinstalarTriggersNotificacionesV19() {
  authExigirAdminGlobal_();
  if (typeof ScriptApp === 'undefined') throw new Error('ScriptApp no está disponible.');
  let eliminados = 0;
  ScriptApp.getProjectTriggers().forEach(t => {
    if ([NOTIFICACION_V19_TRIGGER_CICLO, NOTIFICACION_V19_TRIGGER_DIARIO].includes(t.getHandlerFunction())) {
      ScriptApp.deleteTrigger(t);
      eliminados++;
    }
  });
  return { eliminados, estado: verificarTriggersNotificacionesV19() };
}

function diagnosticarActivacionNotificacionesV19(opciones) {
  const ctx = opciones && opciones.ctx || ctxCrearV18_();
  const notif = diagnosticarNotificacionesV19_(ctx);
  const alertas = diagnosticarAlertasV19_(ctx);
  const configRows = ctxLeerTablaV18_(ctx, 'Configuracion');
  const valor = k => String(configRows.find(r => r.clave === k)?.valor || '').trim();
  const eventos = ctxLeerTablaV18_(ctx, 'EventosNotificacion');
  const bloqueos = [];
  const advertencias = [];
  Object.keys(DB).forEach(tabla => { try { ctxCabecerasV18_(ctx, tabla); } catch (_) { bloqueos.push('estructura inválida: ' + tabla); } });
  if (notif.configuracion.modo === 'PRUEBA' && !notif.configuracion.email_prueba_configurado) bloqueos.push('falta EMAIL_PRUEBA válido');
  if (!notificacionV19FechaDesde_(valor('NOTIFICACIONES_V19_DESDE'))) bloqueos.push('falta corte NOTIFICACIONES_V19_DESDE');
  if (notif.reglas.activas > 0) advertencias.push('hay reglas activas; revisar destinatarios y alcance');
  if (eventos.some(e => !e.origen)) advertencias.push('hay eventos legacy sin origen, excluidos de automatización');
  if (eventos.some(e => e.origen === 'PRUEBA')) advertencias.push('hay eventos sintéticos, excluidos del ciclo automático');
  if (notif.notificaciones.inciertas) advertencias.push('hay entregas INCIERTA que requieren revisión');
  if (ctxLeerTablaV18_(ctx, 'Alertas').some(a => a.estado === 'RESUELTA' && a.evento_id && eventos.some(e => e.evento_id === a.evento_id && e.estado === 'PENDIENTE'))) advertencias.push('hay eventos pendientes vinculados a alertas resueltas');
  if (!verificarTriggersNotificacionesV19().completo) advertencias.push('los dos triggers V1.9 no están instalados');
  let eventosFaltantes = 0;
  try { eventosFaltantes = reconciliarEventosNegocioV19_({ ctx, aplicar: false }).faltantes; } catch (_) { advertencias.push('no se pudo revisar reconciliación de Auditoria'); }
  if (eventosFaltantes) advertencias.push('hay transiciones de negocio auditadas sin evento; revisar reconciliación manual');
  const resultado = { seguro_para_activar: !bloqueos.length, configuracion: notif.configuracion, reglas_activas: notif.reglas.activas, eventos_historicos_excluidos: notif.eventos.historicos_excluidos, eventos_faltantes_reconciliables: eventosFaltantes, alertas_resueltas_pendientes: alertas.alertas.resueltas_pendientes || 0, triggers: verificarTriggersNotificacionesV19(), bloqueos, advertencias };
  Logger.log(JSON.stringify(resultado, null, 2));
  return resultado;
}

function reconciliarEventosNegocioV19_(opciones) {
  const opts = opciones || {};
  const ctx = opts.ctx || ctxCrearV18_();
  const config = notificacionV19Config_(ctx);
  const corte = notificacionV19FechaDesde_(config.desde);
  const eventos = ctxLeerTablaV18_(ctx, 'EventosNotificacion');
  const auditoria = ctxLeerTablaV18_(ctx, 'Auditoria');
  const movimientos = ctxLeerTablaV18_(ctx, 'Movimientos');
  const tareas = ctxLeerTablaV18_(ctx, 'Tareas');
  const movPorId = new Map(movimientos.map(m => [m.movimiento_id, m]));
  const taskById = new Map(tareas.map(t => [t.tarea_id, t]));
  const propuestas = [];
  auditoria.forEach(a => {
    if (!corte || !(a.fecha_hora instanceof Date) || a.fecha_hora < corte) return;
    const codigo = a.accion === 'CREAR_ONBOARDING' ? 'ALTA_CREADA' : a.accion === 'CREAR_OFFBOARDING' ? 'BAJA_CREADA' : '';
    if (codigo && a.entidad === 'MOVIMIENTO' && !eventos.some(e => e.dedupe_key === (codigo === 'ALTA_CREADA' ? 'NEGOCIO:ALTA:' : 'NEGOCIO:BAJA:') + a.entidad_id)) {
      const m = movPorId.get(a.entidad_id);
      if (m) propuestas.push({ evento_codigo: codigo, movimiento_id: m.movimiento_id, operacion_id: m.operacion_id, datos_json: {}, dedupe_key: (codigo === 'ALTA_CREADA' ? 'NEGOCIO:ALTA:' : 'NEGOCIO:BAJA:') + m.movimiento_id, origen: 'NEGOCIO' });
    }
    if (a.entidad === 'TAREA' && a.accion === 'CAMBIAR_ESTADO_TAREA') {
      let antes = {}, despues = {};
      try { antes = JSON.parse(a.valor_anterior || '{}'); despues = JSON.parse(a.valor_nuevo || '{}'); } catch (_) { return; }
      const t = taskById.get(a.entidad_id);
      if (antes.estado !== 'BLOQUEADA' && despues.estado === 'BLOQUEADA' && t && t.critica_preingreso === true) {
        const key = 'NEGOCIO:BLOQUEO:' + a.evento_id;
        if (!eventos.some(e => e.dedupe_key === key)) {
          const m = movPorId.get(t.movimiento_id);
          if (m) propuestas.push({ evento_codigo: 'MOVIMIENTO_BLOQUEADO_CRITICO', movimiento_id: m.movimiento_id, operacion_id: m.operacion_id, tarea_id: t.tarea_id, datos_json: { tarea_id: t.tarea_id, tarea_codigo: t.codigo_catalogo || '' }, dedupe_key: key, origen: 'NEGOCIO' });
        }
      }
    }
  });
  const resultados = opts.aplicar === true ? propuestas.map(p => notificacionV19EncolarNegocioSeguro_(ctx, p)) : [];
  return { dryRun: opts.aplicar !== true, faltantes: propuestas.length, eventos: propuestas.map(p => ({ evento_codigo: p.evento_codigo, movimiento_id: p.movimiento_id, dedupe_key: p.dedupe_key })), encolados: resultados.filter(r => r.ok).length, errores: resultados.filter(r => !r.ok).length };
}
