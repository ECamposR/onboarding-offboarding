/**
 * Pruebas puras para BackendDBV18.
 *
 * pruebaContextoDBV18Puro() usa hojas falsas en memoria. No invoca
 * SpreadsheetApp ni lee/escribe el Spreadsheet real.
 */

function pruebaContextoDBV18Puro() {

  const resultados = [];

  const esquema = {

    Tareas: [
      'tarea_id',
      'movimiento_id',
      'estado'
    ],

    Vacia: [
      'clave',
      'valor'
    ],

    Dispersa: [
      'clave',
      'valor'
    ],

    Duplicadas: [
      'clave',
      'valor'
    ],

    Incorrecta: [
      'clave',
      'valor'
    ],

    Faltante: [
      'clave'
    ]

  };

  const datos = {

    Tareas: [
      esquema.Tareas,
      ['T-1', 'M-1', 'PENDIENTE'],
      ['', '', ''],
      ['T-2', 'M-1', 'COMPLETADA']
    ],

    Vacia: [
      esquema.Vacia
    ],

    Dispersa: [
      esquema.Dispersa,
      ['D-1', 'dato'],
      ['', 'contenido auxiliar']
    ],

    Duplicadas: [
      esquema.Duplicadas,
      ['DUP', 'uno'],
      ['DUP', 'dos']
    ],

    Incorrecta: [
      ['otra', 'cabecera']
    ]

  };

  const hojas = {};

  Object.keys(datos).forEach(tabla => {

    hojas[tabla] = ctxPruebaHojaDBV18_(datos[tabla]);

  });

  let spreadsheetFactoryCalls = 0;

  const spreadsheet = {

    getSheetByName: nombre => hojas[nombre] || null

  };

  const ctx = ctxCrearV18_({

    metricas: true,

    esquemas: esquema,

    spreadsheetFactory: () => {

      spreadsheetFactoryCalls++;

      return spreadsheet;

    }

  });

  const primera = ctxLeerTablaV18_(ctx, 'Tareas');

  const llamadasPrimeraCarga = {
    rangeCalls: hojas.Tareas.calls.rangeCalls,
    valuesCalls: hojas.Tareas.calls.valuesCalls,
    maxRowsCalls: hojas.Tareas.calls.maxRowsCalls,
    lastRowCalls: hojas.Tareas.calls.lastRowCalls,
    maxColumnsCalls: hojas.Tareas.calls.maxColumnsCalls
  };

  const segunda = ctxLeerTablaV18_(ctx, 'Tareas');

  ctxPruebaIgualDBV18_(primera, segunda, 'La tabla debe reutilizarse.');

  ctxPruebaIgualDBV18_(primera.length, 2, 'Debe ignorar filas sin clave.');
  ctxPruebaIgualDBV18_(ctxLimitesFilasV18_(ctx, 'Tareas').lastContentRow, 4, 'El límite de contenido debe incluir la última fila con contenido.');
  ctxPruebaIgualDBV18_(ctxLimitesFilasV18_(ctx, 'Tareas').lastDataRow, 4, 'La última fila con clave debe conservar su número físico.');
  ctxPruebaIgualDBV18_(ctxLimitesFilasV18_(ctx, 'Tareas').firstAvailableRow, 5, 'La primera fila disponible debe seguir después del contenido.');
  ctxPruebaIgualDBV18_(ctxLimitesFilasV18_(ctx, 'Tareas').physicalRows, 12, 'Las filas físicas preparadas deben conservarse.');

  ctxPruebaIgualDBV18_(spreadsheetFactoryCalls, 1, 'Debe reutilizar Spreadsheet.');

  ctxPruebaIgualDBV18_(
    hojas.Tareas.calls.rangeCalls,
    llamadasPrimeraCarga.rangeCalls,
    'La segunda lectura no debe solicitar otro rango.'
  );

  ctxPruebaIgualDBV18_(
    hojas.Tareas.calls.valuesCalls,
    1,
    'Encabezados y filas deben llegar en una llamada getValues.'
  );

  ctxPruebaIgualDBV18_(
    llamadasPrimeraCarga.valuesCalls,
    1,
    'La primera carga debe leer encabezado y datos juntos.'
  );

  ctxPruebaIgualDBV18_(
    ctxMetricasV18_(ctx).headerReads,
    1,
    'Debe validar lógicamente el encabezado una vez.'
  );

  ctxPruebaIgualDBV18_(
    ctxMetricasV18_(ctx).rangeReads,
    1,
    'La validación del encabezado no debe sumar otra lectura física.'
  );

  ctxPruebaIgualDBV18_(
    ctxMetricasV18_(ctx).rowBoundaryReads,
    2,
    'La carga consulta una vez última fila con contenido y filas físicas.'
  );

  ctxPruebaIgualDBV18_(
    ctxMetricasV18_(ctx).columnBoundaryReads,
    1,
    'La carga consulta una vez el límite físico de columnas.'
  );

  ctxPruebaIgualDBV18_(
    llamadasPrimeraCarga.rangeCalls,
    1,
    'Una tabla normal debe leerse mediante un único rango.'
  );

  ctxPruebaIgualDBV18_(
    hojas.Tareas.calls.lastRowCalls,
    1,
    'La última fila con contenido se consulta una vez.'
  );

  ctxPruebaIgualDBV18_(
    hojas.Tareas.calls.maxRowsCalls,
    1,
    'Las filas físicas se consultan una vez.'
  );

  ctxPruebaIgualDBV18_(
    hojas.Tareas.calls.maxColumnsCalls,
    1,
    'Las columnas físicas se consultan una vez.'
  );

  resultados.push('caché de Spreadsheet, Sheet, encabezados y tabla');

  const coincidencias = ctxFilasPorIndiceV18_(
    ctx,
    'Tareas',
    'movimiento_id',
    'M-1'
  );

  ctxPruebaIgualDBV18_(coincidencias.length, 2, 'El índice debe conservar todas las coincidencias.');

  ctxPruebaIgualDBV18_(coincidencias[1].rowNumber, 4, 'El índice debe conservar el número físico de fila.');

  ctxPruebaIgualDBV18_(coincidencias[1].data.tarea_id, 'T-2', 'El índice debe apuntar al registro correspondiente.');

  ctxPruebaIgualDBV18_(ctxPorIndiceV18_(ctx, 'Tareas', 'tarea_id', 'T-1').estado, 'PENDIENTE', 'Búsqueda por índice devuelve el objeto público simple.');

  ctxPruebaIgualDBV18_(ctxPorIndiceV18_(ctx, 'Tareas', 'tarea_id', 'AUSENTE'), null, 'Búsqueda por índice ausente devuelve null.');

  let errorDuplicado = false;

  try {

    ctxPorIndiceV18_(ctx, 'Duplicadas', 'clave', 'DUP');

  } catch (error) {

    errorDuplicado = /identificadores duplicados/.test(error.message);

  }

  ctxPruebaIgualDBV18_(errorDuplicado, true, 'La búsqueda única debe detectar IDs duplicados.');

  resultados.push('índice bajo demanda y número físico de fila');

  let errorEncabezados = false;

  try {

    ctxLeerTablaV18_(ctx, 'Incorrecta');

  } catch (error) {

    errorEncabezados = /no coincide/.test(error.message);

  }

  ctxPruebaIgualDBV18_(errorEncabezados, true, 'Debe rechazar encabezados incorrectos.');

  ctxPruebaIgualDBV18_(hojas.Incorrecta.calls.valuesCalls, 1, 'La validación fallida usa la matriz única de lectura.');
  ctxPruebaIgualDBV18_(hojas.Incorrecta.calls.rangeCalls, 1, 'Los encabezados incorrectos no deben causar una lectura física adicional.');

  resultados.push('validación de encabezados incorrectos');

  const vacia = ctxLeerTablaV18_(ctx, 'Vacia');

  const limitesVacios = ctxLimitesFilasV18_(ctx, 'Vacia');

  ctxPruebaIgualDBV18_(vacia.length, 0, 'La tabla vacía debe devolver una lista vacía.');

  ctxPruebaIgualDBV18_(limitesVacios.physicalRows, 12, 'Debe conservar el total de filas físicas.');

  ctxPruebaIgualDBV18_(limitesVacios.lastDataRow, 1, 'Tabla vacía: la fila de encabezado es el límite de datos.');

  ctxPruebaIgualDBV18_(limitesVacios.firstAvailableRow, 2, 'Tabla vacía: primera fila de inserción es 2.');

  ctxPruebaIgualDBV18_(hojas.Vacia.calls.valuesCalls, 1, 'Tabla con solo encabezados hace una sola lectura conjunta.');

  ctxPruebaIgualDBV18_(hojas.Vacia.calls.rangeCalls, 1, 'Tabla con solo encabezados usa un solo rango.');

  ctxPruebaIgualDBV18_(ctxMetricasV18_(ctx).rangeReads, 4, 'Cada una de las cuatro tablas intentadas debe producir una lectura física.');

  resultados.push('tabla vacía y límites físicos/lógicos');

  const limitesDispersos = ctxLimitesFilasV18_(ctx, 'Dispersa');

  ctxPruebaIgualDBV18_(limitesDispersos.lastContentRow, 3, 'Debe detectar contenido auxiliar en la hoja.');

  ctxPruebaIgualDBV18_(limitesDispersos.lastDataRow, 2, 'La última fila de dato usa la clave de columna A.');

  ctxPruebaIgualDBV18_(limitesDispersos.firstAvailableRow, 4, 'La inserción debe quedar después del contenido.');
  ctxPruebaIgualDBV18_(limitesDispersos.physicalRows, 12, 'La hoja dispersa conserva su límite físico independiente.');

  ctxPruebaIgualDBV18_(hojas.Dispersa.calls.valuesCalls, 1, 'El contenido con clave vacía llega en la matriz conjunta.');

  ctxPruebaIgualDBV18_(hojas.Dispersa.calls.rowsReturned, 3, 'No debe leer filas físicas vacías precreadas.');

  const insercionDispersa = ctxInsertarFilasV18_(ctx, 'Dispersa', [
    { clave: 'D-2', valor: 'nuevo' }
  ]);

  ctxPruebaIgualDBV18_(insercionDispersa.firstRow, 4, 'La inserción no debe sobrescribir contenido auxiliar.');

  ctxPruebaIgualDBV18_(hojas.Dispersa.getRange(3, 2, 1, 1).getValues()[0][0], 'contenido auxiliar', 'Debe preservar contenido en fila sin clave.');

  resultados.push('límites de contenido y clave e inserción segura');

  ctxEscribirRangoV18_(ctx, 'Tareas', 5, 1, [
    ['T-3', 'M-2', 'PENDIENTE']
  ]);

  ctxPruebaIgualDBV18_(
    Object.prototype.hasOwnProperty.call(ctx.tables, 'Tareas'),
    false,
    'La escritura debe invalidar el snapshot de tabla.'
  );

  const despuesDeEscritura = ctxLeerTablaV18_(ctx, 'Tareas');

  ctxPruebaIgualDBV18_(despuesDeEscritura.length, 3, 'La siguiente lectura debe observar la escritura.');

  ctxPruebaIgualDBV18_(ctxFilasPorIndiceV18_(ctx, 'Tareas', 'tarea_id', 'T-3')[0].rowNumber, 5, 'El índice reconstruido debe incluir la fila nueva.');

  ctxPruebaIgualDBV18_(ctxMetricasV18_(ctx).rangeWrites, 2, 'Debe contar los rangos escritos.');

  resultados.push('escritura, invalidación automática y reconstrucción de índices');

  hojas.Tareas.setValue(6, 1, 'T-4');

  hojas.Tareas.setValue(6, 2, 'M-3');

  hojas.Tareas.setValue(6, 3, 'PENDIENTE');

  ctxInvalidarTablaV18_(ctx, 'Tareas');

  ctxPruebaIgualDBV18_(ctxLeerTablaV18_(ctx, 'Tareas').length, 4, 'La invalidación explícita debe refrescar cambios externos al contexto.');

  resultados.push('invalidación explícita');

  const metricas = ctxMetricasV18_(ctx);

  ctxPruebaIgualDBV18_(metricas.spreadsheetGets, 1, 'Métrica de Spreadsheet.');

  ctxPruebaIgualDBV18_(metricas.sheetGets, 5, 'Métrica de pestañas solicitadas.');

  ctxPruebaIgualDBV18_(metricas.tables.Tareas.loads, 3, 'Métrica de recargas de Tareas.');

  ctxPruebaIgualDBV18_(metricas.tables.Tareas.rows, 9, 'Métrica de filas devueltas por cargas.');

  ctxAsegurarFilasV18_(ctx, 'Tareas', 15);

  ctxPruebaIgualDBV18_(ctxMetricasV18_(ctx).insertedRows, 3, 'Debe contar filas físicas agregadas.');

  ctxPruebaIgualDBV18_(ctxLimitesFilasV18_(ctx, 'Tareas').lastPhysicalRow, 15, 'Debe mantener actualizado el límite físico tras agregar filas.');

  ctxPruebaIgualDBV18_(ctxMetricasV18_(ctxCrearV18_({})), null, 'Las métricas deben estar apagadas por defecto.');

  ctxMetricasHabilitarV18_(ctx, false);

  ctxPruebaIgualDBV18_(ctxMetricasV18_(ctx), null, 'Las métricas deben poder deshabilitarse.');

  resultados.push('métricas opcionales y conteos por tabla');

  let errorTabla = false;

  try {

    ctxLeerTablaV18_(ctx, 'NoExiste');

  } catch (error) {

    errorTabla = /Tabla no reconocida/.test(error.message);

  }

  ctxPruebaIgualDBV18_(errorTabla, true, 'Debe preservar el error de tabla desconocida.');

  resultados.push('validación de tabla desconocida');

  let errorHoja = false;

  try {

    ctxLeerTablaV18_(ctx, 'Faltante');

  } catch (error) {

    errorHoja = /No existe la tabla/.test(error.message);

  }

  ctxPruebaIgualDBV18_(errorHoja, true, 'Debe preservar el error de hoja inexistente.');

  resultados.push('validación de hoja inexistente');

  return {

    ok: true,

    pruebas: resultados

  };

}

