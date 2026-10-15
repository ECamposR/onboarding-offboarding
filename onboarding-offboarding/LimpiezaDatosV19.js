const LIMPIEZA_DATOS_V19_ENTORNO = 'DESARROLLO';
const LIMPIEZA_DATOS_V19_TABLAS = [
  'Notificaciones', 'EventosNotificacion', 'Alertas', 'Accesos', 'Activos',
  'Tareas', 'Movimientos', 'Personas', 'Auditoria'
];
const LIMPIEZA_DATOS_V19_REFERENCIAS = [
  'ALERTAS_V19_MOVIMIENTO_PRUEBA', 'ESTADOS_LABORALES_V19_MOVIMIENTO_PRUEBA'
];
const LIMPIEZA_DATOS_V19_FLAGS = [
  'NOTIFICACIONES_V19_ACTIVAS', 'ALERTAS_V19_ACTIVAS', 'ESTADOS_LABORALES_V19_AUTO',
  'PROCEDIMIENTOS_V19_ACTIVO'
];
const LIMPIEZA_DATOS_V19_CLAVES = {
  Operaciones: 'operacion_id', Usuarios: 'email', Permisos: 'email',
  Catalogos: 'tipo+codigo', Personas: 'persona_id', Movimientos: 'movimiento_id',
  Tareas: 'tarea_id', Plantillas: 'plantilla_id', ReglasResponsables: 'operacion_id+accion',
  Sistemas: 'sistema_id', Accesos: 'acceso_id', Activos: 'asignacion_id',
  Auditoria: 'evento_id', Notificaciones: 'notificacion_id', Audiencias: 'audiencia_id',
  MiembrosAudiencia: 'miembro_id', ReglasNotificacion: 'regla_id',
  EventosNotificacion: 'evento_id', DiasNoLaborales: 'dia_no_laboral_id',
  Alertas: 'alerta_id', Configuracion: 'clave', PerfilesProceso: 'perfil_proceso_id',
  AjustesPlantillas: 'ajuste_id', ReglasHitos: 'regla_hito_id'
};


function previsualizarLimpiezaDatosPruebaV19() {
  const ctx = ctxCrearV18_({ metricas: false });
  const perfil = authPerfilContextoV18_(ctx);
  const ss = ctxSpreadsheetV18_(ctx);
  const resultado = limpiezaDatosV19Previsualizar_(ss, limpiezaDatosV19EsAdmin_(perfil));
  Logger.log(JSON.stringify(resultado, null, 2));
  return resultado;
}


function ejecutarLimpiezaDatosPruebaV19() {
  const ctx = ctxCrearV18_({ metricas: false });
  const perfil = authPerfilContextoV18_(ctx);
  if (!limpiezaDatosV19EsAdmin_(perfil)) {
    const resultado = { ok: false, bloqueos: ['Solo un administrador global puede ejecutar la limpieza.'], hojas_limpiadas: [], hojas_pendientes: LIMPIEZA_DATOS_V19_TABLAS.slice() };
    Logger.log(JSON.stringify(resultado, null, 2));
    return resultado;
  }
  const ss = ctxSpreadsheetV18_(ctx);
  const resultado = limpiezaDatosV19Ejecutar_(ss, {
    lockFactory: () => LockService.getScriptLock(),
    obtenerSpreadsheet: () => SpreadsheetApp.getActiveSpreadsheet()
  });
  Logger.log(JSON.stringify(resultado, null, 2));
  return resultado;
}


function limpiezaDatosV19EsAdmin_(perfil) {
  return onbEsAdmin_(perfil);
}


