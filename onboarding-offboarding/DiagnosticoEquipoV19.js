/** Diagnóstico manual acotado a un código visible de movimiento; siempre dry-run. */
function diagnosticarEquipoTestBetaV19() {
  const ctx = ctxCrearV18_({ metricas: false });
  const resultado = diagnosticarEquipoPorCodigoV19_(
    ctx,
    'ONB-2026-0005',
    reconciliarTareasEquipoV18_
  );
  Logger.log(JSON.stringify(resultado, null, 2));
  return resultado;
}


/** Repara exclusivamente ON-012 de Test Beta; no aceptar parámetros externos. */
function repararEquipoTestBetaV19() {
  const ctx = ctxCrearV18_({ metricas: false });
  const perfil = authPerfilContextoV18_(ctx);
  const resultado = repararEquipoBetaV19_(ctx, perfil, {
    diagnosticar: diagnosticarEquipoPorCodigoV19_,
    reconciliar: reconciliarTareasEquipoV18_,
    leerContexto: () => ctxCrearV18_({ metricas: false })
  });
  Logger.log(JSON.stringify(resultado, null, 2));
  return resultado;
}


function repararEquipoBetaV19_(ctx, perfil, dependencias) {
  const d = dependencias || {};
  const reconciliar = d.reconciliar || reconciliarTareasEquipoV18_;
  if (!onbEsAdmin_(perfil)) throw new Error('Solo un administrador global puede reparar este registro.');

  const movimientos = ctxLeerTablaV18_(ctx, 'Movimientos').filter(m =>
    m.movimiento_id === 'd278446d-43e6-4876-b176-cd7b3a1e5215');
  if (movimientos.length !== 1) throw new Error('No se confirmó un único movimiento objetivo; no se aplicó ningún cambio.');
  const movimiento = movimientos[0];
  if (movimiento.codigo !== 'ONB-2026-0005' || movimiento.tipo !== 'ONBOARDING' ||
      movimiento.persona_id !== 'a8a77910-0795-418d-a036-6de80a52be5e') {
    throw new Error('La identidad del movimiento o de Test Beta no coincide; no se aplicó ningún cambio.');
  }

  const tareas = ctxFilasPorIndiceV18_(ctx, 'Tareas', 'movimiento_id', movimiento.movimiento_id)
    .filter(f => f.data.codigo_catalogo === 'ON-012');
  if (tareas.length !== 1 || tareas[0].data.tarea_id !== '7a2e7008-5312-4e08-b0b6-17c1cdc9e27d') {
    throw new Error('La identidad de ON-012 no coincide o es ambigua; no se aplicó ningún cambio.');
  }
  const tarea = tareas[0].data;
  if (tarea.estado === 'COMPLETADA') {
    return repararEquipoBetaResultadoV19_('SIN_CAMBIOS', movimiento, tarea, tareaResumenEstados_(
      ctxFilasPorIndiceV18_(ctx, 'Tareas', 'movimiento_id', movimiento.movimiento_id).map(f => f.data)
    ), 0);
  }
  if (tarea.estado !== 'PENDIENTE') throw new Error('ON-012 ya no está PENDIENTE; no se aplicó ningún cambio.');

  const activosPersona = ctxLeerTablaV18_(ctx, 'Activos').filter(a =>
    a.persona_id === movimiento.persona_id && a.estado === 'ASIGNADO' && ONB_TIPOS_EQUIPO.includes(a.tipo_activo));
  if (activosPersona.length !== 1 || activosPersona[0].identificador !== 'EQ02' ||
      !onbEquipoActivoTieneIdentificadorV18_(activosPersona[0], movimiento)) {
    throw new Error('No se confirmó un único equipo EQ02 válido para Test Beta; no se aplicó ningún cambio.');
  }
  const persona = ctxFilasPorIndiceV18_(ctx, 'Personas', 'persona_id', movimiento.persona_id);
  if (persona.length !== 1 || persona[0].data.estado_laboral !== 'ACTIVO') {
    throw new Error('La identidad o el estado laboral de Test Beta cambió; no se aplicó ningún cambio.');
  }

  const diagnosticar = d.diagnosticar || diagnosticarEquipoPorCodigoV19_;
  const plan = diagnosticar(ctx, 'ONB-2026-0005', reconciliar);
  const reparaciones = plan.reconciliacion && plan.reconciliacion.reparaciones || [];
  if (plan.movimiento_id !== movimiento.movimiento_id || !plan.reconciliacion.dryRun ||
      plan.reconciliacion.accion_propuesta !== 'COMPLETAR_ON_012' || plan.reconciliacion.cambios !== 1 ||
      plan.reconciliacion.escrituras !== 0 || reparaciones.length !== 1 ||
      reparaciones[0].tarea_id !== tarea.tarea_id || reparaciones[0].estado_anterior !== 'PENDIENTE' ||
      reparaciones[0].estado_nuevo !== 'COMPLETADA' || !plan.reconciliacion.resumen_resultante ||
      plan.reconciliacion.resumen_resultante.progreso !== 100 ||
      plan.reconciliacion.resumen_resultante.pendientes_obligatorias !== 0 ||
      plan.reconciliacion.estado_movimiento_resultante !== 'COMPLETADO' ||
      plan.persona.estado_laboral !== 'ACTIVO') {
    throw new Error('El plan dry-run no coincide exactamente con la reparación autorizada; no se aplicó ningún cambio.');
  }

  const aplicacion = reconciliar(movimiento.movimiento_id, {
    dryRun: false,
    expected: {
      movimiento_codigo: 'ONB-2026-0005',
      persona_id: 'a8a77910-0795-418d-a036-6de80a52be5e',
      tarea_id: '7a2e7008-5312-4e08-b0b6-17c1cdc9e27d',
      identificador: 'EQ02',
      estado_laboral: 'ACTIVO'
    }
  });
  if (!aplicacion || aplicacion.dry_run || ![0, 1].includes(aplicacion.cambios)) {
    throw new Error('La reconciliación no devolvió un resultado válido.');
  }
  const ctxFinal = d.leerContexto ? d.leerContexto() : ctxCrearV18_({ metricas: false });
  const tareasFinales = ctxFilasPorIndiceV18_(ctxFinal, 'Tareas', 'movimiento_id', movimiento.movimiento_id).map(f => f.data);
  const tareaFinal = tareasFinales.filter(t => t.tarea_id === tarea.tarea_id);
  const movimientoFinal = ctxFilasPorIndiceV18_(ctxFinal, 'Movimientos', 'movimiento_id', movimiento.movimiento_id);
  if (tareaFinal.length !== 1 || tareaFinal[0].estado !== 'COMPLETADA' || movimientoFinal.length !== 1) {
    throw new Error('La verificación posterior no confirma el estado esperado; revisar el registro antes de reintentar.');
  }
  const resumenFinal = tareaResumenEstados_(tareasFinales);
  const personasFinales = ctxFilasPorIndiceV18_(ctxFinal, 'Personas', 'persona_id', movimiento.persona_id);
  if (resumenFinal.progreso !== 100 || resumenFinal.pendientes_obligatorias !== 0 ||
      movimientoFinal[0].data.estado !== 'COMPLETADO' || personasFinales.length !== 1 ||
      personasFinales[0].data.estado_laboral !== 'ACTIVO') {
    throw new Error('La verificación posterior no confirma el resumen esperado de Test Beta; revisar el registro antes de reintentar.');
  }
  const accion = aplicacion.cambios === 1 ? 'RECONCILIACION_APLICADA' : 'SIN_CAMBIOS';
  return repararEquipoBetaResultadoV19_(accion, movimientoFinal[0].data, tareaFinal[0], resumenFinal, aplicacion.cambios);
}


