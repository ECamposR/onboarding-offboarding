/** Transiciones explícitas de incorporación y cancelación V1.9-E. */
const ONB_V19_MOTIVOS_CANCELACION = Object.freeze([
  'DESISTIMIENTO_PERSONA', 'DECISION_EMPRESA', 'NO_SE_PRESENTO', 'OTRO'
]);

function onbV19ObtenerMovimiento_(id) {
  const filas = dbBuscar_('Movimientos', { movimiento_id: String(id || '').trim() });
  if (filas.length !== 1) throw new Error(filas.length ? 'El movimiento es ambiguo.' : 'Movimiento inexistente.');
  const m = filas[0];
  if (m.tipo !== 'ONBOARDING') throw new Error('La acción solo aplica a onboardings.');
  return m;
}

function onbV19ExigirRRHHAdmin_(movimiento) {
  return authExigirAlguno_(['RRHH', 'ADMIN'], movimiento.operacion_id);
}

function onbV19Operacion_(movimiento) {
  const operacion = dbPorId_('Operaciones', 'operacion_id', movimiento.operacion_id);
  if (!operacion) throw new Error('No se encontró la operación del onboarding.');
  return operacion;
}

function onbV19FechaISO_(valor, zona) {
  let iso;
  if (valor instanceof Date && !isNaN(valor.getTime())) iso = Utilities.formatDate(valor, zona, 'yyyy-MM-dd');
  else iso = String(valor || '').trim();
  if (!notificacionV19FechaISOValida_(iso)) throw new Error('Fecha de incorporación inválida.');
  const fecha = movFecha_(iso);
  return { fecha, iso };
}

function onbV19EventoSeguro_(movimiento, codigo, dedupe, datos) {
  try {
    const ctx = ctxCrearV18_();
    const datosResueltos = typeof datos === 'function' ? datos(ctx) : datos;
    return notificacionV19EncolarNegocioSeguro_(ctx, {
      evento_codigo: codigo, movimiento_id: movimiento.movimiento_id,
      operacion_id: movimiento.operacion_id, dedupe_key: dedupe, datos_json: datosResueltos || {}
    });
  } catch (error) {
    notificacionV19RegistrarFalloEncolado_(error);
    return { ok: false };
  }
}

function onbV19PreparacionResumen_(ctx, movimiento) {
  const tareas = ctxLeerTablaV18_(ctx, 'Tareas').filter(t => t.movimiento_id === movimiento.movimiento_id);
  const obligatoriasPendientes = tareas.filter(t => t.obligatoria === true && !tareaEsResuelta_(t.estado)).length;
  const accesos = ctxLeerTablaV18_(ctx, 'Accesos').filter(a =>
    a.persona_id === movimiento.persona_id && a.movimiento_alta_id === movimiento.movimiento_id
  );
  // La matriz de accesos define el total por sistemas únicos de tareas
  // CREDENCIALES, no por las filas que ya existan en Accesos.
  const sistemasRequeridos = [...new Set(tareas
    .filter(t => t.categoria === 'CREDENCIALES' && t.sistema_id)
    .map(t => String(t.sistema_id)))];
  const accesoPorSistema = new Map(accesos.map(a => [String(a.sistema_id || ''), a]));
  const habilitados = sistemasRequeridos.filter(sistemaId => {
    const acceso = accesoPorSistema.get(sistemaId);
    return acceso && acceso.estado === 'HABILITADO';
  }).length;
  const activos = ctxLeerTablaV18_(ctx, 'Activos').filter(a =>
    a.persona_id === movimiento.persona_id && a.movimiento_alta_id === movimiento.movimiento_id
  );
  const equipo = webEquipoEstadoMovimientoV18_(movimiento, activos);
  const equipoEstado = equipo.ambigua ? 'AMBIGUO' : equipo.completo ? 'ASIGNADO' :
    equipo.identificador_pendiente ? 'IDENTIFICADOR_PENDIENTE' : equipo.asignado ? 'INCOMPLETO' :
      tareas.some(t => ['ON-011', 'ON-012'].includes(t.codigo_catalogo) && !tareaEsResuelta_(t.estado)) ? 'PENDIENTE' : 'NO_REQUERIDO';
  return {
    obligatorias_pendientes_count: obligatoriasPendientes,
    accesos_habilitados_count: habilitados,
    accesos_total_count: sistemasRequeridos.length,
    equipo_estado: equipoEstado
  };
}