function limpiezaDatosV19Previsualizar_(ss, esAdmin) {
  if (!esAdmin) return {
    dryRun: true,
    entorno: LIMPIEZA_DATOS_V19_ENTORNO,
    estructura_correcta: false,
    seguridad_correcta: false,
    hojas_a_limpiar: {},
    total_registros: 0,
    hojas_preservadas: 0,
    referencias_temporales: [],
    triggers_v19: [],
    bloqueos: ['Solo un administrador global puede consultar la previsualización administrativa.'],
    advertencias: [],
    listo_para_limpiar: false
  };
  const bloqueos = [];
  const inspeccion = limpiezaDatosV19Inspeccionar_(ss);
  bloqueos.push(...inspeccion.bloqueos);
  return {
    dryRun: true,
    entorno: LIMPIEZA_DATOS_V19_ENTORNO,
    estructura_correcta: inspeccion.estructura_correcta,
    seguridad_correcta: inspeccion.seguridad_correcta,
    hojas_a_limpiar: inspeccion.conteos,
    total_registros: Object.values(inspeccion.conteos).reduce((a, n) => a + n, 0),
    hojas_preservadas: inspeccion.hojas_preservadas,
    lista_hojas_preservadas: inspeccion.lista_hojas_preservadas,
    referencias_temporales: inspeccion.referencias_temporales,
    triggers_v19: inspeccion.triggers,
    bloqueos,
    advertencias: ['La limpieza elimina de forma permanente los registros lógicos de prueba de las nueve hojas listadas.'],
    listo_para_limpiar: bloqueos.length === 0
  };
}


function limpiezaDatosV19Inspeccionar_(ss) {
  const bloqueos = [];
  const nombresEsperados = Object.keys(DB);
  const hojas = ss && typeof ss.getSheets === 'function' ? ss.getSheets() : [];
  const nombresActuales = hojas.map(h => h.getName());
  if (!ss) bloqueos.push('No se encontró el Spreadsheet vinculado.');
  if (nombresActuales.length !== nombresEsperados.length ||
      nombresEsperados.some(n => !nombresActuales.includes(n))) {
    bloqueos.push('El Spreadsheet no coincide exactamente con las ' + nombresEsperados.length + ' hojas esperadas.');
  }

  let estructuraCorrecta = true;
  nombresEsperados.forEach(nombre => {
    const hoja = ss && ss.getSheetByName(nombre);
    if (!hoja) {
      estructuraCorrecta = false;
      bloqueos.push('Falta la hoja ' + nombre + '.');
      return;
    }
    const headers = DB[nombre];
    if (hoja.getMaxColumns() < headers.length) {
      estructuraCorrecta = false;
      bloqueos.push('La hoja ' + nombre + ' tiene menos columnas que el esquema esperado.');
      return;
    }
    const actuales = hoja.getRange(1, 1, 1, headers.length).getValues()[0];
    if (JSON.stringify(actuales) !== JSON.stringify(headers)) {
      estructuraCorrecta = false;
      bloqueos.push('Los encabezados de ' + nombre + ' no coinciden con DB.');
    }
  });

  const conteos = {};
  LIMPIEZA_DATOS_V19_TABLAS.forEach(nombre => {
    const hoja = ss && ss.getSheetByName(nombre);
    conteos[nombre] = hoja ? limpiezaDatosV19ContarLogicos_(hoja, DB[nombre]) : 0;
  });
  const config = ss && ss.getSheetByName('Configuracion');
  const configFilas = config ? limpiezaDatosV19FilasTabla_(config, DB.Configuracion) : [];
  const claves = new Map();
  configFilas.forEach(f => {
    const key = String(f.clave || '').trim();
    if (!key) return;
    claves.set(key, (claves.get(key) || 0) + 1);
  });
  LIMPIEZA_DATOS_V19_FLAGS.forEach(clave => {
    const coincidencias = configFilas.filter(f => String(f.clave || '').trim() === clave);
    if (coincidencias.length !== 1) {
      bloqueos.push('La configuración ' + clave + ' falta o está duplicada.');
      return;
    }
    if (String(coincidencias[0].valor || '').trim().toUpperCase() !== 'NO') {
      bloqueos.push('La configuración ' + clave + ' debe estar en NO.');
    }
  });
  LIMPIEZA_DATOS_V19_REFERENCIAS.forEach(clave => {
    if ((claves.get(clave) || 0) > 1) bloqueos.push('La configuración temporal ' + clave + ' está duplicada.');
  });

  const triggers = limpiezaDatosV19Triggers_();
  if (triggers.length) bloqueos.push('Hay triggers V1.9 instalados: ' + triggers.map(t => t.handler).join(', ') + '.');
  return {
    estructura_correcta: estructuraCorrecta && !bloqueos.some(b => /Spreadsheet no coincide|Falta la hoja|encabezados|columnas/.test(b)),
    seguridad_correcta: !bloqueos.some(b => /configuración|triggers/i.test(b)),
    conteos,
    hojas_preservadas: nombresEsperados.length - LIMPIEZA_DATOS_V19_TABLAS.length,
    lista_hojas_preservadas: nombresEsperados.filter(n => !LIMPIEZA_DATOS_V19_TABLAS.includes(n)),
    referencias_temporales: LIMPIEZA_DATOS_V19_REFERENCIAS.map(clave => {
      const rows = configFilas.filter(f => String(f.clave || '').trim() === clave);
      return { clave, valor_actual: rows.length === 1 ? String(rows[0].valor || '') : '', referencias_temporales_por_limpiar: rows.length === 1 && !!String(rows[0].valor || '').trim() };
    }),
    triggers,
    bloqueos
  };
}


