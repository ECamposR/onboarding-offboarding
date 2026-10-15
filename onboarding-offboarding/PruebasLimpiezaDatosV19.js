function pruebaLimpiezaDatosV19Pura() {
  const estadoInicial = limpiezaFixtureV19_({
    Personas: [['P-1', 'Persona prueba', '', 'ACTIVO'], ['', '', '', false]],
    Movimientos: [['M-1', 'C-1', 'P-1', 'ONBOARDING'], ['', '', '', false]],
    Tareas: [['T-1', 'M-1'], ['', '', '', false]],
    Accesos: [['A-1', 'P-1']], Activos: [['AS-1', 'P-1']],
    Auditoria: [['EV-1']], Notificaciones: [['N-1']], EventosNotificacion: [['E-1']], Alertas: [['AL-1']],
    Configuracion: [
      ['NOTIFICACIONES_V19_ACTIVAS', 'NO', 'flag'], ['ALERTAS_V19_ACTIVAS', 'NO', 'flag'],
      ['ESTADOS_LABORALES_V19_AUTO', 'NO', 'flag'],
      ['PROCEDIMIENTOS_V19_ACTIVO', 'NO', 'flag'],
      ['NOTIFICACIONES_V19_DESDE', '2026-12-31', 'corte'],
      ['NOTIFICACIONES_V19_EMAIL_PRUEBA', 'qa@example.test', 'test email'],
      ['ALERTAS_V19_MOVIMIENTO_PRUEBA', 'MOV-TEMP-1', 'referencia temporal'],
      ['ESTADOS_LABORALES_V19_MOVIMIENTO_PRUEBA', 'MOV-TEMP-2', 'referencia temporal']
    ],
    MiembrosAudiencia: [['MI-1', 'AUD-IT', 'IT', 'it@example.test', 'GLOBAL', '', true]],
    Plantillas: [['PL-1', 'ON-001', 1, 'ONBOARDING']],
    ReglasResponsables: [['SV-SS', 'ASIGNAR_EQUIPO', 'IT', false]]
  });
  const sinEscrituras = estadoInicial.getSheets().map(h => h._clearContentCalls).join(',');
  const previo = limpiezaDatosV19Previsualizar_(estadoInicial, true);
  limpiezaAfirmarV19_(previo.dryRun && previo.listo_para_limpiar && previo.total_registros === 9,
    'previsualización cuenta únicamente filas con clave lógica y respeta flags/triggers apagados');
  limpiezaAfirmarV19_(previo.hojas_a_limpiar.Personas === 1 && previo.hojas_a_limpiar.Movimientos === 1 &&
    previo.hojas_a_limpiar.Tareas === 1 && previo.hojas_a_limpiar.EventosNotificacion === 1,
  'conteo ignora filas físicas con checkbox FALSE y clave vacía');
  limpiezaAfirmarV19_(previo.referencias_temporales.length === 2 &&
    previo.referencias_temporales.every(r => r.referencias_temporales_por_limpiar), 'previsualiza las dos referencias temporales');
  limpiezaAfirmarV19_(previo.hojas_preservadas === Object.keys(DB).length - LIMPIEZA_DATOS_V19_TABLAS.length && previo.lista_hojas_preservadas.includes('MiembrosAudiencia') &&
    previo.lista_hojas_preservadas.includes('Configuracion') && !previo.lista_hojas_preservadas.includes('Personas'),
  'previsualización lista explícitamente las doce hojas que se conservarán');
  limpiezaAfirmarV19_(estadoInicial.getSheets().map(h => h._clearContentCalls).join(',') === sinEscrituras,
    'previsualización no ejecuta clearContent ni modifica hojas');
  limpiezaAfirmarV19_(limpiezaDatosV19ContarLogicos_(estadoInicial.getSheetByName('Personas'), DB.Personas) === 1,
    'checkbox false no es clave lógica de una Persona');
  limpiezaAfirmarV19_(!limpiezaDatosV19Previsualizar_(estadoInicial, false).listo_para_limpiar,
    'usuario sin administrador global no queda autorizado para previsualizar');
  limpiezaAfirmarV19_(!limpiezaDatosV19EsAdmin_({ permisos: [{ rol: 'IT', operacion_id: '*' }] }) &&
    limpiezaDatosV19EsAdmin_({ permisos: [{ rol: 'ADMIN', operacion_id: '*' }] }),
  'solo el rol ADMIN con alcance global pasa la autorización');

  const flags = [
    ['NOTIFICACIONES_V19_ACTIVAS', 'SI'], ['ALERTAS_V19_ACTIVAS', 'SI'], ['ESTADOS_LABORALES_V19_AUTO', 'SI'], ['PROCEDIMIENTOS_V19_ACTIVO', 'SI']
  ];
  flags.forEach(([clave, valor]) => {
    const config = [
      ['NOTIFICACIONES_V19_ACTIVAS', 'NO', ''], ['ALERTAS_V19_ACTIVAS', 'NO', ''], ['ESTADOS_LABORALES_V19_AUTO', 'NO', ''], ['PROCEDIMIENTOS_V19_ACTIVO', 'NO', '']
    ];
    config.find(row => row[0] === clave)[1] = valor;
    const ss = limpiezaFixtureV19_({ Configuracion: config });
    limpiezaAfirmarV19_(!limpiezaDatosV19Previsualizar_(ss, true).listo_para_limpiar,
      clave + ' activa bloquea antes de cualquier escritura');
    let locks = 0;
    const bloqueada = limpiezaDatosV19Ejecutar_(ss, {
      lockFactory: () => { locks++; return { tryLock: () => true, releaseLock: () => {} }; },
      obtenerSpreadsheet: () => ss
    });
    limpiezaAfirmarV19_(!bloqueada.ok && locks === 0 && ss.getSheets().every(h => h._clearContentCalls === 0),
      clave + ' activa bloquea también la ejecución real antes del lock y de cualquier borrado');
  });

  const triggersOriginales = typeof ScriptApp === 'undefined' ? null : ScriptApp;
  globalThis.ScriptApp = { getProjectTriggers: () => [{ getHandlerFunction: () => NOTIFICACION_V19_TRIGGER_DIARIO }] };
  const conTrigger = limpiezaFixtureV19_();
  limpiezaAfirmarV19_(!limpiezaDatosV19Previsualizar_(conTrigger, true).listo_para_limpiar,
    'trigger V1.9 activo bloquea la operación');
  const bloqueoTrigger = limpiezaDatosV19Ejecutar_(conTrigger, {
    lockFactory: () => ({ tryLock: () => true, releaseLock: () => {} }), obtenerSpreadsheet: () => conTrigger
  });
  limpiezaAfirmarV19_(!bloqueoTrigger.ok && conTrigger.getSheets().every(h => h._clearContentCalls === 0),
    'trigger V1.9 bloquea sin modificar hojas');
  if (triggersOriginales) globalThis.ScriptApp = triggersOriginales;
  else delete globalThis.ScriptApp;

  const sinHoja = limpiezaFixtureV19_();
  sinHoja._sheets = sinHoja._sheets.filter(s => s.getName() !== 'Activos');
  limpiezaAfirmarV19_(!limpiezaDatosV19Previsualizar_(sinHoja, true).estructura_correcta,
    'hoja esperada ausente bloquea la operación');
  const schemaDesconocido = limpiezaFixtureV19_();
  schemaDesconocido.getSheetByName('Activos')._rows[0][0] = 'id_inesperado';
  limpiezaAfirmarV19_(!limpiezaDatosV19Previsualizar_(schemaDesconocido, true).estructura_correcta,
    'header desconocido bloquea la operación');

  const spreadsheetAppOriginal = SpreadsheetApp.activeSpreadsheet;
  const flushOriginal = SpreadsheetApp.flush;
  SpreadsheetApp.activeSpreadsheet = estadoInicial;
  SpreadsheetApp.flush = () => {};
  const lock = { tryLock: () => true, releaseLock: () => {} };
  try {
    const ejecutado = limpiezaDatosV19Ejecutar_(estadoInicial, {
      lockFactory: () => lock, obtenerSpreadsheet: () => estadoInicial
    });
    limpiezaAfirmarV19_(ejecutado.ok && ejecutado.hojas_limpiadas.length === 9 &&
      Object.values(ejecutado.conteos_finales).every(n => n === 0), 'limpieza real fixture deja las nueve hojas vacías');
    limpiezaAfirmarV19_(estadoInicial.getSheetByName('Personas')._clearContentCalls === 1 &&
      estadoInicial.getSheetByName('Personas')._validationsPreserved, 'clearContent preserva validaciones y no borra estructura');
    const config = estadoInicial.getSheetByName('Configuracion')._rows;
    const conf = Object.fromEntries(config.slice(1).map(r => [r[0], r[1]]));
    limpiezaAfirmarV19_(conf.NOTIFICACIONES_V19_DESDE === '2026-12-31' &&
      conf.NOTIFICACIONES_V19_EMAIL_PRUEBA === 'qa@example.test' && conf.NOTIFICACIONES_V19_ACTIVAS === 'NO',
    'Configuracion, flags, corte y email de prueba se preservan');
    limpiezaAfirmarV19_(conf.ALERTAS_V19_MOVIMIENTO_PRUEBA === '' &&
      conf.ESTADOS_LABORALES_V19_MOVIMIENTO_PRUEBA === '', 'solo referencias temporales quedan vacías');
    limpiezaAfirmarV19_(estadoInicial.getSheetByName('MiembrosAudiencia')._rows.length === 2 &&
      estadoInicial.getSheetByName('Plantillas')._rows.length === 2 &&
      estadoInicial.getSheetByName('ReglasResponsables')._rows.length === 2,
    'miembros, plantillas y reglas de responsables se preservan');
    const segunda = limpiezaDatosV19Ejecutar_(estadoInicial, {
      lockFactory: () => lock, obtenerSpreadsheet: () => estadoInicial
    });
    limpiezaAfirmarV19_(segunda.ok && segunda.hojas_limpiadas.length === 9 &&
      Object.values(segunda.conteos_finales).every(n => n === 0), 'segunda ejecución es idempotente');
  } finally {
    SpreadsheetApp.activeSpreadsheet = spreadsheetAppOriginal;
    SpreadsheetApp.flush = flushOriginal;
  }

  const parcial = limpiezaFixtureV19_({ Personas: [['P-PART', 'Prueba', '', 'ACTIVO']], EventosNotificacion: [['E-PART']] });
  let fallarUna = true;
  parcial.getSheetByName('EventosNotificacion')._clearHook = () => {
    if (fallarUna) { fallarUna = false; throw new Error('fallo simulado'); }
  };
  SpreadsheetApp.activeSpreadsheet = parcial;
  SpreadsheetApp.flush = () => {};
  try {
    const fallo = limpiezaDatosV19Ejecutar_(parcial, { lockFactory: () => lock, obtenerSpreadsheet: () => parcial });
    limpiezaAfirmarV19_(!fallo.ok && fallo.hojas_limpiadas.includes('Notificaciones') &&
      fallo.hojas_pendientes.includes('EventosNotificacion') && fallo.reejecucion_segura,
    'fallo intermedio informa progreso y permite reejecución');
    const reintento = limpiezaDatosV19Ejecutar_(parcial, { lockFactory: () => lock, obtenerSpreadsheet: () => parcial });
    limpiezaAfirmarV19_(reintento.ok && Object.values(reintento.conteos_finales).every(n => n === 0),
      'reanudar una limpieza parcial termina sin perder configuración');
  } finally {
    SpreadsheetApp.activeSpreadsheet = spreadsheetAppOriginal;
    SpreadsheetApp.flush = flushOriginal;
  }
  return { ok: true, escrituras_de_previsualizacion: 0 };
}


