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
  perfil
) {
  tareaExigirAccesoMovimientoContextoV18_(
    movimiento,
    perfil,
    ctx
  );

  return perfV18Fase_(
    'reconstruccionDetalle',
    () => {
      if (movimiento.tipo === 'ONBOARDING') {
        return apiDetalleOnboardingContextoV18_(
          ctx,
          movimientoId,
          perfil
        );
      }

      if (movimiento.tipo === 'OFFBOARDING') {
        return apiDetalleOffboardingContextoV18_(
          ctx,
          movimientoId,
          perfil
        );
      }

      throw new Error('Tipo de movimiento desconocido.');
    },
    'detailMs'
  );
}


function apiDetalleOnboardingContextoV18_(ctx, movimientoId, perfil) {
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
    'ONBOARDING'
  );
}


function apiDetalleOffboardingContextoV18_(ctx, movimientoId, perfil) {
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
    'OFFBOARDING'
  );
}


function webDetalleConstruirDesdeContextoV18_(ctx, movimiento, id, tipo) {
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

  return webDetalleRespuestaDesdeDatosV18_(
    movimiento,
    persona,
    zona,
    tareas,
    accesos,
    activos,
    tipo
  );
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
  const esOnboarding = tipo === 'ONBOARDING';

  const datosMovimiento = {
    movimiento_id: movimiento.movimiento_id,
    codigo: movimiento.codigo,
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
    datosMovimiento.incorporacion_confirmada_at = movimiento.incorporacion_confirmada_at || '';
    datosMovimiento.motivo_cancelacion = movimiento.motivo_cancelacion || '';
    datosMovimiento.detalle_cancelacion = movimiento.detalle_cancelacion || '';
    datosMovimiento.cancelacion_solicitada_at = movimiento.cancelacion_solicitada_at || '';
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
    equipo: esOnboarding
      ? webEquipoEstadoMovimientoV18_(movimiento, activos)
      : { asignado: false, completo: false, identificador_pendiente: false, ambigua: false }
  };
}