function onbV19Auditar_(usuario, movimiento, accion, anterior, nuevo, motivo) {
  return tareaRegistrarAuditoriaSinLock_(usuario, 'MOVIMIENTO', movimiento.movimiento_id, accion, anterior, nuevo, motivo || '');
}

function onbV19Detalle_(id, resultado, eventos) {
  const detalle = apiWebDetalleMovimiento(id);
  if (!detalle || !detalle.movimiento || detalle.movimiento.movimiento_id !== id) {
    throw new Error('La operación quedó registrada, pero no se pudo construir su detalle actualizado.');
  }
  return { ok: true, accion: resultado, eventos: eventos || [], detalle };
}

function apiWebConfirmarIngresoV19(entrada) {
  if (!entrada || typeof entrada !== 'object') throw new Error('Datos de confirmación inválidos.');
  const id = String(entrada.movimiento_id || '').trim();
  let movimiento = onbV19ObtenerMovimiento_(id);
  const perfil = onbV19ExigirRRHHAdmin_(movimiento);
  const operacion = onbV19Operacion_(movimiento);
  const fecha = onbV19FechaISO_(entrada.fecha_real, operacion.zona_horaria || Session.getScriptTimeZone());
  const hoy = calendarioV19HoyOperacion_(ctxCrearV18_(), movimiento.operacion_id, new Date());
  if (fecha.iso > hoy) throw new Error('La fecha real de incorporación no puede ser futura.');
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('El sistema está procesando otra operación.');
  let yaConfirmado = false;
  let fechaProgramada = '';
  try {
    movimiento = onbV19ObtenerMovimiento_(id);
    if (movimiento.estado === 'CANCELADO' || movimiento.estado === 'CANCELACION_EN_PROCESO') throw new Error('No se puede confirmar un onboarding cancelado o en cancelación.');
    fechaProgramada = onbV19FechaISO_(movimiento.fecha_efectiva, operacion.zona_horaria || Session.getScriptTimeZone()).iso;
    const fechaProgramadaEsperada = String(entrada.fecha_programada_esperada || '').trim();
    if (fechaProgramadaEsperada && onbV19FechaISO_(fechaProgramadaEsperada, operacion.zona_horaria || Session.getScriptTimeZone()).iso !== fechaProgramada) {
      throw new Error('La fecha programada cambió. Actualizá el movimiento antes de confirmar.');
    }
    if (movimiento.estado_incorporacion === 'CONFIRMADO') {
      yaConfirmado = true;
    } else {
      if (movimiento.estado_incorporacion === 'NO_SE_PRESENTO') throw new Error('Reprogramá el ingreso antes de confirmar una nueva incorporación.');
      const persona = dbPorId_('Personas', 'persona_id', movimiento.persona_id);
      if (!persona || persona.estado_laboral === 'INACTIVO') throw new Error('La persona no está en estado de preingreso.');
      const anterior = { estado_incorporacion: movimiento.estado_incorporacion || 'PENDIENTE', fecha_efectiva: fechaProgramada };
      tareaActualizarSinLock_('Movimientos', 'movimiento_id', id, {
        estado_incorporacion: 'CONFIRMADO', fecha_incorporacion_real: fecha.fecha,
        incorporacion_confirmada_por: perfil.email, incorporacion_confirmada_at: new Date()
      });
      if (persona.estado_laboral !== 'ACTIVO') {
        tareaActualizarSinLock_('Personas', 'persona_id', persona.persona_id, { estado_laboral: 'ACTIVO' });
        tareaRegistrarAuditoriaSinLock_(perfil.email, 'PERSONA', persona.persona_id, 'CONFIRMAR_INCORPORACION', { estado_laboral: persona.estado_laboral }, { estado_laboral: 'ACTIVO' }, 'Ingreso confirmado por RRHH/ADMIN');
      }
      onbV19Auditar_(perfil.email, movimiento, 'CONFIRMAR_INCORPORACION', anterior, { estado_incorporacion: 'CONFIRMADO', fecha_incorporacion_real: fecha.iso, confirmado_por: perfil.email }, 'Confirmación explícita de incorporación');
      tareaRecalcularMovimientoSinLock_(id, perfil.email, 'Incorporación confirmada');
      SpreadsheetApp.flush();
    }
  } finally { lock.releaseLock(); }
  const movimientoActual = onbV19ObtenerMovimiento_(id);
  const fechaRealRegistrada = onbV19FechaISO_(movimientoActual.fecha_incorporacion_real, operacion.zona_horaria || Session.getScriptTimeZone()).iso;
  const evento = onbV19EventoSeguro_(movimientoActual, 'INGRESO_CONFIRMADO', 'INGRESO_CONFIRMADO:' + id, ctx => ({
    fecha_programada: fechaProgramada,
    fecha_real: fechaRealRegistrada,
    ...onbV19PreparacionResumen_(ctx, movimientoActual)
  }));
  return onbV19Detalle_(id, yaConfirmado ? 'SIN_CAMBIOS' : 'INGRESO_CONFIRMADO', [evento]);
}