/** Compatibilidad limitada del acceso legacy con Movimientos físico 1.6.0. */
function pruebaCompatibilidadMovimientosV16V19Pura() {
  const assert = (ok, message) => { if (!ok) throw new Error('Compatibilidad Movimientos 1.6/1.7: ' + message); };
  const oldActive = SpreadsheetApp.getActiveSpreadsheet, oldFlush = SpreadsheetApp.flush, oldLock = LockService.getScriptLock;
  const schema = DB.Movimientos, legacy = schema.slice(0, schema.indexOf('fecha_salida_real_confirmada'));
  const values = [legacy.slice(), Array(legacy.length).fill('')];
  values[1][legacy.indexOf('movimiento_id')] = 'M-LEGACY';
  values[1][legacy.indexOf('codigo')] = 'OFF-LEGACY';
  values[1][legacy.indexOf('tipo')] = 'OFFBOARDING';
  values[1][legacy.indexOf('estado')] = 'EN_BAJA';
  let writes = 0;
  const sheet = {
    getMaxColumns: () => legacy.length, getMaxRows: () => 20, getLastRow: () => 2,
    getRange: (row, col, height, width) => ({
      getValues: () => Array.from({ length: height }, (_, r) => Array.from({ length: width }, (_, c) => values[row - 1 + r] && values[row - 1 + r][col - 1 + c] !== undefined ? values[row - 1 + r][col - 1 + c] : '')),
      setValues: matrix => { writes++; matrix.forEach((line, r) => line.forEach((value, c) => { values[row - 1 + r][col - 1 + c] = value; })); }
    }), insertRowsAfter: () => {}
  };
  try {
    SpreadsheetApp.getActiveSpreadsheet = () => ({ getSheetByName: name => name === 'Movimientos' ? sheet : null });
    SpreadsheetApp.flush = () => {};
    LockService.getScriptLock = () => ({ tryLock: () => true, releaseLock: () => {} });
    const loaded = dbLeer_('Movimientos');
    assert(loaded.length === 1 && loaded[0].movimiento_id === 'M-LEGACY' && loaded[0].fecha_salida_real_confirmada === '' &&
      loaded[0].salida_efectiva_confirmada_por_usuario_id === '', 'lectura 1.6 proyecta las cuatro columnas nuevas vacías');
    const update = dbActualizar_('Movimientos', 'movimiento_id', 'M-LEGACY', { estado: 'EN_BAJA' });
    assert(update.actual.estado === 'EN_BAJA' && writes === 1 && values[1].length === legacy.length, 'actualización legacy conserva el ancho y no toca columnas nuevas');
    const newObject = { movimiento_id: 'M-NEW', codigo: 'OFF-NEW', tipo: 'OFFBOARDING', salida_efectiva_confirmada_at: new Date() };
    let newFieldBlocked = false;
    try { dbInsertar_('Movimientos', newObject, 'movimiento_id'); } catch (error) { newFieldBlocked = /migrar el esquema a 1\.7\.0/.test(error.message); }
    assert(newFieldBlocked && writes === 1, 'escritura de un campo nuevo se rechaza antes de alterar la hoja 1.6');
    let badHeaderBlocked = false;
    const badHeaders = legacy.slice(); badHeaders[0] = 'cabecera_invalida';
    const badSheet = Object.assign({}, sheet, { getRange: (row, col, height, width) => ({ getValues: () => row === 1 ? [badHeaders.slice(0, width)] : Array.from({ length: height }, () => Array(width).fill('')) }) });
    try { dbColumnasFisicas_('Movimientos', badSheet, schema); } catch (_) { badHeaderBlocked = true; }
    assert(badHeaderBlocked, 'no acepta encabezados distintos aunque el ancho sea legacy');
    let ctxWrites = 0;
    const ctxValues = [legacy.slice(), values[1].slice()];
    const ctxSheet = {
      getMaxColumns: () => legacy.length, getMaxRows: () => 20, getLastRow: () => 2,
      getRange: (row, col, height, width) => ({
        getValues: () => Array.from({ length: height }, (_, r) => Array.from({ length: width }, (_, c) => ctxValues[row - 1 + r] && ctxValues[row - 1 + r][col - 1 + c] !== undefined ? ctxValues[row - 1 + r][col - 1 + c] : '')),
        setValues: matrix => { ctxWrites++; matrix.forEach((line, r) => { while (!ctxValues[row - 1 + r]) ctxValues.push([]); line.forEach((value, c) => { ctxValues[row - 1 + r][col - 1 + c] = value; }); }); }
      }), insertRowsAfter: () => {}
    };
    const ctx = ctxCrearV18_({ esquemas: { Movimientos: schema }, spreadsheetFactory: () => ({ getSheetByName: name => name === 'Movimientos' ? ctxSheet : null }) });
    const ctxRead = ctxLeerTablaV18_(ctx, 'Movimientos');
    assert(ctxRead.length === 1 && ctxRead[0].fecha_salida_real_confirmada === '', 'contexto V1.8 proyecta 1.6 a esquema lógico 1.7');
    ctxInsertarFilasV18_(ctx, 'Movimientos', [{ movimiento_id: 'M-CTX', codigo: 'OFF-CTX', tipo: 'OFFBOARDING' }]);
    assert(ctxWrites === 1 && ctxValues[2].length === legacy.length, 'contexto escribe campos legacy con ancho físico 1.6');
    let ctxNewFieldBlocked = false;
    try { ctxInsertarFilasV18_(ctx, 'Movimientos', [{ movimiento_id: 'M-CTX2', salida_efectiva_confirmada_at: '2026-10-28T12:00:00Z' }]); }
    catch (error) { ctxNewFieldBlocked = /migraci[oó]n estructural est[aá] pendiente/.test(error.message); }
    assert(ctxNewFieldBlocked && ctxWrites === 1, 'contexto rechaza escritura de confirmación antes de migrar');
    return { ok: true, escenarios: 7, escrituras_mock: writes + ctxWrites };
  } finally { SpreadsheetApp.getActiveSpreadsheet = oldActive; SpreadsheetApp.flush = oldFlush; LockService.getScriptLock = oldLock; }
}


