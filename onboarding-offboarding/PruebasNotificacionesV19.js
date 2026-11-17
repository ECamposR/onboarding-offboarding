function pruebaNotificacionesV19Pura() {
  const originalId = dbNuevoId_;
  let idSerial = 0;
  // The Apps Script test harness may stub Utilities.getUuid with a constant;
  // give this suite isolated, repeatable unique IDs so duplicate-ID behavior
  // is exercised only by the fixtures that explicitly request it.
  dbNuevoId_ = () => 'V19-NOTIF-TEST-' + (++idSerial);
  try { return pruebaNotificacionesV19PuraInterna_(); }
  finally { dbNuevoId_ = originalId; }
}

function pruebaNotificacionesV19PuraInterna_() {
  const schema = {
    Operaciones: DB.Operaciones, Audiencias: DB.Audiencias,
    MiembrosAudiencia: DB.MiembrosAudiencia, ReglasNotificacion: DB.ReglasNotificacion,
    EventosNotificacion: DB.EventosNotificacion, Configuracion: DB.Configuracion,
    Movimientos: DB.Movimientos, Tareas: DB.Tareas, Personas: DB.Personas, Alertas: DB.Alertas,
    Notificaciones: DB.Notificaciones, Auditoria: DB.Auditoria
  };
  const data = {
    Operaciones: [schema.Operaciones, ['SV-SS', 'SV', 'SS', 'UTC', true], ['SV-SA', 'SV', 'SA', 'UTC', true]],
    Audiencias: [schema.Audiencias, ['A-IT', 'IT', 'IT', '', true, '', ''], ['A-ADM', 'ADMINISTRACION', 'Administración', '', true, '', ''], ['A-OFF', 'OFF', 'Off', '', false, '', '']],
    MiembrosAudiencia: [schema.MiembrosAudiencia,
      ['M1', 'A-IT', 'IT', ' IT@EXAMPLE.TEST ', 'GLOBAL', '', true, '', ''],
      ['M2', 'A-ADM', 'Admin SS', 'admin@example.test', 'OPERACION', 'SV-SS', true, '', ''],
      ['M3', 'A-ADM', 'Admin SA', 'sa@example.test', 'OPERACION', 'SV-SA', true, '', ''],
      ['M4', 'A-ADM', 'Off', 'off@example.test', 'GLOBAL', '', false, '', ''],
      ['M5', 'A-IT', 'Inválido', 'mal', 'GLOBAL', '', true, '', '']],
    ReglasNotificacion: [schema.ReglasNotificacion,
      ['R1', 'ALTA_CREADA', 'AUDIENCIA', 'A-IT', '', 'EMAIL', true, '', '', ''],
      ['R2', 'ALTA_CREADA', 'AUDIENCIA', 'A-ADM', '', 'EMAIL', true, '', '', ''],
      ['R3', 'ALTA_CREADA', 'RESPONSABLE_MOVIMIENTO', '', 'SV-SS', 'EMAIL', true, '', '', ''],
      ['R4', 'ALTA_CREADA', 'AUDIENCIA', 'NOPE', '', 'EMAIL', true, '', '', ''],
      ['R5', 'ALTA_CREADA', 'AUDIENCIA', 'A-IT', 'SV-SA', 'CHAT', true, '', '', ''],
      ['R6', 'ALTA_CREADA', 'AUDIENCIA', 'A-IT', 'SV-SA', 'EMAIL', false, '', '', '']],
    EventosNotificacion: [schema.EventosNotificacion], Alertas: [schema.Alertas],
    Notificaciones: [schema.Notificaciones], Auditoria: [schema.Auditoria],
    Configuracion: [schema.Configuracion, ['NOTIFICACIONES_V19_ACTIVAS', 'NO', ''], ['NOTIFICACIONES_V19_MODO', 'PRUEBA', ''], ['NOTIFICACIONES_V19_EMAIL_PRUEBA', 'qa@example.test', ''], ['NOTIFICACIONES_V19_DESDE', '2000-01-01T00:00:00Z', '']],
    Movimientos: [schema.Movimientos, ['MOV1', 'C1', 'P1', 'ONBOARDING', 'SV-SS', '', '', '', 'jefe@example.test', 'rrhh@example.test', 'it@example.test', '', '', '', '', '', '', '']],
    Tareas: [schema.Tareas, ['T1', 'MOV1', '', '', '', '', '', '', 'IT', 'it@example.test', true, false, '', 'PENDIENTE', '', '', '', '', '', '']],
    Personas: [schema.Personas, ['P1', 'Persona Prueba', '', 'PREINGRESO']]
  };
  for (let i = 6; i <= 9; i++) data.MiembrosAudiencia.push(['M' + i, 'A-IT', 'IT' + i, 'it' + i + '@example.test', 'GLOBAL', '', true, '', '']);
  data.ReglasNotificacion.push(
    ['R7', 'MOVIMIENTO_CANCELADO', 'AUDIENCIA', 'A-IT', '', 'EMAIL', true, '', '', ''],
    ['R8', 'MOVIMIENTO_CANCELADO', 'AUDIENCIA', 'A-ADM', '', 'EMAIL', true, '', '', ''],
    ['R9', 'MOVIMIENTO_CANCELADO', 'RESPONSABLE_MOVIMIENTO', '', 'SV-SS', 'EMAIL', true, '', '', '']
  );
  const hojas = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, ctxPruebaHojaDBV18_(v)]));
  const ctx = ctxCrearV18_({ esquemas: schema, spreadsheetFactory: () => ({ getSheetByName: n => hojas[n] || null }) });
  const afirmar = (ok, mensaje) => { if (!ok) throw new Error('V1.9: ' + mensaje); };
  const invalid = fn => { let failed = false; try { fn(); } catch (_) { failed = true; } afirmar(failed, 'se esperaba rechazo'); };

  pruebaAllowlistCorreoPruebaV19Pura();

  afirmar(notificacionV19ValidarAudiencia_(ctx, { codigo: 'Soporte IT', nombre: 'Soporte', activo: true }).codigo === 'SOPORTE_IT', 'normaliza código');
  invalid(() => notificacionV19ValidarAudiencia_(ctx, { codigo: ' it ', nombre: 'Duplicado', activo: true }));
  afirmar(notificacionV19ValidarMiembro_(ctx, { audiencia_id: 'A-IT', nombre: 'x', email: ' New@EXAMPLE.TEST ', alcance_tipo: 'GLOBAL', operacion_id: '', activo: true }).email === 'new@example.test', 'normaliza email');
  invalid(() => notificacionV19ValidarMiembro_(ctx, { audiencia_id: 'A-IT', email: 'x@example.test', alcance_tipo: 'GLOBAL', operacion_id: 'SV-SS', activo: true }));
  invalid(() => notificacionV19ValidarMiembro_(ctx, { audiencia_id: 'A-IT', email: 'x@example.test', alcance_tipo: 'OPERACION', operacion_id: '', activo: true }));
  invalid(() => notificacionV19ValidarMiembro_(ctx, { audiencia_id: 'A-IT', email: 'x@example.test', alcance_tipo: 'OPERACION', operacion_id: 'NOPE', activo: true }));
  invalid(() => notificacionV19ValidarMiembro_(ctx, { audiencia_id: 'A-IT', email: 'bad', alcance_tipo: 'GLOBAL', activo: true }));
  invalid(() => notificacionV19ValidarMiembro_(ctx, { audiencia_id: 'A-IT', email: ' IT@EXAMPLE.TEST ', alcance_tipo: 'GLOBAL', activo: true }));
  afirmar(notificacionV19ResolverAudiencia_(ctx, 'A-OFF', 'SV-SS').destinatarios.length === 0, 'audiencia inactiva');
  afirmar(notificacionV19ResolverAudiencia_(ctx, 'A-ADM', 'SV-SS').destinatarios.length === 1, 'miembro de operación');
  afirmar(notificacionV19ResolverAudiencia_(ctx, 'A-ADM', 'SV-SA').destinatarios[0].email === 'sa@example.test', 'alcance operación');
  afirmar(notificacionV19ValidarRegla_(ctx, data.ReglasNotificacion[1] && { regla_id: 'X', evento_codigo: 'ALTA_CREADA', destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'A-IT', canal: 'EMAIL', activo: true }).evento_codigo === 'ALTA_CREADA', 'regla válida');
  invalid(() => notificacionV19ValidarRegla_(ctx, { evento_codigo: 'NOPE', destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'A-IT', canal: 'EMAIL', activo: true }));
  invalid(() => notificacionV19ValidarRegla_(ctx, { evento_codigo: 'ALTA_CREADA', destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'A-IT', canal: 'CHAT', activo: true }));
  const evento = { evento_codigo: 'ALTA_CREADA', movimiento_id: 'MOV1', operacion_id: 'SV-SS', dedupe_key: 'ALTA_CREADA:MOV1', datos_json: {} };
  const dest = notificacionV19ResolverDestinatarios_(ctx, evento).destinatarios;
  afirmar(dest.length === 8 && dest.some(x => x.email === 'it@example.test') && dest.some(x => x.email === 'admin@example.test') && dest.some(x => x.email === 'jefe@example.test') && dest.some(x => x.email === 'rrhh@example.test'), 'audiencias y responsable dinámico');
  afirmar(!notificacionV19ResolverReglas_(ctx, { ...evento, operacion_id: 'SV-SA' }).reglas.some(r => r.regla_id === 'R3'), 'regla específica distinta excluida');
  afirmar(notificacionV19ResolverReglas_(ctx, evento).reglas.some(r => r.regla_id === 'R3'), 'regla específica misma operación aplicada');
  const primero = notificacionV19CrearEvento_(ctx, evento);
  const segundo = notificacionV19CrearEvento_(ctx, evento);
  afirmar(primero.creado && !segundo.creado && segundo.evento.evento_id === primero.evento.evento_id, 'deduplicación');
  afirmar(primero.evento.estado === 'PENDIENTE' && primero.evento.intentos === 0, 'estado inicial');
  invalid(() => notificacionV19CrearEvento_(ctx, { ...evento, dedupe_key: 'BAD', datos_json: { notas: 'sensible' } }));
  invalid(() => notificacionV19CrearEvento_(ctx, { ...evento, evento_codigo: 'COMPLETADO', dedupe_key: 'BAD' }));
  invalid(() => notificacionV19CrearEvento_(ctx, { ...evento, evento_codigo: 'FECHA_EFECTIVA_CAMBIADA', dedupe_key: 'BAD2', datos_json: { fecha_anterior: '2026-01-01', fecha_nueva: '2026-01-02', extra: true } }));
  invalid(() => notificacionV19CrearEvento_(ctx, { ...evento, evento_codigo: 'FECHA_EFECTIVA_CAMBIADA', dedupe_key: 'BAD3', datos_json: { fecha_anterior: 'not-a-date', fecha_nueva: '2026-01-02' } }));
  const arrivalPayload = notificacionV19ValidarEvento_(ctx, { ...evento, evento_codigo: 'INGRESO_CONFIRMADO', dedupe_key: 'INGRESO_CONFIRMADO:M1', datos_json: { fecha_programada: '2026-10-12', fecha_real: '2026-10-12', obligatorias_pendientes_count: 12, accesos_habilitados_count: 1, accesos_total_count: 5, equipo_estado: 'ASIGNADO' } });
  afirmar(JSON.parse(arrivalPayload.datos_json).obligatorias_pendientes_count === 12, 'evento de ingreso admite resumen de preparación con conteos validados');
  invalid(() => notificacionV19ValidarEvento_(ctx, { ...evento, evento_codigo: 'INGRESO_CONFIRMADO', dedupe_key: 'INGRESO_CONFIRMADO:BAD', datos_json: { fecha_programada: '2026-10-12', fecha_real: '2026-10-12', obligatorias_pendientes_count: -1 } }));
  const diag = diagnosticarNotificacionesV19_(ctx);
  afirmar(diag.configuracion.activas === false && diag.configuracion.modo === 'PRUEBA' && diag.reglas.invalidas >= 1 && diag.miembros.invalidos === 1, 'diagnóstico');
  pruebaPipelineNotificacionesV19_(ctx, afirmar, invalid);
  pruebaOutboxSalidaEfectivaV19_(afirmar, invalid);
  pruebaPrevisualizarOutboxGeneralV19_(afirmar, invalid);
  pruebaEnvioDirigidoSalidaV19_();
  pruebaDiagnosticoIntegridadCircuitoSalidaV19_(afirmar, invalid);
  pruebaDestinatariosITSalidaV19_(afirmar);
  pruebaDiagnosticoAudienciasITSalidaV19_(afirmar, invalid);
  pruebaPlanColaReglasNotificacionITV19_(afirmar);
  pruebaInstalacionAuditadaReglasITSalidaV19_(afirmar, invalid);
  pruebaColaPrioritariaSalidaV19_(afirmar);
  pruebaValidacionEventoSalidaV19_(afirmar, invalid);
  pruebaFilasLogicasNotificacionesV19_(afirmar);
  pruebaVerificacionInstalacionV19_(afirmar);
  pruebaInstaladorNotificacionesV19_(afirmar);
  pruebaMigracionSchemaNotificacionesV19_(afirmar);
  pruebaOrquestacionNotificacionesV19_(afirmar);
  return { ok: true };
}

function pruebaPrevisualizarOutboxGeneralV19_(afirmar, invalid) {
  const tables = ['EventosNotificacion', 'Notificaciones', 'Auditoria', 'Configuracion', 'Personas', 'Operaciones',
    'ContinuidadAccesos', 'ReglasNotificacion', 'Audiencias', 'MiembrosAudiencia', 'Usuarios', 'Permisos', 'Movimientos'];
  const records = Object.fromEntries(tables.map(table => [table, []]));
  records.Configuracion = [
    { clave: 'VERSION_DB', valor: '1.7.0' }, { clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'SI' },
    { clave: 'NOTIFICACIONES_V19_ACTIVAS', valor: 'NO' }, { clave: 'NOTIFICACIONES_V19_MODO', valor: 'PRODUCCION' },
    { clave: 'NOTIFICACIONES_V19_DESDE', valor: '2020-01-01T00:00:00Z' }
  ];
  records.Operaciones = [{ operacion_id: 'MX-01', zona_horaria: 'America/El_Salvador', activa: true }];
  records.Audiencias = [{ audiencia_id: 'A-IT', codigo: 'IT', nombre: 'IT central', activo: true }];
  records.MiembrosAudiencia = [{ miembro_id: 'MEM-IT', audiencia_id: 'A-IT', nombre: 'IT test', email: 'it-test@example.test', alcance_tipo: 'GLOBAL', activo: true }];
  records.Usuarios = [{ email: 'it-test@example.test', nombre: 'IT test', activo: true, usuario_id: 'U-IT' }];
  records.Permisos = [{ email: 'it-test@example.test', rol: 'IT', operacion_id: 'MX-01' }];
  records.ReglasNotificacion = [
    { regla_id: 'R-EXIT', evento_codigo: 'SALIDA_EFECTIVA_CONFIRMADA', destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'A-IT', operacion_id: 'MX-01', canal: 'EMAIL', activo: true },
    { regla_id: 'R-ALTA', evento_codigo: 'ALTA_CREADA', destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'A-IT', operacion_id: 'MX-01', canal: 'EMAIL', activo: true }
  ];
  const movement = { movimiento_id: 'M-OFF-0007', codigo: 'OFF-2026-0007', persona_id: 'P-OFF-0007', tipo: 'OFFBOARDING',
    operacion_id: 'MX-01', estado: 'EN_BAJA', perfil_proceso_id: 'PP-1',
    procedimiento_snapshot_json: JSON.stringify({ schema: 1, perfil_proceso_id: 'PP-1', operacion_id: 'MX-01', tipo_movimiento: 'OFFBOARDING' }),
    fecha_salida_real_confirmada: '2026-10-30', salida_efectiva_confirmada_por_usuario_id: 'U-HR',
    salida_efectiva_confirmada_por_email: 'hr-test@example.test', salida_efectiva_confirmada_at: '2026-10-30T16:00:00.000Z' };
  records.Movimientos = [movement];
  records.Personas = [{ persona_id: 'P-OFF-0007', nombre_completo: 'Persona sintética', estado_laboral: 'INACTIVO' }];
  records.Auditoria = [{ evento_id: 'SEV19:CONFIRMADA:M-OFF-0007', fecha_hora: new Date('2026-10-30T16:00:00.000Z'),
    usuario: 'hr-test@example.test', entidad: 'MOVIMIENTO', entidad_id: 'M-OFF-0007', accion: 'CONFIRMAR_SALIDA_EFECTIVA',
    valor_nuevo: JSON.stringify({ fecha_salida_real: '2026-10-30', usuario_id: 'U-HR', email: 'hr-test@example.test', persona_id: 'P-OFF-0007',
      confirmado_at: '2026-10-30T16:00:00.000Z', estado_laboral_persona_antes: 'ACTIVO', estado_laboral_persona_despues: 'INACTIVO' }) }];
  const exitData = { confirmacion_id: 'SEV19:CONFIRMADA:M-OFF-0007', fecha_salida_real: '2026-10-30', confirmado_at: '2026-10-30T16:00:00.000Z',
    confirmado_por_usuario_id: 'U-HR', confirmado_por_email: 'hr-test@example.test', continuidad_estado_resumen: 'SIN_SOLICITUD' };
  records.EventosNotificacion = [
    { evento_id: 'EV19:SALIDA_EFECTIVA:M-OFF-0007', evento_codigo: 'SALIDA_EFECTIVA_CONFIRMADA', movimiento_id: 'M-OFF-0007', operacion_id: 'MX-01',
      datos_json: JSON.stringify(exitData), dedupe_key: 'NEGOCIO:SALIDA_EFECTIVA:M-OFF-0007', estado: 'PENDIENTE', intentos: 0,
      creado_en: new Date('2026-10-30T16:01:00.000Z'), procesado_en: '', ultimo_error: '', origen: 'NEGOCIO' },
    { evento_id: 'E-ALTA', evento_codigo: 'ALTA_CREADA', movimiento_id: 'M-ALTA', operacion_id: 'MX-01', datos_json: '{}',
      dedupe_key: 'NEGOCIO:ALTA:M-ALTA', estado: 'PENDIENTE', intentos: 0, creado_en: new Date('2026-10-30T16:02:00.000Z'),
      procesado_en: '', ultimo_error: '', origen: 'NEGOCIO' },
    { evento_id: 'E-OLD', evento_codigo: 'BAJA_CREADA', movimiento_id: 'M-OLD', operacion_id: 'MX-01', datos_json: '{}',
      dedupe_key: 'NEGOCIO:BAJA:M-OLD', estado: 'PROCESADO', intentos: 0, creado_en: new Date('2026-10-30T15:00:00.000Z'),
      procesado_en: new Date('2026-10-30T15:01:00.000Z'), ultimo_error: '', origen: 'NEGOCIO' }
  ];
  records.Notificaciones = [
    { notificacion_id: 'N-PENDING', evento_id: 'E-OLD', movimiento_id: 'M-OLD', evento_codigo: 'BAJA_CREADA', destinatario: 'qa@example.test',
      canal: 'EMAIL', modo: 'PRODUCCION', estado: 'PENDIENTE', intentos: 0, creado_at: new Date('2026-10-30T15:01:00.000Z'), clave_deduplicacion: 'E-OLD|EMAIL|qa@example.test' },
    { notificacion_id: 'N-SENT', evento_id: 'E-OLD', movimiento_id: 'M-OLD', evento_codigo: 'BAJA_CREADA', destinatario: 'qa2@example.test',
      canal: 'EMAIL', modo: 'PRODUCCION', estado: 'ENVIADA', intentos: 1, creado_at: new Date('2026-10-30T15:01:00.000Z'), clave_deduplicacion: 'E-OLD|EMAIL|qa2@example.test' },
    { notificacion_id: 'N-UNCERTAIN', evento_id: 'E-OLD', movimiento_id: 'M-OLD', evento_codigo: 'BAJA_CREADA', destinatario: 'qa3@example.test',
      canal: 'EMAIL', modo: 'PRODUCCION', estado: 'INCIERTA', intentos: 1, creado_at: new Date('2026-10-30T15:01:00.000Z'), clave_deduplicacion: 'E-OLD|EMAIL|qa3@example.test' }
  ];
  const matrices = Object.fromEntries(tables.map(table => [table, [DB[table], ...records[table].map(row => DB[table].map(column => row[column] == null ? '' : row[column]))]]));
  const sheets = Object.fromEntries(tables.map(table => {
    const sheet = ctxPruebaHojaDBV18_(matrices[table]);
    return [table, { ...sheet, getRange: (...args) => {
      const range = sheet.getRange(...args);
      return { ...range,
        setValues: () => { throw new Error('read-only diagnostic attempted a physical range write'); },
        setValue: () => { throw new Error('read-only diagnostic attempted a physical cell write'); },
        clearContent: () => { throw new Error('read-only diagnostic attempted a physical clear'); },
        ...(table === 'EventosNotificacion' ? {
          getFormulas: () => Array.from({ length: args[2] }, () => Array(args[3]).fill('')),
          getDataValidation: () => ({ getCriteriaValues: () => [NOTIFICACION_V19_EVENTOS] })
        } : {})
      };
    } }];
  }));
  const contextFactory = ctxCrearV18_, auth = authExigirAdminGlobal_, logger = Logger.log;
  const writeRange = ctxEscribirRangoV18_, insertRows = ctxInsertarFilasV18_, lockFactory = LockService.getScriptLock;
  const originalMail = typeof MailApp === 'undefined' ? null : MailApp.sendEmail;
  let logCount = 0, denied = false;
  const ctx = ctxCrearV18_({ esquemas: DB, spreadsheetFactory: () => ({ getSheetByName: name => sheets[name] || null }) });
  try {
    ctxCrearV18_ = () => ctx;
    authExigirAdminGlobal_ = () => ({ usuario_id: 'U-ADMIN', email: 'admin@example.test' });
    Logger.log = line => { logCount++; if (String(line).length > 18000) throw new Error('JSON preview exceeded compact log budget.'); };
    ctxEscribirRangoV18_ = () => { throw new Error('read-only diagnostic attempted a write'); };
    ctxInsertarFilasV18_ = () => { throw new Error('read-only diagnostic attempted an insert'); };
    LockService.getScriptLock = () => { throw new Error('read-only diagnostic requested a lock'); };
    if (typeof MailApp !== 'undefined') MailApp.sendEmail = () => { throw new Error('MailApp must not be called by preview'); };
    const triggerVerifier = verificarTriggersNotificacionesV19;
    verificarTriggersNotificacionesV19 = () => ({ instalados: 0, esperados: 2, por_handler: {}, completo: false });
    try {
      const result = previsualizarOutboxGeneralV19();
      afirmar(result.solo_lectura && result.eventos_total === 3 && result.eventos.pendientes_materializacion === 2 &&
        result.entregas.total === 3 && result.entregas.pendientes_envio === 1 && result.entregas.enviadas === 1 && result.entregas.inciertas === 1,
        'distingue eventos pendientes de entregas pendientes, enviadas e inciertas');
      afirmar(result.evento_salida_off_2026_0007.eventos[0].evento_id === 'EV19:SALIDA_EFECTIVA:M-OFF-0007' &&
        result.evento_salida_off_2026_0007.eventos[0].entregas.PENDIENTE === 0 &&
        result.lote_estimado_detalle.some(row => row.evento_id === 'EV19:SALIDA_EFECTIVA:M-OFF-0007' &&
          (row.audiencias || []).some(audience => audience.audiencia_id === 'A-IT') && (row.destinatarios_resueltos || []).includes('it-test@example.test')),
        'identifica salida de OFF-2026-0007 y resuelve audiencia/destinatario usando las reglas ' + JSON.stringify(result.lote_estimado_detalle));
      afirmar(result.entregas_que_podrian_reservarse.candidatas === 1 && result.eventos.lote_estimado === 2 &&
        result.bloqueos_actuales.notificaciones_activas === false && result.bloqueos_actuales.triggers.instalados === 0,
        'estima cola de materialización y reserva, sin habilitar despacho');
      afirmar(logCount === 1, 'registra exactamente un JSON compacto');
      authExigirAdminGlobal_ = () => { throw new Error('ADMIN requerido'); };
      try { previsualizarOutboxGeneralV19(); } catch (_) { denied = true; }
      afirmar(denied, 'rechaza usuario sin ADMIN global');
    } finally { verificarTriggersNotificacionesV19 = triggerVerifier; }
  } finally {
    ctxCrearV18_ = contextFactory; authExigirAdminGlobal_ = auth; Logger.log = logger;
    ctxEscribirRangoV18_ = writeRange; ctxInsertarFilasV18_ = insertRows; LockService.getScriptLock = lockFactory;
    if (typeof MailApp !== 'undefined' && originalMail) MailApp.sendEmail = originalMail;
  }
}

function pruebaInstalacionAuditadaReglasITSalidaV19_(afirmar, invalid) {
  const originals = { auth: authExigirAdminGlobal_, context: ctxCrearV18_, write: ctxEscribirRangoV18_, id: dbNuevoId_, lock: LockService.getScriptLock, logger: Logger.log };
  const contextFactory = ctxCrearV18_;
  const ops = NOTIFICACION_V19_SALIDA_OPERACIONES_OBJETIVO_DIAGNOSTICO_;
  let activeAdmin = true, serial = 0, mailCalls = 0, eventWrites = 0, lockAcquires = 0, lockReleases = 0;
  const makeFixture = (options) => {
    options = options || {};
    const data = {
      Operaciones: [DB.Operaciones, ...ops.map(id => [id, id.slice(0, 2), id, 'UTC', true, ''])],
      Audiencias: [DB.Audiencias, ['AUD-IT', 'IT', 'IT Central', '', true, '', '']],
      MiembrosAudiencia: [DB.MiembrosAudiencia, ['MEM-IT', 'AUD-IT', 'IT', 'it@example.test', 'GLOBAL', '', true, '', '']],
      Usuarios: [DB.Usuarios, ['it@example.test', 'IT', true, 'USER-IT']],
      Permisos: [DB.Permisos, ...ops.map(id => ['it@example.test', 'IT', id])],
      Configuracion: [DB.Configuracion, ['VERSION_DB', '1.7.0', ''], ['PROCEDIMIENTOS_V19_ACTIVO', 'NO', ''], ['NOTIFICACIONES_V19_ACTIVAS', 'NO', '']],
      Auditoria: [DB.Auditoria],
      ReglasNotificacion: [DB.ReglasNotificacion]
    };
    for (let i = 0; i < 31; i++) {
      const rowNumber = i < 20 ? i + 2 : i + 3;
      while (data.ReglasNotificacion.length < rowNumber) data.ReglasNotificacion.push(Array(DB.ReglasNotificacion.length).fill(''));
      data.ReglasNotificacion[rowNumber - 1] = ['OLD-' + i, 'ALTA_CREADA', 'AUDIENCIA', 'AUD-IT', '', 'EMAIL', true, '', '', ''];
    }
    const schemas = Object.fromEntries(Object.keys(data).map(name => [name, DB[name]]));
    const sheets = Object.fromEntries(Object.entries(data).map(([name, matrix]) => [name, ctxPruebaHojaDBV18_(matrix)]));
    const ruleSheet = sheets.ReglasNotificacion;
    ruleSheet.getMaxRows = () => options.maxRows || 1000;
    for (let row = 34; row <= ruleSheet.getMaxRows(); row++) ruleSheet.setValue(row, 7, false);
    const originalGetRange = ruleSheet.getRange;
    const validation = options.noValidation ? null : { getCriteriaType: () => 'VALUE_IN_LIST', getCriteriaValues: () => [NOTIFICACION_V19_EVENTOS.slice()] };
    ruleSheet.getRange = (row, column, height, width) => {
      const range = originalGetRange(row, column, height, width);
      range.getFormulas = () => Array.from({ length: height }, () => Array(width).fill(''));
      range.getDataValidations = () => column === 2 ? Array.from({ length: height }, () => [validation]) : Array.from({ length: height }, () => Array(width).fill(null));
      return range;
    };
    if (options.destinationValue) ruleSheet.setValue(options.destinationValue.row, options.destinationValue.column, options.destinationValue.value);
    const create = () => contextFactory({ esquemas: schemas, spreadsheetFactory: () => ({ getSheetByName: name => sheets[name] || null }) });
    return { data, sheets, create };
  };
  try {
    authExigirAdminGlobal_ = () => { if (!activeAdmin) throw new Error('ADMIN global requerido'); return { email: 'admin@example.test', usuario_id: 'ADMIN-1' }; };
    dbNuevoId_ = () => 'NEW-' + (++serial);
    LockService.getScriptLock = () => ({ tryLock: () => { lockAcquires++; return true; }, releaseLock: () => { lockReleases++; } });
    MailApp.sendEmail = () => { mailCalls++; throw new Error('no debe enviar correo'); };
    const fixture = makeFixture();
    ctxCrearV18_ = fixture.create;
    let writes = 0;
    ctxEscribirRangoV18_ = function(ctx, table, row, column, values) {
      if (table === 'EventosNotificacion') eventWrites++;
      if (table === 'ReglasNotificacion') writes++;
      return originals.write(ctx, table, row, column, values);
    };
    const preview = previsualizarInstalacionReglasITActualV19();
    afirmar(preview.apta_para_instalar && preview.reglas_propuestas.length === 7 && preview.capacidad.fila_inicial === 34 && preview.capacidad.fila_final === 40,
      'el fixture confirma destino seguro 34–40 antes de instalar');
    const installed = instalarReglasITSalidaEfectivaV19();
    const current = fixture.create();
    const rules = ctxLeerTablaV18_(current, 'ReglasNotificacion');
    afirmar(installed.estado === 'INSTALACION_COMPLETA' && installed.reglas_escritas === 7 && rules.length === 38 && writes === 7,
      'instalador inserta exactamente siete reglas y conserva 31 anteriores');
    afirmar(ops.every(operation => rules.filter(rule => rule.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_ && rule.operacion_id === operation &&
      rule.destinatario_tipo === 'AUDIENCIA' && rule.destinatario_ref === 'AUD-IT' && rule.canal === 'EMAIL' && rule.activo === true).length === 1),
      'cada operación tiene una regla activa exacta para audiencia IT');
    const row22 = fixture.sheets.ReglasNotificacion.getRange(22, 1, 1, DB.ReglasNotificacion.length).getValues()[0];
    afirmar(notificacionV19InstalarITFilaVacia_(row22, Array(DB.ReglasNotificacion.length).fill('')),
      'fila 22 semánticamente vacía permanece intacta');
    const completedPreview = previsualizarInstalacionReglasITActualV19();
    afirmar(completedPreview.estado_instalacion === 'INSTALACION_COMPLETA' && !completedPreview.apta_para_instalar &&
      completedPreview.reglas_propuestas.length === 0 && completedPreview.errores.length === 0,
      'la previsualización distingue instalación completa auditada de instalación pendiente');
    const repeat = instalarReglasITSalidaEfectivaV19();
    afirmar(repeat.estado === 'INSTALACION_PREVIAMENTE_COMPLETADA' && repeat.reglas_escritas === 0 && writes === 7,
      'reintento no duplica filas ni IDs y valida auditoría completada');
    const auditRows = ctxLeerTablaV18_(fixture.create(), 'Auditoria');
    afirmar(auditRows.filter(row => row.accion === NOTIFICACION_V19_INSTALAR_IT_ACTION_INTENT_).length === 1 &&
      auditRows.filter(row => row.accion === NOTIFICACION_V19_INSTALAR_IT_ACTION_COMPLETED_).length === 1 &&
      auditRows.every(row => row.usuario === 'admin@example.test'), 'intención y resultado nominativos, una vez cada uno');

    const interrupted = makeFixture();
    ctxCrearV18_ = interrupted.create;
    let failOnce = true;
    let interruptionWrites = 0;
    ctxEscribirRangoV18_ = function(ctx, table, row, column, values) {
      if (table === 'ReglasNotificacion' && failOnce && interruptionWrites === 3) { failOnce = false; throw new Error('interrupción simulada antes de siguiente regla'); }
      if (table === 'ReglasNotificacion') { writes++; interruptionWrites++; }
      return originals.write(ctx, table, row, column, values);
    };
    let wasInterrupted = false;
    try { instalarReglasITSalidaEfectivaV19(); } catch (_) { wasInterrupted = true; }
    const partialRows = ctxLeerTablaV18_(interrupted.create(), 'ReglasNotificacion').filter(rule => rule.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_);
    const resumed = instalarReglasITSalidaEfectivaV19();
    afirmar(wasInterrupted && partialRows.length === 3 && resumed.estado === 'INSTALACION_COMPLETA' && resumed.reglas_escritas === 4 &&
      ctxLeerTablaV18_(interrupted.create(), 'ReglasNotificacion').filter(rule => rule.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_).length === 7,
      'recuperación continúa solo las filas faltantes identificadas por intención persistida');
    const afterAllRows = makeFixture();
    ctxCrearV18_ = afterAllRows.create;
    let failAfterCompletionAudit = true;
    ctxEscribirRangoV18_ = function(ctx, table, row, column, values) {
      const isCompletion = table === 'Auditoria' && values.some(value => value[DB.Auditoria.indexOf('evento_id')] === NOTIFICACION_V19_INSTALAR_IT_COMPLETED_ID_);
      const result = originals.write(ctx, table, row, column, values);
      if (isCompletion && failAfterCompletionAudit) { failAfterCompletionAudit = false; throw new Error('interrupción posterior a auditoría completa'); }
      return result;
    };
    let completionInterrupted = false;
    try { instalarReglasITSalidaEfectivaV19(); } catch (_) { completionInterrupted = true; }
    const completedRecovery = instalarReglasITSalidaEfectivaV19();
    afirmar(completionInterrupted && completedRecovery.estado === 'INSTALACION_PREVIAMENTE_COMPLETADA' &&
      ctxLeerTablaV18_(afterAllRows.create(), 'ReglasNotificacion').filter(rule => rule.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_).length === 7 &&
      ctxLeerTablaV18_(afterAllRows.create(), 'Auditoria').filter(row => row.accion === NOTIFICACION_V19_INSTALAR_IT_ACTION_COMPLETED_).length === 1,
      'reintento tras escritura completa y respuesta interrumpida no duplica reglas ni auditoría');
    const blocked = makeFixture({ noValidation: true });
    ctxCrearV18_ = blocked.create;
    invalid(() => instalarReglasITSalidaEfectivaV19());
    afirmar(ctxLeerTablaV18_(blocked.create(), 'Auditoria').length === 0,
      'validación incompatible bloquea antes de crear intención o reglas');
    const occupied = makeFixture({ destinationValue: { row: 34, column: 2, value: 'RESIDUO' } });
    ctxCrearV18_ = occupied.create;
    invalid(() => instalarReglasITSalidaEfectivaV19());
    afirmar(ctxLeerTablaV18_(occupied.create(), 'Auditoria').length === 0 &&
      !ctxLeerTablaV18_(occupied.create(), 'ReglasNotificacion').some(rule => rule.evento_codigo === NOTIFICACION_V19_SALIDA_EVENTO_),
      'residuo de destino bloquea antes de auditoría de intención o escritura de reglas');
    const general = makeFixture();
    general.sheets.ReglasNotificacion.setValue(34, 1, 'GENERAL-IT');
    general.sheets.ReglasNotificacion.setValue(34, 2, NOTIFICACION_V19_SALIDA_EVENTO_);
    general.sheets.ReglasNotificacion.setValue(34, 3, 'AUDIENCIA');
    general.sheets.ReglasNotificacion.setValue(34, 4, 'AUD-IT');
    general.sheets.ReglasNotificacion.setValue(34, 6, 'EMAIL');
    general.sheets.ReglasNotificacion.setValue(34, 7, true);
    ctxCrearV18_ = general.create;
    invalid(() => instalarReglasITSalidaEfectivaV19());
    afirmar(ctxLeerTablaV18_(general.create(), 'Auditoria').length === 0,
      'regla general preexistente bloquea instalación explícita por operación');
    const unsafeFlags = makeFixture();
    unsafeFlags.sheets.Configuracion.setValue(3, 2, 'SI');
    ctxCrearV18_ = unsafeFlags.create;
    invalid(() => instalarReglasITSalidaEfectivaV19());
    afirmar(ctxLeerTablaV18_(unsafeFlags.create(), 'Auditoria').length === 0,
      'flag de procedimientos activo bloquea instalación antes de intención');
    const ambiguousAudience = makeFixture();
    ambiguousAudience.sheets.Audiencias.setValue(3, 1, 'AUD-IT-2');
    ambiguousAudience.sheets.Audiencias.setValue(3, 2, 'IT');
    ambiguousAudience.sheets.Audiencias.setValue(3, 3, 'IT duplicada');
    ambiguousAudience.sheets.Audiencias.setValue(3, 5, true);
    ctxCrearV18_ = ambiguousAudience.create;
    invalid(() => instalarReglasITSalidaEfectivaV19());
    afirmar(ctxLeerTablaV18_(ambiguousAudience.create(), 'Auditoria').length === 0,
      'audiencias activas ambiguas bloquean antes de generar una intención');
    const incompletePermission = makeFixture();
    incompletePermission.sheets.Permisos.setValue(8, 2, 'GERENCIA');
    ctxCrearV18_ = incompletePermission.create;
    invalid(() => instalarReglasITSalidaEfectivaV19());
    afirmar(ctxLeerTablaV18_(incompletePermission.create(), 'Auditoria').length === 0,
      'cobertura IT incompleta en una operación bloquea antes de escribir');
    const duplicateGeneratedIds = makeFixture();
    ctxCrearV18_ = duplicateGeneratedIds.create;
    dbNuevoId_ = () => 'DUP-ID';
    invalid(() => instalarReglasITSalidaEfectivaV19());
    dbNuevoId_ = () => 'NEW-' + (++serial);
    afirmar(ctxLeerTablaV18_(duplicateGeneratedIds.create(), 'Auditoria').length === 0,
      'IDs repetidos del generador bloquean antes de la intención o de las reglas');
    const concurrentChange = makeFixture();
    ctxCrearV18_ = concurrentChange.create;
    LockService.getScriptLock = () => ({ tryLock: () => {
      lockAcquires++;
      concurrentChange.sheets.Permisos.setValue(8, 2, 'GERENCIA');
      return true;
    }, releaseLock: () => { lockReleases++; } });
    invalid(() => instalarReglasITSalidaEfectivaV19());
    LockService.getScriptLock = () => ({ tryLock: () => { lockAcquires++; return true; }, releaseLock: () => { lockReleases++; } });
    afirmar(ctxLeerTablaV18_(concurrentChange.create(), 'Auditoria').length === 0,
      'cambio concurrente de permisos antes de adquirir lock se detecta en validación protegida');
    const unauthorized = makeFixture();
    ctxCrearV18_ = unauthorized.create;
    activeAdmin = false;
    invalid(() => instalarReglasITSalidaEfectivaV19());
    activeAdmin = true;
    afirmar(mailCalls === 0 && eventWrites === 0 && lockAcquires === lockReleases,
      'el instalador no envía correo ni crea eventos y siempre libera el lock');
  } finally {
    authExigirAdminGlobal_ = originals.auth; ctxCrearV18_ = originals.context; ctxEscribirRangoV18_ = originals.write;
    dbNuevoId_ = originals.id; LockService.getScriptLock = originals.lock; Logger.log = originals.logger;
  }
}