function apiWebRegistrarNoPresentacionV19(entrada) {
  const id = String(entrada && entrada.movimiento_id || '').trim();
  let movimiento = onbV19ObtenerMovimiento_(id);
  const perfil = onbV19ExigirRRHHAdmin_(movimiento);
  const operacion = onbV19Operacion_(movimiento);
  let fechaProgramada = onbV19FechaISO_(movimiento.fecha_efectiva, operacion.zona_horaria || Session.getScriptTimeZone()).iso;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('El sistema está procesando otra operación.');
  let duplicado = false;
  try {
    movimiento = onbV19ObtenerMovimiento_(id);
    fechaProgramada = onbV19FechaISO_(movimiento.fecha_efectiva, operacion.zona_horaria || Session.getScriptTimeZone()).iso;
    if (['CANCELADO', 'CANCELACION_EN_PROCESO'].includes(movimiento.estado)) throw new Error('El onboarding está cancelado o en cancelación.');
    if (movimiento.estado_incorporacion === 'CONFIRMADO') throw new Error('La incorporación ya fue confirmada.');
    const fechaActual = onbV19FechaISO_(movimiento.fecha_efectiva, operacion.zona_horaria || Session.getScriptTimeZone()).iso;
    if (calendarioV19HoyOperacion_(ctxCrearV18_(), movimiento.operacion_id, new Date()) < fechaActual) throw new Error('La fecha programada todavía no ha llegado.');
    if (movimiento.estado_incorporacion === 'NO_SE_PRESENTO') duplicado = true;
    else {
      const personaActual = dbPorId_('Personas', 'persona_id', movimiento.persona_id);
      if (personaActual && personaActual.estado_laboral === 'ACTIVO') throw new Error('La persona consta ACTIVO; validá el ingreso antes de registrar que no se presentó.');
      tareaActualizarSinLock_('Movimientos', 'movimiento_id', id, { estado_incorporacion: 'NO_SE_PRESENTO', estado: 'INGRESO_NO_REALIZADO' });
      onbV19Auditar_(perfil.email, movimiento, 'REGISTRAR_NO_PRESENTACION', { estado_incorporacion: movimiento.estado_incorporacion || 'PENDIENTE' }, { estado_incorporacion: 'NO_SE_PRESENTO', fecha_programada: fechaProgramada }, 'La fecha programada llegó y RRHH registró que la persona no se presentó');
      SpreadsheetApp.flush();
    }
  } finally { lock.releaseLock(); }
  const evento = onbV19EventoSeguro_(movimiento, 'INGRESO_NO_REALIZADO', 'INGRESO_NO_REALIZADO:' + id + ':' + fechaProgramada, {});
  return onbV19Detalle_(id, duplicado ? 'SIN_CAMBIOS' : 'NO_SE_PRESENTO', evento ? [evento] : []);
}

