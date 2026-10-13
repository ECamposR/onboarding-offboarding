/** Consulta paginada y limitada por operación para el historial V1.9. */
function webHistorialFechaV19_(valor, operacion) {
  if (valor instanceof Date && !isNaN(valor.getTime())) {
    return Utilities.formatDate(valor, operacion.zona_horaria || Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  const texto = String(valor == null ? '' : valor).trim();
  const iso = texto.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  if (!texto) return '';
  const fecha = new Date(texto);
  return isNaN(fecha.getTime()) ? '' : Utilities.formatDate(fecha, operacion.zona_horaria || Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function webHistorialMovimientoCierreV19_(valor) {
  if (valor instanceof Date && !isNaN(valor.getTime())) return valor.getTime();
  const fecha = new Date(valor);
  return isNaN(fecha.getTime()) ? 0 : fecha.getTime();
}

function webHistorialCierreTextoV19_(valor, operacion) {
  if (valor instanceof Date && !isNaN(valor.getTime())) {
    return Utilities.formatDate(valor, operacion.zona_horaria || Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm');
  }
  return String(valor == null ? '' : valor);
}

function webHistorialMovimientosContextoV19_(ctx, perfil, filtros) {
  const opciones = filtros && typeof filtros === 'object' && !Array.isArray(filtros) ? filtros : {};
  const operacionesVisibles = authOperacionesVisiblesContextoV18_(perfil, ctx);
  const visibles = new Set(operacionesVisibles.map(op => String(op.operacion_id)));
  const operacionesPorId = new Map();
  ctxLeerTablaV18_(ctx, 'Operaciones').filter(op => op.activa === true && visibles.has(String(op.operacion_id))).forEach(op => {
    const id = String(op.operacion_id);
    if (operacionesPorId.has(id)) throw new Error('Se encontraron identificadores duplicados en Operaciones.');
    operacionesPorId.set(id, op);
  });
  const solicitada = String(opciones.operacion_id || '').trim();
  if (solicitada && !operacionesPorId.has(solicitada)) throw new Error('No tenés acceso a esa operación.');

  const tipo = String(opciones.tipo || '').trim().toUpperCase();
  const resultado = String(opciones.resultado || '').trim().toUpperCase();
  if (tipo && !['ONBOARDING', 'OFFBOARDING'].includes(tipo)) throw new Error('Filtro de tipo inválido.');
  if (resultado && !MOV_ESTADOS_TERMINALES_V18_.includes(resultado)) throw new Error('Filtro de resultado inválido.');
  const q = String(opciones.q || '').trim().toLocaleLowerCase().slice(0, 120);
  const desde = String(opciones.desde || '').trim();
  const hasta = String(opciones.hasta || '').trim();
  const fechaValida = valor => {
    if (!valor) return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
    const fecha = new Date(valor + 'T00:00:00Z');
    return !isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
  };
  if (!fechaValida(desde) || !fechaValida(hasta) || (desde && hasta && desde > hasta)) throw new Error('Rango de cierre inválido.');

  const pageInput = Math.floor(Number(opciones.page) || 1);
  const page = Number.isFinite(pageInput) ? Math.max(1, pageInput) : 1;
  const sizeInput = Math.floor(Number(opciones.page_size) || 25);
  const pageSize = Number.isFinite(sizeInput) ? Math.min(50, Math.max(1, sizeInput)) : 25;
  const movimientos = ctxLeerTablaV18_(ctx, 'Movimientos');
  const personas = ctxLeerTablaV18_(ctx, 'Personas');
  const idsMovimiento = new Set();
  movimientos.forEach(m => {
    if (!m.movimiento_id) return;
    if (idsMovimiento.has(m.movimiento_id)) throw new Error('Hay movimientos con identificador duplicado.');
    idsMovimiento.add(m.movimiento_id);
  });
  const personaMap = new Map();
  personas.forEach(persona => {
    if (personaMap.has(persona.persona_id)) throw new Error('Hay personas con identificador duplicado.');
    personaMap.set(persona.persona_id, persona);
  });

  const filtrados = perfV18Fase_('historial_filtro_y_ordenamiento', () => {
    const filas = movimientos.filter(m => {
      if (!movEstadoTerminalV18_(m.estado)) return false;
      if (!operacionesPorId.has(String(m.operacion_id))) return false;
      if (solicitada && m.operacion_id !== solicitada) return false;
      if (tipo && m.tipo !== tipo) return false;
      if (resultado && m.estado !== resultado) return false;
      const cierre = webHistorialFechaV19_(m.cerrado_at, operacionesPorId.get(String(m.operacion_id)));
      if (desde && (!cierre || cierre < desde)) return false;
      if (hasta && (!cierre || cierre > hasta)) return false;
      const persona = personaMap.get(m.persona_id);
      if (!persona) return false;
      if (q && !(String(persona.nombre_completo || '').toLocaleLowerCase().includes(q) || String(m.codigo || '').toLocaleLowerCase().includes(q))) return false;
      return true;
    });
    filas.sort((a, b) => webHistorialMovimientoCierreV19_(b.cerrado_at) - webHistorialMovimientoCierreV19_(a.cerrado_at) || String(b.codigo || '').localeCompare(String(a.codigo || '')));
    return filas;
  }, 'historyFilterMs');
  const total = filtrados.length;
  const pagina = perfV18Fase_('historial_paginacion', () => filtrados.slice((page - 1) * pageSize, page * pageSize), 'historyPageMs');
  const items = perfV18Fase_('historial_construccion_resultado', () => pagina.map(m => {
    const operacion = operacionesPorId.get(String(m.operacion_id));
    const persona = personaMap.get(m.persona_id);
    return {
      movimiento_id: String(m.movimiento_id),
      codigo: String(m.codigo || ''),
      tipo: m.tipo,
      estado: m.estado,
      estado_etiqueta: tareaEtiquetaMovimiento_(m.estado),
      persona: String(persona.nombre_completo || ''),
      operacion_id: String(m.operacion_id),
      operacion: String(operacion.nombre || operacion.operacion_id),
      puesto_id: String(m.puesto_id || ''),
      departamento_id: String(m.departamento_id || ''),
      fecha_efectiva: webHistorialFechaV19_(m.fecha_efectiva, operacion),
      fecha_salida: webHistorialFechaV19_(m.fecha_salida || m.fecha_efectiva, operacion),
      fecha_incorporacion_real: webHistorialFechaV19_(m.fecha_incorporacion_real, operacion),
      cerrado_at: webHistorialCierreTextoV19_(m.cerrado_at, operacion),
      motivo_cancelacion: m.estado === 'CANCELADO' ? String(m.motivo_cancelacion || '') : '',
      detalle_cancelacion: m.estado === 'CANCELADO' ? String(m.detalle_cancelacion || '') : ''
    };
  }), 'historySerializeMs');
  return { ok: true, items, total, page, page_size: pageSize, total_pages: Math.ceil(total / pageSize), has_next: page * pageSize < total, has_previous: page > 1 };
}

function pruebaHistorialMovimientosV19Pura() {
  const originalLeer = ctxLeerTablaV18_;
  const originalVisibles = authOperacionesVisiblesContextoV18_;
  const originalEtiqueta = tareaEtiquetaMovimiento_;
  const ctx = { tablas: {} };
  ctxLeerTablaV18_ = (actual, tabla) => actual.tablas[tabla] || [];
  authOperacionesVisiblesContextoV18_ = (perfil, actual) => actual.operaciones;
  tareaEtiquetaMovimiento_ = estado => estado === 'COMPLETADO' ? 'Completado' : 'Cancelado';
  try {
    const movements = [
      { movimiento_id: 'A1', codigo: 'ONB-003', tipo: 'ONBOARDING', estado: 'COMPLETADO', operacion_id: 'A', persona_id: 'P1', cerrado_at: '2026-10-11T10:00:00Z', fecha_efectiva: '2026-10-10', fecha_incorporacion_real: '2026-10-10', puesto_id: 'DEV' },
      { movimiento_id: 'A2', codigo: 'OFF-002', tipo: 'OFFBOARDING', estado: 'COMPLETADO', operacion_id: 'A', persona_id: 'P2', cerrado_at: '2026-10-12T10:00:00Z' },
      { movimiento_id: 'A3', codigo: 'ONB-002', tipo: 'ONBOARDING', estado: 'CANCELADO', operacion_id: 'A', persona_id: 'P1', cerrado_at: '2026-10-10T10:00:00Z', motivo_cancelacion: 'DECISION_EMPRESA', detalle_cancelacion: 'Decisión comunicada' },
      { movimiento_id: 'B1', codigo: 'ONB-001', tipo: 'ONBOARDING', estado: 'COMPLETADO', operacion_id: 'B', persona_id: 'P3', cerrado_at: '2026-10-12T11:00:00Z' },
      { movimiento_id: 'OPEN', codigo: 'ONB-004', tipo: 'ONBOARDING', estado: 'CANCELACION_EN_PROCESO', operacion_id: 'A', persona_id: 'P1' }
    ];
    ctx.tablas.Movimientos = movements;
    ctx.tablas.Operaciones = [{ operacion_id: 'A', nombre: 'Operación A', zona_horaria: 'UTC', activa: true }];
    ctx.tablas.Personas = [{ persona_id: 'P1', nombre_completo: 'Ada Prueba' }, { persona_id: 'P2', nombre_completo: 'Bea Prueba' }, { persona_id: 'P3', nombre_completo: 'Otra Operación' }];
    ctx.operaciones = [{ operacion_id: 'A', nombre: 'Operación A', zona_horaria: 'UTC' }];
    const perfil = { permisos: [{ rol: 'RRHH', operacion_id: 'A' }] };
    let result = webHistorialMovimientosContextoV19_(ctx, perfil, { page_size: 1 });
    if (result.total !== 3 || result.items.length !== 1 || result.items[0].movimiento_id !== 'A2' || !result.has_next) throw new Error('El historial debe excluir procesos activos/no autorizados y paginar por cierre descendente.');
    result = webHistorialMovimientosContextoV19_(ctx, perfil, { tipo: 'ONBOARDING', resultado: 'CANCELADO', q: 'onb-002' });
    if (result.total !== 1 || result.items[0].estado !== 'CANCELADO' || result.items[0].motivo_cancelacion !== 'DECISION_EMPRESA' || result.items[0].detalle_cancelacion !== 'Decisión comunicada') throw new Error('Filtros de historial incompletos.');
    result = webHistorialMovimientosContextoV19_(ctx, perfil, { desde: '2026-10-12', hasta: '2026-10-12' });
    if (result.total !== 1 || result.items[0].movimiento_id !== 'A2') throw new Error('El rango de cierre no se aplicó correctamente.');
    let denied = false;
    try { webHistorialMovimientosContextoV19_(ctx, perfil, { operacion_id: 'B' }); } catch (error) { denied = /acceso/.test(error.message); }
    if (!denied) throw new Error('El historial debe denegar filtro a operación ajena.');
    ctx.operaciones = [];
    result = webHistorialMovimientosContextoV19_(ctx, { permisos: [] }, {});
    if (result.total !== 0) throw new Error('El historial vacío debe devolver cero registros.');
    ctx.operaciones = [{ operacion_id: 'A', nombre: 'Operación A', zona_horaria: 'UTC' }];
    ctx.tablas.Movimientos = Array.from({ length: 124 }, (_, index) => ({ movimiento_id: 'P' + index, codigo: 'ONB-' + String(index).padStart(3, '0'), tipo: 'ONBOARDING', estado: 'COMPLETADO', operacion_id: 'A', persona_id: 'P1', cerrado_at: new Date(Date.UTC(2026, 0, 1, 0, index)) }));
    result = webHistorialMovimientosContextoV19_(ctx, perfil, { page: 3, page_size: 50 });
    if (result.total !== 124 || result.items.length !== 24 || result.page !== 3 || result.total_pages !== 3 || result.has_next) throw new Error('Paginación de historial grande incorrecta.');
    if (JSON.stringify(result).includes('correo') || JSON.stringify(result).includes('password') || JSON.stringify(result).includes('username')) throw new Error('El listado filtró campos sensibles.');

    const originales = {
      crear: ctxCrearV18_, perfil: authPerfilContextoV18_, perf: perfV18Ejecutar_, adjuntar: perfV18AdjuntarMetricasDB_, flag: PERF_DIAGNOSTICO_V18_ACTUAL_
    };
    let llamadasContexto = 0;
    ctxCrearV18_ = () => { llamadasContexto++; return ctx; };
    authPerfilContextoV18_ = () => perfil;
    perfV18Ejecutar_ = (nombre, callback) => callback();
    perfV18AdjuntarMetricasDB_ = () => {};
    PERF_DIAGNOSTICO_V18_ACTUAL_ = false;
    const apiResult = apiWebListarHistorialMovimientosV19({ page: 1 });
    if (!apiResult.ok || llamadasContexto !== 1) throw new Error('El endpoint debe usar contexto y autenticación del servidor.');
    ctxCrearV18_ = originales.crear; authPerfilContextoV18_ = originales.perfil; perfV18Ejecutar_ = originales.perf;
    perfV18AdjuntarMetricasDB_ = originales.adjuntar; PERF_DIAGNOSTICO_V18_ACTUAL_ = originales.flag;

    const originalTareaMovimiento = tareaMovimiento_;
    const originalExigirOnboarding = onbExigirOnboarding_;
    tareaMovimiento_ = () => ({ movimiento_id: 'TERMINAL', tipo: 'OFFBOARDING', estado: 'COMPLETADO' });
    onbExigirOnboarding_ = () => ({ movimiento_id: 'TERMINAL', tipo: 'ONBOARDING', estado: 'COMPLETADO' });
    let observationRejected = false;
    try { apiWebAgregarObservacionMovimiento({ movimiento_id: 'TERMINAL', observacion: 'No debe guardarse' }); }
    catch (error) { observationRejected = /cerrado/.test(error.message); }
    let onboardingObservationRejected = false;
    try { apiAgregarObservacionOnboarding({ movimiento_id: 'TERMINAL', observacion: 'No debe guardarse' }); }
    catch (error) { onboardingObservationRejected = /cerrado/.test(error.message); }
    tareaMovimiento_ = originalTareaMovimiento;
    onbExigirOnboarding_ = originalExigirOnboarding;
    if (!observationRejected || !onboardingObservationRejected) throw new Error('Los endpoints de observaciones deben rechazar movimientos terminales.');
    return true;
  } finally {
    ctxLeerTablaV18_ = originalLeer;
    authOperacionesVisiblesContextoV18_ = originalVisibles;
    tareaEtiquetaMovimiento_ = originalEtiqueta;
  }
}
