function pruebaCorreoSalidaEfectivaV19Pura() {
  const assert = (condition, message) => { if (!condition) throw new Error('Correo salida efectiva V1.9: ' + message); };
  const saved = {
    rows: ctxLeerTablaV18_, byId: notificacionV19PorId_, auth: authExigirAdminGlobal_, create: ctxCrearV18_,
    log: Logger.log, mail: MailApp.sendEmail, validate: notificacionV19SalidaValidarConfirmacionPersistida_,
    expected: notificacionV19SalidaEventoEsperado_, matches: notificacionV19SalidaCoincideEvento_,
    writeRange: ctxEscribirRangoV18_, insertRows: ctxInsertarFilasV18_
  };
  const movement = { movimiento_id: 'M-SAMPLE', codigo: 'OFF-2026-0002', persona_id: 'P-1', tipo: 'OFFBOARDING',
    operacion_id: 'SV-SS', puesto_id: 'PUESTO-1', departamento_id: 'DEP-1',
    procedimiento_snapshot_json: JSON.stringify({ schema: 1, perfil_proceso_id: 'PP-SV-SS', operacion_id: 'SV-SS', tipo_movimiento: 'OFFBOARDING' }),
    fecha_salida_real_confirmada: '2026-11-08', salida_efectiva_confirmada_por_usuario_id: 'U-HR',
    salida_efectiva_confirmada_por_email: 'hr@example.test', salida_efectiva_confirmada_at: '2026-11-08T15:00:00.000Z' };
  const confirmationId = 'SEV19:CONFIRMADA:M-SAMPLE';
  const confirmationData = { fecha_salida_real: '2026-11-08', usuario_id: 'U-HR', email: 'hr@example.test', persona_id: 'P-1',
    confirmado_at: '2026-11-08T15:00:00.000Z', estado_laboral_persona_antes: 'ACTIVO', estado_laboral_persona_despues: 'INACTIVO' };
  const event = { evento_id: 'EV19:SALIDA_EFECTIVA:M-SAMPLE', evento_codigo: 'SALIDA_EFECTIVA_CONFIRMADA', movimiento_id: 'M-SAMPLE',
    operacion_id: 'SV-SS', dedupe_key: 'NEGOCIO:SALIDA_EFECTIVA:M-SAMPLE', origen: 'NEGOCIO', estado: 'PROCESADO',
    datos_json: JSON.stringify({ confirmacion_id: confirmationId, fecha_salida_real: '2026-11-08', confirmado_at: confirmationData.confirmado_at,
      confirmado_por_usuario_id: 'U-HR', confirmado_por_email: 'hr@example.test', continuidad_estado_resumen: 'SIN_SOLICITUD' }) };
  const tables = {
    Movimientos: [movement], Personas: [{ persona_id: 'P-1', nombre_completo: 'Ana <script>alert("x")</script> O\'Neil', estado_laboral: 'INACTIVO' }],
    Operaciones: [{ operacion_id: 'SV-SS', nombre: 'San Salvador', activa: true, zona_horaria: 'America/El_Salvador' }],
    Catalogos: [{ tipo: 'PUESTO', codigo: 'PUESTO-1', nombre: 'Analista & soporte' }, { tipo: 'DEPARTAMENTO', codigo: 'DEP-1', nombre: 'Tecnología' }],
    Tareas: [{ tarea_id: 'T-IT-1', movimiento_id: 'M-SAMPLE', codigo_catalogo: 'OFF-017', descripcion: 'Verificar accesos <pendientes>', responsable_rol: 'IT', estado: 'BLOQUEADA' },
      { tarea_id: 'T-OPS-1', movimiento_id: 'M-SAMPLE', codigo_catalogo: 'OFF-018', responsable_rol: 'RRHH', estado: 'PENDIENTE' }],
    ContinuidadAccesos: [], PersonasUnused: [],
    Auditoria: [{ evento_id: confirmationId, fecha_hora: new Date('2026-11-08T15:00:00.000Z'), usuario: 'hr@example.test', entidad: 'MOVIMIENTO',
      entidad_id: 'M-SAMPLE', accion: 'CONFIRMAR_SALIDA_EFECTIVA', valor_nuevo: JSON.stringify(confirmationData) }],
    EventosNotificacion: [event], Notificaciones: [],
    Configuracion: [{ clave: 'NOTIFICACIONES_V19_MODO', valor: 'PRUEBA' }, { clave: 'NOTIFICACIONES_V19_EMAIL_PRUEBA', valor: 'jaime.campos@prohygiene.com' }]
  };
  let logs = 0, writes = 0, mailCalls = 0, adminChecks = 0;
  const mailMessages = [];
  try {
    ctxLeerTablaV18_ = (_ctx, table) => tables[table] || [];
    notificacionV19PorId_ = (_ctx, table, field, value) => (tables[table] || []).find(row => row[field] === value) || null;
    authExigirAdminGlobal_ = () => { adminChecks++; return { usuario_id: 'ADMIN' }; };
    ctxCrearV18_ = () => ({ fixture: true });
    Logger.log = () => { logs++; };
    MailApp.sendEmail = message => { mailCalls++; mailMessages.push(message); };
    ctxEscribirRangoV18_ = () => { writes++; throw new Error('Preview attempted a write'); };
    ctxInsertarFilasV18_ = () => { writes++; throw new Error('Preview attempted to insert rows'); };
    const content = notificacionV19ConstruirEmail_({}, event, { modo: 'PRUEBA' });
    assert(content.subject.startsWith('[PRUEBA][IT] · Salida confirmada · OFF-2026-0002 · San Salvador'), 'asunto de prueba, código y operación: ' + content.subject);
    assert(content.subject.length < 100 && !/[\r\n]/.test(content.subject), 'asunto corto y sin inyección de encabezados');
    assert(content.textBody.includes('8 de noviembre de 2026') && content.htmlBody.includes('8 de noviembre de 2026'), 'fecha completa y equivalente');
    assert(content.textBody.includes('Por resolver: 2') && content.textBody.includes('Pendientes: 1 · En proceso: 0 · Bloqueadas: 1') &&
      content.textBody.includes('Completadas: 0'), 'total por resolver y desglose incluye bloqueadas cuando los otros estados son cero');
    assert(content.textBody.indexOf('ACCIÓN REQUERIDA POR IT') < content.textBody.indexOf('INFORMACIÓN DEL MOVIMIENTO') &&
      content.textBody.indexOf('TAREAS AL CONSULTAR') < content.textBody.indexOf('TAREAS IT POR RESOLVER'), 'acción aparece antes de la ficha y del listado');
    assert(content.textBody.includes('TAREAS AL CONSULTAR (') && content.textBody.includes('(America/El_Salvador)'), 'hora de consulta es legible y muestra la zona operativa');
    assert(notificacionV19CorreoFechaHoraZona_(new Date('2026-11-10T12:00:00.000Z'), tables.Operaciones[0]) ===
      '10 de noviembre de 2026, 06:00 (America/El_Salvador)', 'fecha/hora fija usa correctamente la zona de El Salvador');
    assert(content.htmlBody.includes('table-layout:fixed') && content.htmlBody.includes('overflow-wrap:anywhere') &&
      content.htmlBody.includes('word-break:break-word'), 'ficha y textos dinámicos pueden envolver en móvil');
    assert(content.htmlBody.includes('&lt;script&gt;') && !content.htmlBody.includes('<script>'), 'escape de contenido HTML');
    assert(content.htmlBody.includes('PRUEBA') && content.textBody.includes('no se usa la audiencia real'), 'aviso de modo prueba');
    assert(content.textBody.includes('Revise los accesos asociados') && content.htmlBody.includes('Revise los accesos asociados') &&
      (content.textBody.match(/Revise los accesos asociados/g) || []).length === 1 && (content.htmlBody.match(/Revise los accesos asociados/g) || []).length === 1,
      'texto y HTML mantienen una única instrucción de IT');
    assert(!content.textBody.includes('Fuentes:') && !content.htmlBody.includes('Fuentes:') && !content.textBody.includes('UUID'), 'sin metadatos internos');
    const originalCode = movement.codigo, originalName = tables.Personas[0].nombre_completo;
    movement.codigo = 'OFF-2026-0002\r\nBcc: attacker@example.test';
    tables.Personas[0].nombre_completo = 'Colaborador ' + 'NombreLargo '.repeat(80);
    const longContent = notificacionV19ConstruirCorreoSalidaEfectiva_({}, event, { modo: 'PRUEBA' });
    assert(!/[\r\n]/.test(longContent.subject) && longContent.subject.length <= 160,
      'nombre largo no alarga asunto y datos del código no inyectan encabezados');
    assert(longContent.htmlBody.includes('NombreLargo') && longContent.htmlBody.includes('overflow-wrap:anywhere') &&
      longContent.textBody.includes('NombreLargo'), 'nombre extenso se conserva y el HTML ofrece ajuste de línea');
    movement.codigo = originalCode; tables.Personas[0].nombre_completo = originalName;
    const prod = notificacionV19ConstruirCorreoSalidaEfectiva_({}, event, { modo: 'PRODUCCION' });
    assert(prod.subject.startsWith('[IT] ') && !prod.subject.includes('[PRUEBA]'), 'asunto de producción sin prefijo de prueba');
    const unavailable = notificacionV19ConstruirCorreoSalidaEfectiva_({}, { ...event, datos_json: '{}' }, { modo: 'PRUEBA' });
    assert(!unavailable.textBody.includes('Fecha real de salida confirmada:'), 'no sustituye fecha prevista por confirmada');
    const noTasks = notificacionV19CorreoEstadoTareas_({ context: true }, 'M-NONE', tables.Operaciones[0], new Date('2026-11-10T12:00:00Z'));
    assert(noTasks.disponible && noTasks.pendientes === 0 && noTasks.bloqueadas === 0, 'cero tareas');
    tables.Tareas.push({ tarea_id: 'T-BAD', movimiento_id: 'M-BAD', estado: 'DESCONOCIDO' });
    const unknownTasks = notificacionV19CorreoEstadoTareas_({ context: true }, 'M-BAD', tables.Operaciones[0], new Date('2026-11-10T12:00:00Z'));
    assert(!unknownTasks.disponible, 'estado de tarea desconocido omite el snapshot completo');
    notificacionV19EnviarEmail_({ canal: 'EMAIL', modo: 'PRUEBA', destinatario: 'jaime.campos@prohygiene.com' }, content, {});
    assert(mailMessages.length === 1 && mailMessages[0].body === content.textBody && mailMessages[0].htmlBody === content.htmlBody &&
      !mailMessages[0].cc && !mailMessages[0].bcc, 'MailApp recibe texto y HTML con destinatario único');
    const mailCountBeforePreview = mailCalls;
    ctxLeerTablaV18_ = (_ctx, table) => table === 'Movimientos' ? [movement] : table === 'EventosNotificacion' ? [event] :
      table === 'Notificaciones' ? [] : table === 'Personas' ? tables.Personas : table === 'Operaciones' ? tables.Operaciones :
      table === 'Catalogos' ? tables.Catalogos : table === 'Tareas' ? tables.Tareas : table === 'ContinuidadAccesos' ? [] :
      table === 'Auditoria' ? tables.Auditoria : table === 'Configuracion' ? tables.Configuracion : [];
    notificacionV19SalidaValidarConfirmacionPersistida_ = () => ({ estado: 'CONFIRMACION_COMPLETA' });
    notificacionV19SalidaEventoEsperado_ = () => event;
    notificacionV19SalidaCoincideEvento_ = () => true;
    const preview = previsualizarCorreoSalidaEfectivaV19();
    assert(preview.solo_lectura && preview.mailapp_invocado === false && preview.errores.length === 0, 'preview completes read-only');
    assert(preview.texto_plano.includes('Por resolver: 2') && preview.texto_plano.includes('Bloqueadas: 1') &&
      preview.html_tamano_caracteres > 0 && preview.url_disponible === false, 'preview includes requested summary');
    assert(adminChecks === 1 && logs === 1 && writes === 0 && mailCalls === mailCountBeforePreview, 'admin check, one compact log, zero preview writes or mail');
    authExigirAdminGlobal_ = () => { throw new Error('ADMIN requerido'); };
    let denied = false; try { previsualizarCorreoSalidaEfectivaV19(); } catch (_) { denied = true; }
    assert(denied && logs === 1 && mailCalls === mailCountBeforePreview, 'non-ADMIN rejected before reads/logging/mail');
    assert(notificacionV19CorreoFechaCompleta_('2026-03-01', { zona_horaria: 'America/El_Salvador' }) === '1 de marzo de 2026' &&
      notificacionV19CorreoFechaCompleta_('2026-02-30', { zona_horaria: 'America/El_Salvador' }) === '', 'date-only avoids UTC shift and rejects invalid dates');
  } finally {
    ctxLeerTablaV18_ = saved.rows; notificacionV19PorId_ = saved.byId; authExigirAdminGlobal_ = saved.auth;
    ctxCrearV18_ = saved.create; Logger.log = saved.log; MailApp.sendEmail = saved.mail;
    notificacionV19SalidaValidarConfirmacionPersistida_ = saved.validate;
    notificacionV19SalidaEventoEsperado_ = saved.expected;
    notificacionV19SalidaCoincideEvento_ = saved.matches;
    ctxEscribirRangoV18_ = saved.writeRange;
    ctxInsertarFilasV18_ = saved.insertRows;
  }
  return true;
}

