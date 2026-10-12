/** Sincronización temporal V1.9; reutiliza el preparador de recálculo V1.8. */
const ESTADOS_FECHA_V19_ACTOR = 'SISTEMA_V19';
const ESTADOS_FECHA_V19_MOTIVO = 'Sincronización por fecha efectiva V1.9';

function estadosFechaV19Config_(ctx) {
  const filas = ctxLeerTablaV18_(ctx, 'Configuracion');
  const valor = clave => String(filas.find(f => f.clave === clave)?.valor || '').trim();
  const raw = valor('ESTADOS_LABORALES_V19_AUTO').toUpperCase() || 'NO';
  const problemas = ['SI', 'NO'].includes(raw) ? [] : ['ESTADOS_LABORALES_V19_AUTO debe ser SI o NO.'];
  return { automatico: raw === 'SI', movimientoPrueba: valor('ESTADOS_LABORALES_V19_MOVIMIENTO_PRUEBA'), problemas };
}

function estadosFechaV19FiltrarYPreparar_(ctx, opciones) {
  const opts = opciones || {};
  const ahora = opts.ahora instanceof Date ? opts.ahora : new Date(opts.ahora == null ? Date.now() : opts.ahora);
  const filtro = String(opts.movimiento_id || '').trim();
  const movimientos = ctxLeerTablaV18_(ctx, 'Movimientos');
  const operaciones = ctxLeerTablaV18_(ctx, 'Operaciones');
  const tareas = ctxLeerTablaV18_(ctx, 'Tareas');
  ctxLeerTablaV18_(ctx, 'Personas');
  const movimientosFiltrados = filtro ? movimientos.filter(m => String(m.movimiento_id) === filtro) : movimientos;
  if (filtro && !movimientosFiltrados.length) throw new Error('Estados V1.9: movimiento_id inexistente.');
  const operacionPorId = new Map(operaciones.map(o => [String(o.operacion_id), o]));
  const tareasPorMovimiento = new Map();
  tareas.forEach(t => {
    const id = String(t.movimiento_id || '');
    if (!tareasPorMovimiento.has(id)) tareasPorMovimiento.set(id, []);
    tareasPorMovimiento.get(id).push(t);
  });
  const candidatos = [];
  const problemas = [];
  movimientosFiltrados.forEach(m => {
    if (m.tipo !== 'ONBOARDING' || ['COMPLETADO', 'CANCELADO', 'CANCELACION_EN_PROCESO', 'INGRESO_NO_REALIZADO'].includes(String(m.estado || '').toUpperCase())) return;
    const op = operacionPorId.get(String(m.operacion_id));
    if (!op) { problemas.push({ movimiento_id: m.movimiento_id, tipo: 'operacion_inexistente' }); return; }
    let efectiva, hoy;
    try {
      efectiva = calendarioV19FechaClave_(m.fecha_efectiva, op.zona_horaria || Session.getScriptTimeZone());
      if (!efectiva) { problemas.push({ movimiento_id: m.movimiento_id, tipo: 'fecha_efectiva_vacia' }); return; }
      hoy = calendarioV19HoyOperacion_(ctx, m.operacion_id, ahora);
    } catch (_) {
      problemas.push({ movimiento_id: m.movimiento_id, tipo: 'fecha_o_zona_invalida' });
      return;
    }
    if (hoy < efectiva) return;
    candidatos.push({ movimiento: m, operacion: op, fecha_efectiva: efectiva, hoy });
  });

  // Un mismo preingreso con varios onboardings abiertos es ambiguo. No se
  // emiten dos auditorías de activación para una sola persona.
  const porPersona = new Map();
  candidatos.forEach(c => {
    const id = String(c.movimiento.persona_id || '');
    if (!porPersona.has(id)) porPersona.set(id, []);
    porPersona.get(id).push(c);
  });
  const ambiguos = new Set();
  porPersona.forEach((items, personaId) => {
    if (items.length > 1) {
      items.forEach(c => problemas.push({ movimiento_id: c.movimiento.movimiento_id, tipo: 'varios_onboardings_temporales_para_persona' }));
      ambiguos.add(personaId);
    }
  });

  const planes = [];
  candidatos.forEach(c => {
    if (ambiguos.has(String(c.movimiento.persona_id || ''))) return;
    try {
      const preparado = tareaPrepararRecalculoContextoV18_(
        ctx,
        c.movimiento,
        tareasPorMovimiento.get(String(c.movimiento.movimiento_id)) || [],
        ESTADOS_FECHA_V19_ACTOR,
        ESTADOS_FECHA_V19_MOTIVO,
        ahora
      );
      const persona = preparado.personaFila && preparado.personaFila.data;
      planes.push({
        movimiento_id: c.movimiento.movimiento_id,
        persona_id: c.movimiento.persona_id,
        fecha_efectiva: c.fecha_efectiva,
        hoy_local: c.hoy,
        estado_movimiento_actual: c.movimiento.estado,
        estado_movimiento_nuevo: preparado.movimiento.estado,
        estado_laboral_actual: persona ? persona.estado_laboral : '',
        estado_laboral_nuevo: preparado.personaActualizada ? preparado.personaActualizada.estado_laboral : (persona ? persona.estado_laboral : ''),
        preparado
      });
    } catch (error) {
      problemas.push({ movimiento_id: c.movimiento.movimiento_id, tipo: 'recálculo_no_disponible', error: tareaErrorSanitizadoV19_(error) });
    }
  });
  return { ahora, candidatos: candidatos.length, planes, problemas };
}

