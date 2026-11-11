const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
let fixtureUuidSequence = 0;
let mailApiCalls = 0;
const perfLogLines = [];

const root = path.join(__dirname, '../onboarding-offboarding');
function verificarInicializacionGlobalAppsScript() {
  const sources = fs.readdirSync(root).filter(file => file.endsWith('.js')).sort();
  const loadOrder = sources.slice();
  // Exercise both legal project-file orders around the continuity dependency.
  const continuityIndex = loadOrder.indexOf('ContinuidadAccesosV19.js');
  const proceduresIndex = loadOrder.indexOf('ProcedimientosV19.js');
  if (continuityIndex < 0 || proceduresIndex < 0) throw new Error('Missing continuity initialization sources.');
  const effects = { spreadsheet: 0, lock: 0, mail: 0, uuid: 0, log: 0 };
  const load = order => {
    const gas = vm.createContext({
      console,
      Logger: { log: () => { effects.log++; } },
      SpreadsheetApp: { getActiveSpreadsheet: () => { effects.spreadsheet++; return null; }, flush: () => { effects.spreadsheet++; } },
      LockService: { getScriptLock: () => { effects.lock++; throw new Error('LockService must not run during global initialization.'); } },
      MailApp: { sendEmail: () => { effects.mail++; throw new Error('MailApp must not run during global initialization.'); } },
      Utilities: { getUuid: () => { effects.uuid++; throw new Error('Utilities must not run during global initialization.'); } },
      Session: { getScriptTimeZone: () => 'UTC' }
    });
    order.forEach(file => new vm.Script(fs.readFileSync(path.join(root, file), 'utf8'), { filename: file }).runInContext(gas));
    const contract = vm.runInContext(`({
      destinations: PROCEDIMIENTOS_V19_DESTINOS_FINALES_.slice(),
      continuityDestinations: continuidadV19Destinos_().slice(),
      serviceLoaded: typeof continuidadV19Liberar_ === 'function',
      diagnosticLoaded: typeof diagnosticarContinuidadAccesosV19 === 'function',
      providerServiceLoaded: typeof bajaProveedorV19CrearBorrador_ === 'function',
      providerDiagnosticLoaded: typeof diagnosticarBajasProveedorV19 === 'function',
      phase2PreviewLoaded: typeof previsualizarConfiguracionFase2CV19 === 'function',
      phase2ApplyLoaded: typeof aplicarConfiguracionProveedorFase2CV19 === 'function',
      phase2FAuthorizationPreviewLoaded: typeof previsualizarAutorizacionesFase2FV19 === 'function',
      phase2FCompactSummaryLoaded: typeof resumenConfiguracionFase2FV19 === 'function',
      phase2FAuthorizationApplyLoaded: typeof aplicarAutorizacionJefeContinuidadFase2FV19 === 'function',
      phase2GCompactSummaryLoaded: typeof resumenResponsabilidadesTicketFase2GV19 === 'function',
      phase2GAdminApplyLoaded: typeof aplicarResponsabilidadesTicketFase2GV19 === 'function',
      phase2HContinuitySummaryLoaded: typeof resumenConfiguracionContinuidadFase2HV19 === 'function',
      phase2HContinuityApplyLoaded: typeof aplicarConfiguracionContinuidadFase2HV19 === 'function',
      continuityCustodianExecutionLoaded: typeof continuidadV19EjecutarCambioCustodio_ === 'function',
      continuityReleaseExecutionLoaded: typeof continuidadV19EjecutarLiberacion_ === 'function',
      jefaturaDiagnosticLoaded: typeof diagnosticarJefaturasV19 === 'function',
      jefaturaServiceLoaded: typeof jefaturaV19ConfirmarReasignacion_ === 'function',
      jefaturaAdminApiLoaded: typeof apiWebJefaturasAdministracionV19 === 'function',
      jefaturaLinkServiceLoaded: typeof jefaturaV19ConfirmarVinculacionInicial_ === 'function',
      jefaturaIdentityCatalogLoaded: typeof JEFATURAS_V19_ESTADOS_ !== 'undefined'
    })`, gas);
    if (JSON.stringify(contract.destinations) !== JSON.stringify(contract.continuityDestinations) ||
        contract.destinations.length !== 4 || !contract.serviceLoaded || !contract.diagnosticLoaded || !contract.providerServiceLoaded || !contract.providerDiagnosticLoaded ||
        !contract.phase2PreviewLoaded || !contract.phase2ApplyLoaded || !contract.phase2FAuthorizationPreviewLoaded || !contract.phase2FCompactSummaryLoaded || !contract.phase2FAuthorizationApplyLoaded ||
        !contract.phase2GCompactSummaryLoaded || !contract.phase2GAdminApplyLoaded || !contract.phase2HContinuitySummaryLoaded ||
        !contract.phase2HContinuityApplyLoaded || !contract.continuityCustodianExecutionLoaded || !contract.continuityReleaseExecutionLoaded || !contract.jefaturaDiagnosticLoaded ||
        !contract.jefaturaServiceLoaded || !contract.jefaturaAdminApiLoaded || !contract.jefaturaLinkServiceLoaded || !contract.jefaturaIdentityCatalogLoaded) {
      throw new Error('Apps Script global initialization produced an incomplete continuity and manager identity contract.');
    }
  };
  load(loadOrder);
  load(loadOrder.slice().reverse());
  if (Object.values(effects).some(count => count !== 0)) throw new Error('Global initialization caused an external side effect: ' + JSON.stringify(effects));
  console.log('PASS Apps Script global initialization order, continuity catalogs, and zero load-time side effects');
}

verificarInicializacionGlobalAppsScript();

