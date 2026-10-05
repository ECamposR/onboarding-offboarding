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
  'PruebasCreacionV18.js'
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
  'pruebaCreacionOnboardingV18Pura'
];
for (const suite of suites) {
  if (typeof context[suite] !== 'function') throw new Error('Missing suite: ' + suite);
  context[suite]();
  console.log('PASS ' + suite);
}
