/** Suite pura del registro Web de referencia/ticket V1.8. */
function pruebaRegistroTicketV18Pura() {
  const movimiento = {
    movimiento_id: 'M-TICKET', persona_id: 'P-TICKET', tipo: 'ONBOARDING',
    operacion_id: 'OP-TICKET', fecha_efectiva: new Date('2099-02-01T12:00:00Z'),
    estado: 'NUEVO', ticket_referencia: '', cerrado_at: ''
  };
  const tablas = {
    Operaciones: [{ operacion_id: 'OP-TICKET', activa: true, zona_horaria: 'America/El_Salvador' }],
    Movimientos: [movimiento],
    Tareas: [
      ticketFixtureTareaV18_('T-003', 'ON-003', 'PENDIENTE'),
      ticketFixtureTareaV18_('T-004', 'ON-004', 'EN_PROGRESO'),
      { ...ticketFixtureTareaV18_('T-005', 'ON-005-X', 'PENDIENTE'), categoria: 'IT', obligatoria: false }
    ]
  };
  const ctx = ticketContextoPuroV18_(tablas);
  const perfil = {
    email: 'rrhh@example.test',
    permisos: [{ rol: 'RRHH', operacion_id: 'OP-TICKET' }]
  };
  const entrada = {
    movimiento_id: 'M-TICKET', referencia: 'REQ-184',
    ticket_referencia_esperada: '', estado_esperado: 'NUEVO',
    tareas_esperadas: [
      { codigo_catalogo: 'ON-003', estado: 'PENDIENTE' },
      { codigo_catalogo: 'ON-004', estado: 'EN_PROGRESO' }
    ]
  };
  const plan = onbPrepararReferenciaTicketContextoV18_(ctx, entrada, perfil);
  ticketAfirmarV18_(plan.referencia === 'REQ-184', 'referencia registrada');
  ticketAfirmarV18_(plan.tareasActualizadas.length === 2, 'ON-003 y ON-004 completadas');
  ticketAfirmarV18_(plan.tareasActualizadas[0].data.estado === 'COMPLETADA', 'ON-003 se completa');
  ticketAfirmarV18_(plan.tareasActualizadas[0].data.observaciones === 'Solicitud registrada: REQ-184', 'nota ON-003 preservada');
  ticketAfirmarV18_(plan.tareasActualizadas[1].data.observaciones === 'Referencia registrada: REQ-184', 'nota ON-004 preservada');
  ticketAfirmarV18_(plan.delta.movimiento.ticket_referencia === 'REQ-184', 'delta devuelve ticket persistido');
  ticketAfirmarV18_(plan.delta.tareas.length === 2 && plan.delta.resumen.total === 3, 'delta incluye tareas y resumen autoritativo');
  ticketAfirmarV18_(plan.movimiento.estado === 'LISTO_PARA_INGRESO', 'recalcula estado desde las tres tareas');
  ticketAfirmarV18_(plan.eventos.map(e => e.accion).join(',') === [
    'REGISTRAR_REFERENCIA_TICKET',
    'COMPLETAR_TAREA_AUTOMATICA',
    'COMPLETAR_TAREA_AUTOMATICA',
    'CAMBIAR_ESTADO_MOVIMIENTO'
  ].join(','), 'auditorías en el mismo orden funcional');
  ticketAfirmarV18_(!Object.prototype.hasOwnProperty.call(ctx.tables, 'Accesos'), 'Accesos no cargados');
  ticketAfirmarV18_(!Object.prototype.hasOwnProperty.call(ctx.tables, 'Activos'), 'Activos no cargados');
  ticketAfirmarV18_(!Object.prototype.hasOwnProperty.call(ctx.tables, 'Personas'), 'Personas no cargadas cuando la fecha no la requiere');

  const yaResuelta = ticketContextoPuroV18_({
    ...tablas,
    Movimientos: [{ ...movimiento, ticket_referencia: 'REQ-184', estado: 'LISTO_PARA_INGRESO' }],
    Tareas: [
      { ...ticketFixtureTareaV18_('T-003', 'ON-003', 'COMPLETADA'), observaciones: 'Solicitud registrada: REQ-184' },
      { ...ticketFixtureTareaV18_('T-004', 'ON-004', 'COMPLETADA'), observaciones: 'Referencia registrada: REQ-184' },
      { ...ticketFixtureTareaV18_('T-005', 'ON-005-X', 'PENDIENTE'), categoria: 'IT', obligatoria: false }
    ]
  });
  const retry = onbPrepararReferenciaTicketContextoV18_(yaResuelta, {
    ...entrada,
    ticket_referencia_esperada: '',
    estado_esperado: 'NUEVO'
  }, perfil);
  ticketAfirmarV18_(retry.tareasActualizadas.length === 0, 'reintento no modifica tareas ya resueltas');
  ticketAfirmarV18_(retry.eventos.length === 0, 'reintento idempotente no duplica eventos si todo quedó aplicado');

  const sameReferenceUnfinished = ticketContextoPuroV18_({
    ...tablas,
    Movimientos: [{ ...movimiento, ticket_referencia: 'REQ-184' }]
  });
  const completeMissing = onbPrepararReferenciaTicketContextoV18_(sameReferenceUnfinished, {
    ...entrada, ticket_referencia_esperada: '', tareas_esperadas: entrada.tareas_esperadas
  }, perfil);
  ticketAfirmarV18_(completeMissing.tareasActualizadas.length === 2, 'reintento con referencia ya aplicada completa tareas pendientes');

  const singleResolved = ticketContextoPuroV18_({
    ...tablas,
    Tareas: [
      ticketFixtureTareaV18_('T-003', 'ON-003', 'COMPLETADA'),
      ticketFixtureTareaV18_('T-004', 'ON-004', 'PENDIENTE'),
      { ...ticketFixtureTareaV18_('T-005', 'ON-005-X', 'PENDIENTE'), categoria: 'IT', obligatoria: false }
    ]
  });
  const oneRemaining = onbPrepararReferenciaTicketContextoV18_(singleResolved, {
    ...entrada,
    tareas_esperadas: [
      { codigo_catalogo: 'ON-003', estado: 'COMPLETADA' },
      { codigo_catalogo: 'ON-004', estado: 'PENDIENTE' }
    ]
  }, perfil);
  ticketAfirmarV18_(oneRemaining.tareasActualizadas.length === 1 && oneRemaining.tareasActualizadas[0].data.tarea_id === 'T-004', 'tarea ya completada se omite y la otra se completa');

  ticketEsperarErrorV18_(() => onbNormalizarEntradaTicketV18_({ movimiento_id: 'M-TICKET', referencia: '' }), 'referencia del ticket es obligatoria');
  ticketEsperarErrorV18_(() => onbNormalizarEntradaTicketV18_({ movimiento_id: 'M-TICKET', referencia: 'x'.repeat(101) }), 'longitud permitida');
  ticketEsperarErrorV18_(() => onbPrepararReferenciaTicketContextoV18_(ctx, { ...entrada, movimiento_id: 'MISSING' }, perfil), 'Movimiento inexistente');
  ticketEsperarErrorV18_(() => onbPrepararReferenciaTicketContextoV18_(ticketContextoPuroV18_({
    ...tablas, Movimientos: [{ ...movimiento, estado: 'COMPLETADO' }]
  }), entrada, perfil), 'onboarding ya está cerrado');
  ticketEsperarErrorV18_(() => onbPrepararReferenciaTicketContextoV18_(ctx, entrada, {
    email: 'nadie@example.test', permisos: [{ rol: 'RRHH', operacion_id: 'OP-TICKET' }]
  }), 'No sos responsable');
  ticketEsperarErrorV18_(() => onbPrepararReferenciaTicketContextoV18_(ctx, entrada, {
    email: 'rrhh@example.test', permisos: []
  }), 'No tenés acceso');
  const adminGlobal = onbPrepararReferenciaTicketContextoV18_(ticketContextoPuroV18_(tablas), entrada, {
    email: 'admin@example.test', permisos: [{ rol: 'ADMIN', operacion_id: '*' }]
  });
  ticketAfirmarV18_(adminGlobal.referencia === 'REQ-184', 'ADMIN global conserva autorización');

  const movimientoConflicto = { ...movimiento, estado: 'PREPARACION', ticket_referencia: 'REQ-OTHER' };
  ticketEsperarErrorV18_(() => onbTicketValidarVersionEsperadaV18_(
    movimientoConflicto, 'REQ-184', '', 'NUEVO', entrada.tareas_esperadas,
    [ctx._rows.Tareas[0], ctx._rows.Tareas[1]]
  ), 'modificado por otro usuario');
  ticketEsperarErrorV18_(() => onbTicketValidarVersionEsperadaV18_(
    { ...movimiento, ticket_referencia: '', estado: 'NUEVO' }, 'REQ-184', '', 'NUEVO',
    entrada.tareas_esperadas,
    [
      { data: { ...ctx._rows.Tareas[0].data, estado: 'BLOQUEADA' } },
      ctx._rows.Tareas[1]
    ]
  ), 'modificado por otro usuario');
  ticketAfirmarV18_(onbTicketValidarVersionEsperadaV18_(
    { ...movimiento, estado: 'LISTO_PARA_INGRESO', ticket_referencia: 'REQ-184' },
    'REQ-184', '', 'NUEVO', entrada.tareas_esperadas,
    [
      { data: { ...ctx._rows.Tareas[0].data, estado: 'COMPLETADA', observaciones: 'Solicitud registrada: REQ-184' } },
      { data: { ...ctx._rows.Tareas[1].data, estado: 'COMPLETADA', observaciones: 'Referencia registrada: REQ-184' } }
    ]
  ), 'reconoce referencia de intento previo y permite reintento');

  const movimientoEstable = { ...movimiento, ticket_referencia: 'REQ-184' };
  const sinCambio = ticketContextoPuroV18_({
    ...tablas,
    Movimientos: [{ ...movimientoEstable, estado: 'LISTO_PARA_INGRESO' }],
    Tareas: [
      ticketFixtureTareaV18_('T-003', 'ON-003', 'COMPLETADA'),
      ticketFixtureTareaV18_('T-004', 'ON-004', 'COMPLETADA'),
      { ...ticketFixtureTareaV18_('T-005', 'ON-005-X', 'PENDIENTE'), categoria: 'IT', obligatoria: false }
    ]
  });
  const recalculoEstable = onbPrepararReferenciaTicketContextoV18_(sinCambio, {
    ...entrada, ticket_referencia_esperada: 'REQ-184', estado_esperado: 'LISTO_PARA_INGRESO',
    tareas_esperadas: [
      { codigo_catalogo: 'ON-003', estado: 'COMPLETADA' },
      { codigo_catalogo: 'ON-004', estado: 'COMPLETADA' }
    ]
  }, perfil);
  ticketAfirmarV18_(!recalculoEstable.movimientoActualizado, 'recalculo sin cambio no escribe movimiento');

  const personaCtx = ticketContextoPuroV18_({
    ...tablas,
    Movimientos: [{ ...movimiento, fecha_efectiva: new Date('2020-01-01T12:00:00Z'), estado_incorporacion: 'CONFIRMADO' }],
    Personas: [{ persona_id: 'P-TICKET', nombre_completo: 'Prueba', correo_corporativo: '', estado_laboral: 'PREINGRESO' }]
  });
  const activar = onbPrepararReferenciaTicketContextoV18_(personaCtx, entrada, perfil);
  ticketAfirmarV18_(activar.recalculo.personaActualizada.estado_laboral === 'ACTIVO', 'activación por fecha incluida en plan');
  ticketAfirmarV18_(activar.eventos.some(e => e.accion === 'ACTIVAR_PERSONA'), 'auditoría de activación preparada');

  return { ok: true, pruebas: [
    'ticket válido y validación de longitud/vacío',
    'movimiento ausente/cerrado, permiso y responsabilidad',
    'ON-003/ON-004, tareas resueltas y notas automáticas',
    'recalculo con y sin cambio de estado',
    'persona activada solo cuando corresponde',
    'delta autoritativo y auditorías en orden',
    'conflicto concurrente y reconocimiento de reintento',
    'sin cargas contextuales de Accesos ni Activos'
  ] };
}