function limpiezaDatosV19ContarLogicos_(hoja, headers) {
  const lastRow = Math.max(hoja.getLastRow(), 1);
  if (lastRow < 2) return 0;
  const values = hoja.getRange(2, 1, lastRow - 1, headers.length).getValues();
  const keyIndex = 0;
  return values.reduce((n, row) => n + (String(row[keyIndex] == null ? '' : row[keyIndex]).trim() ? 1 : 0), 0);
}


function limpiezaDatosV19FilasTabla_(hoja, headers) {
  const lastRow = Math.max(hoja.getLastRow(), 1);
  if (lastRow < 2) return [];
  return hoja.getRange(2, 1, lastRow - 1, headers.length).getValues().map(row =>
    Object.fromEntries(headers.map((h, i) => [h, row[i]]))
  );
}


function limpiezaDatosV19Triggers_() {
  if (typeof ScriptApp === 'undefined' || !ScriptApp.getProjectTriggers) return [];
  const handlers = [NOTIFICACION_V19_TRIGGER_CICLO, NOTIFICACION_V19_TRIGGER_DIARIO];
  return ScriptApp.getProjectTriggers().filter(t => handlers.includes(t.getHandlerFunction()))
    .map(t => ({ handler: t.getHandlerFunction() }));
}


function limpiezaDatosV19SnapshotPreservadas_(ss) {
  return Object.keys(DB).filter(nombre => !LIMPIEZA_DATOS_V19_TABLAS.includes(nombre)).reduce((out, nombre) => {
    const hoja = ss.getSheetByName(nombre);
    const filas = limpiezaDatosV19FilasTabla_(hoja, DB[nombre]);
    if (nombre === 'Configuracion') filas.forEach(f => {
      if (LIMPIEZA_DATOS_V19_REFERENCIAS.includes(String(f.clave || '').trim())) f.valor = '';
    });
    out[nombre] = JSON.stringify(filas);
    return out;
  }, {});
}


