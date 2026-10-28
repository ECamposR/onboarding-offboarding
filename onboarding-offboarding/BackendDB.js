/**
 * ============================================================
 * ONBOARDING / OFFBOARDING
 * BackendDB.gs
 * Versión: 1.2.1
 * ============================================================
 *
 * Capa interna de acceso a Google Sheets.
 *
 * No llamar directamente desde la interfaz HTML.
 * Los endpoints públicos deberán validar autenticación
 * y autorización antes de utilizar estas funciones.
 *
 * Requiere la constante DB definida en Instalador.gs.
 *
 * CAMBIO 1.2.1:
 * - No utiliza getLastRow() para determinar dónde existen
 *   registros reales.
 * - La última fila de datos se determina mediante la primera
 *   columna de cada tabla, que siempre contiene su ID/clave.
 *
 * Esto evita que validaciones, checkboxes o formato aplicado
 * a filas vacías provoquen inserciones en la fila 1001, etc.
 */

const BACKEND_DB_VERSION = '1.2.1';


/**
 * ============================================================
 * SPREADSHEET Y ESTRUCTURA
 * ============================================================
 */

/**
 * Obtiene el Spreadsheet vinculado.
 */
function dbSpreadsheet_() {

  const ss = SpreadsheetApp.getActiveSpreadsheet();

  if (!ss) {

    throw new Error(
      'No se encontró el Spreadsheet vinculado.'
    );

  }

  return ss;

}


/**
 * Devuelve la estructura declarada de una tabla.
 */
function dbColumnas_(tabla) {

  if (
    !Object.prototype.hasOwnProperty.call(
      DB,
      tabla
    )
  ) {

    throw new Error(
      'Tabla no reconocida: ' + tabla
    );

  }

  return DB[tabla];

}


/**
 * Obtiene una pestaña y verifica sus encabezados.
 */
function dbHoja_(tabla) {

  const ss = dbSpreadsheet_();

  const columnas = dbColumnas_(tabla);

  const sh = ss.getSheetByName(tabla);

  if (!sh) {

    throw new Error(
      'No existe la tabla: ' + tabla
    );

  }

  const columnasFisicas = dbColumnasFisicas_(tabla, sh, columnas);

  if (sh.getMaxColumns() < columnasFisicas.length) {

    throw new Error(
      'Cantidad incorrecta de columnas en ' +
      tabla
    );

  }

  const actuales = sh.getRange(
    1,
    1,
    1,
    columnasFisicas.length
  ).getValues()[0];

  if (
    JSON.stringify(actuales) !==
    JSON.stringify(columnasFisicas)
  ) {

    throw new Error(
      'El esquema de ' +
      tabla +
      ' no coincide con la base de datos instalada.'
    );

  }

  return sh;

}

/**
 * Durante la transición 1.6.0 → 1.7.0 solo Movimientos puede tener el
 * prefijo 1.6 exacto. Las columnas nuevas se proyectan vacías hasta migrar;
 * ningún otro encabezado parcial o distinto se acepta.
 */
function dbColumnasFisicas_(tabla, sh, logicalColumns) {
  const firstNewIndex = tabla === 'Movimientos' ? logicalColumns.indexOf('fecha_salida_real_confirmada') : -1;
  const legacyColumns = firstNewIndex >= 0 ? logicalColumns.slice(0, firstNewIndex) : logicalColumns;
  const readWidth = Math.min(sh.getMaxColumns(), logicalColumns.length);
  if (readWidth < legacyColumns.length) return logicalColumns;
  const headers = sh.getRange(1, 1, 1, readWidth).getValues()[0];
  while (headers.length && (headers[headers.length - 1] === '' || headers[headers.length - 1] == null)) headers.pop();
  if (JSON.stringify(headers) === JSON.stringify(logicalColumns)) return logicalColumns;
  if (firstNewIndex >= 0 && JSON.stringify(headers) === JSON.stringify(legacyColumns)) return legacyColumns;
  throw new Error('El esquema de ' + tabla + ' no coincide con la base de datos instalada.');
}

