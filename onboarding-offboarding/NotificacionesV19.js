/** Modelo y entrega manual V1.9. No instala triggers ni integra flujos de negocio. */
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
const NOTIFICACION_V19_ESTADOS_EVENTO = Object.freeze(['PENDIENTE', 'PROCESANDO', 'PROCESADO', 'ERROR']);
const NOTIFICACION_V19_ESTADOS = Object.freeze(['PENDIENTE', 'ENVIANDO', 'ENVIADA', 'ERROR', 'INCIERTA', 'DESCARTADA']);
const NOTIFICACION_V19_MAX_INTENTOS = 3;
const NOTIFICACION_V19_MAX_LOTE = 20;
const NOTIFICACION_V19_UMBRAL_INCIERTA_MS = 20 * 60 * 1000;
const NOTIFICACION_V19_DATOS = Object.freeze({
  ALTA_CREADA: [], BAJA_CREADA: [], MOVIMIENTO_CANCELADO: [],
  FECHA_EFECTIVA_CAMBIADA: ['fecha_anterior', 'fecha_nueva'],
  MOVIMIENTO_BLOQUEADO_CRITICO: ['tarea_id', 'tarea_codigo'],
  ALTA_PROXIMA_ACCESOS_PENDIENTES: ['accesos_pendientes_count'],
  BAJA_PROXIMA_ACCESOS_ACTIVOS: ['accesos_activos_count'],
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
  const eventosMovimiento = ['ALTA_CREADA', 'BAJA_CREADA', 'MOVIMIENTO_CANCELADO', 'FECHA_EFECTIVA_CAMBIADA', 'MOVIMIENTO_BLOQUEADO_CRITICO', 'ALTA_PROXIMA_ACCESOS_PENDIENTES', 'BAJA_PROXIMA_ACCESOS_ACTIVOS', 'TAREA_OBLIGATORIA_VENCIDA'];
  if (eventosMovimiento.includes(codigo) && !movimiento) notificacionV19Error_('movimiento_id es requerido para este evento.');
  const alerta = notificacionV19Texto_(entrada.alerta_id);
  if (['ALTA_PROXIMA_ACCESOS_PENDIENTES', 'BAJA_PROXIMA_ACCESOS_ACTIVOS', 'TAREA_OBLIGATORIA_VENCIDA'].includes(codigo) && !alerta) notificacionV19Error_('evento de alerta requiere alerta_id.');
  const datos = entrada.datos_json == null ? {} : (typeof entrada.datos_json === 'string' ? JSON.parse(entrada.datos_json) : entrada.datos_json);
  if (!datos || Array.isArray(datos) || typeof datos !== 'object') notificacionV19Error_('datos_json debe ser un objeto.');
  const permitidos = NOTIFICACION_V19_DATOS[codigo];
  Object.keys(datos).forEach(k => { if (!permitidos.includes(k)) notificacionV19Error_('campo no permitido en datos_json: ' + k); });
  if (codigo === 'FECHA_EFECTIVA_CAMBIADA' && (!notificacionV19FechaISOValida_(datos.fecha_anterior) || !notificacionV19FechaISOValida_(datos.fecha_nueva))) notificacionV19Error_('se requieren fecha_anterior y fecha_nueva válidas (YYYY-MM-DD).');
  if (codigo === 'TAREA_OBLIGATORIA_VENCIDA' && (!notificacionV19Texto_(entrada.tarea_id) || !notificacionV19FechaISOValida_(datos.fecha_vencimiento))) notificacionV19Error_('evento de tarea requiere tarea_id y fecha_vencimiento válida.');
  ['accesos_pendientes_count', 'accesos_activos_count'].forEach(k => {
    if (datos[k] !== undefined && (!Number.isInteger(Number(datos[k])) || Number(datos[k]) < 0)) notificacionV19Error_('cantidad de accesos inválida.');
  });
  const dedupe = notificacionV19Texto_(entrada.dedupe_key);
  if (!dedupe) notificacionV19Error_('dedupe_key es obligatorio.');
  if (entrada.estado && entrada.estado !== 'PENDIENTE') notificacionV19Error_('los eventos nuevos deben iniciar PENDIENTE.');
  return { ...entrada, evento_codigo: codigo, movimiento_id: movimiento, operacion_id: operacion, tarea_id: notificacionV19Texto_(entrada.tarea_id), alerta_id: alerta, datos_json: JSON.stringify(datos), dedupe_key: dedupe, estado: 'PENDIENTE', intentos: 0 };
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
    notificacionV19InsertarFilasLogicas_(ctx, 'EventosNotificacion', [evento]);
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
  const ahora = Date.now();
  const enviandoAntiguas = notificaciones.filter(n => n.estado === 'ENVIANDO' && n.procesando_at && ahora - new Date(n.procesando_at).getTime() >= NOTIFICACION_V19_UMBRAL_INCIERTA_MS).length;
  const cuenta = estado => notificaciones.filter(n => n.estado === estado).length;
  return {
    configuracion: { activas: String(valor('NOTIFICACIONES_V19_ACTIVAS') || 'NO').toUpperCase() === 'SI', modo, email_prueba_configurado: !!emailPrueba },
    audiencias: { total: audiencias.length, activas: audiencias.filter(a => notificacionV19Activo_(a.activo)).length },
    miembros: { total: miembros.length, activos: miembros.filter(m => notificacionV19Activo_(m.activo)).length, invalidos: problemas.filter(p => p.tipo === 'miembro_invalido').length },
    reglas: { total: reglas.length, activas: reglas.filter(r => notificacionV19Activo_(r.activo)).length, invalidas: problemas.filter(p => p.tipo === 'regla_invalida').length },
    eventos: { pendientes: eventos.filter(e => e.estado === 'PENDIENTE').length, procesados: eventos.filter(e => e.estado === 'PROCESADO').length, error: eventos.filter(e => e.estado === 'ERROR').length },
    notificaciones: { pendientes: cuenta('PENDIENTE'), enviando: cuenta('ENVIANDO'), enviadas: cuenta('ENVIADA'), error: cuenta('ERROR'), inciertas: cuenta('INCIERTA'), descartadas: cuenta('DESCARTADA'), enviando_antiguas: enviandoAntiguas },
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
    problemas
  };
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
  return { firstRow: primera, lastRow: ultima };
}

function notificacionV19MaterializarEvento_(ctx, eventoEntrada, opciones) {
  notificacionV19RequerirContexto_(ctx);
  const evento = typeof eventoEntrada === 'string'
    ? notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', eventoEntrada)
    : eventoEntrada;
  if (!evento || !evento.evento_id) return { ok: false, error: 'evento_inexistente', entregas: 0 };
  const bloqueo = LockService.getScriptLock();
  if (!bloqueo.tryLock(30000)) return { ok: false, error: 'lock_no_disponible', entregas: 0 };
  try {
    ctxInvalidarTablaV18_(ctx, 'EventosNotificacion');
    ctxInvalidarTablaV18_(ctx, 'Notificaciones');
    const actual = notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', evento.evento_id);
    if (!actual) return { ok: false, error: 'evento_inexistente', entregas: 0 };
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
    const filas = [];
    if (config.modo === 'PRUEBA') {
      if (destinatarios.destinatarios.length) {
        filas.push(notificacionV19CrearEntregaObjeto_(actual, config.emailPrueba, 'PRUEBA'));
      }
    } else {
      destinatarios.destinatarios.forEach(d => filas.push(notificacionV19CrearEntregaObjeto_(actual, d.email, 'PRODUCCION')));
    }
    const existentes = ctxLeerTablaV18_(ctx, 'Notificaciones');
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

function notificacionV19CrearEntregaObjeto_(evento, destinatario, modo) {
  const email = notificacionV19Email_(destinatario);
  const clave = modo === 'PRUEBA'
    ? [evento.evento_id, 'EMAIL', 'PRUEBA', email].join('|')
    : [evento.evento_id, 'EMAIL', email].join('|');
  return {
    notificacion_id: dbNuevoId_(), evento_id: evento.evento_id,
    movimiento_id: evento.movimiento_id || '', evento_codigo: evento.evento_codigo,
    destinatario: email, canal: 'EMAIL', modo, estado: 'PENDIENTE', intentos: 0,
    creado_at: new Date(), procesando_at: '', enviado_at: '',
    clave_deduplicacion: clave, error: ''
  };
}

function notificacionV19ConstruirEmail_(ctx, evento, entrega) {
  const movimiento = evento.movimiento_id ? notificacionV19PorId_(ctx, 'Movimientos', 'movimiento_id', evento.movimiento_id) : null;
  const persona = movimiento && movimiento.persona_id ? notificacionV19PorId_(ctx, 'Personas', 'persona_id', movimiento.persona_id) : null;
  const operacion = evento.operacion_id ? notificacionV19PorId_(ctx, 'Operaciones', 'operacion_id', evento.operacion_id) : null;
  const nombre = notificacionV19Texto_(persona && persona.nombre_completo) || 'Persona';
  const nombreOperacion = notificacionV19Texto_(operacion && operacion.nombre) || evento.operacion_id || 'Operación';
  const fecha = notificacionV19FechaTexto_(movimiento && movimiento.fecha_efectiva);
  const codigo = notificacionV19Texto_(movimiento && movimiento.codigo);
  const tipo = notificacionV19Texto_(movimiento && movimiento.tipo);
  const descripcion = {
    ALTA_CREADA: 'Nueva alta', BAJA_CREADA: 'Nueva baja',
    MOVIMIENTO_CANCELADO: 'Movimiento cancelado',
    FECHA_EFECTIVA_CAMBIADA: 'Cambio de fecha',
    MOVIMIENTO_BLOQUEADO_CRITICO: 'Atención · Movimiento bloqueado',
    ALTA_PROXIMA_ACCESOS_PENDIENTES: 'Alta próxima · accesos pendientes',
    BAJA_PROXIMA_ACCESOS_ACTIVOS: 'Baja próxima · accesos activos',
    TAREA_OBLIGATORIA_VENCIDA: 'Tarea obligatoria vencida'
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
  if (fecha) lineas.push('Fecha efectiva: ' + fecha);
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

function notificacionV19EnviarEmail_(entrega, contenido) {
  if (!entrega || entrega.canal !== 'EMAIL' || !notificacionV19Email_(entrega.destinatario)) throw new Error('Destino de correo inválido.');
  MailApp.sendEmail({ to: entrega.destinatario, subject: contenido.subject, body: contenido.textBody });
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
  if (!config.activas) return { disabled: true, enviados: 0, error: '' };
  if (config.problemas.length) return { disabled: false, configuracion_invalida: true, enviados: 0, problemas: config.problemas };
  const limiteSolicitado = Number(opts.limite || NOTIFICACION_V19_MAX_LOTE);
  const limite = Math.max(1, Math.min(NOTIFICACION_V19_MAX_LOTE, isFinite(limiteSolicitado) ? Math.floor(limiteSolicitado) : NOTIFICACION_V19_MAX_LOTE));
  const recuperar = notificacionV19ResolverEnviosAntiguos_(ctx, new Date());
  let enviados = 0, errores = 0, descartadas = 0;
  const enviar = typeof opts.enviarEmail === 'function' ? opts.enviarEmail : notificacionV19EnviarEmail_;
  for (let i = 0; i < limite; i++) {
    const reserva = notificacionV19ReservarEntrega_(ctx, new Date(), config.modo);
    if (!reserva) break;
    let contenido;
    try {
      const evento = notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', reserva.evento_id);
      if (!evento) throw new Error('Evento asociado inexistente.');
      contenido = notificacionV19ConstruirEmail_(ctx, evento, reserva);
    } catch (error) {
      const resultado = notificacionV19FinalizarFallo_(ctx, reserva, error, new Date(), true);
      if (resultado === 'DESCARTADA') descartadas++;
      else if (resultado === 'ERROR') errores++;
      continue;
    }
    try {
      enviar(reserva, contenido);
    } catch (error) {
      const conocido = notificacionV19EsFalloConocido_(error);
      const resultado = conocido
        ? notificacionV19FinalizarFallo_(ctx, reserva, error, new Date(), true)
        : notificacionV19FinalizarEntrega_(ctx, reserva, 'INCIERTA', notificacionV19SanitizarError_(error), new Date()) ? 'INCIERTA' : '';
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
    } catch (_) {
      // Conserva ENVIANDO para recuperación segura como INCIERTA.
    }
  }
  return { disabled: false, limite, enviados, errores, descartadas, enviando_antiguas_resueltas: recuperar.resueltos || 0 };
}

function notificacionV19ReservarEntrega_(ctx, ahora, modo) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return null;
  try {
    ctxInvalidarTablaV18_(ctx, 'Notificaciones');
    const filas = ctxLeerTablaV18_(ctx, 'Notificaciones');
    const elegible = filas.find(n => n.modo === modo && ['PENDIENTE', 'ERROR'].includes(n.estado) && Number(n.intentos || 0) < NOTIFICACION_V19_MAX_INTENTOS);
    if (!elegible) return null;
    const cambios = { estado: 'ENVIANDO', intentos: Number(elegible.intentos || 0) + 1, procesando_at: ahora, error: '' };
    notificacionV19ActualizarFila_(ctx, 'Notificaciones', 'notificacion_id', elegible.notificacion_id, cambios);
    return { ...elegible, ...cambios };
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
  return procesarNotificacionesPendientesV19_();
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
  const materializado = notificacionV19MaterializarEvento_(ctx, creado.evento);
  return { evento_id: creado.evento.evento_id, entregas_creadas: materializado.creadas || 0, modo: 'PRUEBA' };
}
