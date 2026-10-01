/**
 * ============================================================
 * ONBOARDING / OFFBOARDING
 * BackendDBV18.js
 * ============================================================
 *
 * Infraestructura DB optativa, con vida limitada a una ejecución.
 * Los helpers DB V1.7.3 permanecen intactos; ningún flujo existente
 * pasa a utilizar este contexto automáticamente.
 *
 * La carga de tablas usa getLastRow() como límite superior del
 * contenido y examina la clave obligatoria de la columna A para
 * determinar la última fila de datos real. Las filas físicas
 * (getMaxRows), la última fila con contenido, la última fila con clave y
 * la primera fila disponible se conservan por separado. La nueva
 * inserción queda después del contenido y no rellena huecos internos.
 * Los helpers V1.7.3 conservan su cálculo anterior sin cambios.
 *
 * Tras cualquier escritura realizada fuera del contexto, el llamador
 * debe invalidar la tabla. ctxEscribirRangoV18_ y
 * ctxInsertarFilasV18_ lo hacen automáticamente. No adquieren locks ni
 * llaman flush().
 */

function ctxCrearV18_(opciones) {

  const config = opciones || {};

  return {

    spreadsheet: null,

    sheets: Object.create(null),

    headers: Object.create(null),

    tables: Object.create(null),

    indexes: Object.create(null),

    metrics: config.metricas === true
      ? ctxMetricasVaciasV18_()
      : null,

    _rows: Object.create(null),

    _rowBounds: Object.create(null),

    _spreadsheetFactory:
      typeof config.spreadsheetFactory === 'function'
        ? config.spreadsheetFactory
        : null,

    _schemas:
      config.esquemas || null

  };

}


function ctxMetricasVaciasV18_() {

  return {

    spreadsheetGets: 0,

    sheetGets: 0,

    headerReads: 0,

    tableReads: 0,

    rangeReads: 0,

    rangeWrites: 0,

    insertedRows: 0,

    rowBoundaryReads: 0,

    columnBoundaryReads: 0,

    tables: Object.create(null)

  };

}


function ctxContarV18_(ctx, campo, cantidad) {

  if (!ctx.metrics) {
    return;
  }

  ctx.metrics[campo] += cantidad || 1;

}


function ctxMetricasHabilitarV18_(ctx, habilitadas) {

  ctx.metrics = habilitadas === true
    ? ctxMetricasVaciasV18_()
    : null;

}


function ctxMetricasV18_(ctx) {

  if (!ctx.metrics) {
    return null;
  }

  const tablas = {};

  Object.keys(ctx.metrics.tables).forEach(tabla => {

    const metrica = ctx.metrics.tables[tabla];

    tablas[tabla] = {

      loads: metrica.loads,

      rows: metrica.rows

    };

  });

  return {

    spreadsheetGets: ctx.metrics.spreadsheetGets,

    sheetGets: ctx.metrics.sheetGets,

    headerReads: ctx.metrics.headerReads,

    tableReads: ctx.metrics.tableReads,

    rangeReads: ctx.metrics.rangeReads,

    rangeWrites: ctx.metrics.rangeWrites,

    insertedRows: ctx.metrics.insertedRows,

    rowBoundaryReads: ctx.metrics.rowBoundaryReads,

    columnBoundaryReads: ctx.metrics.columnBoundaryReads,

    tables: tablas

  };

}


function ctxColumnasV18_(ctx, tabla) {

  const esquemas = ctx._schemas || DB;

  if (
    !Object.prototype.hasOwnProperty.call(
      esquemas,
      tabla
    )
  ) {

    throw new Error(
      'Tabla no reconocida: ' + tabla
    );

  }

  return esquemas[tabla];

}


function ctxSpreadsheetV18_(ctx) {

  if (ctx.spreadsheet) {
    return ctx.spreadsheet;
  }

  const obtener = ctx._spreadsheetFactory ||
    (() => SpreadsheetApp.getActiveSpreadsheet());

  ctxContarV18_(ctx, 'spreadsheetGets');

  const spreadsheet = obtener();

  if (!spreadsheet) {

    throw new Error(
      'No se encontró el Spreadsheet vinculado.'
    );

  }

  ctx.spreadsheet = spreadsheet;

  return spreadsheet;

}


