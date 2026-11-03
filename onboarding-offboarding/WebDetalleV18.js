/**
 * Construcción contextual del detalle de movimiento.
 * Los handlers V1.7.3 siguen consultando DB como antes y comparten únicamente
 * el ensamblado puro de la respuesta.
 */

function webExigirMovimientoContextoV18_(ctx, movimientoId) {
  const movimiento = ctxPorIndiceV18_(
    ctx,
    'Movimientos',
    'movimiento_id',
    movimientoId
  );

  if (!movimiento) {
    throw new Error('Movimiento inexistente.');
  }

  return movimiento;
}


function tareaExigirAccesoMovimientoContextoV18_(
  movimiento,
  perfil,
  ctx
) {
  return perfV18Fase_('auth', () => {
    const roles = ['RRHH', 'IT', 'GERENCIA', 'ADMIN'];
    const autorizado = roles.some(rol =>
      authTienePermisoContextoV18_(
        perfil,
        rol,
        movimiento.operacion_id,
        ctx
      )
    );

    if (!autorizado) {
      throw new Error('No tenés acceso a este movimiento.');
    }

    return perfil;
  });
}


function webDetalleMovimientoContextoV18_(
  ctx,
  movimiento,
  movimientoId,
  perfil,
  traza
) {
  tareaExigirAccesoMovimientoContextoV18_(
    movimiento,
    perfil,
    ctx
  );
  webDetalleRegistrarHitoV19_(traza, 'DETAIL_AUTH_CHECKED', {
    estado: 'OK',
    movimiento_terminal: movEstadoTerminalV18_(movimiento.estado)
  });

  return perfV18Fase_(
    'reconstruccionDetalle',
    () => {
      if (movimiento.tipo === 'ONBOARDING') {
        return apiDetalleOnboardingContextoV18_(
          ctx,
          movimientoId,
          perfil,
          traza
        );
      }

      if (movimiento.tipo === 'OFFBOARDING') {
        return apiDetalleOffboardingContextoV18_(
          ctx,
          movimientoId,
          perfil,
          traza
        );
      }

      throw new Error('Tipo de movimiento desconocido.');
    },
    'detailMs'
  );
}


function apiDetalleOnboardingContextoV18_(ctx, movimientoId, perfil, traza) {
  const id = onbTexto_(movimientoId, 100);
  const movimiento = webExigirMovimientoContextoV18_(ctx, id);

  if (movimiento.tipo !== 'ONBOARDING') {
    throw new Error('El movimiento indicado no es un onboarding.');
  }

  tareaExigirAccesoMovimientoContextoV18_(
    movimiento,
    perfil,
    ctx
  );

  return webDetalleConstruirDesdeContextoV18_(
    ctx,
    movimiento,
    id,
    'ONBOARDING',
    traza,
    perfil
  );
}


function apiDetalleOffboardingContextoV18_(ctx, movimientoId, perfil, traza) {
  const id = offTexto_(movimientoId, 100);
  const movimiento = webExigirMovimientoContextoV18_(ctx, id);

  if (movimiento.tipo !== 'OFFBOARDING') {
    throw new Error('El movimiento indicado no es un offboarding.');
  }

  tareaExigirAccesoMovimientoContextoV18_(
    movimiento,
    perfil,
    ctx
  );

  return webDetalleConstruirDesdeContextoV18_(
    ctx,
    movimiento,
    id,
    'OFFBOARDING',
    traza,
    perfil
  );
}


