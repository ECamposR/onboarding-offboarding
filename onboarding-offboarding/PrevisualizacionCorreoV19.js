/** Previsualización ADMIN de correo de salida efectiva. Solo lee; nunca encola ni envía. */
function previsualizarCorreoSalidaEfectivaV19() {
  authExigirAdminGlobal_();
  const result = {
    solo_lectura: true,
    movimiento: { codigo: 'OFF-2026-0002' },
    asunto: '', modo: '', campos_contenido: [], texto_plano: '', html_tamano_caracteres: 0,
    url_disponible: false,
    url_motivo: 'No existe una URL de movimiento directa y verificada; consultar por código en la aplicación.',
    errores: [], advertencias: [], mailapp_invocado: false
  };
  try {
    const ctx = ctxCrearV18_();
    const movements = ctxLeerTablaV18_(ctx, 'Movimientos').filter(row => row.codigo === 'OFF-2026-0002');
    if (movements.length !== 1) throw new Error(movements.length ? 'movimiento_objetivo_ambiguo' : 'movimiento_objetivo_no_encontrado');
    const movement = movements[0];
    const events = ctxLeerTablaV18_(ctx, 'EventosNotificacion').filter(row =>
      row.movimiento_id === movement.movimiento_id && row.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_);
    if (events.length !== 1) throw new Error(events.length ? 'evento_objetivo_ambiguo' : 'evento_salida_no_encontrado');
    const event = events[0];
    const confirmation = notificacionV19SalidaValidarConfirmacionPersistida_(ctx, movement);
    if (confirmation.estado !== 'CONFIRMACION_COMPLETA') throw new Error('confirmacion_no_verificada');
    const expected = notificacionV19SalidaEventoEsperado_(ctx, confirmation);
    if (!notificacionV19SalidaCoincideEvento_(event, expected)) throw new Error('evento_no_coincide_con_confirmacion');
    const config = notificacionV19Config_(ctx);
    if (!['PRUEBA', 'PRODUCCION'].includes(config.modo) || config.problemas.length) throw new Error('configuracion_de_modo_o_correo_invalida');
    const content = notificacionV19ConstruirEmail_(ctx, event, { modo: config.modo });
    result.movimiento = { codigo: movement.codigo, operacion_id: movement.operacion_id, tipo: movement.tipo };
    result.evento = { codigo: event.evento_codigo, estado: event.estado };
    result.asunto = content.subject;
    result.modo = config.modo;
    result.campos_contenido = content.contentMeta && content.contentMeta.campos_incluidos || [];
    result.texto_plano = content.textBody;
    result.html_tamano_caracteres = String(content.htmlBody || '').length;
    result.advertencias = content.contentMeta && content.contentMeta.avisos || [];
    result.entrega_existente_estado = ctxLeerTablaV18_(ctx, 'Notificaciones')
      .filter(row => row.evento_id === event.evento_id).map(row => row.estado);
    result.confirmacion = 'CONFIRMACION_COMPLETA_VERIFICADA';
    result.evento_estado = event.estado;
  } catch (error) {
    result.errores.push(notificacionV19SanitizarError_(error));
  }
  Logger.log(JSON.stringify(result));
  return result;
}