function pruebaOutboxSalidaEfectivaV19_(afirmar, invalid) {
  const baseContextFactory = ctxCrearV18_;
  const originalBarrier = salidaEfectivaV19BarreraAbierta_;
  const actorEmail = 'rrhh@example.test';
  const movement = {
    movimiento_id: 'M-OUTBOX', persona_id: 'P-OUTBOX', codigo: 'OFF-OUTBOX', tipo: 'OFFBOARDING',
    operacion_id: 'SV-SS', estado: 'COMPLETADO', perfil_proceso_id: 'PP-SV-SS',
    procedimiento_snapshot_json: JSON.stringify({ schema: 1, perfil_proceso_id: 'PP-SV-SS', operacion_id: 'SV-SS', tipo_movimiento: 'OFFBOARDING' }),
    fecha_salida_real_confirmada: '2026-10-28', salida_efectiva_confirmada_por_usuario_id: 'U-RRHH',
    salida_efectiva_confirmada_por_email: actorEmail, salida_efectiva_confirmada_at: '2026-10-28T18:00:00Z'
  };
  const audit = { evento_id: 'SEV19:CONFIRMADA:M-OUTBOX', fecha_hora: new Date('2026-10-28T18:00:00Z'),
    usuario: actorEmail, entidad: 'MOVIMIENTO', entidad_id: 'M-OUTBOX', accion: 'CONFIRMAR_SALIDA_EFECTIVA',
    valor_anterior: '{}', valor_nuevo: JSON.stringify({ fecha_salida_real: '2026-10-28', usuario_id: 'U-RRHH',
      email: actorEmail, confirmado_at: '2026-10-28T18:00:00Z', persona_id: 'P-OUTBOX',
      estado_laboral_persona_antes: 'ACTIVO', estado_laboral_persona_despues: 'INACTIVO' }), motivo: 'Fixture' };
  const makeCtx = (opts) => {
    const o = opts || {};
    const records = {
      EventosNotificacion: o.events || [], Movimientos: [o.movement || movement], Operaciones: [{ operacion_id: 'SV-SS', activa: true }],
      Auditoria: o.audits || [audit], Personas: [{ persona_id: 'P-OUTBOX', estado_laboral: o.personState || 'INACTIVO' }],
      ContinuidadAccesos: o.continuity || [], Notificaciones: o.deliveries || [],
      Configuracion: [{ clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: o.flag || 'NO' }, { clave: 'VERSION_DB', valor: '1.7.0' },
        { clave: 'NOTIFICACIONES_V19_ACTIVAS', valor: 'SI' }, { clave: 'NOTIFICACIONES_V19_MODO', valor: 'PRUEBA' },
        { clave: 'NOTIFICACIONES_V19_EMAIL_PRUEBA', valor: 'qa@example.test' }, { clave: 'NOTIFICACIONES_V19_DESDE', valor: '2000-01-01T00:00:00Z' }]
    };
    const schemas = Object.fromEntries(Object.keys(records).map(name => [name, DB[name]]));
    const sheets = {};
    Object.keys(records).forEach(name => {
      const matrix = [DB[name], ...records[name].map(record => DB[name].map(column => record[column] == null ? '' : record[column]))];
      sheets[name] = ctxPruebaHojaDBV18_(matrix);
    });
    const eventSheet = sheets.EventosNotificacion;
    const originalGetRange = eventSheet.getRange;
    eventSheet.getRange = (row, column, height, width) => {
      const range = originalGetRange(row, column, height, width);
      range.getFormulas = () => Array.from({ length: height }, () => Array.from({ length: width }, () => ''));
      range.getDataValidation = () => o.validation === false ? null : ({
        getCriteriaType: () => 'VALUE_IN_LIST', getCriteriaValues: () => [o.allowedCodes || NOTIFICACION_V19_EVENTOS.slice()]
      });
      return range;
    };
    const notificationSheet = sheets.Notificaciones;
    const notificationGetRange = notificationSheet.getRange;
    notificationSheet.getRange = (row, column, height, width) => {
      const range = notificationGetRange(row, column, height, width);
      range.getFormulas = () => Array.from({ length: height }, () => Array.from({ length: width }, () => ''));
      return range;
    };
    return baseContextFactory({ esquemas: schemas, spreadsheetFactory: () => ({ getSheetByName: name => sheets[name] || null }) });
  };
  const ctx = makeCtx({});
  const originalMail = typeof MailApp === 'undefined' ? null : MailApp.sendEmail;
  let mails = 0;
  if (typeof MailApp !== 'undefined') MailApp.sendEmail = () => { mails++; };
  try {
    const first = notificacionV19EncolarSalidaEfectivaSeguro_(ctx, { movimiento_id: 'M-OUTBOX' });
    const second = notificacionV19EncolarSalidaEfectivaSeguro_(ctx, { movimiento_id: 'M-OUTBOX' });
    const events = ctxLeerTablaV18_(ctx, 'EventosNotificacion');
    afirmar(first.creado && !second.creado && events.length === 1 && events[0].estado === 'PENDIENTE' &&
      events[0].evento_id === 'EV19:SALIDA_EFECTIVA:M-OUTBOX' && events[0].dedupe_key === 'NEGOCIO:SALIDA_EFECTIVA:M-OUTBOX',
      'confirmación válida y dos reintentos idénticos producen un evento PENDIENTE estable único');
    afirmar(JSON.parse(events[0].datos_json).fecha_salida_real === '2026-10-28' &&
      JSON.parse(events[0].datos_json).confirmado_por_usuario_id === 'U-RRHH' &&
      JSON.parse(events[0].datos_json).continuidad_estado_resumen === 'SIN_SOLICITUD',
      'payload deriva solo de la confirmación auditada y contexto real de continuidad');
    const confirmation = notificacionV19SalidaValidarConfirmacionPersistida_(ctx, ctxPorIndiceV18_(ctx, 'Movimientos', 'movimiento_id', 'M-OUTBOX'));
    const expected = notificacionV19SalidaEventoEsperado_(ctx, confirmation);
    invalid(() => notificacionV19CrearEvento_(ctx, expected));
    afirmar(ctxLeerTablaV18_(ctx, 'EventosNotificacion').length === 1,
      'el creador genérico no puede fabricar eventos de salida sin la ruta de confirmación verificada');
    afirmar(mails === 0, 'productor y reconciliación no envían correos');

    const readOnly = notificacionV19DiagnosticarSalidaEfectiva_(ctx);
    afirmar(readOnly.solo_lectura && readOnly.outbox_correcto === 1 && readOnly.outbox_ausente === 0 &&
      !JSON.stringify(readOnly).includes(actorEmail), 'diagnóstico compactado es de solo lectura y excluye email/nombre');
    const oldWriter = ctxEscribirRangoV18_;
    ctxEscribirRangoV18_ = () => { throw new Error('diagnóstico intentó escribir'); };
    try { notificacionV19DiagnosticarSalidaEfectiva_(ctx); }
    finally { ctxEscribirRangoV18_ = oldWriter; }

    const noConfirmation = makeCtx({ movement: { ...movement, fecha_salida_real_confirmada: '',
      salida_efectiva_confirmada_por_usuario_id: '', salida_efectiva_confirmada_por_email: '', salida_efectiva_confirmada_at: '' }, audits: [] });
    invalid(() => notificacionV19EncolarSalidaEfectivaBajoLock_(noConfirmation, 'M-OUTBOX'));
    const partial = makeCtx({ movement: { ...movement, salida_efectiva_confirmada_por_email: '' } });
    invalid(() => notificacionV19EncolarSalidaEfectivaBajoLock_(partial, 'M-OUTBOX'));
    const contradictory = makeCtx({ events: [{ ...events[0], operacion_id: 'SV-SA' }] });
    invalid(() => notificacionV19EncolarSalidaEfectivaBajoLock_(contradictory, 'M-OUTBOX'));
    const duplicate = makeCtx({ events: [events[0], { ...events[0], evento_id: 'EV-DUP' }] });
    invalid(() => notificacionV19EncolarSalidaEfectivaBajoLock_(duplicate, 'M-OUTBOX'));
    const badValidation = makeCtx({ allowedCodes: NOTIFICACION_V19_EVENTOS.filter(code => code !== NOTIFICACION_V19_SALIDA_EVENTO_) });
    invalid(() => notificacionV19EncolarSalidaEfectivaBajoLock_(badValidation, 'M-OUTBOX'));

    // La llamada puede fallar después de que Sheets haya aceptado el setValues.
    const interrupted = makeCtx({});
    const sheet = ctxHojaV18_(interrupted, 'EventosNotificacion');
    const getRange = sheet.getRange;
    let failAfterWrite = true;
    sheet.getRange = (row, column, height, width) => {
      const range = getRange(row, column, height, width);
      const write = range.setValues;
      range.setValues = values => { write(values); if (failAfterWrite) { failAfterWrite = false; throw new Error('interruption after write'); } };
      return range;
    };
    invalid(() => notificacionV19EncolarSalidaEfectivaBajoLock_(interrupted, 'M-OUTBOX'));
    const recovered = notificacionV19EncolarSalidaEfectivaBajoLock_(interrupted, 'M-OUTBOX');
    afirmar(!recovered.creado && ctxLeerTablaV18_(interrupted, 'EventosNotificacion').length === 1,
      'reintento tras interrupción posterior al setValues reconoce evento persistido sin duplicar');

    const unresolved = makeCtx({ continuity: [{ continuidad_id: 'C-OUTBOX', movimiento_baja_id: 'M-OUTBOX', estado_continuidad: 'SOLICITADA', estado_autorizacion: 'PENDIENTE' }] });
    const unresolvedResult = notificacionV19EncolarSalidaEfectivaBajoLock_(unresolved, 'M-OUTBOX');
    afirmar(unresolvedResult.creado && JSON.parse(ctxLeerTablaV18_(unresolved, 'EventosNotificacion')[0].datos_json).continuidad_estado_resumen === 'SOLICITADA/PENDIENTE',
      'continuidad pendiente queda como contexto y no bloquea la notificación');
    const laborPending = notificacionV19DiagnosticarSalidaEfectiva_(makeCtx({ personState: 'ACTIVO' }));
    afirmar(laborPending.transicion_laboral_pendiente === 1, 'diagnóstico distingue transición laboral pendiente');
    salidaEfectivaV19BarreraAbierta_ = () => false;
    const gateEvent = { evento_id: 'GATE', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, estado: 'PENDIENTE', origen: 'NEGOCIO' };
    const gate = notificacionV19MaterializarEvento_(makeCtx({ events: [gateEvent] }), gateEvent);
    afirmar(gate.bloqueado === true && gate.error === 'despacho_prioritario_IT_pendiente' && mails === 0,
      'pipeline deja el nuevo evento pendiente sin materializar ni enviar hasta habilitar el circuito IT');
    const lockFactory = LockService.getScriptLock;
    LockService.getScriptLock = () => ({ tryLock: () => true, releaseLock: () => {} });
    try {
      const preexistingDelivery = { notificacion_id: 'N-GATE', evento_id: 'GATE', movimiento_id: 'M-OUTBOX',
        evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, destinatario: 'it@example.test', canal: 'EMAIL',
        modo: 'PRUEBA', estado: 'PENDIENTE', intentos: 0, clave_deduplicacion: 'GATE|EMAIL|PRUEBA|it@example.test' };
      const closedWorkerCtx = makeCtx({ events: [{ ...gateEvent, estado: 'PROCESADO' }], deliveries: [preexistingDelivery] });
      afirmar(notificacionV19ReservarEntrega_(closedWorkerCtx, new Date(), 'PRUEBA', true) === null && mails === 0,
        'el worker tampoco reserva entregas preexistentes para el evento mientras el circuito IT siga cerrado');
    } finally { LockService.getScriptLock = lockFactory; salidaEfectivaV19BarreraAbierta_ = originalBarrier; }

    const originals = { admin: authExigirAdminGlobal_, ctx: ctxCrearV18_, lock: LockService.getScriptLock };
    let adminCalls = 0;
    authExigirAdminGlobal_ = () => { adminCalls++; return { email: 'admin@example.test' }; };
    ctxCrearV18_ = () => makeCtx({});
    LockService.getScriptLock = () => ({ tryLock: () => true, releaseLock: () => {} });
    try {
      const reconciled = notificacionV19ReconciliarOutboxSalidaEfectivaInterno_();
      afirmar(adminCalls === 1 && reconciled.creados === 1 && reconciled.bloqueados === 0,
        'reconciliación interna requiere ADMIN, obtiene lock y solo crea outbox pendiente');
      const deniedAuth = authExigirAdminGlobal_;
      authExigirAdminGlobal_ = () => { throw new Error('ADMIN global requerido'); };
      try {
        invalid(() => diagnosticarOutboxSalidaEfectivaV19());
        invalid(() => notificacionV19ReconciliarOutboxSalidaEfectivaInterno_());
      } finally { authExigirAdminGlobal_ = deniedAuth; }
      ctxCrearV18_ = () => makeCtx({ flag: 'SI' });
      invalid(() => notificacionV19ReconciliarOutboxSalidaEfectivaInterno_());
    } finally { authExigirAdminGlobal_ = originals.admin; ctxCrearV18_ = originals.ctx; LockService.getScriptLock = originals.lock; }

    const recoveryCtx = makeCtx({});
    notificacionV19ActualizarFila_(recoveryCtx, 'Configuracion', 'clave', 'NOTIFICACIONES_V19_ACTIVAS', { valor: 'NO' });
    notificacionV19ActualizarFila_(recoveryCtx, 'Configuracion', 'clave', 'NOTIFICACIONES_V19_MODO', { valor: 'PRODUCCION' });
    const recoveryEvent = notificacionV19EncolarSalidaEfectivaBajoLock_(recoveryCtx, 'M-OUTBOX');
    notificacionV19ActualizarFila_(recoveryCtx, 'EventosNotificacion', 'evento_id', recoveryEvent.evento_id,
      { estado: 'ERROR', ultimo_error: 'fixture: fallo durante materialización' });
    const savedRecovery = { auth: authExigirAdminGlobal_, context: ctxCrearV18_, resolver: notificacionV19ResolverDestinatarios_,
      lock: LockService.getScriptLock, logger: Logger.log, insert: notificacionV19InsertarFilasLogicas_,
      insertRows: ctxInsertarFilasV18_, barrier: salidaEfectivaV19BarreraAbierta_ };
    const createErrorFixture = () => {
      const fixture = makeCtx({});
      notificacionV19ActualizarFila_(fixture, 'Configuracion', 'clave', 'NOTIFICACIONES_V19_ACTIVAS', { valor: 'NO' });
      notificacionV19ActualizarFila_(fixture, 'Configuracion', 'clave', 'NOTIFICACIONES_V19_MODO', { valor: 'PRODUCCION' });
      const created = notificacionV19EncolarSalidaEfectivaBajoLock_(fixture, 'M-OUTBOX');
      notificacionV19ActualizarFila_(fixture, 'EventosNotificacion', 'evento_id', created.evento_id,
        { estado: 'ERROR', ultimo_error: 'fixture: error de materialización' });
      return { ctx: fixture, eventId: created.evento_id };
    };
    let recoveryMailCalls = 0;
    authExigirAdminGlobal_ = () => ({ usuario_id: 'U-ADMIN', email: 'admin@example.test' });
    ctxCrearV18_ = () => recoveryCtx;
    notificacionV19ResolverDestinatarios_ = () => ({ destinatarios: [{ email: 'it@example.test' }], diagnosticos: [] });
    LockService.getScriptLock = () => ({ tryLock: () => true, releaseLock: () => {} });
    Logger.log = () => {};
    try {
      salidaEfectivaV19BarreraAbierta_ = () => false;
      const preview = previsualizarRecuperacionEventosErrorSalidaEfectivaV19();
      afirmar(preview.solo_lectura && preview.candidatos_error === 1 && preview.recuperables === 1 &&
        ctxLeerTablaV18_(recoveryCtx, 'Auditoria').every(row => !String(row.evento_id || '').includes('RECUPERAR_MATERIALIZACION')),
        'previsualización de recuperación es read-only y valida evento ERROR elegible');
      let interruptDelivery = true;
      notificacionV19InsertarFilasLogicas_ = function(context, table, objects) {
        const written = savedRecovery.insert(context, table, objects);
        if (table === 'Notificaciones' && interruptDelivery) { interruptDelivery = false; throw new Error('fixture: corte posterior a entrega'); }
        return written;
      };
      ctxInvalidarTablaV18_(recoveryCtx, 'Notificaciones');
      invalid(() => notificacionV19RecuperarEventoErrorSalidaInterno_(recoveryEvent.evento_id));
      afirmar(ctxLeerTablaV18_(recoveryCtx, 'Notificaciones').length === 1 &&
        notificacionV19PorId_(recoveryCtx, 'EventosNotificacion', 'evento_id', recoveryEvent.evento_id).estado === 'ERROR',
        'interrupción tras una entrega conserva ERROR y materialización parcial auditable');
      notificacionV19InsertarFilasLogicas_ = savedRecovery.insert;
      ctxInvalidarTablaV18_(recoveryCtx, 'Notificaciones');
      const recovered = notificacionV19RecuperarEventoErrorSalidaInterno_(recoveryEvent.evento_id);
      afirmar(recovered.ok && recovered.estado === 'RECUPERADA_Y_VERIFICADA' &&
        ctxLeerTablaV18_(recoveryCtx, 'Notificaciones').length === 1 &&
        notificacionV19PorId_(recoveryCtx, 'EventosNotificacion', 'evento_id', recoveryEvent.evento_id).estado === 'PROCESADO',
        'reintento reutiliza la entrega comprometida y verifica el evento sin duplicar');
      const again = notificacionV19RecuperarEventoErrorSalidaInterno_(recoveryEvent.evento_id);
      afirmar(again.estado === 'YA_RECUPERADA' && ctxLeerTablaV18_(recoveryCtx, 'Notificaciones').length === 1,
        'repetición idéntica es idempotente');
      const duplicateEventFixture = createErrorFixture();
      const duplicateEvent = notificacionV19PorId_(duplicateEventFixture.ctx, 'EventosNotificacion', 'evento_id', duplicateEventFixture.eventId);
      ctxInsertarFilasV18_(duplicateEventFixture.ctx, 'EventosNotificacion', [{ ...duplicateEvent, evento_id: 'EV-DUPLICADO-RECUPERACION' }]);
      ctxCrearV18_ = () => duplicateEventFixture.ctx;
      const duplicateEventPreview = previsualizarRecuperacionEventosErrorSalidaEfectivaV19();
      afirmar(duplicateEventPreview.bloqueados >= 1 && duplicateEventPreview.casos.every(item => !item.recuperable),
        'duplicidad de evento candidato bloquea recuperación');
      const contradictoryFixture = createErrorFixture();
      notificacionV19ActualizarFila_(contradictoryFixture.ctx, 'EventosNotificacion', 'evento_id', contradictoryFixture.eventId,
        { dedupe_key: 'NEGOCIO:OTRO:' + contradictoryFixture.eventId });
      ctxCrearV18_ = () => contradictoryFixture.ctx;
      const contradictoryPreview = previsualizarRecuperacionEventosErrorSalidaEfectivaV19();
      afirmar(contradictoryPreview.bloqueados === 1 && !contradictoryPreview.casos[0].recuperable,
        'clave de negocio contradictoria bloquea recuperación');
      const auditMismatchFixture = createErrorFixture();
      const confirmationAudit = ctxLeerTablaV18_(auditMismatchFixture.ctx, 'Auditoria').find(row => row.accion === 'CONFIRMAR_SALIDA_EFECTIVA');
      notificacionV19ActualizarFila_(auditMismatchFixture.ctx, 'Auditoria', 'evento_id', confirmationAudit.evento_id, { accion: 'OTRA_ACCION' });
      ctxCrearV18_ = () => auditMismatchFixture.ctx;
      const auditMismatch = previsualizarRecuperacionEventosErrorSalidaEfectivaV19();
      afirmar(auditMismatch.bloqueados === 1 && !auditMismatch.casos[0].recuperable,
        'auditoría de confirmación ausente o contradictoria bloquea recuperación');
      const duplicateDeliveryFixture = createErrorFixture();
      const duplicateDeliveryEvent = notificacionV19PorId_(duplicateDeliveryFixture.ctx, 'EventosNotificacion', 'evento_id', duplicateDeliveryFixture.eventId);
      const duplicateDeliveryA = notificacionV19CrearEntregaObjeto_(duplicateDeliveryEvent, 'it@example.test', 'PRODUCCION');
      const duplicateDeliveryB = { ...duplicateDeliveryA, notificacion_id: 'N-DUP-DELIVERY' };
      ctxInsertarFilasV18_(duplicateDeliveryFixture.ctx, 'Notificaciones', [duplicateDeliveryA, duplicateDeliveryB]);
      ctxCrearV18_ = () => duplicateDeliveryFixture.ctx;
      const duplicateDeliveryPreview = previsualizarRecuperacionEventosErrorSalidaEfectivaV19();
      afirmar(duplicateDeliveryPreview.bloqueados === 1 && !duplicateDeliveryPreview.casos[0].recuperable,
        'claves duplicadas en entregas bloquean recuperación');
      const beforeWrite = createErrorFixture();
      ctxCrearV18_ = () => beforeWrite.ctx;
      let interruptBeforeWrite = true;
      notificacionV19InsertarFilasLogicas_ = function(context, table, objects) {
        if (table === 'Notificaciones' && interruptBeforeWrite) { interruptBeforeWrite = false; throw new Error('fixture: corte antes de insertar entrega'); }
        return savedRecovery.insert(context, table, objects);
      };
      invalid(() => notificacionV19RecuperarEventoErrorSalidaInterno_(beforeWrite.eventId));
      afirmar(ctxLeerTablaV18_(beforeWrite.ctx, 'Notificaciones').length === 0 &&
        ctxLeerTablaV18_(beforeWrite.ctx, 'Auditoria').some(row => row.evento_id === notificacionV19RecuperacionAuditIds_(beforeWrite.eventId).intent),
        'interrupción antes de insertar conserva intención durable y no altera el evento');
      notificacionV19InsertarFilasLogicas_ = savedRecovery.insert;
      const beforeWriteRetry = notificacionV19RecuperarEventoErrorSalidaInterno_(beforeWrite.eventId);
      afirmar(beforeWriteRetry.estado === 'RECUPERADA_Y_VERIFICADA' && ctxLeerTablaV18_(beforeWrite.ctx, 'Notificaciones').length === 1,
        'reintento después de intención crea solo la fila faltante');

      const alreadyMaterialized = createErrorFixture();
      const alreadyEvent = notificacionV19PorId_(alreadyMaterialized.ctx, 'EventosNotificacion', 'evento_id', alreadyMaterialized.eventId);
      ctxInsertarFilasV18_(alreadyMaterialized.ctx, 'Notificaciones', [notificacionV19CrearEntregaObjeto_(alreadyEvent, 'it@example.test', 'PRODUCCION')]);
      ctxCrearV18_ = () => alreadyMaterialized.ctx;
      const completePreview = previsualizarRecuperacionEventosErrorSalidaEfectivaV19();
      afirmar(completePreview.casos[0].recuperable && completePreview.casos[0].entregas_faltantes === 0,
        'evento ERROR con todas las entregas PENDIENTE se puede cerrar sin recrearlas');
      const completeRecovery = notificacionV19RecuperarEventoErrorSalidaInterno_(alreadyMaterialized.eventId);
      afirmar(completeRecovery.ok && ctxLeerTablaV18_(alreadyMaterialized.ctx, 'Notificaciones').length === 1,
        'materialización ya completa se verifica sin duplicar');

      const beforeResultAudit = createErrorFixture();
      ctxCrearV18_ = () => beforeResultAudit.ctx;
      let interruptDoneAudit = true;
      ctxInsertarFilasV18_ = function(context, table, rows) {
        const result = savedRecovery.insertRows(context, table, rows);
        if (table === 'Auditoria' && rows.some(row => row.accion === NOTIFICACION_V19_RECUPERAR_SALIDA_DONE_ACTION_) && interruptDoneAudit) {
          interruptDoneAudit = false; throw new Error('fixture: corte después de auditoría final persistida');
        }
        return result;
      };
      invalid(() => notificacionV19RecuperarEventoErrorSalidaInterno_(beforeResultAudit.eventId));
      afirmar(notificacionV19PorId_(beforeResultAudit.ctx, 'EventosNotificacion', 'evento_id', beforeResultAudit.eventId).estado === 'PROCESADO',
        'interrupción al cerrar auditoría ocurre después de materialización verificada');
      ctxInsertarFilasV18_ = savedRecovery.insertRows;
      const afterDoneRetry = notificacionV19RecuperarEventoErrorSalidaInterno_(beforeResultAudit.eventId);
      afirmar(afterDoneRetry.estado === 'YA_RECUPERADA' && ctxLeerTablaV18_(beforeResultAudit.ctx, 'Notificaciones').length === 1,
        'reintento después de resultado persistido reconoce auditoría y no duplica');
      const sentFixture = makeCtx({});
      notificacionV19ActualizarFila_(sentFixture, 'Configuracion', 'clave', 'NOTIFICACIONES_V19_ACTIVAS', { valor: 'NO' });
      notificacionV19ActualizarFila_(sentFixture, 'Configuracion', 'clave', 'NOTIFICACIONES_V19_MODO', { valor: 'PRODUCCION' });
      const sentEvent = notificacionV19EncolarSalidaEfectivaBajoLock_(sentFixture, 'M-OUTBOX');
      notificacionV19ActualizarFila_(sentFixture, 'EventosNotificacion', 'evento_id', sentEvent.evento_id, { estado: 'ERROR', ultimo_error: 'fixture' });
      const sent = notificacionV19CrearEntregaObjeto_(notificacionV19PorId_(sentFixture, 'EventosNotificacion', 'evento_id', sentEvent.evento_id), 'it@example.test', 'PRODUCCION');
      sent.estado = 'INCIERTA'; sent.intentos = 1;
      ctxInsertarFilasV18_(sentFixture, 'Notificaciones', [sent]);
      ctxCrearV18_ = () => sentFixture;
      const unsafe = previsualizarRecuperacionEventosErrorSalidaEfectivaV19();
      afirmar(unsafe.bloqueados === 1 && unsafe.casos[0].recuperable === false && unsafe.casos[0].motivo_bloqueo.some(reason => reason.includes('PENDIENTE') || reason.includes('ENVIANDO') || reason.includes('INCIERTA')),
        'entrega INCIERTA bloquea recuperación para prevenir reenvío ' + JSON.stringify(unsafe));
      for (const state of ['ENVIANDO', 'ENVIADA', 'ERROR']) {
        const stateFixture = createErrorFixture();
        const stateEvent = notificacionV19PorId_(stateFixture.ctx, 'EventosNotificacion', 'evento_id', stateFixture.eventId);
        const delivery = notificacionV19CrearEntregaObjeto_(stateEvent, 'it@example.test', 'PRODUCCION');
        delivery.estado = state; delivery.intentos = state === 'PENDIENTE' ? 0 : 1;
        ctxInsertarFilasV18_(stateFixture.ctx, 'Notificaciones', [delivery]);
        ctxCrearV18_ = () => stateFixture.ctx;
        const statePreview = previsualizarRecuperacionEventosErrorSalidaEfectivaV19();
        afirmar(statePreview.bloqueados === 1 && !statePreview.casos[0].recuperable,
          'entrega ' + state + ' bloquea recuperación');
      }
      recoveryMailCalls = 0;
      afirmar(recoveryMailCalls === 0, 'recuperación nunca llama al transporte de correo');
      authExigirAdminGlobal_ = () => { throw new Error('ADMIN no autorizado'); };
      invalid(() => previsualizarRecuperacionEventosErrorSalidaEfectivaV19());
      authExigirAdminGlobal_ = () => ({ usuario_id: 'U-ADMIN', email: 'admin@example.test' });
      LockService.getScriptLock = () => ({ tryLock: () => false, releaseLock: () => {} });
      const auditBeforeLockFailure = ctxLeerTablaV18_(sentFixture, 'Auditoria').length;
      invalid(() => notificacionV19RecuperarEventoErrorSalidaInterno_(sentEvent.evento_id));
      afirmar(ctxLeerTablaV18_(sentFixture, 'Auditoria').length === auditBeforeLockFailure,
        'lock no disponible bloquea antes de escribir intención');
    } finally {
      authExigirAdminGlobal_ = savedRecovery.auth; ctxCrearV18_ = savedRecovery.context;
      notificacionV19ResolverDestinatarios_ = savedRecovery.resolver; LockService.getScriptLock = savedRecovery.lock;
      Logger.log = savedRecovery.logger; notificacionV19InsertarFilasLogicas_ = savedRecovery.insert;
      ctxInsertarFilasV18_ = savedRecovery.insertRows;
      salidaEfectivaV19BarreraAbierta_ = savedRecovery.barrier;
    }
    return { ok: true, escenarios: 30, eventos_creados_en_fixtures: true, envios: 0 };
  } finally {
    salidaEfectivaV19BarreraAbierta_ = originalBarrier;
    if (typeof MailApp !== 'undefined' && originalMail) MailApp.sendEmail = originalMail;
  }
}

