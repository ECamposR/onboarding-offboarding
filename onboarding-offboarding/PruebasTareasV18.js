/**
 * Pruebas puras de reglas y recálculo contextual de tareas V1.8.
 * No accede a SpreadsheetApp, LockService ni datos reales.
 */
function pruebaCambioTareaV18Pura() {
  const usuario = {
    email: 'responsable@example.test',
    permisos: [{ rol: 'IT', operacion_id: 'OP-1' }]
  };
  const movimiento = tareaFixtureMovimientoV18_();
  const pendiente = tareaFixtureTareaV18_({ estado: 'PENDIENTE' });

  tareaValidarCambioEstadoV18_(pendiente, movimiento, usuario, 'EN_PROCESO', '');
  const iniciar = tareaCalcularCambiosEstadoV18_(
    pendiente, 'EN_PROCESO', '', '', usuario.email, new Date('2026-01-02T12:00:00Z')
  );
  tareaPruebaAfirmarV18_(iniciar.estado === 'EN_PROCESO', 'PENDIENTE a EN_PROCESO');

  const completarPendiente = tareaCalcularCambiosEstadoV18_(
    pendiente, 'COMPLETADA', '', '', usuario.email, new Date('2026-01-02T12:00:00Z')
  );
  tareaPruebaAfirmarV18_(completarPendiente.estado === 'COMPLETADA', 'PENDIENTE a COMPLETADA permitido');
  tareaPruebaAfirmarV18_(completarPendiente.completado_por === usuario.email, 'actor de completado');

  const enProceso = tareaFixtureTareaV18_({ estado: 'EN_PROCESO' });
  tareaValidarCambioEstadoV18_(enProceso, movimiento, usuario, 'COMPLETADA', '');
  tareaPruebaAfirmarV18_(
    tareaCalcularCambiosEstadoV18_(enProceso, 'COMPLETADA', '', '', usuario.email, new Date()).estado === 'COMPLETADA',
    'EN_PROCESO a COMPLETADA'
  );

  let terminalTaskRejected = false;
  try { tareaValidarCambioEstadoV18_(pendiente, { ...movimiento, estado: 'COMPLETADO' }, { email: 'admin@example.test', permisos: [{ rol: 'ADMIN', operacion_id: '*' }] }, 'COMPLETADA', ''); }
  catch (error) { terminalTaskRejected = /cerrado/.test(error.message); }
  tareaPruebaAfirmarV18_(terminalTaskRejected, 'ni ADMIN puede mutar tareas de un movimiento terminal');

  let motivoNoAplica = false;
  try {
    tareaValidarCambioEstadoV18_(pendiente, movimiento, usuario, 'NO_APLICA', '');
  } catch (error) {
    motivoNoAplica = /justificar/.test(error.message);
  }
  tareaPruebaAfirmarV18_(motivoNoAplica, 'motivo obligatorio para NO_APLICA');
  let motivoBloqueo = false;
  try {
    tareaValidarCambioEstadoV18_(pendiente, movimiento, usuario, 'BLOQUEADA', 'x');
  } catch (error) {
    motivoBloqueo = /motivo del bloqueo/.test(error.message);
  }
  tareaPruebaAfirmarV18_(motivoBloqueo, 'motivo obligatorio para bloquear');
  let motivoBloqueoEspacios = false;
  try {
    tareaValidarCambioEstadoV18_(pendiente, movimiento, usuario, 'BLOQUEADA', '   ');
  } catch (error) {
    motivoBloqueoEspacios = /motivo del bloqueo/.test(error.message);
  }
  tareaPruebaAfirmarV18_(motivoBloqueoEspacios, 'motivo de bloqueo compuesto solo por espacios rechazado');
  tareaValidarCambioEstadoV18_(pendiente, movimiento, usuario, 'BLOQUEADA', 'Bloqueo porque falta verificar un sistema.');
  const bloqueoEnProceso = tareaCalcularCambiosEstadoV18_(
    enProceso, 'BLOQUEADA', 'Bloqueo porque falta verificar un sistema.', '', usuario.email, new Date('2026-01-02T12:00:00Z')
  );
  tareaPruebaAfirmarV18_(bloqueoEnProceso.estado === 'BLOQUEADA' &&
    bloqueoEnProceso.motivo_bloqueo === 'Bloqueo porque falta verificar un sistema.',
    'bloquear desde EN_PROCESO conserva el motivo');
  const bloqueada = tareaFixtureTareaV18_({ estado: 'BLOQUEADA', motivo_bloqueo: 'Accesos pendientes de confirmar.' });
  let motivoReanudacion = false;
  try {
    tareaValidarCambioEstadoV18_(bloqueada, movimiento, usuario, 'EN_PROCESO', '');
  } catch (error) {
    motivoReanudacion = /justificar la reanudación/.test(error.message);
  }
  tareaPruebaAfirmarV18_(motivoReanudacion, 'justificación obligatoria para reanudar una tarea bloqueada');
  let reanudacionEspacios = false;
  try {
    tareaValidarCambioEstadoV18_(bloqueada, movimiento, usuario, 'EN_PROCESO', '   ');
  } catch (error) {
    reanudacionEspacios = /justificar la reanudación/.test(error.message);
  }
  tareaPruebaAfirmarV18_(reanudacionEspacios, 'justificación de reanudación compuesta solo por espacios rechazada');
  tareaValidarCambioEstadoV18_(bloqueada, movimiento, usuario, 'EN_PROCESO', 'Se confirmó la resolución del impedimento.');
  const reanudacion = tareaCalcularCambiosEstadoV18_(
    bloqueada, 'EN_PROCESO', 'Se confirmó la resolución del impedimento.', '', usuario.email, new Date('2026-01-03T12:00:00Z')
  );
  tareaPruebaAfirmarV18_(reanudacion.estado === 'EN_PROCESO', 'BLOQUEADA a EN_PROCESO');
  tareaPruebaAfirmarV18_(reanudacion.motivo_bloqueo === '', 'la reanudación limpia el motivo activo');
  tareaPruebaAfirmarV18_(reanudacion.observaciones.includes('REANUDACIÓN: Se confirmó la resolución del impedimento.'), 'la justificación queda en el historial de observaciones');
  const auditoriaReanudacion = tareaCrearAuditoriaCambioEstadoV18_(
    usuario.email, bloqueada.tarea_id, bloqueada, 'EN_PROCESO', reanudacion, 'Se confirmó la resolución del impedimento.'
  );
  tareaPruebaAfirmarV18_(JSON.parse(auditoriaReanudacion.valor_anterior).motivo_bloqueo === bloqueada.motivo_bloqueo &&
    JSON.parse(auditoriaReanudacion.valor_nuevo).justificacion_reanudacion === 'Se confirmó la resolución del impedimento.' &&
    auditoriaReanudacion.motivo === 'Se confirmó la resolución del impedimento.' &&
    auditoriaReanudacion.usuario === usuario.email && auditoriaReanudacion.fecha_hora instanceof Date,
    'la auditoría conserva causa original y justificación con actor y marca temporal');
  let repeticionReanudacionRechazada = false;
  try {
    tareaValidarCambioEstadoV18_({ ...bloqueada, ...reanudacion }, movimiento, usuario, 'EN_PROCESO', 'Repetición');
  } catch (error) {
    repeticionReanudacionRechazada = /ya se encuentra/.test(error.message);
  }
  tareaPruebaAfirmarV18_(repeticionReanudacionRechazada, 'repetir la reanudación no crea una segunda transición');
  const progresoBloqueada = tareaResumenEstados_([bloqueada]);
  const progresoReanudada = tareaResumenEstados_([{ ...bloqueada, ...reanudacion }]);
  tareaPruebaAfirmarV18_(progresoBloqueada.progreso === 0 && progresoReanudada.progreso === 0, 'bloquear y reanudar conservan la obligación pendiente y no aumentan progreso');
  tareaValidarCambioEstadoV18_(bloqueada, movimiento, usuario, 'COMPLETADA', '');
  tareaValidarCambioEstadoV18_(bloqueada, movimiento, usuario, 'NO_APLICA', 'Obligación revisada y no aplicable.');
  tareaPruebaAfirmarV18_(true, 'compatibilidad: backend conserva transiciones directas legacy desde BLOQUEADA');
  const noAplica = tareaCalcularCambiosEstadoV18_(
    pendiente, 'NO_APLICA', 'Duplicada', '', usuario.email, new Date('2026-01-02T12:00:00Z')
  );
  tareaPruebaAfirmarV18_(noAplica.observaciones === 'NO APLICA: Duplicada', 'anotación NO_APLICA');

  let motivoReapertura = false;
  try {
    tareaValidarCambioEstadoV18_(
      tareaFixtureTareaV18_({ estado: 'COMPLETADA' }),
      movimiento,
      usuario,
      'PENDIENTE',
      ''
    );
  } catch (error) {
    motivoReapertura = /reapertura/.test(error.message);
  }
  tareaPruebaAfirmarV18_(motivoReapertura, 'motivo obligatorio al reabrir');
  const reapertura = tareaCalcularCambiosEstadoV18_(
    tareaFixtureTareaV18_({ estado: 'COMPLETADA' }),
    'PENDIENTE',
    'Falta comprobante',
    '',
    usuario.email,
    new Date()
  );
  tareaPruebaAfirmarV18_(reapertura.observaciones === 'REAPERTURA: Falta comprobante', 'anotación de reapertura');

  let responsableIncorrecto = false;
  try {
    tareaValidarResponsableV18_(pendiente, { ...usuario, email: 'otra@example.test' });
  } catch (error) {
    responsableIncorrecto = /otro responsable/.test(error.message);
  }
  tareaPruebaAfirmarV18_(responsableIncorrecto, 'responsable incorrecto');
  tareaValidarResponsableV18_(pendiente, {
    email: 'admin@example.test',
    permisos: [{ rol: 'ADMIN', operacion_id: '*' }]
  });

  let estadoInvalido = false;
  try {
    tareaValidarCambioEstadoV18_(pendiente, movimiento, usuario, 'PENDIENTE', '');
  } catch (error) {
    estadoInvalido = /ya se encuentra/.test(error.message);
  }
  tareaPruebaAfirmarV18_(estadoInvalido, 'sin cambio de estado');

  const ctx = tareaContextoPuroV18_({
    Operaciones: [{ operacion_id: 'OP-1', activa: true, zona_horaria: 'America/El_Salvador' }],
    Movimientos: [movimiento],
    Tareas: [pendiente]
  });
  tareaPruebaAfirmarV18_(
    ctxFilasPorIndiceV18_(ctx, 'Tareas', 'tarea_id', 'NO-EXISTE').length === 0,
    'tarea inexistente'
  );
  let movimientoInexistente = false;
  try {
    tareaMovimientoContextoV18_(ctx, 'NO-EXISTE');
  } catch (error) {
    movimientoInexistente = error.message === 'Movimiento inexistente.';
  }
  tareaPruebaAfirmarV18_(movimientoInexistente, 'movimiento inexistente');

  let accesoDenegado = false;
  try {
    tareaExigirAccesoMovimientoContextoV18_(movimiento, {
      email: usuario.email,
      permisos: []
    }, ctx);
  } catch (error) {
    accesoDenegado = error.message === 'No tenés acceso a este movimiento.';
  }
  tareaPruebaAfirmarV18_(accesoDenegado, 'acceso denegado');

  let conflicto = false;
  try {
    tareaValidarConflictoV18_({ estado: 'COMPLETADA' }, 'PENDIENTE');
  } catch (error) {
    conflicto = /modificada por otro usuario/.test(error.message);
  }
  tareaPruebaAfirmarV18_(conflicto, 'conflicto concurrente');
  tareaValidarConflictoV18_({ estado: 'PENDIENTE' }, 'PENDIENTE');

  // Una respuesta delta al completar A no debe invalidar B: el token
  // optimista es el estado de la tarea objetivo, no el movimiento completo.
  const tareaA = tareaFixtureTareaV18_({ tarea_id: 'T-A', estado: 'PENDIENTE' });
  const tareaB = tareaFixtureTareaV18_({ tarea_id: 'T-B', estado: 'PENDIENTE' });
  const tareaACompletada = {
    ...tareaA,
    ...tareaCalcularCambiosEstadoV18_(tareaA, 'COMPLETADA', '', '', usuario.email, new Date('2026-01-03T12:00:00Z'))
  };
  const tareasTrasDeltaA = [tareaACompletada, tareaB];
  tareaPruebaAfirmarV18_(tareasTrasDeltaA[0].estado === 'COMPLETADA' && tareasTrasDeltaA[1].estado === 'PENDIENTE',
    'delta de A actualiza A y conserva el token de B');
  tareaValidarConflictoV18_(tareasTrasDeltaA.find(t => t.tarea_id === 'T-B'), 'PENDIENTE');
  let conflictoMismoClienteObsoleto = false;
  try {
    tareaValidarConflictoV18_(tareasTrasDeltaA.find(t => t.tarea_id === 'T-A'), 'PENDIENTE');
  } catch (error) {
    conflictoMismoClienteObsoleto = /modificada por otro usuario/.test(error.message);
  }
  tareaPruebaAfirmarV18_(conflictoMismoClienteObsoleto, 'estado esperado viejo de A sigue detectando conflicto');
  let conflictoSegundoCliente = false;
  try {
    tareaValidarConflictoV18_({ ...tareaACompletada }, 'PENDIENTE');
  } catch (error) {
    conflictoSegundoCliente = /modificada por otro usuario/.test(error.message);
  }
  tareaPruebaAfirmarV18_(conflictoSegundoCliente, 'segundo cliente sobre la misma tarea obtiene conflicto');

  const sinCambio = tareaPrepararRecalculoContextoV18_(
    ctx,
    { ...movimiento, estado: 'NUEVO' },
    [tareaFixtureTareaV18_({ estado: 'PENDIENTE' })],
    usuario.email,
    ''
  );
  tareaPruebaAfirmarV18_(sinCambio.movimiento.estado === 'NUEVO', 'recálculo sin cambio de movimiento');
  tareaPruebaAfirmarV18_(!sinCambio.movimientoActualizado, 'recálculo sin escritura de movimiento');

  const tareasOn014On015 = Array.from({ length: 12 }, (_, index) =>
    tareaFixtureTareaV18_({ tarea_id: 'T-R-' + index, estado: 'COMPLETADA' })
  ).concat([
    tareaFixtureTareaV18_({ tarea_id: 'ON-014', codigo_catalogo: 'ON-014', estado: 'PENDIENTE', critica_preingreso: true }),
    tareaFixtureTareaV18_({ tarea_id: 'ON-015', codigo_catalogo: 'ON-015', estado: 'PENDIENTE', critica_preingreso: true })
  ]);
  const resumenOn014On015 = tareaResumenEstados_(tareasOn014On015);
  tareaPruebaAfirmarV18_(resumenOn014On015.progreso === 86 && resumenOn014On015.pendientes_obligatorias === 2 &&
    resumenOn014On015.criticas_pendientes === 2, 'ON-014/ON-015 pendientes cuentan en porcentaje y pendientes obligatorias');
  tareaPruebaAfirmarV18_(tareaCalcularEstadoOnboarding_(movimiento, tareasOn014On015, 'America/El_Salvador') === 'PREPARACION',
    'dos tareas críticas pendientes impiden LISTO_PARA_INGRESO');
  const quedaUnaPendiente = tareasOn014On015.map(t => t.tarea_id === 'ON-014' ? { ...t, estado: 'COMPLETADA' } : t);
  tareaPruebaAfirmarV18_(tareaResumenEstados_(quedaUnaPendiente).progreso === 93 &&
    tareaResumenEstados_(quedaUnaPendiente).pendientes_obligatorias === 1, 'completar ON-014 deja ON-015 pendiente y porcentaje menor a 100');
  const todasResueltas = quedaUnaPendiente.map(t => t.tarea_id === 'ON-015' ? { ...t, estado: 'COMPLETADA' } : t);
  tareaPruebaAfirmarV18_(tareaResumenEstados_(todasResueltas).progreso === 100 &&
    tareaResumenEstados_(todasResueltas).pendientes_obligatorias === 0 &&
    tareaCalcularEstadoOnboarding_(movimiento, todasResueltas, 'America/El_Salvador') === 'LISTO_PARA_INGRESO',
    'LISTO_PARA_INGRESO y 100/0 solo ocurren al resolver también ON-014 y ON-015');

  const tareasDelta = [
    tareaFixtureTareaV18_({ estado: 'EN_PROCESO', categoria: 'CREDENCIALES' })
  ];
  const recalcCambio = tareaPrepararRecalculoContextoV18_(
    ctx,
    movimiento,
    tareasDelta,
    usuario.email,
    ''
  );
  tareaPruebaAfirmarV18_(
    recalcCambio.movimiento.estado === 'ESPERANDO_CREDENCIALES',
    'recálculo con cambio de estado'
  );

  const persona = {
    persona_id: 'P-1',
    nombre_completo: 'Persona Prueba',
    correo_corporativo: '',
    estado_laboral: 'PREINGRESO'
  };
  const ctxActivacion = tareaContextoPuroV18_({
    Operaciones: [{ operacion_id: 'OP-1', activa: true, zona_horaria: 'America/El_Salvador' }],
    Movimientos: [movimiento],
    Tareas: [],
    Personas: [persona]
  });
  const activacion = tareaPrepararRecalculoContextoV18_(
    ctxActivacion,
    { ...movimiento, fecha_efectiva: new Date('2020-01-01T12:00:00Z'), estado_incorporacion: 'CONFIRMADO' },
    [tareaFixtureTareaV18_({ estado: 'EN_PROCESO', obligatoria: false })],
    usuario.email,
    ''
  );
  tareaPruebaAfirmarV18_(activacion.personaActualizada.estado_laboral === 'ACTIVO', 'activación por fecha efectiva solo después de confirmar');
  tareaPruebaAfirmarV18_(activacion.eventos.some(e => e.accion === 'ACTIVAR_PERSONA'), 'auditoría de activación');

  const offboarding = {
    ...movimiento,
    tipo: 'OFFBOARDING',
    fecha_efectiva: new Date('2020-01-01T12:00:00Z'),
    estado: 'EN_BAJA'
  };
  const ctxOffboarding = tareaContextoPuroV18_({
    Operaciones: [{ operacion_id: 'OP-1', activa: true, zona_horaria: 'America/El_Salvador' }],
    Movimientos: [offboarding],
    Tareas: [],
    Personas: [{ ...persona, estado_laboral: 'ACTIVO' }]
  });
  const recalcOffboarding = tareaPrepararRecalculoContextoV18_(
    ctxOffboarding,
    offboarding,
    [tareaFixtureTareaV18_({ estado: 'COMPLETADA' })],
    usuario.email,
    ''
  );
  tareaPruebaAfirmarV18_(recalcOffboarding.movimiento.estado === 'COMPLETADO', 'recalculo offboarding preservado');
  tareaPruebaAfirmarV18_(recalcOffboarding.personaActualizada.estado_laboral === 'INACTIVO', 'desactivación por fecha de salida');
  tareaPruebaAfirmarV18_(recalcOffboarding.eventos.length === 2, 'auditorías agrupables de offboarding');

  const snapshotV19 = JSON.stringify({ schema: 1, perfil_proceso_id: 'PP-OP-1', operacion_id: 'OP-1', tipo_movimiento: 'OFFBOARDING' });
  const offboardingV19 = { ...offboarding, perfil_proceso_id: 'PP-OP-1', procedimiento_snapshot_json: snapshotV19 };
  const ctxOffboardingV19 = tareaContextoPuroV18_({
    Operaciones: [{ operacion_id: 'OP-1', activa: true, zona_horaria: 'America/El_Salvador' }],
    Movimientos: [offboardingV19], Tareas: [],
    Personas: [{ ...persona, estado_laboral: 'ACTIVO' }]
  });
  const recalcOffboardingV19 = tareaPrepararRecalculoContextoV18_(
    ctxOffboardingV19, offboardingV19, [tareaFixtureTareaV18_({ estado: 'COMPLETADA' })], usuario.email, ''
  );
  tareaPruebaAfirmarV18_(recalcOffboardingV19.movimiento.estado === 'EN_BAJA' && !recalcOffboardingV19.movimientoActualizado,
    'V1.9: fecha prevista y tareas completas no cierran el offboarding');
  tareaPruebaAfirmarV18_(recalcOffboardingV19.personaActualizada === null && recalcOffboardingV19.eventos.length === 0,
    'V1.9: recálculo no cambia estado laboral ni genera auditoría de salida efectiva');
  tareaPruebaAfirmarV18_(ctxOffboardingV19.tables.Personas[0].estado_laboral === 'ACTIVO',
    'V1.9: el snapshot mantiene intacto el estado histórico de la persona');

  const resumenLegacy = tareaResumenEstados_([
    tareaFixtureTareaV18_({ estado: 'COMPLETADA' }),
    tareaFixtureTareaV18_({ tarea_id: 'T-2', estado: 'PENDIENTE', critica_preingreso: true })
  ]);
  const detalleReferencia = webDetalleRespuestaDesdeDatosV18_(
    { ...movimiento, estado: recalcCambio.movimiento.estado },
    persona,
    recalcCambio.zona,
    tareasDelta,
    [],
    [],
    'ONBOARDING'
  );
  tareaPruebaAfirmarV18_(
    JSON.stringify(recalcCambio.resumen) === JSON.stringify(detalleReferencia.resumen),
    'delta igual al resumen del detalle completo'
  );
  tareaPruebaAfirmarV18_(resumenLegacy.total === 2, 'resumen de referencia V1.7.3');

  return {
    ok: true,
    pruebas: [
      'transiciones EN_PROCESO/COMPLETADA/NO_APLICA y reapertura',
      'motivos, responsable y administrador global',
      'tarea/movimiento ausentes, autorización y conflicto',
      'recálculo sin cambio y con cambio',
      'activación de persona por fecha',
      'offboarding legacy por fecha y bloqueo de transiciones V1.9 por snapshot',
      'resumen del delta equivalente al detalle'
    ]
  };
}