function limpiezaFixtureV19_(datos) {
  const input = datos || {};
  const defaults = { ...input };
  if (!Object.prototype.hasOwnProperty.call(defaults, 'Configuracion')) defaults.Configuracion = [
    ['NOTIFICACIONES_V19_ACTIVAS', 'NO', ''], ['ALERTAS_V19_ACTIVAS', 'NO', ''], ['ESTADOS_LABORALES_V19_AUTO', 'NO', ''], ['PROCEDIMIENTOS_V19_ACTIVO', 'NO', '']
  ];
  const sheets = Object.keys(DB).map(nombre => {
    const rows = [DB[nombre].slice()];
    (defaults[nombre] || []).forEach(row => rows.push(row.slice()));
    return limpiezaHojaFixtureV19_(nombre, rows, DB[nombre].length);
  });
  return {
    _sheets: sheets,
    getId: () => 'dev-spreadsheet-fixture',
    getSheets() { return this._sheets; },
    getSheetByName(nombre) { return this._sheets.find(s => s.getName() === nombre) || null; }
  };
}


function limpiezaHojaFixtureV19_(nombre, rows, maxColumns) {
  return {
    _rows: rows, _clearContentCalls: 0, _validationsPreserved: true,
    getName: () => nombre,
    getMaxColumns: () => maxColumns,
    getLastRow() {
      for (let i = this._rows.length - 1; i >= 0; i--) {
        if (this._rows[i].some(v => v !== '' && v !== null && v !== undefined)) return i + 1;
      }
      return 1;
    },
    getRange(row, col, numRows, numCols) {
      const hoja = this;
      return {
        getValues() {
          return Array.from({ length: numRows }, (_, ri) =>
            Array.from({ length: numCols }, (_, ci) => {
              const fila = hoja._rows[row - 1 + ri] || [];
              return fila[col - 1 + ci] === undefined ? '' : fila[col - 1 + ci];
            })
          );
        },
        clearContent() {
          hoja._clearContentCalls++;
          if (hoja._clearHook) hoja._clearHook();
          for (let ri = 0; ri < numRows; ri++) {
            const fila = hoja._rows[row - 1 + ri] || (hoja._rows[row - 1 + ri] = []);
            for (let ci = 0; ci < numCols; ci++) fila[col - 1 + ci] = '';
          }
          return this;
        }
      };
    }
  };
}


function limpiezaAfirmarV19_(condicion, mensaje) {
  if (!condicion) throw new Error('Prueba limpieza V1.9 falló: ' + mensaje);
}