function ctxHojaV18_(ctx, tabla) {

  ctxColumnasV18_(ctx, tabla);

  if (
    Object.prototype.hasOwnProperty.call(
      ctx.sheets,
      tabla
    )
  ) {
    return ctx.sheets[tabla];
  }

  const sh =
    ctxSpreadsheetV18_(ctx)
      .getSheetByName(tabla);

  ctxContarV18_(ctx, 'sheetGets');

  if (!sh) {

    throw new Error(
      'No existe la tabla: ' + tabla
    );

  }

  ctx.sheets[tabla] = sh;

  return sh;

}


function ctxCabecerasV18_(ctx, tabla) {

  if (
    Object.prototype.hasOwnProperty.call(
      ctx.headers,
      tabla
    )
  ) {
    return ctx.headers[tabla];
  }

  const columnas = ctxColumnasV18_(ctx, tabla);

  const sh = ctxHojaV18_(ctx, tabla);

  ctxContarV18_(ctx, 'columnBoundaryReads');

  if (sh.getMaxColumns() < columnas.length) {

    throw new Error(
      'Cantidad incorrecta de columnas en ' + tabla
    );

  }

  ctxContarV18_(ctx, 'rangeReads');

  const actuales = sh.getRange(
    1,
    1,
    1,
    columnas.length
  ).getValues()[0];

  ctxContarV18_(ctx, 'headerReads');

  if (
    JSON.stringify(actuales) !==
    JSON.stringify(columnas)
  ) {

    throw new Error(
      'El esquema de ' + tabla +
      ' no coincide con la base de datos instalada.'
    );

  }

  ctx.headers[tabla] = columnas.slice();

  return ctx.headers[tabla];

}


function ctxLeerTablaV18_(ctx, tabla) {

  return perfV18CargaContexto_(
    tabla,
    () => ctxLeerTablaInternaV18_(ctx, tabla)
  );

}


function ctxLeerTablaInternaV18_(ctx, tabla) {

  if (
    Object.prototype.hasOwnProperty.call(
      ctx.tables,
      tabla
    )
  ) {
    return ctx.tables[tabla];
  }

  const columnas = ctxCabecerasV18_(ctx, tabla);

  const sh = ctx.sheets[tabla];

  ctxContarV18_(ctx, 'rowBoundaryReads', 2);

  const ultimaFilaConContenido = sh.getLastRow();

  const filasFisicas = sh.getMaxRows();

  const rowRecords = [];

  let lastDataRow = 1;

  if (ultimaFilaConContenido > 1) {

    const cantidadFilas = ultimaFilaConContenido - 1;

    ctxContarV18_(ctx, 'rangeReads');

    const valores = sh.getRange(
      2,
      1,
      cantidadFilas,
      columnas.length
    ).getValues();

    valores.forEach((fila, indice) => {

      if (fila[0] === '' || fila[0] == null) {
        return;
      }

      const datos = {};

      columnas.forEach((columna, indiceColumna) => {

        datos[columna] = fila[indiceColumna];

      });

      const rowNumber = indice + 2;

      rowRecords.push(Object.freeze({

        rowNumber: rowNumber,

        data: Object.freeze(datos)

      }));

      lastDataRow = rowNumber;

    });

  }

  const registros = Object.freeze(
    rowRecords.map(registro => registro.data)
  );

  ctx.tables[tabla] = registros;

  ctx._rows[tabla] = rowRecords;

  ctx._rowBounds[tabla] = {

    physicalRows: filasFisicas,

    lastPhysicalRow: filasFisicas,

    lastContentRow: ultimaFilaConContenido,

    lastDataRow: lastDataRow,

    firstAvailableRow: Math.max(
      lastDataRow,
      ultimaFilaConContenido
    ) + 1

  };

  ctx.indexes[tabla] = Object.create(null);

  ctxContarV18_(ctx, 'tableReads');

  if (ctx.metrics) {

    if (!ctx.metrics.tables[tabla]) {

      ctx.metrics.tables[tabla] = {

        loads: 0,

        rows: 0

      };

    }

    ctx.metrics.tables[tabla].loads++;

    ctx.metrics.tables[tabla].rows += registros.length;

  }

  return registros;

}


function ctxIndiceV18_(ctx, tabla, columna) {

  const columnas = ctxCabecerasV18_(ctx, tabla);

  if (!columnas.includes(columna)) {

    throw new Error(
      'Campo desconocido en ' + tabla + ': ' + columna
    );

  }

  ctxLeerTablaV18_(ctx, tabla);

  if (!ctx.indexes[tabla][columna]) {

    const indice = new Map();

    ctx._rows[tabla].forEach(registro => {

      const clave = registro.data[columna];

      if (!indice.has(clave)) {
        indice.set(clave, []);
      }

      indice.get(clave).push(registro);

    });

    ctx.indexes[tabla][columna] = indice;

  }

  return ctx.indexes[tabla][columna];

}


