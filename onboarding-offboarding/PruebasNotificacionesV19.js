function pruebaNotificacionesV19Pura() {
  const schema = {
    Operaciones: DB.Operaciones, Audiencias: DB.Audiencias,
    MiembrosAudiencia: DB.MiembrosAudiencia, ReglasNotificacion: DB.ReglasNotificacion,
    EventosNotificacion: DB.EventosNotificacion, Configuracion: DB.Configuracion,
    Movimientos: DB.Movimientos, Tareas: DB.Tareas, Personas: DB.Personas,
    Notificaciones: DB.Notificaciones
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
    EventosNotificacion: [schema.EventosNotificacion],
    Notificaciones: [schema.Notificaciones],
    Configuracion: [schema.Configuracion, ['NOTIFICACIONES_V19_ACTIVAS', 'NO', ''], ['NOTIFICACIONES_V19_MODO', 'PRUEBA', ''], ['NOTIFICACIONES_V19_EMAIL_PRUEBA', 'qa@example.test', '']],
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
  const diag = diagnosticarNotificacionesV19_(ctx);
  afirmar(diag.configuracion.activas === false && diag.configuracion.modo === 'PRUEBA' && diag.reglas.invalidas >= 1 && diag.miembros.invalidos === 1, 'diagnóstico');
  pruebaPipelineNotificacionesV19_(ctx, afirmar, invalid);
  pruebaFilasLogicasNotificacionesV19_(afirmar);
  pruebaVerificacionInstalacionV19_(afirmar);
  pruebaInstaladorNotificacionesV19_(afirmar);
  pruebaMigracionSchemaNotificacionesV19_(afirmar);
  return { ok: true };
}

function pruebaMigracionSchemaNotificacionesV19_(afirmar) {
  const legacy = ['notificacion_id', 'movimiento_id', 'tipo', 'destinatario', 'estado', 'intentos', 'creado_at', 'enviado_at', 'clave_deduplicacion', 'error'];
  const makeSheet = (name, headers, physicalRows) => {
    let cells = [headers.slice()];
    if (physicalRows) cells = cells.concat(physicalRows);
    let maxColumns = Math.max(26, headers.length);
    const sheet = {
      name, maxRows: 1000, filter: null, writes: 0,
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
        setValues(values) { sheet.writes++; values.forEach((line, y) => { while (cells.length <= row - 1 + y) cells.push([]); line.forEach((value, x) => { cells[row - 1 + y][col - 1 + x] = value; }); }); },
        clearDataValidations() {}, setDataValidation() {}, setNumberFormat() {}, createFilter() { sheet.filter = {}; },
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
  SpreadsheetApp.newDataValidation = () => ({ requireValueInList() { return this; }, requireCheckbox() { return this; }, setAllowInvalid() { return this; }, build() { return {}; } });
  SpreadsheetApp.flush = () => {};
  const runInstall = ss => { SpreadsheetApp.activeSpreadsheet = ss; instalarBaseDatos(); };
  try {
    // Reproduce el runtime: hojas V1.8/V1.9-A correctas y Notificaciones legacy vacía.
    const ss = makeSpreadsheet('Notificaciones', legacy);
    const config = ss.getSheetByName('Configuracion');
    config.getRange(2, 1, 4, 3).setValues([
      ['NOTIFICACIONES_V19_ACTIVAS', 'SI', 'valor conservado'],
      ['ALERTAS_V19_ACTIVAS', 'SI', 'valor manual'],
      ['ALERTA_ALTA_ACCESOS_DIAS_HABILES', 5, 'umbral manual'],
      ['ALERTAS_V19_MOVIMIENTO_PRUEBA', 'MOV-TEST', 'selección conservada']
    ]);
    runInstall(ss);
    afirmar(JSON.stringify(instaladorLeerEncabezados_(ss.getSheetByName('Notificaciones'))) === JSON.stringify(DB.Notificaciones), 'instalador migra schema V1.9-A vacío al actual');
    afirmar(instaladorContarFilasLogicas_(ss.getSheetByName('Notificaciones'), 'notificacion_id') === 0, 'migración vacía no crea entregas');
    afirmar(ss.getSheetByName('Configuracion').getRange(2, 1, 1, 3).getValues()[0][1] === 'SI', 'migración conserva configuración existente');
    const seedCounts = ['Audiencias', 'ReglasNotificacion', 'Configuracion'].map(n => instaladorContarFilasLogicas_(ss.getSheetByName(n), DB[n][0]));
    const configuracionFilas = ss.getSheetByName('Configuracion').getRange(2, 1, ss.getSheetByName('Configuracion').getLastRow() - 1, 3).getValues();
    afirmar(configuracionFilas.some(f => f[0] === 'ALERTAS_V19_ACTIVAS' && f[1] === 'SI') && configuracionFilas.some(f => f[0] === 'ALERTA_ALTA_ACCESOS_DIAS_HABILES' && Number(f[1]) === 5) && configuracionFilas.some(f => f[0] === 'ALERTA_BAJA_ACCESOS_DIAS_HABILES' && Number(f[1]) === 1), 'instalador conserva config V1.9-C existente y completa la faltante');
    afirmar(configuracionFilas.some(f => f[0] === 'ALERTAS_V19_MOVIMIENTO_PRUEBA' && f[1] === 'MOV-TEST'), 'instalador conserva movimiento de prueba existente');
    afirmar(instaladorContarFilasLogicas_(ss.getSheetByName('Alertas'), 'alerta_id') === 0 && instaladorContarFilasLogicas_(ss.getSheetByName('DiasNoLaborales'), 'dia_no_laboral_id') === 0, 'instalador no siembra alertas ni feriados');
    const ruleRows = ss.getSheetByName('ReglasNotificacion').getRange(2, 1, ss.getSheetByName('ReglasNotificacion').getLastRow() - 1, DB.ReglasNotificacion.length).getValues();
    afirmar(ruleRows.some(f => f[1] === 'ALTA_PROXIMA_ACCESOS_PENDIENTES' && f[2] === 'RESPONSABLE_ACCESOS' && f[6] === false) && ruleRows.some(f => f[1] === 'BAJA_PROXIMA_ACCESOS_ACTIVOS' && f[2] === 'RESPONSABLE_DESACTIVACION' && f[6] === false) && ruleRows.some(f => f[1] === 'TAREA_OBLIGATORIA_VENCIDA' && f[2] === 'RESPONSABLE_OPERATIVO' && f[6] === false), 'reglas nuevas se siembran desactivadas');
    runInstall(ss); runInstall(ss);
    afirmar(JSON.stringify(seedCounts) === JSON.stringify(['Audiencias', 'ReglasNotificacion', 'Configuracion'].map(n => instaladorContarFilasLogicas_(ss.getSheetByName(n), DB[n][0]))), 'segunda y tercera instalación no duplican semillas');
    const verifier = verificarDestino_(ss);
    afirmar(verifier.length === 0 && verificarDestinoEstrictamente_(ss) === undefined, 'schema actualizado pasa verificación estricta');
    const validacionFinal = verificarInstalacion();
    afirmar(validacionFinal.every(linea => !linea.includes(': ERROR')), 'verificarInstalacion reconoce la instalación migrada');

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
  return { ok: true };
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
    tarea_id: '', dedupe_key: codigo + ':' + suffix, datos_json: datos || {}
  });
  config('NOTIFICACIONES_V19_ACTIVAS', 'SI');
  config('NOTIFICACIONES_V19_MODO', 'PRODUCCION');
  const eventResult = crear('ALTA_CREADA', 'PIPE');
  const materializado = notificacionV19MaterializarEvento_(ctx, eventResult.evento);
  afirmar(materializado.ok && materializado.creadas === 8 && materializado.destinatarios_resueltos === 8, 'producción materializa ocho entregas deduplicadas');
  const repetido = notificacionV19MaterializarEvento_(ctx, eventResult.evento);
  afirmar(repetido.ok && repetido.ya_materializado && ctxLeerTablaV18_(ctx, 'Notificaciones').filter(n => n.evento_id === eventResult.evento.evento_id).length === 8, 'materialización idempotente');

  let llamadas = [];
  const lote1 = procesarNotificacionesPendientesV19_({ ctx, limite: 3, enviarEmail: (entrega, contenido) => llamadas.push({ entrega, contenido }) });
  afirmar(lote1.enviados === 3 && llamadas.length === 3 && llamadas.every(x => x.entrega.estado === 'ENVIANDO' && x.contenido.subject), 'worker reserva y envía lote limitado');
  let limiteCalls = 0;
  const lote2 = procesarNotificacionesPendientesV19_({ ctx, limite: 100, enviarEmail: () => { limiteCalls++; } });
  afirmar(lote2.enviados === 5 && limiteCalls === 5, 'worker termina entregas pendientes y limita lote máximo');
  afirmar(ctxLeerTablaV18_(ctx, 'Notificaciones').filter(n => n.evento_id === eventResult.evento.evento_id && n.estado === 'ENVIADA').length === 8, 'estado final ENVIADA');
  afirmar(procesarNotificacionesPendientesV19_({ ctx, enviarEmail: () => { throw new Error('already sent'); } }).enviados === 0, 'ENVIADA no vuelve a enviarse');

  config('NOTIFICACIONES_V19_MODO', 'PRUEBA');
  const testEvent = crear('MOVIMIENTO_CANCELADO', 'TEST');
  const testMaterializado = notificacionV19MaterializarEvento_(ctx, testEvent.evento);
  const testDelivery = ctxLeerTablaV18_(ctx, 'Notificaciones').find(n => n.evento_id === testEvent.evento.evento_id);
  afirmar(testMaterializado.ok && testMaterializado.destinatarios_resueltos === 8 && ctxLeerTablaV18_(ctx, 'Notificaciones').filter(n => n.evento_id === testEvent.evento.evento_id).length === 1 && testDelivery.destinatario === 'qa@example.test', 'PRUEBA reduce ocho destinatarios a una entrega controlada');
  const realHold = notificacionV19CrearEntregaObjeto_(testEvent.evento, 'real@example.test', 'PRODUCCION');
  ctxInsertarFilasV18_(ctx, 'Notificaciones', [realHold]);
  let pruebaCall;
  const workerTest = procesarNotificacionesPendientesV19_({ ctx, enviarEmail: (entrega, contenido) => { pruebaCall = { entrega, contenido }; } });
  afirmar(workerTest.enviados === 1 && pruebaCall.entrega.destinatario === 'qa@example.test' && pruebaCall.contenido.subject.startsWith('[PRUEBA]') && pruebaCall.contenido.textBody.includes('Destinatarios que se habrían resuelto: 8') && !/it\d*@example\.test|admin@example\.test|jefe@example\.test|rrhh@example\.test/.test(pruebaCall.contenido.textBody) && notificacionV19PorIndice_(ctx, 'Notificaciones', 'notificacion_id', realHold.notificacion_id).estado === 'PENDIENTE', 'correo de PRUEBA único, sin emails reales y sin tomar entregas PRODUCCION');
  notificacionV19ActualizarFila_(ctx, 'Notificaciones', 'notificacion_id', realHold.notificacion_id, { estado: 'DESCARTADA' });
  const manual = notificacionV19CrearPruebaManual_(ctx);
  afirmar(manual.modo === 'PRUEBA' && manual.entregas_creadas === 1 && notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', manual.evento_id).movimiento_id.startsWith('PRUEBA-V19-'), 'función manual solo materializa evento sintético de prueba');

  const eventNoRecipient = crear('BAJA_CREADA', 'SIN_DEST');
  const sinDest = notificacionV19MaterializarEvento_(ctx, eventNoRecipient.evento);
  afirmar(sinDest.ok && sinDest.creadas === 0 && notificacionV19PorId_(ctx, 'EventosNotificacion', 'evento_id', eventNoRecipient.evento.evento_id).estado === 'PROCESADO', 'evento sin destinatarios se procesa sin entrega');

  config('NOTIFICACIONES_V19_EMAIL_PRUEBA', '');
  const eventBadConfig = crear('ALTA_CREADA', 'CFG_BAD');
  const badConfig = notificacionV19MaterializarEvento_(ctx, eventBadConfig.evento);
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
  ['ALTA_CREADA', 'BAJA_CREADA', 'MOVIMIENTO_CANCELADO', 'MOVIMIENTO_BLOQUEADO_CRITICO', 'ALTA_PROXIMA_ACCESOS_PENDIENTES', 'BAJA_PROXIMA_ACCESOS_ACTIVOS', 'TAREA_OBLIGATORIA_VENCIDA'].forEach(code => {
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
  const eventMatrix = [schema.EventosNotificacion, ['E1', 'ALTA_CREADA', 'MOV1', 'SV-SS', '', '', '{}', 'D1', 'PENDIENTE', 0, new Date(), '', ''], ...Array.from({ length: 997 }, () => ['', '', '', '', '', '', '', '', '', false, '', '', ''])];
  const matrices = {
    Notificaciones: notifMatrix,
    EventosNotificacion: eventMatrix,
    Configuracion: [schema.Configuracion, ['NOTIFICACIONES_V19_ACTIVAS', 'SI', ''], ['NOTIFICACIONES_V19_MODO', 'PRODUCCION', ''], ['NOTIFICACIONES_V19_EMAIL_PRUEBA', '', '']],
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
  Object.keys(DB).forEach(nombre => {
    const headers = DB[nombre];
    const values = [headers.slice()];
    if (nombre === 'Audiencias') values.push(['A1', 'IT'], ['A2', 'ADMINISTRACION']);
    for (let i = values.length; i < 1000; i++) values.push(Array(headers.length).fill(''));
    if (headers.includes('activo')) values[500][headers.indexOf('activo')] = false;
    sheets[nombre] = {
      getLastRow: () => 1000,
      getRange: (r, c, h, w) => ({ getValues: () => Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => { const v = (values[r - 1 + y] || [])[c - 1 + x]; return v == null ? '' : v; })) })
    };
  });
  let toast = '';
  SpreadsheetApp.activeSpreadsheet = { getSheetByName: n => sheets[n], toast: message => { toast = message; } };
  const linesBefore = Logger.log;
  Logger.log = () => {};
  const result = verificarInstalacion();
  Logger.log = linesBefore;
  SpreadsheetApp.activeSpreadsheet = null;
  afirmar(result.some(x => x.startsWith('Audiencias: OK (2 registros)')), 'verificarInstalacion cuenta registros lógicos');
  afirmar(result.some(x => x.startsWith('Notificaciones: OK (0 registros)')), 'verificarInstalacion ignora filas físicas');
  afirmar(toast === 'Verificación correcta: ' + Object.keys(DB).length + ' hojas.', 'toast usa cantidad dinámica');
}
