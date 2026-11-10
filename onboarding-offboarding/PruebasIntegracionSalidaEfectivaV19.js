/**
 * Integración aislada de salida efectiva V1.9.
 * Usa hojas en memoria y dobles de correo/lock; nunca llama servicios reales.
 */
function pruebaIntegracionCircuitoSalidaEfectivaV19Pura() {
  const assert = (condition, message) => { if (!condition) throw new Error('Integración salida efectiva: ' + message); };
  const tableNames = ['Configuracion', 'Movimientos', 'Personas', 'Operaciones', 'Usuarios', 'Permisos',
    'PerfilesProceso', 'ReglasResponsables', 'ContinuidadAccesos', 'Auditoria', 'ReglasNotificacion',
    'Audiencias', 'MiembrosAudiencia', 'EventosNotificacion', 'Notificaciones', 'Tareas', 'Alertas'];
  const ops = ['SV-SS', 'SV-SA', 'SV-SM', 'MX-AGS', 'MX-GPE', 'MX-01', 'MX-02'];
  const roleByOperation = { 'SV-SS': 'RRHH', 'SV-SA': 'GERENCIA', 'SV-SM': 'GERENCIA',
    'MX-AGS': 'RRHH', 'MX-GPE': 'RRHH', 'MX-01': 'RRHH', 'MX-02': 'RRHH' };
  const records = {
    Configuracion: [
      { clave: 'VERSION_DB', valor: '1.7.0' }, { clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'SI' },
      { clave: 'NOTIFICACIONES_V19_ACTIVAS', valor: 'SI' }, { clave: 'NOTIFICACIONES_V19_MODO', valor: 'PRODUCCION' },
      { clave: 'NOTIFICACIONES_V19_DESDE', valor: '2000-01-01T00:00:00Z' }
    ],
    Movimientos: [{ movimiento_id: 'M-INTEGRACION', codigo: 'OFF-TEST-01', persona_id: 'P-INTEGRACION',
      tipo: 'OFFBOARDING', operacion_id: 'SV-SS', estado: 'EN_BAJA', fecha_efectiva: '2026-10-20',
      perfil_proceso_id: 'PP-SV-SS', procedimiento_snapshot_json: JSON.stringify({ schema: 1,
        perfil_proceso_id: 'PP-SV-SS', operacion_id: 'SV-SS', tipo_movimiento: 'OFFBOARDING' }),
      fecha_salida_real_confirmada: '', salida_efectiva_confirmada_por_usuario_id: '',
      salida_efectiva_confirmada_por_email: '', salida_efectiva_confirmada_at: '' }],
    Personas: [{ persona_id: 'P-INTEGRACION', nombre_completo: 'Fixture aislado', estado_laboral: 'ACTIVO' }],
    Operaciones: ops.map(id => ({ operacion_id: id, activa: true, perfil_proceso_id: 'PP-' + id,
      zona_horaria: 'America/El_Salvador', nombre: id })),
    Usuarios: [{ usuario_id: 'U-ACTOR', email: 'actor@example.test', activo: true },
      { usuario_id: 'U-IT', email: 'it@example.test', activo: true }],
    Permisos: [
      ...ops.map(id => ({ email: 'actor@example.test', rol: roleByOperation[id], operacion_id: id })),
      ...ops.map(id => ({ email: 'it@example.test', rol: 'IT', operacion_id: id }))
    ],
    PerfilesProceso: ops.map(id => ({ perfil_proceso_id: 'PP-' + id, activo: true })),
    ReglasResponsables: [{ operacion_id: 'SV-SS', accion: 'CONFIRMAR_SALIDA_EFECTIVA', rol_responsable: 'RRHH',
      seleccion_manual: false, alcance_tipo: 'OPERACION', alcance_id: 'SV-SS', activo: true, hereda_de_accion: '' }],
    ContinuidadAccesos: [], Auditoria: [],
    ReglasNotificacion: ops.map(operationId => ({ regla_id: 'R-IT-' + operationId, evento_codigo: 'SALIDA_EFECTIVA_CONFIRMADA',
      destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'A-IT', operacion_id: operationId, canal: 'EMAIL', activo: true })),
    Audiencias: [{ audiencia_id: 'A-IT', codigo: 'IT', nombre: 'IT fixture', activo: true }],
    MiembrosAudiencia: [{ miembro_id: 'MI-IT', audiencia_id: 'A-IT', email: 'it@example.test',
      alcance_tipo: 'GLOBAL', operacion_id: '', activo: true }],
    EventosNotificacion: [], Notificaciones: [], Tareas: [], Alertas: []
  };
  records.Movimientos.push({ ...records.Movimientos[0], movimiento_id: 'M-WRAPPER', codigo: 'OFF-TEST-02', persona_id: 'P-WRAPPER' });
  records.Personas.push({ persona_id: 'P-WRAPPER', nombre_completo: 'Fixture de wrapper', estado_laboral: 'ACTIVO' });
  const sheets = {};
  tableNames.forEach(table => {
    const matrix = [DB[table], ...records[table].map(record => DB[table].map(column =>
      record[column] == null ? '' : record[column]))];
    sheets[table] = ctxPruebaHojaDBV18_(matrix);
  });
  tableNames.forEach(table => {
    const baseGetRange = sheets[table].getRange;
    sheets[table].getRange = (row, col, height, width) => {
      const range = baseGetRange(row, col, height, width);
      range.getFormulas = () => Array.from({ length: height }, () => Array(width).fill(''));
      return range;
    };
  });
  const eventGetRange = sheets.EventosNotificacion.getRange;
  sheets.EventosNotificacion.getRange = (row, col, height, width) => {
    const range = eventGetRange(row, col, height, width);
    range.getDataValidation = () => ({ getCriteriaType: () => 'VALUE_IN_LIST',
      getCriteriaValues: () => [NOTIFICACION_V19_EVENTOS, true] });
    return range;
  };
  const ctx = ctxCrearV18_({ esquemas: Object.fromEntries(tableNames.map(table => [table, DB[table]])),
    spreadsheetFactory: () => ({ getSheetByName: name => sheets[name] || null }) });
  const profile = { usuario_id: 'U-ACTOR', email: 'actor@example.test', roles: ['RRHH'],
    permisos: [{ rol: 'RRHH', operacion_id: 'SV-SS' }] };
  const saved = { gate: notificacionV19SalidaDespachoHabilitado_, ids: dbNuevoId_, auth: authExigirAdminGlobal_,
    createContext: ctxCrearV18_, insert: notificacionV19InsertarFilasLogicas_, worker: procesarNotificacionesPendientesV19_,
    circuitBarrier: salidaEfectivaV19BarreraAbierta_, profile: authPerfilContextoV18_ };
  let generatedId = 0;
  try {
    dbNuevoId_ = () => 'INT-DELIVERY-' + (++generatedId);
    // Test-local override only. Production constant and flags are never changed.
    notificacionV19SalidaDespachoHabilitado_ = () => true;

    const confirmation = salidaEfectivaV19ConfirmarEnContexto_(ctx, 'M-INTEGRACION', '2026-10-28', profile,
      new Date('2026-10-28T18:00:00Z'));
    assert(confirmation.decision === 'CONFIRMADA', 'el core real acepta confirmación autorizada');
    assert(ctxPorIndiceV18_(ctx, 'Personas', 'persona_id', 'P-INTEGRACION').estado_laboral === 'INACTIVO',
      'la transición laboral queda auditada por el core, sin cerrar el movimiento');
    assert(ctxPorIndiceV18_(ctx, 'Movimientos', 'movimiento_id', 'M-INTEGRACION').estado === 'EN_BAJA',
      'no se cierra el movimiento');

    // Simula la interrupción tras persistir confirmación y antes del productor.
    const noEventYet = ctxLeerTablaV18_(ctx, 'EventosNotificacion').length === 0;
    assert(noEventYet, 'confirmación persistida no se confunde con evento encolado');
    notificacionV19ActualizarFila_(ctx, 'Configuracion', 'clave', 'PROCEDIMIENTOS_V19_ACTIVO', { valor: 'NO' });
    authExigirAdminGlobal_ = () => ({ usuario_id: 'U-ADMIN', email: 'admin@example.test' });
    ctxCrearV18_ = () => ctx;
    const reconciled = notificacionV19ReconciliarOutboxSalidaEfectivaInterno_();
    const reconciledAgain = notificacionV19ReconciliarOutboxSalidaEfectivaInterno_();
    assert(reconciled.creados === 1 && reconciledAgain.creados === 0 && reconciledAgain.existentes === 1 &&
      reconciledAgain.bloqueados === 0 &&
      ctxLeerTablaV18_(ctx, 'EventosNotificacion').length === 1, 'reconciliación recupera outbox ausente sin duplicar: ' + JSON.stringify({ reconciled, reconciledAgain }));
    const event = ctxLeerTablaV18_(ctx, 'EventosNotificacion')[0];
    assert(event.evento_id === 'EV19:SALIDA_EFECTIVA:M-INTEGRACION' &&
      event.dedupe_key === 'NEGOCIO:SALIDA_EFECTIVA:M-INTEGRACION', 'identidad de evento y clave de negocio son deterministas');

    // Materialización parcial: las entregas se escriben, el handler falla antes de cerrar el evento.
    let interrupted = false;
    notificacionV19InsertarFilasLogicas_ = function(context, table, rows) {
      const written = saved.insert(context, table, rows);
      if (table === 'Notificaciones' && !interrupted) {
        interrupted = true;
        throw new Error('fixture: fallo después de insertar entregas');
      }
      return written;
    };
    let mockMailCalls = 0;
    procesarNotificacionesPendientesV19_ = options => saved.worker({ ...options,
      enviarEmail: (delivery, content) => { mockMailCalls++; assert(delivery.destinatario === 'it@example.test' &&
        content.textBody.includes('no acredita que las cuentas estén desactivadas'), 'mensaje simulado a IT mantiene el alcance'); } });
    const partialCycle = procesarCicloNotificacionesV19({ ctx });
    notificacionV19InsertarFilasLogicas_ = saved.insert;
    assert(partialCycle.errores === 1 && ctxPorIndiceV18_(ctx, 'EventosNotificacion', 'evento_id', event.evento_id).estado === 'ERROR' &&
      ctxLeerTablaV18_(ctx, 'Notificaciones').length === 1, 'ciclo real selecciona y materializa; el fallo parcial deja entrega deduplicable y evento ERROR');
    notificacionV19ActualizarFila_(ctx, 'Configuracion', 'clave', 'PROCEDIMIENTOS_V19_ACTIVO', { valor: 'NO' });
    notificacionV19ActualizarFila_(ctx, 'Configuracion', 'clave', 'NOTIFICACIONES_V19_ACTIVAS', { valor: 'NO' });
    // La reconciliación administrativa exige circuito cerrado; solo se simula el cambio en este fixture.
    salidaEfectivaV19BarreraAbierta_ = () => false;
    const recovered = notificacionV19RecuperarEventoErrorSalidaInterno_(event.evento_id);
    assert(recovered.ok && recovered.estado === 'RECUPERADA_Y_VERIFICADA' && recovered.correo_enviado === false &&
      ctxLeerTablaV18_(ctx, 'Auditoria').some(row => row.accion === NOTIFICACION_V19_RECUPERAR_SALIDA_DONE_ACTION_),
      'recuperación real verificable cierra solo la materialización sin envío');
    const recoveryAgain = notificacionV19RecuperarEventoErrorSalidaInterno_(event.evento_id);
    assert(recoveryAgain.estado === 'YA_RECUPERADA', 'reintento de recuperación es idempotente');

    salidaEfectivaV19BarreraAbierta_ = saved.circuitBarrier;
    notificacionV19ActualizarFila_(ctx, 'Configuracion', 'clave', 'PROCEDIMIENTOS_V19_ACTIVO', { valor: 'SI' });
    notificacionV19ActualizarFila_(ctx, 'Configuracion', 'clave', 'NOTIFICACIONES_V19_ACTIVAS', { valor: 'SI' });
    const cycle = procesarCicloNotificacionesV19({ ctx });
    assert(cycle.materializados === 0 && cycle.entregas.enviados === 1 && mockMailCalls === 1 &&
      ctxLeerTablaV18_(ctx, 'Notificaciones').length === 1, 'ciclo real recuperado despacha una entrega deduplicada tras recuperación ERROR: ' +
      JSON.stringify({ cycle, mockMailCalls, deliveries: ctxLeerTablaV18_(ctx, 'Notificaciones') }));
    assert(ctxPorIndiceV18_(ctx, 'EventosNotificacion', 'evento_id', event.evento_id).estado === 'PROCESADO',
      'PROCESADO representa materialización');
    assert(ctxPorIndiceV18_(ctx, 'Notificaciones', 'notificacion_id', ctxLeerTablaV18_(ctx, 'Notificaciones')[0].notificacion_id).estado === 'ENVIADA',
      'worker real registra ENVIADA tras el retorno del mock de MailApp');
    const secondCycle = procesarCicloNotificacionesV19({ ctx });
    assert(secondCycle.entregas.enviados === 0 && mockMailCalls === 1, 'segundo ciclo no duplica correo');

    const resolvedCounts = ops.map(operationId => {
      const resolution = notificacionV19ResolverAudienciaITSalida_(ctx,
        { evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, operacion_id: operationId });
      return { operacion_id: operationId, destinatarios: resolution.destinatarios.length,
        errores: resolution.errores || [] };
    });
    assert(resolvedCounts.every(item => item.destinatarios === 1 && item.errores.length === 0),
      'la audiencia y el permiso IT central cubren las siete operaciones en el resolver real');

    const ordinary = Array.from({ length: 25 }, (_, i) => ({ evento_id: 'ORD-' + i,
      evento_codigo: 'ALTA_CREADA', creado_en: new Date(Date.UTC(2020, 0, i + 1)) }));
    const urgent = Array.from({ length: 10 }, (_, i) => ({ evento_id: 'URG-' + i,
      evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, creado_en: new Date(Date.UTC(2026, 0, i + 1)) }));
    const selected = notificacionV19OrdenarEventosCola_([...ordinary, ...urgent], 20);
    assert(selected.length === 20 && selected.filter(item => item.evento_codigo !== NOTIFICACION_V19_SALIDA_EVENTO_).length >= 2,
      'selección ponderada limita el lote y atiende ordinarios con una cola mixta');
    assert(selected.slice(0, 4).map(item => item.evento_codigo).filter(code => code !== NOTIFICACION_V19_SALIDA_EVENTO_).length === 1,
      'un evento ordinario recibe servicio después de tres prioritarios');

    // Separate synthetic deliveries exercise known provider failure versus ambiguous transport result.
    const beforeMail = mockMailCalls;
    procesarNotificacionesPendientesV19_ = saved.worker;
    const failures = [
      { known: true, error: Object.assign(new Error('quota exceeded'), { notificacionV19KnownFailure: true }), expected: 'ERROR' },
      { known: false, error: new Error('ambiguous transport result'), expected: 'INCIERTA' }
    ];
    const retryStates = failures.map((scenario, index) => {
      const targetEvent = { ...event, evento_id: 'EV-FAIL-' + index };
      const delivery = { ...notificacionV19CrearEntregaObjeto_(targetEvent, 'it@example.test', 'PRODUCCION'),
        notificacion_id: 'FAIL-DELIVERY-' + index };
      const targetEventRow = { ...event, evento_id: targetEvent.evento_id, estado: 'PROCESADO', dedupe_key: 'NEGOCIO:FAIL:' + index };
      ctxInsertarFilasV18_(ctx, 'EventosNotificacion', [targetEventRow]);
      ctxInsertarFilasV18_(ctx, 'Notificaciones', [delivery]);
      procesarNotificacionesPendientesV19_({ ctx, limite: 1, enviarEmail: () => { throw scenario.error; } });
      const state = ctxPorIndiceV18_(ctx, 'Notificaciones', 'notificacion_id', delivery.notificacion_id).estado;
      notificacionV19ActualizarFila_(ctx, 'Notificaciones', 'notificacion_id', delivery.notificacion_id, { estado: 'DESCARTADA' });
      return state;
    });
    assert(retryStates[0] === 'ERROR' && retryStates[1] === 'INCIERTA' && mockMailCalls === beforeMail,
      'errores conocidos y ambiguos mantienen su semántica sin MailApp real');
    assert(ctxLeerTablaV18_(ctx, 'Auditoria').filter(row => row.accion === 'CONFIRMAR_SALIDA_EFECTIVA').length === 1,
      'la integración deja una auditoría de confirmación');
    // Recorre el wrapper operativo real en un segundo movimiento ficticio. Con notificaciones NO,
    // debe crear el outbox PENDIENTE sin materializar ni enviar mensajes.
    notificacionV19ActualizarFila_(ctx, 'Configuracion', 'clave', 'NOTIFICACIONES_V19_ACTIVAS', { valor: 'NO' });
    ctxCrearV18_ = () => ctx;
    authPerfilContextoV18_ = () => profile;
    const wrapperResult = salidaEfectivaV19ConfirmarInterno_('M-WRAPPER', '2026-10-28');
    const wrapperEventId = 'EV19:SALIDA_EFECTIVA:M-WRAPPER';
    const wrapperAuditCount = ctxLeerTablaV18_(ctx, 'Auditoria').length;
    const wrapperRepeat = salidaEfectivaV19ConfirmarInterno_('M-WRAPPER', '2026-10-28');
    const wrapperEvent = notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', wrapperEventId);
    assert(wrapperResult.decision === 'CONFIRMADA' && wrapperResult.evento_encolado === true &&
      wrapperRepeat.decision === 'YA_CONFIRMADA' && wrapperRepeat.evento_encolado === true &&
      ctxLeerTablaV18_(ctx, 'EventosNotificacion').filter(item => item.evento_id === wrapperEventId).length === 1 &&
      wrapperEvent.estado === 'PENDIENTE' && ctxLeerTablaV18_(ctx, 'Notificaciones').every(item => item.movimiento_id !== 'M-WRAPPER') &&
      ctxLeerTablaV18_(ctx, 'Auditoria').length === wrapperAuditCount &&
      ctxPorIndiceV18_(ctx, 'Personas', 'persona_id', 'P-WRAPPER').estado_laboral === 'INACTIVO' &&
      ctxPorIndiceV18_(ctx, 'Movimientos', 'movimiento_id', 'M-WRAPPER').estado === 'EN_BAJA' && mockMailCalls === 1,
      'wrapper real persiste y encola una sola vez, sin materializar, cerrar movimiento ni enviar con notificaciones NO');
    return { ok: true, etapas: ['confirmación core', 'reconciliación outbox', 'ciclo de notificaciones y materialización',
      'resolución IT 7 operaciones', 'prioridad', 'worker mock'], correos_mock: mockMailCalls,
      eventos_salida: ctxLeerTablaV18_(ctx, 'EventosNotificacion').filter(row => row.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_).length,
      entregas: ctxLeerTablaV18_(ctx, 'Notificaciones').length, recuperacion_error: 'integrada_con_servicio_interno' };
  } finally {
    notificacionV19SalidaDespachoHabilitado_ = saved.gate;
    dbNuevoId_ = saved.ids;
    authExigirAdminGlobal_ = saved.auth;
    ctxCrearV18_ = saved.createContext;
    notificacionV19InsertarFilasLogicas_ = saved.insert;
    procesarNotificacionesPendientesV19_ = saved.worker;
    salidaEfectivaV19BarreraAbierta_ = saved.circuitBarrier;
    authPerfilContextoV18_ = saved.profile;
  }
}
