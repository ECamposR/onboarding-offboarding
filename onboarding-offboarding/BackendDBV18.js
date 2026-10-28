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

    _physicalHeaders: Object.create(null),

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

  const maxColumns = sh.getMaxColumns();
  const minimumWidth = tabla === 'Movimientos'
    ? ctxMovimientosSchemaV16V19_(columnas).length
    : columnas.length;

  if (maxColumns < minimumWidth) {

    throw new Error(
      'Cantidad incorrecta de columnas en ' + tabla
    );

  }

  ctxContarV18_(ctx, 'rangeReads');

  const readWidth = Math.min(maxColumns, columnas.length);
  const actuales = sh.getRange(
    1,
    1,
    1,
    readWidth
  ).getValues()[0];

  ctxValidarCabecerasV18_(ctx, tabla, columnas, actuales);

  return ctx.headers[tabla];

}


function ctxValidarCabecerasV18_(ctx, tabla, columnas, actuales) {

  // headerReads cuenta validaciones lógicas; rangeReads cuenta únicamente
  // lecturas físicas de un rango. La carga de tabla valida desde su matriz.
  ctxContarV18_(ctx, 'headerReads');

  const normalized = (actuales || []).slice();
  while (normalized.length && (normalized[normalized.length - 1] === '' || normalized[normalized.length - 1] == null)) normalized.pop();
  const legacyMovimientos = tabla === 'Movimientos' ? ctxMovimientosSchemaV16V19_(columnas) : null;
  const transitionalLegacy = legacyMovimientos && JSON.stringify(normalized) === JSON.stringify(legacyMovimientos);

  if (JSON.stringify(normalized) !== JSON.stringify(columnas) && !transitionalLegacy) {

    throw new Error(
      'El esquema de ' + tabla +
      ' no coincide con la base de datos instalada.'
    );

  }

  ctx._physicalHeaders = ctx._physicalHeaders || Object.create(null);
  ctx._physicalHeaders[tabla] = transitionalLegacy ? legacyMovimientos.slice() : columnas.slice();
  ctx.headers[tabla] = columnas.slice();

  return ctx.headers[tabla];

}