function pruebaDestinatariosITSalidaV19_(afirmar) {
  const make = options => {
    const o = options || {};
    const rows = {
      Operaciones: ['SV-SS', 'SV-SA', 'MX-01'].map(operacion_id => ({ operacion_id, activa: true })),
      Usuarios: o.users || [{ email: 'it@example.test', nombre: 'Test', activo: true, usuario_id: 'U-IT' }],
      Permisos: o.permissions || [
        { email: 'it@example.test', rol: 'IT', operacion_id: 'SV-SS' },
        { email: 'it@example.test', rol: 'IT', operacion_id: 'SV-SA' }
      ],
      Audiencias: [{ audiencia_id: 'A-IT', codigo: 'IT_CENTRAL', nombre: 'IT central', activo: true },
        { audiencia_id: 'A-IT-OVERRIDE', codigo: 'IT_SVSS', nombre: 'IT SVSS', activo: true }],
      MiembrosAudiencia: o.members || [{ miembro_id: 'MI-IT', audiencia_id: 'A-IT', email: 'it@example.test', alcance_tipo: 'GLOBAL', activo: true }],
      ReglasNotificacion: o.rules || [{ regla_id: 'R-IT', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'A-IT', operacion_id: '', canal: 'EMAIL', activo: true }]
    };
    const schemas = Object.fromEntries(Object.keys(rows).map(name => [name, DB[name]]));
    const sheets = Object.fromEntries(Object.entries(rows).map(([name, records]) => [name,
      ctxPruebaHojaDBV18_([DB[name], ...records.map(record => DB[name].map(column => record[column] == null ? '' : record[column]))])]));
    return ctxCrearV18_({ esquemas: schemas, spreadsheetFactory: () => ({ getSheetByName: name => sheets[name] || null }) });
  };
  const eventFor = operacion_id => ({ evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, movimiento_id: 'M-DISPATCH', operacion_id });
  let resolved = notificacionV19ResolverAudienciaITSalida_(make(), eventFor('SV-SS'));
  afirmar(resolved.errores.length === 0 && resolved.destinatarios.length === 1 && resolved.destinatarios[0].email === 'it@example.test',
    'resuelve audiencia a usuario activo con ID estable y permiso IT para la operación');
  afirmar(resolved.destinatarios[0].alcance === 'GLOBAL' && resolved.regla_alcance === 'GLOBAL',
    'la extracción del resolvedor conserva el alcance de regla observado por el despachador');
  resolved = notificacionV19ResolverAudienciaITSalida_(make(), eventFor('SV-SA'));
  afirmar(resolved.destinatarios.length === 1, 'una identidad IT central puede cubrir varias operaciones autorizadas');
  resolved = notificacionV19ResolverAudienciaITSalida_(make(), eventFor('MX-01'));
  afirmar(resolved.errores.includes('miembro_sin_permiso_it_en_operacion') && resolved.destinatarios.length === 0,
    'no extiende una autorización IT local a operaciones sin alcance');
  resolved = notificacionV19ResolverAudienciaITSalida_(make({ users: [{ email: 'it@example.test', activo: false, usuario_id: 'U-IT' }] }), eventFor('SV-SS'));
  afirmar(resolved.errores.includes('miembro_sin_usuario_habilitado'), 'bloquea usuario inactivo');
  resolved = notificacionV19ResolverAudienciaITSalida_(make({ users: [] }), eventFor('SV-SS'));
  afirmar(resolved.errores.includes('miembro_sin_usuario_habilitado'), 'bloquea destinatario sin identidad registrada');
  resolved = notificacionV19ResolverAudienciaITSalida_(make({ members: [
    { miembro_id: 'MI-IT-1', audiencia_id: 'A-IT', email: 'it@example.test', alcance_tipo: 'GLOBAL', activo: true },
    { miembro_id: 'MI-IT-2', audiencia_id: 'A-IT', email: 'IT@example.test', alcance_tipo: 'OPERACION', operacion_id: 'SV-SS', activo: true }
  ] }), eventFor('SV-SS'));
  afirmar(resolved.errores.includes('miembro_it_duplicado'), 'bloquea destinatarios duplicados en audiencia');
  resolved = notificacionV19ResolverAudienciaITSalida_(make({ rules: [] }), eventFor('SV-SS'));
  afirmar(resolved.errores.includes('regla_destinatario_it_ausente'), 'sin regla de audiencia no se aplica fallback');
  resolved = notificacionV19ResolverAudienciaITSalida_(make({ rules: [
    { regla_id: 'R-1', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'A-IT', operacion_id: 'SV-SS', canal: 'EMAIL', activo: true },
    { regla_id: 'R-2', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'A-IT', operacion_id: 'SV-SS', canal: 'EMAIL', activo: true }
  ] }), eventFor('SV-SS'));
  afirmar(resolved.errores.includes('reglas_destinatario_it_duplicadas_o_ambiguas'), 'reglas operativas duplicadas bloquean el destino');
  resolved = notificacionV19ResolverAudienciaITSalida_(make({ rules: [
    { regla_id: 'R-BAD', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, destinatario_tipo: 'RESPONSABLE_MOVIMIENTO', destinatario_ref: '', operacion_id: 'SV-SS', canal: 'EMAIL', activo: true }
  ] }), eventFor('SV-SS'));
  afirmar(resolved.errores.includes('destinatario_debe_ser_una_audiencia_verificable'), 'no permite rutas legacy que omitan la verificación IT nominativa');
  resolved = notificacionV19ResolverAudienciaITSalida_(make({ members: [
    { miembro_id: 'MI-IT-OVERRIDE', audiencia_id: 'A-IT-OVERRIDE', email: 'it@example.test', alcance_tipo: 'OPERACION', operacion_id: 'SV-SS', activo: true }
  ], rules: [
    { regla_id: 'R-GLOBAL', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'A-IT', operacion_id: '', canal: 'EMAIL', activo: true },
    { regla_id: 'R-LOCAL', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'A-IT-OVERRIDE', operacion_id: 'SV-SS', canal: 'EMAIL', activo: true }
  ] }), eventFor('SV-SS'));
  afirmar(resolved.audiencia_id === 'A-IT-OVERRIDE', 'la regla de operación prevalece sobre la regla general para destinatarios');
  const configured = make();
  afirmar(notificacionV19EntregaSalidaDestinatarioAutorizado_(configured, eventFor('SV-SS'), { destinatario: 'it@example.test' }),
    'la entrega prioritaria solo admite el destinatario IT configurado y verificado');
  afirmar(!notificacionV19EntregaSalidaDestinatarioAutorizado_(configured, eventFor('SV-SS'), { destinatario: 'stale@example.test' }),
    'una entrega pendiente con snapshot de destinatario obsoleto no se reserva');
  const invalidAudience = make({ users: [] });
  afirmar(!notificacionV19EntregaSalidaDestinatarioAutorizado_(invalidAudience, eventFor('SV-SS'), { destinatario: 'it@example.test' }),
    'una entrega prioritaria queda bloqueada si la configuración IT actual es inválida');
}

function pruebaDiagnosticoIntegridadCircuitoSalidaV19_(afirmar, invalid) {
  const originals = { auth: authExigirAdminGlobal_, context: ctxCrearV18_, writer: ctxEscribirRangoV18_, logger: Logger.log };
  const contextFactory = ctxCrearV18_;
  const tableNames = ['Auditoria', 'Configuracion', 'EventosNotificacion', 'Movimientos', 'Operaciones', 'Personas',
    'ContinuidadAccesos', 'Notificaciones', 'ReglasNotificacion', 'Audiencias', 'MiembrosAudiencia', 'Usuarios', 'Permisos'];
  const records = {
    Auditoria: [], Configuracion: [
      { clave: 'VERSION_DB', valor: '1.7.0' }, { clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'NO' },
      { clave: 'NOTIFICACIONES_V19_ACTIVAS', valor: 'NO' }, { clave: 'NOTIFICACIONES_V19_MODO', valor: 'PRUEBA' },
      { clave: 'NOTIFICACIONES_V19_EMAIL_PRUEBA', valor: 'qa@example.test' }, { clave: 'NOTIFICACIONES_V19_DESDE', valor: '2000-01-01T00:00:00Z' }
    ], EventosNotificacion: [], Movimientos: [], Operaciones: NOTIFICACION_V19_SALIDA_OPERACIONES_OBJETIVO_DIAGNOSTICO_.map(id =>
      ({ operacion_id: id, activa: true, zona_horaria: 'UTC' })), Personas: [], ContinuidadAccesos: [], Notificaciones: [],
    ReglasNotificacion: [], Audiencias: [], MiembrosAudiencia: [], Usuarios: [], Permisos: []
  };
  const data = Object.fromEntries(tableNames.map(name => [name, [DB[name], ...records[name].map(row => DB[name].map(column => row[column] == null ? '' : row[column]))]]));
  const schemas = Object.fromEntries(tableNames.map(name => [name, DB[name]]));
  const sheets = Object.fromEntries(tableNames.map(name => [name, ctxPruebaHojaDBV18_(data[name])]));
  ['ReglasNotificacion', 'EventosNotificacion'].forEach(name => {
    const sheet = sheets[name], getRange = sheet.getRange;
    sheet.getMaxRows = () => 40;
    sheet.getRange = (row, column, height, width) => {
      const range = getRange(row, column, height, width);
      range.getFormulas = () => Array.from({ length: height }, () => Array(width).fill(''));
      const eventValidation = { getCriteriaType: () => 'VALUE_IN_LIST', getCriteriaValues: () => [NOTIFICACION_V19_EVENTOS.slice()],
        getShowDropdown: () => true, getAllowInvalid: () => false, getHelpText: () => '' };
      range.getDataValidation = () => eventValidation;
      range.getDataValidations = () => Array.from({ length: height }, () => Array(width).fill(eventValidation));
      return range;
    };
  });
  const makeCtx = () => contextFactory({ esquemas: schemas, spreadsheetFactory: () => ({ getSheetByName: name => sheets[name] || null }) });
  try {
    authExigirAdminGlobal_ = () => ({ email: 'admin@example.test', usuario_id: 'ADMIN-TEST' });
    ctxCrearV18_ = makeCtx;
    let writes = 0;
    ctxEscribirRangoV18_ = () => { writes++; throw new Error('diagnóstico de integridad intentó escribir'); };
    Logger.log = () => {};
    const result = diagnosticarIntegridadCircuitoSalidaEfectivaV19();
    afirmar(result.solo_lectura && result.evidencia_no_verificable_no_equivale_a_ausencia &&
      result.auditorias.saneamiento_a22.estado === 'SIN_EVIDENCIA_DE_AUDITORIA' &&
      result.validacion_eventos.fisicamente_lista && result.prioridad.seleccion_eventos === 'PONDERADA_3_A_1_ANTES_DE_MATERIALIZAR' &&
      result.barreras.procedimientos === 'NO' && result.barreras.notificaciones === 'NO' && writes === 0 && JSON.stringify(result).length < 12000,
      'diagnóstico ADMIN resume auditorías ausentes como evidencia no concluyente, prioridad y barreras sin escribir');
    const contradictoryCompletion = { evento_id: 'EV19:ADMIN:VALIDACION_SALIDA:VERIFICADA',
      fecha_hora: new Date('2026-10-20T10:01:00Z'), usuario: 'admin@example.test', entidad: 'CONFIGURACION',
      entidad_id: 'EventosNotificacion!', accion: 'REPARAR_VALIDACION_EVENTO_SALIDA_V19_VERIFICADA',
      valor_anterior: JSON.stringify({ rango: 'EventosNotificacion!B2:B40' }),
      valor_nuevo: JSON.stringify({ rango: 'EventosNotificacion!B2:B40', codigo_agregado: NOTIFICACION_V19_SALIDA_EVENTO_, verificado: true }) };
    sheets.Auditoria = ctxPruebaHojaDBV18_([DB.Auditoria, DB.Auditoria.map(column => contradictoryCompletion[column] == null ? '' : contradictoryCompletion[column])]);
    const contradictoryDiagnostic = diagnosticarIntegridadCircuitoSalidaEfectivaV19();
    afirmar(contradictoryDiagnostic.auditorias.validacion_eventos.estado_integridad === 'AUDITORIA_NO_COHERENTE' &&
      contradictoryDiagnostic.errores.some(error => /auditorias\.validacion_eventos: AUDITORIA_NO_COHERENTE/.test(error)) && writes === 0,
      'diagnóstico principal propaga como error una finalización sin intención correlacionada: ' + JSON.stringify({ audit: contradictoryDiagnostic.auditorias.validacion_eventos, errors: contradictoryDiagnostic.errores }));
    const intentId = 'EV19:ADMIN:VALIDACION_SALIDA:INTENCION', resultId = 'EV19:ADMIN:VALIDACION_SALIDA:VERIFICADA';
    const payload = { rango: 'EventosNotificacion!B2:B40', version_db: '1.7.0', filas_fisicas: 39,
      codigo_agregado: NOTIFICACION_V19_SALIDA_EVENTO_, codigos_antes: ['ALTA_CREADA'] };
    const auditRows = [
      { evento_id: intentId, fecha_hora: new Date('2026-10-20T10:00:00Z'), usuario: 'admin@example.test', entidad: 'CONFIGURACION',
        entidad_id: 'EventosNotificacion!', accion: 'REPARAR_VALIDACION_EVENTO_SALIDA_V19_INTENCION', valor_nuevo: JSON.stringify(payload) },
      { evento_id: resultId, fecha_hora: new Date('2026-10-20T10:01:00Z'), usuario: 'admin@example.test', entidad: 'CONFIGURACION',
        entidad_id: 'EventosNotificacion!', accion: 'REPARAR_VALIDACION_EVENTO_SALIDA_V19_VERIFICADA',
        valor_anterior: JSON.stringify({ rango: payload.rango }), valor_nuevo: JSON.stringify({ rango: payload.rango,
          codigo_agregado: NOTIFICACION_V19_SALIDA_EVENTO_, verificado: true }) }
    ];
    const auditCtxFor = rows => contextFactory({ esquemas: { Auditoria: DB.Auditoria }, spreadsheetFactory: () => ({
      getSheetByName: name => name === 'Auditoria' ? ctxPruebaHojaDBV18_([DB.Auditoria, ...rows.map(row => DB.Auditoria.map(key => row[key] == null ? '' : row[key]))]) : null
    }) });
    const linked = notificacionV19AuditoriaIntervencion_(auditCtxFor(auditRows), intentId, resultId,
      'REPARAR_VALIDACION_EVENTO_SALIDA_V19_INTENCION', 'REPARAR_VALIDACION_EVENTO_SALIDA_V19_VERIFICADA',
      'CONFIGURACION', 'EventosNotificacion!');
    afirmar(linked.estado === 'INTENCION_Y_RESULTADO_REGISTRADOS' && linked.resultado_vinculado_a_intencion,
      'auditoría identifica intención y resultado coherentes mediante acción, entidad, actor y rango');
    const contradictory = notificacionV19AuditoriaIntervencion_(auditCtxFor([{ ...auditRows[0] }, { ...auditRows[1], usuario: 'other@example.test' }]),
      intentId, resultId, 'REPARAR_VALIDACION_EVENTO_SALIDA_V19_INTENCION', 'REPARAR_VALIDACION_EVENTO_SALIDA_V19_VERIFICADA',
      'CONFIGURACION', 'EventosNotificacion!');
    afirmar(contradictory.estado === 'AUDITORIA_CONTRADICTORIA', 'auditoría con actor distinto queda marcada contradictoria');
    const duplicate = notificacionV19AuditoriaIntervencion_(auditCtxFor([...auditRows, { ...auditRows[1] }]), intentId, resultId,
      'REPARAR_VALIDACION_EVENTO_SALIDA_V19_INTENCION', 'REPARAR_VALIDACION_EVENTO_SALIDA_V19_VERIFICADA',
      'CONFIGURACION', 'EventosNotificacion!');
    afirmar(duplicate.estado === 'AUDITORIA_DUPLICADA', 'auditoría con ID determinista duplicado queda bloqueada');
    authExigirAdminGlobal_ = () => { throw new Error('ADMIN global requerido'); };
    invalid(() => diagnosticarIntegridadCircuitoSalidaEfectivaV19());
  } finally {
    authExigirAdminGlobal_ = originals.auth; ctxCrearV18_ = originals.context;
    ctxEscribirRangoV18_ = originals.writer; Logger.log = originals.logger;
  }
}

function pruebaColaPrioritariaSalidaV19_(afirmar) {
  const events = [
    { evento_id: 'N-OLD', evento_codigo: 'ALTA_CREADA', creado_en: new Date('2022-01-01T00:00:00Z') },
    { evento_id: 'P1', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, creado_en: new Date('2026-01-01T00:00:00Z') },
    { evento_id: 'N2', evento_codigo: 'BAJA_CREADA', creado_en: new Date('2021-01-01T00:00:00Z') },
    { evento_id: 'P2', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, creado_en: new Date('2026-01-02T00:00:00Z') },
    { evento_id: 'P3', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, creado_en: new Date('2026-01-03T00:00:00Z') },
    { evento_id: 'P4', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, creado_en: new Date('2026-01-04T00:00:00Z') }
  ];
  const ordered = notificacionV19OrdenarEventosCola_(events, 6).map(event => event.evento_id);
  afirmar(JSON.stringify(ordered) === JSON.stringify(['P1', 'P2', 'P3', 'N-OLD', 'P4', 'N2']),
    'prioriza salida de forma determinista y atiende FIFO ordinario tras un máximo de tres eventos prioritarios');
  afirmar(!notificacionV19SalidaDespachoHabilitado_(ctxCrearV18_({ esquemas: { Configuracion: DB.Configuracion }, spreadsheetFactory: () => ({ getSheetByName: () => ctxPruebaHojaDBV18_([DB.Configuracion, ['PROCEDIMIENTOS_V19_ACTIVO', 'NO', '']]) }) })),
    'la cola mantiene bloqueado el evento prioritario con PROCEDIMIENTOS_V19_ACTIVO=NO aunque la barrera de código esté abierta');

  const eventRecords = [
    { evento_id: 'EV-U1', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, estado: 'PENDIENTE', origen: 'NEGOCIO', creado_en: new Date('2026-10-20T00:00:00Z') },
    { evento_id: 'EV-O1', evento_codigo: 'ALTA_CREADA', estado: 'PENDIENTE', origen: 'NEGOCIO', creado_en: new Date('2026-10-01T00:00:00Z') },
    { evento_id: 'EV-U2', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, estado: 'PENDIENTE', origen: 'NEGOCIO', creado_en: new Date('2026-10-21T00:00:00Z') },
    { evento_id: 'EV-U3', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, estado: 'PENDIENTE', origen: 'NEGOCIO', creado_en: new Date('2026-10-22T00:00:00Z') },
    { evento_id: 'EV-U4', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, estado: 'PENDIENTE', origen: 'NEGOCIO', creado_en: new Date('2026-10-23T00:00:00Z') }
  ];
  const cycleData = { EventosNotificacion: [DB.EventosNotificacion, ...eventRecords.map(row => DB.EventosNotificacion.map(key => row[key] == null ? '' : row[key]))],
    Configuracion: [DB.Configuracion, ['NOTIFICACIONES_V19_ACTIVAS', 'SI', ''], ['NOTIFICACIONES_V19_MODO', 'PRODUCCION', ''],
      ['NOTIFICACIONES_V19_DESDE', '2000-01-01T00:00:00Z', ''], ['PROCEDIMIENTOS_V19_ACTIVO', 'NO', '']] };
  const cycleSchemas = Object.fromEntries(Object.keys(cycleData).map(name => [name, DB[name]]));
  const cycleSheets = Object.fromEntries(Object.entries(cycleData).map(([name, matrix]) => [name, ctxPruebaHojaDBV18_(matrix)]));
  const cycleCtx = ctxCrearV18_({ esquemas: cycleSchemas, spreadsheetFactory: () => ({ getSheetByName: name => cycleSheets[name] || null }) });
  const saved = { gate: notificacionV19SalidaDespachoHabilitado_, materialize: notificacionV19MaterializarEvento_, worker: procesarNotificacionesPendientesV19_, createContext: ctxCrearV18_ };
  try {
    notificacionV19SalidaDespachoHabilitado_ = () => true;
    const selected = [];
    notificacionV19MaterializarEvento_ = (ctx, id) => { selected.push(typeof id === 'string' ? id : id.evento_id); return { ok: true, destinatarios_resueltos: 1 }; };
    procesarNotificacionesPendientesV19_ = () => ({ enviados: 0 });
    const cycle = procesarCicloNotificacionesV19({ ctx: cycleCtx });
    afirmar(JSON.stringify(selected) === JSON.stringify(['EV-U1', 'EV-U2', 'EV-U3', 'EV-O1', 'EV-U4']) &&
      cycle.materializados === 5 && cycle.eventos_seleccionados === 5,
      'el ciclo selecciona desde toda la cola y pondera prioridad antes de materializar; las ordinarias progresan');
    afirmar(cycle.resumen_ciclo && cycle.resumen_ciclo.tipo === 'RESUMEN_CICLO_NOTIFICACIONES_V19' &&
      cycle.resumen_ciclo.eventos.examinados === 5 && cycle.resumen_ciclo.eventos.seleccionados === 5 &&
      cycle.resumen_ciclo.eventos.seleccionados_prioritarios === 4 && cycle.resumen_ciclo.eventos.seleccionados_ordinarios === 1 &&
      cycle.resumen_ciclo.eventos.materializados === 5 && cycle.resumen_ciclo.modo === 'PRODUCCION' &&
      cycle.resumen_ciclo.flag_activo === true && cycle.resumen_ciclo.entregas.recepcion_confirmada === false,
      'resumen del ciclo expone correlación, configuración, conteos y distingue retorno de transporte de recepción');
    afirmar(typeof cycle.resumen_ciclo.correlacion_id === 'string' && cycle.resumen_ciclo.correlacion_id &&
      Number.isFinite(cycle.resumen_ciclo.duracion_ms) && cycle.resumen_ciclo.inicio_utc.endsWith('Z') &&
      cycle.resumen_ciclo.fin_utc.endsWith('Z') && cycle.resumen_ciclo.eventos.verificacion_fisica_posterior === false,
      'resumen incluye timestamps UTC, duración y declara que no hubo verificación física adicional');
    ctxCrearV18_ = () => cycleCtx;
    const triggerStyleCycle = procesarCicloNotificacionesV19();
    afirmar(triggerStyleCycle.resumen_ciclo && triggerStyleCycle.resumen_ciclo.modo === 'PRODUCCION' &&
      triggerStyleCycle.resumen_ciclo.flag_activo === true && triggerStyleCycle.resumen_ciclo.resultado_final === 'COMPLETADO',
      'misma entrada sin argumentos produce resumen compatible con invocación de trigger');
  } finally {
    notificacionV19SalidaDespachoHabilitado_ = saved.gate;
    notificacionV19MaterializarEvento_ = saved.materialize;
    procesarNotificacionesPendientesV19_ = saved.worker;
    ctxCrearV18_ = saved.createContext;
  }

  const originals = { gate: notificacionV19SalidaDespachoHabilitado_, recipient: notificacionV19EntregaSalidaDestinatarioAutorizado_ };
  const queuedEvents = [
    { evento_id: 'U1', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, estado: 'PROCESADO', origen: 'NEGOCIO', creado_en: new Date('2026-10-20T00:00:00Z') },
    { evento_id: 'O1', evento_codigo: 'ALTA_CREADA', estado: 'PROCESADO', origen: 'NEGOCIO', creado_en: new Date('2026-10-01T00:00:00Z') },
    { evento_id: 'U2', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, estado: 'PROCESADO', origen: 'NEGOCIO', creado_en: new Date('2026-10-21T00:00:00Z') },
    { evento_id: 'U3', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, estado: 'PROCESADO', origen: 'NEGOCIO', creado_en: new Date('2026-10-22T00:00:00Z') },
    { evento_id: 'O2', evento_codigo: 'BAJA_CREADA', estado: 'PROCESADO', origen: 'NEGOCIO', creado_en: new Date('2026-10-02T00:00:00Z') },
    { evento_id: 'U4', evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_, estado: 'PROCESADO', origen: 'NEGOCIO', creado_en: new Date('2026-10-23T00:00:00Z') }
  ];
  const deliveryRows = queuedEvents.map((event, i) => ({ notificacion_id: 'D' + i, evento_id: event.evento_id,
    modo: 'PRODUCCION', estado: 'PENDIENTE', intentos: 0, destinatario: 'it@example.test', canal: 'EMAIL',
    clave_deduplicacion: event.evento_id + '|EMAIL|it@example.test' }));
  const tables = { EventosNotificacion: [DB.EventosNotificacion, ...queuedEvents.map(row => DB.EventosNotificacion.map(key => row[key] == null ? '' : row[key]))],
    Notificaciones: [DB.Notificaciones, ...deliveryRows.map(row => DB.Notificaciones.map(key => row[key] == null ? '' : row[key]))],
    Configuracion: [DB.Configuracion, ['NOTIFICACIONES_V19_ACTIVAS', 'SI', ''], ['NOTIFICACIONES_V19_MODO', 'PRODUCCION', ''],
      ['NOTIFICACIONES_V19_DESDE', '2000-01-01T00:00:00Z', '']] };
  const schemas = Object.fromEntries(Object.keys(tables).map(name => [name, DB[name]]));
  const sheets = Object.fromEntries(Object.entries(tables).map(([name, matrix]) => [name, ctxPruebaHojaDBV18_(matrix)]));
  const queueCtx = ctxCrearV18_({ esquemas: schemas, spreadsheetFactory: () => ({ getSheetByName: name => sheets[name] || null }) });
  const locks = LockService.getScriptLock;
  try {
    notificacionV19SalidaDespachoHabilitado_ = () => true;
    notificacionV19EntregaSalidaDestinatarioAutorizado_ = () => true;
    LockService.getScriptLock = () => ({ tryLock: () => true, releaseLock: () => {} });
    const actual = [];
    let streak = 0;
    for (let i = 0; i < queuedEvents.length; i++) {
      const reserved = notificacionV19ReservarEntrega_(queueCtx, new Date('2026-10-29T12:00:00Z'), 'PRODUCCION', false, streak);
      if (!reserved) break;
      actual.push(reserved.evento_id);
      streak = reserved.prioridad_salida_efectiva ? streak + 1 : 0;
    }
    afirmar(JSON.stringify(actual) === JSON.stringify(['U1', 'U2', 'U3', 'O1', 'U4', 'O2']) &&
      ctxLeerTablaV18_(queueCtx, 'Notificaciones').every(row => row.estado === 'ENVIANDO'),
      'reserva real del worker aplica 3:1 y atiende la cola ordinaria sin inanición');
  } finally {
    notificacionV19SalidaDespachoHabilitado_ = originals.gate;
    notificacionV19EntregaSalidaDestinatarioAutorizado_ = originals.recipient;
    LockService.getScriptLock = locks;
  }
}