function webDetalleConstruirDesdeContextoV18_(ctx, movimiento, id, tipo, traza, perfil) {
  const persona = ctxPorIndiceV18_(
    ctx,
    'Personas',
    'persona_id',
    movimiento.persona_id
  );

  if (tipo === 'ONBOARDING' && !persona) {
    throw new Error('No se encontró la persona del movimiento.');
  }

  const operacion = ctxPorIndiceV18_(
    ctx,
    'Operaciones',
    'operacion_id',
    movimiento.operacion_id
  );

  if (!operacion) {
    throw new Error('No se encontró la operación.');
  }

  const zona = operacion.zona_horaria || Session.getScriptTimeZone();
  const tareas = ctxFilasPorIndiceV18_(
    ctx,
    'Tareas',
    'movimiento_id',
    id
  ).map(registro => registro.data);
  const accesos = ctxFilasPorIndiceV18_(
    ctx,
    'Accesos',
    'persona_id',
    movimiento.persona_id
  ).map(registro => registro.data);
  const activos = ctxFilasPorIndiceV18_(
    ctx,
    'Activos',
    'persona_id',
    movimiento.persona_id
  ).map(registro => registro.data);

  webDetalleRegistrarHitoV19_(traza, 'DETAIL_RELATIONS_LOADED', {
    estado: 'OK',
    tareas: tareas.length,
    accesos: accesos.length,
    activos: activos.length
  });

  const respuesta = webDetalleRespuestaDesdeDatosV18_(
    movimiento,
    persona,
    zona,
    tareas,
    accesos,
    activos,
    tipo
  );
  if (tipo === 'OFFBOARDING' && salidaEfectivaV19EsMovimientoGestionado_(movimiento)) {
    respuesta.movimiento.flujo_v19_gestionado = true;
    respuesta.movimiento.salida_efectiva_v19_estado = salidaEfectivaV19EstadoResumen_(movimiento);
    respuesta.salida_efectiva_v19_accion = salidaEfectivaV19EstadoAccionUI_(ctx, movimiento, perfil);
  }
  webDetalleRegistrarHitoV19_(traza, 'DETAIL_OBJECT_BUILT', {
    estado: 'OK',
    claves_superiores: Object.keys(respuesta),
    serializable: webDetalleProblemasSerializacionV19_(respuesta).length === 0,
    problemas_serializacion: webDetalleProblemasSerializacionV19_(respuesta).slice(0, 10)
  });
  return respuesta;
}


function webDetalleFechaHoraSerializadaV19_(valor, zona) {
  if (valor instanceof Date) {
    if (isNaN(valor.getTime())) return '';
    return Utilities.formatDate(valor, zona, 'yyyy-MM-dd HH:mm:ss');
  }
  if (valor == null || valor === '') return '';
  return typeof valor === 'string' ? valor : '';
}


function webDetalleProblemasSerializacionV19_(valor) {
  const problemas = [];
  const visitados = new Set();
  function revisar(actual, ruta) {
    if (actual === undefined) { problemas.push(ruta + ':undefined'); return; }
    if (actual === null || typeof actual === 'string' || typeof actual === 'number' || typeof actual === 'boolean') return;
    if (actual instanceof Date) { problemas.push(ruta + ':Date'); return; }
    if (typeof actual === 'function' || typeof actual === 'symbol' || typeof actual === 'bigint') { problemas.push(ruta + ':' + typeof actual); return; }
    if (typeof actual !== 'object') { problemas.push(ruta + ':' + typeof actual); return; }
    if (visitados.has(actual)) { problemas.push(ruta + ':circular'); return; }
    visitados.add(actual);
    if (!Array.isArray(actual) && Object.getPrototypeOf(actual) !== Object.prototype && Object.getPrototypeOf(actual) !== null) {
      problemas.push(ruta + ':objeto_no_plano');
      visitados.delete(actual);
      return;
    }
    Object.keys(actual).forEach(clave => revisar(actual[clave], ruta + '.' + clave));
    visitados.delete(actual);
  }
  revisar(valor, '$');
  return problemas;
}


function webDetalleRegistrarHitoV19_(traza, hito, datos) {
  if (!traza || !traza.activa) return;
  const registro = {
    diagnostico: 'HISTORICAL_DETAIL_RPC_V19',
    correlacion_id: traza.correlacion_id,
    hito: hito,
    duracion_ms: Date.now() - traza.iniciado,
    movimiento_terminal: traza.movimiento_terminal === true
  };
  Object.keys(datos || {}).forEach(clave => { registro[clave] = datos[clave]; });
  traza.hitos.push(registro);
  try { Logger.log(JSON.stringify(registro)); } catch (error) {}
}