function repararEquipoBetaResultadoV19_(accion, movimiento, tarea, resumen, cambios) {
  return {
    movimiento_codigo: movimiento.codigo,
    movimiento_id: movimiento.movimiento_id,
    accion,
    tarea_codigo: 'ON-012',
    tarea_id: tarea.tarea_id,
    estado_anterior: accion === 'RECONCILIACION_APLICADA' ? 'PENDIENTE' : tarea.estado,
    estado_nuevo: tarea.estado,
    progreso_resultante: resumen.progreso,
    pendientes_resultantes: resumen.pendientes_obligatorias,
    estado_movimiento_resultante: movimiento.estado,
    cambios
  };
}


function diagnosticarEquipoPorCodigoV19_(ctx, codigo, reconciliar) {
  const coincidencias = ctxLeerTablaV18_(ctx, 'Movimientos')
    .filter(m => String(m.codigo || '').trim() === String(codigo || '').trim());
  if (!coincidencias.length) throw new Error('No existe el movimiento con código ' + codigo + '.');
  if (coincidencias.length !== 1) throw new Error('El código ' + codigo + ' identifica más de un movimiento; no se ejecutó reconciliación.');

  const movimiento = coincidencias[0];
  if (movimiento.tipo !== 'ONBOARDING') throw new Error('El código indicado no corresponde a un onboarding.');
  const tareas = ctxFilasPorIndiceV18_(ctx, 'Tareas', 'movimiento_id', movimiento.movimiento_id).map(f => f.data);
  const tareas012 = tareas.filter(t => t.codigo_catalogo === 'ON-012');
  const personaCoincidencias = ctxFilasPorIndiceV18_(ctx, 'Personas', 'persona_id', movimiento.persona_id);
  const persona = personaCoincidencias.length === 1 ? personaCoincidencias[0].data : null;
  const activos = ctxLeerTablaV18_(ctx, 'Activos');
  const activosAsignadosPersona = activos.filter(a =>
    a.persona_id === movimiento.persona_id && a.estado === 'ASIGNADO' && ONB_TIPOS_EQUIPO.includes(a.tipo_activo)
  );
  const plantillas = ctxLeerTablaV18_(ctx, 'Plantillas');
  const auditoria = ctxLeerTablaV18_(ctx, 'Auditoria');
  const operacion = ctxPorIndiceV18_(ctx, 'Operaciones', 'operacion_id', movimiento.operacion_id);
  const zona = operacion && operacion.zona_horaria || Session.getScriptTimeZone();
  const equipoCandidatos = activosAsignadosPersona.map(activo => {
    const eventosAsignacion = auditoria.filter(e => e.entidad === 'ACTIVO' &&
      e.entidad_id === activo.asignacion_id && e.accion === 'ASIGNAR_ACTIVO');
    return {
      tipo: activo.tipo_activo,
      identificador: String(activo.identificador || '').trim(),
      estado: activo.estado,
      fecha_asignacion: diagnosticoEquipoFechaV19_(activo.fecha_asignacion, zona, false),
      persona_coincide: activo.persona_id === movimiento.persona_id,
      movimiento_coincide: activo.movimiento_alta_id === movimiento.movimiento_id,
      identificador_valido: onbEquipoActivoTieneIdentificadorV18_(activo, movimiento),
      descripcion_presente: !!String(activo.descripcion || '').trim(),
      auditoria_asignacion: eventosAsignacion.map(e => diagnosticoEquipoFechaV19_(e.fecha_hora, zona, true))
    };
  });
  const resumen = tareaResumenEstados_(tareas);
  const reconciliacion = (typeof reconciliar === 'function' ? reconciliar : reconciliarTareasEquipoV18_)(
    movimiento.movimiento_id,
    { dryRun: true }
  );
  const tarea = tareas012.length === 1 ? {
    codigo: 'ON-012',
    tarea_id: tareas012[0].tarea_id,
    estado: tareas012[0].estado,
    obligatoria: tareas012[0].obligatoria === true,
    origen: tareas012[0].origen,
    plantilla_confirmada: onbEquipoTareaEsRegistroIdentificadorV18_(tareas012[0], plantillas)
  } : null;
  const planificaCompletar = reconciliacion && reconciliacion.dry_run === true &&
    (reconciliacion.reparaciones || []).some(r => r.codigo === 'ON-012' && r.estado_nuevo === 'COMPLETADA');

  return {
    movimiento_codigo: movimiento.codigo,
    movimiento_id: movimiento.movimiento_id,
    estado_movimiento: movimiento.estado,
    progreso: resumen.progreso,
    tareas_pendientes: resumen.pendientes_obligatorias,
    persona: {
      persona_id: movimiento.persona_id,
      encontrada: !!persona,
      coincidencias: personaCoincidencias.length,
      estado_laboral: persona ? persona.estado_laboral : ''
    },
    tarea,
    tareas_on012: tareas012.length,
    equipos_asignados_persona: activosAsignadosPersona.length,
    equipo: equipoCandidatos.length === 1 ? equipoCandidatos[0] : null,
    equipos_candidatos: equipoCandidatos,
    reconciliacion: {
      dryRun: reconciliacion.dry_run === true,
      tarea_resoluble: !!planificaCompletar,
      accion_propuesta: planificaCompletar ? 'COMPLETAR_ON_012' : 'NINGUNA',
      cambios: Number(reconciliacion.cambios || 0),
      reparaciones: reconciliacion.reparaciones || [],
      motivo: reconciliacion.motivo || '',
      resumen_resultante: reconciliacion.resumen || null,
      estado_movimiento_resultante: reconciliacion.estado_movimiento_resultante || '',
      escrituras: reconciliacion.escrituras === undefined ? 0 : reconciliacion.escrituras
    }
  };
}


function diagnosticoEquipoFechaV19_(valor, zona, conHora) {
  if (valor instanceof Date && !isNaN(valor.getTime())) {
    return Utilities.formatDate(valor, zona || Session.getScriptTimeZone(), conHora ? 'yyyy-MM-dd HH:mm:ss' : 'yyyy-MM-dd');
  }
  const texto = String(valor || '').trim();
  return /^\d{4}-\d{2}-\d{2}/.test(texto) ? texto.slice(0, conHora ? 19 : 10) : '';
}