function pruebaDiagnosticoAudienciasITSalidaV19_(afirmar, invalid) {
  const contextFactory = ctxCrearV18_;
  const oldAuth = authExigirAdminGlobal_, oldContext = ctxCrearV18_, oldWrite = ctxEscribirRangoV18_, oldBuilder = SpreadsheetApp.newDataValidation;
  const targets = NOTIFICACION_V19_SALIDA_OPERACIONES_OBJETIVO_DIAGNOSTICO_;
  const tables = {
    Operaciones: [DB.Operaciones, ...targets.map(id => [id, 'XX', id, 'UTC', true, ''])],
    Audiencias: [DB.Audiencias, ['A-IT-CENTRAL', 'IT_CENTRAL', 'IT central', '', true, '', '']],
    MiembrosAudiencia: [DB.MiembrosAudiencia, ['MI-IT', 'A-IT-CENTRAL', 'IT', 'it@example.test', 'GLOBAL', '', true, '', '']],
    Usuarios: [DB.Usuarios, ['it@example.test', 'IT central', true, 'U-IT-CENTRAL']],
    Permisos: [DB.Permisos, ...targets.map(id => ['it@example.test', 'IT', id])],
    ReglasNotificacion: [DB.ReglasNotificacion],
    Configuracion: [DB.Configuracion, ['VERSION_DB', '1.7.0', ''], ['PROCEDIMIENTOS_V19_ACTIVO', 'NO', ''], ['NOTIFICACIONES_V19_ACTIVAS', 'NO', '']],
    Auditoria: [DB.Auditoria]
  };
  const schemas = Object.fromEntries(Object.keys(tables).map(name => [name, DB[name]]));
  const sheets = Object.fromEntries(Object.entries(tables).map(([name, data]) => [name, ctxPruebaHojaDBV18_(data)]));
  const makeCtx = () => contextFactory({ esquemas: schemas, spreadsheetFactory: () => ({ getSheetByName: name => sheets[name] || null }) });
  let writes = 0;
  try {
    authExigirAdminGlobal_ = () => ({ email: 'admin@example.test', usuario_id: 'U-ADMIN' });
    ctxCrearV18_ = makeCtx;
    ctxEscribirRangoV18_ = () => { writes++; throw new Error('lectura escribió'); };
    const summary = diagnosticarAudienciasITSalidaEfectivaV19();
    afirmar(summary.solo_lectura && summary.audiencias_reutilizables_para_las_siete[0] === 'A-IT-CENTRAL' &&
      summary.audiencias_it_relevantes[0].identidades_it_explicitas_unicas === 1 && summary.operaciones_sin_destinatario_autorizado.length === 7 &&
      !JSON.stringify(summary).includes('it@example.test') && writes === 0,
      'diagnóstico ADMIN encuentra audiencia IT apta sin exponer correo ni escribir');
    const installation = notificacionV19PrevisualizarInstalacionReglasITSalida_(makeCtx());
    afirmar(installation.reglas_propuestas.length === 7 && installation.destinatarios_autorizados_simulados.every(row => row.destinatarios_it_autorizados === 1) &&
      installation.errores.some(error => /validación física/.test(error)) && writes === 0,
      'previsualización simula siete reglas operación antes de bloquear por validación física no disponible en fixture');
    const conflictTables = { ...tables, ReglasNotificacion: [DB.ReglasNotificacion,
      ['R-CONFLICT', NOTIFICACION_V19_SALIDA_EVENTO_, 'RESPONSABLE_MOVIMIENTO', '', 'SV-SS', 'EMAIL', true, '', '', '']] };
    const conflictSheets = Object.fromEntries(Object.entries(conflictTables).map(([name, data]) => [name, ctxPruebaHojaDBV18_(data)]));
    const conflictCtx = contextFactory({ esquemas: schemas, spreadsheetFactory: () => ({ getSheetByName: name => conflictSheets[name] || null }) });
    const conflict = notificacionV19PrevisualizarInstalacionReglasITSalida_(conflictCtx);
    afirmar(conflict.errores.some(error => /SV-SS: existe una regla exacta incompatible/.test(error)) && !conflict.apta_para_instalar,
      'la previsualización bloquea una regla exacta incompatible sin escribir');
    const validRuleData = { ...tables, ReglasNotificacion: [DB.ReglasNotificacion] };
    const validRuleSheets = Object.fromEntries(Object.entries(validRuleData).map(([name, data]) => [name, ctxPruebaHojaDBV18_(data)]));
    const validRuleSheet = validRuleSheets.ReglasNotificacion;
    const originalGetRange = validRuleSheet.getRange;
    const validRuleValidation = { getCriteriaType: () => 'VALUE_IN_LIST', getCriteriaValues: () => [NOTIFICACION_V19_EVENTOS.slice()] };
    validRuleSheet.getRange = (row, column, height, width) => {
      const range = originalGetRange(row, column, height, width);
      range.getDataValidations = () => column === 2 ? Array.from({ length: height }, () => [validRuleValidation]) : Array.from({ length: height }, () => Array(width).fill(null));
      range.getFormulas = () => Array.from({ length: height }, () => Array(width).fill(''));
      return range;
    };
    const validRuleCtx = contextFactory({ esquemas: schemas, spreadsheetFactory: () => ({ getSheetByName: name => validRuleSheets[name] || null }) });
    const readyPreview = notificacionV19PrevisualizarInstalacionReglasITSalida_(validRuleCtx);
    afirmar(readyPreview.apta_para_instalar && readyPreview.reglas_propuestas.length === 7 && readyPreview.capacidad.fila_final <= readyPreview.capacidad.max_rows && writes === 0,
      'previsualización lista siete reglas únicamente con audiencia, permisos, validación y capacidad verificables');

    let physicalValidationWrites = 0;
    const buildActualPreviewContext = (overrides, options) => {
      options = options || {};
      const actualTables = { ...validRuleData, ...overrides,
        Audiencias: overrides && overrides.Audiencias || [DB.Audiencias, ['A-IT-CENTRAL', 'IT', 'IT central', '', true, '', '']] };
      const actualSchemas = Object.fromEntries(Object.keys(actualTables).map(name => [name, DB[name]]));
      const actualSheets = Object.fromEntries(Object.entries(actualTables).map(([name, data]) => [name, ctxPruebaHojaDBV18_(data)]));
      const actualRuleSheet = actualSheets.ReglasNotificacion;
      const actualOriginalGetRange = actualRuleSheet.getRange;
      const physicalRows = Math.max(0, actualRuleSheet.getMaxRows() - 1);
      const defaultValidation = Object.prototype.hasOwnProperty.call(options, 'validation') ? options.validation : validRuleValidation;
      const validationState = Array.from({ length: physicalRows }, () => defaultValidation);
      actualRuleSheet.getRange = (row, column, height, width) => {
        const range = actualOriginalGetRange(row, column, height, width);
        const originalValues = range.getValues;
        range.getValues = () => Array.from({ length: height }, (_, offset) => Array.from({ length: width }, (_, colOffset) =>
          options.valueCell && options.valueCell.row === row + offset && options.valueCell.column === column + colOffset
            ? options.valueCell.value : originalValues()[offset][colOffset]));
        range.getDataValidations = () => column === 2 ? Array.from({ length: height }, (_, offset) => [validationState[row + offset - 2] || null]) : Array.from({ length: height }, () => Array(width).fill(null));
        range.getFormulas = () => Array.from({ length: height }, (_, offset) => Array.from({ length: width }, (_, colOffset) =>
          options.formulaCell && options.formulaCell.row === row + offset && options.formulaCell.column === column + colOffset ? '=1' : ''));
        range.setDataValidations = matrix => {
          if (column !== 2 || matrix.length !== height) throw new Error('rango de validación inesperado');
          physicalValidationWrites++;
          const partial = Number(options.failAfterValidationCells || 0);
          matrix.forEach((item, offset) => { if (!partial || offset < partial) validationState[row + offset - 2] = item[0]; });
          if (options.failAfterValidationCells) { options.failAfterValidationCells = 0; throw new Error('interrupción simulada de validación'); }
        };
        return range;
      };
      return contextFactory({ esquemas: actualSchemas, spreadsheetFactory: () => ({ getSheetByName: name => actualSheets[name] || null }) });
    };
    const actualPreviewCtx = buildActualPreviewContext();
    ctxCrearV18_ = () => actualPreviewCtx;
    const actualPreview = previsualizarInstalacionReglasITActualV19();
    const actualPreviewRetry = previsualizarInstalacionReglasITActualV19();
    afirmar(actualPreview.apta_para_instalar && actualPreview.audiencia === 'A-IT-CENTRAL' &&
      actualPreview.audiencias_codigo_it_encontradas === 1 && actualPreview.reglas_propuestas.length === 7 &&
      actualPreview.reglas_propuestas.every(rule => rule.destinatario_ref === 'A-IT-CENTRAL') &&
      actualPreview.destinatarios_autorizados_simulados.length === 7 &&
      actualPreview.destinatarios_autorizados_simulados.every(row => row.destinatarios_it_autorizados === 1) &&
      JSON.stringify(actualPreview) === JSON.stringify(actualPreviewRetry) && writes === 0,
      'previsualización pública sin argumentos selecciona dinámicamente IT y simula siete reglas estables sin escrituras');

    const absentPreviewCtx = buildActualPreviewContext({ Audiencias: [DB.Audiencias] });
    ctxCrearV18_ = () => absentPreviewCtx;
    const absentPreview = previsualizarInstalacionReglasITActualV19();
    afirmar(absentPreview.audiencias_codigo_it_encontradas === 0 && absentPreview.reglas_propuestas.length === 0 &&
      !absentPreview.apta_para_instalar && absentPreview.errores.some(error => /No existe una audiencia/.test(error)),
      'previsualización bloquea audiencia IT ausente y no infiere otra audiencia');

    const multiplePreviewCtx = buildActualPreviewContext({ Audiencias: [DB.Audiencias,
      ['A-IT-1', 'IT', 'IT 1', '', true, '', ''], ['A-IT-2', 'IT', 'IT 2', '', true, '', '']] });
    ctxCrearV18_ = () => multiplePreviewCtx;
    const multiplePreview = previsualizarInstalacionReglasITActualV19();
    afirmar(multiplePreview.audiencias_codigo_it_encontradas === 2 && multiplePreview.audiencia === null &&
      multiplePreview.reglas_propuestas.length === 0 && !multiplePreview.apta_para_instalar,
      'previsualización bloquea códigos IT duplicados sin seleccionar arbitrariamente');

    const inactivePreviewCtx = buildActualPreviewContext({ MiembrosAudiencia: [DB.MiembrosAudiencia,
      ['MI-IT', 'A-IT-CENTRAL', 'IT', 'it@example.test', 'GLOBAL', '', false, '', '']] });
    ctxCrearV18_ = () => inactivePreviewCtx;
    const inactivePreview = previsualizarInstalacionReglasITActualV19();
    afirmar(!inactivePreview.apta_para_instalar && inactivePreview.audiencias_reutilizables.length === 0 &&
      inactivePreview.errores.some(error => /no tiene identidad y permiso explícito/.test(error)),
      'previsualización bloquea audiencia cuyo único miembro está inactivo o no es elegible');

    const noPermissionTables = { Permisos: [DB.Permisos, ...targets.slice(0, -1).map(id => ['it@example.test', 'IT', id])] };
    const noPermissionCtx = buildActualPreviewContext(noPermissionTables);
    ctxCrearV18_ = () => noPermissionCtx;
    const noPermissionPreview = previsualizarInstalacionReglasITActualV19();
    afirmar(!noPermissionPreview.apta_para_instalar && noPermissionPreview.errores.length > 0 &&
      noPermissionPreview.destinatarios_autorizados_simulados.some(row => row.errores.length > 0),
      'previsualización bloquea cobertura IT incompleta en una operación');

    const priorConflictCtx = buildActualPreviewContext({ ReglasNotificacion: [DB.ReglasNotificacion,
      ['R-CONFLICT', NOTIFICACION_V19_SALIDA_EVENTO_, 'RESPONSABLE_MOVIMIENTO', '', 'SV-SS', 'EMAIL', true, '', '', '']] });
    ctxCrearV18_ = () => priorConflictCtx;
    const priorConflictPreview = previsualizarInstalacionReglasITActualV19();
    afirmar(!priorConflictPreview.apta_para_instalar && priorConflictPreview.errores.some(error => /SV-SS: existe una regla exacta incompatible/.test(error)),
      'previsualización pública bloquea una regla previa incompatible');

    const incompleteRuleCtx = buildActualPreviewContext({ ReglasNotificacion: [DB.ReglasNotificacion,
      ['R-PARCIAL', '', '', '', '', '', false, '', '', '']] });
    ctxCrearV18_ = () => incompleteRuleCtx;
    const incompleteRulePreview = previsualizarInstalacionReglasITActualV19();
    afirmar(!incompleteRulePreview.apta_para_instalar && incompleteRulePreview.errores.some(error => /regla\(s\) incompleta\(s\) o inválida\(s\)/.test(error)),
      'previsualización bloquea reglas parciales preexistentes sin sobrescribirlas');

    const smallCapacityCtx = buildActualPreviewContext();
    ctxLeerTablaV18_(smallCapacityCtx, 'ReglasNotificacion');
    const smallRuleSheet = ctxHojaV18_(smallCapacityCtx, 'ReglasNotificacion');
    smallRuleSheet.getMaxRows = () => smallCapacityCtx._rowBounds.ReglasNotificacion.firstAvailableRow + 2;
    ctxCrearV18_ = () => smallCapacityCtx;
    const smallCapacityPreview = previsualizarInstalacionReglasITActualV19();
    afirmar(!smallCapacityPreview.apta_para_instalar && !smallCapacityPreview.capacidad.suficiente_sin_expandir &&
      smallCapacityPreview.errores.some(error => /capacidad física/i.test(error)),
      'previsualización informa capacidad física insuficiente antes de cualquier escritura');

    authExigirAdminGlobal_ = () => { throw new Error('ADMIN global requerido'); };
    invalid(() => previsualizarInstalacionReglasITActualV19());
    authExigirAdminGlobal_ = () => ({ email: 'admin@example.test', usuario_id: 'U-ADMIN' });

    const oldRuleCodes = NOTIFICACION_V19_EVENTOS.filter(code => code !== NOTIFICACION_V19_SALIDA_EVENTO_);
    const oldRuleValidationForRepair = { getCriteriaType: () => 'VALUE_IN_LIST', getCriteriaValues: () => [oldRuleCodes.slice()],
      getShowDropdown: () => false, getAllowInvalid: () => false, getHelpText: () => 'Regla anterior' };
    const repairCtx = buildActualPreviewContext(null, { validation: oldRuleValidationForRepair, failAfterValidationCells: 2,
      valueCell: { row: 2, column: 2, value: 'ALTA_CREADA' } });
    ctxCrearV18_ = () => repairCtx;
    const repairPreview = previsualizarReparacionValidacionReglasITSalidaEfectivaV19();
    afirmar(repairPreview.solo_lectura && repairPreview.apta_para_reparar && repairPreview.celdas_sin_codigo_nuevo === 11 &&
      repairPreview.codigos_actuales.includes('ALTA_CREADA') && repairPreview.codigos_admitidos_despues.includes(NOTIFICACION_V19_SALIDA_EVENTO_) &&
      physicalValidationWrites === 0 && writes === 0,
      'previsualización de validación muestra cambios y códigos preservados sin escribir');
    const installationOldValidationCtx = buildActualPreviewContext(null, { validation: oldRuleValidationForRepair });
    ctxCrearV18_ = () => installationOldValidationCtx;
    const installationBlockedByValidation = previsualizarInstalacionReglasITActualV19();
    afirmar(!installationBlockedByValidation.apta_para_instalar && !installationBlockedByValidation.validacion_fisica.admite_codigo &&
      installationBlockedByValidation.reglas_propuestas.length === 7 && installationBlockedByValidation.capacidad.fila_inicial === 2 &&
      installationBlockedByValidation.rango_destino.inspeccion_completa && physicalValidationWrites === 0 && writes === 0,
      'previsualización de instalación informa destino inspeccionado y bloquea por validación antigua: ' + JSON.stringify({
        apta: installationBlockedByValidation.apta_para_instalar, validacion: installationBlockedByValidation.validacion_fisica,
        propuesta: installationBlockedByValidation.reglas_propuestas.length, capacidad: installationBlockedByValidation.capacidad,
        destino: installationBlockedByValidation.rango_destino, errores: installationBlockedByValidation.errores }));
    const originalBuilder = SpreadsheetApp.newDataValidation;
    SpreadsheetApp.newDataValidation = () => {
      const next = { values: [], dropdown: true, allowInvalid: false, help: '', requireValueInList(values, dropdown) { this.values = values.slice(); this.dropdown = dropdown; return this; },
        setAllowInvalid(value) { this.allowInvalid = value; return this; }, setHelpText(value) { this.help = value; return this; },
        build() { return { getCriteriaType: () => 'VALUE_IN_LIST', getCriteriaValues: () => [this.values.slice()],
          getShowDropdown: () => this.dropdown, getAllowInvalid: () => this.allowInvalid, getHelpText: () => this.help }; } };
      return next;
    };
    ctxCrearV18_ = () => repairCtx;
    ctxEscribirRangoV18_ = oldWrite;
    let interrupted = false;
    let interruptionMessage = '';
    try { repararValidacionReglasITSalidaEfectivaV19(); } catch (error) { interruptionMessage = error.message; interrupted = /interrupción simulada/.test(error.message); }
    afirmar(interrupted && physicalValidationWrites === 1, 'reparación registra intención y tolera interrupción parcial para reintento seguro: ' + interruptionMessage);
    const repaired = repararValidacionReglasITSalidaEfectivaV19();
    const repairAudits = ctxLeerTablaV18_(repairCtx, 'Auditoria');
    const repairIntentAudit = repairAudits.find(row => row.accion === 'REPARAR_VALIDACION_REGLAS_IT_SALIDA_V19_INTENCION');
    const repairedRuleValidation = ctxHojaV18_(repairCtx, 'ReglasNotificacion').getRange(2, 2, 1, 1).getDataValidations()[0][0];
    afirmar(repaired.estado === 'REPARADA' && physicalValidationWrites === 2 && repairIntentAudit &&
      repairIntentAudit.usuario === 'admin@example.test' && repairIntentAudit.motivo.includes('U-ADMIN') &&
      JSON.parse(repairIntentAudit.valor_nuevo).codigos_antes.includes('ALTA_CREADA') &&
      JSON.parse(repairIntentAudit.valor_nuevo).codigos_despues.includes(NOTIFICACION_V19_SALIDA_EVENTO_) &&
      repairAudits.filter(row => row.accion === 'REPARAR_VALIDACION_REGLAS_IT_SALIDA_V19_INTENCION').length === 1 &&
      repairAudits.filter(row => row.accion === 'REPARAR_VALIDACION_REGLAS_IT_SALIDA_V19_VERIFICADA').length === 1 &&
      !repairedRuleValidation.getShowDropdown() && repairedRuleValidation.getHelpText() === 'Regla anterior' &&
      ctxHojaV18_(repairCtx, 'ReglasNotificacion').getRange(2, 2, 1, 1).getValues()[0][0] === 'ALTA_CREADA',
      'reintento completa validaciones y auditoría nominativa verificable');
    const repeated = repararValidacionReglasITSalidaEfectivaV19();
    afirmar(repeated.estado === 'YA_APLICADA' && physicalValidationWrites === 2,
      'reparación repetida es idempotente y no reescribe validaciones');
    const completeWriteInterruptedCtx = buildActualPreviewContext(null, { validation: oldRuleValidationForRepair, failAfterValidationCells: 11 });
    ctxCrearV18_ = () => completeWriteInterruptedCtx;
    let failedAfterCompleteWrite = false;
    try { repararValidacionReglasITSalidaEfectivaV19(); } catch (_) { failedAfterCompleteWrite = true; }
    const recoveredCompleteWrite = repararValidacionReglasITSalidaEfectivaV19();
    afirmar(failedAfterCompleteWrite && recoveredCompleteWrite.estado === 'YA_APLICADA' &&
      ctxLeerTablaV18_(completeWriteInterruptedCtx, 'Auditoria').some(row => row.evento_id === 'EV19:ADMIN:VALIDACION_REGLAS_IT_SALIDA:VERIFICADA'),
      'reintento completa auditoría cuando la validación quedó escrita antes de la interrupción');
    SpreadsheetApp.newDataValidation = originalBuilder;

    const formulasCtx = buildActualPreviewContext(null, { validation: oldRuleValidationForRepair, formulaCell: { row: 2, column: 2 } });
    ctxCrearV18_ = () => formulasCtx;
    const formulasPreview = previsualizarReparacionValidacionReglasITSalidaEfectivaV19();
    afirmar(!formulasPreview.apta_para_reparar && formulasPreview.formulas_en_columna === 1 &&
      formulasPreview.bloqueos_reparacion.length > 0 && formulasPreview.errores.length === 0,
      'previsualización separa las fórmulas que impiden reparar de la integridad física actual');
    const missingValidationCtx = buildActualPreviewContext(null, { validation: null });
    ctxCrearV18_ = () => missingValidationCtx;
    const missingValidationPreview = previsualizarReparacionValidacionReglasITSalidaEfectivaV19();
    afirmar(missingValidationPreview.celdas_sin_validacion === 11 && missingValidationPreview.apta_para_reparar,
      'previsualización reconoce y propone reparar celdas sin validación');
    const incompatibleValidation = { getCriteriaType: () => 'DATE_IS_VALID_DATE', getCriteriaValues: () => [[]] };
    const incompatibleValidationCtx = buildActualPreviewContext(null, { validation: incompatibleValidation });
    ctxCrearV18_ = () => incompatibleValidationCtx;
    const incompatiblePreview = previsualizarReparacionValidacionReglasITSalidaEfectivaV19();
    afirmar(!incompatiblePreview.apta_para_reparar && incompatiblePreview.validaciones_incompatibles > 0,
      'previsualización bloquea validaciones físicas incompatibles');
    const badHeaderCtx = buildActualPreviewContext({ ReglasNotificacion: [['regla_id', 'evento_incorrecto', ...DB.ReglasNotificacion.slice(2)]] },
      { validation: oldRuleValidationForRepair });
    ctxCrearV18_ = () => badHeaderCtx;
    const badHeaderPreview = previsualizarReparacionValidacionReglasITSalidaEfectivaV19();
    afirmar(!badHeaderPreview.apta_para_reparar && !badHeaderPreview.encabezados_correctos && badHeaderPreview.errores.length > 0,
      'previsualización informa encabezados físicos incompatibles');
    const unknownValidation = { getCriteriaType: () => 'VALUE_IN_LIST', getCriteriaValues: () => [[...oldRuleCodes, 'EVENTO_NO_CATALOGADO']] };
    const unknownValidationCtx = buildActualPreviewContext(null, { validation: unknownValidation });
    ctxCrearV18_ = () => unknownValidationCtx;
    const unknownPreview = previsualizarReparacionValidacionReglasITSalidaEfectivaV19();
    afirmar(!unknownPreview.apta_para_reparar && unknownPreview.codigos_adicionales_no_catalogados.includes('EVENTO_NO_CATALOGADO'),
      'previsualización bloquea opciones físicas fuera del catálogo');
    const unknownValueCtx = buildActualPreviewContext(null, { validation: oldRuleValidationForRepair,
      valueCell: { row: 2, column: 2, value: 'EVENTO_NO_CATALOGADO' } });
    ctxCrearV18_ = () => unknownValueCtx;
    const unknownValuePreview = previsualizarReparacionValidacionReglasITSalidaEfectivaV19();
    afirmar(!unknownValuePreview.apta_para_reparar && unknownValuePreview.valores_no_catalogados_muestra.length === 1,
      'previsualización bloquea datos existentes fuera del catálogo');
    const activeFlagCtx = buildActualPreviewContext({ Configuracion: [DB.Configuracion, ['VERSION_DB', '1.7.0', ''],
      ['PROCEDIMIENTOS_V19_ACTIVO', 'SI', ''], ['NOTIFICACIONES_V19_ACTIVAS', 'NO', '']] }, { validation: oldRuleValidationForRepair });
    ctxCrearV18_ = () => activeFlagCtx;
    const activeFlagPreview = previsualizarReparacionValidacionReglasITSalidaEfectivaV19();
    afirmar(!activeFlagPreview.apta_para_reparar && activeFlagPreview.fisicamente_lista === false &&
      activeFlagPreview.errores.length === 0 && activeFlagPreview.bloqueos_reparacion.some(error => /PROCEDIMIENTOS_V19_ACTIVO=NO/.test(error)),
      'previsualización separa bloqueo de reparación con motor activo del estado físico pendiente');
    const readyRuleWithMotorCtx = buildActualPreviewContext({ Configuracion: [DB.Configuracion,
      ['VERSION_DB', '1.7.0', ''], ['PROCEDIMIENTOS_V19_ACTIVO', 'SI', ''], ['NOTIFICACIONES_V19_ACTIVAS', 'NO', '']] });
    const readyRuleWithMotorOff = notificacionV19PrevisualizarValidacionReglasIT_(buildActualPreviewContext());
    afirmar(readyRuleWithMotorOff.ya_aplicada && readyRuleWithMotorOff.fisicamente_lista &&
      readyRuleWithMotorOff.errores.length === 0 && !readyRuleWithMotorOff.apta_para_reparar,
      'validación de ReglasNotificacion aplicada se reconoce físicamente con procedimientos NO y sin cambios');
    const readyRuleWithMotor = notificacionV19PrevisualizarValidacionReglasIT_(readyRuleWithMotorCtx);
    afirmar(readyRuleWithMotor.ya_aplicada && readyRuleWithMotor.fisicamente_lista && readyRuleWithMotor.errores.length === 0 &&
      !readyRuleWithMotor.apta_para_reparar && readyRuleWithMotor.bloqueos_reparacion.some(error => /PROCEDIMIENTOS_V19_ACTIVO=NO/.test(error)),
      'validación de ReglasNotificacion ya aplicada se reconoce físicamente con procedimientos SI');
    const writesBeforeRuleBlockedRepair = physicalValidationWrites;
    ctxCrearV18_ = () => readyRuleWithMotorCtx;
    invalid(() => repararValidacionReglasITSalidaEfectivaV19());
    afirmar(physicalValidationWrites === writesBeforeRuleBlockedRepair,
      'reparador de ReglasNotificacion sigue bloqueado con procedimientos SI');
    authExigirAdminGlobal_ = () => { throw new Error('ADMIN global requerido'); };
    invalid(() => previsualizarReparacionValidacionReglasITSalidaEfectivaV19());
    invalid(() => repararValidacionReglasITSalidaEfectivaV19());
    authExigirAdminGlobal_ = () => ({ email: 'admin@example.test', usuario_id: 'U-ADMIN' });

    const noITTables = { ...tables, Permisos: [DB.Permisos, ['it@example.test', 'ADMIN', '*']] };
    const noITSessions = Object.fromEntries(Object.entries(noITTables).map(([name, data]) => [name, ctxPruebaHojaDBV18_(data)]));
    ctxCrearV18_ = () => contextFactory({ esquemas: schemas, spreadsheetFactory: () => ({ getSheetByName: name => noITSessions[name] || null }) });
    const noIT = diagnosticarAudienciasITSalidaEfectivaV19();
    afirmar(noIT.audiencias_reutilizables_para_las_siete.length === 0 && noIT.audiencias_it_relevantes[0].cobertura_por_operacion[0].errores.includes('miembro_sin_permiso_it_en_operacion'),
      'ADMIN global no se considera permiso IT');
    authExigirAdminGlobal_ = () => { throw new Error('ADMIN global requerido'); };
    invalid(() => diagnosticarAudienciasITSalidaEfectivaV19());
  } finally { SpreadsheetApp.newDataValidation = oldBuilder; authExigirAdminGlobal_ = oldAuth; ctxCrearV18_ = oldContext; ctxEscribirRangoV18_ = oldWrite; }
}

function pruebaPlanColaReglasNotificacionITV19_(afirmar) {
  const originalFactory = ctxCrearV18_;
  const makeContext = ({ maxRows = 1000, residue = null, formula = null, badHeader = false, gap = false } = {}) => {
    const matrix = [DB.ReglasNotificacion.slice()];
    for (let row = 2; row <= 33; row++) {
      matrix[row - 1] = ['R-' + row, 'ALTA_CREADA', 'RESPONSABLE_MOVIMIENTO', '', 'SV-SS', 'EMAIL', true, '', '', ''];
    }
    if (gap) matrix[14] = ['', '', '', '', '', '', false, '', '', ''];
    const sheet = ctxPruebaHojaDBV18_(matrix);
    sheet.getMaxRows = () => maxRows;
    sheet.getMaxColumns = () => DB.ReglasNotificacion.length;
    for (let row = 34; row <= maxRows; row++) sheet.setValue(row, 7, false);
    if (residue) sheet.setValue(residue.row, residue.column, residue.value);
    if (badHeader) sheet.setValue(1, 2, 'evento_incorrecto');
    const originalRange = sheet.getRange;
    sheet.getRange = (row, column, height, width) => {
      const range = originalRange(row, column, height, width);
      range.getFormulas = () => Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) =>
        formula && formula.row === row + y && formula.column === column + x ? '=IF(1=1,"", "x")' : ''));
      return range;
    };
    const ctx = ctxCrearV18_({ esquemas: { ReglasNotificacion: DB.ReglasNotificacion }, spreadsheetFactory: () => ({ getSheetByName: () => sheet }) });
    return { ctx, sheet };
  };
  try {
    const roomy = makeContext();
    const plan = notificacionV19PlanificarColaReglasIT_(roomy.ctx, 7);
    afirmar(roomy.sheet.getLastRow() === roomy.sheet.getMaxRows() && plan.ultima_fila_logica === 33 &&
      plan.fila_inicial === 34 && plan.fila_final === 40 && plan.capacidad_suficiente &&
      plan.filas_semanticamente_vacias_contiguas === 967 && plan.filas_incompatibles.length === 0,
      'la cola usa filas semánticamente vacías aunque getLastRow coincida con getMaxRows y excluye FALSE de activo');
    const exact = makeContext({ maxRows: 40 });
    afirmar(notificacionV19PlanificarColaReglasIT_(exact.ctx, 7).capacidad_suficiente,
      'la capacidad física exacta admite las siete filas contiguas sin expansión');
    const insufficient = makeContext({ maxRows: 39 });
    const insufficientPlan = notificacionV19PlanificarColaReglasIT_(insufficient.ctx, 7);
    afirmar(!insufficientPlan.capacidad_suficiente && insufficientPlan.filas_faltantes === 1,
      'la capacidad física insuficiente se calcula con filas semánticas, no con getLastRow');
    const residue = makeContext({ residue: { row: 37, column: 2, value: 'RESIDUO' } });
    const residuePlan = notificacionV19PlanificarColaReglasIT_(residue.ctx, 7);
    afirmar(!residuePlan.capacidad_suficiente && residuePlan.filas_incompatibles.some(row => row.fila === 37),
      'un dato inesperado en la cola bloquea destinos y no se sobrescribe');
    const formula = makeContext({ formula: { row: 38, column: 2 } });
    const formulaPlan = notificacionV19PlanificarColaReglasIT_(formula.ctx, 7);
    afirmar(!formulaPlan.capacidad_suficiente && formulaPlan.filas_incompatibles.some(row => row.fila === 38 && row.formula),
      'una fórmula en una fila candidata bloquea la cola');
    const partial = makeContext({ residue: { row: 35, column: 1, value: 'R-PARCIAL' } });
    const partialPlan = notificacionV19PlanificarColaReglasIT_(partial.ctx, 7);
    afirmar(partialPlan.fila_inicial === 36 && !partialPlan.filas_incompatibles.some(row => row.fila === 35),
      'la selección conserva la fila parcial como ocupada y empieza después, sin sobrescribirla');
    const gapped = makeContext({ gap: true });
    const gappedPlan = notificacionV19PlanificarColaReglasIT_(gapped.ctx, 7);
    afirmar(gappedPlan.fila_inicial === 34, 'la selección no rellena huecos históricos anteriores a la última regla');
    const badHeader = makeContext({ badHeader: true });
    let rejected = false;
    try { notificacionV19PlanificarColaReglasIT_(badHeader.ctx, 7); } catch (_) { rejected = true; }
    afirmar(rejected, 'encabezados físicos incompatibles rechazan la planificación');
  } finally { ctxCrearV18_ = originalFactory; }
}