function tareaContextoPuroV18_(tablas) {
  const ctx = ctxCrearV18_({ metricas: true });
  Object.keys(tablas).forEach(nombre => {
    const filas = tablas[nombre].map(fila => Object.freeze({ ...fila }));
    ctx.tables[nombre] = Object.freeze(filas);
    ctx._rows[nombre] = filas.map((data, indice) => ({
      rowNumber: indice + 2,
      data
    }));
    ctx._rowBounds[nombre] = {
      physicalRows: filas.length + 1,
      lastPhysicalRow: filas.length + 1,
      lastContentRow: filas.length + 1,
      lastDataRow: filas.length ? filas.length + 1 : 1,
      firstAvailableRow: filas.length + 2
    };
    ctx.indexes[nombre] = Object.create(null);
  });
  return ctx;
}


function tareaFixtureMovimientoV18_() {
  return {
    movimiento_id: 'M-1',
    persona_id: 'P-1',
    tipo: 'ONBOARDING',
    operacion_id: 'OP-1',
    fecha_efectiva: new Date('2027-01-01T12:00:00Z'),
    estado: 'NUEVO',
    cerrado_at: ''
  };
}


function tareaFixtureTareaV18_(cambios) {
  return {
    tarea_id: 'T-1',
    movimiento_id: 'M-1',
    responsable_email: 'responsable@example.test',
    estado: 'PENDIENTE',
    motivo_bloqueo: '',
    observaciones: '',
    obligatoria: true,
    critica_preingreso: false,
    categoria: 'IT',
    completado_at: '',
    completado_por: '',
    ...cambios
  };
}


function tareaPruebaAfirmarV18_(condicion, etiqueta) {
  if (!condicion) throw new Error('Prueba tarea V1.8 falló: ' + etiqueta);
}