function dbProyectarFilaLogica_(tabla, row, logicalColumns, physicalColumns) {
  const physical = physicalColumns || logicalColumns;
  return logicalColumns.map(column => {
    const index = physical.indexOf(column);
    return index < 0 ? '' : row[index];
  });
}

function dbFilaParaEscrituraFisica_(tabla, logicalRow, physicalColumns) {
  const physical = physicalColumns || dbColumnas_(tabla);
  const unsupported = logicalRow.slice(physical.length).some(value => value !== '' && value !== null && value !== undefined);
  if (unsupported) throw new Error('La escritura de campos nuevos de Movimientos requiere migrar el esquema a 1.7.0.');
  return logicalRow.slice(0, physical.length);
}


/**
 * ============================================================
 * DETECCIÓN DE FILAS REALES
 * ============================================================
 */

/**
 * Devuelve la última fila que contiene un registro REAL.
 *
 * La fila 1 contiene encabezados.
 *
 * Todas las tablas del proyecto tienen como primera columna
 * un identificador o clave obligatoria:
 *
 * Operaciones         -> operacion_id
 * Usuarios            -> email
 * Permisos            -> email
 * Catalogos           -> tipo
 * Personas            -> persona_id
 * Movimientos         -> movimiento_id
 * Tareas              -> tarea_id
 * Plantillas          -> plantilla_id
 * etc.
 *
 * Por lo tanto, una fila se considera existente únicamente
 * cuando la columna A contiene un valor.
 *
 * Esto evita depender de getLastRow(), que puede verse
 * afectado por checkboxes, validaciones u otras estructuras
 * aplicadas previamente a filas vacías.
 */
function dbUltimaFilaDatos_(tabla) {

  const sh = dbHoja_(tabla);

  const totalFilas =
    sh.getMaxRows();

  if (totalFilas <= 1) {
    return 1;
  }

  const valores = sh.getRange(
    2,
    1,
    totalFilas - 1,
    1
  ).getValues();

  for (
    let i = valores.length - 1;
    i >= 0;
    i--
  ) {

    const valor =
      valores[i][0];

    if (
      valor !== '' &&
      valor !== null
    ) {

      return i + 2;

    }

  }

  return 1;

}


/**
 * Devuelve la siguiente fila disponible para datos reales.
 */
function dbSiguienteFila_(tabla) {

  return dbUltimaFilaDatos_(tabla) + 1;

}


/**
 * Asegura que la hoja disponga de la fila indicada.
 */
function dbAsegurarFila_(sh, filaNecesaria) {

  if (
    filaNecesaria <=
    sh.getMaxRows()
  ) {
    return;
  }

  sh.insertRowsAfter(
    sh.getMaxRows(),
    filaNecesaria -
      sh.getMaxRows()
  );

}


/**
 * ============================================================
 * CONVERSIÓN FILA / OBJETO
 * ============================================================
 */

/**
 * Convierte una fila en objeto.
 */
function dbFilaObjeto_(tabla, fila) {

  const columnas =
    dbColumnas_(tabla);

  const objeto = {};

  columnas.forEach(
    (columna, indice) => {

      objeto[columna] =
        fila[indice];

    }
  );

  return objeto;

}


/**
 * Convierte objeto en fila.
 *
 * No permite propiedades desconocidas.
 */
function dbObjetoFila_(tabla, objeto) {

  const columnas =
    dbColumnas_(tabla);

  Object.keys(objeto).forEach(
    clave => {

      if (
        !columnas.includes(clave)
      ) {

        throw new Error(
          'Campo desconocido en ' +
          tabla +
          ': ' +
          clave
        );

      }

    }
  );

  return columnas.map(
    columna => {

      const valor =
        objeto[columna];

      return (
        valor === undefined ||
        valor === null
      )
        ? ''
        : valor;

    }
  );

}


/**
 * ============================================================
 * LECTURA
 * ============================================================
 */

/**
 * Lee todos los registros reales de una tabla.
 *
 * No lee las filas vacías preparadas con validaciones
 * o checkboxes.
 *
 * USO INTERNO.
 */
function dbLeer_(tabla) {

  return perfV18CargaTabla_(
    tabla,
    () => dbLeerInternoV18_(tabla)
  );

}