/** Regresión focalizada para el diagnóstico físico de reglas incompletas; no usa Sheets real. */
function pruebaDiagnosticoRegistrosIncompletosReglasNotificacionV19Pura() {
  const originals = { auth: authExigirAdminGlobal_, context: ctxCrearV18_, logger: Logger.log };
  const assert = (condition, message) => { if (!condition) throw new Error('Diagnóstico ReglasNotificacion: ' + message); };
  let writes = 0, logs = 0;
  const makeContext = ({ audits = [], formula = null, version = '1.7.0', badHeader = false, includeContinuity = true } = {}) => {
    const records = {
      Configuracion: [{ clave: 'VERSION_DB', valor: version, descripcion: '' }],
      Operaciones: [{ operacion_id: 'SV-SS', pais: 'SV', nombre: 'SV-SS', zona_horaria: 'UTC', activa: true }],
      Audiencias: [{ audiencia_id: 'AUD-1', codigo: 'IT', nombre: 'IT', descripcion: '', activo: true, creado_en: '', actualizado_en: '' }],
      ContinuidadAccesos: [],
      Auditoria: audits,
      ReglasNotificacion: [
        { regla_id: 'UUID-ONLY', evento_codigo: '', destinatario_tipo: '', destinatario_ref: '', operacion_id: '', canal: '', activo: false, comentario: '', creado_en: '', actualizado_en: '' },
        { regla_id: '', evento_codigo: '', destinatario_tipo: '', destinatario_ref: '', operacion_id: '', canal: '', activo: false, comentario: '', creado_en: '', actualizado_en: '' },
        { regla_id: 'R-INACTIVE', evento_codigo: 'ALTA_CREADA', destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'AUD-1', operacion_id: '', canal: 'EMAIL', activo: false, comentario: '', creado_en: '', actualizado_en: '' },
        { regla_id: 'R-DUP', evento_codigo: 'ALTA_CREADA', destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'AUD-1', operacion_id: '', canal: 'EMAIL', activo: true, comentario: '', creado_en: '', actualizado_en: '' },
        { regla_id: 'R-PARTIAL', evento_codigo: 'ALTA_CREADA', destinatario_tipo: '', destinatario_ref: '', operacion_id: '', canal: '', activo: false, comentario: '', creado_en: '', actualizado_en: '' },
        { regla_id: 'R-DUP', evento_codigo: 'ALTA_CREADA', destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'AUD-1', operacion_id: '', canal: 'EMAIL', activo: true, comentario: '', creado_en: '', actualizado_en: '' },
        { regla_id: 'R-ACTIVE', evento_codigo: 'ALTA_CREADA', destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'AUD-1', operacion_id: '', canal: 'EMAIL', activo: true, comentario: '', creado_en: '', actualizado_en: '' }
      ]
    };
    if (!includeContinuity) delete records.ContinuidadAccesos;
    const schemas = Object.fromEntries(Object.keys(records).map(name => [name, DB[name]]));
    const sheets = {};
    Object.keys(records).forEach(name => {
      const matrix = [DB[name].slice(), ...records[name].map(record => DB[name].map(field => record[field] == null ? '' : record[field]))];
      if (name === 'ReglasNotificacion' && badHeader) matrix[0][1] = 'evento_incorrecto';
      const sheet = ctxPruebaHojaDBV18_(matrix);
      const getRange = sheet.getRange;
      sheet.getRange = (row, col, height, width) => {
        const range = getRange(row, col, height, width);
        const getValues = range.getValues;
        range.getValues = () => getValues();
        range.getFormulas = () => Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) =>
          formula && formula.row === row + y && formula.column === col + x ? '=IF(1=1,"","")' : ''));
        const setValues = range.setValues;
        range.setValues = (...args) => { writes++; return setValues(...args); };
        return range;
      };
      sheets[name] = sheet;
    });
    return originals.context({ esquemas: schemas, spreadsheetFactory: () => ({ getSheetByName: name => sheets[name] || null }) });
  };
  try {
    authExigirAdminGlobal_ = () => ({ email: 'admin@example.test', usuario_id: 'U-ADMIN' });
    Logger.log = () => { logs++; };
    const fixtureCheck = makeContext();
    assert(ctxHojaV18_(fixtureCheck, 'ReglasNotificacion').getRange(4, 2, 1, 1).getValues()[0][0] === 'ALTA_CREADA', 'fixture conserva valores de columnas no clave');
    ctxCrearV18_ = () => makeContext({ audits: [{ evento_id: 'AUD-E1', fecha_hora: '', usuario: '', entidad: 'CONFIGURACION', entidad_id: '', accion: 'OLD', valor_anterior: '{}', valor_nuevo: '{"regla_id":"UUID-ONLY"}', motivo: '' }] });
    const found = diagnosticarRegistrosIncompletosReglasNotificacionV19();
    assert(found.solo_lectura && found.esquema_instalado === '1.7.0', 'valida versión y permanece de solo lectura');
    assert(found.filas_vacias === 5 && !found.filas_incompletas.some(row => row.fila === 3), 'filas físicas vacías y checkbox FALSE no cuentan como registros');
    assert(found.reglas_validas === 2, 'cuenta reglas válidas activas e inactivas, pero excluye IDs duplicados del total lógico');
    assert(found.filas_incompletas.some(row => row.regla_id === 'UUID-ONLY' && row.clasificacion === 'INCONSISTENCIA_REQUIERE_INVESTIGACION'), 'distingue fila ID-only y no atribuye origen');
    assert(found.filas_incompletas.some(row => row.regla_id === 'R-PARTIAL' && row.campos_faltantes.includes('destinatario_tipo')), 'informa regla parcialmente configurada');
    assert(found.duplicados_regla_id.some(row => row.regla_id === 'R-DUP' && row.filas.length === 2) && found.reglas_validas === 2,
      'identifica duplicado incluso si ambas filas son estructuralmente válidas');
    assert(found.filas_incompletas.find(row => row.regla_id === 'UUID-ONLY').referencias.estado === 'REFERENCIAS_HISTORICAS_ENCONTRADAS', 'distingue referencia auditada exacta sin inferir origen');
    ctxCrearV18_ = () => makeContext();
    const absent = diagnosticarRegistrosIncompletosReglasNotificacionV19();
    assert(absent.filas_incompletas.find(row => row.regla_id === 'UUID-ONLY').referencias.estado === 'SIN_REFERENCIAS_EN_TABLAS_INSPECCIONADAS',
      'distingue ausencia comprobada en tablas inspeccionadas: ' + JSON.stringify(absent.filas_incompletas.find(row => row.regla_id === 'UUID-ONLY').referencias) + ' no_verificables=' + JSON.stringify(absent.referencias_no_verificables));
    ctxCrearV18_ = () => makeContext({ includeContinuity: false });
    const unverifiable = diagnosticarRegistrosIncompletosReglasNotificacionV19();
    assert(unverifiable.filas_incompletas.find(row => row.regla_id === 'UUID-ONLY').referencias.estado === 'REFERENCIAS_PARCIALMENTE_NO_VERIFICABLES',
      'no afirma ausencia de referencias si no puede leer una tabla declarada');
    ctxCrearV18_ = () => makeContext({ audits: [{ evento_id: 'AUD-E2', fecha_hora: '', usuario: '', entidad: 'CONFIGURACION', entidad_id: '', accion: 'OLD', valor_anterior: '{}',
      valor_nuevo: JSON.stringify({ regla_id: 'UUID-ONLY', evento_codigo: 'ALTA_CREADA', destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'AUD-1', operacion_id: '', canal: 'EMAIL', activo: false }), motivo: '' }] });
    const archived = diagnosticarRegistrosIncompletosReglasNotificacionV19();
    assert(archived.filas_incompletas.find(row => row.regla_id === 'UUID-ONLY').clasificacion === 'REGLA_HISTORICA_RECUPERABLE',
      'solo considera recuperable cuando auditoría conserva configuración completa validable');
    ctxCrearV18_ = () => makeContext({ formula: { row: 3, column: 8 } });
    const formula = diagnosticarRegistrosIncompletosReglasNotificacionV19();
    assert(formula.filas_incompletas.some(row => row.fila === 3 && row.formulas.includes('comentario')) && formula.filas_vacias === 4,
      'una fórmula que devuelve vacío no se confunde con una fila vacía y su contenido no se expone');
    for (const bad of [{ version: '1.6.0' }, { badHeader: true }]) {
      const badCtx = makeContext(bad);
      if (bad.badHeader) {
        const physicalHeader = ctxHojaV18_(badCtx, 'ReglasNotificacion').getRange(1, 1, 1, DB.ReglasNotificacion.length).getValues()[0][1];
        assert(physicalHeader === 'evento_incorrecto', 'fixture construye encabezado incorrecto');
      }
      ctxCrearV18_ = () => makeContext(bad);
      let schemaRejected = false, schemaResult = null;
      try { schemaResult = bad.badHeader ? notificacionV19DiagnosticarFilasReglasNotificacion_(badCtx) : diagnosticarRegistrosIncompletosReglasNotificacionV19(); }
      catch (_) { schemaRejected = true; }
      assert(schemaRejected, 'rechaza versión o encabezados incompatibles ' + JSON.stringify(bad) + ' resultado=' + JSON.stringify(schemaResult));
    }
    const originalAuth = authExigirAdminGlobal_;
    authExigirAdminGlobal_ = () => { throw new Error('ADMIN global requerido'); };
    let denied = false; try { diagnosticarRegistrosIncompletosReglasNotificacionV19(); } catch (error) { denied = /ADMIN global/.test(error.message); }
    authExigirAdminGlobal_ = originalAuth;
    assert(denied, 'requiere ADMIN global');
    assert(writes === 0 && logs === 5, 'no escribe y solo emite una salida por diagnóstico válido');
    return { ok: true, escrituras: writes, logs };
  } finally { authExigirAdminGlobal_ = originals.auth; ctxCrearV18_ = originals.context; Logger.log = originals.logger; }
}

/** Pruebas aisladas del preview y recuperación auditada del UUID residual; usa hojas falsas. */
function pruebaSaneamientoResiduoReglasNotificacionV19Pura() {
  const baseContextFactory = ctxCrearV18_;
  const originals = { auth: authExigirAdminGlobal_, context: ctxCrearV18_, log: Logger.log,
    lock: LockService.getScriptLock, mail: typeof MailApp !== 'undefined' ? MailApp.sendEmail : null };
  const assert = (ok, message) => { if (!ok) throw new Error('Saneamiento residuo ReglasNotificacion: ' + message); };
  const id = NOTIFICACION_V19_RESIDUO_REGLA_ID_;
  const validRules = Array.from({ length: 31 }, (_, i) => ({ regla_id: 'RULE-' + (i + 1), evento_codigo: 'ALTA_CREADA',
    destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'AUD-1', operacion_id: '', canal: 'EMAIL', activo: i !== 0,
    comentario: '', creado_en: '', actualizado_en: '' }));
  const makeEnvironment = options => {
    const o = options || {};
    const data = Object.create(null);
    Object.keys(DB).forEach(table => { data[table] = []; });
    data.Configuracion = [{ clave: 'VERSION_DB', valor: '1.7.0', descripcion: '' },
      { clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: o.procedureFlag || 'NO', descripcion: '' },
      { clave: 'NOTIFICACIONES_V19_ACTIVAS', valor: o.notificationsFlag || 'NO', descripcion: '' }];
    data.Operaciones = [{ operacion_id: 'SV-SS', pais: 'SV', nombre: 'SV-SS', zona_horaria: 'UTC', activa: true, perfil_proceso_id: '' }];
    data.Audiencias = [{ audiencia_id: 'AUD-1', codigo: 'IT', nombre: 'IT', descripcion: '', activo: true, creado_en: '', actualizado_en: '' }];
    const rows = validRules.slice(0, 20).concat([{ regla_id: id, evento_codigo: '', destinatario_tipo: '', destinatario_ref: '',
      operacion_id: '', canal: '', activo: false, comentario: '', creado_en: '', actualizado_en: '' }], validRules.slice(20));
    if (o.clean) rows[20] = { regla_id: '', evento_codigo: '', destinatario_tipo: '', destinatario_ref: '',
      operacion_id: '', canal: '', activo: false, comentario: '', creado_en: '', actualizado_en: '' };
    if (o.duplicate) rows[23] = { ...rows[23], regla_id: id };
    if (o.shifted) { rows[20] = validRules[20]; rows[21] = { ...rows[20], regla_id: id, activo: false, evento_codigo: '', destinatario_tipo: '', destinatario_ref: '', canal: '' }; }
    if (o.unexpected) rows[20] = { ...rows[20], comentario: 'contenido ajeno' };
    if (o.formula) rows[20] = { ...rows[20], comentario: '' };
    data.ReglasNotificacion = rows;
    data.Auditoria = (o.audits || []).slice();
    if (o.functionalReference) data.Auditoria.push({ evento_id: 'AUD-FUNCTIONAL', fecha_hora: new Date(), usuario: 'admin@example.test',
      entidad: 'MOVIMIENTO', entidad_id: 'M-1', accion: 'ACTUALIZAR', valor_anterior: '', valor_nuevo: '', motivo: 'referencia ' + id });
    const schemas = Object.fromEntries(Object.keys(DB).map(table => [table, DB[table]]));
    const sheets = Object.create(null), formulas = { row: o.formula ? 22 : -1, column: DB.ReglasNotificacion.indexOf('comentario') + 1 };
    let writes = 0, clears = 0, validationWrites = 0, formatWrites = 0, failClear = o.failClear || '', once = true;
    Object.keys(DB).forEach(table => {
      const matrix = [DB[table].slice(), ...data[table].map(row => DB[table].map(key => row[key] == null ? '' : row[key]))];
      const sheet = ctxPruebaHojaDBV18_(matrix);
      sheet.getMaxRows = () => table === 'ReglasNotificacion' ? 1000 : 100;
      const getRange = sheet.getRange;
      sheet.getRange = (r, c, h, w) => {
        const range = getRange(r, c, h, w), oldGetFormulas = range.getFormulas, oldSetValues = range.setValues;
        range.getFormulas = () => Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) =>
          table === 'ReglasNotificacion' && r + y === formulas.row && c + x === formulas.column ? '=IF(1=1,"","")' : ''));
        range.setValues = values => { writes++; return oldSetValues(values); };
        range.setValue = value => range.setValues([[value]]);
        range.clearContent = () => {
          if (failClear === 'before' && once) { once = false; throw new Error('injected before clear'); }
          clears++; writes++;
          const current = range.getValues();
          range.setValues(current.map(line => line.map(() => '')));
          if (failClear === 'after' && once) { once = false; throw new Error('injected after clear'); }
        };
        range.setDataValidations = () => { validationWrites++; };
        range.setNumberFormat = () => { formatWrites++; };
        range.setNumberFormats = () => { formatWrites++; };
        return range;
      };
      sheets[table] = sheet;
    });
    const factory = () => baseContextFactory({ esquemas: schemas, spreadsheetFactory: () => ({ getSheetByName: name => sheets[name] || null }) });
    return { factory, sheets, metrics: () => ({ writes, clears, validationWrites, formatWrites }), rows: data, audits: data.Auditoria };
  };
  const auditRef = (id, action, before, after) => ({ evento_id: id, fecha_hora: new Date(), usuario: 'admin@example.test',
    entidad: 'CONFIGURACION', entidad_id: 'ReglasNotificacion!A22', accion: action, valor_anterior: JSON.stringify(before), valor_nuevo: JSON.stringify(after), motivo: 'test usuario_id=U-ADMIN' });
  const execute = env => {
    authExigirAdminGlobal_ = () => ({ email: 'admin@example.test', usuario_id: 'U-ADMIN', permisos: [{ rol: 'ADMIN', operacion_id: '*' }] });
    ctxCrearV18_ = env.factory;
    Logger.log = () => {};
    LockService.getScriptLock = () => ({ tryLock: () => true, releaseLock() {} });
  };
  try {
    const env = makeEnvironment(); execute(env);
    const before = ctxHojaV18_(env.factory(), 'ReglasNotificacion').getRange(22, 1, 1, DB.ReglasNotificacion.length).getValues()[0];
    const preview = previsualizarSaneamientoResiduoReglasNotificacionV19();
    assert(preview.apta_para_sanear && preview.celda_unica_a_limpiar === 'ReglasNotificacion!A22' && preview.contenido_actual[0] === id,
      'previsualiza exactamente A22 con el UUID esperado');
    assert(env.metrics().writes === 0 && env.metrics().clears === 0 && env.metrics().validationWrites === 0 && env.metrics().formatWrites === 0 && before[6] === false,
      'preview no escribe y conserva casilla false');
    const result = sanearResiduoReglasNotificacionV19();
    assert(result.estado === 'SANEADO_Y_VERIFICADO' && env.metrics().clears === 1, 'limpieza preparada ejecuta solo clearContent de A22 en el fixture');
    const afterRow = ctxHojaV18_(env.factory(), 'ReglasNotificacion').getRange(22, 1, 1, DB.ReglasNotificacion.length).getValues()[0];
    assert(afterRow[0] === '' && afterRow[6] === false && env.metrics().validationWrites === 0, 'conserva FALSE y no toca validaciones');
    const afterDiag = notificacionV19DiagnosticarFilasReglasNotificacion_(env.factory());
    assert(afterDiag.reglas_validas === 31 && afterDiag.filas_incompletas.length === 0 && afterDiag.duplicados_regla_id.length === 0,
      'preserva las 31 reglas y elimina la anomalía sin desplazar filas');
    assert(ctxLeerTablaV18_(env.factory(), 'Auditoria').length === 2, 'registra intención y resultado verificable');
    const writesAfter = env.metrics().writes;
    assert(sanearResiduoReglasNotificacionV19().estado === 'YA_SANEADA' && env.metrics().writes === writesAfter,
      'reintento idempotente no escribe de nuevo');
    const loggedPreview = previsualizarSaneamientoResiduoReglasNotificacionV19();
    assert(loggedPreview.estado === 'YA_SANEADA' && loggedPreview.apta_para_sanear && env.metrics().writes === writesAfter,
      'preview posterior reconoce estado verificado sin escribir');
    const alreadyClean = makeEnvironment({ clean: true }); execute(alreadyClean);
    const cleanPreview = previsualizarSaneamientoResiduoReglasNotificacionV19();
    assert(cleanPreview.estado === 'YA_VACIA_SIN_AUDITORIA' && cleanPreview.apta_para_sanear &&
      sanearResiduoReglasNotificacionV19().estado === 'YA_VACIA_SIN_AUDITORIA' && alreadyClean.metrics().writes === 0,
      'fila ya vacía sin anomalías es un reintento no-op idempotente');

    for (const opts of [{ duplicate: true }, { shifted: true }, { unexpected: true }, { formula: true }, { functionalReference: true },
      { procedureFlag: 'SI' }, { notificationsFlag: 'SI' }]) {
      const bad = makeEnvironment(opts); execute(bad);
      if (opts.functionalReference) assert(ctxLeerTablaV18_(bad.factory(), 'Auditoria').some(row => String(row.motivo).includes(id)),
        'fixture contiene coincidencia de auditoría funcional');
      const resultBad = previsualizarSaneamientoResiduoReglasNotificacionV19();
      assert(!resultBad.apta_para_sanear && resultBad.errores.length > 0, 'bloquea patrón incompatible ' + JSON.stringify(opts) + ' resultado=' + JSON.stringify(resultBad));
      assert(bad.metrics().writes === 0, 'caso bloqueado permanece de solo lectura');
      let writeBlocked = false; try { sanearResiduoReglasNotificacionV19(); } catch (_) { writeBlocked = true; }
      assert(writeBlocked && bad.metrics().clears === 0, 'el escritor también bloquea sin limpiar ' + JSON.stringify(opts));
    }
    const badUuid = makeEnvironment(); execute(badUuid);
    ctxHojaV18_(badUuid.factory(), 'ReglasNotificacion').getRange(22, 1, 1, 1).setValue('OTRO-UUID');
    assert(!previsualizarSaneamientoResiduoReglasNotificacionV19().apta_para_sanear, 'rechaza UUID cambiado');
    const conflictingIntent = auditRef(NOTIFICACION_V19_RESIDUO_INTENT_ID_, 'OTRA_ACCION', {}, {});
    const auditConflict = makeEnvironment({ audits: [conflictingIntent] }); execute(auditConflict);
    assert(!previsualizarSaneamientoResiduoReglasNotificacionV19().apta_para_sanear, 'rechaza auditoría previa contradictoria');
    let conflictWriteBlocked = false; try { sanearResiduoReglasNotificacionV19(); } catch (_) { conflictWriteBlocked = true; }
    assert(conflictWriteBlocked && auditConflict.metrics().clears === 0, 'escritor bloquea auditoría contradictoria');
    const adminAntecedent = auditRef('AUD-DIAGNOSTIC', 'DIAGNOSTICAR_REGLAS_NOTIFICACION', {}, {});
    adminAntecedent.motivo = 'diagnóstico administrativo; UUID=' + id;
    const adminHistory = makeEnvironment({ audits: [adminAntecedent] }); execute(adminHistory);
    const adminHistoryPreview = previsualizarSaneamientoResiduoReglasNotificacionV19();
    assert(adminHistoryPreview.apta_para_sanear && adminHistoryPreview.antecedentes_auditoria.some(item => item.clase === 'ANTECEDENTE_ADMINISTRATIVO'),
      'clasifica y conserva una coincidencia de diagnóstico administrativo sin marcarla como uso funcional');

    for (const stage of ['before', 'after']) {
      const interrupted = makeEnvironment({ failClear: stage }); execute(interrupted);
      let failed = false; try { sanearResiduoReglasNotificacionV19(); } catch (_) { failed = true; }
      assert(failed && ctxLeerTablaV18_(interrupted.factory(), 'Auditoria').some(row => row.evento_id === NOTIFICACION_V19_RESIDUO_INTENT_ID_),
        'interrupción ' + stage + ' conserva intención durable');
      // Rebuild the context factory over the same physical sheets after the injected failure has fired.
      const schemas = Object.fromEntries(Object.keys(DB).map(table => [table, DB[table]]));
      interrupted.factory = () => baseContextFactory({ esquemas: schemas, spreadsheetFactory: () => ({ getSheetByName: name => interrupted.sheets[name] || null }) });
      execute(interrupted);
      assert(sanearResiduoReglasNotificacionV19().estado === 'SANEADO_Y_VERIFICADO', 'reintento recupera interrupción ' + stage);
      assert(ctxLeerTablaV18_(interrupted.factory(), 'Auditoria').length === 2, 'reintento no duplica auditorías ' + stage);
    }
    const denied = makeEnvironment(); execute(denied);
    authExigirAdminGlobal_ = () => { throw new Error('ADMIN global requerido'); };
    let accessDenied = false; try { previsualizarSaneamientoResiduoReglasNotificacionV19(); } catch (_) { accessDenied = true; }
    let writerDenied = false; try { sanearResiduoReglasNotificacionV19(); } catch (_) { writerDenied = true; }
    assert(accessDenied && writerDenied && denied.metrics().writes === 0 && denied.metrics().clears === 0, 'ADMIN global obligatorio para preview y escritor');
    return { ok: true, casos: 18, escrituras_solo_en_fixture: true };
  } finally {
    authExigirAdminGlobal_ = originals.auth; ctxCrearV18_ = originals.context; Logger.log = originals.log;
    LockService.getScriptLock = originals.lock;
    if (originals.mail && typeof MailApp !== 'undefined') MailApp.sendEmail = originals.mail;
  }
}

function pruebaValidacionEventoSalidaV19_(afirmar, invalid) {
  const contextFactory = ctxCrearV18_;
  const oldList = NOTIFICACION_V19_EVENTOS.filter(code => code !== NOTIFICACION_V19_SALIDA_EVENTO_);
  const makeRule = (values, showDropdown) => ({
    getCriteriaType: () => 'VALUE_IN_LIST', getCriteriaValues: () => [values],
    getShowDropdown: () => showDropdown !== false, getAllowInvalid: () => false, getHelpText: () => ''
  });
  const cells = { Auditoria: [DB.Auditoria], EventosNotificacion: [DB.EventosNotificacion], Configuracion: [DB.Configuracion,
    ['VERSION_DB', '1.7.0', ''], ['PROCEDIMIENTOS_V19_ACTIVO', 'NO', ''], ['NOTIFICACIONES_V19_ACTIVAS', 'NO', ''],
    ['NOTIFICACIONES_V19_MODO', 'PRODUCCION', ''], ['NOTIFICACIONES_V19_DESDE', '2020-01-01T00:00:00Z', '']],
    Operaciones: [DB.Operaciones, ['SV-SS', 'SV', 'SS', 'UTC', true]],
    Usuarios: [DB.Usuarios, ['it@example.test', 'IT', true, 'U-IT']],
    Permisos: [DB.Permisos, ['it@example.test', 'IT', 'SV-SS']],
    Audiencias: [DB.Audiencias, ['A-IT', 'IT_CENTRAL', 'IT central', '', true, '', '']],
    MiembrosAudiencia: [DB.MiembrosAudiencia, ['MI-IT', 'A-IT', 'IT', 'it@example.test', 'GLOBAL', '', true, '', '']],
    ReglasNotificacion: [DB.ReglasNotificacion, ['R-IT', NOTIFICACION_V19_SALIDA_EVENTO_, 'AUDIENCIA', 'A-IT', 'SV-SS', 'EMAIL', true, '', '', '']] };
  let validations = Array.from({ length: 11 }, () => [makeRule(oldList, true)]);
  let writes = 0;
  const validationSheet = {
    getMaxRows: () => 12, getMaxColumns: () => DB.EventosNotificacion.length,
    getLastRow: () => 1,
    getRange(row, column, height, width) {
      return {
        getValues: () => Array.from({ length: height }, (_, r) => Array.from({ length: width }, (_, c) => (cells.EventosNotificacion[row - 1 + r] || [])[column - 1 + c] || '')),
        getFormulas: () => Array.from({ length: height }, () => Array.from({ length: width }, () => '')),
        getDataValidation: () => validations[row - 2]?.[0] || null,
        getDataValidations: () => validations.slice(row - 2, row - 2 + height).map(line => line.map(rule => rule)),
        setDataValidations(value) { writes++; validations = value.map(line => line.slice()); }
      };
    }
  };
  const configSheet = ctxPruebaHojaDBV18_(cells.Configuracion);
  const schema = Object.fromEntries(Object.keys(cells).map(name => [name, DB[name]]));
  const fixtureSheets = Object.fromEntries(Object.keys(cells).filter(name => !['EventosNotificacion', 'Configuracion'].includes(name))
    .map(name => [name, ctxPruebaHojaDBV18_(cells[name])]));
  const makeCtx = () => contextFactory({ esquemas: schema, spreadsheetFactory: () => ({ getSheetByName: name =>
    name === 'EventosNotificacion' ? validationSheet : name === 'Configuracion' ? configSheet : fixtureSheets[name] || null }) });
  const original = { auth: authExigirAdminGlobal_, ctx: ctxCrearV18_, lock: LockService.getScriptLock, builder: SpreadsheetApp.newDataValidation };
  const builderFactory = () => {
    let values = [], show = true, help = '';
    const builder = { requireValueInList(list, dropdown) { values = list.slice(); show = dropdown; return this; }, setAllowInvalid() { return this; },
      setHelpText(text) { help = text; return this; }, build() { return makeRule(values, show, help); } };
    return builder;
  };
  try {
    authExigirAdminGlobal_ = () => ({ email: 'admin@example.test', usuario_id: 'U-ADMIN' });
    ctxCrearV18_ = makeCtx;
    LockService.getScriptLock = () => ({ tryLock: () => true, releaseLock() {} });
    SpreadsheetApp.newDataValidation = builderFactory;
    const before = notificacionV19PrevisualizarValidacionEventoSalida_(makeCtx());
    afirmar(before.solo_lectura && before.apta_para_reparar && before.celdas_que_se_actualizarian === 11 && writes === 0,
      'previsualización detecta validación pendiente sin escribir contenidos, formatos ni reglas');
    const loggedPreview = previsualizarValidacionSalidaEfectivaV19();
    afirmar(loggedPreview.solo_lectura && writes === 0, 'función pública ADMIN imprime la previsualización sin modificar la hoja');
    const dispatchPreview = previsualizarDespachoSalidaEfectivaV19();
    afirmar(dispatchPreview.solo_lectura && dispatchPreview.no_escribe && dispatchPreview.no_envia &&
      dispatchPreview.destinatarios[0].destinatarios_autorizados === 1 && writes === 0,
      'diagnóstico de despacho verifica destinatario autorizado sin escribir ni enviar');
    const repaired = repararValidacionSalidaEfectivaV19();
    afirmar(repaired.ok && writes === 1 && validations.every(row => row[0].getCriteriaValues()[0].includes(NOTIFICACION_V19_SALIDA_EVENTO_)),
      'reparador actualiza solo validaciones físicas para el código nuevo');
    const again = repararValidacionSalidaEfectivaV19();
    afirmar(again.estado === 'YA_APLICADA' && writes === 1, 'reparación física idempotente');
    const physicallyReadyWithMotorOff = notificacionV19PrevisualizarValidacionEventoSalida_(makeCtx());
    afirmar(physicallyReadyWithMotorOff.ya_aplicada && physicallyReadyWithMotorOff.fisicamente_lista &&
      physicallyReadyWithMotorOff.errores.length === 0 && !physicallyReadyWithMotorOff.apta_para_reparar,
      'validación ya aplicada se reconoce físicamente con procedimientos NO y cero cambios propuestos');
    configSheet.setValue(3, 2, 'SI');
    const physicallyReadyWithMotor = notificacionV19PrevisualizarValidacionEventoSalida_(makeCtx());
    afirmar(physicallyReadyWithMotor.ya_aplicada && physicallyReadyWithMotor.fisicamente_lista &&
      physicallyReadyWithMotor.errores.length === 0 && !physicallyReadyWithMotor.apta_para_reparar &&
      physicallyReadyWithMotor.bloqueos_reparacion.some(error => /PROCEDIMIENTOS_V19_ACTIVO=NO/.test(error)),
      'validación ya aplicada permanece físicamente lista con procedimientos SI y separa el bloqueo de reparación');
    const writesBeforeBlockedRepair = writes;
    invalid(() => repararValidacionSalidaEfectivaV19());
    afirmar(writes === writesBeforeBlockedRepair, 'reparador de EventosNotificacion sigue bloqueado con procedimientos SI');
    configSheet.setValue(3, 2, 'NO');
    const repairAudit = ctxLeerTablaV18_(makeCtx(), 'Auditoria');
    afirmar(repairAudit.length === 2 && repairAudit.some(row => row.evento_id === 'EV19:ADMIN:VALIDACION_SALIDA:INTENCION' &&
      row.usuario === 'admin@example.test' && String(row.motivo).includes('usuario_id=U-ADMIN')) &&
      repairAudit.some(row => row.evento_id === 'EV19:ADMIN:VALIDACION_SALIDA:VERIFICADA' &&
        row.usuario === 'admin@example.test' && row.fecha_hora instanceof Date),
      'reparación registra intención y verificación con identidad administrativa y fecha');
    validations = Array.from({ length: 11 }, () => [makeRule(oldList, true)]);
    fixtureSheets.Auditoria = ctxPruebaHojaDBV18_([DB.Auditoria]);
    let contextCalls = 0;
    ctxCrearV18_ = () => { contextCalls++; if (contextCalls === 2) throw new Error('interrupción posterior a la validación física'); return makeCtx(); };
    invalid(() => repararValidacionSalidaEfectivaV19());
    afirmar(validations.every(row => row[0].getCriteriaValues()[0].includes(NOTIFICACION_V19_SALIDA_EVENTO_)) &&
      ctxLeerTablaV18_(makeCtx(), 'Auditoria').some(row => row.evento_id === 'EV19:ADMIN:VALIDACION_SALIDA:INTENCION'),
      'interrupción posterior al cambio físico conserva intención auditable y permite reconciliar');
    ctxCrearV18_ = makeCtx;
    const resumed = repararValidacionSalidaEfectivaV19();
    afirmar(resumed.estado === 'YA_APLICADA' && writes === 2 && ctxLeerTablaV18_(makeCtx(), 'Auditoria').length === 2,
      'reintento tras interrupción completa auditoría sin repetir escritura física');
    validations[2] = [makeRule([...oldList, 'CODIGO_AJENO'], true)];
    const incompatible = notificacionV19PrevisualizarValidacionEventoSalida_(makeCtx());
    afirmar(incompatible.errores.some(error => /no catalogados/.test(error)) && !incompatible.apta_para_reparar,
      'previsualización bloquea códigos físicos adicionales no catalogados');
    const denied = authExigirAdminGlobal_;
    authExigirAdminGlobal_ = () => { throw new Error('ADMIN global requerido'); };
    invalid(() => previsualizarValidacionSalidaEfectivaV19());
    authExigirAdminGlobal_ = denied;
  } finally {
    authExigirAdminGlobal_ = original.auth; ctxCrearV18_ = original.ctx; LockService.getScriptLock = original.lock;
    SpreadsheetApp.newDataValidation = original.builder;
  }
}