function apiWebReprogramarIngresoV19(entrada) {
  if (!entrada || typeof entrada !== 'object') throw new Error('Datos de reprogramación inválidos.');
  const id = String(entrada.movimiento_id || '').trim();
  let movimiento = onbV19ObtenerMovimiento_(id);
  const perfil = onbV19ExigirRRHHAdmin_(movimiento);
  const op = onbV19Operacion_(movimiento);
  const zona = op.zona_horaria || Session.getScriptTimeZone();
  const nueva = onbV19FechaISO_(entrada.fecha_nueva, zona);
  const anteriorIso = onbV19FechaISO_(movimiento.fecha_efectiva, zona).iso;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('El sistema está procesando otra operación.');
  let sinCambios = false;
  let fechaAnteriorAplicada = anteriorIso;
  let transicionId = '';
  try {
    movimiento = onbV19ObtenerMovimiento_(id);
    if (['CANCELADO', 'CANCELACION_EN_PROCESO'].includes(movimiento.estado)) throw new Error('No se puede reprogramar un onboarding cancelado.');
    if (movimiento.estado_incorporacion === 'CONFIRMADO') throw new Error('Una incorporación confirmada requiere un offboarding para cambios posteriores.');
    const desde = onbV19FechaISO_(movimiento.fecha_efectiva, zona).iso;
    fechaAnteriorAplicada = desde;
    if (desde === nueva.iso) { sinCambios = true; }
    if (!sinCambios) {
      transicionId = dbNuevoId_();
      tareaActualizarSinLock_('Movimientos', 'movimiento_id', id, { fecha_efectiva: nueva.fecha, estado_incorporacion: 'PENDIENTE', estado: 'NUEVO' });
      const plantillas = new Map(dbLeer_('Plantillas').map(p => [String(p.plantilla_id), p]));
      const ctxCalendario = ctxCrearV18_();
      dbBuscar_('Tareas', { movimiento_id: id }).forEach(t => {
        if (t.origen !== 'PLANTILLA' || !['PENDIENTE', 'EN_PROCESO', 'BLOQUEADA'].includes(t.estado)) return;
        const p = plantillas.get(String(t.plantilla_id));
        if (!p || p.desfase_dias === '' || p.desfase_dias == null) return;
        const limite = movFechaLimite_(nueva.fecha, p.desfase_dias, ctxCalendario, movimiento.operacion_id);
        if (limite) tareaActualizarSinLock_('Tareas', 'tarea_id', t.tarea_id, { fecha_limite: limite });
      });
      onbV19Auditar_(perfil.email, movimiento, 'REPROGRAMAR_INGRESO', { fecha_efectiva: desde, estado_incorporacion: movimiento.estado_incorporacion || 'PENDIENTE' }, { fecha_efectiva: nueva.iso, estado_incorporacion: 'PENDIENTE', transicion_id: transicionId }, String(entrada.motivo || '').trim().slice(0, 200));
      tareaRecalcularMovimientoSinLock_(id, perfil.email, 'Fecha de ingreso reprogramada');
      SpreadsheetApp.flush();
    } else {
      const auditorias = dbBuscar_('Auditoria', { entidad: 'MOVIMIENTO', entidad_id: id, accion: 'REPROGRAMAR_INGRESO' });
      const ultima = auditorias.filter(a => {
        try { const n = JSON.parse(a.valor_nuevo || '{}'); return n.fecha_efectiva === nueva.iso; } catch (_) { return false; }
      }).sort((a, b) => new Date(b.fecha_hora).getTime() - new Date(a.fecha_hora).getTime())[0];
      if (ultima) {
        try { transicionId = JSON.parse(ultima.valor_nuevo || '{}').transicion_id || ''; } catch (_) {}
      }
    }
  } finally { lock.releaseLock(); }
  let evento = null;
  if (transicionId) {
    const auditoria = dbBuscar_('Auditoria', { entidad: 'MOVIMIENTO', entidad_id: id, accion: 'REPROGRAMAR_INGRESO' })
      .filter(a => { try { return JSON.parse(a.valor_nuevo || '{}').transicion_id === transicionId; } catch (_) { return false; } })[0];
    let anterior = fechaAnteriorAplicada;
    if (auditoria) { try { anterior = JSON.parse(auditoria.valor_anterior || '{}').fecha_efectiva || anterior; } catch (_) {} }
    evento = onbV19EventoSeguro_(movimiento, 'FECHA_EFECTIVA_CAMBIADA', 'FECHA_EFECTIVA_CAMBIADA:' + transicionId, { fecha_anterior: anterior, fecha_nueva: nueva.iso });
  }
  return onbV19Detalle_(id, sinCambios ? 'SIN_CAMBIOS' : 'REPROGRAMADO', evento ? [evento] : []);
}

