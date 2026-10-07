/** Modelo aislado de notificaciones V1.9-A. No contiene transportes ni triggers. */
const NOTIFICACION_V19_EVENTOS = Object.freeze([
  'ALTA_CREADA', 'BAJA_CREADA', 'MOVIMIENTO_CANCELADO',
  'FECHA_EFECTIVA_CAMBIADA', 'MOVIMIENTO_BLOQUEADO_CRITICO',
  'ALTA_PROXIMA_ACCESOS_PENDIENTES', 'BAJA_PROXIMA_ACCESOS_ACTIVOS',
  'TAREA_OBLIGATORIA_VENCIDA'
]);
const NOTIFICACION_V19_DESTINATARIOS = Object.freeze([
  'AUDIENCIA', 'RESPONSABLE_MOVIMIENTO', 'RESPONSABLE_OPERATIVO',
  'RESPONSABLE_TAREA', 'RESPONSABLE_ACCESOS', 'RESPONSABLE_DESACTIVACION'
]);
const NOTIFICACION_V19_ESTADOS = Object.freeze(['PENDIENTE', 'PROCESANDO', 'PROCESADO', 'ERROR']);
const NOTIFICACION_V19_DATOS = Object.freeze({
  ALTA_CREADA: [], BAJA_CREADA: [], MOVIMIENTO_CANCELADO: [],
  FECHA_EFECTIVA_CAMBIADA: ['fecha_anterior', 'fecha_nueva'],
  MOVIMIENTO_BLOQUEADO_CRITICO: ['tarea_id', 'tarea_codigo'],
  ALTA_PROXIMA_ACCESOS_PENDIENTES: [], BAJA_PROXIMA_ACCESOS_ACTIVOS: [],
  TAREA_OBLIGATORIA_VENCIDA: ['fecha_vencimiento']
});

function notificacionV19Error_(mensaje) { throw new Error('Notificaciones V1.9: ' + mensaje); }
function notificacionV19Texto_(valor) { return String(valor == null ? '' : valor).trim(); }
function notificacionV19Email_(valor) {
  const email = authNormalizarEmail_(valor);
  return email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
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
  const eventosMovimiento = ['ALTA_CREADA', 'BAJA_CREADA', 'MOVIMIENTO_CANCELADO', 'FECHA_EFECTIVA_CAMBIADA', 'MOVIMIENTO_BLOQUEADO_CRITICO'];
  if (eventosMovimiento.includes(codigo) && !movimiento) notificacionV19Error_('movimiento_id es requerido para este evento.');
  const datos = entrada.datos_json == null ? {} : (typeof entrada.datos_json === 'string' ? JSON.parse(entrada.datos_json) : entrada.datos_json);
  if (!datos || Array.isArray(datos) || typeof datos !== 'object') notificacionV19Error_('datos_json debe ser un objeto.');
  const permitidos = NOTIFICACION_V19_DATOS[codigo];
  Object.keys(datos).forEach(k => { if (!permitidos.includes(k)) notificacionV19Error_('campo no permitido en datos_json: ' + k); });
  if (codigo === 'FECHA_EFECTIVA_CAMBIADA' && (!notificacionV19Texto_(datos.fecha_anterior) || !notificacionV19Texto_(datos.fecha_nueva))) notificacionV19Error_('se requieren fecha_anterior y fecha_nueva.');
  if (codigo === 'TAREA_OBLIGATORIA_VENCIDA' && (!notificacionV19Texto_(entrada.tarea_id) || !notificacionV19Texto_(datos.fecha_vencimiento))) notificacionV19Error_('evento de tarea requiere tarea_id y fecha_vencimiento.');
  const dedupe = notificacionV19Texto_(entrada.dedupe_key);
  if (!dedupe) notificacionV19Error_('dedupe_key es obligatorio.');
  if (entrada.estado && entrada.estado !== 'PENDIENTE') notificacionV19Error_('los eventos nuevos deben iniciar PENDIENTE.');
  return { ...entrada, evento_codigo: codigo, movimiento_id: movimiento, operacion_id: operacion, tarea_id: notificacionV19Texto_(entrada.tarea_id), alerta_id: notificacionV19Texto_(entrada.alerta_id), datos_json: JSON.stringify(datos), dedupe_key: dedupe, estado: 'PENDIENTE', intentos: 0 };
}

function notificacionV19CrearEvento_(ctx, entrada) {
  const evento = notificacionV19ValidarEvento_(ctx, entrada);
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
    ctxInsertarFilasV18_(ctx, 'EventosNotificacion', [evento]);
    return { creado: true, evento };
  } finally { lock.releaseLock(); }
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

function notificacionV19ResolverResponsable_(ctx, tipo, evento) {
  const mov = evento.movimiento_id ? notificacionV19PorId_(ctx, 'Movimientos', 'movimiento_id', evento.movimiento_id) : null;
  const tarea = evento.tarea_id ? notificacionV19PorId_(ctx, 'Tareas', 'tarea_id', evento.tarea_id) : null;
  if (tipo === 'RESPONSABLE_TAREA' && tarea) return [tarea.responsable_email];
  // Los movimientos guardan responsables explícitos al crearse; se reutilizan esos valores.
  if (tipo === 'RESPONSABLE_MOVIMIENTO' && mov) return [mov.rrhh_email, mov.it_email, mov.jefatura_email];
  // No hay semántica común en V1.8 para los otros conceptos. ReglasResponsables gobierna acciones de tareas, no una audiencia de avisos.
  return null;
}

function notificacionV19ResolverDestinatarios_(ctx, evento) {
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
  const modo = String(valor('NOTIFICACIONES_V19_MODO') || 'PRUEBA').toUpperCase();
  const audiencias = ctxLeerTablaV18_(ctx, 'Audiencias');
  const miembros = ctxLeerTablaV18_(ctx, 'MiembrosAudiencia');
  const reglas = ctxLeerTablaV18_(ctx, 'ReglasNotificacion');
  const eventos = ctxLeerTablaV18_(ctx, 'EventosNotificacion');
  const problemas = [];
  miembros.forEach(m => { try { notificacionV19ValidarMiembro_(ctx, m); } catch (_) { problemas.push({ tipo: 'miembro_invalido', id: m.miembro_id || '' }); } });
  reglas.forEach(r => { try { notificacionV19ValidarRegla_(ctx, r); } catch (_) { problemas.push({ tipo: 'regla_invalida', id: r.regla_id || '' }); } });
  if (!['PRUEBA', 'PRODUCCION'].includes(modo)) problemas.push({ tipo: 'modo_invalido' });
  return { configuracion: { activas: String(valor('NOTIFICACIONES_V19_ACTIVAS') || 'NO').toUpperCase() === 'SI', modo }, audiencias: { total: audiencias.length, activas: audiencias.filter(a => notificacionV19Activo_(a.activo)).length }, miembros: { total: miembros.length, activos: miembros.filter(m => notificacionV19Activo_(m.activo)).length, invalidos: problemas.filter(p => p.tipo === 'miembro_invalido').length }, reglas: { total: reglas.length, activas: reglas.filter(r => notificacionV19Activo_(r.activo)).length, invalidas: problemas.filter(p => p.tipo === 'regla_invalida').length }, eventos: { pendientes: eventos.filter(e => e.estado === 'PENDIENTE').length, error: eventos.filter(e => e.estado === 'ERROR').length }, problemas };
}
