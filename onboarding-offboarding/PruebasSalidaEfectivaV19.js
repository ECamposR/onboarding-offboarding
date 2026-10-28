function pruebaSalidaEfectivaV19Pura() {
  const assert = (ok, message) => { if (!ok) throw new Error('Salida efectiva V1.9: ' + message); };
  const movement = { movimiento_id: 'OFF-FIXTURE', tipo: 'OFFBOARDING', operacion_id: 'SV-SS',
    estado: 'EN_BAJA', fecha_efectiva: '2026-10-20', estado_laboral: 'ACTIVO' };
  const authorization = { comprobada: true, accion: 'CONFIRMAR_SALIDA_EFECTIVA', operacion_id: 'SV-SS',
    usuario_id: 'U-RRHH', email: 'rrhh@example.test', usuario_activo: true,
    permiso_y_alcance_validos: true, rol_resuelto: 'RRHH' };
  const request = { fecha_salida_real: '2026-10-28', hoy_operacion: '2026-10-28' };

  // La fecha prevista ya llegó, pero no constituye por sí sola confirmación ni mutación.
  assert(movement.fecha_efectiva <= request.hoy_operacion && !movement.fecha_salida_real_confirmada,
    'fecha prevista alcanzada permanece sin confirmación explícita');
  const ready = salidaEfectivaV19EvaluarConfirmacionPura_(movement, request, authorization);
  assert(ready.decision === 'LISTA_PARA_PERSISTENCIA_FUTURA' && ready.persistir === false && ready.encolar === false,
    'confirmación autorizada produce únicamente un plan puro');
  assert(ready.fecha_salida_prevista === '2026-10-20' && ready.fecha_salida_real === '2026-10-28' &&
    ready.confirmado_por_usuario_id === 'U-RRHH' && ready.cambios_propuestos.salida_efectiva_confirmada_at,
    'separación entre fecha prevista, fecha real, identidad y timestamp');
  assert(ready.no_cerrar_movimiento && ready.no_completar_tareas && ready.no_cambiar_persona && ready.no_modificar_accesos &&
    ready.no_depende_de_jefatura && movement.estado === 'EN_BAJA' && !movement.fecha_salida_real_confirmada,
    'no cierra ni muta persona, tareas, accesos o jefatura');

  const expectReject = (move, req, auth, label) => {
    let rejected = false;
    try { salidaEfectivaV19EvaluarConfirmacionPura_(move, req, auth); } catch (_) { rejected = true; }
    assert(rejected, label);
  };
  expectReject(movement, request, { ...authorization, permiso_y_alcance_validos: false }, 'rechaza actor sin permiso');
  expectReject(movement, request, { ...authorization, operacion_id: 'SV-SA' }, 'rechaza usuario fuera de operación');
  expectReject(movement, request, { ...authorization, usuario_activo: false }, 'rechaza identidad inactiva');
  expectReject(movement, request, { ...authorization, accion: 'SOLICITAR_BAJA_EXTERNA' }, 'exige la autorización efectiva para la acción exacta');
  expectReject({ ...movement, tipo: 'ONBOARDING' }, request, authorization, 'rechaza movimiento incompatible');
  expectReject({ ...movement, estado: 'CANCELADO' }, request, authorization, 'rechaza movimiento terminal');
  expectReject({ ...movement, estado: 'CANCELACION_EN_PROCESO' }, request, authorization, 'rechaza cancelación en proceso');
  expectReject(movement, { ...request, fecha_salida_real: '2026-10-29' }, authorization, 'rechaza fecha real futura');
  expectReject(movement, { ...request, fecha_salida_real: 'no-fecha' }, authorization, 'rechaza fecha inválida');
  const same = salidaEfectivaV19EvaluarConfirmacionPura_({ ...movement, fecha_salida_real_confirmada: '2026-10-28',
    salida_efectiva_confirmada_por_usuario_id: 'U-RRHH', salida_efectiva_confirmada_at: '2026-10-28T18:00:00Z' }, request, authorization);
  assert(same.decision === 'YA_CONFIRMADA' && same.idempotente && !same.persistir && !same.encolar,
    'repetición idéntica es idempotente');
  expectReject({ ...movement, fecha_salida_real_confirmada: '2026-10-27',
    salida_efectiva_confirmada_por_usuario_id: 'U-OTHER', salida_efectiva_confirmada_at: '2026-10-27T18:00:00Z' }, request, authorization,
    'rechaza confirmación contradictoria');
  // Jefatura pendiente y continuidad solicitada/aprobada no interfieren con este actor; continuidad se devuelve solo como contexto.
  const withoutManager = { ...movement, jefatura_verificacion_estado: 'PENDIENTE_VINCULACION' };
  const pendingContinuity = salidaEfectivaV19EvaluarConfirmacionPura_(withoutManager, request, authorization, { estado: 'SOLICITADA' });
  const approvedContinuity = salidaEfectivaV19EvaluarConfirmacionPura_(withoutManager, request, authorization, { estado: 'AUTORIZADA' });
  assert(pendingContinuity.decision === approvedContinuity.decision && approvedContinuity.decision === 'LISTA_PARA_PERSISTENCIA_FUTURA' &&
    pendingContinuity.continuidad_estado_informativo === 'SOLICITADA' && approvedContinuity.continuidad_estado_informativo === 'AUTORIZADA' &&
    pendingContinuity.no_depende_de_jefatura,
    'salida no depende de jefatura ni de la decisión de continuidad');
  assert(movement.estado === 'EN_BAJA' && movement.estado_laboral === 'ACTIVO' && !movement.cerrado_at,
    'no hay efectos de cierre ni cambios históricos en el fixture');
  return { ok: true, escenarios: 15, persistencia: 'no implementada', notificacion: 'no encolada' };
}