/** Columnas 1.6.0 de Movimientos: solo se aceptan como prefijo íntegro durante la transición 1.7.0. */
function ctxMovimientosSchemaV16V19_(columnas) {
  const firstNewField = columnas.indexOf('fecha_salida_real_confirmada');
  return firstNewField < 0 ? [] : columnas.slice(0, firstNewField);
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

  const columnas = ctxColumnasV18_(ctx, tabla);

  const sh = ctxHojaV18_(ctx, tabla);

  ctxContarV18_(ctx, 'rowBoundaryReads', 2);

  const ultimaFilaConContenido = sh.getLastRow();

  const filasFisicas = sh.getMaxRows();

  ctxContarV18_(ctx, 'columnBoundaryReads');

  const minimumWidth = tabla === 'Movimientos'
    ? ctxMovimientosSchemaV16V19_(columnas).length
    : columnas.length;

  const maxColumns = sh.getMaxColumns();
  if (maxColumns < minimumWidth) {

    throw new Error(
      'Cantidad incorrecta de columnas en ' + tabla
    );

  }

  const rowRecords = [];

  let lastDataRow = 1;

  // Se usa el rango explícito y limitado al esquema (en vez de getDataRange)
  // para no traer columnas auxiliares ajenas a la tabla. Incluye encabezados
  // y filas con contenido en una sola llamada getValues(). Incluso con solo
  // encabezados se lee una matriz de alto 1 para validar el esquema.
  const filasALeer = Math.max(1, ultimaFilaConContenido);

  ctxContarV18_(ctx, 'rangeReads');

  const readWidth = Math.min(maxColumns, columnas.length);
  const valores = sh.getRange(
      1,
      1,
      filasALeer,
      readWidth
  ).getValues();

  ctxValidarCabecerasV18_(ctx, tabla, columnas, valores[0]);

  const physicalHeaders = (ctx._physicalHeaders && ctx._physicalHeaders[tabla]) || columnas;
  const logicalIndexByPhysical = columnas.map(columnName => physicalHeaders.indexOf(columnName));

  for (let indice = 1; indice < valores.length; indice++) {

    const physicalRow = valores[indice];
    const fila = columnas.map((_, logicalIndex) => {
      const physicalIndex = logicalIndexByPhysical[logicalIndex];
      return physicalIndex < 0 ? '' : physicalRow[physicalIndex];
    });

    // ReglasResponsables admite filas GENERAL/PERFIL sin operacion_id.
    // En esas filas el alcance explícito y la acción forman una clave lógica;
    // se conservan en el contexto sin relajar el requisito de clave de otras tablas.
    const scopeIndex = tabla === 'ReglasResponsables' ? columnas.indexOf('alcance_tipo') : -1;
    const actionIndex = tabla === 'ReglasResponsables' ? columnas.indexOf('accion') : -1;
    const responsibilityHasContent = tabla === 'ReglasResponsables' &&
      (['operacion_id', 'accion', 'rol_responsable', 'alcance_tipo', 'alcance_id', 'hereda_de_accion']
        .some(nombre => String(fila[columnas.indexOf(nombre)] == null ? '' : fila[columnas.indexOf(nombre)]).trim() !== '') ||
       fila[columnas.indexOf('seleccion_manual')] === true || fila[columnas.indexOf('activo')] === true);

    // Los checkboxes de Sheets pueden devolver false en filas visualmente
    // vacías. Para ReglasResponsables solo los campos de configuración o un
    // booleano true hacen que la fila sea relevante. Así se omiten esos huecos
    // sin ocultar una fila parcial que tenga cualquier campo de configuración,
    // incluidos alcances GENERAL/PERFIL sin columna A.
    if (tabla === 'ReglasResponsables' && !responsibilityHasContent) {
      continue;
    }

    const isScopedResponsibility = scopeIndex >= 0 && actionIndex >= 0 &&
      String(fila[scopeIndex] || '').trim() !== '' && String(fila[actionIndex] || '').trim() !== '';

    if (tabla !== 'ReglasResponsables' && (fila[0] === '' || fila[0] == null) && !isScopedResponsibility) {
      continue;
    }

    const datos = {};

    columnas.forEach((columna, indiceColumna) => {

      datos[columna] = fila[indiceColumna];

    });

    const rowNumber = indice + 1;

    rowRecords.push(Object.freeze({

      rowNumber: rowNumber,

      data: Object.freeze(datos)

    }));

    lastDataRow = rowNumber;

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

  const columnas = ctxColumnasV18_(ctx, tabla);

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
  let physicalValues = valores;
  if (tabla === 'Movimientos') {
    const physicalHeaders = (ctx._physicalHeaders && ctx._physicalHeaders[tabla]) || ctxColumnasV18_(ctx, tabla);
    const availableWidth = physicalHeaders.length - columna + 1;
    const overhangIndex = Math.max(0, availableWidth);
    const unsupported = valores.some(row => row.slice(overhangIndex).some(value => value !== '' && value !== null && value !== undefined));
    if (availableWidth < 0 || unsupported) {
      throw new Error('La escritura requiere las columnas de Movimientos del esquema 1.7.0; la migración estructural está pendiente.');
    }
    if (availableWidth < valores[0].length) {
      physicalValues = valores.map(row => row.slice(0, availableWidth));
      if (!physicalValues[0].length) return;
    }
  }

  ctxContarV18_(ctx, 'rangeWrites');

  // Ante un error del servicio, no conservamos un snapshot posiblemente
  // obsoleto por una escritura que pudo haberse aplicado parcialmente.
  ctxInvalidarTablaV18_(ctx, tabla);

  sh.getRange(
    fila,
    columna,
    physicalValues.length,
    physicalValues[0].length
  ).setValues(physicalValues);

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
