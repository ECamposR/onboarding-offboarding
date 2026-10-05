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
if (!/button\.disabled/.test(equipmentHandler) || !/STATE\.detalle\s*=\s*\{/.test(equipmentHandler)) {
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
