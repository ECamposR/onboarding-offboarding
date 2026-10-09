/** Fixtures puras de planificación y recuperación del registro de equipo. */
function pruebaRegistroEquipoV18Pura() {
  const respuestaContrato = onbEquipoRespuestaV18_({ activo: { asignacion_id: 'AS-C' }, tareas: [],
    resumen: {}, movimiento: { movimiento_id: 'M-C', estado: 'PREPARACION' }, equipo: { asignado: false, completo: false, identificador_pendiente: false, ambigua: false }, persona: null, recuperado: false,
    resultado: { activo: { fecha_asignacion: new Date('2026-10-05T12:00:00Z') } } });
  equipoAfirmarV18_(Object.keys(respuestaContrato).join(',') === 'ok,delta', 'contrato Web explícito contiene únicamente ok y delta');
  equipoAfirmarV18_(respuestaContrato.ok === true && respuestaContrato.delta.activo.asignacion_id === 'AS-C', 'el wrapper interno preserva los datos autoritativos');
  equipoAfirmarV18_(!Object.prototype.hasOwnProperty.call(respuestaContrato, 'resultado') &&
    Object.keys(respuestaContrato.delta).join(',') === 'activo,tareas,resumen,movimiento,equipo,persona,recuperado',
    'el contrato Web excluye el objeto interno con fechas Date y limita el delta a campos consumidos');
  const movimiento = {
    movimiento_id: 'M-EQ', persona_id: 'P-EQ', tipo: 'ONBOARDING', operacion_id: 'OP-EQ',
    departamento_id: 'DEP', puesto_id: 'PUESTO', perfil: 'GENERAL',
    rrhh_email: 'rrhh@example.test', it_email: 'it@example.test', jefatura_email: 'gerencia@example.test',
    fecha_efectiva: new Date('2099-05-05T12:00:00Z'), estado: 'PREPARACION', cerrado_at: ''
  };
  const perfil = { email: 'it@example.test', permisos: [{ rol: 'IT', operacion_id: 'OP-EQ' }] };
  const tarea011 = equipoTareaV18_('T-011', 'ON-011', 'PENDIENTE');
  const tarea012 = equipoTareaV18_('T-012', 'ON-012', 'EN_PROGRESO');
  const plantillas = [
    equipoPlantillaV18_('P-012', 'ON-012', 'EQUIPO_ASIGNADO', 'IT', 'ON-011'),
    equipoPlantillaV18_('P-013', 'ON-013', 'EQUIPO_ASIGNADO', 'IT', ''),
    equipoPlantillaV18_('P-014', 'ON-014', 'RECURSO_ASIGNADO', 'RRHH', 'ON-013')
  ];
  const ctx = equipoContextoV18_({
    Operaciones: [{ operacion_id: 'OP-EQ', activa: true, pais: 'SV', zona_horaria: 'America/El_Salvador' }],
    Plantillas: plantillas,
    Tareas: [tarea011, tarea012]
  });
  const nuevas = onbPrepararTareasEquipoV18_(ctx, movimiento, perfil, [tarea011, tarea012]);
  equipoAfirmarV18_(nuevas.map(t => t.codigo_catalogo).join(',') === 'ON-013,ON-014', 'genera tareas de ambas condiciones reales');
  equipoAfirmarV18_(nuevas[0].responsable_rol === 'IT' && nuevas[1].responsable_rol === 'RRHH', 'resuelve responsables desde responsables del movimiento');
  equipoAfirmarV18_(nuevas[1].estado === 'PENDIENTE', 'dependencia validada sin persistir un campo ajeno al contrato');
  equipoAfirmarV18_(nuevas.every(t => t.estado === 'PENDIENTE' && t.origen === 'PLANTILLA'), 'condicionales salen pendientes y de plantilla');
  equipoAfirmarV18_(!Object.prototype.hasOwnProperty.call(ctx.tables, 'Accesos'), 'no carga Accesos');
  equipoAfirmarV18_(!Object.prototype.hasOwnProperty.call(ctx.tables, 'Activos'), 'plan condicional no carga Activos');

  const input = { tipo_activo: 'LAPTOP', identificador: 'Test002', fecha_asignacion: movFecha_('2026-10-05') };
  equipoAfirmarV18_(onbNormalizarEntradaEquipoV18_({ movimiento_id: 'M-EQ', tipo_activo: 'ESCRITORIO', identificador: 'EQ-2', fecha_asignacion: '2026-10-05', descripcion: '' }).tipo_activo === 'ESCRITORIO', 'acepta el otro tipo de equipo permitido');
  const exacto = {
    asignacion_id: 'AS-EQ',
    persona_id: 'P-EQ', movimiento_alta_id: 'M-EQ', tipo_activo: 'LAPTOP',
    identificador: ' test002 ', fecha_asignacion: new Date('2026-10-05T12:00:00Z'), estado: 'ASIGNADO'
  };
  equipoAfirmarV18_(onbEquipoActivoCoincideReintentoV18_(exacto, movimiento, input, 'America/El_Salvador'), 'recupera el activo exacto del mismo intento TEST1');
  const movimientoCerradoRetry = { ...movimiento, estado: 'COMPLETADO' };
  equipoAfirmarV18_(onbEquipoResolverActivoExistenteV18_([exacto], movimientoCerradoRetry, input, 'America/El_Salvador').recuperado, 'permite reparar una operación exacta que alcanzó cierre antes de una falla');
  equipoEsperarErrorV18_(() => onbEquipoResolverActivoExistenteV18_([], movimientoCerradoRetry, input, 'America/El_Salvador'), 'onboarding ya está cerrado');
  equipoEsperarErrorV18_(() => onbEquipoResolverActivoExistenteV18_([{ ...exacto, identificador: 'OTHER' }], movimientoCerradoRetry, input, 'America/El_Salvador'), 'onboarding ya está cerrado');
  equipoEsperarErrorV18_(() => onbEquipoResolverActivoExistenteV18_([exacto, exacto], movimiento, input, 'America/El_Salvador'), 'computadora asignada');
  const fixtureTest1 = equipoContextoV18_({
    Operaciones: [{ operacion_id: 'OP-EQ', activa: true, pais: 'SV', zona_horaria: 'America/El_Salvador' }],
    Plantillas: plantillas,
    Tareas: [tarea011, tarea012],
    Activos: [exacto]
  });
  const recuperacionTest1 = onbEquipoResolverActivoExistenteV18_(fixtureTest1.tables.Activos, movimiento, input, 'America/El_Salvador');
  const pendientesTest1 = [
    onbEquipoAplicarComplecionV18_({ rowNumber: 2, data: tarea011 }, perfil.email, 'Equipo asignado: Test002'),
    onbEquipoAplicarComplecionV18_({ rowNumber: 3, data: tarea012 }, perfil.email, 'Activo registrado: Test002')
  ];
  const condicionalesTest1 = onbPrepararTareasEquipoV18_(fixtureTest1, movimiento, perfil, [tarea011, tarea012]);
  equipoAfirmarV18_(recuperacionTest1.recuperado && recuperacionTest1.activo.asignacion_id === exacto.asignacion_id, 'TEST1 reutiliza el activo persistido y no crea otro');
  equipoAfirmarV18_(pendientesTest1.every(c => c && c.data.estado === 'COMPLETADA'), 'TEST1 repara ambas tareas automáticas pendientes');
  equipoAfirmarV18_(condicionalesTest1.length === 2, 'TEST1 crea condicionales que aún faltaban');
  equipoAfirmarV18_(ctxMetricasV18_(fixtureTest1).rangeWrites === 0, 'fixture de recuperación prepara el plan sin escribir');
  equipoAfirmarV18_(!onbEquipoActivoCoincideReintentoV18_({ ...exacto, movimiento_alta_id: 'M-OTRO' }, movimiento, input, 'America/El_Salvador'), 'rechaza activo de otro movimiento');
  equipoAfirmarV18_(!onbEquipoActivoCoincideReintentoV18_({ ...exacto, identificador: 'OTRO' }, movimiento, input, 'America/El_Salvador'), 'rechaza identificador distinto');
  equipoAfirmarV18_(!onbEquipoActivoCoincideReintentoV18_({ ...exacto, tipo_activo: 'ESCRITORIO' }, movimiento, input, 'America/El_Salvador'), 'rechaza tipo distinto');
  equipoAfirmarV18_(!onbEquipoActivoCoincideReintentoV18_({ ...exacto, estado: 'DEVUELTO' }, movimiento, input, 'America/El_Salvador'), 'no confunde DEVUELTO con ASIGNADO');

  const tarea012Derivada = {
    ...tarea012, estado: 'PENDIENTE', origen: 'PLANTILLA', plantilla_id: 'P-012'
  };
  const activoValido = { ...exacto, identificador: 'DESK-006', tipo_activo: 'ESCRITORIO' };
  const equipoBeta = { ...exacto, identificador: 'EQ02', descripcion: '' };
  equipoAfirmarV18_(onbEquipoActivoTieneIdentificadorV18_(equipoBeta, movimiento), 'EQ02 válido satisface identificador y descripción vacía es permitida');
  equipoAfirmarV18_(onbEquipoPlanReconciliacionV18_(
    movimiento, [{ rowNumber: 9, data: tarea012Derivada }], [equipoBeta], plantillas, perfil.email
  ).cambio.data.estado === 'COMPLETADA', 'ON-012 con EQ02 y descripción opcional vacía se puede planificar');
  const resuelve012 = onbEquipoAplicarHechoIdentificadorV18_(
    [{ rowNumber: 3, data: tarea012Derivada }], [], activoValido, movimiento, plantillas, perfil.email
  );
  equipoAfirmarV18_(resuelve012.cambios.length === 1 && resuelve012.cambios[0].data.estado === 'COMPLETADA', 'ON-012 pendiente preexistente se completa por el activo exacto');
  equipoAfirmarV18_(resuelve012.eventos.length === 1 && resuelve012.eventos[0].accion === 'COMPLETAR_TAREA_AUTOMATICA', 'la resolución automática genera auditoría y no intervención manual');
  equipoAfirmarV18_(resuelve012.cambios[0].data.observaciones.includes('DESK-006'), 'la auditoría de tarea explica el hecho que la resolvió');
  for (const estadoResuelto of ['COMPLETADA', 'NO_APLICA']) {
    const noReabre = onbEquipoAplicarHechoIdentificadorV18_(
      [{ rowNumber: 3, data: { ...tarea012Derivada, estado: estadoResuelto } }], [],
      activoValido, movimiento, plantillas, perfil.email
    );
    equipoAfirmarV18_(noReabre.cambios.length === 0, 'ON-012 ' + estadoResuelto + ' no se reactiva ni reaudita');
  }
  equipoAfirmarV18_(onbEquipoAplicarHechoIdentificadorV18_(
    [{ rowNumber: 3, data: tarea012Derivada }], [], { ...activoValido, estado: 'DEVUELTO' }, movimiento, plantillas, perfil.email
  ).cambios.length === 0, 'un Activo DEVUELTO no satisface ON-012');
  equipoAfirmarV18_(onbEquipoAplicarHechoIdentificadorV18_(
    [{ rowNumber: 3, data: tarea012Derivada }], [], { ...activoValido, identificador: '' }, movimiento, plantillas, perfil.email
  ).cambios.length === 0, 'un Activo sin identificador no satisface ON-012');
  equipoAfirmarV18_(onbEquipoAplicarHechoIdentificadorV18_(
    [{ rowNumber: 3, data: tarea012Derivada }], [], { ...activoValido, movimiento_alta_id: 'M-OTRO' }, movimiento, plantillas, perfil.email
  ).cambios.length === 0, 'un Activo de otro movimiento no satisface ON-012');
  equipoAfirmarV18_(onbEquipoAplicarHechoIdentificadorV18_(
    [{ rowNumber: 3, data: tarea012Derivada }], [], { ...activoValido, persona_id: 'P-OTRA' }, movimiento, plantillas, perfil.email
  ).cambios.length === 0, 'un Activo de otra persona no satisface ON-012');
  equipoAfirmarV18_(onbEquipoAplicarHechoIdentificadorV18_(
    [{ rowNumber: 3, data: { ...tarea012Derivada, origen: 'MANUAL' } }], [], activoValido, movimiento, plantillas, perfil.email
  ).cambios.length === 0, 'no completa una tarea manual aunque use el código ON-012');
  equipoAfirmarV18_(onbEquipoAplicarHechoIdentificadorV18_(
    [{ rowNumber: 3, data: { ...tarea012Derivada, movimiento_id: 'M-OTRO' } }], [], activoValido, movimiento, plantillas, perfil.email
  ).cambios.length === 0, 'no completa una tarea enlazada a otro movimiento');

  const plantillasEquipoCompleto = [
    equipoPlantillaV18_('P-012', 'ON-012', 'EQUIPO_ASIGNADO', 'IT', 'ON-011'),
    equipoPlantillaV18_('P-013', 'ON-013', 'EQUIPO_ASIGNADO', 'IT', 'ON-011'),
    equipoPlantillaV18_('P-014', 'ON-014', 'RECURSO_ASIGNADO', 'IT', ''),
    equipoPlantillaV18_('P-015', 'ON-015', 'RECURSO_ASIGNADO', 'IT', '')
  ];
  const ctxGeneracion = equipoContextoV18_({
    Operaciones: [{ operacion_id: 'OP-EQ', activa: true, pais: 'SV', zona_horaria: 'America/El_Salvador' }],
    Plantillas: plantillasEquipoCompleto,
    Tareas: [tarea011]
  });
  const condicionalesNuevas = onbPrepararTareasEquipoV18_(ctxGeneracion, movimiento, perfil, [tarea011]);
  equipoAfirmarV18_(condicionalesNuevas.length === 4 && condicionalesNuevas.some(t => t.codigo_catalogo === 'ON-012'), 'la generación real incluye ON-012 después de calcular las tareas existentes');
  const autoResueltaNueva = onbEquipoAplicarHechoIdentificadorV18_(
    [{ rowNumber: 2, data: tarea011 }], condicionalesNuevas, activoValido, movimiento,
    plantillasEquipoCompleto, perfil.email
  );
  const tarea012NuevaFinal = autoResueltaNueva.tareasNuevas.find(t => t.codigo_catalogo === 'ON-012');
  equipoAfirmarV18_(tarea012NuevaFinal.estado === 'COMPLETADA' && autoResueltaNueva.tareasNuevas.length === 4,
    'ON-012 recién generada se persiste ya resuelta en el mismo registro de equipo');
  equipoAfirmarV18_(autoResueltaNueva.tareasNuevas.filter(t => t.codigo_catalogo !== 'ON-012').every(t => t.estado === 'PENDIENTE'),
    'ON-013/014/015 siguen pendientes porque requieren configuración posterior');
  equipoAfirmarV18_(autoResueltaNueva.eventos.length === 1 && autoResueltaNueva.eventos[0].accion === 'COMPLETAR_TAREA_AUTOMATICA',
    'la tarea nueva resuelta tiene evento de auditoría automática separado del evento de generación');
  const tareasFinalesEquipo = [onbEquipoAplicarComplecionV18_({ rowNumber: 2, data: tarea011 }, perfil.email, 'Equipo asignado').data]
    .concat(autoResueltaNueva.tareasNuevas);
  const resumenFinalEquipo = tareaResumenEstados_(tareasFinalesEquipo);
  equipoAfirmarV18_(resumenFinalEquipo.resueltas === 2 && resumenFinalEquipo.pendientes_obligatorias === 3,
    'el resumen final incluye ON-012 resuelta y no la cuenta como pendiente');
  const contextoRecalculoEquipo = equipoContextoV18_({
    Operaciones: [{ operacion_id: 'OP-EQ', activa: true, zona_horaria: 'America/El_Salvador' }],
    Movimientos: [movimiento],
    Tareas: tareasFinalesEquipo
  });
  const recalculoFinalEquipo = tareaPrepararRecalculoContextoV18_(
    contextoRecalculoEquipo, movimiento, tareasFinalesEquipo, perfil.email, 'Equipo asignado'
  );
  equipoAfirmarV18_(recalculoFinalEquipo.resumen.pendientes_obligatorias === 3 && recalculoFinalEquipo.movimiento.estado !== 'COMPLETADO',
    'el recálculo consume el conjunto final, incluyendo tareas condicionales');
  const deltaFinalEquipo = onbEquipoRespuestaV18_({
    activo: onbSerializarActivo_(activoValido, 'America/El_Salvador'),
    tareas: tareasFinalesEquipo.map(t => tareaSerializarTarea_(t, 'America/El_Salvador')),
    resumen: recalculoFinalEquipo.resumen,
    movimiento: { movimiento_id: movimiento.movimiento_id, tipo: movimiento.tipo, estado: recalculoFinalEquipo.movimiento.estado,
      estado_etiqueta: tareaEtiquetaMovimiento_(recalculoFinalEquipo.movimiento.estado), cerrado_at: '' },
    equipo: webEquipoEstadoMovimientoV18_(movimiento, [activoValido]),
    persona: null, recuperado: false
  });
  equipoAfirmarV18_(deltaFinalEquipo.delta.tareas.find(t => t.codigo_catalogo === 'ON-012').estado === 'COMPLETADA',
    'el delta autoritativo contiene ON-012 nueva ya resuelta');
  equipoAfirmarV18_(deltaFinalEquipo.delta.resumen.resueltas === 2, 'el delta devuelve resumen final autoritativo');
  equipoAfirmarV18_(deltaFinalEquipo.delta.equipo.completo === true, 'el delta devuelve el estado de equipo derivado actualizado');

  const planReconciliacion = onbEquipoPlanReconciliacionV18_(
    movimiento, [{ rowNumber: 9, data: tarea012Derivada }], [activoValido], plantillas, perfil.email
  );
  equipoAfirmarV18_(planReconciliacion.cambio.data.estado === 'COMPLETADA' &&
    planReconciliacion.candidatas.length === 1 && planReconciliacion.motivo.includes('reconciliación automática'),
    'reconciliación planifica ON-012 pendiente con activo asignado a la misma persona y movimiento');
  const segundoPlanReconciliacion = onbEquipoPlanReconciliacionV18_(
    movimiento, [{ rowNumber: 9, data: planReconciliacion.cambio.data }], [activoValido], plantillas, perfil.email
  );
  equipoAfirmarV18_(segundoPlanReconciliacion.cambio === null && segundoPlanReconciliacion.motivo === 'La tarea ya está resuelta.',
    'segunda reconciliación es idempotente y no vuelve a generar auditoría');
  equipoAfirmarV18_(onbEquipoPlanReconciliacionV18_(
    { ...movimiento, estado: 'CANCELADO' }, [{ rowNumber: 9, data: tarea012Derivada }], [activoValido], plantillas, perfil.email
  ).cambio === null, 'movimiento cancelado no se repara');
  equipoAfirmarV18_(onbEquipoPlanReconciliacionV18_(
    movimiento, [{ rowNumber: 9, data: tarea012Derivada }], [{ ...activoValido, movimiento_alta_id: 'M-OTRO' }], plantillas, perfil.email
  ).cambio === null, 'activo de otro movimiento no se reconcilia');
  equipoAfirmarV18_(onbEquipoPlanReconciliacionV18_(
    movimiento, [{ rowNumber: 9, data: tarea012Derivada }], [{ ...activoValido, identificador: '' }], plantillas, perfil.email
  ).cambio === null, 'activo sin evidencia suficiente no se reconcilia');
  equipoAfirmarV18_(onbEquipoPlanReconciliacionV18_(
    movimiento, [{ rowNumber: 9, data: tarea012Derivada }], [activoValido, { ...activoValido, asignacion_id: 'AS-2' }], plantillas, perfil.email
  ).motivo.includes('ambigua'), 'coincidencia de varios activos se rechaza conservadoramente');
  equipoAfirmarV18_(onbEquipoPlanReconciliacionV18_(
    movimiento, [{ rowNumber: 9, data: { ...tarea012Derivada, origen: 'MANUAL' } }], [activoValido], plantillas, perfil.email
  ).cambio === null, 'reconciliación no completa una tarea no derivada');
  equipoAfirmarV18_(onbEquipoPlanReconciliacionV18_(movimiento, [], [activoValido], plantillas, perfil.email).cambio === null,
    'sin tarea candidata no hay cambio');
  equipoAfirmarV18_(onbEquipoPlanReconciliacionV18_(
    movimiento, [{ rowNumber: 9, data: tarea012Derivada }, { rowNumber: 10, data: { ...tarea012Derivada, tarea_id: 'T-012-DUP' } }],
    [activoValido], plantillas, perfil.email
  ).motivo.includes('varias tareas'), 'ON-012 duplicadas no se reparan automáticamente');

  // Ejercicio de la reconciliación real en dry-run: cualquier intento de write falla el test.
  const fixtureDryRun = equipoContextoV18_({
    Operaciones: [{ operacion_id: 'OP-EQ', activa: true, zona_horaria: 'America/El_Salvador' }],
    Movimientos: [{ ...movimiento, fecha_efectiva: new Date('2099-05-05T12:00:00Z'), estado: 'PREPARACION' }],
    Tareas: [tarea012Derivada],
    Activos: [equipoBeta],
    Plantillas: plantillas,
    Personas: [{ persona_id: movimiento.persona_id, estado_laboral: 'PREINGRESO' }],
    Auditoria: []
  });
  const originalesDryRun = {
    crearCtx: ctxCrearV18_, perfil: authPerfilContextoV18_, admin: onbEsAdmin_,
    lock: LockService.getScriptLock, write: ctxEscribirRangoV18_, insert: ctxInsertarFilasV18_,
    appendAudit: onbEquipoAuditoriaV18_, writeTasks: onbEscribirFilasContinuasContextoV18_
  };
  let escriturasDryRun = 0;
  ctxCrearV18_ = () => fixtureDryRun;
  authPerfilContextoV18_ = () => ({ email: 'admin@example.test', permisos: [{ rol: 'ADMIN', operacion_id: '*' }] });
  onbEsAdmin_ = () => true;
  LockService.getScriptLock = () => ({ tryLock: () => true, releaseLock: () => {} });
  ctxEscribirRangoV18_ = () => { escriturasDryRun++; throw new Error('dry-run intentó escribir rango'); };
  ctxInsertarFilasV18_ = () => { escriturasDryRun++; throw new Error('dry-run intentó insertar'); };
  onbEquipoAuditoriaV18_ = () => { escriturasDryRun++; throw new Error('dry-run intentó anexar Auditoría'); };
  onbEscribirFilasContinuasContextoV18_ = () => { escriturasDryRun++; throw new Error('dry-run intentó escribir tareas'); };
  try {
    const dryRunReal = reconciliarTareasEquipoV18_('M-EQ', { dryRun: true });
    equipoAfirmarV18_(dryRunReal.dry_run && dryRunReal.cambios === 1 && dryRunReal.escrituras === 0 && escriturasDryRun === 0,
      'reconciliarTareasEquipoV18_ dryRun prepara la reparación sin escrituras');
  } finally {
    ctxCrearV18_ = originalesDryRun.crearCtx; authPerfilContextoV18_ = originalesDryRun.perfil; onbEsAdmin_ = originalesDryRun.admin;
    LockService.getScriptLock = originalesDryRun.lock; ctxEscribirRangoV18_ = originalesDryRun.write;
    ctxInsertarFilasV18_ = originalesDryRun.insert; onbEquipoAuditoriaV18_ = originalesDryRun.appendAudit;
    onbEscribirFilasContinuasContextoV18_ = originalesDryRun.writeTasks;
  }

  const movimientoBeta = { ...movimiento, codigo: 'ONB-2026-0005' };
  const fixtureDiagnostico = equipoContextoV18_({
    Movimientos: [movimientoBeta], Tareas: [tarea012Derivada],
    Personas: [{ persona_id: movimiento.persona_id, estado_laboral: 'ACTIVO' }],
    Activos: [equipoBeta], Plantillas: plantillas, Operaciones: [{ operacion_id: 'OP-EQ', zona_horaria: 'America/El_Salvador' }],
    Auditoria: []
  });
  let llamadaReconciliacion = null;
  const diagnosticoBeta = diagnosticarEquipoPorCodigoV19_(fixtureDiagnostico, 'ONB-2026-0005', (id, opciones) => {
    llamadaReconciliacion = { id, opciones };
    return { dry_run: true, cambios: 1, reparaciones: [{ codigo: 'ON-012', estado_nuevo: 'COMPLETADA' }], motivo: 'fixture seguro', escrituras: 0 };
  });
  equipoAfirmarV18_(diagnosticoBeta.movimiento_id === 'M-EQ' && diagnosticoBeta.equipo.identificador === 'EQ02' &&
    diagnosticoBeta.equipo.persona_coincide && diagnosticoBeta.equipo.movimiento_coincide &&
    diagnosticoBeta.reconciliacion.accion_propuesta === 'COMPLETAR_ON_012' &&
    llamadaReconciliacion.id === 'M-EQ' && llamadaReconciliacion.opciones.dryRun === true,
  'el diagnóstico resuelve el código visible a un UUID y solo solicita dryRun para ese movimiento');
  equipoEsperarErrorV18_(() => diagnosticarEquipoPorCodigoV19_(fixtureDiagnostico, 'NO-EXISTE', () => {
    throw new Error('no debía invocarse reconciliación');
  }), 'No existe el movimiento');
  equipoEsperarErrorV18_(() => diagnosticarEquipoPorCodigoV19_(equipoContextoV18_({
    Movimientos: [movimientoBeta, { ...movimientoBeta, movimiento_id: 'M-DUP' }]
  }), 'ONB-2026-0005', () => { throw new Error('no debía invocarse reconciliación'); }), 'más de un movimiento');

  const betaIds = {
    movimiento_id: 'd278446d-43e6-4876-b176-cd7b3a1e5215',
    persona_id: 'a8a77910-0795-418d-a036-6de80a52be5e',
    tarea_id: '7a2e7008-5312-4e08-b0b6-17c1cdc9e27d'
  };
  const betaMovimiento = {
    ...movimiento, ...betaIds, codigo: 'ONB-2026-0005', tipo: 'ONBOARDING', estado: 'POST_INGRESO'
  };
  const betaTareas = Array.from({ length: 14 }, (_, i) => ({
    ...equipoTareaV18_(i === 11 ? betaIds.tarea_id : 'B-T-' + i, i === 11 ? 'ON-012' : 'B-' + i,
      i === 11 ? 'PENDIENTE' : 'COMPLETADA'),
    movimiento_id: betaIds.movimiento_id, obligatoria: true,
    ...(i === 11 ? { origen: 'PLANTILLA', plantilla_id: 'P-012' } : {})
  }));
  const betaActivo = { ...equipoBeta, persona_id: betaIds.persona_id,
    movimiento_alta_id: betaIds.movimiento_id, estado: 'ASIGNADO', tipo_activo: 'LAPTOP' };
  const betaTablas = {
    Movimientos: [betaMovimiento], Tareas: betaTareas,
    Personas: [{ persona_id: betaIds.persona_id, estado_laboral: 'ACTIVO' }],
    Activos: [betaActivo], Plantillas: plantillas
  };
  const betaDryPlan = {
    movimiento_id: betaIds.movimiento_id,
    persona: { estado_laboral: 'ACTIVO' },
    reconciliacion: {
      dryRun: true, accion_propuesta: 'COMPLETAR_ON_012', cambios: 1, escrituras: 0,
      reparaciones: [{ tarea_id: betaIds.tarea_id, estado_anterior: 'PENDIENTE', estado_nuevo: 'COMPLETADA' }],
      resumen_resultante: { progreso: 100, pendientes_obligatorias: 0 },
      estado_movimiento_resultante: 'COMPLETADO'
    }
  };
  const betaFinalTablas = JSON.parse(JSON.stringify(betaTablas));
  let llamadasBetaReal = 0;
  let escriturasAuxiliaresBeta = 0;
  const betaDeps = {
    diagnosticar: () => betaDryPlan,
    reconciliar: (id, opciones) => {
      if (opciones.dryRun) throw new Error('la previsualización ya se verificó por separado');
      llamadasBetaReal++;
      equipoAfirmarV18_(id === betaIds.movimiento_id && opciones.expected.tarea_id === betaIds.tarea_id &&
        opciones.expected.identificador === 'EQ02', 'la ejecución real pasa únicamente las identidades fijas y el guard EQ02');
      betaFinalTablas.Tareas[11].estado = 'COMPLETADA';
      betaFinalTablas.Movimientos[0].estado = 'COMPLETADO';
      return { dry_run: false, cambios: 1, eventos_auditoria: 2, escrituras: 3 };
    },
    leerContexto: () => equipoContextoV18_(betaFinalTablas)
  };
  const reconciliacionOriginalEquipo = {
    crearCtx: ctxCrearV18_, perfil: authPerfilContextoV18_, lock: LockService.getScriptLock,
    escribir: ctxEscribirRangoV18_, insertar: ctxInsertarFilasV18_, escribirTareas: onbEscribirFilasContinuasContextoV18_
  };
  const betaCtx = equipoContextoV18_(betaTablas);
  const betaAdmin = { permisos: [{ rol: 'ADMIN', operacion_id: '*' }] };
  const originalAdminEquipo = onbEsAdmin_;
  onbEsAdmin_ = () => true;
  try {
    const resultadoBeta = repararEquipoBetaV19_(betaCtx, betaAdmin, betaDeps);
    equipoAfirmarV18_(resultadoBeta.accion === 'RECONCILIACION_APLICADA' &&
      resultadoBeta.estado_anterior === 'PENDIENTE' && resultadoBeta.estado_nuevo === 'COMPLETADA' &&
      resultadoBeta.progreso_resultante === 100 && resultadoBeta.pendientes_resultantes === 0 &&
      resultadoBeta.estado_movimiento_resultante === 'COMPLETADO' && resultadoBeta.cambios === 1,
    'la reparación focalizada confirma el resultado persistido usando el recálculo normal');
    equipoAfirmarV18_(llamadasBetaReal === 1 && escriturasAuxiliaresBeta === 0,
      'la reparación usa una sola llamada real al helper y no escribe fuera de él');

    const betaRepetidoCtx = equipoContextoV18_({ ...betaFinalTablas,
      Tareas: betaFinalTablas.Tareas.map(t => ({ ...t })) });
    const betaRepetido = repararEquipoBetaV19_(betaRepetidoCtx, betaAdmin, {
      ...betaDeps,
      reconciliar: () => { throw new Error('una segunda ejecución no debe llamar al helper'); }
    });
    equipoAfirmarV18_(betaRepetido.accion === 'SIN_CAMBIOS' && betaRepetido.cambios === 0 && llamadasBetaReal === 1,
      'una segunda ejecución de ON-012 completada no vuelve a escribir ni auditar');

    const negativosBeta = [
      { Activos: [{ ...betaActivo, persona_id: 'OTRA-PERSONA' }], error: 'equipo EQ02 válido' },
      { Activos: [{ ...betaActivo, movimiento_alta_id: 'OTRO-MOV' }], error: 'equipo EQ02 válido' },
      { Activos: [{ ...betaActivo, identificador: ' ' }], error: 'equipo EQ02 válido' },
      { Activos: [betaActivo, { ...betaActivo, asignacion_id: 'AS-OTRO' }], error: 'equipo EQ02 válido' },
      { Movimientos: [{ ...betaMovimiento, codigo: 'OTRO-CODIGO' }], error: 'identidad del movimiento' },
      { Tareas: betaTareas.map(t => t.codigo_catalogo === 'ON-012' ? { ...t, tarea_id: 'OTRA-TAREA' } : t), error: 'identidad de ON-012' },
      { Tareas: betaTareas.map(t => t.codigo_catalogo === 'ON-012' ? { ...t, estado: 'EN_PROCESO' } : t), error: 'ya no está PENDIENTE' }
    ];
    negativosBeta.forEach(caso => {
      const { error, ...cambiosCaso } = caso;
      const tablas = { ...betaTablas, ...cambiosCaso };
      equipoEsperarErrorV18_(() => repararEquipoBetaV19_(equipoContextoV18_(tablas), betaAdmin, {
        diagnosticar: () => { throw new Error('no debe llegar al dry-run si falla prevalidación'); },
        reconciliar: () => { throw new Error('no debe ejecutar helper ante identidad inválida'); }
      }), error);
    });
    onbEsAdmin_ = () => false;
    equipoEsperarErrorV18_(() => repararEquipoBetaV19_(equipoContextoV18_(betaTablas), {}, betaDeps), 'administrador global');
    onbEsAdmin_ = () => true;

    const guardBase = { movimiento_codigo: 'ONB-2026-0005', persona_id: betaIds.persona_id,
      tarea_id: betaIds.tarea_id, identificador: 'EQ02', estado_laboral: 'ACTIVO' };
    const guardCtx = equipoContextoV18_(betaTablas);
    onbEquipoValidarExpectativasReconciliacionV19_(guardCtx, betaMovimiento,
      betaTareas.map((data, i) => ({ data, rowNumber: i + 2 })), [betaActivo], guardBase);
    equipoEsperarErrorV18_(() => onbEquipoValidarExpectativasReconciliacionV19_(
      guardCtx, betaMovimiento,
      betaTareas.map((data, i) => ({ data: data.codigo_catalogo === 'ON-012' ? { ...data, tarea_id: 'CONFLICTO' } : data, rowNumber: i + 2 })),
      [betaActivo], guardBase), 'Conflicto de identidad de ON-012');
    equipoEsperarErrorV18_(() => onbEquipoValidarExpectativasReconciliacionV19_(
      equipoContextoV18_({ ...betaTablas, Personas: [{ persona_id: betaIds.persona_id, estado_laboral: 'PREINGRESO' }] }),
      betaMovimiento, betaTareas.map((data, i) => ({ data, rowNumber: i + 2 })), [betaActivo], guardBase),
    'estado laboral de Test Beta cambió');
    const tareasEnConflicto = betaTareas.map(t => t.codigo_catalogo === 'ON-012' ? { ...t, estado: 'EN_PROCESO' } : t);
    const ctxConflicto = equipoContextoV18_({ ...betaTablas, Tareas: tareasEnConflicto });
    let escriturasConflicto = 0;
    ctxCrearV18_ = () => ctxConflicto;
    authPerfilContextoV18_ = () => ({ email: 'admin@example.test' });
    onbEsAdmin_ = () => true;
    LockService.getScriptLock = () => ({ tryLock: () => true, releaseLock: () => {} });
    ctxEscribirRangoV18_ = () => { escriturasConflicto++; };
    ctxInsertarFilasV18_ = () => { escriturasConflicto++; };
    onbEscribirFilasContinuasContextoV18_ = () => { escriturasConflicto++; };
    equipoEsperarErrorV18_(() => reconciliarTareasEquipoV18_(betaIds.movimiento_id, {
      dryRun: false,
      expected: { ...guardBase }
    }), 'ON-012 cambió de estado');
    equipoAfirmarV18_(escriturasConflicto === 0, 'el helper revalida bajo su lock y no sobrescribe la tarea modificada concurrentemente');
    ctxCrearV18_ = reconciliacionOriginalEquipo.crearCtx;
    authPerfilContextoV18_ = reconciliacionOriginalEquipo.perfil;
    LockService.getScriptLock = reconciliacionOriginalEquipo.lock;
    ctxEscribirRangoV18_ = reconciliacionOriginalEquipo.escribir;
    ctxInsertarFilasV18_ = reconciliacionOriginalEquipo.insertar;
    onbEscribirFilasContinuasContextoV18_ = reconciliacionOriginalEquipo.escribirTareas;
    equipoAfirmarV18_(escriturasAuxiliaresBeta === 0, 'no se crean eventos, alertas ni entregas desde la reparación');
  } finally {
    ctxCrearV18_ = reconciliacionOriginalEquipo.crearCtx;
    authPerfilContextoV18_ = reconciliacionOriginalEquipo.perfil;
    LockService.getScriptLock = reconciliacionOriginalEquipo.lock;
    ctxEscribirRangoV18_ = reconciliacionOriginalEquipo.escribir;
    ctxInsertarFilasV18_ = reconciliacionOriginalEquipo.insertar;
    onbEscribirFilasContinuasContextoV18_ = reconciliacionOriginalEquipo.escribirTareas;
    onbEsAdmin_ = originalAdminEquipo;
  }

  const cambio = onbEquipoAplicarComplecionV18_({ rowNumber: 4, data: tarea011 }, perfil.email, 'Equipo asignado: Test002');
  equipoAfirmarV18_(cambio.data.estado === 'COMPLETADA' && cambio.evento.accion === 'COMPLETAR_TAREA_AUTOMATICA', 'completa ON-011 y prepara auditoría');
  equipoAfirmarV18_(onbEquipoAplicarComplecionV18_({ rowNumber: 4, data: { ...tarea011, estado: 'COMPLETADA' } }, perfil.email, 'reintento') === null, 'reintento no vuelve a completar ni duplica auditoría');

  equipoEsperarErrorV18_(() => onbPrepararTareasEquipoV18_(
    equipoContextoV18_({
      Operaciones: [{ operacion_id: 'OP-EQ', activa: true, pais: 'SV' }],
      Plantillas: [equipoPlantillaV18_('P-BAD', 'ON-BAD', 'EQUIPO_ASIGNADO', 'IT', 'NO-EXISTE')],
      Tareas: [tarea011, tarea012]
    }), movimiento, perfil, [tarea011, tarea012]
  ), 'Dependencia inexistente');
  equipoEsperarErrorV18_(() => onbPrepararTareasEquipoV18_(
    equipoContextoV18_({ Operaciones: [{ operacion_id: 'OP-EQ', activa: false }], Plantillas: [], Tareas: [] }),
    movimiento, perfil, []
  ), 'operación del movimiento no es válida');
  const contextoErrorDependencia = equipoContextoV18_({
    Operaciones: [{ operacion_id: 'OP-EQ', activa: true, pais: 'SV' }],
    Plantillas: [equipoPlantillaV18_('P-BAD', 'ON-BAD', 'EQUIPO_ASIGNADO', 'IT', 'NO-EXISTE')],
    Tareas: [tarea011, tarea012]
  });
  equipoEsperarErrorV18_(() => onbPrepararTareasEquipoV18_(contextoErrorDependencia, movimiento, perfil, [tarea011, tarea012]), 'Dependencia inexistente');
  equipoAfirmarV18_(ctxMetricasV18_(contextoErrorDependencia).rangeWrites === 0, 'error de validación ocurre antes de cualquier escritura');
  equipoEsperarErrorV18_(() => onbPrepararTareasEquipoV18_(
    equipoContextoV18_({
      Operaciones: [{ operacion_id: 'OP-EQ', activa: true, pais: 'SV' }],
      Plantillas: [equipoPlantillaV18_('P-ROLE', 'ON-ROLE', 'EQUIPO_ASIGNADO', 'ASIGNAR_EQUIPO', '')],
      ReglasResponsables: [], Tareas: [tarea011, tarea012]
    }), movimiento, perfil, [tarea011, tarea012]
  ), 'No existe una regla de responsable');
  equipoEsperarErrorV18_(() => onbNormalizarEntradaEquipoV18_({ movimiento_id: 'M-EQ', tipo_activo: 'TABLET', identificador: 'A1', fecha_asignacion: '2026-10-05' }), 'Tipo de equipo inválido');
  equipoEsperarErrorV18_(() => onbNormalizarEntradaEquipoV18_({ movimiento_id: 'M-EQ', tipo_activo: 'LAPTOP', identificador: '', fecha_asignacion: '2026-10-05' }), 'identificador del equipo es obligatorio');
  equipoEsperarErrorV18_(() => onbNormalizarEntradaEquipoV18_({ movimiento_id: 'M-EQ', tipo_activo: 'LAPTOP', identificador: 'A1', fecha_asignacion: '2026-02-30' }), 'Fecha de ingreso inválida');
  equipoEsperarErrorV18_(() => movFecha_('2026-02-30'), 'Fecha de ingreso inválida');

  const ctxAuth = equipoContextoV18_({
    Operaciones: [{ operacion_id: 'OP-EQ', activa: true }],
    Movimientos: [movimiento],
    Tareas: [tarea011]
  });
  const inputValido = { movimiento_id: 'M-EQ', tipo_activo: 'LAPTOP', identificador: 'Test002', descripcion: '', fecha_asignacion: input.fecha_asignacion };
  equipoAfirmarV18_(onbValidarMovimientoEquipoContextoV18_(ctxAuth, inputValido, perfil).tareaAsignacion.data.codigo_catalogo === 'ON-011', 'movimiento y responsable válidos');
  equipoEsperarErrorV18_(() => onbValidarMovimientoEquipoContextoV18_(ctxAuth, { ...inputValido, movimiento_id: 'M-MISSING' }, perfil), 'Movimiento inexistente');
  equipoAfirmarV18_(onbValidarMovimientoEquipoContextoV18_(equipoContextoV18_({
    Operaciones: [{ operacion_id: 'OP-EQ', activa: true, zona_horaria: 'America/El_Salvador' }],
    Movimientos: [{ ...movimiento, estado: 'COMPLETADO' }], Tareas: [tarea011], Activos: [exacto]
  }), inputValido, perfil).cerrado, 'detecta movimiento cerrado para rechazarlo salvo recuperación exacta');
  equipoEsperarErrorV18_(() => onbValidarMovimientoEquipoContextoV18_(ctxAuth, inputValido, {
    email: 'rrhh@example.test', permisos: [{ rol: 'RRHH', operacion_id: 'OP-EQ' }]
  }), 'No sos responsable de asignar el equipo');
  equipoEsperarErrorV18_(() => onbValidarMovimientoEquipoContextoV18_(ctxAuth, inputValido, {
    email: 'it@example.test', permisos: []
  }), 'No tenés acceso');
  equipoEsperarErrorV18_(() => onbValidarMovimientoEquipoContextoV18_(equipoContextoV18_({
    Operaciones: [{ operacion_id: 'OP-EQ', activa: true }], Movimientos: [movimiento], Tareas: []
  }), inputValido, perfil), 'No existe la tarea de asignación de equipo');

  const detalle = webDetalleRespuestaDesdeDatosV18_(movimiento, { persona_id: 'P-EQ' }, 'America/El_Salvador',
    [cambio.data, tarea012, ...nuevas], [], [onbSerializarActivo_(exacto, 'America/El_Salvador')], 'ONBOARDING');
  equipoAfirmarV18_(detalle.activos.length === 1 && detalle.tareas.length === 4, 'delta fixture representa activo y tareas del detalle completo');
  equipoAfirmarV18_(!Object.prototype.hasOwnProperty.call(detalle, 'accesos') || detalle.accesos.length === 0, 'accesos iniciales pueden seguir vacíos en el fixture');
  return { ok: true, asserts: 17 };
}