function limpiezaDatosV19Ejecutar_(ss, dependencias) {
  const d = dependencias || {};
  const obtenerSpreadsheet = d.obtenerSpreadsheet || (() => SpreadsheetApp.getActiveSpreadsheet());
  const pre = limpiezaDatosV19Inspeccionar_(ss);
  if (pre.bloqueos.length) return { ok: false, bloqueos: pre.bloqueos, hojas_limpiadas: [], hojas_pendientes: LIMPIEZA_DATOS_V19_TABLAS.slice() };
  const lock = d.lockFactory ? d.lockFactory() : LockService.getScriptLock();
  if (!lock.tryLock(30000)) return { ok: false, bloqueos: ['No se pudo adquirir el lock administrativo.'], hojas_limpiadas: [], hojas_pendientes: LIMPIEZA_DATOS_V19_TABLAS.slice() };
  const limpiadas = [];
  let snapshotPreservadas = null;
  let referenciasLimpiadas = false;
  try {
    const actual = obtenerSpreadsheet();
    if (!actual || actual.getId() !== ss.getId()) {
      return { ok: false, bloqueos: ['Cambió el Spreadsheet conectado durante el preflight.'], hojas_limpiadas: [], hojas_pendientes: LIMPIEZA_DATOS_V19_TABLAS.slice() };
    }
    const revalidacion = limpiezaDatosV19Inspeccionar_(actual);
    if (revalidacion.bloqueos.length) {
      return { ok: false, bloqueos: revalidacion.bloqueos, hojas_limpiadas: [], hojas_pendientes: LIMPIEZA_DATOS_V19_TABLAS.slice() };
    }
    snapshotPreservadas = limpiezaDatosV19SnapshotPreservadas_(actual);
    for (const nombre of LIMPIEZA_DATOS_V19_TABLAS) {
      const hoja = actual.getSheetByName(nombre);
      const lastRow = hoja.getLastRow();
      if (lastRow >= 2) hoja.getRange(2, 1, lastRow - 1, DB[nombre].length).clearContent();
      limpiadas.push(nombre);
    }
    const config = actual.getSheetByName('Configuracion');
    const configRows = limpiezaDatosV19FilasTabla_(config, DB.Configuracion);
    configRows.forEach((row, index) => {
      if (LIMPIEZA_DATOS_V19_REFERENCIAS.includes(String(row.clave || '').trim())) {
        config.getRange(index + 2, 2, 1, 1).clearContent();
      }
    });
    referenciasLimpiadas = true;
    SpreadsheetApp.flush();
    const verificacionSS = SpreadsheetApp.getActiveSpreadsheet();
    const conteosFinales = {};
    LIMPIEZA_DATOS_V19_TABLAS.forEach(nombre => {
      conteosFinales[nombre] = limpiezaDatosV19ContarLogicos_(verificacionSS.getSheetByName(nombre), DB[nombre]);
    });
    const referenciasFinales = limpiezaDatosV19Inspeccionar_(verificacionSS).referencias_temporales;
    const preservadasIntactas = JSON.stringify(snapshotPreservadas) === JSON.stringify(limpiezaDatosV19SnapshotPreservadas_(verificacionSS));
    const todoVacio = Object.values(conteosFinales).every(n => n === 0);
    const refsVacias = referenciasFinales.every(r => !r.referencias_temporales_por_limpiar);
    return {
      ok: todoVacio && refsVacias && preservadasIntactas,
      hojas_limpiadas: limpiadas,
      hojas_pendientes: [],
      conteos_finales: conteosFinales,
      referencias_temporales: referenciasFinales,
      configuracion_y_catalogos_preservados: preservadasIntactas,
      bloqueos: todoVacio && refsVacias && preservadasIntactas ? [] : ['La verificación posterior detectó diferencias; revisar el resultado antes de repetir.']
    };
  } catch (error) {
    const pendientes = LIMPIEZA_DATOS_V19_TABLAS.filter(n => !limpiadas.includes(n));
    return {
      ok: false,
      error: String(error && error.message || error),
      hojas_limpiadas: limpiadas,
      hojas_pendientes: pendientes,
      referencias_temporales_pendientes: !referenciasLimpiadas,
      reejecucion_segura: true,
      bloqueos: ['La limpieza se detuvo después de un error; las hojas ya vaciadas se conservaron y la rutina puede volver a ejecutarse.']
    };
  } finally {
    lock.releaseLock();
  }
}