function notificacionV19CorreoMuestraFixture_() {
  const sampleCtx = {};
  const event = { evento_id: 'EV19:SALIDA_EFECTIVA:DEMO', evento_codigo: 'SALIDA_EFECTIVA_CONFIRMADA', movimiento_id: 'M-DEMO', operacion_id: 'SV-SS',
    datos_json: JSON.stringify({ fecha_salida_real: '2026-10-27' }) };
  const originalRows = ctxLeerTablaV18_, originalById = notificacionV19PorId_, originalDate = Date;
  try {
    const NativeDate = Date;
    Date = class FixedDate extends NativeDate {
      constructor(...args) { super(...(args.length ? args : ['2026-11-10T12:00:00.000Z'])); }
      static now() { return NativeDate.parse('2026-11-10T12:00:00.000Z'); }
    };
    const records = { Movimientos: [{ movimiento_id: 'M-DEMO', codigo: 'OFF-2026-0002', persona_id: 'P-DEMO', tipo: 'OFFBOARDING',
      operacion_id: 'SV-SS', puesto_id: 'P-DEMO', departamento_id: 'D-DEMO' }],
      Personas: [{ persona_id: 'P-DEMO', nombre_completo: 'Persona Sintética de Muestra' }],
      Operaciones: [{ operacion_id: 'SV-SS', nombre: 'San Salvador', zona_horaria: 'America/El_Salvador' }],
      Catalogos: [{ tipo: 'PUESTO', codigo: 'P-DEMO', nombre: 'Analista de soporte' }, { tipo: 'DEPARTAMENTO', codigo: 'D-DEMO', nombre: 'Tecnología' }],
      Tareas: [{ tarea_id: 'T-DEMO', movimiento_id: 'M-DEMO', codigo_catalogo: 'OFF-017', descripcion: 'Verificar accesos pendientes', responsable_rol: 'IT', estado: 'BLOQUEADA' }] };
    ctxLeerTablaV18_ = (_ctx, table) => records[table] || [];
    notificacionV19PorId_ = (_ctx, table, field, value) => (records[table] || []).find(row => row[field] === value) || null;
    return notificacionV19ConstruirCorreoSalidaEfectiva_(sampleCtx, event, { modo: 'PRUEBA' }).htmlBody;
  } finally { ctxLeerTablaV18_ = originalRows; notificacionV19PorId_ = originalById; Date = originalDate; }
}