function tareaErrorSanitizadoV19_(error) {
  return String(error && error.message || error || 'Error desconocido').replace(/[\r\n\t]+/g, ' ').slice(0, 200);
}

function estadosFechaV19Resumen_(plan, dryRun) {
  const detalle = plan.planes.map(p => ({
    movimiento_id: p.movimiento_id,
    persona_id: p.persona_id,
    fecha_efectiva: p.fecha_efectiva,
    hoy_local: p.hoy_local,
    movimiento: { de: p.estado_movimiento_actual, a: p.estado_movimiento_nuevo },
    estado_laboral: { de: p.estado_laboral_actual, a: p.estado_laboral_nuevo }
  }));
  return {
    dryRun,
    movimientos_elegibles: plan.candidatos,
    transiciones_previstas: detalle.filter(d => d.movimiento.de !== d.movimiento.a || d.estado_laboral.de !== d.estado_laboral.a).length,
    movimientos_actualizables: plan.planes.filter(p => p.preparado.movimientoActualizado).length,
    personas_actualizables: plan.planes.filter(p => p.preparado.personaActualizada).length,
    auditorias_previstas: plan.planes.reduce((n, p) => n + p.preparado.eventos.length, 0),
    problemas: plan.problemas,
    detalle
  };
}

function estadosFechaV19PrepararVista_(ctx, opciones) {
  const opts = opciones || {};
  const config = estadosFechaV19Config_(ctx);
  if (config.problemas.length) throw new Error(config.problemas.join(' '));
  const movimientoId = String(opts.movimiento_id || config.movimientoPrueba || '').trim();
  return estadosFechaV19FiltrarYPreparar_(ctx, { movimiento_id: movimientoId, ahora: opts.ahora });
}

function previsualizarSincronizacionEstadosV19(movimientoId) {
  const ctx = ctxCrearV18_();
  const plan = estadosFechaV19PrepararVista_(ctx, { movimiento_id: movimientoId });
  const resultado = estadosFechaV19Resumen_(plan, true);
  Logger.log(JSON.stringify(resultado, null, 2));
  return resultado;
}

