/** Diagnóstico puntual, manual y de solo lectura para el detalle histórico. */
function diagnosticarDetalleHistoricoV19() {
  const movimientoId = '754d3849-fa9e-4513-a045-3410c16c53f6';
  const correlacionId = Utilities.getUuid();
  const traza = {
    activa: true,
    correlacion_id: correlacionId,
    iniciado: Date.now(),
    hitos: [],
    movimiento_terminal: false
  };
  const informe = {
    correlacion_id: correlacionId,
    ejecucion: 'EDITOR_MANUAL',
    solo_lectura: true,
    movimiento_id: movimientoId,
    codigo_esperado: 'ONB-2026-0001',
    estado: 'INICIADO',
    hitos: traza.hitos
  };

  try {
    webDetalleRegistrarHitoV19_(traza, 'DETAIL_DIAGNOSTIC_STARTED', { estado: 'INICIO' });
    const ctx = ctxCrearV18_({ metricas: false });
    webDetalleRegistrarHitoV19_(traza, 'DETAIL_CONTEXT_READY', { estado: 'OK' });

    const perfil = authPerfilContextoV18_(ctx);
    const movimiento = webExigirMovimientoContextoV18_(ctx, movimientoId);
    if (movimiento.codigo !== 'ONB-2026-0001') throw new Error('El ID objetivo no corresponde al código esperado.');
    if (!authTienePermisoContextoV18_(perfil, 'ADMIN', movimiento.operacion_id, ctx)) {
      throw new Error('Se requiere ADMIN autorizado para la operación del movimiento.');
    }

    traza.movimiento_terminal = movEstadoTerminalV18_(movimiento.estado);
    webDetalleRegistrarHitoV19_(traza, 'DETAIL_MOVEMENT_FOUND', {
      estado: 'OK',
      movimiento_terminal: traza.movimiento_terminal,
      tipo_movimiento: movimiento.tipo,
      estado_movimiento: movimiento.estado
    });
    informe.operacion_id = movimiento.operacion_id;

    const respuesta = webDetalleMovimientoContextoV18_(ctx, movimiento, movimientoId, perfil, traza);
    const problemas = webDetalleProblemasSerializacionV19_(respuesta);
    informe.estado = 'COMPLETADO';
    informe.autorizado_admin = true;
    informe.movimiento_terminal = traza.movimiento_terminal;
    informe.claves_superiores = Object.keys(respuesta);
    informe.tipo_resultado = respuesta === null ? 'null' : typeof respuesta;
    informe.contrato_completo = !!respuesta && respuesta.ok === true &&
      !!respuesta.movimiento && respuesta.movimiento.movimiento_id === movimientoId &&
      !!respuesta.persona && !!respuesta.resumen && Array.isArray(respuesta.tareas) &&
      Array.isArray(respuesta.accesos) && Array.isArray(respuesta.activos);
    informe.registros_relacionados = respuesta ? {
      tareas: respuesta.tareas.length,
      accesos: respuesta.accesos.length,
      activos: respuesta.activos.length
    } : { tareas: 0, accesos: 0, activos: 0 };
    informe.serializable_google_script_run = problemas.length === 0;
    informe.problemas_serializacion = problemas.slice(0, 20);
    webDetalleRegistrarHitoV19_(traza, 'DETAIL_DIAGNOSTIC_FINISHED', {
      estado: informe.contrato_completo && informe.serializable_google_script_run ? 'OK' : 'REVISAR',
      tipo_resultado: informe.tipo_resultado,
      claves_superiores: informe.claves_superiores,
      tareas: informe.registros_relacionados.tareas,
      accesos: informe.registros_relacionados.accesos,
      activos: informe.registros_relacionados.activos,
      problemas_serializacion: informe.problemas_serializacion
    });
  } catch (error) {
    informe.estado = 'ERROR';
    informe.error = webDetalleErrorSanitizadoV19_(error);
    webDetalleRegistrarHitoV19_(traza, 'DETAIL_DIAGNOSTIC_FAILED', {
      estado: 'ERROR',
      error: informe.error
    });
  }

  informe.hitos = traza.hitos;
  informe.duracion_ms = Date.now() - traza.iniciado;
  Logger.log('DETAIL_DIAGNOSTIC_REPORT ' + JSON.stringify(informe));
  return informe;
}
