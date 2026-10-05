const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '../onboarding-offboarding');
const context = vm.createContext({
  console,
  Session: { getScriptTimeZone: () => 'UTC' },
  Utilities: {
    getUuid: () => 'test-uuid',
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
  'BackendDB.js',
  'BackendDBV18.js',
  'BackendAuth.js',
  'BackendMovimientos.js',
  'BackendTareas.js',
  'BackendOnboarding.js',
  'BackendOffboarding.js',
  'WebDataV18.js',
  'WebDetalleV18.js',
  'WebBatchV173.js',
  'WebApp.js',
  'PerfDiagnosticoV18.js',
  'PruebasDBV18.js',
  'PruebasWebV18.js',
  'PruebasTareasV18.js',
  'PruebasBatchV18.js',
  'PruebasTicketV18.js',
  'PruebasCreacionV18.js',
  'PruebasEquipoV18.js'
];

for (const file of files) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  new vm.Script(source, { filename: file }).runInContext(context);
}

const suites = [
  'pruebaContextoDBV18Puro',
  'pruebaDashboardBootstrapV18Pura',
  'pruebaDetalleMovimientoV18Pura',
  'pruebaCambioTareaV18Pura',
  'pruebaBatchAccesosV18Pura',
  'pruebaRegistroTicketV18Pura',
  'pruebaCreacionOnboardingV18Pura',
  'pruebaRegistroEquipoV18Pura'
];
for (const suite of suites) {
  if (typeof context[suite] !== 'function') throw new Error('Missing suite: ' + suite);
  context[suite]();
  console.log('PASS ' + suite);
}

const html = fs.readFileSync(path.join(root, 'Index.html'), 'utf8');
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
new vm.Script(html.match(/<script>([\s\S]*?)<\/script>/)[1], { filename: 'Index.html inline script' });
console.log('PASS equipment frontend one-RPC delta and backend no-detail contract');
console.log('PASS Index.html inline script syntax');

function extractInlineFunction(name) {
  const functionStart = html.indexOf('function ' + name + '(');
  if (functionStart < 0) throw new Error('Missing inline function: ' + name);
  const bodyStart = html.indexOf('{', functionStart);
  let depth = 0;
  for (let i = bodyStart; i < html.length; i++) {
    if (html[i] === '{') depth++;
    if (html[i] === '}' && --depth === 0) return html.slice(functionStart, i + 1);
  }
  throw new Error('Unclosed inline function: ' + name);
}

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
  tareas: [{ tarea_id: 'T-011', estado: 'PENDIENTE' }, { tarea_id: 'T-BASE', estado: 'PENDIENTE' }],
  activos: []
};
const expectedDetail = {
  ...initialDetail,
  movimiento: { ...initialDetail.movimiento, estado: 'PREPARACION', estado_etiqueta: 'Preparación' },
  resumen: { total: 9, pendientes_obligatorias: 7 },
  tareas: [taskChanged, initialDetail.tareas[1], ...newConditionalTasks],
  activos: [{ asignacion_id: 'AS-EQ', tipo_activo: 'LAPTOP', estado: 'ASIGNADO' }]
};
const delta = {
  activo: expectedDetail.activos[0], tareas: [taskChanged, ...newConditionalTasks],
  resumen: expectedDetail.resumen,
  movimiento: expectedDetail.movimiento,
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