const context = vm.createContext({
  console,
  Logger: { log: line => perfLogLines.push(String(line)) },
  SpreadsheetApp: { getActiveSpreadsheet: () => context.SpreadsheetApp.activeSpreadsheet },
  MailApp: { sendEmail: () => { mailApiCalls++; throw new Error('Real mail is disabled in test runner'); } },
  Session: { getScriptTimeZone: () => 'UTC' },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
  Utilities: {
    getUuid: () => 'test-uuid-' + (++fixtureUuidSequence),
    formatDate: (value, zone, pattern) => {
      const options = { timeZone: zone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' };
      if (pattern.includes('HH')) Object.assign(options, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
      const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', options).formatToParts(new Date(value)).map(part => [part.type, part.value]));
      const date = parts.year + '-' + parts.month + '-' + parts.day;
      return pattern.includes('HH') ? date + ' ' + parts.hour + ':' + parts.minute + ':' + parts.second : date;
    }
  }
});
const files = [
  'Instalador.js',
  'ProcedimientosV19.js',
  'ContinuidadAccesosV19.js',
  'JefaturasV19.js',
  'BackendDB.js',
  'BackendDBV18.js',
  'BackendAuth.js',
  'BackendMovimientos.js',
  'BackendTareas.js',
  'BackendOnboarding.js',
  'BackendOffboarding.js',
  'DiagnosticoEquipoV19.js',
  'LimpiezaDatosV19.js',
  'DiagnosticoDetalleV19.js',
  'WebDataV18.js',
  'HistorialV19.js',
  'WebDetalleV18.js',
  'WebBatchV173.js',
  'WebApp.js',
  'PerfDiagnosticoV18.js',
  'SalidaEfectivaV19.js',
  'PruebasDBV18.js',
  'PruebasWebV18.js',
  'PruebasTareasV18.js',
  'PruebasBatchV18.js',
  'PruebasTicketV18.js',
  'PruebasCreacionV18.js',
  'PruebasEquipoV18.js',
  'NotificacionesV19.js',
  'DiagnosticoScriptLockV19.js',
  'PruebasSalidaEfectivaV19.js',
  'PruebasIntegracionSalidaEfectivaV19.js',
  'OnboardingLifecycleV19.js',
  'CalendarioAlertasV19.js',
  'EstadosFechaV19.js',
  'PruebaEnvioDirigidoV19.js',
  'PruebasEnvioDirigidoV19.js',
  'PrevisualizacionCorreoV19.js',
  'PruebasPrevisualizacionCorreoV19.js',
  'PruebasNotificacionesV19.js',
  'PruebasScriptLockV19.js',
  'PruebasCalendarioAlertasV19.js',
  'PruebasEstadosFechaV19.js',
  'PruebasLimpiezaDatosV19.js',
  'PruebasDatosSinteticosV19.js',
  'PruebasOnboardingV19E.js',
  'PruebasCancelacionV19.js',
  'PruebasProcedimientosV19.js',
  'PruebasContinuidadAccesosV19.js',
  'ConfiguracionContinuidadFase2HV19.js',
  'PruebasConfiguracionContinuidadFase2HV19.js',
  'PruebasJefaturasV19.js',
  'BajasProveedorV19.js',
  'PruebasBajasProveedorV19.js',
  'ConfiguracionFase2CV19.js',
  'PruebasConfiguracionFase2CV19.js',
  'ConfiguracionFase2FV19.js',
  'PruebasConfiguracionFase2FV19.js',
  'ConfiguracionTicketFase2GV19.js',
  'PruebasConfiguracionTicketFase2GV19.js',
  'PruebasMigracionEsquemaV19.js'
];

for (const file of files) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  new vm.Script(source, { filename: file }).runInContext(context);
}

const suites = [
  'pruebaContextoDBV18Puro',
  'pruebaDashboardBootstrapV18Pura',
  'pruebaDetalleMovimientoV18Pura',
  'pruebaDetalleSalidaEfectivaV19ContextoPura',
  'pruebaCambioTareaV18Pura',
  'pruebaBatchAccesosV18Pura',
  'pruebaRegistroTicketV18Pura',
  'pruebaCreacionOnboardingV18Pura',
  'pruebaRegistroEquipoV18Pura',
  'pruebaSalidaEfectivaV19Pura',
  'pruebaSalidaEfectivaV19ServicioContextoPura',
  'pruebaSalidaEfectivaV19RecalculoOffboardingPura',
  'pruebaSalidaEfectivaV19EstadoUIYWebAdapterPura',
  'pruebaIntegracionCircuitoSalidaEfectivaV19Pura',
  'pruebaNotificacionesV19Pura',
  'pruebaCorreoSalidaEfectivaV19Pura',
  'pruebaNotificacionesV19BPura',
  'pruebaScriptLockV19TemporalPura_',
  'pruebaRobustezDespachadorV19Pura',
  'pruebaCalendarioAlertasV19Pura',
  'pruebaSincronizacionEstadosV19Pura',
  'pruebaLimpiezaDatosV19Pura',
  'pruebaDatosSinteticosV19Pura',
  'pruebaOnboardingV19EPura',
  'pruebaCancelacionProcesoBackendV19Pura',
  'pruebaHistorialMovimientosV19Pura',
  'pruebaDetalleTerminalHistorialV19Pura',
  'pruebaProcedimientosV19Pura',
  'pruebaContinuidadAccesosV19Pura',
  'pruebaConfiguracionContinuidadFase2HV19Pura',
  'pruebaJefaturasV19Pura',
  'pruebaBajasProveedorV19Pura',
  'pruebaConfiguracionFase2CV19Pura',
  'pruebaConfiguracionFase2FV19Pura',
  'pruebaConfiguracionTicketFase2GV19Pura',
  'pruebaMigracionEsquemaResponsablesV19Pura',
  'pruebaMigracionHerenciaResponsablesV19Pura'
];
const requestedSuite = process.env.ONB_SUITE || '';
const requestedSuites = (process.env.ONB_SUITES || '').split(',').map(value => value.trim()).filter(Boolean);
const suiteLimit = Number(process.env.ONB_SUITE_LIMIT || 0);
let suitesToRun = requestedSuites.length
  ? suites.filter(suite => requestedSuites.includes(suite))
  : requestedSuite ? suites.filter(suite => suite === requestedSuite) : suites;
if (suiteLimit > 0) suitesToRun = suitesToRun.slice(0, suiteLimit);
if (requestedSuite && !suitesToRun.length) throw new Error('Unknown suite: ' + requestedSuite);
for (const suite of suitesToRun) {
  if (typeof context[suite] !== 'function') throw new Error('Missing suite: ' + suite);
  context[suite]();
  console.log('PASS ' + suite);
}

const sampleHtml = context.notificacionV19CorreoMuestraFixture_();
const samplePath = path.join(root, 'docs/muestras/correo-salida-efectiva-v19.html');
if (!sampleHtml.includes('OFF-2026-0002') || !sampleHtml.includes('San Salvador') ||
    !sampleHtml.includes('27 de octubre de 2026') ||
    !sampleHtml.includes('Por resolver: <strong>1</strong> · Pendientes: 0 · En proceso: 0 · Bloqueadas: 1 · Completadas: 0') ||
    !sampleHtml.includes('OFF-017') || !sampleHtml.includes('(bloqueada)')) {
  throw new Error('Static sample fixture does not represent the approved OFF-2026-0002 case.');
}
if (process.env.ONB_WRITE_EMAIL_SAMPLE === '1') {
  fs.mkdirSync(path.dirname(samplePath), { recursive: true });
  fs.writeFileSync(samplePath, sampleHtml + '\n');
} else if (fs.existsSync(samplePath) && fs.readFileSync(samplePath, 'utf8') !== sampleHtml + '\n') {
  throw new Error('Static email sample differs from the shared renderer fixture.');
}
if (!fs.existsSync(samplePath)) throw new Error('Static email sample is missing.');
console.log('PASS static sample matches the shared renderer fixture');

const html = fs.readFileSync(path.join(root, 'Index.html'), 'utf8');
for (const actionName of ['confirmArrivalV19', 'noShowArrivalV19', 'rescheduleArrivalV19', 'cancelArrivalV19', 'resolveCancelAccessV19', 'resolveCancelAssetV19']) {
  if (/\b(?:window\s*\.\s*)?(?:confirm|alert)\s*\(/.test(extractInlineFunction(actionName))) {
    throw new Error('Onboarding lifecycle action ' + actionName + ' must not use native confirm()/alert().');
  }
}
const taskHandlerStart = html.indexOf('async function changeTask(');
const taskHandlerEnd = html.indexOf('\n\n  /* ==========================================================\n     EVENTS', taskHandlerStart);
const taskHandlerSource = html.slice(taskHandlerStart, taskHandlerEnd);
const taskBackend = fs.readFileSync(path.join(root, 'BackendTareas.js'), 'utf8');
const taskChangeStart = taskBackend.indexOf('function tareaCambiarEstadoContextoV18_(');
const taskChangeEnd = taskBackend.indexOf('\n\nfunction tareaValidarCambioEstadoV18_', taskChangeStart);
const taskChangeSource = taskBackend.slice(taskChangeStart, taskChangeEnd);
if (!/STATE\.detalle\s*\.tareas\s*\.find\s*\(/.test(taskHandlerSource) ||
    !/estado_esperado:\s*task\.estado/.test(taskHandlerSource) ||
    !/diag_task_action_seq:\s*requestSeq/.test(taskHandlerSource) ||
    !/const requestSeq\s*=\s*\+\+taskActionSeq/.test(taskHandlerSource) ||
    !/if\s*\(STATE\.taskMutationPending\)\s*\{\s*toast\(/.test(taskHandlerSource) ||
    !/taskMutationTryAcquireV18_\(STATE,\s*taskId,\s*state\)/.test(taskHandlerSource) ||
    !/tareaActual\.estado\s*!==\s*estadoBaseConflicto/.test(taskChangeSource) ||
    !/perfV18RegistrarConflictoTarea_\(/.test(taskChangeSource) ||
    !/perfV18RegistrarTransicionTarea_\(/.test(taskChangeSource) ||
    !/ctxInvalidarTablaV18_\(ctx,\s*'Tareas'\)/.test(taskChangeSource) ||
    /apiWebDetalleMovimiento|apiDetalleOnboarding/.test(taskHandlerSource)) {
  throw new Error('Task action must read the current target state, revalidate fresh state under lock, and apply delta without detail reload');
}
if (!/button\.disabled/.test(taskHandlerSource) || !/control\.disabled\s*=\s*true/.test(taskHandlerSource)) {
  throw new Error('Task RPC must preserve the clicked-button guard and disable all task controls');
}
if (!/function taskButton\([\s\S]*taskMutationButtonStateV18_\(STATE,\s*id,\s*state\)/.test(html) ||
    !/aria-disabled="' \+ moreDisabled/.test(html) ||
    !/if\s*\(STATE\.taskMutationPending\)\s*\{\s*event\.preventDefault\(\)/.test(html)) {
  throw new Error('Rerendered task actions and More menu must obey the task mutex');
}
const taskDeltaApplyAt = taskHandlerSource.indexOf('STATE.detalle = {');
const taskLockedRenderAt = taskHandlerSource.indexOf('renderDetail();', taskDeltaApplyAt);
const taskUnlockAt = taskHandlerSource.indexOf('taskMutationReleaseV18_(STATE)');
if ((taskHandlerSource.match(/\bserver\s*\(/g) || []).length !== 1 ||
    taskDeltaApplyAt < 0 || taskLockedRenderAt < taskDeltaApplyAt || taskUnlockAt < taskLockedRenderAt ||
    taskHandlerSource.indexOf('taskMutationTryAcquireV18_(STATE, taskId, state)') > taskHandlerSource.indexOf('const requestSeq = ++taskActionSeq') ||
    /STATE\.detalle\s*=\s*detalleAnterior|dashboardDirtyAnterior/.test(taskHandlerSource)) {
  throw new Error('Task mutex lifecycle must apply/render delta before release and preserve current STATE on error');
}
console.log('PASS task concurrency is per-target, uses current STATE after deltas, and refreshes the mutable snapshot under lock');

const taskMutexState = vm.runInNewContext('(' + extractInlineFunction('taskMutationTryAcquireV18_') + ')');
const taskMutexRelease = vm.runInNewContext('(' + extractInlineFunction('taskMutationReleaseV18_') + ')');
const taskMutexUi = vm.runInNewContext('(' + extractInlineFunction('taskMutationButtonStateV18_') + ')');
const mutexFixture = { taskMutationPending: null, detail: { tasks: ['A:PENDIENTE', 'B:PENDIENTE', 'C:PENDIENTE'] } };
let mutexRpcCount = 0;
let mutexRequestSeq = 0;
if (taskMutexState(mutexFixture, 'A', 'COMPLETADA')) { mutexRpcCount++; mutexRequestSeq++; }
if (taskMutexState(mutexFixture, 'B', 'COMPLETADA')) { mutexRpcCount++; mutexRequestSeq++; }
if (taskMutexState(mutexFixture, 'C', 'COMPLETADA')) { mutexRpcCount++; mutexRequestSeq++; }
if (mutexRpcCount !== 1 || mutexRequestSeq !== 1 || !taskMutexUi(mutexFixture, 'B', 'COMPLETADA').disabled ||
    !taskMutexUi(mutexFixture, 'A', 'COMPLETADA').busy) {
  throw new Error('Rapid task clicks must issue one RPC and rerendered buttons remain disabled');
}
mutexFixture.detail.tasks[0] = 'A:COMPLETADA';
taskMutexRelease(mutexFixture);
if (!taskMutexState(mutexFixture, 'B', 'COMPLETADA')) throw new Error('Next task should be allowed after delta render and mutex release');
mutexRpcCount++;
mutexRequestSeq++;
if (mutexRpcCount !== 2 || mutexRequestSeq !== 2) throw new Error('Accepted task action should consume one request sequence');

const errorMutexFixture = { taskMutationPending: null, detail: { confirmedDelta: 'prior-success' } };
taskMutexState(errorMutexFixture, 'A', 'COMPLETADA');
taskMutexRelease(errorMutexFixture);
if (errorMutexFixture.taskMutationPending !== null || errorMutexFixture.detail.confirmedDelta !== 'prior-success') {
  throw new Error('Task error release must preserve already-confirmed STATE');
}
console.log('PASS rapid-click mutex, disabled rerenders, serialized follow-up, error release, and request sequence');
const taskBeforeRegistration = vm.runInNewContext('(' + extractInlineFunction('taskPlazoAnteriorRegistroV19_') + ')');
const dashboardPriority = vm.runInNewContext(
  '(' + extractInlineFunction('dashboardTaskPriorityV18_') + ')',
  { formatDate: value => 'DATE:' + value, taskPlazoAnteriorRegistroV19_: taskBeforeRegistration }
);
const visibleDashboardTasks = vm.runInNewContext(
  '(' + extractInlineFunction('dashboardVisibleTasksV18_') + ')'
);
const movementNeedsAttention = vm.runInNewContext(
  '(' + extractInlineFunction('dashboardMovementNeedsAttentionV18_') + ')'
);
const attentionMovementIds = vm.runInNewContext(
  '(' + extractInlineFunction('dashboardAttentionMovementIdsV18_') + ')',
  {
    dashboardTaskPriorityV18_: dashboardPriority,
    dashboardMovementNeedsAttentionV18_: vm.runInNewContext('(' + extractInlineFunction('dashboardMovementNeedsAttentionV18_') + ')')
  }
);
const filterDashboardMovements = vm.runInNewContext(
  '(' + extractInlineFunction('dashboardFilterMovementsV18_') + ')'
);
const movementNextStep = vm.runInNewContext(
  '(' + extractInlineFunction('dashboardMovementNextStepV18_') + ')'
);
const temporalLabel = vm.runInNewContext(
  '(' + extractInlineFunction('dashboardTemporalLabelV18_') + ')',
  { formatDate: value => 'DATE:' + value }
);
const attentionVisible = vm.runInNewContext(
  '(' + extractInlineFunction('dashboardAttentionVisibleV18_') + ')',
  { dashboardVisibleTasksV18_: visibleDashboardTasks }
);
const catalogName = vm.runInNewContext(
  '(' + extractInlineFunction('dashboardCatalogNameV18_') + ')'
);
const taskGroups = vm.runInNewContext(
  '(' + extractInlineFunction('taskPresentationGroupsV18_') + ')'
);
const observationHistory = vm.runInNewContext(
  '(' + extractInlineFunction('observationHistoryV18_') + ')'
);
const observationDateLabel = vm.runInNewContext(
  '(' + extractInlineFunction('observationDateLabelV18_') + ')'
);
const taskFixtures = [
  { tarea_id: 'P-2', codigo_catalogo: 'ON-020', estado: 'PENDIENTE', fecha_limite: '2026-10-05' },
  { tarea_id: 'D-1', codigo_catalogo: 'ON-001', estado: 'COMPLETADA', fecha_limite: '2026-10-04' },
  { tarea_id: 'B-1', codigo_catalogo: 'ON-030', estado: 'BLOQUEADA', fecha_limite: '2026-10-10' },
  { tarea_id: 'N-1', codigo_catalogo: 'ON-040', estado: 'NO_APLICA', fecha_limite: '2026-10-02' },
  { tarea_id: 'E-1', codigo_catalogo: 'ON-010', estado: 'EN_PROCESO', fecha_limite: '2026-10-09' },
  { tarea_id: 'P-1', codigo_catalogo: 'ON-001', estado: 'PENDIENTE', fecha_limite: '2026-10-01' }
];
const emptyTaskGroups = taskGroups([]);
if (emptyTaskGroups.active.length || emptyTaskGroups.resolved.length) throw new Error('Empty task grouping failed');
const groupedTasks = taskGroups(taskFixtures);
if (groupedTasks.active.map(task => task.estado + ':' + task.tarea_id).join(',') !==
    'BLOQUEADA:B-1,EN_PROCESO:E-1,PENDIENTE:P-1,PENDIENTE:P-2' ||
    groupedTasks.resolved.map(task => task.estado + ':' + task.tarea_id).join(',') !== 'NO_APLICA:N-1,COMPLETADA:D-1') {
  throw new Error('Active/resolved task grouping or presentation ordering failed');
}
if (taskGroups(taskFixtures.filter(task => !['COMPLETADA', 'NO_APLICA'].includes(task.estado))).resolved.length ||
    taskGroups(taskFixtures.filter(task => ['COMPLETADA', 'NO_APLICA'].includes(task.estado))).active.length !== 0) {
  throw new Error('Only-active and only-resolved task groups failed');
}
const observationFixture = '[2026-10-01 09:15] ana@example.test: Primera nota\ncontinúa\n[2026-10-05 14:32] juan@example.test: Nota más reciente';
const parsedObservations = observationHistory(observationFixture);
if (parsedObservations.length !== 2 || parsedObservations[0].author !== 'juan@example.test' ||
    parsedObservations[0].text !== 'Nota más reciente' || parsedObservations[1].text !== 'Primera nota\ncontinúa' ||
    observationDateLabel(parsedObservations[0]) !== '05/10/2026 · 14:32') {
  throw new Error('Observation metadata parsing, continuation, or newest-first order failed');
}
const legacyObservation = observationHistory('Nota histórica\nsegunda línea');
if (legacyObservation.length !== 1 || legacyObservation[0].author || legacyObservation[0].date ||
    legacyObservation[0].text !== 'Nota histórica\nsegunda línea') {
  throw new Error('Unstructured observation fallback must preserve text without inventing metadata');
}
if (observationHistory('[2026-10-05 14:32] ana@example.test:').length !== 0) {
  throw new Error('Empty observation should not render as a history entry');
}
const taskTabSource = html.slice(html.indexOf('function renderTaskTab('), html.indexOf('function renderTask(', html.indexOf('function renderTaskTab(')));
if (!/aria-controls="completed-task-group"/.test(taskTabSource) || !/Ver completadas \(' \+ groups\.resolved\.length/.test(taskTabSource) ||
    !/Ocultar completadas/.test(taskTabSource) || !/groups\.resolved\.find\(task => task\.tarea_id === STATE\.dashboardTaskFocusId\)/.test(taskTabSource)) {
  throw new Error('Completed group must be local, accessible, and auto-expanded for focused resolved task');
}
const completedToggleStart = html.indexOf('const toggleCompleted = target.closest');
const completedToggleEnd = html.indexOf('const submitOn =', completedToggleStart);
if (completedToggleStart < 0 || completedToggleEnd < 0 || /\bserver\s*\(/.test(html.slice(completedToggleStart, completedToggleEnd))) {
  throw new Error('Expanding/collapsing completed tasks must not call backend');
}
const openFromDashboard = html.slice(html.indexOf('async function openMovement('), html.indexOf('function renderDetail(', html.indexOf('async function openMovement(')));
if (!/STATE\.dashboardTaskFocusId = options && options\.taskId/.test(openFromDashboard) ||
    !/STATE\.dashboardTaskFocusId = ''/.test(openFromDashboard)) {
  throw new Error('Task focus request must be cleared after opening/focusing the task');
}
if (!/data-workflow-go/.test(html.slice(html.indexOf('function renderTask('), html.indexOf('function renderGenericTaskActions(')))) {
  throw new Error('Structured linked tasks must retain contextual navigation');
}
if (!/function renderGenericTaskActions\([\s\S]*taskButton\(task\.tarea_id, 'COMPLETADA', 'Completar'/.test(html)) {
  throw new Error('Manual task completion action was removed');
}
if ((html.match(/aria-label="Seleccionar (?:recepción|habilitación) de /g) || []).length < 2 || /<span>Elegir<\/span>/.test(html)) {
  throw new Error('Access checkboxes need accessible labels without visible repeated Elegir text');
}
console.log('PASS task groups, resolved toggle/focus, linked/manual task actions, observation metadata/order, and access checkbox labels');
const dueFixtures = [
  { tarea_id: 'future', codigo_movimiento: 'ONB-4', codigo_tarea: 'D', fecha_limite: '2026-10-12', estado: 'PENDIENTE' },
  { tarea_id: 'tomorrow', codigo_movimiento: 'ONB-3', codigo_tarea: 'C', fecha_limite: '2026-10-06', estado: 'PENDIENTE' },
  { tarea_id: 'today', codigo_movimiento: 'ONB-2', codigo_tarea: 'B', fecha_limite: '2026-10-05', estado: 'PENDIENTE' },
  { tarea_id: 'overdue', codigo_movimiento: 'ONB-1', codigo_tarea: 'A', fecha_limite: '2026-10-03', estado: 'PENDIENTE' },
  { tarea_id: 'blocked', codigo_movimiento: 'ONB-5', codigo_tarea: 'E', fecha_limite: '2026-10-05', estado: 'BLOQUEADA' },
  { tarea_id: 'no-date', codigo_movimiento: 'ONB-6', codigo_tarea: 'F', fecha_limite: '', estado: 'PENDIENTE' }
];
const prioritizedDates = dashboardPriority(dueFixtures, '2026-10-05');
if (prioritizedDates.map(entry => entry.task.tarea_id).join(',') !== 'blocked,overdue,today,tomorrow,future,no-date') {
  throw new Error('Dashboard urgency order must be blocked, overdue, today, dated future, then undated');
}
const urgencyById = Object.fromEntries(prioritizedDates.map(entry => [entry.task.tarea_id, entry.urgency]));
if (urgencyById.blocked !== 'Hoy' || urgencyById.overdue !== 'Vencida · 2 días' || urgencyById.today !== 'Hoy' ||
    urgencyById.tomorrow !== 'Mañana' || urgencyById.future !== 'DATE:2026-10-12' || urgencyById['no-date'] !== 'Sin fecha') {
  throw new Error('Dashboard due-date urgency labels incorrect');
}
if (!taskBeforeRegistration('2026-10-09', '2026-10-13 00:30:00') ||
    taskBeforeRegistration('2026-10-13', '2026-10-13 00:30:00') ||
    taskBeforeRegistration('2026-10-14', '2026-10-13 00:30:00') ||
    taskBeforeRegistration('2026-10-09', '') ||
    taskBeforeRegistration('2026-02-30', '2026-03-01 00:00:00')) {
  throw new Error('Late-at-registration label must require valid, sufficient local timestamps and a strictly earlier deadline.');
}
const classifiedDue = dashboardPriority([{ tarea_id: 'late-at-registration', fecha_limite: '2026-10-09', registrado_at: '2026-10-13 00:30:00', estado: 'PENDIENTE' }], '2026-10-13')[0];
if (!classifiedDue.plazoAnteriorRegistro || classifiedDue.urgency !== 'Vencida · 4 días') throw new Error('Late-at-registration context must complement, not replace, normal overdue urgency.');
if (dashboardPriority([], '2026-10-05').length !== 0 || dashboardPriority([dueFixtures[2]], '2026-10-05').length !== 1) {
  throw new Error('Dashboard priority must support empty and single-task cases');
}
const stable = dashboardPriority([
  { tarea_id: 'z', codigo_movimiento: 'ONB-1', codigo_tarea: 'A', fecha_limite: '2026-10-08', estado: 'PENDIENTE' },
  { tarea_id: 'b', codigo_movimiento: 'ONB-1', codigo_tarea: 'A', fecha_limite: '2026-10-08', estado: 'PENDIENTE' },
  { tarea_id: 'a', codigo_movimiento: 'ONB-1', codigo_tarea: 'A', fecha_limite: '2026-10-08', estado: 'PENDIENTE' }
], '2026-10-05');
if (stable.map(entry => entry.task.tarea_id).join(',') !== 'a,b,z') throw new Error('Dashboard tie sorting is not deterministic');
const twentyFive = Array.from({ length: 25 }, (_, index) => ({ task: { tarea_id: 'T-' + index } }));
if (visibleDashboardTasks(twentyFive, false, 5).length !== 5 || visibleDashboardTasks(twentyFive, true, 5).length !== 25 ||
    visibleDashboardTasks(twentyFive, false, 5)[4].task.tarea_id !== 'T-4') {
  throw new Error('Dashboard initial limit/expand behavior failed');
}
if (visibleDashboardTasks(dashboardPriority(dueFixtures.slice(0, 5), '2026-10-05'), false, 5).length !== 5 ||
    visibleDashboardTasks(dashboardPriority([dueFixtures[2]], '2026-10-05'), false, 5).length !== 1) {
  throw new Error('Dashboard 1-task and 5-task display limits failed');
}
const mixed25 = [
  ...Array.from({ length: 3 }, (_, i) => ({ tarea_id: 'B-' + i, codigo_movimiento: 'ONB-B' + i, codigo_tarea: 'B', fecha_limite: '2026-10-07', estado: 'BLOQUEADA' })),
  ...Array.from({ length: 4 }, (_, i) => ({ tarea_id: 'O-' + i, codigo_movimiento: 'ONB-O' + i, codigo_tarea: 'O', fecha_limite: '2026-10-04', estado: 'PENDIENTE' })),
  ...Array.from({ length: 5 }, (_, i) => ({ tarea_id: 'H-' + i, codigo_movimiento: 'ONB-H' + i, codigo_tarea: 'H', fecha_limite: '2026-10-05', estado: 'PENDIENTE' })),
  ...Array.from({ length: 13 }, (_, i) => ({ tarea_id: 'F-' + i, codigo_movimiento: 'ONB-F' + i, codigo_tarea: 'F', fecha_limite: '2026-10-08', estado: 'PENDIENTE' }))
];
const mixedPriority25 = dashboardPriority(mixed25, '2026-10-05');
if (mixedPriority25.length !== 25 || visibleDashboardTasks(mixedPriority25, false, 5).map(e => e.task.tarea_id).join(',') !== 'B-0,B-1,B-2,O-0,O-1') {
  throw new Error('25-task mixed urgency ranking must sort fully before applying the visible limit');
}
if (!/Ver todas las tareas \(' \+ prioritized\.length \+ '\)/.test(html) || !/Mostrar menos/.test(html) || !/aria-expanded="' \+ STATE\.dashboardTasksExpanded/.test(html)) {
  throw new Error('Dashboard expansion counter or accessibility state is missing');
}
const dashboardToggleStart = html.indexOf('const expandTasks = target.closest');
const dashboardToggleEnd = html.indexOf('if (await handleOpenMovementClickV19_(event)) return;', dashboardToggleStart);
if (dashboardToggleStart < 0 || dashboardToggleEnd < 0 || /\bserver\s*\(|refreshDashboard\(/.test(html.slice(dashboardToggleStart, dashboardToggleEnd))) {
  throw new Error('Expanding dashboard tasks must be local and issue no RPC');
}
if (!/open\.dataset\.openTaskId \? \{ taskId: open\.dataset\.openTaskId \}/.test(html) ||
    !/options && options\.taskId \? 'tasks' : 'summary'/.test(html) ||
    !/detail-task-' \+ esc\(task\.tarea_id\)/.test(html)) {
  throw new Error('Dashboard task click must open its movement on Tasks and focus the task');
}
const openMovementStart = html.indexOf('async function openMovement(');
const openMovementEnd = html.indexOf('function renderDetail(', openMovementStart);
if ((html.slice(openMovementStart, openMovementEnd).match(/\bserver\s*\(/g) || []).length !== 1 ||
    !/STATE\.dashboard\.mis_tareas \|\| \[\], dashboardTodayISO_\(\)/.test(html)) {
  throw new Error('Task priority must always derive from current local dashboard state; task open uses one existing detail RPC');
}
console.log('PASS dashboard priority, urgency labels, deterministic ordering, initial limit, local expansion, and task navigation');

const movementFixture = (movement_id, tipo, overrides = {}) => ({
  movimiento_id: movement_id, tipo: tipo, persona: movement_id + ' persona', codigo: movement_id,
  operacion_id: 'OP-1', fecha_efectiva: '2026-10-10', progreso: 40,
  bloqueadas: 0, estado_etiqueta: 'En preparación', ...overrides
});
const dashboardMovementsFixture = [
  movementFixture('M-ON-1', 'ONBOARDING'),
  movementFixture('M-ON-2', 'ONBOARDING', { bloqueadas: 1 }),
  movementFixture('M-OFF-1', 'OFFBOARDING'),
  movementFixture('M-READY', 'ONBOARDING', { progreso: 100, estado: 'LISTO_PARA_INGRESO', fecha_efectiva: '2026-10-12' }),
  movementFixture('M-LATE', 'OFFBOARDING', { fecha_efectiva: '2026-10-04' }),
  movementFixture('M-CONFIRM', 'ONBOARDING', { estado: 'PENDIENTE_CONFIRMACION', progreso: 100, fecha_efectiva: '2026-10-12' }),
  movementFixture('M-NOSHOW', 'ONBOARDING', { estado: 'INGRESO_NO_REALIZADO', progreso: 100, fecha_efectiva: '2026-10-12' })
];
const dashboardTaskFixture = [
  { tarea_id: 'T-BLOCK', movimiento_id: 'M-ON-2', codigo_movimiento: 'M-ON-2', codigo_tarea: 'ON-20', descripcion: 'Asignar correo', persona: 'M-ON-2 persona', estado: 'BLOQUEADA', fecha_limite: '2026-10-12' },
  { tarea_id: 'T-DUE', movimiento_id: 'M-ON-1', codigo_movimiento: 'M-ON-1', codigo_tarea: 'ON-10', descripcion: 'Entrega laptop', persona: 'M-ON-1 persona', estado: 'PENDIENTE', fecha_limite: '2026-10-05' },
  { tarea_id: 'T-TOM', movimiento_id: 'M-OFF-1', codigo_movimiento: 'M-OFF-1', codigo_tarea: 'OFF-10', descripcion: 'Validar salida', persona: 'M-OFF-1 persona', estado: 'EN_PROCESO', fecha_limite: '2026-10-06' }
];
const attnIds = attentionMovementIds(dashboardMovementsFixture, dashboardTaskFixture, '2026-10-05');
if (attnIds.join(',') !== 'M-ON-1,M-ON-2,M-LATE,M-CONFIRM,M-NOSHOW') {
  throw new Error('Movement attention should derive from blocked count, due tasks, passed effective dates, and pending onboarding decisions');
}
if (attentionMovementIds([], [], '2026-10-05').length !== 0 ||
    attentionMovementIds([movementFixture('ONLY-ON', 'ONBOARDING')], [], '2026-10-05').length !== 0) {
  throw new Error('Empty and ordinary onboarding dashboard fixtures should not invent attention');
}
if (!movementNeedsAttention(dashboardMovementsFixture[1], [], '2026-10-05') ||
    movementNeedsAttention(dashboardMovementsFixture[3], [], '2026-10-05') ||
    !movementNeedsAttention(dashboardMovementsFixture[4], [], '2026-10-05')) {
  throw new Error('Blocked, ready, and overdue movement attention signals are incorrect');
}
const movementActionItems = vm.runInNewContext('(' + extractInlineFunction('dashboardMovementActionItemsV19_') + ')');
const lifecycleActionMovements = dashboardMovementsFixture.slice(-2);
const hrActions = movementActionItems(lifecycleActionMovements, { permisos: [{ rol: 'RRHH', operacion_id: 'OP-1' }] });
const wrongOperationActions = movementActionItems(lifecycleActionMovements, { permisos: [{ rol: 'RRHH', operacion_id: 'OTHER' }] });
const itActions = movementActionItems(lifecycleActionMovements, { permisos: [{ rol: 'IT', operacion_id: 'OP-1' }] });
const adminActions = movementActionItems(lifecycleActionMovements, { admin_global: true, permisos: [] });
const statusBadge = vm.runInNewContext('(' + extractInlineFunction('dashboardMovementStatusBadgeV19_') + ')');
if (hrActions.length !== 2 || wrongOperationActions.length || itActions.length || adminActions.length !== 2 ||
    statusBadge(lifecycleActionMovements[0]).label !== 'Confirmación pendiente') {
  throw new Error('Dashboard must expose pending arrival decisions only to scoped RRHH/admin and label them explicitly');
}
const dashboardElements = { stats: { innerHTML: '' }, dashboardOverview: { textContent: '' }, myTasks: { innerHTML: '' } };
const dashboardRenderContext = vm.createContext({
  STATE: { dashboard: { movimientos: [lifecycleActionMovements[0]], mis_tareas: [] }, dashboardTasksExpanded: false },
  bootstrapUser: { email: 'hr@example.test', admin_global: false, permisos: [{ rol: 'RRHH', operacion_id: 'OP-1' }] },
  dashboardTodayISO_: () => '2026-10-12', dashboardMovementActionItemsV19_: movementActionItems,
  dashboardTaskPriorityV18_: dashboardPriority, dashboardAttentionVisibleV18_: entries => entries,
  dashboardAttentionMovementIdsV18_: vm.runInNewContext('(' + extractInlineFunction('dashboardAttentionMovementIdsV18_') + ')', {
    dashboardTaskPriorityV18_: () => [], dashboardMovementNeedsAttentionV18_: vm.runInNewContext('(' + extractInlineFunction('dashboardMovementNeedsAttentionV18_') + ')')
  }),
  esc: value => String(value), operationName: () => '', formatDate: value => value,
  document: { getElementById: id => dashboardElements[id] }
});
dashboardRenderContext.STATE.bootstrap = { usuario: dashboardRenderContext.bootstrapUser };
for (const name of ['renderStats', 'renderMyTasks']) vm.runInContext(extractInlineFunction(name), dashboardRenderContext);
dashboardRenderContext.renderStats();
dashboardRenderContext.renderMyTasks();
if (!dashboardElements.stats.innerHTML.includes('1</div>') || !dashboardElements.dashboardOverview.textContent.includes('1 requieren atención') ||
    !dashboardElements.myTasks.innerHTML.includes('Confirmar resultado del ingreso') || dashboardElements.myTasks.innerHTML.includes('Sin tareas asignadas')) {
  throw new Error('Dashboard must count and surface pending HR decisions without inventing tasks');
}
dashboardRenderContext.STATE.dashboard.mis_tareas = [{ tarea_id: 'TASK-LATE', movimiento_id: 'MOV-LATE', descripcion: 'Solicitar credenciales', persona: 'Persona', codigo_movimiento: 'ONB-TEST', estado: 'PENDIENTE', fecha_limite: '2026-10-09', registrado_at: '2026-10-13 00:30:00' }];
dashboardRenderContext.renderMyTasks();
if (!dashboardElements.myTasks.innerHTML.includes('Plazo anterior al registro') || !dashboardElements.myTasks.innerHTML.includes('El plazo planificado ya había pasado cuando se registró este onboarding.') || !dashboardElements.myTasks.innerHTML.includes('Vencida · 3 días')) {
  throw new Error('Dashboard attention must show the late-at-registration explanation while preserving its overdue label.');
}
dashboardRenderContext.STATE.dashboard.mis_tareas = [];
dashboardRenderContext.STATE.bootstrap.usuario = { email: 'it@example.test', admin_global: false, permisos: [{ rol: 'IT', operacion_id: 'OP-1' }] };
dashboardRenderContext.renderMyTasks();
if (!dashboardElements.myTasks.innerHTML.includes('Sin tareas asignadas') || dashboardElements.myTasks.innerHTML.includes('Confirmar resultado del ingreso')) {
  throw new Error('Dashboard must keep the pending HR decision hidden from IT');
}
const operationLookup = { 'OP-1': 'Oficina Central' };
if (filterDashboardMovements(dashboardMovementsFixture, 'ALL', attnIds, '', operationLookup).length !== 7 ||
    filterDashboardMovements(dashboardMovementsFixture, 'ONBOARDING', attnIds, '', operationLookup).length !== 5 ||
    filterDashboardMovements(dashboardMovementsFixture, 'OFFBOARDING', attnIds, '', operationLookup).length !== 2 ||
    filterDashboardMovements(dashboardMovementsFixture, 'ATTENTION', attnIds, '', operationLookup).map(m => m.movimiento_id).join(',') !== attnIds.join(',')) {
  throw new Error('Local dashboard filters must cover all, onboarding, offboarding, and attention');
}
if (filterDashboardMovements(dashboardMovementsFixture, 'ALL', attnIds, 'm-on-1', operationLookup).length !== 1 ||
    filterDashboardMovements(dashboardMovementsFixture, 'ALL', attnIds, 'oficina central', operationLookup).length !== 7 ||
    filterDashboardMovements(dashboardMovementsFixture, 'ALL', attnIds, 'no existe', operationLookup).length !== 0) {
  throw new Error('Dashboard local search must match persona/code/operation and support no results');
}
const readyStep = movementNextStep({ ...dashboardMovementsFixture[3], estado_etiqueta: 'Listo para ingreso' }, []);
const blockedStep = movementNextStep(dashboardMovementsFixture[1], dashboardPriority(dashboardTaskFixture, '2026-10-05').filter(entry => entry.task.movimiento_id === 'M-ON-2'));
const dueStep = movementNextStep(dashboardMovementsFixture[0], dashboardPriority(dashboardTaskFixture, '2026-10-05').filter(entry => entry.task.movimiento_id === 'M-ON-1'));
if (readyStep.label !== 'Listo' || readyStep.text !== 'Listo para ingreso. Sin acciones pendientes.' ||
    blockedStep.label !== 'Motivo del bloqueo' || blockedStep.text !== 'No se registró el motivo.' || blockedStep.task !== 'Asignar correo' ||
    dueStep.label !== 'Siguiente paso' || dueStep.text !== 'Entrega laptop') {
  throw new Error('Movement next-step derivation should identify the task and show a neutral missing-reason message for blocked cases');
}
const blockedSummaryFallback = movementNextStep({ bloqueadas: 1, bloqueo_tarea: 'Verificar accesos', bloqueo_motivo: 'Esperando autorización.' }, []);
if (blockedSummaryFallback.label !== 'Motivo del bloqueo' || blockedSummaryFallback.task !== 'Verificar accesos' || blockedSummaryFallback.text !== 'Esperando autorización.') {
  throw new Error('Movement summary must expose its grouped blocked-task reason when the task is not in the current user task list');
}
if (temporalLabel(dashboardMovementsFixture[4], '2026-10-05') !== 'Fecha efectiva vencida' ||
    temporalLabel(dashboardMovementsFixture[3], '2026-10-05') !== 'En 7 días' ||
    temporalLabel(movementFixture('NO-DATE', 'ONBOARDING', { fecha_efectiva: '' }), '2026-10-05') !== 'Sin fecha efectiva') {
  throw new Error('Movement temporal signals must handle late, future, and missing effective dates');
}
const attentionTasks = dashboardPriority(Array.from({ length: 6 }, (_, index) => ({
  tarea_id: 'A-' + index, movimiento_id: 'M-' + index, codigo_movimiento: 'M-' + index,
  codigo_tarea: 'T-' + index, estado: index === 0 ? 'BLOQUEADA' : 'PENDIENTE',
  fecha_limite: index === 1 ? '2026-10-04' : '2026-10-08', descripcion: 'Tarea ' + index, persona: 'Persona ' + index
})), '2026-10-05');
if (attentionVisible(attentionTasks, false, 3).length !== 3 || attentionVisible(attentionTasks, true, 3).length !== 6 ||
    attentionVisible(attentionTasks, false, 3)[0].task.tarea_id !== 'A-0' || catalogName([{ codigo: 'P1', nombre: 'Laptop' }], 'P1') !== 'Laptop') {
  throw new Error('Attention panel must rank then limit to three, expand locally, and resolve catalog labels');
}
const dashboardSource = html.slice(html.indexOf('function renderDashboard('), html.indexOf('async function refreshDashboard(', html.indexOf('function renderDashboard(')));
const filterListenerStart = html.indexOf("  document.querySelectorAll('[data-dashboard-filter]')");
const searchListenerEnd = html.indexOf("document.getElementById('dashboardSearch').addEventListener", filterListenerStart);
const dashboardLocalEvents = html.slice(filterListenerStart, searchListenerEnd + 300);
if (!/data-open-task-id/.test(dashboardSource) || !/data-open-movement/.test(dashboardSource) ||
    /server\s*\(|refreshDashboard\(/.test(dashboardLocalEvents) ||
    !/Tu atención ahora/.test(html) || !/Movimientos en curso/.test(html) || /Últimas acciones/.test(html)) {
  throw new Error('Movement dashboard must focus a selected task, keep local interactions RPC-free, and omit activity history');
}
console.log('PASS movement-first dashboard, derived attention/next step, local filters/search, top-three urgent tasks, and ready/late visuals');

const start = html.indexOf('async function registerEquipment(');
const end = html.indexOf('async function requestOffboarding(', start);
if (start < 0 || end < 0) throw new Error('Cannot locate equipment frontend handler');
const equipmentHandler = html.slice(start, end);
if ((equipmentHandler.match(/\bserver\s*\(/g) || []).length !== 1) throw new Error('Equipment handler must make exactly one RPC');
if (/detailAction\s*\(|response\.detalle|apiWebDetalleMovimiento|apiDetalleOnboarding/.test(equipmentHandler)) {
  throw new Error('Equipment handler must apply the delta without a full detail RPC');
}
if (!/button\.disabled/.test(equipmentHandler) || !/STATE\.detalle\s*=\s*applyEquipmentDeltaToDetail\(/.test(equipmentHandler)) {
  throw new Error('Equipment handler must guard duplicate clicks and replace detail from the delta');
}
const onboardingBackend = fs.readFileSync(path.join(root, 'BackendOnboarding.js'), 'utf8');
const contextualStart = onboardingBackend.indexOf('function onbRegistrarEquipoContextoV18_(');
const contextualEnd = onboardingBackend.indexOf('\nfunction apiActivarRequisitosTecnicosOnboarding(', contextualStart);
const equipmentBackend = onboardingBackend.slice(contextualStart, contextualEnd);
if (/apiDetalleOnboarding|apiWebDetalleMovimiento|dbLeer_|dbBuscar_|dbPorId_|apiRegistrarEquipoOnboarding/.test(equipmentBackend)) {
  throw new Error('Contextual equipment flow must not use legacy rereads or full-detail APIs');
}
if (/ctxLeerTablaV18_\(ctx,\s*'Accesos'\)|ctxLeerTablaV18_\(ctx,\s*'Auditoria'\)/.test(equipmentBackend)) {
  throw new Error('Contextual equipment flow must not load Accesses or the full Audit history');
}
const equipmentGenerateAt = equipmentBackend.indexOf('const nuevas = onbPrepararTareasEquipoV18_(');
const equipmentResolveAt = equipmentBackend.indexOf('const hechoIdentificador = onbEquipoAplicarHechoIdentificadorV18_(');
const equipmentFinalTasksAt = equipmentBackend.indexOf('const tareasFinales = tareas.map(');
const equipmentRecalcAt = equipmentBackend.indexOf('tareaPrepararRecalculoContextoV18_(');
const equipmentWriteAt = equipmentBackend.indexOf("ctxInsertarFilasV18_(ctx, 'Activos'");
if (!(equipmentGenerateAt >= 0 && equipmentGenerateAt < equipmentResolveAt && equipmentResolveAt < equipmentFinalTasksAt &&
      equipmentFinalTasksAt < equipmentRecalcAt && equipmentRecalcAt < equipmentWriteAt)) {
  throw new Error('Equipment operation must generate conditionals, resolve ON-012, recalculate, then write');
}
if (!/medicion\.tasksUpdated\s*=\s*cambios\.length/.test(equipmentBackend) ||
    !/medicion\.conditionalTasksInserted\s*=\s*nuevas\.length/.test(equipmentBackend)) {
  throw new Error('Equipment PERF counters must retain existing-row versus inserted-row semantics');
}
const reconcileStart = onboardingBackend.indexOf('function reconciliarTareasEquipoV18_(');
const reconcileEnd = onboardingBackend.indexOf('\n\n/**', reconcileStart);
const reconcileBackend = onboardingBackend.slice(reconcileStart, reconcileEnd);
const dryReturnAt = reconcileBackend.indexOf('if (dryRun) {');
const reconcileWriteAt = reconcileBackend.indexOf('const appendAuditoria = onbEquipoAuditoriaV18_(ctx, eventos)');
if (reconcileStart < 0 || dryReturnAt < 0 || reconcileWriteAt < 0 || dryReturnAt > reconcileWriteAt ||
    !/authPerfilContextoV18_\(ctx\)/.test(reconcileBackend) || !/onbEsAdmin_\(perfil\)/.test(reconcileBackend) ||
    !/getScriptLock\(\)/.test(reconcileBackend)) {
  throw new Error('Equipment reconciliation must authenticate an administrator, lock, and exit dry-run before writes');
}
if (/reconciliarTareasEquipoV18_\s*\(/.test(fs.readFileSync(path.join(root, 'WebDataV18.js'), 'utf8')) ||
    /reconciliarTareasEquipoV18_\s*\(/.test(fs.readFileSync(path.join(root, 'WebApp.js'), 'utf8'))) {
  throw new Error('Equipment reconciliation must remain explicit/internal and not be invoked by Web APIs');
}
new vm.Script(html.match(/<script>([\s\S]*?)<\/script>/)[1], { filename: 'Index.html inline script' });
console.log('PASS equipment frontend one-RPC delta and backend no-detail contract');
console.log('PASS Index.html inline script syntax');

function extractInlineFunction(name) {
  let functionStart = html.indexOf('function ' + name + '(');
  if (functionStart < 0) throw new Error('Missing inline function: ' + name);
  if (html.slice(Math.max(0, functionStart - 6), functionStart) === 'async ') functionStart -= 6;
  const bodyStart = html.indexOf('{', functionStart);
  let depth = 0;
  for (let i = bodyStart; i < html.length; i++) {
    if (html[i] === '{') depth++;
    if (html[i] === '}' && --depth === 0) return html.slice(functionStart, i + 1);
  }
  throw new Error('Unclosed inline function: ' + name);
}

async function testJefaturasAdminFrontendV19() {
  const calls = [];
  const toasts = [];
  const ui = { modal: '', STATE: {
    managerAdminBusyV19: false, managerAdminPreviewV19: null, managerAdminSelectionsV19: Object.create(null),
    managerAdminReasonsV19: Object.create(null), managerAdminModeV19: 'PERSONAS', managerAdminDataV19: null,
    managerAdminExpandedPersonV19: '', managerAdminExpandedMovementV19: ''
  } };
  const data = {
    solo_lectura: true, motor_activo: false,
    operaciones: [{ operacion_id: 'SV-SS', nombre: 'San Salvador' }],
    personas: [{ persona_id: 'P-1', nombre: 'Persona prueba', operacion_id: 'SV-SS', jefe_actual: null, estado: 'SIN_JEFATURA', historial: [] }],
    movimientos: [{ movimiento_id: 'M-OLD', codigo: 'ONB-2024-0001', persona_id: 'P-1', persona: 'Persona prueba', operacion_id: 'SV-SS', estado: 'ACTIVO', terminal: false,
      estado_jefatura: 'PENDIENTE_VINCULACION', jefatura_historica_email_informativo: 'legacy@example.test', vinculacion_inicial_disponible: true,
      reasignacion_disponible: false, autorizaciones_pendientes: 0, historial: [] },
    { movimiento_id: 'M-OPEN2', codigo: 'OFF-2024-0002', persona_id: 'P-1', persona: 'Persona prueba', operacion_id: 'SV-SS', estado: 'EN_BAJA', terminal: false,
      estado_jefatura: 'PENDIENTE_VINCULACION', jefatura_historica_email_informativo: '', vinculacion_inicial_disponible: true,
      reasignacion_disponible: false, autorizaciones_pendientes: 0, historial: [] },
    { movimiento_id: 'M-CLOSED', codigo: 'ONB-2023-0001', persona_id: 'P-1', persona: 'Persona prueba', operacion_id: 'SV-SS', estado: 'COMPLETADO', terminal: true,
      estado_jefatura: 'PENDIENTE_VINCULACION', jefatura_historica_email_informativo: 'closed@example.test', vinculacion_inicial_disponible: false,
      reasignacion_disponible: false, autorizaciones_pendientes: 0, historial: [] }],
    usuarios_elegibles_por_operacion: { 'SV-SS': [{ usuario_id: 'U-M1', nombre: 'Jefe elegible', email: 'manager@example.test' }] }
  };
  const context = vm.createContext({
    STATE: ui.STATE,
    esc: value => String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    showModal: (htmlText, medium, extraClass) => { ui.modal = htmlText; ui.modalClass = extraClass || ''; },
    closeModal: async () => {},
    toast: message => toasts.push(String(message)),
    server: async (name, args) => {
      calls.push({ name, args });
      if (name === 'apiWebJefaturasAdministracionV19') return data;
      if (name === 'apiWebPrevisualizarAsignacionJefaturaV19') return { solo_lectura: true, kind: 'PERSONA', persona_id: args.persona_id,
        jefe_actual_usuario_id: '', jefe_propuesto: { usuario_id: args.jefe_usuario_id, nombre: 'Jefe elegible', email: 'manager@example.test' }, movimientos_abiertos_a_revisar: 1 };
      if (name === 'apiWebAsignarJefaturaV19') return { cambios: 1 };
      throw new Error('Unexpected RPC ' + name);
    }
  });
  for (const name of ['renderJefaturasAdminV19_', 'openJefaturasAdminV19_', 'managerAdminFieldV19_', 'refreshJefaturasAdminV19_', 'jefaturaAdminClickV19_']) {
    vm.runInContext(extractInlineFunction(name), context);
  }
  await context.openJefaturasAdminV19_();
  if (!ui.modal.includes('Administración de jefaturas') || !ui.modal.includes('Persona prueba') || !ui.modal.includes('SIN_JEFATURA') ||
      ui.modal.includes('data-manager-person-select') || ui.modal.includes('manager@example.test') || ui.modalClass !== 'manager-admin-modal' || calls.length !== 1) {
    throw new Error('Actual UI jefatura admin route must render a compact collapsed employee list without per-person forms');
  }
  const personToggle = { dataset: { togglePersonManager: 'P-1' }, matches: selector => selector === '[data-toggle-person-manager]' };
  await context.jefaturaAdminClickV19_(personToggle);
  if (!ui.modal.includes('data-manager-person-select="P-1"') || !ui.modal.includes('manager@example.test')) throw new Error('Selecting Gestionar must expand just the selected employee form');
  const eligibleUsers = data.usuarios_elegibles_por_operacion;
  data.usuarios_elegibles_por_operacion = { 'SV-SS': [] };
  context.renderJefaturasAdminV19_();
  if (!ui.modal.includes('No hay usuarios activos con identidad y permisos') || ui.modal.includes('<select data-manager-person-select=')) throw new Error('No eligible managers must be communicated without inventing a selection');
  data.usuarios_elegibles_por_operacion = eligibleUsers;
  context.renderJefaturasAdminV19_();
  const movementModeButton = { dataset: { jefaturaAdminMode: 'MOVIMIENTOS' }, matches: selector => selector === '[data-jefatura-admin-mode]' };
  await context.jefaturaAdminClickV19_(movementModeButton);
  if (!ui.modal.includes('Movimientos por revisar (2)') || !ui.modal.includes('Revisar vínculo') || ui.modal.includes('data-manager-movement-select="M-OLD"') ||
      !ui.modal.includes('Mostrar movimientos históricos (1)') || !ui.modal.includes('closed@example.test') ||
      ui.modal.includes('data-preview-link-manager="M-CLOSED"') || ui.modal.includes('data-confirm-link-manager="M-CLOSED"')) {
    throw new Error('Open movements must be compact and historical movements must be collapsed consultation only');
  }
  const movementToggle = { dataset: { toggleMovementManager: 'M-OLD' }, matches: selector => selector === '[data-toggle-movement-manager]' };
  await context.jefaturaAdminClickV19_(movementToggle);
  if (!ui.modal.includes('data-manager-movement-select="M-OLD"') || ui.modal.includes('data-manager-movement-select="M-CLOSED"')) throw new Error('Revisar vínculo must expand one open movement and never an historical one');
  const secondMovementToggle = { dataset: { toggleMovementManager: 'M-OPEN2' }, matches: selector => selector === '[data-toggle-movement-manager]' };
  await context.jefaturaAdminClickV19_(secondMovementToggle);
  if (ui.modal.includes('data-manager-movement-select="M-OLD"') || !ui.modal.includes('data-manager-movement-select="M-OPEN2"')) throw new Error('Expanding another movement must collapse the prior editor');
  const personModeButton = { dataset: { jefaturaAdminMode: 'PERSONAS' }, matches: selector => selector === '[data-jefatura-admin-mode]' };
  await context.jefaturaAdminClickV19_(personModeButton);
  await context.jefaturaAdminClickV19_(personToggle);
  const card = { querySelector: selector => selector === '[data-manager-person-select]' ? { value: 'U-M1' } : selector === '[data-manager-person-reason]' ? { value: 'revisión documental' } : null };
  const previewButton = { dataset: { previewPersonManager: 'P-1' }, closest: () => card, matches: selector => selector === '[data-preview-person-manager]' };
  await context.jefaturaAdminClickV19_(previewButton);
  if (!calls.some(call => call.name === 'apiWebPrevisualizarAsignacionJefaturaV19') || !ui.modal.includes('Confirmar cambio') || !ui.modal.includes('movimiento(s) abierto(s)')) {
    throw new Error('Actual jefatura UI must preview a manager change before enabling explicit confirmation');
  }
  const confirmButton = { dataset: { confirmPersonManager: 'P-1', managerId: 'U-M1' }, matches: selector => selector === '[data-confirm-person-manager]' };
  await context.jefaturaAdminClickV19_(confirmButton);
  if (calls.map(call => call.name).join('|') !== 'apiWebJefaturasAdministracionV19|apiWebPrevisualizarAsignacionJefaturaV19|apiWebAsignarJefaturaV19|apiWebJefaturasAdministracionV19' ||
      !toasts.some(message => message.includes('Jefatura actualizada')) || ui.STATE.managerAdminBusyV19) {
    throw new Error('Actual jefatura UI must make one explicit mutation after preview and refresh the scoped panel');
  }
  if (!html.includes('.manager-admin-modal-backdrop') || !html.includes('@media (max-width: 700px)') || !html.includes('overscroll-behavior: contain')) {
    throw new Error('Jefatura modal must keep internal scrolling and responsive mobile layout');
  }
  console.log('PASS actual jefatura admin modal loads scoped identities, previews changes, confirms once, and refreshes without continuity/ticket actions');
}

// Execute the actual inline detail-opening path. Syntax checks alone missed
// the Temporal Dead Zone read in onboardingGuideV18_.
async function testActualMovementDetailRender() {
  const calls = [];
  const confirmationPrompts = [];
  const ui = { modal: '', toasts: [], loading: [], focused: [], arrivalInput: { value: '' }, arrivalCheckbox: { checked: false, focus() { ui.activeElement = this; } }, arrivalDialogDate: { value: '' }, lifecycleDate: { value: '', focus() { ui.activeElement = this; } }, lifecycleReason: { value: '', focus() { ui.activeElement = this; } }, cancelReason: { value: '', focus() { ui.activeElement = this; } }, cancelDetail: { value: '', focus() { ui.activeElement = this; } }, lifecyclePreview: { textContent: '' }, activeElement: null, focusables: [], modalNode: null, historyNodes: {
    historyMovements: { innerHTML: '' }, historyTotal: { textContent: '' }, historyPageLabel: { textContent: '' },
    historyOperation: { value: '', innerHTML: '' }, activeMovementsView: { hidden: false }, historyMovementsView: { hidden: true },
    modalRoot: null
  } };
  ui.lifecycleTrigger = { focus() { ui.focused.push('lifecycle-trigger'); }, parentElement: { open: false } };
  ui.noShowTrigger = { focus() { ui.focused.push('no-show-trigger'); } };
  ui.rescheduleTrigger = { focus() { ui.focused.push('reschedule-trigger'); } };
  ui.cancelTrigger = { focus() { ui.focused.push('cancel-trigger'); } };
  ui.cancelAccessTrigger = { dataset: { cancelAccess: 'A-CANCEL-1' }, focus() { ui.focused.push('cancel-access-trigger'); } };
  ui.cancelAssetTrigger = { dataset: { cancelAsset: 'AS-CANCEL-1', result: 'NO_ENTREGADO' }, focus() { ui.focused.push('cancel-asset-trigger'); } };
  ui.historyNodes.modalRoot = { classList: { remove() {}, add() {} }, querySelector(selector) {
    if (selector === '.modal') return ui.modalNode || (ui.modalNode = { attributes: {}, setAttribute(key, value) { this.attributes[key] = value; }, focus() { ui.focused.push('modal'); ui.activeElement = this; } });
    if (selector.includes('data-arrival-different-date')) return ui.arrivalCheckbox;
    if (selector.includes('data-lifecycle-new-date-preview')) return ui.lifecyclePreview;
    if (selector.includes('data-lifecycle-new-date')) return ui.lifecycleDate;
    if (selector.includes('data-lifecycle-reason')) return ui.lifecycleReason;
    if (selector.includes('data-lifecycle-cancel-reason')) return ui.cancelReason;
    if (selector.includes('data-lifecycle-cancel-detail')) return ui.cancelDetail;
    if (selector.includes('data-lifecycle-actions-summary')) return ui.lifecycleTrigger;
    if (selector.includes('data-arrival-no-show')) return ui.noShowTrigger;
    if (selector.includes('data-arrival-reschedule]')) return ui.rescheduleTrigger;
    if (selector.includes('data-arrival-cancel]')) return ui.cancelTrigger;
    if (selector.includes('data-lifecycle-initial-focus')) return ui.initialFocus;
    if (selector.includes('data-lifecycle-dialog-submit')) return ui.submitFocus;
    if (selector.includes('data-arrival-confirm')) return ui.confirmTrigger;
    return null;
  }, querySelectorAll(selector) {
    if (selector && selector.includes('data-cancel-access')) return [ui.cancelAccessTrigger];
    if (selector && selector.includes('data-cancel-asset')) return [ui.cancelAssetTrigger];
    return ui.focusables;
  }, set innerHTML(value) {
      ui.modal = value;
      ui.lifecycleDate.value = '';
      ui.lifecycleReason.value = '';
      ui.cancelReason.value = '';
      ui.cancelDetail.value = '';
      const checked = String(value).match(/<input[^>]*data-arrival-different-date[^>]*\schecked(?:[ >])/);
      ui.arrivalCheckbox.checked = !!checked;
      const date = String(value).match(/id="arrivalConfirmationDateV19" value="([^"]*)"/);
      if (date) ui.arrivalDialogDate.value = date[1];
      const newDate = String(value).match(/data-lifecycle-new-date value="([^"]*)"/);
      if (newDate) ui.lifecycleDate.value = newDate[1];
      const reason = String(value).match(/data-lifecycle-reason maxlength="200" value="([^"]*)"/);
      if (reason) ui.lifecycleReason.value = reason[1];
      const cancelReason = String(value).match(/data-lifecycle-cancel-reason[^>]*><option value="[^"]*"[^>]*>[^<]*<\/option><option value="([^"]*)"/);
      if (cancelReason) ui.cancelReason.value = cancelReason[1];
      const selectedReason = String(value).match(/<option value="(DESISTIMIENTO_PERSONA|DECISION_EMPRESA|NO_SE_PRESENTO|OTRO)" selected>/);
      if (selectedReason) ui.cancelReason.value = selectedReason[1];
      const cancelDetail = String(value).match(/data-lifecycle-cancel-detail maxlength="200" value="([^"]*)"/);
      if (cancelDetail) ui.cancelDetail.value = cancelDetail[1];
      ui.initialFocus = String(value).includes('data-lifecycle-initial-focus') ? (String(value).includes('data-lifecycle-new-date') ? ui.lifecycleDate : String(value).includes('data-lifecycle-cancel-reason') ? ui.cancelReason : ui.arrivalCheckbox) : null;
      ui.submitFocus = String(value).includes('data-lifecycle-dialog-submit') ? { focus() { ui.focused.push('submit'); ui.activeElement = this; } } : null;
      ui.focusables = [ui.initialFocus, ui.submitFocus].filter(Boolean);
    } };
  const FixedDate = class extends Date {
    constructor(...args) { super(...(args.length ? args : ['2026-10-13T12:00:00Z'])); }
  };
  const detailContext = vm.createContext({
    STATE: {
      bootstrap: { usuario: { email: '', admin_global: false, permisos: [] }, operaciones: [{ operacion_id: 'SV-SS', zona_horaria: 'America/El_Salvador' }], puestos: [], departamentos: [] },
      detalle: null, activeDetailTab: 'summary', dashboardTaskFocusId: '', completedTasksExpandedMovementId: '', dashboard: { mis_tareas: [], movimientos: [] },
      dashboardView: 'ACTIVE', history: { items: [], total: 0, page: 1, total_pages: 0 }, historyLoaded: false,
      historyFilters: { q: '', tipo: '', resultado: '', operacion_id: '', desde: '', hasta: '' }
    },
    Intl, Date: FixedDate, Object, Set, String, Number, Array, Math, console, confirm: message => { confirmationPrompts.push(message); return true; },
    document: { activeElement: null, addEventListener() {}, getElementById: id => ui.historyNodes[id] || (id === 'arrivalConfirmationDateV19'
      ? (ui.modal.includes('id="arrivalConfirmationDateV19"') ? ui.arrivalDialogDate : null)
      : id === 'arrivalDateV19' ? ui.arrivalInput : id === 'lifecycleNewDateV19' ? ui.lifecycleDate : id === 'lifecycleReasonV19' ? ui.lifecycleReason : id === 'lifecycleCancelReasonV19' ? ui.cancelReason : id === 'lifecycleCancelDetailV19' ? ui.cancelDetail : { setAttribute() {}, focus() { ui.focused.push(id); }, scrollIntoView() {} }),
      querySelector: selector => ui.historyNodes.modalRoot.querySelector(selector), querySelectorAll: () => [] },
    initialLoading: value => ui.loading.push(value),
    server: async (endpoint, id) => {
      calls.push({ endpoint, id });
      if (endpoint === 'apiWebListarHistorialMovimientosV19') return { ok: true, items: [{ movimiento_id: 'M-DETAIL', codigo: 'ONB-2026-0001', tipo: 'ONBOARDING', estado: 'COMPLETADO', persona: 'Persona Fixture', operacion: 'San Salvador', puesto_id: 'DEV', fecha_efectiva: '2020-10-12', fecha_incorporacion_real: '2026-10-12', cerrado_at: '2026-10-12 12:00' }], total: 1, page: 1, page_size: 25, total_pages: 1, has_next: false, has_previous: false };
      if (endpoint !== 'apiWebDetalleMovimiento') throw new Error('Unexpected mutation RPC: ' + endpoint);
      return JSON.parse(JSON.stringify(detailContext.fixture));
    },
    toast: (message, isError) => ui.toasts.push({ message, isError }),
    requestAnimationFrame: callback => callback(),
    esc: value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]),
    operationName: id => id, systemById: id => ({ nombre: id === 'CORREO' ? 'Correo' : id }), formatDate: value => {
      const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
      return match ? match[3] + '/' + match[2] + '/' + match[1] : (value || '—');
    },
    renderOnboardingSummary: () => '<section data-test-onboarding-summary></section>',
    renderOffboardingSummary: () => '<section data-test-offboarding-summary></section>',
    renderTaskTab: () => '<section data-test-task-tab></section>',
    renderResourcesTab: () => '<section data-test-resource-tab></section>',
    renderNotesTab: () => '<section data-test-notes-tab></section>'
  });
  for (const name of ['currentUserEmail', 'isAdmin', 'hasRole', 'structuredTaskType', 'structuredTaskMessage',
    'onboardingGuideV18_', 'renderWorkflowGuideV18_', 'renderOnboardingLifecycleV19_', 'renderCancellationInProgressSummaryV19_', 'responsibilityBox',
    'isMovementTerminalV19_', 'renderTerminalSummaryV19_',
    'showModal', 'closeModal', 'renderSummaryTab', 'detailTabButton', 'detailBox', 'renderDetail', 'openMovement',
    'renderMovementViewStateV19_', 'populateHistoryOperationsV19_', 'renderHistoryV19_', 'historyNowV19_', 'historyCacheKeyV19_', 'invalidateHistoryCacheV19_', 'loadHistoryV19_', 'setMovementViewV19_', 'handleOpenMovementClickV19_',
    'setButtonBusy', 'detailAction', 'runLifecycleActionV19', 'confirmArrivalV19', 'submitArrivalConfirmationV19', 'arrivalConfirmationDialogCurrentV19_', 'renderArrivalConfirmationDialogV19_', 'toggleArrivalDifferentDateV19_', 'lifecycleCancellationCountsV19_', 'lifecycleDialogCaptureV19_', 'lifecycleDialogFocusV19_', 'renderLifecycleDialogV19_', 'openLifecycleDialogV19_', 'closeLifecycleDialogV19_', 'closeArrivalConfirmationDialogV19_', 'handleLifecycleDialogKeydownV19_', 'handleLifecycleDialogInputV19_', 'handleLifecycleDialogChangeV19_', 'noShowArrivalV19', 'rescheduleArrivalV19', 'cancelArrivalV19', 'resolveCancelAccessV19', 'resolveCancelAssetV19', 'onboardingPreparationV19_', 'isResolved']) {
    vm.runInContext(extractInlineFunction(name), detailContext);
  }
  const frontendAccessTasks = Array.from({ length: 5 }, (_, index) => ({ categoria: 'CREDENCIALES', sistema_id: 'SYS-' + index, obligatoria: true, estado: 'PENDIENTE' }));
  const frontendNoAccessRows = detailContext.onboardingPreparationV19_({ movimiento: { movimiento_id: 'M-ACCESS' }, tareas: frontendAccessTasks, accesos: [] });
  if (frontendNoAccessRows.enabledAccesses !== 0 || frontendNoAccessRows.totalAccesses !== 5) throw new Error('Frontend preparation summary must show 0 of 5 required systems when Access rows are absent.');
  const otherProfileAccessTasks = frontendAccessTasks.slice(0, 3);
  const otherProfileSummary = detailContext.onboardingPreparationV19_({ movimiento: { movimiento_id: 'M-ACCESS' }, tareas: otherProfileAccessTasks, accesos: [] });
  if (otherProfileSummary.totalAccesses !== 3) throw new Error('Frontend required-system count must follow the movement task profile, not a fixed number.');
  const roles = [
    { name: 'ADMIN', user: { email: 'admin@example.test', admin_global: true, permisos: [] }, hr: true, it: true, manager: true },
    { name: 'RRHH scoped', user: { email: 'hr@example.test', admin_global: false, permisos: [{ rol: 'RRHH', operacion_id: 'SV-SS' }] }, hr: true },
    { name: 'RRHH other operation', user: { email: 'hr@example.test', admin_global: false, permisos: [{ rol: 'RRHH', operacion_id: 'MX-01' }] } },
    { name: 'IT', user: { email: 'it@example.test', admin_global: false, permisos: [{ rol: 'IT', operacion_id: 'SV-SS' }] }, it: true },
    { name: 'GERENCIA', user: { email: 'mgr@example.test', admin_global: false, permisos: [{ rol: 'GERENCIA', operacion_id: 'SV-SS' }] }, manager: true },
    { name: 'multiple roles', user: { email: 'multi@example.test', admin_global: false, permisos: [{ rol: 'RRHH', operacion_id: 'SV-SS' }, { rol: 'IT', operacion_id: 'SV-SS' }, { rol: 'GERENCIA', operacion_id: 'SV-SS' }] }, hr: true, it: true, manager: true },
    { name: 'read only', user: { email: 'read@example.test', admin_global: false, permisos: [{ rol: 'LECTURA', operacion_id: 'SV-SS' }] } }
  ];
  const states = [
    ['LISTO_PARA_INGRESO', 'PENDIENTE', true], ['PENDIENTE_CONFIRMACION', 'PENDIENTE', true],
    ['POST_INGRESO', 'CONFIRMADO', true], ['INGRESO_NO_REALIZADO', 'NO_SE_PRESENTO', true],
    ['CANCELACION_EN_PROCESO', 'PENDIENTE', true], ['CANCELADO', 'PENDIENTE', true],
    ['COMPLETADO', 'CONFIRMADO', true], ['PENDIENTE_CONFIRMACION', 'PENDIENTE', false],
    ['PREPARACION', 'PENDIENTE', 'pending-task']
  ];
  const fixture = (state, arrival, withTasks) => ({
    ok: true,
    movimiento: { movimiento_id: 'M-DETAIL', codigo: 'ONB-2026-0001', tipo: 'ONBOARDING', operacion_id: 'SV-SS', estado: state,
      estado_etiqueta: state, estado_incorporacion: arrival, fecha_efectiva: '2026-10-12', fecha_incorporacion_real: arrival === 'CONFIRMADO' ? '2026-10-13' : '',
      rrhh_email: 'hr@example.test', it_email: 'it@example.test', jefatura_email: 'mgr@example.test', ticket_referencia: 'REQ-1', motivo_cancelacion: 'DECISION_EMPRESA', observaciones: '' },
    persona: { persona_id: 'P-DETAIL', nombre_completo: 'Persona Fixture', estado_laboral: arrival === 'CONFIRMADO' ? 'ACTIVO' : 'PREINGRESO' },
    resumen: { total: withTasks ? 1 : 0, progreso: withTasks === 'pending-task' ? 0 : (withTasks ? 100 : 0), pendientes_obligatorias: withTasks === 'pending-task' ? 1 : 0 },
    tareas: withTasks ? [{ tarea_id: 'T-1', codigo_catalogo: 'ON-001', estado: withTasks === 'pending-task' ? 'PENDIENTE' : 'COMPLETADA', obligatoria: true, responsable_email: 'hr@example.test', descripcion: 'Preparar ingreso' }] : [],
    accesos: [{ acceso_id: 'A-1', movimiento_alta_id: 'M-DETAIL', estado: 'HABILITADO', sistema_id: 'SYS-1', sistema_nombre: 'Sistema' }],
    activos: [{ asignacion_id: 'AS-1', movimiento_alta_id: 'M-DETAIL', tipo_activo: 'LAPTOP', identificador: 'EQ-1', estado: 'ASIGNADO' }],
    cancelacion_seguridad: { accesos_pendientes: 1, activos_pendientes: 1 }, equipo: { asignado: true, completo: true }
  });
  for (const [state, arrival, withTasks] of states) {
    for (const role of roles) {
      detailContext.STATE.bootstrap.usuario = role.user;
      detailContext.fixture = fixture(state, arrival, withTasks);
      detailContext.STATE.dashboardTaskFocusId = '';
      await detailContext.openMovement('M-DETAIL');
      if (ui.toasts.length) throw new Error('Actual detail render failed for ' + state + ' / ' + role.name + ': ' + ui.toasts[0].message);
      if (!ui.modal.includes('data-detail-tab="summary"') || !ui.modal.includes('id="detail-panel-resources"')) throw new Error('Detail tabs missing for ' + state);
      const confirmExpected = !!role.hr && !['CANCELACION_EN_PROCESO', 'CANCELADO', 'COMPLETADO'].includes(state) && arrival === 'PENDIENTE';
      if (ui.modal.includes('data-arrival-confirm') !== confirmExpected) throw new Error('Arrival confirmation role/state gate incorrect for ' + state + ' / ' + role.name);
      const rescheduleExpected = !!role.hr && !['CANCELACION_EN_PROCESO', 'CANCELADO', 'COMPLETADO'].includes(state) && ['PENDIENTE', 'NO_SE_PRESENTO'].includes(arrival);
      if (ui.modal.includes('data-arrival-reschedule') !== rescheduleExpected) throw new Error('Reprogramming role/state gate incorrect for ' + state + ' / ' + role.name);
      const lifecycleCancelExpected = !!role.hr && arrival !== 'CONFIRMADO' && !['CANCELACION_EN_PROCESO', 'CANCELADO', 'COMPLETADO'].includes(state);
      if (ui.modal.includes('data-arrival-cancel') !== lifecycleCancelExpected) throw new Error('Onboarding cancellation dialog action role/state gate incorrect for ' + state + ' / ' + role.name);
      const noShowExpected = lifecycleCancelExpected && arrival === 'PENDIENTE';
      if (ui.modal.includes('data-arrival-no-show') !== noShowExpected) throw new Error('No-show dialog action role/date/state gate incorrect for ' + state + ' / ' + role.name);
      if (state === 'CANCELACION_EN_PROCESO' && (ui.modal.includes('Revocación confirmada') || ui.modal.includes('Pendiente de confirmación'))) {
        throw new Error('Cancellation detail must not present an action as already resolved or as a pending arrival confirmation for ' + role.name);
      }
    }
  }
  detailContext.STATE.bootstrap.usuario = roles[1].user;
  detailContext.STATE.bootstrap.usuario = roles[1].user;
  detailContext.fixture = fixture('PENDIENTE_CONFIRMACION', 'PENDIENTE', false);
  await detailContext.openMovement('M-DETAIL', { taskId: 'T-1' });
  if (!ui.modal.includes('data-detail-tab="tasks"') || !ui.modal.includes('id="detail-panel-tasks" role="tabpanel" class="tab-panel active"')) throw new Error('Task navigation must activate the tasks tab');
  detailContext.fixture = fixture('POST_INGRESO', 'CONFIRMADO', true);
  await detailContext.openMovement('M-DETAIL');
  if (ui.modal.includes('data-arrival-confirm') || !ui.modal.includes('data-detail-tab="summary"')) throw new Error('Reload after state change retained stale actions or tab');
  if (calls.some(call => call.endpoint !== 'apiWebDetalleMovimiento') || calls.length !== states.length * roles.length + 2 ||
      ui.loading.some((value, index) => value !== (index % 2 === 0))) throw new Error('Rendering made a mutation RPC or failed its loading lifecycle');

  let confirmationMode = 'success';
  let confirmationWrites = 0;
  let releaseConfirmation;
  const persistConfirmation = fecha => {
    detailContext.fixture.movimiento.estado_incorporacion = 'CONFIRMADO';
    detailContext.fixture.movimiento.fecha_incorporacion_real = fecha;
    detailContext.fixture.movimiento.estado = 'COMPLETADO';
    detailContext.fixture.persona.estado_laboral = 'ACTIVO';
  };
  detailContext.server = async (endpoint, data) => {
    calls.push({ endpoint, id: data && data.movimiento_id, fecha_real: data && data.fecha_real, fecha_programada_esperada: data && data.fecha_programada_esperada });
    if (endpoint === 'apiWebListarHistorialMovimientosV19') return { ok: true, items: [{ movimiento_id: 'M-DETAIL', codigo: 'ONB-2026-0001', tipo: 'ONBOARDING', estado: 'COMPLETADO', persona: 'Persona Fixture', operacion: 'San Salvador', puesto_id: 'DEV', fecha_efectiva: '2020-10-12', fecha_incorporacion_real: '2026-10-12', cerrado_at: '2026-10-12 12:00' }], total: 1, page: 1, page_size: 25, total_pages: 1, has_next: false, has_previous: false };
    if (endpoint === 'apiWebDetalleMovimiento') return JSON.parse(JSON.stringify(detailContext.fixture));
    if (endpoint !== 'apiWebConfirmarIngresoV19') throw new Error('Unexpected confirmation mutation: ' + endpoint);
    confirmationWrites++;
    if (confirmationMode === 'before-error') throw new Error('simulated failure before commit');
    if (confirmationMode === 'deferred') return new Promise(resolve => { releaseConfirmation = () => { persistConfirmation(data.fecha_real); resolve({ ok: true, detalle: JSON.parse(JSON.stringify(detailContext.fixture)) }); }; });
    persistConfirmation(data.fecha_real);
    if (confirmationMode === 'after-error') throw new Error('simulated response loss after commit');
    if (confirmationMode === 'null-after-commit') return null;
    return { ok: true, accion: 'INGRESO_CONFIRMADO', detalle: JSON.parse(JSON.stringify(detailContext.fixture)) };
  };
  const resetConfirmation = mode => {
    confirmationMode = mode;
    confirmationWrites = 0;
    ui.toasts.length = 0;
    detailContext.fixture = fixture('PENDIENTE_CONFIRMACION', 'PENDIENTE', true);
    detailContext.STATE.detalle = JSON.parse(JSON.stringify(detailContext.fixture));
    ui.arrivalInput.value = '2026-10-11';
  };
  const button = () => ({ disabled: false, dataset: {}, textContent: 'Confirmar incorporación' });

  resetConfirmation('success');
  detailContext.fixture.movimiento.movimiento_id = 'M-TEST3';
  detailContext.fixture.movimiento.codigo = 'ONB-2026-0003';
  detailContext.fixture.movimiento.fecha_efectiva = '2026-10-15';
  detailContext.STATE.detalle = JSON.parse(JSON.stringify(detailContext.fixture));
  const writesBeforeStaleSchedule = confirmationWrites;
  detailContext.confirmArrivalV19();
  if (!ui.modal.includes('Fecha programada: <strong>15/10/2026</strong>') || !ui.modal.includes('Fecha real propuesta: <strong>15/10/2026</strong>')) throw new Error('Test 3 dialog must initially show its 15 October schedule.');
  detailContext.STATE.detalle.movimiento.fecha_efectiva = '2026-10-16';
  await detailContext.submitArrivalConfirmationV19(button());
  if (confirmationWrites !== writesBeforeStaleSchedule || !ui.modal.includes('La fecha programada cambió') || !ui.modal.includes('16/10/2026')) throw new Error('A reprogramming while the dialog is open must block stale submission and request review.');
  detailContext.fixture.movimiento.fecha_efectiva = '2026-10-16';
  detailContext.confirmArrivalV19();
  if (!ui.modal.includes('Fecha programada: <strong>16/10/2026</strong>') || !ui.modal.includes('Fecha real propuesta: <strong>16/10/2026</strong>')) throw new Error('After reprogramming Test 3, a new dialog must use 16 October and discard the prior proposal.');
  detailContext.fixture.tareas = Array.from({ length: 12 }, (_, index) => ({ tarea_id: 'P-' + index, codigo_catalogo: 'ON-' + index, obligatoria: true, estado: 'PENDIENTE' }));
  detailContext.fixture.tareas[0].codigo_catalogo = 'ON-012';
  detailContext.fixture.tareas.slice(0, 5).forEach((task, index) => Object.assign(task, { categoria: 'CREDENCIALES', sistema_id: 'SYS-' + index }));
  detailContext.fixture.accesos = [];
  detailContext.fixture.equipo = { asignado: false, completo: false, identificador_pendiente: false, ambigua: false };
  detailContext.STATE.detalle = JSON.parse(JSON.stringify(detailContext.fixture));
  const pendingSummary = detailContext.renderSummaryTab(detailContext.STATE.detalle);
  if ((pendingSummary.match(/data-arrival-confirm/g) || []).length !== 1 ||
      pendingSummary.indexOf('aria-label="Siguiente paso"') > pendingSummary.indexOf('aria-label="Estado de incorporación"')) {
    throw new Error('Pending onboarding must prioritize its operational next step and expose one primary confirmation action.');
  }
  if (!pendingSummary.includes('Resultado de incorporación pendiente') ||
      !pendingSummary.includes('Ir al resultado de incorporación') ||
      !pendingSummary.includes('data-workflow-focus="onboardingLifecycleV19"') ||
      !pendingSummary.includes('id="onboardingLifecycleV19"') ||
      !pendingSummary.includes('class="btn btn-secondary" data-workflow-go="summary"') || pendingSummary.includes('arrivalDateV19')) {
    throw new Error('The workflow guide must clearly navigate to the single incorporation result panel using a real focus target.');
  }
  detailContext.confirmArrivalV19();
  if (!ui.modal.includes('Fecha programada: <strong>16/10/2026</strong>') || !ui.modal.includes('Fecha real propuesta: <strong>16/10/2026</strong>') ||
      ui.modal.includes('id="arrivalConfirmationDateV19"') || !ui.modal.includes('La persona ingresó en otra fecha') ||
      !ui.modal.includes('12 tareas obligatorias') || !ui.modal.includes('0 de 5 accesos habilitados') || !ui.modal.includes('Equipo: pendiente') ||
      !ui.modal.includes('no completa ni resuelve estas tareas')) {
    throw new Error('Arrival dialog must default to the current schedule, hide alternate date input, and explain pending 0/5 access/equipment work.');
  }
  ui.arrivalCheckbox.checked = true;
  detailContext.toggleArrivalDifferentDateV19_(ui.arrivalCheckbox);
  if (!ui.modal.includes('id="arrivalConfirmationDateV19"') || ui.arrivalDialogDate.value !== '2026-10-16') throw new Error('Choosing another date must reveal an editable selector initialized to the scheduled date.');
  ui.arrivalDialogDate.value = '2026-10-14';
  detailContext.renderArrivalConfirmationDialogV19_();
  if (ui.arrivalDialogDate.value !== '2026-10-14') throw new Error('A dialog rerender must preserve the alternate date selected by RRHH.');
  await detailContext.submitArrivalConfirmationV19(button());
  if (confirmationWrites !== 1 || detailContext.STATE.detalle.movimiento.estado !== 'COMPLETADO' || detailContext.STATE.detalle.persona.estado_laboral !== 'ACTIVO' || detailContext.STATE.detalle.movimiento.fecha_incorporacion_real !== '2026-10-14' || detailContext.STATE.detalle.movimiento.fecha_efectiva !== '2026-10-16' || !detailContext.STATE.dashboardDirty || !ui.toasts.some(t => t.message.includes('Incorporación confirmada') && !t.isError)) {
    throw new Error('Successful confirmation response must update the detail and display success: writes=' + confirmationWrites + ', state=' + detailContext.STATE.detalle.movimiento.estado + ', arrival=' + detailContext.STATE.detalle.movimiento.estado_incorporacion + ', real=' + detailContext.STATE.detalle.movimiento.fecha_incorporacion_real + ', scheduled=' + detailContext.STATE.detalle.movimiento.fecha_efectiva + ', dirty=' + detailContext.STATE.dashboardDirty + ', toasts=' + JSON.stringify(ui.toasts));
  }
  if (calls.filter(call => call.endpoint === 'apiWebConfirmarIngresoV19').at(-1).fecha_real !== '2026-10-14' ||
      calls.filter(call => call.endpoint === 'apiWebConfirmarIngresoV19').at(-1).fecha_programada_esperada !== '2026-10-16') {
    throw new Error('Confirmation RPC must submit the selected date separately from the current scheduled date.');
  }
  const postIngresoDetail = fixture('POST_INGRESO', 'CONFIRMADO', 'pending-task');
  postIngresoDetail.tareas = Array.from({ length: 12 }, (_, index) => ({ tarea_id: 'POST-' + index, codigo_catalogo: 'ON-' + index, obligatoria: true, estado: 'PENDIENTE' }));
  postIngresoDetail.tareas.slice(0, 5).forEach((task, index) => Object.assign(task, { categoria: 'CREDENCIALES', sistema_id: 'SYS-' + index }));
  postIngresoDetail.accesos = Array.from({ length: 5 }, (_, index) => ({ acceso_id: 'POST-A-' + index, movimiento_alta_id: 'M-DETAIL', sistema_id: 'SYS-' + index, estado: index < 3 ? 'HABILITADO' : 'RECIBIDO' }));
  const postSummary = detailContext.renderSummaryTab(postIngresoDetail);
  if (!postSummary.includes('12 tareas obligatorias pendientes') || !postSummary.includes('3 de 5') || !postSummary.includes('El onboarding sigue abierto') || postSummary.includes('data-arrival-confirm')) {
    throw new Error('After confirmation with pending work, the summary must highlight remaining work and must not ask RRHH to confirm again.');
  }
  if ((ui.modal.match(/data-arrival-confirm/g) || []).length > 1) throw new Error('Confirmation UX must keep a single primary action.');
  resetConfirmation('success');
  detailContext.fixture.tareas = Array.from({ length: 12 }, (_, index) => ({ tarea_id: 'P-' + index, codigo_catalogo: 'ON-' + index, obligatoria: true, estado: 'PENDIENTE' }));
  detailContext.fixture.tareas.slice(0, 5).forEach((task, index) => Object.assign(task, { categoria: 'CREDENCIALES', sistema_id: 'SYS-' + index }));
  detailContext.fixture.accesos = Array.from({ length: 5 }, (_, index) => ({ acceso_id: 'PA-' + index, movimiento_alta_id: 'M-DETAIL', sistema_id: 'SYS-' + index, estado: index < 3 ? 'HABILITADO' : 'RECIBIDO' }));
  detailContext.STATE.detalle = JSON.parse(JSON.stringify(detailContext.fixture));
  detailContext.confirmArrivalV19();
  if (!ui.modal.includes('12 tareas obligatorias') || !ui.modal.includes('3 de 5 accesos habilitados')) throw new Error('Confirmation warning must use the same required-system total as the post-confirmation summary and event.');
  resetConfirmation('null-after-commit');
  detailContext.confirmArrivalV19(); await detailContext.submitArrivalConfirmationV19(button());
  if (confirmationWrites !== 1 || detailContext.STATE.detalle.movimiento.estado_incorporacion !== 'CONFIRMADO' || !ui.toasts.some(t => t.message.includes('Incorporación confirmada') && !t.isError)) {
    throw new Error('Null post-commit response must recover persisted confirmation through a read-only detail RPC');
  }
  resetConfirmation('after-error');
  detailContext.confirmArrivalV19(); await detailContext.submitArrivalConfirmationV19(button());
  if (detailContext.STATE.detalle.movimiento.estado !== 'COMPLETADO' || !ui.toasts.some(t => t.message.includes('Incorporación confirmada') && !t.isError)) {
    throw new Error('Transport failure after commit must recover persisted confirmation');
  }
  resetConfirmation('before-error');
  detailContext.confirmArrivalV19(); await detailContext.submitArrivalConfirmationV19(button());
  if (detailContext.STATE.detalle.movimiento.estado_incorporacion !== 'PENDIENTE' || ui.toasts.some(t => t.message.includes('Incorporación confirmada')) || !ui.toasts.some(t => t.isError)) {
    throw new Error('Failure before commit must remain an error and must not report success');
  }
  resetConfirmation('deferred');
  const doubleClickButton = button();
  detailContext.confirmArrivalV19();
  const firstConfirmation = detailContext.submitArrivalConfirmationV19(doubleClickButton);
  await Promise.resolve();
  const secondConfirmation = detailContext.submitArrivalConfirmationV19(doubleClickButton);
  await secondConfirmation;
  if (confirmationWrites !== 1 || !releaseConfirmation) throw new Error('Double click must reserve the button and issue only one confirmation RPC');
  releaseConfirmation();
  await firstConfirmation;
  if (detailContext.STATE.detalle.movimiento.estado_incorporacion !== 'CONFIRMADO') throw new Error('Serialized double-click confirmation did not apply the server detail');

  const lifecycleBefore = calls.length;
  detailContext.fixture = fixture('PENDIENTE_CONFIRMACION', 'PENDIENTE', false);
  detailContext.fixture.movimiento.fecha_efectiva = '2026-10-13';
  detailContext.fixture.persona.nombre_completo = 'Test Ciclo de Vida';
  detailContext.STATE.detalle = JSON.parse(JSON.stringify(detailContext.fixture));
  detailContext.STATE.bootstrap.usuario = roles[1].user;
  detailContext.openLifecycleDialogV19_('no-show');
  if (!ui.modal.includes('Test Ciclo de Vida') || !ui.modal.includes('Fecha programada: <strong>13/10/2026</strong>') ||
      !ui.modal.includes('seguirá en PREINGRESO') || !ui.modal.includes('permanecerá abierto') ||
      !ui.modal.includes('reprogramar el ingreso') || !ui.modal.includes('data-arrival-no-show-submit') ||
      ui.modalNode.attributes.role !== 'dialog' || ui.modalNode.attributes['aria-modal'] !== 'true') {
    throw new Error('No-show dialog must clearly state identity, schedule, lifecycle consequences, and explicit choice.');
  }
  const initialFocused = ui.focused.at(-1);
  if (!initialFocused) throw new Error('Lifecycle dialog must place keyboard focus inside the dialog.');
  let preventedTab = false;
  detailContext.document.activeElement = ui.focusables.at(-1);
  detailContext.handleLifecycleDialogKeydownV19_({ key: 'Tab', shiftKey: false, preventDefault() { preventedTab = true; } });
  if (!preventedTab || ui.activeElement !== ui.focusables[0]) throw new Error('Lifecycle dialog must trap forward keyboard focus at its last control.');
  detailContext.handleLifecycleDialogKeydownV19_({ key: 'Escape', preventDefault() {} });
  if (detailContext.STATE.lifecycleDialogV19 || calls.length !== lifecycleBefore || ui.focused.at(-1) !== 'no-show-trigger') throw new Error('Escape must safely cancel without mutation and restore focus to the invoking action.');

  detailContext.openLifecycleDialogV19_('reschedule');
  if (!ui.modal.includes('Fecha programada actual: <strong>13/10/2026</strong>') || !ui.modal.includes('vencimientos de tareas pendientes de plantilla se recalcularán según el calendario de días hábiles')) throw new Error('Rescheduling dialog must show both the current schedule and the business-day recalculation effect.');
  ui.lifecycleDate.value = '2026-10-16';
  ui.lifecycleReason.value = 'prueba UI';
  detailContext.handleLifecycleDialogInputV19_({ target: { matches: selector => selector.includes('data-lifecycle-new-date') } });
  if (ui.lifecyclePreview.textContent !== '16/10/2026') throw new Error('Reschedule dialog must preview the selected new date.');
  let lifecycleWrites = 0;
  let lifecycleMode = 'success';
  let releaseLifecycle;
  const lifecycleRequests = [];
  detailContext.server = async (endpoint, data) => {
    if (endpoint === 'apiWebDetalleMovimiento') return JSON.parse(JSON.stringify(detailContext.fixture));
    lifecycleWrites++;
    lifecycleRequests.push({ endpoint, data: JSON.parse(JSON.stringify(data || {})) });
    if (lifecycleMode === 'error') throw new Error('fallo de prueba');
    if (lifecycleMode === 'deferred') return new Promise(resolve => { releaseLifecycle = () => {
      detailContext.fixture.movimiento.estado_incorporacion = 'NO_SE_PRESENTO';
      detailContext.fixture.movimiento.estado = 'INGRESO_NO_REALIZADO';
      resolve({ ok: true, detalle: JSON.parse(JSON.stringify(detailContext.fixture)) });
    }; });
    if (endpoint === 'apiWebRegistrarNoPresentacionV19') {
      detailContext.fixture.movimiento.estado_incorporacion = 'NO_SE_PRESENTO';
      detailContext.fixture.movimiento.estado = 'INGRESO_NO_REALIZADO';
    } else if (endpoint === 'apiWebReprogramarIngresoV19') {
      detailContext.fixture.movimiento.fecha_efectiva = data.fecha_nueva;
      detailContext.fixture.movimiento.estado_incorporacion = 'PENDIENTE';
      detailContext.fixture.movimiento.estado = 'NUEVO';
    } else if (endpoint === 'apiWebSolicitarCancelacionIngresoV19') {
      const counts = detailContext.fixture.cancelacion_seguridad || { accesos_pendientes: 0, activos_pendientes: 0 };
      detailContext.fixture.movimiento.estado = counts.accesos_pendientes || counts.activos_pendientes ? 'CANCELACION_EN_PROCESO' : 'CANCELADO';
    } else if (endpoint === 'apiWebResolverAccesoCancelacionV19') {
      const access = detailContext.fixture.accesos.find(item => item.acceso_id === data.acceso_id);
      if (!access) throw new Error('access missing');
      access.estado = 'REVOCADO';
      detailContext.fixture.cancelacion_seguridad.accesos_pendientes = Math.max(0, detailContext.fixture.cancelacion_seguridad.accesos_pendientes - 1);
      detailContext.fixture.movimiento.estado = 'CANCELACION_EN_PROCESO';
    } else if (endpoint === 'apiWebResolverActivoCancelacionV19') {
      const asset = detailContext.fixture.activos.find(item => item.asignacion_id === data.asignacion_id);
      if (!asset) throw new Error('asset missing');
      asset.estado = data.resultado === 'RECUPERADO' ? 'DEVUELTO' : 'NO_ENTREGADO';
      detailContext.fixture.cancelacion_seguridad.activos_pendientes = Math.max(0, detailContext.fixture.cancelacion_seguridad.activos_pendientes - 1);
      const pending = detailContext.fixture.cancelacion_seguridad;
      detailContext.fixture.movimiento.estado = pending.accesos_pendientes || pending.activos_pendientes ? 'CANCELACION_EN_PROCESO' : 'CANCELADO';
      if (detailContext.fixture.movimiento.estado === 'CANCELADO') detailContext.fixture.movimiento.cerrado_at = '2026-10-14 06:00:00';
    } else throw new Error('Unexpected lifecycle RPC: ' + endpoint);
    return { ok: true, detalle: JSON.parse(JSON.stringify(detailContext.fixture)) };
  };
  const lifecycleButton = () => ({ disabled: false, dataset: {}, textContent: 'Confirmar' });
  await detailContext.rescheduleArrivalV19(lifecycleButton());
  if (lifecycleWrites !== 1 || detailContext.STATE.detalle.movimiento.fecha_efectiva !== '2026-10-16' || !ui.toasts.some(item => item.message.includes('Fecha de ingreso actualizada') && !item.isError)) throw new Error('Reschedule dialog must submit the selected date and report success only after the server response.');

  lifecycleWrites = 0;
  detailContext.fixture = fixture('PENDIENTE_CONFIRMACION', 'PENDIENTE', false);
  detailContext.fixture.movimiento.fecha_efectiva = '2026-10-13';
  detailContext.STATE.detalle = JSON.parse(JSON.stringify(detailContext.fixture));
  detailContext.openLifecycleDialogV19_('no-show');
  lifecycleMode = 'deferred';
  const noShowFirst = detailContext.noShowArrivalV19(lifecycleButton());
  await Promise.resolve();
  const noShowSecond = detailContext.noShowArrivalV19(lifecycleButton());
  await noShowSecond;
  if (lifecycleWrites !== 1 || detailContext.STATE.lifecycleMutationPending !== true || !releaseLifecycle) throw new Error('Repeated no-show submission must be serialized to a single pending RPC.');
  releaseLifecycle();
  await noShowFirst;
  if (detailContext.STATE.detalle.movimiento.estado_incorporacion !== 'NO_SE_PRESENTO' || detailContext.STATE.detalle.persona.estado_laboral !== 'PREINGRESO' || !ui.toasts.some(item => item.message.includes('Resultado registrado') && !item.isError)) throw new Error('No-show result must update only after the RPC response and preserve PREINGRESO.');
  lifecycleMode = 'success';

  lifecycleWrites = 0;
  detailContext.fixture = fixture('PENDIENTE_CONFIRMACION', 'PENDIENTE', false);
  detailContext.fixture.cancelacion_seguridad = { accesos_pendientes: 0, activos_pendientes: 0 };
  detailContext.STATE.detalle = JSON.parse(JSON.stringify(detailContext.fixture));
  detailContext.openLifecycleDialogV19_('cancel');
  if (!ui.modal.includes('La cancelación podrá cerrarse inmediatamente') || !ui.modal.includes('no hay accesos ni activos pendientes')) throw new Error('Cancellation with no dependencies must explain immediate closure.');
  const cancelWithoutSave = lifecycleWrites;
  detailContext.closeLifecycleDialogV19_();
  if (lifecycleWrites !== cancelWithoutSave || detailContext.STATE.lifecycleDialogV19) throw new Error('Returning from cancellation dialog must discard the request without a mutation.');
  detailContext.openLifecycleDialogV19_('cancel');
  detailContext.STATE.lifecycleDialogV19.motivo_codigo = 'DECISION_EMPRESA';
  detailContext.STATE.lifecycleDialogV19.detalle = 'motivo de prueba';
  detailContext.renderLifecycleDialogV19_();
  ui.cancelReason.value = 'DECISION_EMPRESA';
  ui.cancelDetail.value = 'motivo de prueba';
  await detailContext.cancelArrivalV19(lifecycleButton());
  if (lifecycleWrites !== 1 || detailContext.STATE.detalle.movimiento.estado !== 'CANCELADO' || lifecycleRequests.at(-1).data.motivo_codigo !== 'DECISION_EMPRESA' || lifecycleRequests.at(-1).data.detalle !== 'motivo de prueba') throw new Error('Cancellation confirmation with no dependencies must close the movement and submit the selected reason/detail.');

  lifecycleWrites = 0;
  detailContext.fixture = fixture('PENDIENTE_CONFIRMACION', 'PENDIENTE', false);
  detailContext.fixture.accesos = [
    { acceso_id: 'A1', movimiento_alta_id: 'M-DETAIL', estado: 'HABILITADO' },
    { acceso_id: 'A2', movimiento_alta_id: 'M-DETAIL', estado: 'BAJA_SOLICITADA' }
  ];
  detailContext.fixture.activos = [
    { asignacion_id: 'AS1', movimiento_alta_id: 'M-DETAIL', estado: 'ASIGNADO' },
    { asignacion_id: 'AS2', movimiento_alta_id: 'M-DETAIL', estado: 'PENDIENTE' }
  ];
  detailContext.fixture.cancelacion_seguridad = { accesos_pendientes: 2, activos_pendientes: 2 };
  detailContext.STATE.detalle = JSON.parse(JSON.stringify(detailContext.fixture));
  detailContext.openLifecycleDialogV19_('cancel');
  if (!ui.modal.includes('2 acceso(s)') || !ui.modal.includes('2 activo(s)') || !ui.modal.includes('seguirá en proceso') || !ui.modal.includes('No se registrará una revocación ni devolución')) throw new Error('Cancellation with pending access/assets must explain the pending IT and management actions.');
  detailContext.STATE.lifecycleDialogV19.motivo_codigo = 'NO_SE_PRESENTO';
  detailContext.renderLifecycleDialogV19_();
  if (!ui.modal.includes('Primero registrá formalmente que la persona no se presentó') || !/data-arrival-cancel-submit[^>]*disabled/.test(ui.modal)) throw new Error('NO_SE_PRESENTO cancellation reason must be blocked until inasistencia is recorded.');
  const writesBeforeInvalidReason = lifecycleWrites;
  await detailContext.cancelArrivalV19(lifecycleButton());
  if (lifecycleWrites !== writesBeforeInvalidReason || !ui.toasts.some(item => item.isError && item.message.includes('Registrá primero'))) throw new Error('Invalid no-show reason must guide RRHH without calling the cancellation RPC.');

  detailContext.fixture.movimiento.estado_incorporacion = 'NO_SE_PRESENTO';
  detailContext.STATE.detalle = JSON.parse(JSON.stringify(detailContext.fixture));
  detailContext.STATE.lifecycleDialogV19.movimiento_id = 'M-DETAIL';
  detailContext.STATE.lifecycleDialogV19.motivo_codigo = 'NO_SE_PRESENTO';
  detailContext.renderLifecycleDialogV19_();
  ui.cancelReason.value = 'NO_SE_PRESENTO';
  lifecycleMode = 'error';
  await detailContext.cancelArrivalV19(lifecycleButton());
  if (lifecycleWrites !== writesBeforeInvalidReason + 1 || !ui.toasts.some(item => item.isError && item.message === 'fallo de prueba') || !detailContext.STATE.lifecycleDialogV19 || detailContext.STATE.lifecycleDialogV19.busy) throw new Error('Registered no-show may proceed to cancellation; RPC errors must keep the dialog open and usable.');
  lifecycleMode = 'success';

  detailContext.fixture = fixture('CANCELACION_EN_PROCESO', 'PENDIENTE', true);
  detailContext.fixture.accesos = [{ acceso_id: 'A-CANCEL-1', movimiento_alta_id: 'M-DETAIL', sistema_id: 'CORREO', estado: 'BAJA_SOLICITADA' },
    ...Array.from({ length: 4 }, (_, index) => ({ acceso_id: 'AR-' + index, movimiento_alta_id: 'M-DETAIL', sistema_id: 'SYS-' + index, estado: 'REPORTADO' }))];
  detailContext.fixture.activos = [{ asignacion_id: 'AS-CANCEL-1', movimiento_alta_id: 'M-DETAIL', tipo_activo: 'LAPTOP', identificador: 'V19-LAP-005', estado: 'ASIGNADO' }];
  detailContext.fixture.cancelacion_seguridad = { accesos_pendientes: 1, activos_pendientes: 1 };
  detailContext.fixture.tareas = Array.from({ length: 7 }, (_, index) => ({ tarea_id: 'TC-' + index, estado: 'PENDIENTE', obligatoria: true, descripcion: 'Histórica ' + index }));
  detailContext.STATE.detalle = JSON.parse(JSON.stringify(detailContext.fixture));
  detailContext.STATE.bootstrap.usuario = roles.find(role => role.name === 'IT').user;
  lifecycleWrites = 0;
  detailContext.openLifecycleDialogV19_('cancel-access', { acceso_id: 'A-CANCEL-1' });
  if (!ui.modal.includes('Confirmar revocación de acceso') || !ui.modal.includes('Correo') || !ui.modal.includes('verificar que el acceso fue deshabilitado')) throw new Error('Access revocation must use the integrated confirmation dialog with context.');
  detailContext.handleLifecycleDialogKeydownV19_({ key: 'Escape', preventDefault() {} });
  if (detailContext.STATE.lifecycleDialogV19 || lifecycleWrites || ui.focused.at(-1) !== 'cancel-access-trigger') throw new Error('Escape cancels access resolution without mutation and restores focus.');

  detailContext.openLifecycleDialogV19_('cancel-access', { acceso_id: 'A-CANCEL-1' });
  lifecycleMode = 'error';
  await detailContext.resolveCancelAccessV19(lifecycleButton());
  if (lifecycleWrites !== 1 || detailContext.fixture.accesos[0].estado !== 'BAJA_SOLICITADA' || !detailContext.STATE.lifecycleDialogV19 || detailContext.STATE.lifecycleDialogV19.busy || !ui.toasts.some(item => item.isError && item.message === 'fallo de prueba')) throw new Error('RPC failure must preserve the access-resolution dialog and leave the access unchanged.');
  lifecycleMode = 'success';
  await detailContext.resolveCancelAccessV19(lifecycleButton());
  if (detailContext.fixture.accesos[0].estado !== 'REVOCADO' || detailContext.STATE.detalle.activos[0].estado !== 'ASIGNADO' || detailContext.STATE.detalle.movimiento.estado !== 'CANCELACION_EN_PROCESO' || detailContext.STATE.detalle.accesos.slice(1).some(item => item.estado !== 'REPORTADO') || detailContext.STATE.detalle.tareas.some(task => task.estado !== 'PENDIENTE')) throw new Error('Revoking CORREO must preserve REPORTADO accesses, the laptop, pending tasks, and in-process state.');

  detailContext.openLifecycleDialogV19_('cancel-asset', { asignacion_id: 'AS-CANCEL-1', resultado: 'NO_ENTREGADO' });
  if (!ui.modal.includes('Confirmar que no fue entregado') || !ui.modal.includes('V19-LAP-005') || !ui.modal.includes('nunca fue entregado')) throw new Error('Asset resolution dialog must distinguish never-delivered equipment from physical recovery.');
  let releaseAssetResolution;
  const originalLifecycleServer = detailContext.server;
  detailContext.server = async (endpoint, data) => {
    if (endpoint === 'apiWebDetalleMovimiento') return JSON.parse(JSON.stringify(detailContext.fixture));
    if (endpoint !== 'apiWebResolverActivoCancelacionV19') return originalLifecycleServer(endpoint, data);
    lifecycleWrites++;
    lifecycleRequests.push({ endpoint, data: JSON.parse(JSON.stringify(data || {})) });
    return new Promise(resolve => { releaseAssetResolution = () => {
      detailContext.fixture.activos[0].estado = 'NO_ENTREGADO';
      detailContext.fixture.cancelacion_seguridad.activos_pendientes = 0;
      detailContext.fixture.movimiento.estado = 'CANCELADO';
      detailContext.fixture.movimiento.cerrado_at = '2026-10-14 06:00:00';
      resolve({ ok: true, detalle: JSON.parse(JSON.stringify(detailContext.fixture)) });
    }; });
  };
  const assetResolutionFirst = detailContext.resolveCancelAssetV19(lifecycleButton());
  await Promise.resolve();
  const writesDuringAssetResolution = lifecycleWrites;
  const assetResolutionSecond = detailContext.resolveCancelAssetV19(lifecycleButton());
  await assetResolutionSecond;
  if (lifecycleWrites !== writesDuringAssetResolution || !releaseAssetResolution) throw new Error('Repeated asset-resolution submit must issue only one concurrent RPC.');
  releaseAssetResolution();
  await assetResolutionFirst;
  if (detailContext.STATE.detalle.movimiento.estado !== 'CANCELADO' || detailContext.STATE.detalle.movimiento.cerrado_at !== '2026-10-14 06:00:00' || detailContext.STATE.detalle.accesos[0].estado !== 'REVOCADO' || detailContext.STATE.detalle.activos[0].estado !== 'NO_ENTREGADO' || detailContext.STATE.detalle.tareas.some(task => task.estado !== 'PENDIENTE') || !ui.modal.includes('2026-10-14 06:00:00')) throw new Error('Resolving the final dependency must immediately show the close date and preserve cancellation history.');
  detailContext.server = originalLifecycleServer;

  const mobileStyles = html.includes('@media (max-width: 600px)') && html.includes('.lifecycle-dialog-actions .btn { width: 100%; }');
  if (!mobileStyles || confirmationPrompts.length) throw new Error('Lifecycle dialogs must be responsive and must not call native confirm() in the covered flows.');
  console.log('PASS onboarding lifecycle dialogs: no-show, cancel dependencies, no-show reason gate, reschedule, keyboard focus, responsive layout, errors, and zero confirmation RPCs on cancel');
  detailContext.server = async (endpoint, id) => {
    calls.push({ endpoint, id });
    if (endpoint === 'apiWebListarHistorialMovimientosV19') return { ok: true, items: [{ movimiento_id: 'M-DETAIL', codigo: 'ONB-2026-0001', tipo: 'ONBOARDING', estado: 'COMPLETADO', persona: 'Persona Fixture', operacion: 'San Salvador', puesto_id: 'DEV', fecha_efectiva: '2020-10-12', fecha_incorporacion_real: '2026-10-12', cerrado_at: '2026-10-12 12:00' }], total: 1, page: 1, page_size: 25, total_pages: 1, has_next: false, has_previous: false };
    if (endpoint === 'apiWebDetalleMovimiento') return JSON.parse(JSON.stringify(detailContext.fixture));
    throw new Error('Unexpected lifecycle/history RPC: ' + endpoint);
  };

  detailContext.STATE.dashboardView = 'ACTIVE';
  detailContext.STATE.historyLoaded = false;
  detailContext.STATE.dashboard.movimientos = [];
  const rpcDate = value => vm.runInContext('new Date(' + JSON.stringify(value) + ')', context);
  const realMovement = {
    movimiento_id: 'M-DETAIL', codigo: 'ONB-2026-0001', tipo: 'ONBOARDING', persona_id: 'P-DETAIL',
    operacion_id: 'SV-SS', departamento_id: 'D-1', puesto_id: 'DEV', perfil: 'OPERATIVO',
    fecha_efectiva: rpcDate('2026-10-12T12:00:00Z'), registrado_at: rpcDate('2026-10-13T07:30:00Z'), estado: 'COMPLETADO', estado_incorporacion: 'CONFIRMADO',
    fecha_incorporacion_real: rpcDate('2026-10-12T12:00:00Z'), incorporacion_confirmada_por: 'rrhh@example.test',
    incorporacion_confirmada_at: rpcDate('2026-10-12T12:00:00Z'), observaciones: ''
  };
  const realTasks = Array.from({ length: 15 }, (_, index) => ({
    tarea_id: 'T-' + index, movimiento_id: 'M-DETAIL', codigo_catalogo: 'ON-' + index,
    descripcion: 'Tarea ' + index, obligatoria: true, estado: 'COMPLETADA', fecha_limite: rpcDate('2026-10-12T12:00:00Z')
  }));
  const realAccesses = Array.from({ length: 5 }, (_, index) => ({
    acceso_id: 'A-' + index, persona_id: 'P-DETAIL', movimiento_alta_id: 'M-DETAIL',
    sistema_id: 'SYS-' + index, estado: 'HABILITADO'
  }));
  const realAssets = [{ asignacion_id: 'AS-1', persona_id: 'P-DETAIL', tipo_activo: 'LAPTOP', identificador: 'V19-LAP-001',
    movimiento_alta_id: 'M-DETAIL', estado: 'ASIGNADO' }];
  detailContext.fixture = JSON.parse(JSON.stringify(context.webDetalleRespuestaDesdeDatosV18_(
    realMovement,
    { persona_id: 'P-DETAIL', nombre_completo: 'Test Integral V19', correo_corporativo: '', estado_laboral: 'ACTIVO' },
    'America/El_Salvador', realTasks, realAccesses, realAssets, 'ONBOARDING'
  )));
  if (detailContext.fixture.movimiento.tipo !== 'ONBOARDING') throw new Error('Backend detail RPC contract must return the canonical movement.tipo property.');
  await detailContext.setMovementViewV19_('HISTORY');
  const historyCardMatch = ui.historyNodes.historyMovements.innerHTML.match(/data-open-movement="([^"]+)"/);
  if (!historyCardMatch || detailContext.STATE.dashboard.movimientos.some(item => item.movimiento_id === historyCardMatch[1])) {
    throw new Error('History fixture must be absent from active dashboard movements before the card is clicked: ' + ui.historyNodes.historyMovements.innerHTML + ' / ' + JSON.stringify(ui.toasts));
  }
  const card = { tagName: 'BUTTON', dataset: { openMovement: historyCardMatch[1] } };
  const clickEvent = { target: { closest: selector => selector === '[data-open-movement]' ? card : null }, preventDefault() {} };
  const handled = await detailContext.handleOpenMovementClickV19_(clickEvent);
  if (!handled || detailContext.STATE.detalle.movimiento.movimiento_id !== historyCardMatch[1] || !ui.modal.includes('data-detail-tab="summary"') || ui.modal.includes('data-arrival-confirm')) {
    throw new Error('Actual History card click must fetch and render terminal detail in read-only mode by movement ID.');
  }
  if (!ui.modal.includes('Incorporación confirmada') || ui.modal.includes('Baja completada') || ui.modal.includes('Fecha efectiva de baja') ||
      !ui.modal.includes('Fecha programada de ingreso') || !ui.modal.includes('Fecha real de incorporación') ||
      !ui.modal.includes('Fecha de cierre') || !ui.modal.includes('Modo consulta') ||
      detailContext.STATE.detalle.tareas.length !== 15 || detailContext.STATE.detalle.accesos.length !== 5 || detailContext.STATE.detalle.activos.length !== 1) {
    throw new Error('Exact backend-shaped completed onboarding response must render as confirmed entry with its dates and read-only historical data: ' + ui.modal.slice(0, 1800));
  }
  detailContext.STATE.dashboardDirty = false;
  await detailContext.closeModal();
  if (detailContext.STATE.detalle !== null) throw new Error('Closing a historical detail must clear the current detail state.');
  await detailContext.handleOpenMovementClickV19_(clickEvent);
  if (detailContext.STATE.detalle.movimiento.estado !== 'COMPLETADO') throw new Error('Reopening a historical card must reload its terminal detail.');
  detailContext.STATE.detalle = null;
  detailContext.STATE.historyLoaded = false;
  await detailContext.setMovementViewV19_('HISTORY');
  await detailContext.handleOpenMovementClickV19_(clickEvent);
  if (detailContext.STATE.detalle.movimiento.movimiento_id !== 'M-DETAIL') throw new Error('Reloading the page and reopening History must fetch terminal detail again.');

  const previousDetail = detailContext.STATE.detalle;
  for (const malformed of [null, undefined, { ok: true }]) {
    detailContext.server = async endpoint => endpoint === 'apiWebDetalleMovimiento' ? malformed : null;
    ui.toasts.length = 0;
    await detailContext.openMovement('M-DETAIL');
    if (detailContext.STATE.detalle !== null || ui.modal !== '' || !ui.toasts.some(t => t.isError && t.message.includes('detalle completo'))) {
      throw new Error('Null, undefined, or incomplete detail responses must be rejected without opening a broken modal.');
    }
  }
  detailContext.server = async () => { throw new Error('No tenés acceso a este movimiento.'); };
  ui.toasts.length = 0;
  await detailContext.openMovement('M-DETAIL');
  if (detailContext.STATE.detalle !== null || !ui.toasts.some(t => t.isError && t.message === 'No tenés acceso a este movimiento.')) throw new Error('RPC authorization failures must remain readable and must not render a detail.');
  detailContext.STATE.detalle = previousDetail;
  console.log('PASS actual openMovement/renderDetail route across lifecycle states, roles, tabs, reloads, and zero mutations');
  console.log('PASS confirmation RPC/update UI, null/lost response recovery, pre/post-commit failure, and double-click guard');
  console.log('PASS actual History card click -> terminal detail RPC -> read-only modal, absent active-list record, reopen, and null response');
}

async function testActualHistoryFrontend() {
  const calls = [];
  const nodes = {};
  const button = () => ({ disabled: false });
  nodes.historyMovements = { innerHTML: '', attributes: {}, setAttribute(key, value) { this.attributes[key] = value; }, removeAttribute(key) { delete this.attributes[key]; } };
  nodes.activeMovementsView = { hidden: false };
  nodes.historyMovementsView = { hidden: true };
  nodes.historyTotal = { textContent: '' };
  nodes.historyPageLabel = { textContent: '' };
  nodes.historyOperation = { value: '', innerHTML: '' };
  nodes.historySearch = { value: 'Ada' };
  nodes.historyType = { value: 'ONBOARDING' };
  nodes.historyResult = { value: 'COMPLETADO' };
  nodes.historyFrom = { value: '' };
  nodes.historyTo = { value: '' };
  const prev = button(); const next = button();
  const tabs = [{ dataset: { movementView: 'ACTIVE' }, setAttribute(key, value) { this[key] = value; } }, { dataset: { movementView: 'HISTORY' }, setAttribute(key, value) { this[key] = value; } }];
  let deferredHistoryResolve;
  let historyDeferred = false;
  let historyFailure = false;
  const historyToasts = [];
  const timingLogs = [];
  const historyContext = vm.createContext({
    STATE: { dashboardView: 'ACTIVE', history: { items: [], total: 0, page: 1, total_pages: 0 }, historyLoaded: false, historyCache: Object.create(null), dashboard: {}, personasActivas: [],
      historyFilters: { q: '', tipo: '', resultado: '', operacion_id: '', desde: '', hasta: '' },
      detalle: null,
      bootstrap: { operaciones: [{ operacion_id: 'SV-SS', nombre: 'San Salvador' }], puestos: [{ codigo: 'DEV', nombre: 'Desarrolladora' }], departamentos: [] } },
    document: { getElementById: id => nodes[id], querySelector: selector => selector.includes('prev') ? prev : next,
      querySelectorAll: selector => selector === '[data-movement-view]' ? tabs : [] },
    toast: (message, isError) => historyToasts.push({ message, isError }),
    server: async (endpoint, filters) => {
      if (endpoint === 'apiWebDashboard') return { dashboard: {}, personas_activas: [] };
      calls.push({ endpoint, filters });
      if (historyFailure) throw new Error('fallo de lectura simulado');
      if (historyDeferred) { historyDeferred = false; return new Promise(resolve => { deferredHistoryResolve = () => resolve({ ok: true, items: [{ movimiento_id: 'M-H', codigo: 'ONB-2026-0001', tipo: 'ONBOARDING', estado: 'COMPLETADO', persona: 'Ada Prueba', operacion: 'San Salvador', puesto_id: 'DEV', fecha_efectiva: '2026-10-12', fecha_incorporacion_real: '2026-10-12', cerrado_at: '2026-10-12 12:00' }], total: 51, page: filters.page, page_size: 25, total_pages: 3, has_next: filters.page < 3, has_previous: filters.page > 1 }); }); }
      return { ok: true, items: [{ movimiento_id: 'M-H', codigo: 'ONB-2026-0001', tipo: 'ONBOARDING', estado: 'COMPLETADO', persona: 'Ada Prueba', operacion: 'San Salvador', puesto_id: 'DEV', fecha_efectiva: '2026-10-12', fecha_incorporacion_real: '2026-10-12', cerrado_at: '2026-10-12 12:00' }], total: 51, page: filters.page, page_size: 25, total_pages: 3, has_next: filters.page < 3, has_previous: filters.page > 1 };
    },
    esc: value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]),
    formatDate: value => value || '—', detailBox: (label, value) => '<div>' + label + ':' + value + '</div>',
    systemById: id => ({ nombre: 'Sistema ' + id }), observationHistoryV18_: () => [], observationDateLabelV18_: () => '',
    currentUserEmail: () => 'hr@example.test', isAdmin: () => true, structuredTaskType: () => '', renderDashboard: () => {},
    isResolved: state => ['COMPLETADA', 'NO_APLICA'].includes(state), statusBadge: state => '<span>' + state + '</span>', console: { debug: (...args) => timingLogs.push(args) }
  });
  for (const name of ['renderMovementViewStateV19_', 'populateHistoryOperationsV19_', 'renderHistoryV19_', 'historyNowV19_', 'historyCacheKeyV19_', 'invalidateHistoryCacheV19_', 'loadHistoryV19_', 'setMovementViewV19_', 'applyHistoryFiltersV19_', 'refreshDashboard',
    'isMovementTerminalV19_', 'renderTerminalSummaryV19_', 'renderTerminalResourcesV19_', 'renderSummaryTab', 'renderResourcesTab', 'renderNotesTab', 'renderTask', 'onboardingPreparationV19_', 'taskPlazoAnteriorRegistroV19_']) vm.runInContext(extractInlineFunction(name), historyContext);
  await historyContext.setMovementViewV19_('HISTORY');
  if (calls.length !== 1 || calls[0].endpoint !== 'apiWebListarHistorialMovimientosV19' || !nodes.historyMovements.innerHTML.includes('data-open-movement="M-H"') || !nodes.historyMovements.innerHTML.includes('Completado') || !nodes.historyMovements.innerHTML.includes('Desarrolladora') || nodes.historyTotal.textContent !== '51 movimientos') throw new Error('History view must lazily request and render terminal movement cards.');
  await historyContext.setMovementViewV19_('ACTIVE');
  await historyContext.setMovementViewV19_('HISTORY');
  if (calls.length !== 1) throw new Error('Returning to the same history page must use the in-memory session cache.');
  nodes.historyType.value = 'ONBOARDING'; nodes.historyResult.value = 'COMPLETADO';
  await historyContext.applyHistoryFiltersV19_();
  if (calls.length !== 2 || calls[1].filters.q !== 'Ada' || calls[1].filters.tipo !== 'ONBOARDING' || calls[1].filters.resultado !== 'COMPLETADO' || calls[1].filters.page !== 1) throw new Error('History search/filter controls must reset paging and pass filters.');
  await historyContext.loadHistoryV19_(2);
  if (calls[2].filters.page !== 2 || !nodes.historyMovements.innerHTML.includes('data-open-movement="M-H"')) throw new Error('History pagination must request the selected server-side page.');
  await historyContext.loadHistoryV19_(1);
  await historyContext.loadHistoryV19_(2);
  if (calls.length !== 3) throw new Error('Previously queried filtered pages must be reused without another RPC.');
  historyContext.STATE.dashboardView = 'HISTORY';
  await historyContext.refreshDashboard();
  if (calls.length !== 4 || Object.keys(historyContext.STATE.historyCache).length !== 1 || historyContext.STATE.historyLoaded !== true) throw new Error('Refreshing after a mutation must invalidate cached pages and reload the current history page.');
  historyContext.invalidateHistoryCacheV19_();
  historyContext.STATE.historyFilters = { q: '', tipo: '', resultado: '', operacion_id: '', desde: '', hasta: '' };
  historyContext.STATE.dashboardView = 'HISTORY';
  historyDeferred = true;
  let pendingLoad = historyContext.loadHistoryV19_(1);
  if (!nodes.historyMovements.innerHTML.includes('Cargando historial') || nodes.historyMovements.attributes['aria-busy'] !== 'true' || nodes.historyTotal.textContent !== 'Cargando…') throw new Error('History must show its loading state immediately while the RPC is pending.');
  deferredHistoryResolve(); await pendingLoad;
  if (nodes.historyMovements.attributes['aria-busy'] || !nodes.historyMovements.innerHTML.includes('M-H')) throw new Error('A delayed history response must clear busy state and render the page.');
  historyContext.invalidateHistoryCacheV19_(); historyFailure = true;
  await historyContext.loadHistoryV19_(1);
  if (nodes.historyMovements.attributes['aria-busy'] || !nodes.historyMovements.innerHTML.includes('No se pudo cargar') || !historyToasts.some(item => item.isError && item.message === 'fallo de lectura simulado')) throw new Error('A failed history read must clear busy state and show a recoverable error.');
  historyFailure = false;
  if (!timingLogs.some(args => args[0] === 'HISTORIAL_V19_TIMING' && args[1].includes('rpc_ms') && args[1].includes('click_to_indicator_ms')) || !timingLogs.some(args => args[1].includes('"cache":true'))) throw new Error('History timing must separate client indicator, RPC round trip, render, and cache hits.');
  console.log('PASS history cache reuse by filter/page, mutation invalidation, immediate loading state, latency logging, and RPC error recovery');
  const rpcDate = value => vm.runInContext('new Date(' + JSON.stringify(value) + ')', context);
  const terminalCases = [
    { tipo: 'ONBOARDING', estado: 'COMPLETADO', incorporacion: 'CONFIRMADO', real: '2026-10-13', title: 'Incorporación confirmada', result: 'Incorporación confirmada', scheduledLabel: 'Fecha programada de ingreso' },
    { tipo: 'OFFBOARDING', estado: 'COMPLETADO', title: 'Baja completada', result: 'Baja completada', scheduledLabel: 'Fecha efectiva de baja' },
    { tipo: 'ONBOARDING', estado: 'CANCELADO', incorporacion: 'PENDIENTE', title: 'Ingreso cancelado', result: 'Ingreso cancelado', scheduledLabel: 'Fecha programada de ingreso' },
    { tipo: 'OFFBOARDING', estado: 'CANCELADO', title: 'Baja cancelada', result: 'Baja cancelada', scheduledLabel: 'Fecha efectiva de baja' },
    { tipo: 'ONBOARDING', estado: 'COMPLETADO', incorporacion: 'PENDIENTE', title: 'Ingreso completado', result: 'Pendiente de confirmación', scheduledLabel: 'Fecha programada de ingreso' },
    { tipo: 'ONBOARDING', estado: 'COMPLETADO', incorporacion: 'NO_SE_PRESENTO', title: 'Ingreso completado', result: 'No se presentó', scheduledLabel: 'Fecha programada de ingreso' }
  ];
  const backendDetail = testCase => {
    const movement = {
      movimiento_id: 'M-H', codigo: testCase.tipo === 'ONBOARDING' ? 'ONB-2026-0001' : 'OFF-2026-0001',
      tipo: testCase.tipo, persona_id: 'P-H', operacion_id: 'SV-SS', departamento_id: 'D-1', puesto_id: 'DEV',
      fecha_efectiva: rpcDate('2026-10-12T12:00:00Z'), estado: testCase.estado,
      estado_incorporacion: testCase.incorporacion || '', registrado_at: rpcDate('2026-10-13T07:30:00Z'),
      fecha_incorporacion_real: testCase.real ? rpcDate(testCase.real + 'T12:00:00Z') : '',
      motivo_cancelacion: testCase.estado === 'CANCELADO' ? 'DECISION_EMPRESA' : '', detalle_cancelacion: ''
    };
    const taskRows = [{ tarea_id: 'T-H', movimiento_id: 'M-H', codigo_catalogo: 'ON-012', descripcion: 'Tarea histórica', estado: 'COMPLETADA', obligatoria: true, fecha_limite: rpcDate('2026-10-12T12:00:00Z') }];
    const accessRows = Array.from({ length: 5 }, (_, index) => ({ acceso_id: 'A-' + index, persona_id: 'P-H', movimiento_alta_id: 'M-H', sistema_id: 'SYS-' + index, estado: 'REVOCADO' }));
    const assetRows = [{ asignacion_id: 'AS-H', persona_id: 'P-H', tipo_activo: 'LAPTOP', identificador: 'EQ-H', movimiento_alta_id: 'M-H', estado: 'DEVUELTO' }];
    return JSON.parse(JSON.stringify(context.webDetalleRespuestaDesdeDatosV18_(
      movement, { persona_id: 'P-H', nombre_completo: 'Ada Prueba', estado_laboral: 'ACTIVO' },
      'America/El_Salvador', taskRows, accessRows, assetRows, testCase.tipo
    )));
  };
  for (const testCase of terminalCases) {
    const detail = backendDetail(testCase);
    if (detail.movimiento.tipo !== testCase.tipo) throw new Error('Summary fixture must use the real apiWebDetalleMovimiento movement.tipo field.');
    historyContext.STATE.detalle = detail;
    const summary = historyContext.renderSummaryTab(detail);
    const resources = historyContext.renderResourcesTab(detail);
    const notes = historyContext.renderNotesTab(detail);
    const task = historyContext.renderTask(detail.tareas[0]);
    if (/data-arrival-|data-save-ticket|data-activate-tech/.test(summary) || /data-batch-|data-revoke-|data-register-equipment|data-cancel-/.test(resources) || /data-add-observation|data-toggle-manual-task/.test(notes) || /data-task-id|data-workflow-go/.test(task)) {
      throw new Error('Terminal movement detail must render all tabs in consultation mode without mutation controls.');
    }
    if (!task.includes('Plazo anterior al registro') || !task.includes('El plazo planificado ya había pasado cuando se registró este onboarding.')) throw new Error('Detail task must explain a deadline that predates movement registration.');
    if (!summary.includes('Modo consulta') || !summary.includes(testCase.title) || !summary.includes(testCase.result) ||
        !summary.includes(testCase.scheduledLabel) || !summary.includes('Fecha de cierre:2026-10-12 12:00') ||
        (testCase.tipo === 'ONBOARDING' && summary.includes('Fecha efectiva de baja')) ||
        (testCase.tipo === 'OFFBOARDING' && summary.includes('Fecha programada de ingreso')) ||
        (testCase.real ? !summary.includes('Fecha real de incorporación:2026-10-13') : summary.includes('Fecha real de incorporación')) ||
        (testCase.tipo === 'ONBOARDING' && testCase.incorporacion !== 'CONFIRMADO' && summary.includes('Incorporación confirmada')) ||
        !resources.includes('REVOCADO') || !notes.includes('Observaciones')) {
      throw new Error('Terminal summary labels/dates or read-only data are incorrect for ' + testCase.tipo + ' / ' + testCase.estado + ' / ' + testCase.incorporacion);
    }
  }
  const noCreationHistory = backendDetail(terminalCases[0]);
  noCreationHistory.movimiento.registrado_at = '';
  historyContext.STATE.detalle = noCreationHistory;
  if (historyContext.renderTask(noCreationHistory.tareas[0]).includes('Plazo anterior al registro')) throw new Error('Missing historical registration timestamp must not invent a late-at-registration classification.');
  const unknownTypeDetail = backendDetail(terminalCases[0]);
  unknownTypeDetail.movimiento.tipo = 'DESCONOCIDO';
  const unknownSummary = historyContext.renderSummaryTab(unknownTypeDetail);
  const missingTypeDetail = backendDetail(terminalCases[0]);
  delete missingTypeDetail.movimiento.tipo;
  const missingSummary = historyContext.renderSummaryTab(missingTypeDetail);
  if (!unknownSummary.includes('tipo de movimiento válido') || !missingSummary.includes('tipo de movimiento válido') ||
      unknownSummary.includes('Baja completada') || missingSummary.includes('Fecha efectiva de baja')) {
    throw new Error('Unknown or absent movement types must fail explicitly without falling back to offboarding presentation.');
  }
  console.log('PASS actual history view lazy load, searchable filters, authorized operation choices, and server pagination');
  console.log('PASS terminal detail summary, tasks, resources, and observations render without mutation controls');
}

const runtimeTestsWatchdog = setTimeout(() => { console.error('Runtime UI suite timed out before completion'); process.exitCode = 1; }, 5000);
testActualMovementDetailRender().then(testActualHistoryFrontend).then(testCancellationInProgressFrontend).then(testActualOffboardingCreate).then(testJefaturasAdminFrontendV19).catch(error => { console.error(error); process.exitCode = 1; }).finally(() => clearTimeout(runtimeTestsWatchdog));

async function testActualOffboardingCreate() {
  const createSource = extractInlineFunction('submitOffboarding') + '\n' +
    extractInlineFunction('offboardingDetailCompletoV19_') + '\n' +
    extractInlineFunction('perfClienteOffboardingHabilitadoV19_') + '\n' +
    extractInlineFunction('recuperarOffboardingCreadoV19_');
  const makeDetail = id => ({
    ok: true,
    movimiento: { movimiento_id: id, codigo: 'OFF-2026-0001', tipo: 'OFFBOARDING', estado: 'EN_BAJA' },
    persona: { persona_id: 'P-OFF', nombre_completo: 'Persona fixture' },
    resumen: { progreso: 0, pendientes_obligatorias: 12 }, tareas: Array.from({ length: 12 }, (_, i) => ({ tarea_id: 'T-' + i })),
    accesos: Array.from({ length: 5 }, (_, i) => ({ acceso_id: 'A-' + i, estado: 'HABILITADO' })),
    activos: [{ asignacion_id: 'AS-1', estado: 'ASIGNADO' }]
  });
  const makeContext = behavior => {
    const calls = [];
    const toasts = [];
    const button = { disabled: false };
    const values = {
      offOperation: 'SV-SS', offDepartment: 'D-1', offPosition: 'DEV', offDate: '2026-10-16',
      offRRHH: '', offIT: '', offGerencia: '', offNotes: '', offExtension: false,
      offDrive: false, offTransfer: false, offPerson: 'P-OFF', offExternalRole: '',
      offLegacyName: '', offLegacyEmail: '', offHasComputer: false, offComputerType: '',
      offComputerId: '', offComputerDescription: ''
    };
    let committed = null;
    let releaseCreate = null;
    const detail = makeDetail('M-OFF');
    let clientClock = 0;
    const clientPerfLogs = [];
    const dashboardRows = () => committed ? [{
      movimiento_id: committed.movimiento.movimiento_id, codigo: committed.movimiento.codigo,
      persona_id: 'P-OFF', tipo: 'OFFBOARDING', operacion_id: 'SV-SS',
      fecha_efectiva: '2026-10-16', estado: 'EN_BAJA'
    }] : [];
    const testContext = vm.createContext({
      STATE: { bootstrap: { operaciones_baja_variable: [] }, dashboardDirty: false, activeDetailTab: 'summary', offboardingMutationPending: false, offboardingOutcomeUncertain: false },
      document: { getElementById: id => ({ value: values[id] || '', checked: values[id] === true }), querySelectorAll: () => [] },
      currentOffMode: () => 'existing',
      setButtonBusy: (target, busy) => { target.disabled = busy; },
      toast: (message, isError) => toasts.push({ message, isError }),
      showModal: html => { testContext.rendered = html; },
      detailTabButton: id => '<button data-detail-tab="' + id + '"></button>',
      detailBox: (label, value) => '<div>' + label + ':' + value + '</div>',
      renderSummaryTab: summaryDetail => '<section>pendientes:' + summaryDetail.resumen.pendientes_obligatorias + '</section>',
      renderTaskTab: summaryDetail => '<section>tareas:' + summaryDetail.tareas.length + '</section>',
      renderResourcesTab: summaryDetail => '<section>accesos:' + summaryDetail.accesos.length + '; activos:' + summaryDetail.activos.length + '</section>',
      renderNotesTab: () => '<section>notas</section>',
      operationName: id => id,
      esc: value => String(value == null ? '' : value),
      formatDate: value => value || '—',
      invalidateHistoryCacheV19_: () => {},
      historyNowV19_: () => ++clientClock,
      URLSearchParams,
      window: { location: { search: '' } },
      console: { debug: (...args) => clientPerfLogs.push(args) },
      server: async (endpoint, data) => {
        calls.push({ endpoint, data });
        if (endpoint === 'apiWebCrearOffboarding') {
          if (behavior === 'before-persist') throw new Error('fallo antes del commit');
          if (behavior === 'null-before-persist') return null;
          if (behavior === 'deferred') return new Promise(resolve => { releaseCreate = () => resolve({ ok: true, creado: { movimiento_id: 'M-OFF', codigo: 'OFF-2026-0001' }, detalle: detail }); });
          committed = detail;
          if (behavior === 'null-after-commit') return null;
          if (behavior === 'error-after-commit') throw new Error('respuesta perdida después del commit');
          if (behavior === 'id-without-detail') return { ok: true, creado: { movimiento_id: 'M-OFF', codigo: 'OFF-2026-0001' }, detalle: null, detalle_disponible: false };
          return { ok: true, creado: { movimiento_id: 'M-OFF', codigo: 'OFF-2026-0001' }, detalle: detail, detalle_disponible: true };
        }
        if (endpoint === 'apiWebDashboard') return { dashboard: { movimientos: dashboardRows() }, personas_activas: [] };
        if (endpoint === 'apiWebDetalleMovimiento' && committed) return detail;
        throw new Error('RPC inesperado: ' + endpoint);
      }
    });
    vm.runInContext(createSource, testContext);
    vm.runInContext(extractInlineFunction('renderDetail'), testContext);
    return { testContext, calls, toasts, button, clientPerfLogs, get releaseCreate() { return releaseCreate; }, get committed() { return committed; } };
  };

  const successful = makeContext('success');
  await successful.testContext.submitOffboarding(successful.button);
  if (successful.calls.length !== 1 || successful.calls[0].endpoint !== 'apiWebCrearOffboarding' ||
      successful.testContext.STATE.detalle.movimiento.movimiento_id !== 'M-OFF' ||
      !successful.testContext.rendered.includes('pendientes:12') ||
      !successful.testContext.rendered.includes('data-detail-tab="summary"') ||
      !successful.testContext.rendered.includes('tareas:12') ||
      !successful.testContext.rendered.includes('accesos:5; activos:1') ||
      !successful.testContext.STATE.dashboardDirty || successful.testContext.STATE.offboardingMutationPending ||
      successful.calls.some(call => ['apiWebDashboard', 'apiWebDetalleMovimiento'].includes(call.endpoint))) {
    throw new Error('Successful offboarding must render the returned detail directly with one RPC and preserve its response data: checks=' + JSON.stringify({ callCount: successful.calls.length, rendered: successful.testContext.rendered, dirty: successful.testContext.STATE.dashboardDirty, pending: successful.testContext.STATE.offboardingMutationPending, perf: successful.clientPerfLogs }) + ', toasts=' + JSON.stringify(successful.toasts));
  }

  for (const behavior of ['null-after-commit', 'error-after-commit']) {
    const recovery = makeContext(behavior);
    await recovery.testContext.submitOffboarding(recovery.button);
    if (!recovery.committed || recovery.testContext.STATE.detalle.movimiento.movimiento_id !== 'M-OFF' ||
        recovery.calls.filter(call => call.endpoint === 'apiWebCrearOffboarding').length !== 1 ||
        recovery.calls.filter(call => call.endpoint === 'apiWebDashboard').length !== 1 ||
        recovery.calls.filter(call => call.endpoint === 'apiWebDetalleMovimiento').length !== 1 ||
        !recovery.toasts.some(item => !item.isError && item.message.includes('recuperó el detalle'))) {
      throw new Error('A lost/null response after commit must recover the existing-person movement read-only without retrying creation.');
    }
  }
  const knownIdRecovery = makeContext('id-without-detail');
  await knownIdRecovery.testContext.submitOffboarding(knownIdRecovery.button);
  if (!knownIdRecovery.testContext.STATE.detalle || knownIdRecovery.calls.filter(call => call.endpoint === 'apiWebDashboard').length !== 0 ||
      knownIdRecovery.calls.filter(call => call.endpoint === 'apiWebDetalleMovimiento').length !== 1) {
    throw new Error('When the server confirms the ID but cannot include detail, recovery must query that ID directly without a dashboard reload.');
  }

  for (const behavior of ['before-persist', 'null-before-persist']) {
    const beforeCommit = makeContext(behavior);
    await beforeCommit.testContext.submitOffboarding(beforeCommit.button);
    if (beforeCommit.committed || beforeCommit.calls.filter(call => call.endpoint === 'apiWebCrearOffboarding').length !== 1 ||
        beforeCommit.testContext.STATE.detalle !== undefined || !beforeCommit.toasts.some(item => item.isError)) {
      throw new Error('A pre-commit error or null response must show an error and must not fabricate a created detail.');
    }
    const beforeCount = beforeCommit.calls.length;
    await beforeCommit.testContext.submitOffboarding(beforeCommit.button);
    if (beforeCommit.calls.length !== beforeCount) throw new Error('An uncertain result must block a second submit in the same session.');
  }

  const deferred = makeContext('deferred');
  const first = deferred.testContext.submitOffboarding(deferred.button);
  await Promise.resolve();
  await deferred.testContext.submitOffboarding({ disabled: false });
  if (deferred.calls.filter(call => call.endpoint === 'apiWebCrearOffboarding').length !== 1 || !deferred.releaseCreate) {
    throw new Error('Rapid double click must send only one offboarding creation RPC.');
  }
  deferred.releaseCreate();
  await first;
  if (!deferred.testContext.STATE.detalle || deferred.testContext.STATE.offboardingMutationPending) {
    throw new Error('The creation mutex must release after applying the successful response.');
  }
  const perfToggle = vm.runInNewContext('(' + extractInlineFunction('perfClienteOffboardingHabilitadoV19_') + ')', {
    window: { location: { search: '?perf=1' } }, URLSearchParams
  });
  if (!perfToggle()) throw new Error('The opt-in frontend offboarding performance trace must activate with ?perf=1.');
  console.log('PASS actual offboarding submit route: one-RPC success, pre/post-commit failures, null-response recovery, data preservation, and double-click guard');
}

async function testCancellationInProgressFrontend() {
  const cancellationContext = vm.createContext({
    STATE: { detalle: null, bootstrap: { usuario: { email: 'it@example.test', admin_global: false, permisos: [{ rol: 'IT', operacion_id: 'SV-SS' }] } }, dashboardTaskFocusId: '', completedTasksExpandedMovementId: '' },
    Object, Array, Set, String, Number, Math,
    esc: value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]),
    formatDate: value => String(value || ''),
    detailBox: (label, value) => '<div class="detail-box"><b>' + label + '</b>' + value + '</div>',
    responsibilityBox: (role, value) => '<div class="responsibility">' + role + ':' + value + '</div>',
    systemById: id => ({ nombre: id === 'CORREO' ? 'Correo' : id }),
    statusBadge: state => '<span class="badge">' + state + '</span>',
    isAdmin: () => cancellationContext.STATE.bootstrap.usuario.admin_global === true,
    hasRole: (role, operation) => cancellationContext.STATE.bootstrap.usuario.permisos.some(p => p.rol === role && p.operacion_id === operation),
    currentUserEmail: () => cancellationContext.STATE.bootstrap.usuario.email,
    renderGenericTaskActions: () => '<button data-task-state>Completar</button>',
    renderTerminalResourcesV19_: () => '<div>terminal</div>',
    taskPlazoAnteriorRegistroV19_: () => false,
    onboardingTaskGuideV18_: () => ({ action: 'Completar', destination: 'resources', focus: '' })
  });
  for (const name of ['isMovementTerminalV19_', 'isResolved', 'structuredTaskType', 'structuredTaskMessage', 'taskPresentationGroupsV18_',
    'renderTask', 'renderTaskTab', 'renderCancellationInProgressSummaryV19_', 'renderSummaryTab', 'renderCancellationResourcesV19_', 'renderResourcesTab']) {
    vm.runInContext(extractInlineFunction(name), cancellationContext);
  }
  const tasks = Array.from({ length: 11 }, (_, index) => ({
    tarea_id: 'T-' + index, movimiento_id: 'M-CANCEL', codigo_catalogo: 'ON-' + index,
    descripcion: 'Preparación ' + index, estado: index < 7 ? 'PENDIENTE' : 'COMPLETADA', obligatoria: true,
    responsable_email: 'hr@example.test', responsable_rol: 'RRHH', origen: 'PLANTILLA'
  }));
  tasks[0].codigo_catalogo = 'ON-012';
  const detail = {
    movimiento: { movimiento_id: 'M-CANCEL', codigo: 'ONB-2026-0005', tipo: 'ONBOARDING', estado: 'CANCELACION_EN_PROCESO', estado_incorporacion: 'PENDIENTE', operacion_id: 'SV-SS', motivo_cancelacion: 'DESISTIMIENTO_PERSONA', fecha_efectiva: '2026-10-14', rrhh_email: 'hr@example.test', it_email: 'it@example.test', jefatura_email: 'mgr@example.test' },
    tareas: tasks,
    accesos: [{ acceso_id: 'A-CORREO', movimiento_alta_id: 'M-CANCEL', sistema_id: 'CORREO', estado: 'BAJA_SOLICITADA' }, ...Array.from({ length: 4 }, (_, i) => ({ acceso_id: 'A-' + i, movimiento_alta_id: 'M-CANCEL', sistema_id: 'SYS-' + i, estado: 'REPORTADO' }))],
    activos: [{ asignacion_id: 'AS-LAP', movimiento_alta_id: 'M-CANCEL', tipo_activo: 'LAPTOP', identificador: 'V19-LAP-005', estado: 'ASIGNADO' }]
  };
  cancellationContext.STATE.detalle = detail;
  cancellationContext.STATE.bootstrap.usuario = { email: 'it@example.test', admin_global: false, permisos: [{ rol: 'IT', operacion_id: 'SV-SS' }] };
  const summary = cancellationContext.renderSummaryTab(detail);
  if (!summary.includes('Cancelación en proceso') || !summary.includes('Desistimiento de la persona') || !summary.includes('Accesos pendientes de revocación') || !summary.includes('1 · Responsable: TI') || !summary.includes('1 · Responsable: Gerencia') || summary.includes('Pendiente de confirmación') || summary.includes('Habilitar') || summary.includes('data-arrival-confirm')) {
    throw new Error('Cancellation summary must replace the onboarding guide with only cancellation dependencies.');
  }
  const resources = cancellationContext.renderResourcesTab(detail);
  if (!resources.includes('BAJA_SOLICITADA') || !resources.includes('Baja solicitada') || !resources.includes('Confirmar revocación') || !resources.includes('REPORTADO') || !resources.includes('V19-LAP-005') || !resources.includes('ASIGNADO') ||
      /data-batch-(?:enable|receive)|data-access-selection-toggle|data-toggle-equipment|Habilitar los|Confirmar recepción/.test(resources)) {
    throw new Error('Cancellation resources must show actual access and asset states and only authorized resolution actions.');
  }
  const taskTab = cancellationContext.renderTaskTab(detail);
  if (!taskTab.includes('Estado de las tareas al iniciar la cancelación') || !taskTab.includes('Se conservan como registro histórico') || !taskTab.includes('ON-012') || !taskTab.includes('PENDIENTE') || /data-task-state|>Completar</.test(taskTab)) {
    throw new Error('Cancellation task tab must preserve task state as history without preparation mutations.');
  }
  detail.movimiento.estado = 'CANCELADO';
  cancellationContext.STATE.detalle = detail;
  const cancelledTaskTab = cancellationContext.renderTaskTab(detail);
  if (!cancelledTaskTab.includes('Sin completar al cancelar') || !cancelledTaskTab.includes('PENDIENTE') || !cancelledTaskTab.includes('Tareas al cancelar') || /data-task-state|>Completar</.test(cancelledTaskTab) || tasks.filter(task => task.estado === 'PENDIENTE').length !== 7) {
    throw new Error('Terminal cancellation tasks must be labeled as historical incomplete work without mutating states or exposing actions.');
  }
  detail.movimiento.estado = 'CANCELACION_EN_PROCESO';
  cancellationContext.STATE.detalle = detail;
  for (const role of [
    { email: 'hr@example.test', permisos: [{ rol: 'RRHH', operacion_id: 'SV-SS' }] },
    { email: 'it@example.test', permisos: [{ rol: 'IT', operacion_id: 'SV-SS' }] },
    { email: 'mgr@example.test', permisos: [{ rol: 'GERENCIA', operacion_id: 'SV-SS' }] },
    { email: 'scoped-admin@example.test', permisos: [{ rol: 'ADMIN', operacion_id: 'SV-SS' }] },
    { email: 'admin@example.test', admin_global: true, permisos: [] },
    { email: 'readonly@example.test', permisos: [{ rol: 'LECTURA', operacion_id: 'SV-SS' }] }
  ]) {
    cancellationContext.STATE.bootstrap.usuario = role;
    const html = cancellationContext.renderResourcesTab(detail);
    const itAllowed = role.admin_global === true || role.permisos.some(p => ['IT', 'ADMIN'].includes(p.rol) && p.operacion_id === 'SV-SS');
    const managerAllowed = role.admin_global === true || role.permisos.some(p => ['GERENCIA', 'ADMIN'].includes(p.rol) && p.operacion_id === 'SV-SS');
    if (html.includes('data-cancel-access="A-CORREO"') !== itAllowed || html.includes('data-cancel-asset="AS-LAP"') !== managerAllowed) {
      throw new Error('Cancellation resolution actions do not follow the IT/GERENCIA/ADMIN role matrix.');
    }
  }
  console.log('PASS cancel-in-progress summary, resource and task views preserve states and expose only authorized resolution actions');
}

const dashboardNextStep = vm.runInNewContext('(' + extractInlineFunction('dashboardMovementNextStepV18_') + ')');
const dashboardStatusForExit = vm.runInNewContext('(' + extractInlineFunction('dashboardMovementStatusBadgeV19_') + ')');
const managedExitBase = { tipo: 'OFFBOARDING', flujo_v19_gestionado: true, estado: 'EN_BAJA', progreso: 100,
  estado_etiqueta: 'Offboarding en proceso', salida_efectiva_v19_estado: { gestionado: true, estado: 'PENDIENTE' } };
const exitTasksResolved = dashboardNextStep(managedExitBase, []);
const exitTasksPendingConfirmed = dashboardNextStep({ ...managedExitBase, progreso: 40,
  salida_efectiva_v19_estado: { gestionado: true, estado: 'CONFIRMADA' } }, [{ task: { estado: 'PENDIENTE', descripcion: 'Asegurar accesos' } }]);
const exitTasksResolvedConfirmed = dashboardNextStep({ ...managedExitBase,
  salida_efectiva_v19_estado: { gestionado: true, estado: 'CONFIRMADA' } }, []);
if (exitTasksResolved.text !== 'Tareas resueltas · pendiente de confirmar.' ||
    !exitTasksPendingConfirmed.text.includes('Asegurar accesos') ||
    !exitTasksResolvedConfirmed.text.includes('movimiento sigue en proceso') ||
    dashboardStatusForExit(managedExitBase).label !== 'Offboarding en proceso' ||
    dashboardStatusForExit({ ...managedExitBase, flujo_v19_gestionado: false }).label === 'Offboarding en proceso') {
  throw new Error('V1.9 offboarding dashboard must separate movement, task progress, and explicit exit confirmation while preserving legacy labels');
}
const exitSummaryRender = vm.runInNewContext('(' + extractInlineFunction('renderSalidaEfectivaResumenV19_') + ')', {
  isResolved: state => ['COMPLETADA', 'NO_APLICA'].includes(state), esc: value => String(value == null ? '' : value), formatDate: value => value
});
const exitSummaryA = exitSummaryRender({ movimiento: { tipo: 'OFFBOARDING', flujo_v19_gestionado: true, estado_etiqueta: 'Offboarding en proceso',
  salida_efectiva_v19_estado: { estado: 'PENDIENTE' } },
  salida_efectiva_v19_accion: { visible: true, autorizada: true, habilitada: false, motivo: 'Circuito cerrado' },
  tareas: [{ estado: 'COMPLETADA' }], resumen: { progreso: 100 } });
const exitSummaryB = exitSummaryRender({ movimiento: { tipo: 'OFFBOARDING', flujo_v19_gestionado: true,
  salida_efectiva_v19_estado: { estado: 'CONFIRMADA', fecha_real: '2026-10-30' } },
  tareas: [{ estado: 'PENDIENTE' }], resumen: { progreso: 0 } });
const exitSummaryUnauthorized = exitSummaryRender({ movimiento: { tipo: 'OFFBOARDING', flujo_v19_gestionado: true,
  salida_efectiva_v19_estado: { estado: 'PENDIENTE' } },
  salida_efectiva_v19_accion: { visible: false, autorizada: false, habilitada: false }, tareas: [], resumen: { progreso: 0 } });
const exitSummaryEnabled = exitSummaryRender({ movimiento: { tipo: 'OFFBOARDING', flujo_v19_gestionado: true,
  salida_efectiva_v19_estado: { estado: 'PENDIENTE' } },
  salida_efectiva_v19_accion: { visible: true, autorizada: true, habilitada: true }, tareas: [], resumen: { progreso: 0 } });
if (!exitSummaryA.includes('Pendiente de confirmar') || !exitSummaryA.includes('Confirmar salida efectiva</button>') ||
    !exitSummaryA.includes('disabled') || !exitSummaryA.includes('Circuito cerrado') ||
    !exitSummaryEnabled.includes('data-open-exit-confirmation-v19') || exitSummaryEnabled.includes('disabled') ||
    !exitSummaryB.includes('Confirmada') || !exitSummaryB.includes('1 tarea(s) siguen pendientes') ||
    exitSummaryUnauthorized.includes('Confirmar salida efectiva') ||
    exitSummaryRender({ movimiento: { tipo: 'OFFBOARDING', flujo_v19_gestionado: false }, tareas: [], resumen: {} }) !== '') {
  throw new Error('V1.9 exit detail summary must show confirmation state, preserve pending tasks, keep the barrier closed, and omit legacy records');
}
console.log('PASS V1.9 dashboard/detail acceptance: pending, confirmed with tasks, confirmed resolved, closed barrier, and legacy');
const onboardingStructuredTaskType = vm.runInNewContext('(' + extractInlineFunction('structuredTaskType') + ')');
const onboardingGuide = vm.runInNewContext('(' + extractInlineFunction('onboardingGuideV18_') + ')', {
  structuredTaskType: onboardingStructuredTaskType
});
const equipmentTaskEntry = { task: { estado: 'PENDIENTE', codigo_tarea: 'ON-011', descripcion: 'Asignar equipo' } };
const dashboardNoAsset = dashboardNextStep({ estado: 'PREPARACION', progreso: 80 }, [equipmentTaskEntry]);
const dashboardAssigned = dashboardNextStep({ estado: 'LISTO_PARA_INGRESO', progreso: 100, equipo_asignado: true, equipo_asignado_completo: true }, [equipmentTaskEntry]);
const dashboardMissingId = dashboardNextStep({ estado: 'PREPARACION', equipo_asignado: true, equipo_identificador_pendiente: true }, [equipmentTaskEntry]);
if (!dashboardNoAsset.text.includes('Asignar equipo') || dashboardAssigned.text.includes('Asignar equipo') ||
    !dashboardAssigned.text.includes('Sin acciones pendientes') || !dashboardMissingId.text.includes('identificador')) {
  throw new Error('Dashboard next step must distinguish no equipment, assigned equipment, and a missing identifier');
}
const guideUser = { email: 'it@example.test', admin: true, roles: ['IT', 'RRHH', 'GERENCIA'] };
const guideBase = { ticket_referencia: 'REQ-1', estado: 'LISTO_PARA_INGRESO', operacion_id: 'OP', fecha_efectiva: '2026-10-15' };
const guideEquipmentTask = { codigo_catalogo: 'ON-011', estado: 'PENDIENTE', responsable_email: 'it@example.test', descripcion: 'Asignar equipo', obligatoria: true };
const guideAssigned = onboardingGuide({ movimiento: guideBase, tareas: [guideEquipmentTask], accesos: [], activos: [], equipo: { asignado: true, completo: true } }, guideUser);
const guideMissingId = onboardingGuide({ movimiento: guideBase, tareas: [guideEquipmentTask], accesos: [], activos: [], equipo: { asignado: true, completo: false, identificador_pendiente: true } }, guideUser);
const guideNotRequired = onboardingGuide({ movimiento: guideBase, tareas: [], accesos: [], activos: [], equipo: { asignado: false, completo: false } }, guideUser);
const guideComplete = onboardingGuide({ movimiento: { ...guideBase, estado: 'COMPLETADO' }, tareas: [], accesos: [], activos: [], equipo: {} }, guideUser);
const guideReady100 = onboardingGuide({ movimiento: guideBase, tareas: [], accesos: [], activos: [], equipo: { asignado: true, completo: true } }, guideUser);
const dashboardReady100 = dashboardNextStep({ estado: 'LISTO_PARA_INGRESO', progreso: 100 }, []);
if (guideAssigned.title !== 'Listo para ingreso' || guideAssigned.progress.some(step => step.label === 'Equipo' && !step.done) ||
    !guideMissingId.title.includes('identificador') || guideNotRequired.progress.some(step => step.label === 'Equipo') ||
    guideComplete.action || guideReady100.title !== 'Listo para ingreso' ||
    !guideReady100.message.includes('Sin acciones pendientes') || !dashboardReady100.text.includes('Sin acciones pendientes')) {
  throw new Error('Movement detail guide must use authoritative equipment state and omit unnecessary or false equipment actions');
}
const equipmentMovement = { movimiento_id: 'M-EQ', persona_id: 'P-EQ', tipo: 'ONBOARDING' };
const assetBase = { persona_id: 'P-EQ', movimiento_alta_id: 'M-EQ', tipo_activo: 'LAPTOP', estado: 'ASIGNADO', identificador: 'LT-001' };
if (context.webEquipoEstadoMovimientoV18_(equipmentMovement, []).asignado ||
    !context.webEquipoEstadoMovimientoV18_(equipmentMovement, [assetBase]).completo ||
    !context.webEquipoEstadoMovimientoV18_(equipmentMovement, [{ ...assetBase, identificador: '' }]).identificador_pendiente ||
    context.webEquipoEstadoMovimientoV18_(equipmentMovement, [{ ...assetBase, estado: 'DEVUELTO' }]).asignado ||
    context.webEquipoEstadoMovimientoV18_(equipmentMovement, [{ ...assetBase, movimiento_alta_id: 'M-OLD' }]).asignado) {
  throw new Error('Equipment status must match the movement and exclude returned or historical assets');
}
console.log('PASS dashboard/detail equipment next step, identifier state, terminal flow, and active asset scope');

const accessWorkflow = vm.runInNewContext(
  '(' + extractInlineFunction('accessWorkflowV18_') + ')'
);
const fiveSystems = Array.from({ length: 5 }, (_, index) => ({
  systemId: 'S-' + (index + 1),
  task: { estado: index < 3 ? 'COMPLETADA' : 'PENDIENTE', responsable_email: index < 3 ? 'rrhh@example.test' : 'rrhh@example.test' },
  access: index < 3 ? { estado: index === 0 ? 'HABILITADO' : 'REPORTADO' } : null
}));
const noAccesses = accessWorkflow(fiveSystems.map(item => ({ ...item, task: { ...item.task, estado: 'PENDIENTE' }, access: null })), {
  email: 'rrhh@example.test', canReceiveRole: true, canEnableRole: true, adminGlobal: false
});
if (noAccesses.receivedCount !== 0 || noAccesses.enabledCount !== 0 || noAccesses.receiveEligible.length !== 5) {
  throw new Error('0/5 access progress or mass receipt eligibility failed');
}
const rrhhAccess = accessWorkflow(fiveSystems, {
  email: 'rrhh@example.test', canReceiveRole: true, canEnableRole: false, adminGlobal: false
});
if (rrhhAccess.receivedCount !== 3 || rrhhAccess.receiveEligible.length !== 2 || rrhhAccess.enabledCount !== 1) {
  throw new Error('Access stage counts/eligibility failed for 3 of 5 received');
}
if (rrhhAccess.enableEligible.length !== 0) throw new Error('RRHH must not receive an enable CTA');
const itAccess = accessWorkflow(fiveSystems, {
  email: 'it@example.test', canReceiveRole: true, canEnableRole: true, adminGlobal: false
});
if (itAccess.receiveEligible.length !== 0 || itAccess.enableEligible.length !== 2) {
  throw new Error('IT responsibility/enable eligibility mismatch');
}
const ownerBoth = accessWorkflow(fiveSystems, {
  email: 'rrhh@example.test', canReceiveRole: true, canEnableRole: true, adminGlobal: false
});
if (ownerBoth.enableEligible.length !== 2 || ownerBoth.receiveEligible.length !== 2) {
  throw new Error('User with both roles should see eligible actions in each stage');
}
const globalAdmin = accessWorkflow(fiveSystems, {
  email: 'admin@example.test', canReceiveRole: true, canEnableRole: true, adminGlobal: true
});
if (globalAdmin.receiveEligible.length !== 2 || globalAdmin.enableEligible.length !== 2) {
  throw new Error('Global admin must be able to act across assigned tasks');
}
const noPermission = accessWorkflow(fiveSystems, {
  email: 'other@example.test', canReceiveRole: false, canEnableRole: false, adminGlobal: false
});
if (noPermission.receiveEligible.length || noPermission.enableEligible.length) {
  throw new Error('User without roles must not get eligible batch actions');
}
const allReceived = fiveSystems.map(item => ({ ...item, task: { ...item.task, estado: 'COMPLETADA' }, access: { estado: 'REPORTADO' } }));
const allDone = accessWorkflow(allReceived, { email: 'it@example.test', canReceiveRole: true, canEnableRole: true, adminGlobal: false });
if (allDone.receivedCount !== 5 || allDone.receivePending.length || allDone.enableEligible.length !== 5) {
  throw new Error('5/5 received must advance to enabling all 5 eligible accesses');
}
const allEnabled = accessWorkflow(allReceived.map(item => ({ ...item, access: { estado: 'HABILITADO' } })), {
  email: 'it@example.test', canReceiveRole: true, canEnableRole: true, adminGlobal: false
});
if (allEnabled.enabledCount !== 5 || allEnabled.enablePending.length) throw new Error('5/5 enabled progress failed');

const batchSelectionContext = vm.createContext({
  STATE: { detalle: { movimiento: { movimiento_id: 'M-ACCESS' } } },
  accessSelectionModeMovementId: '',
  selectedSystems: selector => selector === '.batch-receive' ? ['S-2'] : ['S-4']
});
const systemsForBatchButton = vm.runInContext(
  '(' + extractInlineFunction('systemsForBatchButton') + ')', batchSelectionContext
);
const massButton = { dataset: { eligibleSystems: 'S-1,S-2,S-3' } };
if (systemsForBatchButton(massButton, '.batch-receive').join(',') !== 'S-1,S-2,S-3') {
  throw new Error('Mass action must send all eligible systems without manual selection');
}
batchSelectionContext.accessSelectionModeMovementId = 'M-ACCESS';
if (systemsForBatchButton(massButton, '.batch-receive').join(',') !== 'S-2') {
  throw new Error('Individual mode must send only the selected eligible systems');
}

const localDetail = { movimiento: { movimiento_id: 'M-ACCESS', estado: 'ESPERANDO_CREDENCIALES' }, persona: { persona_id: 'P-ACCESS' },
  tareas: [{ tarea_id: 'T-1', sistema_id: 'S-1', estado: 'PENDIENTE', categoria: 'CREDENCIALES' }], accesos: [], resumen: {} };
const localState = { detalle: localDetail };
const applyReceipt = vm.runInNewContext('(' + extractInlineFunction('applyAccessReceiptDelta') + ')', {
  STATE: localState,
  ensureLocalAccess: systemId => {
    let access = localState.detalle.accesos.find(item => item.sistema_id === systemId);
    if (!access) { access = { sistema_id: systemId }; localState.detalle.accesos.push(access); }
    return access;
  }, Object
});
applyReceipt({ delta: {
  accesos: [{ sistema_id: 'S-1', estado: 'REPORTADO' }],
  tareas: [{ tarea_id: 'T-1', estado: 'COMPLETADA' }],
  resumen: { total: 1, resueltas: 1 },
  movimiento: { estado: 'PREPARACION' }, persona: null
} });
const afterReceipt = accessWorkflow([{ systemId: 'S-1', task: localState.detalle.tareas[0], access: localState.detalle.accesos[0] }], {
  email: 'it@example.test', canReceiveRole: true, canEnableRole: true, adminGlobal: false
});
if (afterReceipt.receivedCount !== 1 || afterReceipt.enableEligible.length !== 1 || localState.detalle.tareas[0].estado !== 'COMPLETADA') {
  throw new Error('Receipt delta must update local stages without another detail request');
}

const accessHtml = html.slice(html.indexOf('function renderOnboardingAccessMatrix('), html.indexOf('function selectedSystems(', html.indexOf('function renderOnboardingAccessMatrix(')));
if (!/Confirmar recepción de los ' \+ eligible\.length/.test(accessHtml) || !/Habilitar los ' \+ eligible\.length/.test(accessHtml) || !/data-eligible-systems/.test(accessHtml) ||
    !/Seleccionar individualmente/.test(accessHtml) || !/class="access-select"/.test(accessHtml)) {
  throw new Error('Access UI must default to all eligible systems and keep partial selection secondary');
}
const receiveHandlerStart = html.indexOf('async function batchReceive(');
const receiveHandlerEnd = html.indexOf('async function batchEnable(', receiveHandlerStart);
const enableHandlerEnd = html.indexOf('function renderOffboardingAccesses(', receiveHandlerEnd);
const accessBatchHandlers = html.slice(receiveHandlerStart, enableHandlerEnd);
for (const handler of [html.slice(receiveHandlerStart, receiveHandlerEnd), html.slice(receiveHandlerEnd, enableHandlerEnd)]) {
  if ((handler.match(/\bserver\s*\(/g) || []).length !== 1 || /apiWebDetalleMovimiento|apiDetalleOnboarding|refreshDashboard/.test(handler)) {
    throw new Error('Each access action must issue one batch RPC and apply local delta only');
  }
  if (!/accessBatchBusy/.test(handler) || !/data-eligible-systems/.test(html)) throw new Error('Access batch busy guard or mass-eligible payload missing');
}
if (!/accessSelectionModeMovementId === movement\.movimiento_id/.test(accessHtml) ||
    !/data-access-selection-toggle/.test(accessHtml) || !/aria-pressed/.test(accessHtml)) {
  throw new Error('Individual selection mode must be local and accessible');
}
const selectionToggleStart = html.indexOf('const accessSelectionToggle = target.closest');
const selectionToggleEnd = html.indexOf('const receive =', selectionToggleStart);
if (selectionToggleStart < 0 || selectionToggleEnd < 0 || /\bserver\s*\(/.test(html.slice(selectionToggleStart, selectionToggleEnd))) {
  throw new Error('Entering/exiting individual selection must not issue an RPC');
}
if (!/\['RRHH', 'IT', 'GERENCIA', 'ADMIN'\]/.test(accessHtml) || !/hasRole\('ADMIN', movement\.operacion_id\)/.test(accessHtml)) {
  throw new Error('Access UI role gates drifted from the batch authorization rules');
}
console.log('PASS access workflow stages, 0/5–5/5 progress, role gates, mass/partial selection, and single-RPC batches');

const validateEquipmentResponse = vm.runInNewContext(
  '(' + extractInlineFunction('validateEquipmentResponse') + ')'
);
const applyEquipmentDeltaToDetail = vm.runInNewContext(
  '(' + extractInlineFunction('applyEquipmentDeltaToDetail') + ')'
);
const taskChanged = { tarea_id: 'T-011', estado: 'COMPLETADA', observaciones: 'Equipo asignado' };
const newConditionalTasks = ['ON-013', 'ON-014', 'FIXTURE-COND-03', 'FIXTURE-COND-04'].map((code, index) => ({
  tarea_id: 'T-NEW-' + index, codigo_catalogo: code, estado: 'PENDIENTE'
}));
const initialDetail = {
  movimiento: { movimiento_id: 'M-EQ', estado: 'PREPARACION', estado_etiqueta: 'Preparación' },
  persona: { persona_id: 'P-EQ', nombre_completo: 'Fixture', estado_laboral: 'PREINGRESO' },
  resumen: { total: 5, pendientes_obligatorias: 4 },
  equipo: { asignado: false, completo: false, identificador_pendiente: false, ambigua: false },
  tareas: [{ tarea_id: 'T-011', estado: 'PENDIENTE' }, { tarea_id: 'T-BASE', estado: 'PENDIENTE' }],
  activos: []
};
const expectedDetail = {
  ...initialDetail,
  movimiento: { ...initialDetail.movimiento, estado: 'PREPARACION', estado_etiqueta: 'Preparación' },
  resumen: { total: 9, pendientes_obligatorias: 7 },
  equipo: { asignado: true, completo: true, identificador_pendiente: false, ambigua: false },
  tareas: [taskChanged, initialDetail.tareas[1], ...newConditionalTasks],
  activos: [{ asignacion_id: 'AS-EQ', tipo_activo: 'LAPTOP', estado: 'ASIGNADO' }]
};
const delta = {
  activo: expectedDetail.activos[0], tareas: [taskChanged, ...newConditionalTasks],
  resumen: expectedDetail.resumen,
  movimiento: expectedDetail.movimiento,
  equipo: expectedDetail.equipo,
  persona: null, recuperado: false
};
const endpointResponse = { ok: true, delta };
const acceptedDelta = validateEquipmentResponse(endpointResponse);
const resultingDetail = applyEquipmentDeltaToDetail(initialDetail, acceptedDelta);
if (JSON.stringify(resultingDetail) !== JSON.stringify(expectedDetail)) {
  throw new Error('Equipment delta application differs from full detail fixture');
}
if (newConditionalTasks.length <= 1 || resultingDetail.tareas.length !== 6) {
  throw new Error('Equipment fixture must append multiple conditional tasks');
}
if (validateEquipmentResponse({ ...endpointResponse, delta: { ...delta, recuperado: true } }).recuperado !== true) {
  throw new Error('Equipment response validator rejected recoverable asset delta');
}
const updatedExistingAsset = applyEquipmentDeltaToDetail(
  { ...initialDetail, activos: [expectedDetail.activos[0]] },
  { ...delta, recuperado: true }
);
if (updatedExistingAsset.activos.length !== 1) throw new Error('Recovered asset must not be duplicated in local state');
const personDelta = { ...delta, persona: { ...initialDetail.persona, estado_laboral: 'ACTIVO' } };
if (applyEquipmentDeltaToDetail(initialDetail, personDelta).persona.estado_laboral !== 'ACTIVO') {
  throw new Error('Optional person delta was not applied');
}
for (const invalid of [null, {}, { ok: true, resultado: {} }, { ok: true, delta: { ...delta, tareas: null } }]) {
  let rejected = false;
  try { validateEquipmentResponse(invalid); } catch (_) { rejected = true; }
  if (!rejected) throw new Error('Frontend accepted an invalid equipment response');
}
function assertSerializable(value, pathName) {
  if (typeof value === 'undefined') throw new Error('Undefined equipment response value at ' + pathName);
  if (value instanceof Date || typeof value === 'function' || value instanceof Map || value instanceof Set) {
    throw new Error('Non-serializable equipment response at ' + pathName);
  }
  if (!value || typeof value !== 'object') return;
  if (Object.getPrototypeOf(value) !== Object.prototype && !Array.isArray(value)) {
    throw new Error('Unexpected equipment response object at ' + pathName);
  }
  Object.keys(value).forEach(key => assertSerializable(value[key], pathName + '.' + key));
}
assertSerializable(endpointResponse, 'response');
if (/resultado:\s*\{\s*ok:\s*true,\s*activo:\s*activo/.test(onboardingBackend)) {
  throw new Error('Equipment response must not expose raw Date-bearing result objects');
}
if (!/const respuesta = onbEquipoRespuestaV18_\(delta\)/.test(onboardingBackend) ||
    !/medicion\.assetInserted = recuperado \? 0 : 1/.test(onboardingBackend) ||
    !/medicion\.assetReused = recuperado \? 1 : 0/.test(onboardingBackend)) {
  throw new Error('Equipment endpoint contract or normal/recovered PERF counters are missing');
}
console.log('PASS equipment response contract, serializability, recovery, and delta/detail equivalence');

const returnWithoutPerf = { marker: 'callback-return' };
if (context.perfV18Ejecutar_('equipment-contract-test', () => returnWithoutPerf) !== returnWithoutPerf) {
  throw new Error('PERF wrapper changed callback return with diagnostics disabled');
}
context.PERF_DIAGNOSTICO_V18_HABILITACION_LEIDA_ = true;
context.PERF_DIAGNOSTICO_V18_HABILITADO_ = true;
const returnWithPerf = { marker: 'callback-return-perf' };
if (context.perfV18Ejecutar_('equipment-contract-test', () => returnWithPerf) !== returnWithPerf) {
  throw new Error('PERF wrapper changed callback return with diagnostics enabled');
}
context.PERF_DIAGNOSTICO_V18_HABILITADO_ = false;
console.log('PASS PERF wrapper preserves callback return in both modes');

function runTaskPerfCase(label, callback) {
  const before = perfLogLines.length;
  try {
    context.perfV18Ejecutar_('apiWebCambiarEstadoTarea', callback);
  } catch (_) {
    // Conflict fixtures intentionally throw; perf should still emit one summary.
  }
  const emitted = perfLogLines.slice(before).filter(line => line.startsWith('PERF_V18 '));
  if (emitted.length !== 1) throw new Error(label + ': expected exactly one PERF_V18 record');
  return JSON.parse(emitted[0].slice('PERF_V18 '.length));
}

context.PERF_DIAGNOSTICO_V18_ACTUAL_ = null;
context.PERF_DIAGNOSTICO_V18_HABILITACION_LEIDA_ = true;
context.PERF_DIAGNOSTICO_V18_HABILITADO_ = true;
const successTaskPerf = runTaskPerfCase('success transition', () => {
  context.perfV18RegistrarTransicionTarea_({
    taskCode: 'ON-020', expectedState: 'PENDIENTE', actualStateBefore: 'PENDIENTE',
    requestedState: 'COMPLETADA', finalState: 'COMPLETADA', requestSeq: 7
  });
  return true;
});
if (!successTaskPerf.taskTransition || successTaskPerf.taskTransition.taskCode !== 'ON-020' ||
    successTaskPerf.taskTransition.expectedState !== 'PENDIENTE' ||
    successTaskPerf.taskTransition.actualStateBefore !== 'PENDIENTE' ||
    successTaskPerf.taskTransition.requestedState !== 'COMPLETADA' ||
    successTaskPerf.taskTransition.finalState !== 'COMPLETADA' || successTaskPerf.taskTransition.requestSeq !== 7) {
  throw new Error('Successful task PERF transition is incomplete or inconsistent');
}

function conflictTaskPerf(expectedState, actualState, requestedState, normalizationDifference) {
  return runTaskPerfCase('task conflict', () => {
    context.perfV18RegistrarConflictoTarea_({
      taskCode: 'ON-020', expectedState, actualState, requestedState,
      requestSeq: 8, normalizationDifference: !!normalizationDifference
    });
    throw new Error('fixture conflict');
  }).taskConflict;
}
const repeatedTaskPerf = conflictTaskPerf('PENDIENTE', 'COMPLETADA', 'COMPLETADA');
if (!repeatedTaskPerf || repeatedTaskPerf.expectedState !== 'PENDIENTE' ||
    repeatedTaskPerf.actualState !== 'COMPLETADA' || repeatedTaskPerf.requestedState !== 'COMPLETADA' ||
    !repeatedTaskPerf.targetChanged || !repeatedTaskPerf.alreadyAtRequestedState) {
  throw new Error('Already-applied task conflict diagnostics are incorrect');
}
const enProcesoConflictPerf = conflictTaskPerf('EN_PROCESO', 'PENDIENTE', 'COMPLETADA');
if (enProcesoConflictPerf.expectedState !== 'EN_PROCESO' || enProcesoConflictPerf.actualState !== 'PENDIENTE' ||
    enProcesoConflictPerf.requestedState !== 'COMPLETADA' || enProcesoConflictPerf.alreadyAtRequestedState) {
  throw new Error('Stale EN_PROCESO task conflict diagnostics are incorrect');
}
const startedConflictPerf = conflictTaskPerf('PENDIENTE', 'EN_PROCESO', 'COMPLETADA');
if (startedConflictPerf.expectedState !== 'PENDIENTE' || startedConflictPerf.actualState !== 'EN_PROCESO' ||
    startedConflictPerf.requestedState !== 'COMPLETADA' || startedConflictPerf.alreadyAtRequestedState) {
  throw new Error('Stale PENDIENTE task conflict diagnostics are incorrect');
}
const normalizationConflictPerf = conflictTaskPerf('PENDIENTE', 'PENDIENTE ', 'COMPLETADA', true);
if (!normalizationConflictPerf.normalizationDifference) {
  throw new Error('Task conflict diagnostics omitted normalization differences');
}

context.PERF_DIAGNOSTICO_V18_HABILITADO_ = false;
const silentBefore = perfLogLines.length;
context.perfV18RegistrarTransicionTarea_({ taskCode: 'ON-020', expectedState: 'PENDIENTE' });
context.perfV18RegistrarConflictoTarea_({ taskCode: 'ON-020', expectedState: 'PENDIENTE' });
context.perfV18Ejecutar_('apiWebCambiarEstadoTarea', () => true);
if (perfLogLines.length !== silentBefore) throw new Error('Disabled task diagnostics emitted extra logs');
console.log('PASS task PERF transition/conflict values, duplicate signal, normalization signal, and silent disabled mode');
if (mailApiCalls !== 0) throw new Error('A test attempted to call the MailApp transport');
console.log('PASS zero MailApp calls in automated suites');