function webDetalleErrorSanitizadoV19_(error) {
  const sanitizar = valor => String(valor || '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, '[id]')
    .replace(/(['"])[^'"\r\n]{1,160}\1/g, '[valor]');
  const mensaje = sanitizar(error && error.message || 'Error no identificado').slice(0, 240);
  const stack = sanitizar(error && error.stack || '').slice(0, 1200);
  return { nombre: String(error && error.name || 'Error').slice(0, 60), mensaje: mensaje, stack: stack };
}


function webDetalleRespuestaDesdeDatosV18_(
  movimiento,
  persona,
  zona,
  tareas,
  accesos,
  activos,
  tipo
) {
  if (!['ONBOARDING', 'OFFBOARDING'].includes(movimiento.tipo) || movimiento.tipo !== tipo) {
    throw new Error('El tipo del movimiento no coincide con el detalle solicitado.');
  }
  const tipoCanonico = movimiento.tipo;
  const esOnboarding = tipoCanonico === 'ONBOARDING';

  const datosMovimiento = {
    movimiento_id: movimiento.movimiento_id,
    codigo: movimiento.codigo,
    tipo: tipoCanonico,
    operacion_id: movimiento.operacion_id,
    departamento_id: movimiento.departamento_id,
    puesto_id: movimiento.puesto_id
  };

  if (esOnboarding) {
    datosMovimiento.perfil = movimiento.perfil;
  }

  datosMovimiento[esOnboarding ? 'fecha_efectiva' : 'fecha_salida'] =
    tareaFechaISOZona_(movimiento.fecha_efectiva, zona);
  datosMovimiento.estado = movimiento.estado;
  // La fecha de cierre forma parte del contrato común del detalle, incluido
  // el detalle inmediato que devuelve la última resolución de una cancelación.
  datosMovimiento.cerrado_at = webDetalleFechaHoraSerializadaV19_(movimiento.cerrado_at, zona);
  datosMovimiento.registrado_at = webDetalleFechaHoraSerializadaV19_(movimiento.registrado_at, zona);
  datosMovimiento.estado_etiqueta =
    tareaEtiquetaMovimiento_(movimiento.estado);
  datosMovimiento.ticket_referencia = movimiento.ticket_referencia || '';
  datosMovimiento.rrhh_email = movimiento.rrhh_email;
  datosMovimiento.it_email = movimiento.it_email;
  datosMovimiento.jefatura_email = movimiento.jefatura_email;
  datosMovimiento.observaciones = movimiento.observaciones || '';
  if (esOnboarding) {
    datosMovimiento.estado_incorporacion = movimiento.estado_incorporacion || 'PENDIENTE';
    datosMovimiento.fecha_incorporacion_real = movimiento.fecha_incorporacion_real
      ? tareaFechaISOZona_(movimiento.fecha_incorporacion_real, zona)
      : '';
    datosMovimiento.incorporacion_confirmada_por = movimiento.incorporacion_confirmada_por || '';
    datosMovimiento.incorporacion_confirmada_at = webDetalleFechaHoraSerializadaV19_(movimiento.incorporacion_confirmada_at, zona);
    datosMovimiento.motivo_cancelacion = movimiento.motivo_cancelacion || '';
    datosMovimiento.detalle_cancelacion = movimiento.detalle_cancelacion || '';
    datosMovimiento.cancelacion_solicitada_at = webDetalleFechaHoraSerializadaV19_(movimiento.cancelacion_solicitada_at, zona);
  }

  return {
    ok: true,
    persona: {
      persona_id: persona.persona_id,
      nombre_completo: persona.nombre_completo,
      correo_corporativo: persona.correo_corporativo || '',
      estado_laboral: persona.estado_laboral
    },
    movimiento: datosMovimiento,
    resumen: tareaResumenEstados_(tareas),
    tareas: tareas.map(tarea => tareaSerializarTarea_(tarea, zona)),
    accesos: accesos.map(acceso => onbSerializarAcceso_(acceso, zona)),
    activos: activos.map(activo => onbSerializarActivo_(activo, zona)),
    cancelacion_seguridad: esOnboarding ? {
      accesos_pendientes: accesos.filter(acceso =>
        acceso.persona_id === movimiento.persona_id &&
        acceso.movimiento_alta_id === movimiento.movimiento_id &&
        onbV19AccesoRequiereRevocacion_(acceso)
      ).length,
      activos_pendientes: activos.filter(activo =>
        activo.persona_id === movimiento.persona_id &&
        activo.movimiento_alta_id === movimiento.movimiento_id &&
        onbV19ActivoRequiereResolucion_(activo)
      ).length
    } : null,
    equipo: esOnboarding
      ? webEquipoEstadoMovimientoV18_(movimiento, activos)
      : { asignado: false, completo: false, identificador_pendiente: false, ambigua: false }
  };
}
