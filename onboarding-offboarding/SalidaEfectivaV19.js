/**
 * Contrato puro de confirmación de salida efectiva V1.9.
 * No lee Sheets, no autentica usuarios y no persiste ni encola eventos.
 * El futuro servicio debe construir `autorizacion` desde sesión/backend,
 * resolución de ReglasResponsables y permisos vigentes; nunca desde el cliente.
 */
function salidaEfectivaV19FechaISOValida_(value) {
  const text = String(value == null ? '' : value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(text + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

/**
 * Valida la futura confirmación sin mutar el movimiento.
 * autorizacion es una atestación interna producida por backend; este helper
 * no convierte ni eleva permisos y no debe exponerse como endpoint.
 */
function salidaEfectivaV19EvaluarConfirmacionPura_(movimiento, solicitud, autorizacion, contextoContinuidad) {
  const move = movimiento || {};
  const request = solicitud || {};
  const auth = autorizacion || {};
  const reject = message => { throw new Error('Salida efectiva V1.9: ' + message); };
  if (move.tipo !== 'OFFBOARDING') reject('solo se admite un movimiento OFFBOARDING.');
  if (String(move.estado || '').toUpperCase() !== 'EN_BAJA') {
    reject('el movimiento debe estar abierto en EN_BAJA; estados terminales o de cancelación no admiten confirmación.');
  }
  if (!String(move.movimiento_id || '').trim() || !String(move.operacion_id || '').trim()) reject('el movimiento carece de identidad u operación.');

  const actorId = String(auth.usuario_id || '').trim();
  const actorEmail = String(auth.email || '').trim().toLowerCase();
  const role = String(auth.rol_resuelto || '').trim().toUpperCase();
  if (auth.comprobada !== true || auth.accion !== 'CONFIRMAR_SALIDA_EFECTIVA' ||
      auth.operacion_id !== move.operacion_id || auth.usuario_activo !== true ||
      auth.permiso_y_alcance_validos !== true || !actorId || !actorEmail || !role) {
    reject('la identidad autenticada no tiene responsabilidad efectiva y permiso vigente en la operación.');
  }

  const realDate = String(request.fecha_salida_real || '').trim();
  const today = String(request.hoy_operacion || '').trim();
  if (!salidaEfectivaV19FechaISOValida_(realDate) || !salidaEfectivaV19FechaISOValida_(today)) reject('la fecha real o la fecha local de operación no es válida.');
  if (realDate > today) reject('la fecha real de salida no puede estar en el futuro.');

  const storedDate = String(move.fecha_salida_real_confirmada || '').trim();
  const storedActor = String(move.salida_efectiva_confirmada_por_usuario_id || '').trim();
  const storedAt = move.salida_efectiva_confirmada_at || '';
  if (storedDate || storedActor || storedAt) {
    if (storedDate === realDate && storedActor === actorId && storedAt) {
      return { decision: 'YA_CONFIRMADA', idempotente: true, persistir: false, encolar: false,
        movimiento_id: String(move.movimiento_id), operacion_id: String(move.operacion_id),
        fecha_salida_prevista: move.fecha_efectiva || '', fecha_salida_real: realDate,
        confirmado_por_usuario_id: actorId, confirmado_por_email: actorEmail, rol_resuelto: role,
        continuidad_estado_informativo: String((contextoContinuidad || {}).estado || 'NO_INFORMADO') };
    }
    reject('existe una confirmación previa incompatible; requiere revisión administrativa explícita.');
  }

  return { decision: 'LISTA_PARA_PERSISTENCIA_FUTURA', idempotente: false, persistir: false, encolar: false,
    movimiento_id: String(move.movimiento_id), operacion_id: String(move.operacion_id),
    fecha_salida_prevista: move.fecha_efectiva || '', fecha_salida_real: realDate,
    confirmado_por_usuario_id: actorId, confirmado_por_email: actorEmail, rol_resuelto: role,
    continuidad_estado_informativo: String((contextoContinuidad || {}).estado || 'NO_INFORMADO'),
    cambios_propuestos: { fecha_salida_real_confirmada: realDate,
      salida_efectiva_confirmada_por_usuario_id: actorId,
      salida_efectiva_confirmada_por_email: actorEmail,
      salida_efectiva_confirmada_at: 'timestamp generado por backend al confirmar' },
    no_cerrar_movimiento: true, no_completar_tareas: true, no_cambiar_persona: true,
    no_modificar_accesos: true, no_depende_de_jefatura: true };
}
