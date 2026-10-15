/**
 * Instrumentación temporal de transición de tareas. Se activa únicamente cuando
 * Script Properties contiene PERF_DIAGNOSTICO_V18=1. No escribe Sheets ni
 * modifica respuestas; emite un resumen estructural a Logger al terminar.
 */
var PERF_DIAGNOSTICO_V18_ACTUAL_ = null;
var PERF_DIAGNOSTICO_V18_HABILITACION_LEIDA_ = false;
var PERF_DIAGNOSTICO_V18_HABILITADO_ = false;

function perfV18Habilitado_() {
  if (PERF_DIAGNOSTICO_V18_HABILITACION_LEIDA_) {
    return PERF_DIAGNOSTICO_V18_HABILITADO_;
  }

  PERF_DIAGNOSTICO_V18_HABILITACION_LEIDA_ = true;
  try {
    PERF_DIAGNOSTICO_V18_HABILITADO_ = PropertiesService.getScriptProperties()
      .getProperty('PERF_DIAGNOSTICO_V18') === '1';
  } catch (e) {
    PERF_DIAGNOSTICO_V18_HABILITADO_ = false;
  }

  return PERF_DIAGNOSTICO_V18_HABILITADO_;
}

function perfV18Ejecutar_(endpoint, ejecutar) {
  if (PERF_DIAGNOSTICO_V18_ACTUAL_) return ejecutar(PERF_DIAGNOSTICO_V18_ACTUAL_);
  if (!perfV18Habilitado_()) return ejecutar();
  const anterior = PERF_DIAGNOSTICO_V18_ACTUAL_;
  const medicion = {
    endpoint: endpoint,
    iniciado: Date.now(),
    fasesMs: {},
    tableLoads: {},
    tableLoadMs: {},
    authMs: 0,
    lockWaitMs: 0,
    writesMs: 0,
    commitMs: 0,
    auditMs: 0,
    offboardingDetailAvailable: null,
    recalcMs: 0,
    detailMs: 0,
    rangeReads: 0,
    rangeWrites: 0,
    batchSystems: 0,
    batchTasksUpdated: 0,
    batchAccessInserted: 0,
    batchAccessUpdated: 0,
    batchAuditEvents: 0,
    ticketTasksUpdated: 0,
    ticketAuditEvents: 0,
    personaInsertada: 0,
    movimientosInsertados: 0,
    tareasInsertadas: 0,
    auditoriasInsertadas: 0,
    assetInserted: 0,
    assetReused: 0,
    tasksUpdated: 0,
    conditionalTasksInserted: 0,
    auditEvents: 0,
    taskTransition: null,
    taskConflict: null,
    v18Db: null
  };
  PERF_DIAGNOSTICO_V18_ACTUAL_ = medicion;
  try {
    return ejecutar(medicion);
  } finally {
    medicion.totalMs = Date.now() - medicion.iniciado;
    PERF_DIAGNOSTICO_V18_ACTUAL_ = anterior;
    try {
      Logger.log('PERF_V18 ' + JSON.stringify(perfV18Resumen_(medicion)));
    } catch (e) {
      // La instrumentación no debe alterar el resultado de negocio.
    }
  }
}

function perfV18Resumen_(m) {
  return {
    endpoint: m.endpoint,
    totalMs: m.totalMs,
    fasesMs: m.fasesMs,
    authMs: m.authMs,
    lockWaitMs: m.lockWaitMs,
    tableLoads: m.tableLoads,
    tableLoadMs: m.tableLoadMs,
    writesMs: m.writesMs,
    commitMs: m.commitMs,
    auditMs: m.auditMs,
    offboardingDetailAvailable: m.offboardingDetailAvailable,
    recalcMs: m.recalcMs,
    detailMs: m.detailMs,
    rangeReads: m.rangeReads,
    rangeWrites: m.rangeWrites,
    batchSystems: m.batchSystems,
    batchTasksUpdated: m.batchTasksUpdated,
    batchAccessInserted: m.batchAccessInserted,
    batchAccessUpdated: m.batchAccessUpdated,
    batchAuditEvents: m.batchAuditEvents,
    ticketTasksUpdated: m.ticketTasksUpdated,
    ticketAuditEvents: m.ticketAuditEvents,
    personaInsertada: m.personaInsertada,
    movimientosInsertados: m.movimientosInsertados,
    tareasInsertadas: m.tareasInsertadas,
    auditoriasInsertadas: m.auditoriasInsertadas,
    assetInserted: m.assetInserted,
    assetReused: m.assetReused,
    tasksUpdated: m.tasksUpdated,
    conditionalTasksInserted: m.conditionalTasksInserted,
    auditEvents: m.auditEvents,
    taskTransition: m.taskTransition,
    taskConflict: m.taskConflict,
    v18Db: m.v18Db
  };
}