function ticketContextoPuroV18_(tablas) {
  const ctx = ctxCrearV18_({ metricas: true });
  Object.keys(tablas).forEach(tabla => {
    const registros = tablas[tabla].map((data, indice) => ({ rowNumber: indice + 2, data: { ...data } }));
    ctx.tables[tabla] = registros.map(r => r.data);
    ctx._rows[tabla] = registros;
    ctx.indexes[tabla] = Object.create(null);
    ctx._rowBounds[tabla] = {
      physicalRows: registros.length + 1,
      lastPhysicalRow: registros.length + 1,
      lastContentRow: registros.length + 1,
      lastDataRow: registros.length + 1,
      firstAvailableRow: registros.length + 2
    };
  });
  return ctx;
}


function ticketFixtureTareaV18_(id, codigo, estado) {
  return {
    tarea_id: id, movimiento_id: 'M-TICKET', categoria: 'CREDENCIALES',
    codigo_catalogo: codigo, responsable_email: 'rrhh@example.test', sistema_id: '',
    obligatoria: true, critica_preingreso: false, estado,
    motivo_bloqueo: '', observaciones: '', completado_at: '', completado_por: ''
  };
}


function ticketEsperarErrorV18_(fn, texto) {
  let mensaje = '';
  try { fn(); } catch (e) { mensaje = e.message || ''; }
  if (!mensaje.includes(texto)) throw new Error('Prueba ticket V1.8 falló: esperado ' + texto + ', recibido ' + mensaje);
}


function ticketAfirmarV18_(condicion, nombre) {
  if (!condicion) throw new Error('Prueba ticket V1.8 falló: ' + nombre);
}