function onbV19AccesoRequiereRevocacion_(acceso) {
  return !!acceso && ['HABILITADO', 'BAJA_SOLICITADA', 'POR_VERIFICAR'].includes(String(acceso.estado || '').toUpperCase());
}

function onbV19ActivoRequiereResolucion_(activo) {
  return !!activo && ['ASIGNADO', 'PENDIENTE'].includes(String(activo.estado || '').toUpperCase());
}

function onbV19AccesosPendientes_(movimientoId) {
  return dbBuscar_('Accesos').filter(a => a.movimiento_alta_id === movimientoId && onbV19AccesoRequiereRevocacion_(a));
}

function onbV19ActivosPendientes_(movimientoId) {
  return dbBuscar_('Activos').filter(a => a.movimiento_alta_id === movimientoId && onbV19ActivoRequiereResolucion_(a));
}

function onbV19ValidarEstadosSeguridad_(movimientoId) {
  const estadosAcceso = ['REPORTADO', 'HABILITADO', 'BAJA_SOLICITADA', 'REVOCADO', 'POR_VERIFICAR'];
  const estadosActivo = ['ASIGNADO', 'DEVUELTO', 'PENDIENTE', 'NO_ENTREGADO'];
  dbBuscar_('Accesos').filter(a => a.movimiento_alta_id === movimientoId).forEach(a => {
    if (!estadosAcceso.includes(String(a.estado || '').trim().toUpperCase())) {
      throw new Error('No se puede cerrar la cancelación: un acceso tiene un estado no reconocido.');
    }
  });
  dbBuscar_('Activos').filter(a => a.movimiento_alta_id === movimientoId).forEach(a => {
    if (!estadosActivo.includes(String(a.estado || '').trim().toUpperCase())) {
      throw new Error('No se puede cerrar la cancelación: un activo tiene un estado no reconocido.');
    }
  });
}

function onbV19CerrarCancelacionSiLista_(movimiento, usuario) {
  onbV19ValidarEstadosSeguridad_(movimiento.movimiento_id);
  const accesos = onbV19AccesosPendientes_(movimiento.movimiento_id);
  const activos = onbV19ActivosPendientes_(movimiento.movimiento_id);
  if (accesos.length || activos.length) return { cerrado: false, accesos: accesos.length, activos: activos.length };
  tareaActualizarSinLock_('Movimientos', 'movimiento_id', movimiento.movimiento_id, { estado: 'CANCELADO', cerrado_at: new Date() });
  onbV19Auditar_(usuario, movimiento, 'CERRAR_CANCELACION_ONBOARDING', { estado: 'CANCELACION_EN_PROCESO' }, { estado: 'CANCELADO' }, 'Obligaciones de accesos y activos verificadas');
  return { cerrado: true, accesos: 0, activos: 0 };
}