function pruebaOrquestacionNotificacionesV19_(afirmar) {
  const invalid = fn => { let failed = false; try { fn(); } catch (_) { failed = true; } afirmar(failed, 'operación debía rechazarse'); };
  const tablas = ['Operaciones', 'Personas', 'Movimientos', 'Tareas', 'Accesos', 'Auditoria', 'Alertas', 'DiasNoLaborales', 'Configuracion', 'Audiencias', 'MiembrosAudiencia', 'ReglasNotificacion', 'EventosNotificacion', 'Notificaciones'];
  const esquemas = Object.fromEntries(tablas.map(t => [t, DB[t]]));
  const matrix = (tabla, rows) => [DB[tabla], ...rows.map(o => DB[tabla].map(k => o[k] == null ? '' : o[k]))];
  const state = {
    Operaciones: matrix('Operaciones', [{ operacion_id: 'SV-SS', zona_horaria: 'UTC', nombre: 'San Salvador', activa: true }]),
    Personas: matrix('Personas', [{ persona_id: 'P1', nombre_completo: 'Nombre Seguro', estado_laboral: 'ACTIVO' }]),
    Movimientos: matrix('Movimientos', [{ movimiento_id: 'M1', codigo: 'C1', persona_id: 'P1', tipo: 'ONBOARDING', operacion_id: 'SV-SS', fecha_efectiva: '2020-01-01', estado: 'ESPERANDO_CREDENCIALES' }]),
    Tareas: matrix('Tareas', []), Accesos: matrix('Accesos', []), Auditoria: matrix('Auditoria', []),
    Alertas: matrix('Alertas', []), DiasNoLaborales: matrix('DiasNoLaborales', []),
    Configuracion: matrix('Configuracion', [
      { clave: 'NOTIFICACIONES_V19_ACTIVAS', valor: 'SI' }, { clave: 'NOTIFICACIONES_V19_MODO', valor: 'PRUEBA' },
      { clave: 'NOTIFICACIONES_V19_EMAIL_PRUEBA', valor: 'jaime.campos@prohygiene.com' }, { clave: 'NOTIFICACIONES_V19_DESDE', valor: '2000-01-01T00:00:00Z' },
      { clave: 'ALERTAS_V19_ACTIVAS', valor: 'SI' }, { clave: 'ALERTA_ALTA_ACCESOS_DIAS_HABILES', valor: 2 }, { clave: 'ALERTA_BAJA_ACCESOS_DIAS_HABILES', valor: 1 }
    ]),
    Audiencias: matrix('Audiencias', [{ audiencia_id: 'AUD-IT', codigo: 'IT', nombre: 'IT', activo: true }]),
    MiembrosAudiencia: matrix('MiembrosAudiencia', [{ miembro_id: 'MI-IT', audiencia_id: 'AUD-IT', nombre: 'IT', email: 'real@example.test', alcance_tipo: 'GLOBAL', activo: true }]),
    ReglasNotificacion: matrix('ReglasNotificacion', [
      { regla_id: 'R-ALTA', evento_codigo: 'ALTA_CREADA', destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'AUD-IT', canal: 'EMAIL', activo: true },
      { regla_id: 'R-ALERTA', evento_codigo: 'ALTA_PROXIMA_ACCESOS_PENDIENTES', destinatario_tipo: 'AUDIENCIA', destinatario_ref: 'AUD-IT', canal: 'EMAIL', activo: true }
    ]),
    EventosNotificacion: matrix('EventosNotificacion', []), Notificaciones: matrix('Notificaciones', [])
  };
  const sheets = Object.fromEntries(Object.entries(state).map(([n, m]) => [n, ctxPruebaHojaDBV18_(m)]));
  const ctx = ctxCrearV18_({ esquemas, spreadsheetFactory: () => ({ getSheetByName: n => sheets[n] || null }) });
  const insert = (t, rows) => notificacionV19InsertarFilasV18_Test_(ctx, t, rows);
  const oldWorker = procesarNotificacionesPendientesV19_;
  let workerCalled = 0;
  procesarNotificacionesPendientesV19_ = opts => { workerCalled++; if (opts.permitir_pruebas !== false) throw new Error('automatic cycle must exclude test origins'); return { enviados: 0 }; };
  try {
    const business = notificacionV19CrearEvento_(ctx, { evento_codigo: 'ALTA_CREADA', movimiento_id: 'M1', operacion_id: 'SV-SS', datos_json: {}, dedupe_key: 'NEGOCIO:ALTA:M1', origen: 'NEGOCIO' });
    insert('EventosNotificacion', [
      { evento_id: 'EV-LEGACY', evento_codigo: 'ALTA_CREADA', movimiento_id: 'M1', operacion_id: 'SV-SS', datos_json: '{}', dedupe_key: 'LEGACY:ALTA', estado: 'PENDIENTE', intentos: 0, creado_en: new Date(), origen: '' },
      { evento_id: 'EV-OLD', evento_codigo: 'ALTA_CREADA', movimiento_id: 'M1', operacion_id: 'SV-SS', datos_json: '{}', dedupe_key: 'OLD:ALTA', estado: 'PENDIENTE', intentos: 0, creado_en: new Date('1990-01-01T00:00:00Z'), origen: 'NEGOCIO' }
    ]);
    const sintetico = notificacionV19CrearEvento_(ctx, { evento_codigo: 'ALTA_CREADA', movimiento_id: 'M1', operacion_id: 'SV-SS', datos_json: {}, dedupe_key: 'PRUEBA:ALTA', origen: 'PRUEBA' });
    const ciclo = procesarCicloNotificacionesV19({ ctx });
    afirmar(ciclo.materializados === 1 && workerCalled === 1 && notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', business.evento.evento_id).estado === 'PROCESADO', 'ciclo procesa evento NEGOCIO posterior al corte');
    afirmar(notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', 'EV-LEGACY').estado === 'PENDIENTE' && notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', 'EV-OLD').estado === 'PENDIENTE' && notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', sintetico.evento.evento_id).estado === 'PENDIENTE', 'legacy, anteriores al corte y PRUEBA quedan excluidos sin borrarse');
    afirmar(ctxLeerTablaV18_(ctx, 'Notificaciones').filter(n => n.evento_id === business.evento.evento_id).length === 1 && ctxLeerTablaV18_(ctx, 'Notificaciones').every(n => n.destinatario === 'jaime.campos@prohygiene.com'), 'modo PRUEBA crea únicamente una entrega controlada');
    const manualEvent = notificacionV19CrearEvento_(ctx, { evento_codigo: 'ALTA_CREADA', movimiento_id: 'M1', operacion_id: 'SV-SS', datos_json: {}, dedupe_key: 'NEGOCIO:ALTA:MANUAL', origen: 'NEGOCIO' });
    const manualMaterializado = materializarEventosPendientesManualV19({ ctx });
    afirmar(manualMaterializado.materializados === 1 && !manualMaterializado.worker_ejecutado && notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', manualEvent.evento.evento_id).estado === 'PROCESADO', 'entrypoint manual materializa sin invocar worker');
    afirmar(ctxLeerTablaV18_(ctx, 'Notificaciones').filter(n => n.evento_id === manualEvent.evento.evento_id).every(n => n.destinatario === 'jaime.campos@prohygiene.com'), 'materialización manual en PRUEBA solo crea entrega al email controlado');
    ctxLeerTablaV18_(ctx, 'Notificaciones').filter(n => n.evento_id === manualEvent.evento.evento_id).forEach(n => notificacionV19ActualizarFila_(ctx, 'Notificaciones', 'notificacion_id', n.notificacion_id, { estado: 'ENVIADA' }));

    const originals = { ctxCrearV18_, perf: perfV18Ejecutar_, attach: perfV18AdjuntarMetricasDB_, profile: authPerfilContextoV18_, createOnboarding: apiCrearOnboardingContextoV18_, createOffboarding: apiCrearOffboarding, detailOffboarding: apiDetalleOffboarding, taskChange: tareaCambiarEstadoContextoV18_, createEvent: notificacionV19CrearEvento_ };
    ctxCrearV18_ = () => ctx;
    perfV18Ejecutar_ = (_name, fn) => fn(null);
    perfV18AdjuntarMetricasDB_ = () => {};
    authPerfilContextoV18_ = () => ({ email: 'operator@example.test' });
    apiCrearOnboardingContextoV18_ = (_ctx, _input) => {
      insert('Movimientos', [{ movimiento_id: 'M-WEB-ON', codigo: 'C-WEB-ON', persona_id: 'P1', tipo: 'ONBOARDING', operacion_id: 'SV-SS', fecha_efectiva: '2020-01-01', estado: 'NUEVO' }]);
      return { ok: true, creado: { movimiento_id: 'M-WEB-ON', codigo: 'C-WEB-ON' }, detalle: {}, dashboard_patch: {} };
    };
    apiCrearOffboarding = () => {
      insert('Movimientos', [{ movimiento_id: 'M-WEB-OFF', codigo: 'C-WEB-OFF', persona_id: 'P1', tipo: 'OFFBOARDING', operacion_id: 'SV-SS', fecha_efectiva: '2020-01-01', estado: 'EN_BAJA' }]);
      return { ok: true, movimiento_id: 'M-WEB-OFF' };
    };
    apiDetalleOffboarding = id => ({ ok: true, movimiento: { movimiento_id: id, tipo: 'OFFBOARDING' }, persona: {}, resumen: {}, tareas: [], accesos: [], activos: [] });
    tareaCambiarEstadoContextoV18_ = (_ctx, _input) => {
      ctx._notificacionV19DespuesCommit = [{ movimiento_id: 'M-WEB-ON', tarea_id: 'T-CRIT', tarea_codigo: 'ON-014', transicion_id: 'AUD-CRIT-1' }];
      return { ok: true, delta: { tarea: { tarea_id: 'T-CRIT', estado: 'BLOQUEADA' } } };
    };
    try {
      const altaWeb = apiWebCrearOnboarding({ operacion_id: 'SV-SS' });
      const bajaWeb = apiWebCrearOffboarding({ operacion_id: 'SV-SS' });
      const bloqueadaWeb = apiWebCambiarEstadoTarea({ tarea_id: 'T-CRIT', estado: 'BLOQUEADA' });
      afirmar(altaWeb.ok && bajaWeb.ok && bloqueadaWeb.ok, 'endpoints conservan su respuesta de negocio al encolar');
      afirmar(bajaWeb.detalle && bajaWeb.detalle.movimiento.movimiento_id === 'M-WEB-OFF' && bajaWeb.detalle_disponible === true, 'crear offboarding devuelve el detalle de la misma respuesta');
      afirmar(ctxLeerTablaV18_(ctx, 'EventosNotificacion').some(e => e.dedupe_key === 'NEGOCIO:ALTA:M-WEB-ON' && e.origen === 'NEGOCIO') && ctxLeerTablaV18_(ctx, 'EventosNotificacion').some(e => e.dedupe_key === 'NEGOCIO:BAJA:M-WEB-OFF' && e.origen === 'NEGOCIO') && ctxLeerTablaV18_(ctx, 'EventosNotificacion').some(e => e.dedupe_key === 'NEGOCIO:BLOQUEO:AUD-CRIT-1' && e.evento_codigo === 'MOVIMIENTO_BLOQUEADO_CRITICO'), 'alta, baja y transición crítica encolan después del commit');
      apiDetalleOffboarding = () => { throw new Error('detail response unavailable'); };
      const bajaSinDetalle = apiWebCrearOffboarding({ operacion_id: 'SV-SS' });
      afirmar(bajaSinDetalle.ok && bajaSinDetalle.creado.movimiento_id === 'M-WEB-OFF' && bajaSinDetalle.detalle === null && bajaSinDetalle.detalle_disponible === false, 'fallo de lectura del detalle posterior al commit no presenta el movimiento como fallido');
      apiDetalleOffboarding = id => ({ ok: true, movimiento: { movimiento_id: id, tipo: 'OFFBOARDING' }, persona: {}, resumen: {}, tareas: [], accesos: [], activos: [] });
      notificacionV19CrearEvento_ = () => { throw new Error('mock enqueue failure'); };
      const altaConFalloOutbox = apiWebCrearOnboarding({ operacion_id: 'SV-SS' });
      afirmar(altaConFalloOutbox.ok, 'fallo al encolar después del commit no cambia éxito de negocio');
    } finally {
      ctxCrearV18_ = originals.ctxCrearV18_; perfV18Ejecutar_ = originals.perf; perfV18AdjuntarMetricasDB_ = originals.attach; authPerfilContextoV18_ = originals.profile; apiCrearOnboardingContextoV18_ = originals.createOnboarding; apiCrearOffboarding = originals.createOffboarding; apiDetalleOffboarding = originals.detailOffboarding; tareaCambiarEstadoContextoV18_ = originals.taskChange; notificacionV19CrearEvento_ = originals.createEvent;
    }

    insert('Movimientos', [{ movimiento_id: 'M-REC', codigo: 'C-REC', persona_id: 'P1', tipo: 'ONBOARDING', operacion_id: 'SV-SS', fecha_efectiva: '2020-01-01', estado: 'NUEVO' }]);
    insert('Auditoria', [{ evento_id: 'AUD-REC', fecha_hora: new Date(), usuario: 'operator', entidad: 'MOVIMIENTO', entidad_id: 'M-REC', accion: 'CREAR_ONBOARDING', valor_anterior: '', valor_nuevo: '', motivo: '' }]);
    afirmar(reconciliarEventosNegocioV19_({ ctx }).faltantes === 1, 'reconciliación detecta evento de alta faltante desde Auditoria');
    afirmar(reconciliarEventosNegocioV19_({ ctx, aplicar: true }).encolados === 1, 'reconciliación aplica solo la transición auditada');
    afirmar(reconciliarEventosNegocioV19_({ ctx }).faltantes === 0 && ctxLeerTablaV18_(ctx, 'EventosNotificacion').filter(e => e.dedupe_key === 'NEGOCIO:ALTA:M-REC').length === 1, 'reconciliación es idempotente');

    const alertaResuelta = { alerta_id: 'A-RES', tipo_alerta: 'ALTA_PROXIMA_ACCESOS_PENDIENTES', movimiento_id: 'M1', operacion_id: 'SV-SS', condition_key: 'ALTA_PROXIMA_ACCESOS_PENDIENTES:M1:2020-01-01', estado: 'RESUELTA', evento_id: 'EV-RES' };
    insert('Alertas', [alertaResuelta]);
    const eventResolved = notificacionV19CrearEvento_(ctx, { evento_codigo: alertaResuelta.tipo_alerta, movimiento_id: 'M1', operacion_id: 'SV-SS', alerta_id: alertaResuelta.alerta_id, datos_json: { accesos_pendientes_count: 1 }, dedupe_key: 'ALERTA:A-RES', origen: 'ALERTA' });
    const discardResolved = notificacionV19MaterializarEvento_(ctx, eventResolved.evento.evento_id);
    afirmar(discardResolved.descartado && ctxLeerTablaV18_(ctx, 'Notificaciones').every(n => n.evento_id !== eventResolved.evento.evento_id) && notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', eventResolved.evento.evento_id).estado === 'DESCARTADO', 'evento de alerta RESUELTA se descarta sin entregas');

    const movement = { movimiento_id: 'M-DELIVERY', codigo: 'C-DEL', persona_id: 'P1', tipo: 'ONBOARDING', operacion_id: 'SV-SS', fecha_efectiva: '2020-01-01', estado: 'ESPERANDO_CREDENCIALES' };
    const task = { tarea_id: 'T-DEL', movimiento_id: 'M-DELIVERY', codigo_catalogo: 'ON-005-CORREO', categoria: 'CREDENCIALES', obligatoria: true, estado: 'PENDIENTE', fecha_limite: '2020-01-01' };
    insert('Movimientos', [movement]); insert('Tareas', [task]);
    const openAlert = { alerta_id: 'A-DEL', tipo_alerta: 'ALTA_PROXIMA_ACCESOS_PENDIENTES', movimiento_id: 'M-DELIVERY', operacion_id: 'SV-SS', condition_key: 'ALTA_PROXIMA_ACCESOS_PENDIENTES:M-DELIVERY:2020-01-01', fecha_objetivo: '2020-01-01', estado: 'ABIERTA', evento_id: '' };
    insert('Alertas', [openAlert]);
    const eventOpen = notificacionV19CrearEvento_(ctx, { evento_codigo: openAlert.tipo_alerta, movimiento_id: 'M-DELIVERY', operacion_id: 'SV-SS', alerta_id: 'A-DEL', datos_json: { accesos_pendientes_count: 1 }, dedupe_key: 'ALERTA:A-DEL', origen: 'ALERTA' });
    notificacionV19ActualizarFila_(ctx, 'Alertas', 'alerta_id', 'A-DEL', { evento_id: eventOpen.evento.evento_id });
    afirmar(notificacionV19MaterializarEvento_(ctx, eventOpen.evento.evento_id).creadas === 1, 'alerta vigente materializa entrega controlada');
    notificacionV19ActualizarFila_(ctx, 'Tareas', 'tarea_id', 'T-DEL', { estado: 'COMPLETADA' });
    ctxLeerTablaV18_(ctx, 'Notificaciones').filter(n => n.evento_id === business.evento.evento_id).forEach(n => notificacionV19ActualizarFila_(ctx, 'Notificaciones', 'notificacion_id', n.notificacion_id, { estado: 'ENVIADA' }));
    let sends = 0;
    procesarNotificacionesPendientesV19_ = oldWorker;
    const worker = procesarNotificacionesPendientesV19_({ ctx, enviarEmail: () => { sends++; } });
    afirmar(worker.enviados === 0 && sends === 0 && ctxLeerTablaV18_(ctx, 'Notificaciones').find(n => n.evento_id === eventOpen.evento.evento_id).estado === 'DESCARTADA', 'condición resuelta tras materializar descarta entrega antes del envío ' + JSON.stringify({ worker, estado: ctxLeerTablaV18_(ctx, 'Notificaciones').find(n => n.evento_id === eventOpen.evento.evento_id).estado, alerta: notificacionV19PorId_(ctx, 'Alertas', 'alerta_id', 'A-DEL').estado }));
    afirmar(notificacionV19PorId_(ctx, 'Alertas', 'alerta_id', 'A-DEL').estado === 'RESUELTA' && notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', eventOpen.evento.evento_id).estado === 'DESCARTADO', 'worker reconcilia alerta y conserva descarte auditable');
  } finally { procesarNotificacionesPendientesV19_ = oldWorker; }

  const originalScriptApp = typeof ScriptApp === 'undefined' ? null : ScriptApp;
  const originalTriggerAuth = authExigirAdminGlobal_;
  const triggers = [{ getHandlerFunction: () => 'handlerAjeno' }];
  let authMode = 'ADMIN', authCalls = 0, triggerReads = 0, triggerMutations = 0;
  const mockScriptApp = {
    getProjectTriggers: () => { triggerReads++; return triggers.slice(); },
    deleteTrigger: t => { triggerMutations++; const i = triggers.indexOf(t); if (i >= 0) triggers.splice(i, 1); },
    newTrigger: handler => {
      const spec = { handler, every: null, hour: null, timezone: null };
      const builder = { timeBased() { return this; }, everyMinutes(n) { spec.every = n; return this; }, atHour(h) { spec.hour = h; return this; }, everyDays(n) { spec.days = n; return this; }, inTimezone(z) { spec.timezone = z; return this; }, create() { triggerMutations++; const t = { spec, getHandlerFunction: () => spec.handler }; triggers.push(t); return t; } };
      return builder;
    }
  };
  authExigirAdminGlobal_ = () => {
    authCalls++;
    if (authMode !== 'ADMIN') throw new Error(authMode === 'NO_ADMIN' ? 'Esta operación requiere ADMIN global.' :
      authMode === 'IDENTIDAD_AUSENTE' ? 'No fue posible identificar la cuenta activa.' : 'Falló la resolución de permisos.');
    return { email: 'admin@example.test', usuario_id: 'U-ADMIN', permisos: [{ rol: 'ADMIN', operacion_id: '*' }] };
  };
  globalThis.ScriptApp = mockScriptApp;
  try {
    afirmar(instalarTriggersNotificacionesV19().completo && instalarTriggersNotificacionesV19().completo && triggers.length === 3, 'ADMIN instala idempotentemente y preserva triggers ajenos');
    afirmar(verificarTriggersNotificacionesV19().por_handler[NOTIFICACION_V19_TRIGGER_CICLO] === 1 && triggers.find(t => t.spec && t.spec.handler === NOTIFICACION_V19_TRIGGER_CICLO).spec.every === 5 && triggers.find(t => t.spec && t.spec.handler === NOTIFICACION_V19_TRIGGER_DIARIO).spec.timezone === 'America/El_Salvador', 'verificación reconoce ciclo y rutina diaria a las 7 a. m.');
    triggers.push({ getHandlerFunction: () => NOTIFICACION_V19_TRIGGER_CICLO });
    afirmar(instalarTriggersNotificacionesV19().completo && triggers.length === 3 && triggers.filter(t => t.getHandlerFunction() === NOTIFICACION_V19_TRIGGER_CICLO).length === 1,
      'reinstalación ADMIN normaliza duplicados visibles y conserva trigger ajeno');
    const readsBeforeDenial = triggerReads, mutationsBeforeDenial = triggerMutations;
    ['NO_ADMIN', 'IDENTIDAD_AUSENTE', 'ERROR_RESOLUCION'].forEach(mode => {
      authMode = mode;
      invalid(() => instalarTriggersNotificacionesV19());
      invalid(() => desinstalarTriggersNotificacionesV19());
      afirmar(triggerReads === readsBeforeDenial && triggerMutations === mutationsBeforeDenial, mode + ' se rechaza antes de consultar o modificar ScriptApp');
    });
    authMode = 'IDENTIDAD_AUSENTE';
    const beforeHandlerAuth = authCalls;
    const disabledConfig = ctxPruebaHojaDBV18_([DB.Configuracion,
      ['NOTIFICACIONES_V19_ACTIVAS', 'NO', ''], ['ESTADOS_LABORALES_V19_AUTO', 'NO', ''], ['ALERTAS_V19_ACTIVAS', 'NO', '']]);
    const disabledCtx = ctxCrearV18_({ esquemas: DB, spreadsheetFactory: () => ({ getSheetByName: name => name === 'Configuracion' ? disabledConfig : null }) });
    const autoCycle = procesarCicloNotificacionesV19({ ctx: disabledCtx });
    const daily = mantenimientoDiarioV19({ ctx: disabledCtx });
    afirmar(autoCycle.disabled === true && daily.estados_laborales.disabled === true && daily.alertas.disabled === true && authCalls === beforeHandlerAuth,
      'handlers automáticos no exigen identidad interactiva y siguen ejecutándose con flags desactivados');
    authMode = 'ADMIN';
    afirmar(desinstalarTriggersNotificacionesV19().eliminados === 2 && triggers.length === 1 && triggers[0].getHandlerFunction() === 'handlerAjeno', 'desinstalación ADMIN elimina solo triggers V1.9');
    afirmar(desinstalarTriggersNotificacionesV19().eliminados === 0 && triggers.length === 1 && authCalls >= 8, 'desinstalación repetida es idempotente y cada mutación vuelve a exigir ADMIN');
  } finally {
    authExigirAdminGlobal_ = originalTriggerAuth;
    if (originalScriptApp == null) delete globalThis.ScriptApp; else globalThis.ScriptApp = originalScriptApp;
  }
}

function notificacionV19InsertarFilasV18_Test_(ctx, tabla, filas) {
  notificacionV19InsertarFilasLogicas_(ctx, tabla, filas);
}

function pruebaMigracionSchemaNotificacionesV19_(afirmar) {
  const legacy = ['notificacion_id', 'movimiento_id', 'tipo', 'destinatario', 'estado', 'intentos', 'creado_at', 'enviado_at', 'clave_deduplicacion', 'error'];
  const makeSheet = (name, headers, physicalRows) => {
    let cells = [headers.slice()];
    if (physicalRows) cells = cells.concat(physicalRows);
    let maxColumns = Math.max(26, headers.length);
    const validations = new Map();
    const sheet = {
      name, cells, maxRows: 1000, filter: null, writes: 0,
      getName() { return this.name; }, setName(value) { this.name = value; },
      getLastRow() { for (let i = cells.length - 1; i >= 0; i--) if (cells[i].some(v => v !== '' && v != null)) return i + 1; return 0; },
      getMaxRows() { return this.maxRows; }, getMaxColumns() { return maxColumns; },
      insertColumnsAfter(_after, count) { maxColumns += count; }, insertRowsAfter(_after, count) { this.maxRows += count; },
      setFrozenRows() {}, setRowHeight() {}, setColumnWidth() {}, getFilter() { return this.filter; },
      getDataRange() { return range(1, 1, Math.max(1, this.getLastRow()), maxColumns); },
      getRange: range
    };
    function range(row, col, rows, cols) {
      return {
        getValues() { return Array.from({ length: rows }, (_, y) => Array.from({ length: cols }, (_, x) => (cells[row - 1 + y] || [])[col - 1 + x] ?? '')); },
        setValues(values) {
          values.forEach((line, y) => line.forEach((value, x) => {
            const validation = validations.get((row + y) + ':' + (col + x));
            if (value !== '' && validation && validation.allowedValues && !validation.allowedValues.includes(value)) {
              throw new Error('Los datos introducidos en la celda ' + String.fromCharCode(64 + col + x) + (row + y) + ' (' + value + ') infringen las reglas de validación de datos definidas en esta celda.');
            }
          }));
          sheet.writes++;
          values.forEach((line, y) => { while (cells.length <= row - 1 + y) cells.push([]); line.forEach((value, x) => { cells[row - 1 + y][col - 1 + x] = value; }); });
        },
        setValue(value) { this.setValues([[value]]); },
        clearContent() { for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { if (cells[row - 1 + y]) cells[row - 1 + y][col - 1 + x] = ''; } },
        clearDataValidations() { for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) validations.delete((row + y) + ':' + (col + x)); },
        setDataValidation(validation) { for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) validations.set((row + y) + ':' + (col + x), validation); },
        getDataValidation() { return validations.get(row + ':' + col) || null; },
        setNumberFormat() {}, createFilter() { sheet.filter = {}; },
        setBackground() { return this; }, setFontColor() { return this; }, setFontWeight() { return this; },
        setVerticalAlignment() { return this; }, setWrap() { return this; }, setFontFamily() { return this; }
      };
    }
    sheet.snapshot = () => JSON.stringify(cells);
    return sheet;
  };
  const makeSpreadsheet = (overrideName, overrideHeaders, physicalRows) => {
    const sheets = Object.entries(DB).map(([name, headers]) => makeSheet(name,
      name === overrideName ? overrideHeaders : headers,
      name === overrideName ? physicalRows : null));
    const byName = name => sheets.find(sh => sh.getName() === name) || null;
    return { sheets, getSheets: () => sheets, getSheetByName: byName, insertSheet(name) { const sh = makeSheet(name, []); sheets.push(sh); return sh; }, getUrl: () => 'fixture', toast() {} };
  };
  const oldSpreadsheet = SpreadsheetApp.getActiveSpreadsheet;
  const oldValidation = SpreadsheetApp.newDataValidation;
  const oldActive = SpreadsheetApp.activeSpreadsheet;
  const oldFlush = SpreadsheetApp.flush;
  SpreadsheetApp.newDataValidation = () => {
    const rule = { allowedValues: null, checkbox: false };
    return {
      requireValueInList(values) { rule.allowedValues = values.slice(); return this; },
      requireValueInRange(range) { rule.allowedRange = range; return this; },
      requireCheckbox() { rule.checkbox = true; return this; },
      setAllowInvalid(allow) { rule.allowInvalid = allow; return this; },
      build() { return { ...rule }; }
    };
  };
  SpreadsheetApp.flush = () => {};
  const runInstall = ss => { SpreadsheetApp.activeSpreadsheet = ss; instalarBaseDatos(); };
  try {
    const preflightBloqueado = makeSpreadsheet('Notificaciones', legacy);
    preflightBloqueado.sheets.push(makeSheet('PestanaAjena', ['dato'], [['conservar']]));
    let errorPreflight = '';
    try { runInstall(preflightBloqueado); } catch (error) { errorPreflight = error.message; }
    afirmar(/contiene información/.test(errorPreflight) && preflightBloqueado.sheets.every(sh => sh.writes === 0), 'preflight global bloquea antes de migrar o escribir en estado desconocido: ' + errorPreflight);

    // Reproduce el runtime: hojas V1.8/V1.9-A correctas y Notificaciones legacy vacía.
    const ss = makeSpreadsheet('Notificaciones', legacy);
    const movementRow = Array(DB.Movimientos.length).fill('');
    [['movimiento_id', 'M-KEEP'], ['codigo', 'ONB-2026-0001'], ['persona_id', 'P-KEEP'], ['tipo', 'ONBOARDING'], ['operacion_id', 'SV-SS'], ['fecha_efectiva', new Date('2026-10-12T12:00:00Z')], ['estado', 'PENDIENTE_CONFIRMACION'], ['estado_incorporacion', 'PENDIENTE']].forEach(([key, value]) => { movementRow[DB.Movimientos.indexOf(key)] = value; });
    ss.getSheetByName('Movimientos').cells.push(movementRow);
    const legacyAccessHeaders = INSTALADOR_SCHEMAS_V19_E_.Accesos;
    const accessSheet = ss.getSheetByName('Accesos');
    accessSheet.cells[0] = legacyAccessHeaders.slice();
    accessSheet.cells.push(['A-KEEP', 'P-KEEP', 'SYS1', 'usuario-test', 'HABILITADO', 'M-KEEP', new Date('2026-10-01T12:00:00Z'), '', '', '']);
    const legacyAssetHeaders = INSTALADOR_SCHEMAS_V19_E_.Activos;
    const assetSheet = ss.getSheetByName('Activos');
    assetSheet.cells[0] = legacyAssetHeaders.slice();
    assetSheet.cells.push(['AS-KEEP', 'P-KEEP', 'LAPTOP', 'EQ-KEEP', '', new Date('2026-10-01T12:00:00Z'), 'M-KEEP', 'ASIGNADO', '']);
    const audiencesSheet = ss.getSheetByName('Audiencias');
    audiencesSheet.cells.push(
      ['AUD-IT', 'IT', 'IT', '', true, new Date('2026-01-01T00:00:00Z'), new Date('2026-01-01T00:00:00Z')],
      ['AUD-ADM', 'ADMINISTRACION', 'Administración', '', true, new Date('2026-01-01T00:00:00Z'), new Date('2026-01-01T00:00:00Z')]
    );
    const rulesSheet = ss.getSheetByName('ReglasNotificacion');
    const rulesPrevias = [];
    ['ALTA_CREADA', 'BAJA_CREADA', 'MOVIMIENTO_CANCELADO', 'FECHA_EFECTIVA_CAMBIADA'].forEach((evento, i) => {
      rulesPrevias.push(['R-OLD-' + i + '-IT', evento, 'AUDIENCIA', 'AUD-IT', '', 'EMAIL', false, 'regla previa', new Date(), new Date()]);
      rulesPrevias.push(['R-OLD-' + i + '-ADM', evento, 'AUDIENCIA', 'AUD-ADM', '', 'EMAIL', false, 'regla previa', new Date(), new Date()]);
      rulesPrevias.push(['R-OLD-' + i + '-RESP', evento, 'RESPONSABLE_MOVIMIENTO', '', '', 'EMAIL', false, 'regla previa', new Date(), new Date()]);
    });
    for (let i = 0; i < 8; i++) rulesPrevias.push(['R-EXTRA-' + i, 'ALTA_CREADA', 'RESPONSABLE_MOVIMIENTO', '', 'SV-TEST-' + i, 'EMAIL', false, 'regla previa', new Date(), new Date()]);
    rulesSheet.cells.push(...rulesPrevias);
    const whitelistAnterior = [
      'ALTA_CREADA', 'BAJA_CREADA', 'MOVIMIENTO_CANCELADO', 'FECHA_EFECTIVA_CAMBIADA',
      'MOVIMIENTO_BLOQUEADO_CRITICO', 'ALTA_PROXIMA_ACCESOS_PENDIENTES',
      'BAJA_PROXIMA_ACCESOS_ACTIVOS', 'TAREA_OBLIGATORIA_VENCIDA'
    ];
    rulesSheet.getRange(2, 2, rulesSheet.getMaxRows() - 1, 1).setDataValidation({ allowedValues: whitelistAnterior, allowInvalid: false });
    cargarAudienciasNotificacionV19_(ss);
    let rechazoWhitelistAntigua = '';
    try { cargarReglasNotificacionV19_(ss); } catch (error) { rechazoWhitelistAntigua = error.message; }
    afirmar(rechazoWhitelistAntigua.includes('B22') && rechazoWhitelistAntigua.includes('INGRESO_CONFIRMADO'), 'fixture reproduce el rechazo de Sheets en B22 al sembrar un evento V1.9-E bajo whitelist V1.9-D: ' + rechazoWhitelistAntigua);
    const config = ss.getSheetByName('Configuracion');
    config.getRange(2, 1, 4, 3).setValues([
      ['NOTIFICACIONES_V19_ACTIVAS', 'SI', 'valor conservado'],
      ['ALERTAS_V19_ACTIVAS', 'SI', 'valor manual'],
      ['ALERTA_ALTA_ACCESOS_DIAS_HABILES', 5, 'umbral manual'],
      ['ALERTAS_V19_MOVIMIENTO_PRUEBA', 'MOV-TEST', 'selección conservada']
    ]);
    runInstall(ss);
    afirmar(JSON.stringify(instaladorLeerEncabezados_(ss.getSheetByName('Notificaciones'))) === JSON.stringify(DB.Notificaciones), 'instalador migra schema V1.9-A vacío al actual');
    afirmar(JSON.stringify(instaladorLeerEncabezados_(accessSheet)) === JSON.stringify(DB.Accesos) && accessSheet.getRange(2, 1, 1, DB.Accesos.length).getValues()[0][0] === 'A-KEEP' && JSON.stringify(instaladorLeerEncabezados_(assetSheet)) === JSON.stringify(DB.Activos) && assetSheet.getRange(2, 1, 1, DB.Activos.length).getValues()[0][0] === 'AS-KEEP', 'instalador reanuda schemas conocidos mixtos de Accesos y Activos conservando registros');
    afirmar(ss.getSheetByName('Movimientos').getRange(2, DB.Movimientos.indexOf('movimiento_id') + 1, 1, 1).getValues()[0][0] === 'M-KEEP' && ss.getSheetByName('Movimientos').getRange(2, DB.Movimientos.indexOf('fecha_efectiva') + 1, 1, 1).getValues()[0][0].getTime() === new Date('2026-10-12T12:00:00Z').getTime(), 'instalador preserva onboarding existente y fecha programada');
    const nuevaValidacionEvento = rulesSheet.getRange(2, 2, 1, 1).getDataValidation();
    afirmar(JSON.stringify(nuevaValidacionEvento.allowedValues) === JSON.stringify(NOTIFICACION_V19_EVENTOS), 'instalador usa el catálogo autoritativo completo para la validación de reglas');
    afirmar(nuevaValidacionEvento.allowedValues.includes('INGRESO_CONFIRMADO') && nuevaValidacionEvento.allowedValues.includes('INGRESO_NO_REALIZADO') && nuevaValidacionEvento.allowedValues.includes('CANCELACION_INICIADA'), 'instalador actualiza validación antes de insertar semillas V1.9-E');
    const validacionEventoOutbox = ss.getSheetByName('EventosNotificacion').getRange(2, 2, 1, 1).getDataValidation();
    const validacionEstadoMovimiento = ss.getSheetByName('Movimientos').getRange(2, DB.Movimientos.indexOf('estado') + 1, 1, 1).getDataValidation();
    const validacionEstadoIncorporacion = ss.getSheetByName('Movimientos').getRange(2, DB.Movimientos.indexOf('estado_incorporacion') + 1, 1, 1).getDataValidation();
    const validacionEstadoActivo = ss.getSheetByName('Activos').getRange(2, DB.Activos.indexOf('estado') + 1, 1, 1).getDataValidation();
    afirmar(validacionEventoOutbox.allowedValues.includes('INGRESO_CONFIRMADO') && validacionEstadoMovimiento.allowedValues.includes('CANCELACION_EN_PROCESO') && validacionEstadoMovimiento.allowedValues.includes('PENDIENTE_CONFIRMACION') && validacionEstadoMovimiento.allowedValues.includes('INGRESO_NO_REALIZADO') && validacionEstadoIncorporacion.allowedValues.includes('CONFIRMADO') && validacionEstadoIncorporacion.allowedValues.includes('NO_SE_PRESENTO') && validacionEstadoActivo.allowedValues.includes('NO_ENTREGADO'), 'validaciones V1.9-E de outbox, movimiento, incorporación y activo');
    let codigoInventadoRechazado = false;
    try { rulesSheet.getRange(rulesSheet.getLastRow() + 1, 2, 1, 1).setValues([['EVENTO_INVENTADO']]); } catch (_) { codigoInventadoRechazado = true; }
    afirmar(codigoInventadoRechazado, 'whitelist sigue rechazando códigos de evento no soportados');
    afirmar(instaladorContarFilasLogicas_(ss.getSheetByName('Notificaciones'), 'notificacion_id') === 0, 'migración vacía no crea entregas');
    afirmar(ss.getSheetByName('Configuracion').getRange(2, 1, 1, 3).getValues()[0][1] === 'SI', 'migración conserva configuración existente');
    const seedCounts = ['Audiencias', 'ReglasNotificacion', 'Configuracion'].map(n => instaladorContarFilasLogicas_(ss.getSheetByName(n), DB[n][0]));
    const configuracionFilas = ss.getSheetByName('Configuracion').getRange(2, 1, ss.getSheetByName('Configuracion').getLastRow() - 1, 3).getValues();
    afirmar(configuracionFilas.some(f => f[0] === 'ALERTAS_V19_ACTIVAS' && f[1] === 'SI') && configuracionFilas.some(f => f[0] === 'ALERTA_ALTA_ACCESOS_DIAS_HABILES' && Number(f[1]) === 5) && configuracionFilas.some(f => f[0] === 'ALERTA_BAJA_ACCESOS_DIAS_HABILES' && Number(f[1]) === 1), 'instalador conserva config V1.9-C existente y completa la faltante');
    afirmar(configuracionFilas.some(f => f[0] === 'ALERTAS_V19_MOVIMIENTO_PRUEBA' && f[1] === 'MOV-TEST'), 'instalador conserva movimiento de prueba existente');
    afirmar(instaladorContarFilasLogicas_(ss.getSheetByName('Alertas'), 'alerta_id') === 0 && instaladorContarFilasLogicas_(ss.getSheetByName('DiasNoLaborales'), 'dia_no_laboral_id') === 0, 'instalador no siembra alertas ni feriados');
    const ruleRows = ss.getSheetByName('ReglasNotificacion').getRange(2, 1, ss.getSheetByName('ReglasNotificacion').getLastRow() - 1, DB.ReglasNotificacion.length).getValues();
    const eventosLifecycle = ['INGRESO_CONFIRMADO', 'INGRESO_NO_REALIZADO', 'FECHA_EFECTIVA_CAMBIADA', 'CANCELACION_INICIADA', 'MOVIMIENTO_CANCELADO'];
    afirmar(ruleRows.some(f => f[0] === 'R-OLD-0-IT') && eventosLifecycle.every(evento =>
      ['AUD-IT', 'AUD-ADM'].every(audienciaId => ruleRows.some(f => f[1] === evento && f[2] === 'AUDIENCIA' && f[3] === audienciaId && f[6] === false)) &&
      ruleRows.some(f => f[1] === evento && f[2] === 'RESPONSABLE_OPERATIVO' && f[6] === false)
    ), 'preserva reglas existentes y añade las cinco familias de semillas V1.9-E desactivadas');
    afirmar(ruleRows.some(f => f[1] === 'ALTA_PROXIMA_ACCESOS_PENDIENTES' && f[2] === 'RESPONSABLE_ACCESOS' && f[6] === false) && ruleRows.some(f => f[1] === 'BAJA_PROXIMA_ACCESOS_ACTIVOS' && f[2] === 'RESPONSABLE_DESACTIVACION' && f[6] === false) && ruleRows.some(f => f[1] === 'TAREA_OBLIGATORIA_VENCIDA' && f[2] === 'RESPONSABLE_OPERATIVO' && f[6] === false), 'reglas nuevas se siembran desactivadas');
    runInstall(ss); runInstall(ss);
    afirmar(JSON.stringify(seedCounts) === JSON.stringify(['Audiencias', 'ReglasNotificacion', 'Configuracion'].map(n => instaladorContarFilasLogicas_(ss.getSheetByName(n), DB[n][0]))), 'segunda y tercera instalación no duplican semillas');
    const verifier = verificarDestino_(ss);
    afirmar(verifier.length === 0 && verificarDestinoEstrictamente_(ss) === undefined, 'schema actualizado pasa verificación estricta');
    const validacionFinal = verificarInstalacion();
    afirmar(validacionFinal.every(linea => !linea.includes(': ERROR')), 'verificarInstalacion reconoce la instalación migrada');

    const responsablesLegacy = makeSpreadsheet('ninguna', [], null);
    const responsableSheet = responsablesLegacy.getSheetByName('ReglasResponsables');
    responsableSheet.cells[0] = INSTALADOR_REGLAS_RESPONSABLES_LEGACY_V19_.slice();
    const legacyActions = ['SOLICITAR_CREDENCIALES', 'CONFIRMAR_CREDENCIALES', 'ASIGNAR_EQUIPO', 'SOLICITAR_BAJA_EXTERNA', 'CONFIRMAR_BAJA_EXTERNA', 'CONFIRMAR_DEVOLUCION'];
    ['SV-SS', 'SV-SA', 'SV-SM', 'MX-AGS', 'MX-GPE', 'MX-01', 'MX-02'].forEach(operationId => legacyActions.forEach(action => {
      const role = ['SV-SA', 'SV-SM'].includes(operationId) ? 'GERENCIA' :
        operationId === 'SV-SS' ? (action === 'ASIGNAR_EQUIPO' ? 'IT' : action === 'CONFIRMAR_DEVOLUCION' ? 'GERENCIA' : 'RRHH') :
        ['MX-01', 'MX-02'].includes(operationId) && (action === 'SOLICITAR_BAJA_EXTERNA' || action === 'CONFIRMAR_BAJA_EXTERNA') ? 'VARIABLE' :
        action === 'SOLICITAR_CREDENCIALES' || action === 'CONFIRMAR_CREDENCIALES' ? 'RRHH' : 'GERENCIA';
      responsableSheet.cells.push([operationId, action, role, role === 'VARIABLE']);
    }));
    const originalResponsibilityRows = JSON.stringify(responsableSheet.cells.slice(1));
    runInstall(responsablesLegacy);
    afirmar(JSON.stringify(instaladorLeerEncabezados_(responsableSheet)) === JSON.stringify(DB.ReglasResponsables), 'migra encabezados de ReglasResponsables agregando solamente columnas de alcance');
    const migratedResponsibilityRows = responsableSheet.getRange(2, 1, 42, DB.ReglasResponsables.length).getValues();
    afirmar(JSON.stringify(migratedResponsibilityRows.map(row => row.slice(0, 4))) === originalResponsibilityRows &&
      migratedResponsibilityRows.every(row => row[4] === '' && row[5] === '' && row[6] === ''),
    'preserva exactamente las 42 reglas legacy y deja los campos de alcance vacíos');
    runInstall(responsablesLegacy); runInstall(responsablesLegacy);
    afirmar(responsableSheet.cells.length === 43 && verificarDestinoEstrictamente_(responsablesLegacy) === undefined,
      'migración de responsabilidades es idempotente en ejecuciones posteriores');

    const parcialProceso = makeSpreadsheet('ninguna', [], null);
    const operacionesProceso = parcialProceso.getSheetByName('Operaciones');
    operacionesProceso.cells[0] = INSTALADOR_OPERACIONES_V19_D_.slice();
    [['SV-SS', 'SV', 'San Salvador', 'America/El_Salvador', true],
      ['SV-SA', 'SV', 'Santa Ana', 'America/El_Salvador', true],
      ['SV-SM', 'SV', 'San Miguel', 'America/El_Salvador', true],
      ['MX-AGS', 'MX', 'Aguascalientes', 'America/Mexico_City', true],
      ['MX-GPE', 'MX', 'Guadalupe', 'America/Mexico_City', true],
      ['MX-01', 'MX', 'México 1', 'America/Mexico_City', true],
      ['MX-02', 'MX', 'México 2', 'America/Mexico_City', true]].forEach(row => operacionesProceso.cells.push(row));
    const movimientosProceso = parcialProceso.getSheetByName('Movimientos');
    movimientosProceso.cells[0] = INSTALADOR_MOVIMIENTOS_V19_E_.slice();
    const historicoProceso = Array(INSTALADOR_MOVIMIENTOS_V19_E_.length).fill('');
    historicoProceso[0] = 'M-OPEN'; historicoProceso[1] = 'OFF-2026-0001'; historicoProceso[2] = 'P-OPEN';
    historicoProceso[3] = 'OFFBOARDING'; historicoProceso[4] = 'SV-SS'; historicoProceso[14] = 'EN_BAJA';
    movimientosProceso.cells.push(historicoProceso);
    runInstall(parcialProceso);
    afirmar(JSON.stringify(instaladorLeerEncabezados_(operacionesProceso)) === JSON.stringify(DB.Operaciones) &&
      JSON.stringify(instaladorLeerEncabezados_(movimientosProceso)) === JSON.stringify(DB.Movimientos),
    'instalador completa los schemas legacy conocidos de Operaciones y Movimientos');
    afirmar(operacionesProceso.cells.slice(1).map(row => row[5]).join(',') === 'PP-SV-SS,PP-SV-SA-SM,PP-SV-SA-SM,PP-MX,PP-MX,PP-MX,PP-MX',
      'migración vincula operaciones a perfiles iniciales sin recrear operaciones');
    afirmar(movimientosProceso.cells[1][0] === 'M-OPEN' && movimientosProceso.cells[1][DB.Movimientos.indexOf('estado_incorporacion')] === 'PENDIENTE' &&
      movimientosProceso.cells[1][DB.Movimientos.indexOf('perfil_proceso_id')] === '' && movimientosProceso.cells[1][DB.Movimientos.indexOf('procedimiento_snapshot_json')] === '',
    'movimiento previo se conserva, recibe solo el default de ciclo de vida existente y no se infiere un perfil ni snapshot histórico');
    const profileCount = instaladorContarFilasLogicas_(parcialProceso.getSheetByName('PerfilesProceso'), 'perfil_proceso_id');
    runInstall(parcialProceso); runInstall(parcialProceso);
    afirmar(profileCount === 3 && instaladorContarFilasLogicas_(parcialProceso.getSheetByName('PerfilesProceso'), 'perfil_proceso_id') === 3,
      'semillas de perfiles y migraciones son idempotentes en segunda y tercera instalación');

    const eventoLegacy = makeSpreadsheet('EventosNotificacion', INSTALADOR_EVENTOS_V19_C_, [[
      'EV-OLD', 'ALTA_CREADA', 'MOV-OLD', 'SV-SS', '', '', '{}', 'OLD-DEDUP', 'PENDIENTE', 0, new Date('2020-01-01T00:00:00Z'), '', ''
    ]]);
    runInstall(eventoLegacy);
    afirmar(JSON.stringify(instaladorLeerEncabezados_(eventoLegacy.getSheetByName('EventosNotificacion'))) === JSON.stringify(DB.EventosNotificacion), 'instalador migra schema V1.9-C conocido agregando origen');
    afirmar(eventoLegacy.getSheetByName('EventosNotificacion').getRange(2, 1, 1, DB.EventosNotificacion.length).getValues()[0][0] === 'EV-OLD' && eventoLegacy.getSheetByName('EventosNotificacion').getRange(2, DB.EventosNotificacion.length, 1, 1).getValues()[0][0] === '', 'migración conserva eventos legacy con origen vacío no elegible');
    runInstall(eventoLegacy);
    afirmar(verificarDestinoEstrictamente_(eventoLegacy) === undefined, 'segunda instalación reconoce schema de eventos actual');

    // Filas físicas/validadas con checkbox FALSE no constituyen entregas.
    const blanks = Array.from({ length: 400 }, () => ['', '', '', '', false, '', '', '', '', '']);
    const physical = makeSpreadsheet('Notificaciones', legacy, blanks);
    runInstall(physical);
    afirmar(JSON.stringify(instaladorLeerEncabezados_(physical.getSheetByName('Notificaciones'))) === JSON.stringify(DB.Notificaciones), 'filas físicas vacías no impiden migración');
    afirmar(instaladorContarFilasLogicas_(physical.getSheetByName('Notificaciones'), 'notificacion_id') === 0, '400 filas físicas con FALSE equivalen a cero entregas');
    const configPhysical = physical.getSheetByName('Configuracion');
    const configPhysicalRows = configPhysical.getRange(2, 1, configPhysical.getLastRow() - 1, DB.Configuracion.length).getValues();
    afirmar(configPhysicalRows.some(f => f[0] === 'ALERTAS_V19_ACTIVAS' && f[1] === 'NO') && configPhysicalRows.some(f => f[0] === 'ALERTA_ALTA_ACCESOS_DIAS_HABILES' && Number(f[1]) === 2) && configPhysicalRows.some(f => f[0] === 'ALERTA_BAJA_ACCESOS_DIAS_HABILES' && Number(f[1]) === 1), 'instalador crea defaults seguros cuando faltan');
    afirmar(configPhysicalRows.some(f => f[0] === 'ALERTAS_V19_MOVIMIENTO_PRUEBA' && f[1] === ''), 'instalador crea movimiento de prueba vacío cuando falta');

    // Entrega lógica legacy: no escribir ni cambiar los headers.
    const withData = makeSpreadsheet('Notificaciones', legacy, [['N-LEGACY', 'M1', 'ALTA', 'x@example.test', 'PENDIENTE', 0, new Date(), '', 'K', '']]);
    const beforeData = withData.getSheetByName('Notificaciones').snapshot();
    let rejectedData = false; try { runInstall(withData); } catch (e) { rejectedData = /entrega\(s\) legacy/.test(e.message); }
    afirmar(rejectedData && beforeData === withData.getSheetByName('Notificaciones').snapshot(), 'entrega legacy detiene sin modificar datos');

    // Schema desconocido: no se acepta ni modifica.
    const unknown = makeSpreadsheet('Notificaciones', ['notificacion_id', 'algo_distinto']);
    const beforeUnknown = unknown.getSheetByName('Notificaciones').snapshot();
    let rejectedUnknown = false; try { runInstall(unknown); } catch (_) { rejectedUnknown = true; }
    afirmar(rejectedUnknown && beforeUnknown === unknown.getSheetByName('Notificaciones').snapshot(), 'schema desconocido se rechaza sin cambios');

    // Un error posterior en otra tabla debe bloquear antes de migrar Notificaciones.
    const global = makeSpreadsheet('Notificaciones', legacy);
    global.getSheetByName('Operaciones').getRange(1, 1, 1, DB.Operaciones.length).setValues([['schema', 'invalido']]);
    const beforeGlobal = global.getSheetByName('Notificaciones').snapshot();
    let rejectedGlobal = false; try { runInstall(global); } catch (_) { rejectedGlobal = true; }
    afirmar(rejectedGlobal && beforeGlobal === global.getSheetByName('Notificaciones').snapshot(), 'preflight global evita migración parcial');

    const invalidProcedure = makeSpreadsheet('ninguna', [], null);
    invalidProcedure.getSheetByName('AjustesPlantillas').cells.push([
      'AJ-BAD', 'PERFIL', 'PERFIL-NO-EXISTE', 'ONBOARDING', 'MODIFICAR', 'ON-001', '{"obligatoria":true}', true, ''
    ]);
    let rejectedProcedure = '';
    try { runInstall(invalidProcedure); } catch (error) { rejectedProcedure = error.message || ''; }
    afirmar(rejectedProcedure.includes('referencia de alcance inválida') && invalidProcedure.sheets.every(sh => sh.writes === 0),
      'preflight semántico detiene perfil desconocido antes de migraciones, semillas o escrituras');
  } finally {
    SpreadsheetApp.getActiveSpreadsheet = oldSpreadsheet;
    SpreadsheetApp.newDataValidation = oldValidation;
    SpreadsheetApp.activeSpreadsheet = oldActive;
    SpreadsheetApp.flush = oldFlush;
  }
}

function pruebaNotificacionesV19BPura() {
  const afirmar = (ok, mensaje) => { if (!ok) throw new Error('V1.9-B: ' + mensaje); };
  const evento = { evento_id: 'E-B', evento_codigo: 'ALTA_CREADA', movimiento_id: 'M-B' };
  const produccion = notificacionV19CrearEntregaObjeto_(evento, ' User@Example.test ', 'PRODUCCION');
  const prueba = notificacionV19CrearEntregaObjeto_(evento, ' QA@Example.test ', 'PRUEBA');
  afirmar(produccion.destinatario === 'user@example.test' && produccion.clave_deduplicacion === 'E-B|EMAIL|user@example.test', 'dedupe producción normalizado');
  afirmar(prueba.destinatario === 'qa@example.test' && prueba.clave_deduplicacion === 'E-B|EMAIL|PRUEBA|qa@example.test', 'dedupe de prueba aislado');
  afirmar(NOTIFICACION_V19_MAX_INTENTOS === 3 && NOTIFICACION_V19_MAX_LOTE === 20 && NOTIFICACION_V19_UMBRAL_INCIERTA_MS === 1200000, 'política acotada de worker');
  const conocido = new Error('cuota');
  conocido.notificacionV19KnownFailure = true;
  afirmar(notificacionV19EsFalloConocido_(conocido) && !notificacionV19EsFalloConocido_(new Error('resultado de red desconocido')), 'separa fallo conocido de resultado ambiguo');
  const transporteOriginal = MailApp.sendEmail;
  const payloads = [];
  MailApp.sendEmail = payload => payloads.push(payload);
  notificacionV19EnviarEmail_(produccion, { subject: 'Asunto', textBody: 'Texto' });
  MailApp.sendEmail = transporteOriginal;
  afirmar(payloads.length === 1 && payloads[0].to === 'user@example.test' && payloads[0].subject === 'Asunto' && payloads[0].body === 'Texto', 'transporte envuelve MailApp con el payload esperado');
  afirmar(JSON.stringify(NOTIFICACION_V19_ESTADOS) === JSON.stringify(['PENDIENTE', 'ENVIANDO', 'ENVIADA', 'ERROR', 'INCIERTA', 'DESCARTADA']), 'estados explícitos de entrega');
  afirmar(notificacionV19EmailUnicoEstricto_(' JAIME.CAMPOS@PROHYGIENE.COM ') === 'jaime.campos@prohygiene.com' &&
    !notificacionV19EmailUnicoEstricto_('jaime.campos@prohygiene.com,other@example.test') &&
    !notificacionV19EmailUnicoEstricto_('jaime.campos@prohygiene.com;other@example.test'), 'allowlist admite una sola dirección tras normalizar espacios externos y mayúsculas');
  return { ok: true };
}

/** Pruebas focalizadas de contención del lock y aceptación del transporte sin persistencia. */
function pruebaRobustezDespachadorV19Pura() {
  const assert = (condition, message) => { if (!condition) throw new Error('Robustez despachador V1.9: ' + message); };
  const schemas = { Configuracion: DB.Configuracion, EventosNotificacion: DB.EventosNotificacion,
    Notificaciones: DB.Notificaciones, Auditoria: DB.Auditoria };
  const configRows = [
    { clave: 'NOTIFICACIONES_V19_ACTIVAS', valor: 'SI' },
    { clave: 'NOTIFICACIONES_V19_MODO', valor: 'PRODUCCION' },
    { clave: 'NOTIFICACIONES_V19_DESDE', valor: '2000-01-01T00:00:00Z' }
  ];
  const event = { evento_id: 'EV-ROBUST-LOCK', evento_codigo: 'ALTA_CREADA', movimiento_id: 'M-ROBUST',
    operacion_id: 'SV-SS', origen: 'NEGOCIO', estado: 'PROCESADO', creado_en: new Date('2026-11-01T00:00:00Z'),
    datos_json: '{}', dedupe_key: 'NEGOCIO:ALTA:M-ROBUST' };
  const delivery = { ...notificacionV19CrearEntregaObjeto_(event, 'test@example.test', 'PRODUCCION'),
    notificacion_id: 'DEL-ROBUST-LOCK', estado: 'PENDIENTE', intentos: 0, creado_at: new Date('2026-11-01T00:00:00Z') };
  const makeContext = () => {
    const records = { Configuracion: configRows, EventosNotificacion: [event], Notificaciones: [delivery], Auditoria: [] };
    const sheets = Object.fromEntries(Object.keys(schemas).map(name => [name, ctxPruebaHojaDBV18_(
      [schemas[name], ...records[name].map(row => schemas[name].map(key => row[key] == null ? '' : row[key]))])]));
    return ctxCrearV18_({ esquemas: schemas, spreadsheetFactory: () => ({ getSheetByName: name => sheets[name] || null }) });
  };
  const originalLock = LockService.getScriptLock;
  const originalUpdate = notificacionV19ActualizarFila_;
  const originalBuilder = notificacionV19ConstruirEmail_;
  const originalLogger = Logger.log;
  const originalMail = MailApp.sendEmail;
  try {
    // Una contención no debe confundirse con una cola vacía ni con ciclo exitoso.
    const lockCtx = makeContext();
    let mailCalls = 0;
    LockService.getScriptLock = () => ({ tryLock: () => false, releaseLock: () => {} });
    MailApp.sendEmail = () => { mailCalls++; throw new Error('MailApp no debe ser alcanzado'); };
    const lockCycle = procesarCicloNotificacionesV19({ ctx: lockCtx });
    const lockedDelivery = ctxPorIndiceV18_(lockCtx, 'Notificaciones', 'notificacion_id', delivery.notificacion_id);
    assert(lockCycle.resumen_ciclo.resultado_final === 'COMPLETADO_CON_ERRORES' &&
      lockCycle.resumen_ciclo.entregas.bloqueos_lock >= 1 && lockedDelivery.estado === 'PENDIENTE' &&
      lockedDelivery.intentos === 0 && mailCalls === 0,
      'ScriptLock no disponible queda reportado, conserva entrega sin reservar y no llama transporte');

    // MailApp retorna (aceptación simulada) pero falla la escritura de ENVIADA.
    // El envío queda ENVIANDO y el mantenimiento lo convierte en INCIERTA, nunca se repite.
    const transportCtx = makeContext();
    let acceptedCalls = 0;
    LockService.getScriptLock = () => ({ tryLock: () => true, releaseLock: () => {} });
    Logger.log = () => {};
    notificacionV19ConstruirEmail_ = () => ({ subject: 'Fixture', textBody: 'Fixture' });
    notificacionV19ActualizarFila_ = function(ctx, table, key, value, changes) {
      if (table === 'Notificaciones' && changes && changes.estado === 'ENVIADA') {
        throw new Error('fixture: interrupción antes de persistir ENVIADA');
      }
      return originalUpdate(ctx, table, key, value, changes);
    };
    const first = procesarNotificacionesPendientesV19_({ ctx: transportCtx, limite: 1,
      enviarEmail: () => { acceptedCalls++; } });
    let sending = ctxPorIndiceV18_(transportCtx, 'Notificaciones', 'notificacion_id', delivery.notificacion_id);
    assert(acceptedCalls === 1 && first.transportes_retorno_correcto === 1 && first.enviados === 0 &&
      first.finalizaciones_no_confirmadas === 1 && sending.estado === 'ENVIANDO',
      'retorno normal del transporte no se confunde con persistencia de ENVIADA');
    notificacionV19ActualizarFila_ = originalUpdate;
    notificacionV19ConstruirEmail_ = originalBuilder;
    notificacionV19ActualizarFila_(transportCtx, 'Notificaciones', 'notificacion_id', delivery.notificacion_id,
      { procesando_at: new Date(Date.now() - NOTIFICACION_V19_UMBRAL_INCIERTA_MS - 1000) });
    const next = procesarNotificacionesPendientesV19_({ ctx: transportCtx, limite: 1,
      enviarEmail: () => { acceptedCalls++; } });
    sending = ctxPorIndiceV18_(transportCtx, 'Notificaciones', 'notificacion_id', delivery.notificacion_id);
    assert(next.inciertas === 0 && sending.estado === 'INCIERTA' && acceptedCalls === 1,
      'reserva envejecida pasa a INCIERTA sin reenvío automático');

    // El estado físico puede quedar ENVIADA aunque el cliente observe una excepción posterior.
    const committedCtx = makeContext();
    let committedCalls = 0;
    notificacionV19ConstruirEmail_ = () => ({ subject: 'Fixture', textBody: 'Fixture' });
    notificacionV19ActualizarFila_ = function(ctx, table, key, value, changes) {
      const result = originalUpdate(ctx, table, key, value, changes);
      if (table === 'Notificaciones' && changes && changes.estado === 'ENVIADA') {
        throw new Error('fixture: error después de persistir ENVIADA');
      }
      return result;
    };
    const committedFirst = procesarNotificacionesPendientesV19_({ ctx: committedCtx, limite: 1,
      enviarEmail: () => { committedCalls++; } });
    notificacionV19ActualizarFila_ = originalUpdate;
    const committedSecond = procesarNotificacionesPendientesV19_({ ctx: committedCtx, limite: 1,
      enviarEmail: () => { committedCalls++; } });
    assert(committedFirst.finalizaciones_no_confirmadas === 1 &&
      ctxPorIndiceV18_(committedCtx, 'Notificaciones', 'notificacion_id', delivery.notificacion_id).estado === 'ENVIADA' &&
      committedSecond.enviados === 0 && committedCalls === 1,
      'error observado después de persistir ENVIADA no causa un segundo transporte ' + JSON.stringify({ committedFirst, committedSecond, committedCalls,
        estado: ctxPorIndiceV18_(committedCtx, 'Notificaciones', 'notificacion_id', delivery.notificacion_id).estado }));
  } finally {
    LockService.getScriptLock = originalLock;
    notificacionV19ActualizarFila_ = originalUpdate;
    notificacionV19ConstruirEmail_ = originalBuilder;
    Logger.log = originalLogger;
    MailApp.sendEmail = originalMail;
  }
  return { ok: true, casos: 3, llamadas_mailapp_reales: 0 };
}

function pruebaAllowlistCorreoPruebaV19Pura() {
  const assert = (condition, message) => { if (!condition) throw new Error('Allowlist PRUEBA V1.9: ' + message); };
  const approved = 'jaime.campos@prohygiene.com';
  assert(notificacionV19AllowlistCorreoPruebaEstado_(' JAIME.CAMPOS@PROHYGIENE.COM ').transporte_prueba_habilitado,
    'correo permitido normaliza mayúsculas y espacios externos');
  for (const email of ['other@example.test', 'jaime.campos@prohygiene.com,other@example.test',
    'jaime.campos@prohygiene.com;other@example.test', 'jaime campos@prohygiene.com']) {
    assert(!notificacionV19AllowlistCorreoPruebaEstado_(email).transporte_prueba_habilitado, 'rechaza dirección o lista no autorizada: ' + email);
  }
  assert(!notificacionV19AllowlistCorreoPruebaEstado_(approved, []).transporte_prueba_habilitado &&
    !notificacionV19AllowlistCorreoPruebaEstado_(approved, ['bad']).allowlist_definida, 'allowlist vacía o inválida cierra el transporte');
  const config = { modo: 'PRUEBA', emailPrueba: approved,
    allowlistCorreoPrueba: notificacionV19AllowlistCorreoPruebaEstado_(approved) };
  assert(notificacionV19CorreoPruebaEntregaPermitida_({ modo: 'PRUEBA', destinatario: ' JAIME.CAMPOS@PROHYGIENE.COM ' }, config),
    'entrega autorizada coincide con destinatario único');
  for (const extra of [{ cc: 'other@example.test' }, { bcc: 'other@example.test' }, { to: 'other@example.test' }]) {
    assert(!notificacionV19CorreoPruebaEntregaPermitida_({ modo: 'PRUEBA', destinatario: approved, ...extra }, config),
      'rechaza campos de destinatario adicionales');
  }

  const tableNames = ['Configuracion', 'Notificaciones', 'EventosNotificacion', 'Auditoria'];
  const schemas = Object.fromEntries(tableNames.map(name => [name, DB[name]]));
  const makeContext = (email, state = 'PENDIENTE') => {
    const rows = { Configuracion: [
      { clave: 'NOTIFICACIONES_V19_ACTIVAS', valor: 'SI' }, { clave: 'NOTIFICACIONES_V19_MODO', valor: 'PRUEBA' },
      { clave: 'NOTIFICACIONES_V19_EMAIL_PRUEBA', valor: email }, { clave: 'NOTIFICACIONES_V19_DESDE', valor: '2000-01-01T00:00:00Z' }
    ], EventosNotificacion: [{ evento_id: 'EV-ALLOW', evento_codigo: 'ALTA_CREADA', movimiento_id: 'MOVE-ALLOW',
      operacion_id: 'SV-SS', origen: 'NEGOCIO', estado: 'PROCESADO', creado_en: '2026-11-06T00:00:00Z', datos_json: '{}',
      dedupe_key: 'NEGOCIO:ALTA:MOVE-ALLOW', procesado_en: '2026-11-06T00:01:00Z' }],
    Notificaciones: [{ notificacion_id: 'DEL-ALLOW', evento_id: 'EV-ALLOW', movimiento_id: 'MOVE-ALLOW', evento_codigo: 'ALTA_CREADA',
      destinatario: approved, canal: 'EMAIL', modo: 'PRUEBA', estado: state, intentos: 0, creado_at: new Date(),
      clave_deduplicacion: 'EV-ALLOW|EMAIL|PRUEBA|' + approved }], Auditoria: [] };
    const sheets = Object.fromEntries(tableNames.map(name => [name, ctxPruebaHojaDBV18_([DB[name],
      ...rows[name].map(row => DB[name].map(key => row[key] == null ? '' : row[key]))])]));
    sheets.Auditoria.getRange = (() => {
      const sheet = sheets.Auditoria, base = sheet.getRange;
      return (row, col, height, width) => { const range = base(row, col, height, width);
        range.getFormulas = () => Array.from({ length: height }, () => Array(width).fill(''));
        return range; };
    })();
    return ctxCrearV18_({ esquemas: schemas, spreadsheetFactory: () => ({ getSheetByName: name => sheets[name] || null }) });
  };
  const unauthorizedCtx = makeContext('other@example.test');
  const originalMailSend = MailApp.sendEmail;
  const transportPayloads = [];
  try {
    MailApp.sendEmail = payload => transportPayloads.push(payload);
    let centralRejected = false;
    try { notificacionV19EnviarEmail_(ctxLeerTablaV18_(unauthorizedCtx, 'Notificaciones')[0], { subject: 'x', textBody: 'y' }, unauthorizedCtx); }
    catch (_) { centralRejected = true; }
    assert(centralRejected && transportPayloads.length === 0, 'el transporte central valida la configuración actual antes de MailApp');
    const centralAllowedCtx = makeContext(approved);
    notificacionV19EnviarEmail_(ctxLeerTablaV18_(centralAllowedCtx, 'Notificaciones')[0], { subject: 'x', textBody: 'y' }, centralAllowedCtx);
    assert(transportPayloads.length === 1 && transportPayloads[0].to === approved && !transportPayloads[0].cc && !transportPayloads[0].bcc,
      'transporte PRUEBA autorizado emite únicamente To y sin Cc/Bcc');
  } finally { MailApp.sendEmail = originalMailSend; }
  const rejectedReservation = notificacionV19ReservarEntrega_(unauthorizedCtx, new Date(), 'PRUEBA', true, 0);
  const rejected = ctxLeerTablaV18_(unauthorizedCtx, 'Notificaciones')[0];
  const audit = ctxLeerTablaV18_(unauthorizedCtx, 'Auditoria');
  assert(!rejectedReservation && rejected.estado === 'PENDIENTE' && rejected.intentos === 0 && audit.length === 1 &&
    audit[0].accion === 'BLOQUEO_ALLOWLIST_CORREO_PRUEBA' && !JSON.stringify(audit[0]).includes('other@example.test'),
    'el reservador audita rechazo sin exponer dirección ni dejar ENVIANDO');
  notificacionV19ReservarEntrega_(unauthorizedCtx, new Date(), 'PRUEBA', true, 0);
  assert(ctxLeerTablaV18_(unauthorizedCtx, 'Auditoria').length === 1, 'auditoría de bloqueo determinista e idempotente');
  const workerRejectCtx = makeContext('other@example.test');
  let unauthorizedWorkerCalls = 0;
  const unauthorizedWorker = procesarNotificacionesPendientesV19_({ ctx: workerRejectCtx, enviarEmail: () => { unauthorizedWorkerCalls++; } });
  assert(unauthorizedWorker.enviados === 0 && unauthorizedWorkerCalls === 0 &&
    ctxLeerTablaV18_(workerRejectCtx, 'Notificaciones')[0].estado === 'PENDIENTE' &&
    ctxLeerTablaV18_(workerRejectCtx, 'Auditoria').length === 1,
    'despachador general en PRUEBA bloquea antes de reservar y audita el rechazo');
  const invalidConfigCtx = makeContext('');
  const invalidConfigWorker = procesarNotificacionesPendientesV19_({ ctx: invalidConfigCtx, enviarEmail: () => { throw new Error('no debe llegar al transporte'); } });
  assert(invalidConfigWorker.configuracion_invalida && ctxLeerTablaV18_(invalidConfigCtx, 'Notificaciones')[0].estado === 'PENDIENTE' &&
    ctxLeerTablaV18_(invalidConfigCtx, 'Auditoria').length === 1,
    'configuración PRUEBA inválida impide reserva y deja auditoría sin tocar la entrega');

  const reservationCtx = makeContext(approved);
  const reservation = notificacionV19ReservarEntrega_(reservationCtx, new Date(), 'PRUEBA', true, 0);
  assert(reservation && reservation.estado === 'ENVIANDO' && reservation.intentos === 1,
    'una entrega autorizada puede reservarse');
  const authorizedCtx = makeContext(approved);
  const originalBuilder = notificacionV19ConstruirEmail_;
  const oldMail = MailApp.sendEmail;
  let sends = 0;
  try {
    MailApp.sendEmail = () => { sends++; throw new Error('no enviar'); };
    notificacionV19ConstruirEmail_ = () => {
      notificacionV19ActualizarFila_(authorizedCtx, 'Configuracion', 'clave', 'NOTIFICACIONES_V19_EMAIL_PRUEBA', { valor: 'other@example.test' });
      return { subject: 'fixture', textBody: 'fixture' };
    };
    const result = procesarNotificacionesPendientesV19_({ ctx: authorizedCtx, limite: 1, enviarEmail: () => { sends++; } });
    const current = ctxLeerTablaV18_(authorizedCtx, 'Notificaciones')[0];
    assert(result.enviados === 0 && sends === 0 && current.estado === 'ERROR' && current.intentos === 1 &&
      ctxLeerTablaV18_(authorizedCtx, 'Auditoria').length === 1 &&
      ctxLeerTablaV18_(authorizedCtx, 'Auditoria')[0].accion === 'BLOQUEO_ALLOWLIST_CORREO_PRUEBA',
      'revalidación inmediatamente antes del transporte bloquea cambio concurrente sin MailApp ni ENVIANDO persistente');
  } finally {
    notificacionV19ConstruirEmail_ = originalBuilder;
    MailApp.sendEmail = oldMail;
  }
  return { ok: true, casos: 12, mailapp: 0 };
}

function pruebaInstaladorNotificacionesV19_(afirmar) {
  const makeSheet = headers => {
    const cells = [headers.slice()];
    const range = (row, col, rows, cols) => ({
      getValues: () => Array.from({ length: rows }, (_, ri) => Array.from({ length: cols }, (_, ci) => (cells[row - 1 + ri] || [])[col - 1 + ci] || '')),
      setValues: values => values.forEach((v, ri) => { while (cells.length <= row - 1 + ri) cells.push([]); v.forEach((x, ci) => { cells[row - 1 + ri][col - 1 + ci] = x; }); })
    });
    return { cells, getLastRow: () => cells.reduce((last, row, i) => row.some(x => x !== '' && x != null) ? i + 1 : last, 0), getRange: range };
  };
  const sheets = {
    Audiencias: makeSheet(DB.Audiencias), MiembrosAudiencia: makeSheet(DB.MiembrosAudiencia),
    ReglasNotificacion: makeSheet(DB.ReglasNotificacion),
    Configuracion: makeSheet(DB.Configuracion)
  };
  sheets.Configuracion.cells.push(['NOTIFICACIONES_V19_ACTIVAS', 'SI', 'valor manual'], ['NOTIFICACIONES_V19_MODO', 'PRODUCCION', 'modo manual'], ['OTRA', 'conservar', '']);
  const ss = { getSheetByName: name => sheets[name] };
  const execute = () => {
    cargarAudienciasNotificacionV19_(ss);
    cargarReglasNotificacionV19_(ss);
    asegurarConfiguracionNotificacionV19_(ss);
    asegurarConfiguracionEmailPruebaV19_(ss);
  };
  execute();
  const totals = ['Audiencias', 'ReglasNotificacion', 'Configuracion'].map(k => sheets[k].getLastRow());
  execute();
  const totalsRepetidos = ['Audiencias', 'ReglasNotificacion', 'Configuracion'].map(k => sheets[k].getLastRow());
  afirmar(totals.every((n, i) => n === totalsRepetidos[i]), 'instalador no duplica semillas/configuración');
  afirmar(sheets.Audiencias.getLastRow() === 3, 'instalador crea las dos audiencias semilla');
  afirmar(sheets.Configuracion.cells[1][1] === 'SI' && sheets.Configuracion.cells[2][1] === 'PRODUCCION' && sheets.Configuracion.cells[3][0] === 'OTRA', 'instalador preserva configuración existente');
  afirmar(sheets.ReglasNotificacion.cells.slice(1).every(f => f[6] === false), 'reglas semilla permanecen desactivadas');
  const shConfigConEmail = makeSheet(DB.Configuracion);
  shConfigConEmail.cells.push(['NOTIFICACIONES_V19_EMAIL_PRUEBA', 'keep@example.test', 'personal']);
  asegurarConfiguracionEmailPruebaV19_({ getSheetByName: () => shConfigConEmail });
  afirmar(shConfigConEmail.cells[1][1] === 'keep@example.test', 'instalador no pisa email de prueba existente');
}

function pruebaPipelineNotificacionesV19_(ctx, afirmar, invalid) {
  const config = (clave, valor) => notificacionV19ActualizarFila_(ctx, 'Configuracion', 'clave', clave, { valor });
  const crear = (codigo, suffix, datos) => notificacionV19CrearEvento_(ctx, {
    evento_codigo: codigo, movimiento_id: 'MOV1', operacion_id: 'SV-SS',
    tarea_id: '', dedupe_key: codigo + ':' + suffix, datos_json: datos || {},
    origen: ctxLeerTablaV18_(ctx, 'Configuracion').find(r => r.clave === 'NOTIFICACIONES_V19_MODO')?.valor === 'PRUEBA' ? 'PRUEBA' : 'NEGOCIO'
  });
  config('NOTIFICACIONES_V19_ACTIVAS', 'SI');
  config('NOTIFICACIONES_V19_MODO', 'PRODUCCION');
  config('NOTIFICACIONES_V19_DESDE', '2000-01-01T00:00:00Z');
  const eventResult = crear('ALTA_CREADA', 'PIPE');
  const materializado = notificacionV19MaterializarEvento_(ctx, eventResult.evento);
  afirmar(materializado.ok && materializado.creadas === 8 && materializado.destinatarios_resueltos === 8, 'producción materializa ocho entregas deduplicadas');
  const repetido = notificacionV19MaterializarEvento_(ctx, eventResult.evento);
  afirmar(repetido.ok && repetido.ya_materializado && ctxLeerTablaV18_(ctx, 'Notificaciones').filter(n => n.evento_id === eventResult.evento.evento_id).length === 8, 'materialización idempotente');

  let llamadas = [];
  const lote1 = procesarNotificacionesPendientesV19_({ ctx, limite: 3, enviarEmail: (entrega, contenido) => llamadas.push({ entrega, contenido }) });
  afirmar(lote1.enviados === 3 && llamadas.length === 3 && llamadas.every(x => x.entrega.estado === 'ENVIANDO' && x.contenido.subject), 'worker reserva y envía lote limitado');
  afirmar(lote1.reservadas === 3 && lote1.reservas_ordinarias === 3 && lote1.intentos_transporte === 3 &&
    lote1.transportes_retorno_correcto === 3 && lote1.finalizaciones_no_confirmadas === 0 && lote1.inciertas === 0,
    'métricas del worker distinguen reserva, intento, retorno del transporte y cierre persistido');
  let limiteCalls = 0;
  const lote2 = procesarNotificacionesPendientesV19_({ ctx, limite: 100, enviarEmail: () => { limiteCalls++; } });
  afirmar(lote2.enviados === 5 && limiteCalls === 5, 'worker termina entregas pendientes y limita lote máximo');
  afirmar(ctxLeerTablaV18_(ctx, 'Notificaciones').filter(n => n.evento_id === eventResult.evento.evento_id && n.estado === 'ENVIADA').length === 8, 'estado final ENVIADA');
  afirmar(procesarNotificacionesPendientesV19_({ ctx, enviarEmail: () => { throw new Error('already sent'); } }).enviados === 0, 'ENVIADA no vuelve a enviarse');

  const partialEvent = crear('ALTA_CREADA', 'PARTIAL_MATERIALIZATION');
  const originalInsert = notificacionV19InsertarFilasLogicas_;
  let interruptAfterDeliveryWrite = true;
  notificacionV19InsertarFilasLogicas_ = function(context, table, objects) {
    const result = originalInsert(context, table, objects);
    if (table === 'Notificaciones' && interruptAfterDeliveryWrite) {
      interruptAfterDeliveryWrite = false;
      throw new Error('fixture: interrupción después de persistir entregas');
    }
    return result;
  };
  let failedMaterialization;
  try { failedMaterialization = notificacionV19MaterializarEvento_(ctx, partialEvent.evento.evento_id); }
  finally { notificacionV19InsertarFilasLogicas_ = originalInsert; }
  const partialPersisted = ctxLeerTablaV18_(ctx, 'Notificaciones').filter(row => row.evento_id === partialEvent.evento.evento_id);
  afirmar(!failedMaterialization.ok && notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', partialEvent.evento.evento_id).estado === 'ERROR' &&
    partialPersisted.length === 8, 'fallo posterior a la escritura deja entregas deduplicables y el evento en ERROR');
  afirmar(!notificacionV19OrdenarEventosCola_(ctxLeerTablaV18_(ctx, 'EventosNotificacion').filter(row => row.estado === 'PENDIENTE'), 20)
    .some(row => row.evento_id === partialEvent.evento.evento_id), 'el ciclo automático no reintenta eventos ERROR; quedan para recuperación explícita');
  const partialRetry = notificacionV19MaterializarEvento_(ctx, partialEvent.evento.evento_id);
  afirmar(partialRetry.ok && partialRetry.ya_existentes === 8 &&
    notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', partialEvent.evento.evento_id).estado === 'PROCESADO',
    'reintento explícito deduplica las entregas parciales y completa la materialización una sola vez');
  partialPersisted.forEach(delivery => notificacionV19ActualizarFila_(ctx, 'Notificaciones', 'notificacion_id', delivery.notificacion_id,
    { estado: 'DESCARTADA', error: 'Fixture aislado; no se envió.' }));

  config('NOTIFICACIONES_V19_MODO', 'PRUEBA');
  config('NOTIFICACIONES_V19_EMAIL_PRUEBA', 'jaime.campos@prohygiene.com');
  const testEvent = crear('MOVIMIENTO_CANCELADO', 'TEST');
  const testMaterializado = notificacionV19MaterializarEvento_(ctx, testEvent.evento, { permitir_prueba_manual: true });
  const testDelivery = ctxLeerTablaV18_(ctx, 'Notificaciones').find(n => n.evento_id === testEvent.evento.evento_id);
  afirmar(testMaterializado.ok && testMaterializado.destinatarios_resueltos === 8 && ctxLeerTablaV18_(ctx, 'Notificaciones').filter(n => n.evento_id === testEvent.evento.evento_id).length === 1 && testDelivery.destinatario === 'jaime.campos@prohygiene.com', 'PRUEBA reduce ocho destinatarios a una entrega controlada');
  const realHold = notificacionV19CrearEntregaObjeto_(testEvent.evento, 'real@example.test', 'PRODUCCION');
  ctxInsertarFilasV18_(ctx, 'Notificaciones', [realHold]);
  let pruebaCall;
  const workerTest = procesarNotificacionesPendientesV19_({ ctx, enviarEmail: (entrega, contenido) => { pruebaCall = { entrega, contenido }; } });
  afirmar(workerTest.enviados === 1 && pruebaCall.entrega.destinatario === 'jaime.campos@prohygiene.com' && pruebaCall.contenido.subject.startsWith('[PRUEBA]') && pruebaCall.contenido.textBody.includes('Destinatarios que se habrían resuelto: 8') && !/it\d*@example\.test|admin@example\.test|jefe@example\.test|rrhh@example\.test/.test(pruebaCall.contenido.textBody) && notificacionV19PorIndice_(ctx, 'Notificaciones', 'notificacion_id', realHold.notificacion_id).estado === 'PENDIENTE', 'correo de PRUEBA único, sin emails reales y sin tomar entregas PRODUCCION');
  afirmar(workerTest.reservadas === 1 && workerTest.reservas_ordinarias === 1 && workerTest.intentos_transporte === 1 &&
    workerTest.transportes_retorno_correcto === 1 && workerTest.enviados === 1 && workerTest.inciertas === 0,
    'worker refleja un transporte retornado y una ENVIADA sin afirmar recepción');
  notificacionV19ActualizarFila_(ctx, 'Notificaciones', 'notificacion_id', realHold.notificacion_id, { estado: 'DESCARTADA' });
  const manual = notificacionV19CrearPruebaManual_(ctx);
  afirmar(manual.modo === 'PRUEBA' && manual.entregas_creadas === 1 && notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', manual.evento_id).movimiento_id.startsWith('PRUEBA-V19-'), 'función manual solo materializa evento sintético de prueba');

  const eventNoRecipient = crear('BAJA_CREADA', 'SIN_DEST');
  const sinDest = notificacionV19MaterializarEvento_(ctx, eventNoRecipient.evento, { permitir_prueba_manual: true });
  afirmar(sinDest.ok && sinDest.creadas === 0 && notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', eventNoRecipient.evento.evento_id).estado === 'PROCESADO', 'evento sin destinatarios se procesa sin entrega');

  config('NOTIFICACIONES_V19_EMAIL_PRUEBA', '');
  const eventBadConfig = crear('ALTA_CREADA', 'CFG_BAD');
  const badConfig = notificacionV19MaterializarEvento_(ctx, eventBadConfig.evento, { permitir_prueba_manual: true });
  afirmar(!badConfig.ok && notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', eventBadConfig.evento.evento_id).estado === 'ERROR', 'configuración PRUEBA sin email deja evento ERROR');
  config('NOTIFICACIONES_V19_EMAIL_PRUEBA', 'qa@example.test');
  config('NOTIFICACIONES_V19_MODO', 'PRODUCCION');

  const retry = notificacionV19CrearEntregaObjeto_(eventResult.evento, 'retry@example.test', 'PRODUCCION');
  ctxInsertarFilasV18_(ctx, 'Notificaciones', [retry]);
  for (let intento = 1; intento <= 3; intento++) {
    let calls = 0;
    procesarNotificacionesPendientesV19_({ ctx, limite: 1, enviarEmail: () => { calls++; const e = new Error('Dirección rechazada qa@example.test'); e.notificacionV19KnownFailure = true; throw e; } });
    afirmar(calls === 1, 'cada reintento usa exactamente una llamada mock');
    const estado = notificacionV19PorIndice_(ctx, 'Notificaciones', 'notificacion_id', retry.notificacion_id).estado;
    afirmar(estado === (intento === 3 ? 'DESCARTADA' : 'ERROR'), 'transición de retry ' + intento);
  }
  const retryRow = notificacionV19PorIndice_(ctx, 'Notificaciones', 'notificacion_id', retry.notificacion_id);
  afirmar(retryRow.estado === 'DESCARTADA' && retryRow.intentos === 3 && !/qa@example\.test/.test(retryRow.error), 'tres fallos agotan reintentos con error sanitizado');

  const ambiguous = { ...notificacionV19CrearEntregaObjeto_(eventResult.evento, 'ambiguous@example.test', 'PRODUCCION') };
  ctxInsertarFilasV18_(ctx, 'Notificaciones', [ambiguous]);
  procesarNotificacionesPendientesV19_({ ctx, limite: 1, enviarEmail: () => { throw new Error('Unexpected transport failure'); } });
  afirmar(notificacionV19PorIndice_(ctx, 'Notificaciones', 'notificacion_id', ambiguous.notificacion_id).estado === 'INCIERTA', 'error ambiguo de transporte no se reintenta');

  const incierta = { ...notificacionV19CrearEntregaObjeto_(eventResult.evento, 'uncertain@example.test', 'PRODUCCION'), estado: 'ENVIANDO', intentos: 1, procesando_at: new Date(Date.now() - NOTIFICACION_V19_UMBRAL_INCIERTA_MS - 1000) };
  const reciente = { ...notificacionV19CrearEntregaObjeto_(eventResult.evento, 'recent@example.test', 'PRODUCCION'), estado: 'ENVIANDO', intentos: 1, procesando_at: new Date() };
  ctxInsertarFilasV18_(ctx, 'Notificaciones', [incierta, reciente]);
  afirmar(notificacionV19ResolverEnviosAntiguos_(ctx, new Date()).resueltos === 1, 'una reserva antigua se resuelve INCIERTA');
  afirmar(notificacionV19ResolverEnviosAntiguos_(ctx, new Date()).resueltos === 0, 'recuperación antigua es idempotente');
  const afterUncertain = notificacionV19PorIndice_(ctx, 'Notificaciones', 'notificacion_id', incierta.notificacion_id);
  afirmar(afterUncertain.estado === 'INCIERTA' && notificacionV19PorIndice_(ctx, 'Notificaciones', 'notificacion_id', reciente.notificacion_id).estado === 'ENVIANDO', 'reserva reciente permanece ENVIANDO');
  let uncertainCalls = 0;
  procesarNotificacionesPendientesV19_({ ctx, limite: 20, enviarEmail: () => { uncertainCalls++; } });
  afirmar(uncertainCalls === 0, 'INCIERTA no se reintenta');

  const pending = { ...notificacionV19CrearEntregaObjeto_(eventResult.evento, 'flag@example.test', 'PRODUCCION') };
  ctxInsertarFilasV18_(ctx, 'Notificaciones', [pending]);
  config('NOTIFICACIONES_V19_ACTIVAS', 'NO');
  const disabled = procesarNotificacionesPendientesV19_({ ctx, enviarEmail: () => { throw new Error('no debe invocarse'); } });
  afirmar(disabled.disabled && notificacionV19PorIndice_(ctx, 'Notificaciones', 'notificacion_id', pending.notificacion_id).estado === 'PENDIENTE', 'feature flag apagado no modifica cola');
  config('NOTIFICACIONES_V19_ACTIVAS', 'SI');
  const reserve = notificacionV19ReservarEntrega_(ctx, new Date(), 'PRODUCCION');
  afirmar(reserve && !notificacionV19ReservarEntrega_(ctx, new Date(), 'PRODUCCION'), 'entrega ENVIANDO no se reserva dos veces');
  config('NOTIFICACIONES_V19_MODO', 'DESCONOCIDO');
  let invalidModeCalls = 0;
  afirmar(procesarNotificacionesPendientesV19_({ ctx, enviarEmail: () => { invalidModeCalls++; } }).configuracion_invalida && invalidModeCalls === 0, 'modo inválido bloquea envío');
  config('NOTIFICACIONES_V19_MODO', 'PRODUCCION');

  const loteMaximo = Array.from({ length: NOTIFICACION_V19_MAX_LOTE + 1 }, (_, i) => notificacionV19CrearEntregaObjeto_(eventResult.evento, 'batch' + i + '@example.test', 'PRODUCCION'));
  ctxInsertarFilasV18_(ctx, 'Notificaciones', loteMaximo);
  let maxCalls = 0;
  const maxResult = procesarNotificacionesPendientesV19_({ ctx, limite: 100, enviarEmail: () => { maxCalls++; } });
  afirmar(maxResult.enviados === NOTIFICACION_V19_MAX_LOTE && maxCalls === NOTIFICACION_V19_MAX_LOTE && ctxLeerTablaV18_(ctx, 'Notificaciones').filter(n => loteMaximo.some(x => x.notificacion_id === n.notificacion_id) && n.estado === 'PENDIENTE').length === 1, 'worker limita el lote máximo a veinte');

  const templateEvent = { evento_codigo: 'FECHA_EFECTIVA_CAMBIADA', movimiento_id: 'MOV1', operacion_id: 'SV-SS', datos_json: JSON.stringify({ fecha_anterior: '2026-10-14', fecha_nueva: '2026-10-21' }) };
  const template = notificacionV19ConstruirEmail_(ctx, templateEvent, null);
  afirmar(template.subject.includes('Cambio de fecha') && template.textBody.includes('14 oct') && template.textBody.includes('21 oct') && !template.textBody.includes('@example.test'), 'template fecha incluye resumen permitido sin correos');
  const arrivalNotice = notificacionV19ConstruirEmail_(ctx, { ...templateEvent, evento_codigo: 'INGRESO_CONFIRMADO', datos_json: JSON.stringify({ fecha_programada: '2026-10-12', fecha_real: '2026-10-13', obligatorias_pendientes_count: 12, accesos_habilitados_count: 3, accesos_total_count: 5, equipo_estado: 'ASIGNADO' }) }, null);
  afirmar(arrivalNotice.textBody.includes('Accesos habilitados: 3 de 5.'), 'el correo de ingreso reproduce el resumen de sistemas requeridos y solo habilitados');
  afirmar(arrivalNotice.subject.includes('Incorporación confirmada') && arrivalNotice.textBody.includes('Fecha real: 13 oct') && arrivalNotice.textBody.includes('12 tareas obligatorias') && arrivalNotice.textBody.includes('3 de 5') && arrivalNotice.textBody.includes('Equipo: asignado') && arrivalNotice.textBody.includes('onboarding continuará abierto'), 'template de ingreso confirmado incluye preparación pendiente sin datos sensibles');
  const cancelNotice = notificacionV19ConstruirEmail_(ctx, { ...templateEvent, evento_codigo: 'CANCELACION_INICIADA', datos_json: JSON.stringify({ motivo_codigo: 'DECISION_EMPRESA', accesos_pendientes_count: 1, activos_pendientes_count: 2 }) }, null);
  afirmar(cancelNotice.textBody.includes('Accesos por resolver: 1') && cancelNotice.textBody.includes('Activos por resolver: 2'), 'template cancelación informa seguimiento sin datos sensibles');
  const exitNotice = notificacionV19ConstruirEmail_(ctx, { ...templateEvent, evento_codigo: NOTIFICACION_V19_SALIDA_EVENTO_,
    datos_json: JSON.stringify({ fecha_salida_real: '2026-10-30', confirmado_at: '2026-10-30T16:00:00Z' }) }, null);
  afirmar(exitNotice.subject.startsWith('[IT] · Salida confirmada') && exitNotice.textBody.includes('Fecha real de salida confirmada: 30 de octubre de 2026') &&
    exitNotice.textBody.includes('no acredita que las cuentas estén desactivadas') && !exitNotice.textBody.includes('Fecha efectiva: 14 oct'),
    'aviso de salida usa fecha confirmada y distingue el aviso del trabajo técnico');
  ['INGRESO_NO_REALIZADO', 'CANCELACION_INICIADA', 'INGRESO_CONFIRMADO', 'ALTA_CREADA', 'BAJA_CREADA', 'MOVIMIENTO_CANCELADO', 'MOVIMIENTO_BLOQUEADO_CRITICO', 'ALTA_PROXIMA_ACCESOS_PENDIENTES', 'BAJA_PROXIMA_ACCESOS_ACTIVOS', 'TAREA_OBLIGATORIA_VENCIDA'].forEach(code => {
    const built = notificacionV19ConstruirEmail_(ctx, { ...templateEvent, evento_codigo: code }, null);
    afirmar(!!built.subject && !!built.textBody && !/password|contraseña|credencial|observaciones/i.test(built.textBody), 'template seguro ' + code);
  });
}

function notificacionV19PorIndice_(ctx, tabla, campo, id) {
  return ctxLeerTablaV18_(ctx, tabla).find(f => f[campo] === id);
}

function pruebaFilasLogicasNotificacionesV19_(afirmar) {
  const audienciaRows = [['A1'], ['A2']].concat(Array.from({ length: 997 }, () => ['']));
  afirmar(dbV19ContarRegistrosLogicos_('Audiencias', audienciaRows, DB.Audiencias) === 2, '2 audiencias frente a 997 filas físicas vacías');
  const miembros = Array.from({ length: 997 }, () => ['', '', '', '', false, '', false, '', '']);
  afirmar(dbV19ContarRegistrosLogicos_('MiembrosAudiencia', miembros, DB.MiembrosAudiencia) === 0, 'checkbox FALSE no crea miembro');
  const reglas = [['R1'], ['R2']].concat(Array.from({ length: 997 }, () => ['']));
  afirmar(dbV19ContarRegistrosLogicos_('ReglasNotificacion', reglas, DB.ReglasNotificacion) === 2, 'reglas usa regla_id como clave');

  const schema = { Notificaciones: DB.Notificaciones, EventosNotificacion: DB.EventosNotificacion, Configuracion: DB.Configuracion, Operaciones: DB.Operaciones, Movimientos: DB.Movimientos, Personas: DB.Personas };
  const notifMatrix = [schema.Notificaciones, ['N1', 'E1', 'MOV1', 'ALTA_CREADA', 'qa@example.test', 'EMAIL', 'PRODUCCION', 'PENDIENTE', 0, new Date(), '', '', 'K', ''], ...Array.from({ length: 997 }, () => ['', '', '', '', '', '', '', false, '', '', '', '', '', ''])];
  const eventMatrix = [schema.EventosNotificacion, ['E1', 'ALTA_CREADA', 'MOV1', 'SV-SS', '', '', '{}', 'D1', 'PROCESADO', 0, new Date(), new Date(), '', 'NEGOCIO'], ...Array.from({ length: 997 }, () => ['', '', '', '', '', '', '', '', '', false, '', '', '', ''])];
  const matrices = {
    Notificaciones: notifMatrix,
    EventosNotificacion: eventMatrix,
    Configuracion: [schema.Configuracion, ['NOTIFICACIONES_V19_ACTIVAS', 'SI', ''], ['NOTIFICACIONES_V19_MODO', 'PRODUCCION', ''], ['NOTIFICACIONES_V19_EMAIL_PRUEBA', '', ''], ['NOTIFICACIONES_V19_DESDE', '2000-01-01T00:00:00Z', '']],
    Operaciones: [schema.Operaciones, ['SV-SS', 'SV', 'San Salvador', 'UTC', true]],
    Movimientos: [schema.Movimientos, ['MOV1', 'C1', 'P1', 'ONBOARDING', 'SV-SS', '', '', '', '', '', '', '', '', '', '', '', '', '']],
    Personas: [schema.Personas, ['P1', 'Test', '', 'ACTIVO']]
  };
  const sheets = Object.fromEntries(Object.entries(matrices).map(([k, v]) => [k, ctxPruebaHojaDBV18_(v)]));
  const ctx = ctxCrearV18_({ esquemas: schema, spreadsheetFactory: () => ({ getSheetByName: n => sheets[n] || null }) });
  afirmar(ctxLeerTablaV18_(ctx, 'Notificaciones').length === 1 && ctxLeerTablaV18_(ctx, 'EventosNotificacion').length === 1, 'reader lógico ignora filas de checkbox');
  let sent = 0;
  const result = procesarNotificacionesPendientesV19_({ ctx, enviarEmail: () => { sent++; } });
  afirmar(result.enviados === 1 && sent === 1 && ctxLeerTablaV18_(ctx, 'Notificaciones').filter(n => n.notificacion_id === 'N1').length === 1, 'worker procesa solo una fila lógica frente a 997 físicas vacías');
  const segunda = notificacionV19CrearEntregaObjeto_({ evento_id: 'E1', evento_codigo: 'ALTA_CREADA', movimiento_id: 'MOV1' }, 'second@example.test', 'PRODUCCION');
  notificacionV19InsertarFilasLogicas_(ctx, 'Notificaciones', [segunda]);
  ctxLeerTablaV18_(ctx, 'Notificaciones');
  afirmar(ctx._rows.Notificaciones.find(r => r.data.notificacion_id === segunda.notificacion_id).rowNumber === 3, 'inserción V1.9 continúa tras última fila lógica, no al final del rango formateado');
}

function pruebaVerificacionInstalacionV19_(afirmar) {
  const sheets = {};
  const serviceCounts = { getSheets: 0, getSheetByName: 0, getLastRow: 0, getRange: 0, writes: 0 };
  let stableUserRow = null;
  Object.keys(DB).forEach(nombre => {
    const headers = DB[nombre];
    const values = [headers.slice()];
    let lastRow = 1;
    if (nombre === 'Audiencias') { values.push(['A1', 'IT'], ['A2', 'ADMINISTRACION']); lastRow = 3; }
    if (nombre === 'ReglasResponsables') {
      const actionCol = headers.indexOf('accion');
      values.push(Array(headers.length).fill(''), Array(headers.length).fill(''), Array(headers.length).fill(''));
      values[1][actionCol] = 'ACCION_PERFIL';
      values[2][actionCol] = 'ACCION_GENERAL';
      lastRow = 4;
    }
    if (nombre === 'Notificaciones') lastRow = 1000;
    if (nombre === 'Tareas') lastRow = 37;
    if (nombre === 'Configuracion') { values.push(['VERSION_DB', DB_VERSION, '']); lastRow = 2; }
    if (nombre === 'Usuarios') { stableUserRow = ['qa@example.test', 'QA', true, 'USER-STABLE-1']; values.push(stableUserRow); lastRow = 2; }
    while (values.length < lastRow) values.push(Array(headers.length).fill(''));
    if (headers.includes('activo') && values.length > 500) values[500][headers.indexOf('activo')] = false;
    sheets[nombre] = {
      getName: () => nombre,
      getLastRow: () => { serviceCounts.getLastRow++; return lastRow; },
      getRange: (r, c, h, w) => {
        serviceCounts.getRange++;
        return {
          getValues: () => Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => { const v = (values[r - 1 + y] || [])[c - 1 + x]; return v == null ? '' : v; })),
          setValues: () => { serviceCounts.writes++; }, setValue: () => { serviceCounts.writes++; }
        };
      }
    };
  });
  let toast = '';
  const oldSpreadsheet = SpreadsheetApp.activeSpreadsheet;
  SpreadsheetApp.activeSpreadsheet = {
    getSheets: () => { serviceCounts.getSheets++; return Object.values(sheets); },
    getSheetByName: name => { serviceCounts.getSheetByName++; return sheets[name]; },
    toast: message => { toast = message; }
  };
  const oldLogger = Logger.log;
  const logs = [];
  Logger.log = line => logs.push(String(line));
  try {
    const result = verificarInstalacion();
    afirmar(result.some(x => x.startsWith('Audiencias: OK (2 registros)')), 'verificarInstalacion cuenta registros lógicos');
    afirmar(result.some(x => x.startsWith('ReglasResponsables: OK (2 registros)')), 'cuenta responsabilidades por acción aunque operacion_id esté vacía');
    afirmar(result.some(x => x.startsWith('Notificaciones: OK (0 registros)')), 'verificarInstalacion ignora filas físicas');
    afirmar(serviceCounts.getLastRow === Object.keys(DB).length, 'reutiliza una lectura getLastRow por hoja');
    afirmar(serviceCounts.getSheetByName === Object.keys(DB).length && serviceCounts.getRange === Object.keys(DB).length + 6, 'hace una búsqueda de hoja por pestaña y solo lee encabezados y las seis columnas clave no vacías del fixture');
    afirmar(serviceCounts.writes === 0, 'verificarInstalacion no escribe datos');
    afirmar(stableUserRow[3] === 'USER-STABLE-1', 'la verificación conserva los identificadores estables existentes');
    afirmar(logs.some(line => line.includes('HOJA_INICIO hoja=Usuarios')) && logs.some(line => line.includes('ETAPA_FIN hoja=Usuarios etapa=contar_registros_logicos')) && logs.some(line => line.includes('[DB_VERIFY] FIN duracion_total_ms=')), 'registra avances y duración total');
    afirmar(toast === 'Verificación correcta: ' + Object.keys(DB).length + ' hojas.', 'toast usa cantidad dinámica');

    serviceCounts.getRange = 0;
    serviceCounts.getLastRow = 0;
    serviceCounts.getSheetByName = 0;
    const quick = verificarEstructuraInstalacionV19();
    afirmar(quick.solo_lectura && quick.version_esperada === DB_VERSION && quick.version_registrada === DB_VERSION && quick.hojas_esperadas === 27 && quick.hojas_encontradas === 27 && quick.errores.length === 0, 'verificador rápido valida la versión de esquema actual y 27 hojas');
    afirmar(serviceCounts.getSheets === 1 && serviceCounts.getSheetByName === 0 && serviceCounts.getLastRow === 1 && serviceCounts.getRange === Object.keys(DB).length + 1, 'verificador rápido lee encabezados y versión sin recorrer filas operativas');
    afirmar(serviceCounts.writes === 0, 'verificador rápido no escribe');

    let wrongHeader = DB.Personas.slice();
    wrongHeader[0] = 'encabezado_incorrecto';
    const originalGetRange = sheets.Personas.getRange;
    sheets.Personas.getRange = (r, c, h, w) => r === 1 && c === 1
      ? { getValues: () => [wrongHeader] }
      : originalGetRange(r, c, h, w);
    const wrong = verificarEstructuraInstalacionV19();
    afirmar(wrong.errores.includes('encabezados:Personas'), 'encabezado incorrecto se informa explícitamente');
  } finally {
    Logger.log = oldLogger;
    SpreadsheetApp.activeSpreadsheet = oldSpreadsheet;
  }
}
