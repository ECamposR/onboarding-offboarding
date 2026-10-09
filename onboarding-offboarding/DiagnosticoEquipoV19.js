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