function apiWebSolicitarCancelacionIngresoV19(entrada) {
  const id = String(entrada && entrada.movimiento_id || '').trim();
  let movimiento = onbV19ObtenerMovimiento_(id);
  const perfil = onbV19ExigirRRHHAdmin_(movimiento);
  const motivo = String(entrada.motivo_codigo || '').trim().toUpperCase();
  if (!ONB_V19_MOTIVOS_CANCELACION.includes(motivo)) throw new Error('Seleccioná un motivo válido para cancelar.');
  const detalle = String(entrada.detalle || '').trim().slice(0, 200);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('El sistema está procesando otra operación.');
  let cierre = { cerrado: false, accesos: 0, activos: 0 }, yaCerrado = false;
  try {
    movimiento = onbV19ObtenerMovimiento_(id);
    if (movimiento.estado_incorporacion === 'CONFIRMADO') throw new Error('La persona ya fue incorporada; corresponde gestionar un offboarding.');
    const personaActual = dbPorId_('Personas', 'persona_id', movimiento.persona_id);
    if (personaActual && personaActual.estado_laboral === 'ACTIVO') throw new Error('La persona consta ACTIVO; corresponde confirmar el ingreso y, si aplica, gestionar un offboarding.');
    if (motivo === 'NO_SE_PRESENTO' && movimiento.estado_incorporacion !== 'NO_SE_PRESENTO') throw new Error('Registrá primero que la persona no se presentó antes de usar este motivo.');
    if (movimiento.estado !== 'CANCELADO') onbV19ValidarEstadosSeguridad_(id);
    if (movimiento.estado === 'CANCELADO') {
      yaCerrado = true;
      cierre = { cerrado: true, accesos: 0, activos: 0 };
    } else if (movimiento.estado !== 'CANCELACION_EN_PROCESO') {
      tareaActualizarSinLock_('Movimientos', 'movimiento_id', id, {
        estado: 'CANCELACION_EN_PROCESO', estado_incorporacion: movimiento.estado_incorporacion || 'PENDIENTE',
        motivo_cancelacion: motivo, detalle_cancelacion: detalle,
        cancelacion_solicitada_por: perfil.email, cancelacion_solicitada_at: new Date()
      });
      dbBuscar_('Accesos', { movimiento_alta_id: id }).filter(a => ['HABILITADO', 'BAJA_SOLICITADA', 'POR_VERIFICAR'].includes(a.estado)).forEach(a => {
        const next = { movimiento_cancelacion_id: id };
        if (a.estado === 'HABILITADO') { next.estado = 'BAJA_SOLICITADA'; next.confirmado_por = perfil.email; }
        tareaActualizarSinLock_('Accesos', 'acceso_id', a.acceso_id, next);
        if (a.estado === 'HABILITADO') tareaRegistrarAuditoriaSinLock_(perfil.email, 'ACCESO', a.acceso_id, 'SOLICITAR_BAJA_POR_CANCELACION', { estado: 'HABILITADO' }, { estado: 'BAJA_SOLICITADA', movimiento_id: id }, 'Cancelación de onboarding');
      });
      onbV19Auditar_(perfil.email, movimiento, 'INICIAR_CANCELACION_ONBOARDING', { estado: movimiento.estado, motivo_cancelacion: movimiento.motivo_cancelacion || '' }, { estado: 'CANCELACION_EN_PROCESO', motivo_cancelacion: motivo, detalle_cancelacion: detalle }, 'Cancelación solicitada; seguridad pendiente de verificación');
    }
    if (!yaCerrado) {
      const actualizado = onbV19ObtenerMovimiento_(id);
      cierre = onbV19CerrarCancelacionSiLista_(actualizado, perfil.email);
      SpreadsheetApp.flush();
    }
  } finally { lock.releaseLock(); }
  const eventos = [];
  if (!yaCerrado && movimiento.estado !== 'CANCELADO') eventos.push(onbV19EventoSeguro_(movimiento, 'CANCELACION_INICIADA', 'CANCELACION_INICIADA:' + id, { motivo_codigo: motivo, accesos_pendientes_count: cierre.accesos, activos_pendientes_count: cierre.activos }));
  if (cierre.cerrado) eventos.push(onbV19EventoSeguro_(movimiento, 'MOVIMIENTO_CANCELADO', 'MOVIMIENTO_CANCELADO:' + id, { motivo_codigo: motivo }));
  return onbV19Detalle_(id, yaCerrado ? 'SIN_CAMBIOS' : cierre.cerrado ? 'CANCELADO' : 'CANCELACION_EN_PROCESO', eventos);
}

