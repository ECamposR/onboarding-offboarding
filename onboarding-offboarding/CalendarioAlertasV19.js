/** Calendario laboral y ciclo de alertas V1.9-C. Sin triggers ni transporte. */
const ALERTA_V19_TIPOS = Object.freeze([
  'ALTA_PROXIMA_ACCESOS_PENDIENTES',
  'BAJA_PROXIMA_ACCESOS_ACTIVOS',
  'TAREA_OBLIGATORIA_VENCIDA'
]);

function calendarioV19Operacion_(ctx, operacionId) {
  const op = ctxPorIndiceV18_(ctx, 'Operaciones', 'operacion_id', operacionId);
  if (!op) throw new Error('Calendario V1.9: operación inexistente.');
  return op;
}

function calendarioV19FechaClave_(fecha, timezone) {
  if (fecha == null || fecha === '') return '';
  if (typeof fecha === 'string') {
    const s = fecha.trim();
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (match) {
      const valid = new Date(Date.UTC(+match[1], +match[2] - 1, +match[3]));
      if (valid.getUTCFullYear() !== +match[1] || valid.getUTCMonth() !== +match[2] - 1 || valid.getUTCDate() !== +match[3]) throw new Error('Calendario V1.9: fecha date-only inválida.');
      return s;
    }
    throw new Error('Calendario V1.9: las fechas deben ser date-only YYYY-MM-DD.');
  }
  if (!(fecha instanceof Date) || isNaN(fecha.getTime())) throw new Error('Calendario V1.9: fecha inválida.');
  // Los parsers V1.8 construyen las fechas date-only a medianoche UTC.
  // Preservar esa clave evita que America/El_Salvador la retroceda un día.
  if (fecha.getUTCHours() === 0 && fecha.getUTCMinutes() === 0 && fecha.getUTCSeconds() === 0 && fecha.getUTCMilliseconds() === 0) {
    return Utilities.formatDate(fecha, 'UTC', 'yyyy-MM-dd');
  }
  return Utilities.formatDate(fecha, timezone || Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function calendarioV19ValidarDiaNoLaboral_(ctx, entrada) {
  const id = String(entrada.dia_no_laboral_id || '').trim();
  const operacionId = String(entrada.operacion_id || '').trim();
  if (!id) throw new Error('Calendario V1.9: dia_no_laboral_id obligatorio.');
  if (ctxLeerTablaV18_(ctx, 'DiasNoLaborales').some(r => String(r.dia_no_laboral_id) === id)) throw new Error('Calendario V1.9: dia_no_laboral_id duplicado.');
  if (!operacionId || (operacionId !== '*' && !ctxPorIndiceV18_(ctx, 'Operaciones', 'operacion_id', operacionId))) throw new Error('Calendario V1.9: operación inválida.');
  if (typeof entrada.activo !== 'boolean') throw new Error('Calendario V1.9: activo debe ser booleano.');
  if (typeof entrada.fecha === 'string' && !/^\d{4}-\d{2}-\d{2}$/.test(entrada.fecha.trim())) throw new Error('Calendario V1.9: fecha debe ser date-only.');
  const op = operacionId === '*' ? null : calendarioV19Operacion_(ctx, operacionId);
  const fecha = calendarioV19FechaClave_(entrada.fecha, op && op.zona_horaria || Session.getScriptTimeZone());
  const duplicado = ctxLeerTablaV18_(ctx, 'DiasNoLaborales').some(r => r.activo === true && r.dia_no_laboral_id !== id && String(r.operacion_id) === operacionId && calendarioV19FechaClave_(r.fecha, op && op.zona_horaria || Session.getScriptTimeZone()) === fecha);
  if (entrada.activo && duplicado) throw new Error('Calendario V1.9: ya existe un día no laborable activo para esa fecha y alcance.');
  return { ...entrada, dia_no_laboral_id: id, fecha, operacion_id: operacionId, descripcion: String(entrada.descripcion || '').trim() };
}

function calendarioV19HoyOperacion_(ctx, operacionId, ahora) {
  const op = calendarioV19Operacion_(ctx, operacionId);
  return Utilities.formatDate(ahora instanceof Date ? ahora : new Date(ahora == null ? Date.now() : ahora), op.zona_horaria || Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function calendarioV19Feriados_(ctx, operacionId, timezone) {
  let rows = [];
  try { rows = ctxLeerTablaV18_(ctx, 'DiasNoLaborales'); } catch (_) { return []; }
  return rows
    .filter(r => notificacionV19Activo_(r.activo) && (String(r.operacion_id || '') === '*' || String(r.operacion_id || '') === String(operacionId)))
    .map(r => calendarioV19FechaClave_(r.fecha, timezone));
}

function calendarioV19EsDiaHabil_(ctx, operacionId, fecha) {
  const op = calendarioV19Operacion_(ctx, operacionId);
  const zona = op.zona_horaria || Session.getScriptTimeZone();
  const key = calendarioV19FechaClave_(fecha, zona);
  const d = new Date(key + 'T12:00:00Z');
  const weekday = d.getUTCDay();
  if (weekday === 0 || weekday === 6) return false;
  return !new Set(calendarioV19Feriados_(ctx, operacionId, zona)).has(key);
}

function calendarioV19MoverDiasHabiles_(ctx, operacionId, fechaBase, offset) {
  const op = calendarioV19Operacion_(ctx, operacionId);
  const n = offset === '' || offset == null ? 0 : Number(offset);
  if (!Number.isInteger(n)) throw new Error('Calendario V1.9: offset debe ser entero.');
  const zona = op.zona_horaria || Session.getScriptTimeZone();
  let key = calendarioV19FechaClave_(fechaBase, zona);
  if (!key) return '';
  const feriados = new Set(calendarioV19Feriados_(ctx, operacionId, zona));
  if (n === 0) return new Date(key + 'T12:00:00Z');
  const direction = n > 0 ? 1 : -1;
  let remaining = Math.abs(n);
  const date = new Date(key + 'T12:00:00Z');
  while (remaining > 0) {
    date.setUTCDate(date.getUTCDate() + direction);
    const day = date.getUTCDay();
    key = Utilities.formatDate(date, 'UTC', 'yyyy-MM-dd');
    if (day !== 0 && day !== 6 && !feriados.has(key)) remaining--;
  }
  return new Date(key + 'T12:00:00Z');
}

function calendarioV19CompararFechas_(a, b, timezone) {
  const ka = calendarioV19FechaClave_(a, timezone);
  const kb = calendarioV19FechaClave_(b, timezone);
  return ka === kb ? 0 : ka < kb ? -1 : 1;
}

function tareaCalcularFechaLimiteV19_(ctx, operacionId, fechaEfectiva, desfaseDias) {
  if (desfaseDias === '' || desfaseDias == null || (typeof desfaseDias === 'string' && !desfaseDias.trim())) return '';
  return calendarioV19MoverDiasHabiles_(ctx, operacionId, fechaEfectiva, Number(desfaseDias));
}

function recalcularFechasLimiteV19_(opciones) {
  const opts = opciones || {};
  const ctx = opts.ctx || ctxCrearV18_();
  const movimientos = ctxLeerTablaV18_(ctx, 'Movimientos');
  const tareas = ctxLeerTablaV18_(ctx, 'Tareas');
  const plantillas = ctxLeerTablaV18_(ctx, 'Plantillas');
  const tareaRows = (ctx._rows.Tareas || []).slice();
  const tareaHeaders = ctxCabecerasV18_(ctx, 'Tareas');
  const porId = new Map(movimientos.map(m => [m.movimiento_id, m]));
  const porPlantilla = new Map(plantillas.map(p => [p.plantilla_id, p]));
  const cambios = [];
  tareas.forEach(t => {
    if (opts.movimiento_id && t.movimiento_id !== opts.movimiento_id) return;
    const mov = porId.get(t.movimiento_id);
    const p = porPlantilla.get(t.plantilla_id);
    if (!mov || !p) return;
    const fecha = tareaCalcularFechaLimiteV19_(ctx, mov.operacion_id, mov.fecha_efectiva, p.desfase_dias);
    const actual = t.fecha_limite ? calendarioV19FechaClave_(t.fecha_limite, calendarioV19Operacion_(ctx, mov.operacion_id).zona_horaria) : '';
    const nueva = fecha ? calendarioV19FechaClave_(fecha, calendarioV19Operacion_(ctx, mov.operacion_id).zona_horaria) : '';
    if (actual !== nueva) cambios.push({ tarea_id: t.tarea_id, movimiento_id: t.movimiento_id, fecha_actual: actual, fecha_nueva: nueva, valor_fecha_nueva: fecha || '' });
  });
  const resumen = { dryRun: opts.dryRun !== false, inspeccionadas: tareas.length, cambios: cambios.length, detalle: cambios };
  if (opts.dryRun === false) {
    const rowsById = new Map(tareaRows.map(r => [r.data.tarea_id, r]));
    cambios.forEach(c => {
      const registro = rowsById.get(c.tarea_id);
      if (!registro) return;
      const actualizada = { ...registro.data, fecha_limite: c.valor_fecha_nueva };
      ctxEscribirRangoV18_(ctx, 'Tareas', registro.rowNumber, 1, [tareaHeaders.map(h => actualizada[h] == null ? '' : actualizada[h])]);
    });
    resumen.aplicadas = cambios.length;
  }
  return resumen;
}

function alertaV19Configuracion_(ctx) {
  const filas = ctxLeerTablaV18_(ctx, 'Configuracion');
  const valor = k => filas.find(r => r.clave === k)?.valor;
  const activaRaw = String(valor('ALERTAS_V19_ACTIVAS') || 'NO').trim().toUpperCase();
  const altaRaw = valor('ALERTA_ALTA_ACCESOS_DIAS_HABILES');
  const bajaRaw = valor('ALERTA_BAJA_ACCESOS_DIAS_HABILES');
  const parse = (v, fallback) => v === '' || v == null ? fallback : Number(v);
  const alta = parse(altaRaw, 2), baja = parse(bajaRaw, 1);
  const problemas = [];
  if (!['SI', 'NO'].includes(activaRaw)) problemas.push('ALERTAS_V19_ACTIVAS inválida');
  if (!Number.isInteger(alta) || alta < 0) problemas.push('umbral de alta inválido');
  if (!Number.isInteger(baja) || baja < 0) problemas.push('umbral de baja inválido');
  return { activas: activaRaw === 'SI', alta, baja, problemas };
}

function alertasV19Evaluar_(ctx, opciones) {
  const opts = opciones || {};
  const config = alertaV19Configuracion_(ctx);
  if (config.problemas.length) return { disabled: true, configuracion_invalida: true, problemas: config.problemas };
  if (!config.activas && opts.force !== true) return { disabled: true, abiertas: 0, resueltas: 0, eventos: 0 };
  const operaciones = ctxLeerTablaV18_(ctx, 'Operaciones');
  const movimientos = ctxLeerTablaV18_(ctx, 'Movimientos');
  const tareas = ctxLeerTablaV18_(ctx, 'Tareas');
  const accesos = ctxLeerTablaV18_(ctx, 'Accesos');
  const alertas = ctxLeerTablaV18_(ctx, 'Alertas');
  ctxLeerTablaV18_(ctx, 'DiasNoLaborales');
  const opPorId = new Map(operaciones.map(o => [o.operacion_id, o]));
  const ahora = opts.ahora instanceof Date ? opts.ahora : new Date(opts.ahora == null ? Date.now() : opts.ahora);
  const hoyPorOp = new Map();
  const habilPorOp = new Map();
  const desired = new Map();
  const addCondition = (kind, mov, task, target, data, temporal) => {
    const zone = opPorId.get(mov.operacion_id)?.zona_horaria || Session.getScriptTimeZone();
    const targetKey = calendarioV19FechaClave_(target, zone);
    const key = kind + ':' + (task ? task.tarea_id : mov.movimiento_id) + ':' + targetKey;
    desired.set(key, { kind, mov, task, target: targetKey, data, temporal });
  };
  const today = opId => {
    if (!hoyPorOp.has(opId)) hoyPorOp.set(opId, calendarioV19HoyOperacion_(ctx, opId, ahora));
    return hoyPorOp.get(opId);
  };
  const isBusiness = opId => {
    if (!habilPorOp.has(opId)) habilPorOp.set(opId, calendarioV19EsDiaHabil_(ctx, opId, today(opId)));
    return habilPorOp.get(opId);
  };
  const taskByMov = new Map();
  tareas.forEach(t => { if (!taskByMov.has(t.movimiento_id)) taskByMov.set(t.movimiento_id, []); taskByMov.get(t.movimiento_id).push(t); });
  const accessesByPerson = new Map();
  accesos.forEach(a => { if (!accessesByPerson.has(a.persona_id)) accessesByPerson.set(a.persona_id, []); accessesByPerson.get(a.persona_id).push(a); });
  movimientos.forEach(m => {
    const op = opPorId.get(m.operacion_id);
    if (!op || !m.fecha_efectiva || ['CANCELADO', 'COMPLETADO'].includes(m.estado)) return;
    const zone = op.zona_horaria || Session.getScriptTimeZone();
    const effective = calendarioV19FechaClave_(m.fecha_efectiva, zone);
    const taskRows = taskByMov.get(m.movimiento_id) || [];
    if (m.tipo === 'ONBOARDING') {
      const pending = taskRows.filter(t => t.categoria === 'CREDENCIALES' && /^(ON-005-|ON-030-)/.test(String(t.codigo_catalogo || '')) && !['COMPLETADA', 'NO_APLICA'].includes(String(t.estado || '').toUpperCase()));
      const threshold = calendarioV19FechaClave_(calendarioV19MoverDiasHabiles_(ctx, m.operacion_id, effective, -config.alta), zone);
      if (pending.length && today(m.operacion_id) >= threshold) addCondition(ALERTA_V19_TIPOS[0], m, null, effective, { accesos_pendientes_count: pending.length }, true);
    }
    if (m.tipo === 'OFFBOARDING') {
      const active = (accessesByPerson.get(m.persona_id) || []).filter(a => String(a.estado || '').toUpperCase() !== 'REVOCADO');
      const threshold = calendarioV19FechaClave_(calendarioV19MoverDiasHabiles_(ctx, m.operacion_id, effective, -config.baja), zone);
      if (active.length && today(m.operacion_id) >= threshold) addCondition(ALERTA_V19_TIPOS[1], m, null, effective, { accesos_activos_count: active.length }, true);
    }
    taskRows.forEach(t => {
      if (t.obligatoria !== true || !t.fecha_limite || ['COMPLETADA', 'NO_APLICA'].includes(String(t.estado || '').toUpperCase())) return;
      const due = calendarioV19FechaClave_(t.fecha_limite, zone);
      if (today(m.operacion_id) > due) addCondition(ALERTA_V19_TIPOS[2], m, t, due, { fecha_vencimiento: due }, true);
    });
  });
  const toEnsureEvents = [];
  let opened = 0, resolved = 0;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('Alertas V1.9: no se pudo adquirir lock.');
  try {
    ctxInvalidarTablaV18_(ctx, 'Alertas');
    const current = ctxLeerTablaV18_(ctx, 'Alertas');
    const currentOpen = current.filter(a => a.estado === 'ABIERTA');
    const byKey = new Map();
    currentOpen.forEach(a => { if (!byKey.has(a.condition_key)) byKey.set(a.condition_key, a); });
    currentOpen.forEach(a => {
      if (desired.has(a.condition_key)) {
        notificacionV19ActualizarFila_(ctx, 'Alertas', 'alerta_id', a.alerta_id, { ultima_evaluacion_en: ahora });
      } else {
        notificacionV19ActualizarFila_(ctx, 'Alertas', 'alerta_id', a.alerta_id, { estado: 'RESUELTA', ultima_evaluacion_en: ahora, resuelta_en: ahora });
        resolved++;
      }
    });
    desired.forEach((c, conditionKey) => {
      let a = byKey.get(conditionKey);
      if (!a && c.temporal && !isBusiness(c.mov.operacion_id)) return;
      if (!a) {
        a = { alerta_id: dbNuevoId_(), tipo_alerta: c.kind, movimiento_id: c.mov.movimiento_id, tarea_id: c.task ? c.task.tarea_id : '', operacion_id: c.mov.operacion_id, condition_key: conditionKey, fecha_objetivo: c.target, estado: 'ABIERTA', detectada_en: ahora, ultima_evaluacion_en: ahora, resuelta_en: '', evento_id: '' };
        ctxInsertarFilasV18_(ctx, 'Alertas', [a]);
        opened++;
      }
      if (!a.evento_id) toEnsureEvents.push({ alerta: a, condicion: c });
    });
  } finally { lock.releaseLock(); }
  let eventsCreated = 0;
  toEnsureEvents.forEach(item => {
    const { alerta, condicion } = item;
    try {
      ctxInvalidarTablaV18_(ctx, 'Alertas');
      const actual = notificacionV19PorId_(ctx, 'Alertas', 'alerta_id', alerta.alerta_id);
      if (!actual || actual.estado !== 'ABIERTA' || actual.evento_id) return;
      const result = notificacionV19CrearEvento_(ctx, {
        evento_codigo: actual.tipo_alerta, movimiento_id: actual.movimiento_id,
        operacion_id: actual.operacion_id, tarea_id: actual.tarea_id,
        alerta_id: actual.alerta_id, dedupe_key: 'ALERTA:' + actual.alerta_id,
        datos_json: condicion.data
      });
      notificacionV19ActualizarFila_(ctx, 'Alertas', 'alerta_id', actual.alerta_id, { evento_id: result.evento.evento_id });
      eventsCreated++;
    } catch (error) {
      // La alerta queda ABIERTA y se recupera en la evaluación siguiente.
      Logger.log('Alertas V1.9: no se pudo enlazar el evento de alerta.');
    }
  });
  return { disabled: false, abiertas: opened, resueltas: resolved, eventos: eventsCreated, condiciones: desired.size };
}

function evaluarAlertasManualV19() {
  return alertasV19Evaluar_(ctxCrearV18_());
}

function diagnosticarCalendarioManualV19() {
  return diagnosticarCalendarioV19_(ctxCrearV18_());
}

function diagnosticarAlertasManualV19() {
  return diagnosticarAlertasV19_(ctxCrearV18_());
}

function diagnosticarCalendarioV19_(ctx) {
  const ops = ctxLeerTablaV18_(ctx, 'Operaciones');
  const rows = ctxLeerTablaV18_(ctx, 'DiasNoLaborales');
  const problemas = [];
  const keys = new Set();
  const ids = new Set();
  let globales = 0;
  const porOperacion = {};
  rows.forEach(r => {
    if (!r.dia_no_laboral_id || !r.fecha || !r.operacion_id || typeof r.activo !== 'boolean') { problemas.push('registro de día no laborable incompleto'); return; }
    if (ids.has(String(r.dia_no_laboral_id))) problemas.push('dia_no_laboral_id duplicado');
    ids.add(String(r.dia_no_laboral_id));
    const op = String(r.operacion_id);
    if (op !== '*' && !ops.some(x => x.operacion_id === op)) problemas.push('operación inexistente en DiasNoLaborales');
    let date;
    try { date = calendarioV19FechaClave_(r.fecha, op === '*' ? Session.getScriptTimeZone() : (ops.find(x => x.operacion_id === op)?.zona_horaria || Session.getScriptTimeZone())); }
    catch (_) { problemas.push('fecha inválida en DiasNoLaborales'); return; }
    const key = date + '|' + op;
    if (r.activo && keys.has(key)) problemas.push('día no laborable activo duplicado');
    if (r.activo) { keys.add(key); if (op === '*') globales++; else porOperacion[op] = (porOperacion[op] || 0) + 1; }
  });
  const config = alertaV19Configuracion_(ctx);
  return { operaciones: ops.map(o => ({ operacion_id: o.operacion_id, timezone: o.zona_horaria || Session.getScriptTimeZone() })), dias_activos_globales: globales, dias_activos_por_operacion: porOperacion, problemas: problemas.concat(config.problemas) };
}

function diagnosticarAlertasV19_(ctx) {
  const config = alertaV19Configuracion_(ctx);
  const rows = ctxLeerTablaV18_(ctx, 'Alertas');
  const porTipo = Object.fromEntries(ALERTA_V19_TIPOS.map(t => [t, { abiertas: 0, resueltas: 0 }]));
  let sinEvento = 0;
  const problemas = config.problemas.slice();
  const openKeys = new Set();
  rows.forEach(a => {
    if (!porTipo[a.tipo_alerta] || !['ABIERTA', 'RESUELTA'].includes(a.estado) || !a.alerta_id || !a.condition_key || !a.movimiento_id || !a.operacion_id) problemas.push('registro de alerta incompleto o inválido');
    if (porTipo[a.tipo_alerta] && ['ABIERTA', 'RESUELTA'].includes(a.estado)) porTipo[a.tipo_alerta][a.estado === 'ABIERTA' ? 'abiertas' : 'resueltas']++;
    if (a.estado === 'ABIERTA' && !a.evento_id) sinEvento++;
    if (a.estado === 'ABIERTA' && openKeys.has(a.condition_key)) problemas.push('más de una alerta ABIERTA para condition_key');
    if (a.estado === 'ABIERTA') openKeys.add(a.condition_key);
  });
  return { activas: config.activas, umbrales: { alta_accesos: config.alta, baja_accesos: config.baja }, alertas: { abiertas: rows.filter(a => a.estado === 'ABIERTA').length, resueltas: rows.filter(a => a.estado === 'RESUELTA').length, sin_evento: sinEvento }, por_tipo: porTipo, problemas };
}