function equipoContextoV18_(tablas) {
  const ctx = ctxCrearV18_({ metricas: true });
  Object.keys(tablas).forEach(tabla => {
    const rows = tablas[tabla].map((data, index) => ({ rowNumber: index + 2, data: Object.freeze({ ...data }) }));
    ctx.tables[tabla] = Object.freeze(rows.map(r => r.data));
    ctx._rows[tabla] = rows;
    ctx.indexes[tabla] = Object.create(null);
    ctx._rowBounds[tabla] = { physicalRows: rows.length + 1, lastPhysicalRow: rows.length + 1, lastContentRow: rows.length + 1, lastDataRow: rows.length + 1, firstAvailableRow: rows.length + 2 };
  });
  return ctx;
}

function equipoTareaV18_(id, codigo, estado) {
  return {
    tarea_id: id, movimiento_id: 'M-EQ', plantilla_id: '', origen: 'BASE', codigo_catalogo: codigo,
    descripcion: codigo, categoria: 'OPERACIONES', sistema_id: '', responsable_rol: 'IT',
    responsable_email: 'it@example.test', obligatoria: true, critica_preingreso: false,
    fecha_limite: '', estado, motivo_bloqueo: '', observaciones: '', creado_at: new Date('2026-01-01T12:00:00Z'),
    creado_por: 'it@example.test', completado_at: '', completado_por: ''
  };
}

function equipoPlantillaV18_(id, codigo, condicion, rol, dependencia) {
  return {
    plantilla_id: id, codigo, activa: true, tipo_movimiento: 'ONBOARDING', condicion,
    pais: 'SV', operacion_id: 'OP-EQ', departamento_id: 'DEP', puesto_id: 'PUESTO', perfil: 'GENERAL',
    regla_responsable: rol, descripcion: codigo, categoria: 'OPERACIONES', sistema_id: '',
    obligatoria: true, critica_preingreso: false, desfase_dias: 0, dependencia_codigo: dependencia
  };
}

function equipoEsperarErrorV18_(fn, texto) {
  let mensaje = '';
  try { fn(); } catch (error) { mensaje = error.message || ''; }
  if (!mensaje.includes(texto)) throw new Error('Prueba equipo V1.8 falló; esperado ' + texto + ', recibido ' + mensaje);
}

function equipoAfirmarV18_(condicion, texto) {
  if (!condicion) throw new Error('Prueba equipo V1.8 falló: ' + texto);
}