function sincronizarEstadosPorFechaV19_(ctx, opciones) {
  const opts = opciones || {};
  const aplicar = opts.aplicar === true;
  if (aplicar && opts.habilitado !== true) throw new Error('Estados V1.9: sincronización real requiere habilitación explícita.');
  const config = estadosFechaV19Config_(ctx);
  if (config.problemas.length) throw new Error(config.problemas.join(' '));
  const movimientoId = String(opts.movimiento_id || (opts.usar_filtro_config === true ? config.movimientoPrueba : '') || '').trim();
  const instante = opts.ahora instanceof Date ? opts.ahora : new Date(opts.ahora == null ? Date.now() : opts.ahora);
  const inicial = estadosFechaV19FiltrarYPreparar_(ctx, { movimiento_id: movimientoId, ahora: instante });
  if (!aplicar) return estadosFechaV19Resumen_(inicial, true);
  const requiereCommit = inicial.planes.some(p => p.preparado.personaActualizada || p.preparado.movimientoActualizado);
  if (!requiereCommit) {
    const resultado = estadosFechaV19Resumen_(inicial, false);
    resultado.personas_actualizadas = 0;
    resultado.movimientos_actualizados = 0;
    resultado.auditorias_creadas = 0;
    return resultado;
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('Estados V1.9: no se pudo adquirir el lock.');
  try {
    // Otra acción puede haber cambiado tareas mientras se preparaba la vista.
    // Se invalida y recalcula el snapshot completo bajo el mismo ScriptLock.
    ['Movimientos', 'Operaciones', 'Tareas', 'Personas'].forEach(t => ctxInvalidarTablaV18_(ctx, t));
    const vigente = estadosFechaV19FiltrarYPreparar_(ctx, { movimiento_id: movimientoId, ahora: instante });
    const escrituras = { Personas: [], Movimientos: [] };
    const auditorias = [];
    vigente.planes.forEach(p => {
      if (p.preparado.personaActualizada && p.preparado.personaFila) escrituras.Personas.push({ rowNumber: p.preparado.personaFila.rowNumber, data: p.preparado.personaActualizada });
      if (p.preparado.movimientoActualizado && p.preparado.movimientoFila) escrituras.Movimientos.push({ rowNumber: p.preparado.movimientoFila.rowNumber, data: p.preparado.movimientoActualizado });
      auditorias.push(...p.preparado.eventos);
    });
    ['Personas', 'Movimientos'].forEach(tabla => estadosFechaV19EscribirFilas_(ctx, tabla, escrituras[tabla]));
    if (auditorias.length) ctxInsertarFilasV18_(ctx, 'Auditoria', auditorias);
    const resultado = estadosFechaV19Resumen_(vigente, false);
    resultado.personas_actualizadas = escrituras.Personas.length;
    resultado.movimientos_actualizados = escrituras.Movimientos.length;
    resultado.auditorias_creadas = auditorias.length;
    return resultado;
  } finally { lock.releaseLock(); }
}

function estadosFechaV19EscribirFilas_(ctx, tabla, filas) {
  if (!filas.length) return;
  const unicas = new Map(filas.map(f => [f.rowNumber, f.data]));
  const ordenadas = [...unicas.entries()].sort((a, b) => a[0] - b[0]);
  const columnas = ctxCabecerasV18_(ctx, tabla);
  let grupo = [];
  const escribir = () => {
    if (!grupo.length) return;
    ctxEscribirRangoV18_(ctx, tabla, grupo[0][0], 1, grupo.map(([, data]) => columnas.map(c => data[c] == null ? '' : data[c])));
    grupo = [];
  };
  ordenadas.forEach(item => {
    if (grupo.length && item[0] !== grupo[grupo.length - 1][0] + 1) escribir();
    grupo.push(item);
  });
  escribir();
}

function previsualizarSincronizacionEstadosManualV19() {
  return previsualizarSincronizacionEstadosV19();
}

function sincronizarEstadosManualV19() {
  const ctx = ctxCrearV18_();
  const config = estadosFechaV19Config_(ctx);
  if (config.problemas.length) throw new Error(config.problemas.join(' '));
  if (!config.automatico) throw new Error('ESTADOS_LABORALES_V19_AUTO debe ser SI para autorizar escrituras manuales.');
  if (!config.movimientoPrueba) throw new Error('Configure ESTADOS_LABORALES_V19_MOVIMIENTO_PRUEBA para limitar la ejecución manual a un movimiento.');
  const resultado = sincronizarEstadosPorFechaV19_(ctx, { aplicar: true, habilitado: true, movimiento_id: config.movimientoPrueba });
  Logger.log(JSON.stringify(resultado, null, 2));
  return resultado;
}

function mantenimientoDiarioV19(opciones) {
  const ctx = opciones && opciones.ctx || ctxCrearV18_();
  const ahora = opciones && opciones.ahora;
  const resultado = { estados_laborales: { disabled: true }, alertas: { disabled: true }, errores: [] };
  const configEstados = estadosFechaV19Config_(ctx);
  if (configEstados.problemas.length) {
    resultado.estados_laborales = { configuracion_invalida: true, problemas: configEstados.problemas };
    resultado.errores.push('configuración de estados inválida');
  } else if (configEstados.automatico) {
    try { resultado.estados_laborales = sincronizarEstadosPorFechaV19_(ctx, { aplicar: true, habilitado: true, ahora }); }
    catch (error) {
      resultado.estados_laborales = { error: tareaErrorSanitizadoV19_(error) };
      resultado.errores.push('falló sincronización de estados');
      Logger.log('Mantenimiento diario V1.9: falló sincronización de estados (' + tareaErrorSanitizadoV19_(error) + ').');
    }
  }
  try {
    resultado.alertas = alertasV19Evaluar_(ctx, { origen_evento: 'ALERTA', ahora });
  } catch (error) {
    resultado.alertas = { error: tareaErrorSanitizadoV19_(error) };
    resultado.errores.push('falló evaluación de alertas');
    Logger.log('Mantenimiento diario V1.9: falló evaluación de alertas (' + tareaErrorSanitizadoV19_(error) + ').');
  }
  Logger.log(JSON.stringify(resultado, null, 2));
  return resultado;
}