function dbLeerInternoV18_(tabla) {

  const sh =
    dbHoja_(tabla);

  const ultimaFila =
    dbUltimaFilaDatos_(tabla);

  if (ultimaFila <= 1) {
    return [];
  }

  const columnas =
    dbColumnas_(tabla);

  const columnasFisicas = dbColumnasFisicas_(tabla, sh, columnas);

  const datos = sh.getRange(
    2,
    1,
    ultimaFila - 1,
    columnasFisicas.length
  ).getValues();

  return datos

    .filter(
      fila =>
        fila[0] !== '' &&
        fila[0] !== null
    )

    .map(
      fila =>
        dbFilaObjeto_(tabla, dbProyectarFilaLogica_(tabla, fila, columnas, columnasFisicas))
    );

}


/**
 * Busca registros que cumplan determinados criterios.
 *
 * Ejemplo:
 *
 * dbBuscar_('Operaciones', {
 *   pais: 'SV',
 *   activa: true
 * });
 */
function dbBuscar_(
  tabla,
  filtros = {}
) {

  const columnas =
    dbColumnas_(tabla);

  Object.keys(filtros).forEach(
    campo => {

      if (
        !columnas.includes(campo)
      ) {

        throw new Error(
          'Filtro desconocido: ' +
          campo
        );

      }

    }
  );

  return dbLeer_(tabla)
    .filter(
      registro => {

        return Object
          .entries(filtros)
          .every(
            ([campo, valor]) =>
              registro[campo] === valor
          );

      }
    );

}


/**
 * Obtiene un registro por una columna identificadora.
 */
function dbPorId_(
  tabla,
  campoId,
  valorId
) {

  if (
    !dbColumnas_(tabla)
      .includes(campoId)
  ) {

    throw new Error(
      'Identificador inválido: ' +
      campoId
    );

  }

  const resultados =
    dbBuscar_(
      tabla,
      {
        [campoId]: valorId
      }
    );

  if (
    resultados.length > 1
  ) {

    throw new Error(
      'Se encontraron identificadores duplicados en ' +
      tabla
    );

  }

  return resultados.length
    ? resultados[0]
    : null;

}


/**
 * ============================================================
 * INSERCIÓN
 * ============================================================
 */

/**
 * Inserta un registro.
 *
 * Debe utilizarse únicamente desde funciones internas
 * que ya hayan validado datos y permisos.
 */
function dbInsertar_(
  tabla,
  objeto,
  campoId
) {

  const columnas =
    dbColumnas_(tabla);

  if (
    !columnas.includes(campoId)
  ) {

    throw new Error(
      'Campo identificador inválido.'
    );

  }

  if (
    objeto[campoId] === undefined ||
    objeto[campoId] === null ||
    String(
      objeto[campoId]
    ).trim() === ''
  ) {

    throw new Error(
      'El identificador del registro es obligatorio.'
    );

  }

  const fila =
    dbObjetoFila_(
      tabla,
      objeto
    );

  const lock =
    LockService.getScriptLock();

  if (
    !lock.tryLock(30000)
  ) {

    throw new Error(
      'No fue posible obtener el bloqueo de escritura.'
    );

  }

  try {

    const sh =
      dbHoja_(tabla);

    const idExistente =
      dbPorId_(
        tabla,
        campoId,
        objeto[campoId]
      );

    if (idExistente) {

      throw new Error(
        'El registro ya existe en ' +
        tabla
      );

    }

    const siguiente =
      dbSiguienteFila_(tabla);

    dbAsegurarFila_(
      sh,
      siguiente
    );

    const columnasFisicas = dbColumnasFisicas_(tabla, sh, columnas);
    sh.getRange(
      siguiente,
      1,
      1,
      columnasFisicas.length
    ).setValues([
      dbFilaParaEscrituraFisica_(tabla, fila, columnasFisicas)
    ]);

    SpreadsheetApp.flush();

    return {

      ok: true,

      tabla: tabla,

      id: objeto[campoId],

      fila: siguiente

    };

  } finally {

    lock.releaseLock();

  }

}