function apiWebResolverAccesoCancelacionV19(entrada) {
  const id = String(entrada && entrada.movimiento_id || '').trim();
  let movimiento = onbV19ObtenerMovimiento_(id);
  const perfil = authExigirAlguno_(['IT', 'ADMIN'], movimiento.operacion_id);
  const accesoId = String(entrada.acceso_id || '').trim();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('El sistema está procesando otra operación.');
  let cierre;
  try {
    movimiento = onbV19ObtenerMovimiento_(id);
    if (movimiento.estado !== 'CANCELACION_EN_PROCESO') throw new Error('No hay una cancelación en proceso.');
    onbV19ValidarEstadosSeguridad_(id);
    const acceso = dbPorId_('Accesos', 'acceso_id', accesoId);
    if (!acceso || acceso.movimiento_alta_id !== id) throw new Error('El acceso no pertenece a este onboarding.');
    if (acceso.estado !== 'REVOCADO' && !onbV19AccesoRequiereRevocacion_(acceso)) {
      throw new Error('El estado del acceso no permite confirmar una revocación durante la cancelación.');
    }
    if (acceso.estado !== 'REVOCADO') {
      tareaActualizarSinLock_('Accesos', 'acceso_id', accesoId, { estado: 'REVOCADO', movimiento_cancelacion_id: id, fecha_revocacion: new Date(), confirmado_por: perfil.email });
      tareaRegistrarAuditoriaSinLock_(perfil.email, 'ACCESO', accesoId, 'CONFIRMAR_REVOCACION_POR_CANCELACION', { estado: acceso.estado }, { estado: 'REVOCADO', movimiento_id: id }, 'Revocación real confirmada durante cancelación');
    }
    cierre = onbV19CerrarCancelacionSiLista_(movimiento, perfil.email);
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }
  const eventos = cierre.cerrado ? [onbV19EventoSeguro_(movimiento, 'MOVIMIENTO_CANCELADO', 'MOVIMIENTO_CANCELADO:' + id, { motivo_codigo: movimiento.motivo_cancelacion })] : [];
  return onbV19Detalle_(id, cierre.cerrado ? 'CANCELADO' : 'CANCELACION_EN_PROCESO', eventos);
}

function apiWebResolverActivoCancelacionV19(entrada) {
  const id = String(entrada && entrada.movimiento_id || '').trim();
  let movimiento = onbV19ObtenerMovimiento_(id);
  const perfil = authExigirAlguno_(['GERENCIA', 'ADMIN'], movimiento.operacion_id);
  const activoId = String(entrada.asignacion_id || '').trim();
  const resultado = String(entrada.resultado || '').toUpperCase();
  if (!['RECUPERADO', 'NO_ENTREGADO'].includes(resultado)) throw new Error('Indicá si el equipo fue recuperado o nunca se entregó.');
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('El sistema está procesando otra operación.');
  let cierre;
  try {
    movimiento = onbV19ObtenerMovimiento_(id);
    if (movimiento.estado !== 'CANCELACION_EN_PROCESO') throw new Error('No hay una cancelación en proceso.');
    onbV19ValidarEstadosSeguridad_(id);
    const activo = dbPorId_('Activos', 'asignacion_id', activoId);
    if (!activo || activo.movimiento_alta_id !== id || !['ASIGNADO', 'PENDIENTE'].includes(activo.estado)) throw new Error('El activo no está pendiente en este onboarding.');
    tareaActualizarSinLock_('Activos', 'asignacion_id', activoId, {
      estado: resultado === 'RECUPERADO' ? 'DEVUELTO' : 'NO_ENTREGADO',
      fecha_devolucion: resultado === 'RECUPERADO' ? new Date() : '',
      devolucion_confirmada_por: resultado === 'RECUPERADO' ? perfil.email : '',
      movimiento_cancelacion_id: id
    });
    tareaRegistrarAuditoriaSinLock_(perfil.email, 'ACTIVO', activoId, resultado === 'RECUPERADO' ? 'RECUPERAR_ACTIVO_POR_CANCELACION' : 'CONFIRMAR_ACTIVO_NO_ENTREGADO', { estado: activo.estado }, { estado: resultado === 'RECUPERADO' ? 'DEVUELTO' : 'NO_ENTREGADO', movimiento_id: id }, 'Resolución de activo durante cancelación de onboarding');
    cierre = onbV19CerrarCancelacionSiLista_(movimiento, perfil.email);
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }
  const eventos = cierre.cerrado ? [onbV19EventoSeguro_(movimiento, 'MOVIMIENTO_CANCELADO', 'MOVIMIENTO_CANCELADO:' + id, { motivo_codigo: movimiento.motivo_cancelacion })] : [];
  return onbV19Detalle_(id, cierre.cerrado ? 'CANCELADO' : 'CANCELACION_EN_PROCESO', eventos);
}