function perfV18RegistrarTransicionTarea_(datos) {
  const medicion = PERF_DIAGNOSTICO_V18_ACTUAL_;
  if (!medicion || medicion.endpoint !== 'apiWebCambiarEstadoTarea' || !datos) return;
  medicion.taskTransition = {
    taskCode: datos.taskCode || '',
    expectedState: datos.expectedState || '',
    actualStateBefore: datos.actualStateBefore || '',
    requestedState: datos.requestedState || '',
    finalState: datos.finalState || '',
    requestSeq: Number.isFinite(datos.requestSeq) ? datos.requestSeq : null,
    normalizationDifference: datos.normalizationDifference === true,
    relatedTaskChanges: datos.relatedTaskChanges || []
  };
}

function perfV18RegistrarConflictoTarea_(datos) {
  const medicion = PERF_DIAGNOSTICO_V18_ACTUAL_;
  if (!medicion || medicion.endpoint !== 'apiWebCambiarEstadoTarea' || !datos) return;
  const actualState = datos.actualState == null ? '' : String(datos.actualState);
  const expectedState = datos.expectedState == null ? '' : String(datos.expectedState);
  const requestedState = datos.requestedState == null ? '' : String(datos.requestedState);
  medicion.taskConflict = {
    taskCode: datos.taskCode || '',
    expectedState,
    actualState,
    requestedState,
    targetChanged: actualState !== expectedState,
    alreadyAtRequestedState: actualState === requestedState && expectedState !== actualState,
    normalizationDifference: datos.normalizationDifference === true,
    requestSeq: Number.isFinite(datos.requestSeq) ? datos.requestSeq : null
  };
}

function perfV18FaseInicio_(nombre) {
  return PERF_DIAGNOSTICO_V18_ACTUAL_
    ? { nombre: nombre, inicio: Date.now() }
    : null;
}

function perfV18FaseFin_(marca, destino) {
  if (!marca || !PERF_DIAGNOSTICO_V18_ACTUAL_) return;
  const ms = Date.now() - marca.inicio;
  const m = PERF_DIAGNOSTICO_V18_ACTUAL_;
  m.fasesMs[marca.nombre] = (m.fasesMs[marca.nombre] || 0) + ms;
  if (destino) m[destino] = (m[destino] || 0) + ms;
  if (marca.nombre === 'auth') m.authMs += ms;
}

function perfV18Fase_(nombre, ejecutar, destino) {
  const marca = perfV18FaseInicio_(nombre);
  try { return ejecutar(); }
  finally { perfV18FaseFin_(marca, destino); }
}

function perfV18CargaTabla_(tabla, ejecutar) {
  const m = PERF_DIAGNOSTICO_V18_ACTUAL_;
  if (!m) return ejecutar();
  const inicio = Date.now();
  try { return ejecutar(); }
  finally {
    m.tableLoads[tabla] = (m.tableLoads[tabla] || 0) + 1;
    m.tableLoadMs[tabla] = (m.tableLoadMs[tabla] || 0) + Date.now() - inicio;
  }
}

function perfV18CargaContexto_(tabla, ejecutar) {
  const m = PERF_DIAGNOSTICO_V18_ACTUAL_;
  if (!m) return ejecutar();
  const inicio = Date.now();
  try { return ejecutar(); }
  finally {
    m.tableLoadMs[tabla] = (m.tableLoadMs[tabla] || 0) + Date.now() - inicio;
  }
}

function perfV18AdjuntarMetricasDB_(ctx) {
  if (!PERF_DIAGNOSTICO_V18_ACTUAL_ || !ctx) return;
  const metricas = ctxMetricasV18_(ctx);
  PERF_DIAGNOSTICO_V18_ACTUAL_.v18Db = metricas;
  PERF_DIAGNOSTICO_V18_ACTUAL_.rangeReads = metricas.rangeReads;
  PERF_DIAGNOSTICO_V18_ACTUAL_.rangeWrites = metricas.rangeWrites;
  Object.keys(metricas.tables || {}).forEach(tabla => {
    PERF_DIAGNOSTICO_V18_ACTUAL_.tableLoads[tabla] =
      metricas.tables[tabla].loads;
  });
}