/**
 * ============================================================
 * ACTUALIZACIÓN
 * ============================================================
 */

/**
 * Actualiza únicamente los campos indicados.
 *
 * No permite modificar el identificador.
 *
 * El módulo que invoque esta función debe validar
 * qué campos puede modificar el usuario y registrar
 * posteriormente la acción en Auditoria.
 */
function dbActualizar_(
  tabla,
  campoId,
  valorId,
  cambios
) {

  const columnas =
    dbColumnas_(tabla);

  if (
    !columnas.includes(campoId)
  ) {

    throw new Error(
      'Identificador inválido.'
    );

  }

  if (
    !cambios ||
    typeof cambios !== 'object' ||
    Array.isArray(cambios) ||
    Object.keys(cambios)
      .length === 0
  ) {

    throw new Error(
      'No se proporcionaron cambios válidos.'
    );

  }

  Object.keys(cambios)
    .forEach(
      campo => {

        if (
          !columnas.includes(campo)
        ) {

          throw new Error(
            'Campo desconocido: ' +
            campo
          );

        }

        if (
          campo === campoId
        ) {

          throw new Error(
            'No se permite modificar el identificador.'
          );

        }

      }
    );

  const lock =
    LockService.getScriptLock();

  if (
    !lock.tryLock(30000)
  ) {

    throw new Error(
      'No fue posible obtener el bloqueo de escritura.'
    );

  }

  try {

    const sh =
      dbHoja_(tabla);

    const ultimaFila =
      dbUltimaFilaDatos_(tabla);

    if (
      ultimaFila <= 1
    ) {

      throw new Error(
        'No existen registros en ' +
        tabla
      );

    }

    const indiceId =
      columnas.indexOf(
        campoId
      );

    const columnasFisicas = dbColumnasFisicas_(tabla, sh, columnas);

    const datos =
      sh.getRange(
        2,
        1,
        ultimaFila - 1,
        columnasFisicas.length
      ).getValues();

    const coincidencias = [];

    datos.forEach(
      (fila, indice) => {

        if (
          fila[indiceId] ===
          valorId
        ) {

          coincidencias.push({

            fila:
              indice + 2,

            datos:
            dbProyectarFilaLogica_(tabla, fila, columnas, columnasFisicas)

          });

        }

      }
    );

    if (
      coincidencias.length !== 1
    ) {

      throw new Error(
        coincidencias.length === 0
          ? 'Registro no encontrado.'
          : 'Existen identificadores duplicados.'
      );

    }

    const actual =
      coincidencias[0];

    const anterior =
      dbFilaObjeto_(
        tabla,
        actual.datos
      );

    const actualizado = {

      ...anterior,

      ...cambios

    };

    const filaNueva =
      dbObjetoFila_(
        tabla,
        actualizado
      );

    sh.getRange(
      actual.fila,
      1,
      1,
      columnasFisicas.length
    ).setValues([
      dbFilaParaEscrituraFisica_(tabla, filaNueva, columnasFisicas)
    ]);

    SpreadsheetApp.flush();

    return {

      ok: true,

      anterior: anterior,

      actual: actualizado,

      fila: actual.fila

    };

  } finally {

    lock.releaseLock();

  }

}


/**
 * ============================================================
 * IDENTIFICADORES
 * ============================================================
 */

/**
 * Genera identificador interno UUID.
 */
function dbNuevoId_() {

  return Utilities.getUuid();

}


/**
 * ============================================================
 * DIAGNÓSTICO
 * ============================================================
 */

/**
 * Prueba interna de solo lectura.
 *
 * No modifica datos.
 *
 * Requiere administrador global.
 */
function pruebaBaseDatos() {

  authExigirAdminGlobal_();

  const tablas =
    Object.keys(DB);

  const resultado =
    tablas.map(
      tabla => {

        const registros =
          dbLeer_(tabla);

        return {

          tabla: tabla,

          registros:
            registros.length,

          ultima_fila_real:
            dbUltimaFilaDatos_(tabla)

        };

      }
    );

  Logger.log(
    JSON.stringify(
      resultado,
      null,
      2
    )
  );

  return resultado;

}