function ctxFilasPorIndiceV18_(ctx, tabla, columna, valor) {

  const indice = ctxIndiceV18_(ctx, tabla, columna);

  return indice.get(valor) || [];

}


function ctxPorIndiceV18_(ctx, tabla, columna, valor) {

  const coincidencias = ctxFilasPorIndiceV18_(
    ctx,
    tabla,
    columna,
    valor
  );

  if (coincidencias.length > 1) {

    throw new Error(
      'Se encontraron identificadores duplicados en ' + tabla
    );

  }

  return coincidencias.length
    ? coincidencias[0].data
    : null;

}


function ctxLimitesFilasV18_(ctx, tabla) {

  ctxLeerTablaV18_(ctx, tabla);

  const limites = ctx._rowBounds[tabla];

  return {

    physicalRows: limites.physicalRows,

    lastPhysicalRow: limites.lastPhysicalRow,

    lastContentRow: limites.lastContentRow,

    lastDataRow: limites.lastDataRow,

    firstAvailableRow: limites.firstAvailableRow

  };

}


function ctxInvalidarTablaV18_(ctx, tabla) {

  delete ctx.tables[tabla];

  delete ctx._rows[tabla];

  delete ctx._rowBounds[tabla];

  delete ctx.indexes[tabla];

}


function ctxEscribirRangoV18_(ctx, tabla, fila, columna, valores) {

  if (
    !Array.isArray(valores) ||
    valores.length === 0 ||
    !Array.isArray(valores[0]) ||
    valores.some(registro =>
      !Array.isArray(registro) ||
      registro.length !== valores[0].length
    )
  ) {

    throw new Error(
      'Los datos para escribir no son válidos.'
    );

  }

  const sh = ctxHojaV18_(ctx, tabla);

  ctxCabecerasV18_(ctx, tabla);

  ctxContarV18_(ctx, 'rangeWrites');

  // Ante un error del servicio, no conservamos un snapshot posiblemente
  // obsoleto por una escritura que pudo haberse aplicado parcialmente.
  ctxInvalidarTablaV18_(ctx, tabla);

  sh.getRange(
    fila,
    columna,
    valores.length,
    valores[0].length
  ).setValues(valores);

}


function ctxInsertarFilasV18_(ctx, tabla, objetos) {

  if (!Array.isArray(objetos)) {

    throw new Error(
      'Los registros para insertar no son válidos.'
    );

  }

  if (objetos.length === 0) {

    return {

      firstRow: null,

      lastRow: null

    };

  }

  const columnas = ctxCabecerasV18_(ctx, tabla);

  const filas = objetos.map(objeto => {

    Object.keys(objeto).forEach(campo => {

      if (!columnas.includes(campo)) {

        throw new Error(
          'Campo desconocido en ' + tabla + ': ' + campo
        );

      }

    });

    return columnas.map(campo => {

      const valor = objeto[campo];

      return valor === undefined || valor === null
        ? ''
        : valor;

    });

  });

  const limites = ctxLimitesFilasV18_(ctx, tabla);

  const firstRow = limites.firstAvailableRow;

  const lastRow = firstRow + filas.length - 1;

  ctxAsegurarFilasV18_(ctx, tabla, lastRow);

  ctxEscribirRangoV18_(ctx, tabla, firstRow, 1, filas);

  return {

    firstRow: firstRow,

    lastRow: lastRow

  };

}


function ctxAsegurarFilasV18_(ctx, tabla, filaNecesaria) {

  const sh = ctxHojaV18_(ctx, tabla);

  ctxContarV18_(ctx, 'rowBoundaryReads');

  const filasFisicas = sh.getMaxRows();

  if (filaNecesaria <= filasFisicas) {
    return;
  }

  const cantidadNueva = filaNecesaria - filasFisicas;

  sh.insertRowsAfter(filasFisicas, cantidadNueva);

  ctxContarV18_(ctx, 'insertedRows', cantidadNueva);

  if (ctx._rowBounds[tabla]) {

    ctx._rowBounds[tabla].physicalRows += cantidadNueva;

    ctx._rowBounds[tabla].lastPhysicalRow += cantidadNueva;

  }

}