function ctxPruebaHojaDBV18_(matriz) {

  const celdas = matriz.map(fila => fila.slice());

  let filasFisicas = 12;

  const calls = {

    rangeCalls: 0,

    valuesCalls: 0,

    rowsReturned: 0,

    maxColumnsCalls: 0,

    maxRowsCalls: 0,

    lastRowCalls: 0

  };

  const hoja = {

    calls: calls,

    getMaxColumns: () => {
      calls.maxColumnsCalls++;
      return celdas[0].length;
    },

    getMaxRows: () => {
      calls.maxRowsCalls++;
      return filasFisicas;
    },

    getLastRow: () => {

      calls.lastRowCalls++;

      for (let fila = celdas.length - 1; fila >= 0; fila--) {

        if (celdas[fila].some(valor => valor !== '' && valor != null)) {
          return fila + 1;
        }

      }

      return 0;

    },

    getRange: (fila, columna, alto, ancho) => {

      calls.rangeCalls++;

      return {

      getValues: () => {

        calls.valuesCalls++;

        calls.rowsReturned += alto;

        const resultado = [];

        for (let y = 0; y < alto; y++) {

          const filaValores = [];

          for (let x = 0; x < ancho; x++) {

            filaValores.push(
              celdas[fila - 1 + y] &&
              celdas[fila - 1 + y][columna - 1 + x] !== undefined
                ? celdas[fila - 1 + y][columna - 1 + x]
                : ''
            );

          }

          resultado.push(filaValores);

        }

        return resultado;

      },

      setValues: valores => {

        valores.forEach((registro, y) => {

          const indiceFila = fila - 1 + y;

          while (celdas.length <= indiceFila) {
            celdas.push([]);
          }

          registro.forEach((valor, x) => {

            celdas[indiceFila][columna - 1 + x] = valor;

          });

        });

      }

      };

    },

    insertRowsAfter: (fila, cantidad) => {

      for (let indice = 0; indice < cantidad; indice++) {
        celdas.splice(fila + indice, 0, []);
      }

      filasFisicas += cantidad;

    },

    setValue: (fila, columna, valor) => {

      while (celdas.length < fila) {
        celdas.push([]);
      }

      celdas[fila - 1][columna - 1] = valor;

    }

  };

  return hoja;

}


function ctxPruebaIgualDBV18_(actual, esperado, mensaje) {

  if (JSON.stringify(actual) !== JSON.stringify(esperado)) {

    throw new Error(
      mensaje +
      ' Esperado ' + JSON.stringify(esperado) +
      ', recibido ' + JSON.stringify(actual) + '.'
    );

  }

}
