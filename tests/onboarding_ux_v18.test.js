const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '../onboarding-offboarding/Index.html'), 'utf8');
const inlineScript = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(inlineScript, 'Index.html must contain its application script');
new vm.Script(inlineScript[1], { filename: 'Index.html inline script' });

function extractFunction(name) {
  const start = html.indexOf('function ' + name + '(');
  assert.notEqual(start, -1, 'Missing ' + name);
  const open = html.indexOf('{', start);
  let depth = 0, quote = '', escaped = false, lineComment = false, blockComment = false;
  for (let i = open; i < html.length; i++) {
    const ch = html[i], next = html[i + 1];
    if (lineComment) { if (ch === '\n') lineComment = false; continue; }
    if (blockComment) { if (ch === '*' && next === '/') { blockComment = false; i++; } continue; }
    if (quote) {
      if (escaped) { escaped = false; continue; }
      if (ch === '\\') { escaped = true; continue; }
      if (ch === quote) quote = '';
      continue;
    }
    if (ch === '/' && next === '/') { lineComment = true; i++; continue; }
    if (ch === '/' && next === '*') { blockComment = true; i++; continue; }
    if (ch === "'" || ch === '"' || ch === String.fromCharCode(96)) { quote = ch; continue; }
    if (ch === '{') depth++;
    if (ch === '}' && --depth === 0) return html.slice(start, i + 1);
  }
  throw new Error('Unclosed function ' + name);
}

const context = vm.createContext({
  STATE: { taskMutationPending: null, detalle: { movimiento: { codigo: 'ONB-2026-0001', operacion_id: 'OP1' } } },
  currentUserEmail() { return 'rrhh@example.test'; },
  isAdmin() { return false; },
  hasRole(role) { return role === 'RRHH'; },
  esc(value) { return String(value == null ? '' : value); },
  statusBadge(state) { return '[' + state + ']'; },
  formatDate(value) { return value; }
});
const names = [
  'isResolved', 'structuredTaskType', 'structuredTaskMessage', 'onboardingGuideV18_',
  'onboardingTaskActionsV18_', 'onboardingTaskGuideV18_', 'taskMutationButtonStateV18_',
  'taskButton', 'renderGenericTaskActions', 'renderTask'
];
vm.runInContext(names.map(extractFunction).join('\n') +
  '\nglobalThis.ux = { isResolved, structuredTaskType, structuredTaskMessage, onboardingGuideV18_, onboardingTaskActionsV18_, taskMutationButtonStateV18_, renderTask };', context);
const ux = context.ux;
const user = (email, roles, admin) => ({ email, roles: roles || [], admin: admin === true });
const task = (code, state, extra) => Object.assign({
  tarea_id: code, codigo_catalogo: code, descripcion: code, estado: state,
  responsable_email: 'rrhh@example.test', responsable_rol: 'RRHH',
  categoria: code.startsWith('ON-00') || code.startsWith('ON-005') ? 'CREDENCIALES' : 'OPERATIVA'
}, extra || {});
const base = () => ({
  movimiento: { codigo: 'ONB-2026-0001', operacion_id: 'OP1', estado: 'EN_PROCESO' },
  persona: {}, tareas: [], accesos: [], activos: [], resumen: {}
});

{
  const d = base();
  d.tareas = [task('ON-003', 'PENDIENTE'), task('ON-004', 'PENDIENTE')];
  const guide = ux.onboardingGuideV18_(d, user('rrhh@example.test'));
  assert.equal(guide.action, 'Registrar ticket');
  assert.equal(guide.destination, 'summary');
  assert.equal(guide.focus, 'ticketReference');
}
{
  const d = base();
  d.movimiento.ticket_referencia = 'REQ-1';
  d.tareas = [
    task('ON-003', 'COMPLETADA'), task('ON-004', 'COMPLETADA'),
    task('ON-005-CORREO', 'PENDIENTE', { sistema_id: 'CORREO' }),
    task('ON-005-PROKEY', 'PENDIENTE', { sistema_id: 'PROKEY' })
  ];
  const guide = ux.onboardingGuideV18_(d, user('rrhh@example.test', ['RRHH']));
  assert.equal(guide.action, 'Gestionar accesos');
  assert.equal(guide.message, '0 de 2 recibidos.');
  assert.equal(guide.destination, 'resources');
  d.tareas[2].estado = 'COMPLETADA';
  d.accesos = [{ sistema_id: 'CORREO', estado: 'REPORTADO' }];
  assert.match(ux.onboardingGuideV18_(d, user('rrhh@example.test', ['RRHH'])).message, /1 de 2/);
  assert.match(ux.onboardingGuideV18_(d, user('it@example.test', ['IT'])).title, /^En espera de RR/);
}
{
  const d = base();
  d.movimiento.ticket_referencia = 'REQ-1';
  d.tareas = [
    task('ON-003', 'COMPLETADA'), task('ON-004', 'COMPLETADA'),
    task('ON-005-CORREO', 'COMPLETADA', { sistema_id: 'CORREO' }),
    task('ON-005-PROKEY', 'COMPLETADA', { sistema_id: 'PROKEY' })
  ];
  d.accesos = [{ sistema_id: 'CORREO', estado: 'REPORTADO' }, { sistema_id: 'PROKEY', estado: 'HABILITADO' }];
  const guide = ux.onboardingGuideV18_(d, user('it@example.test', ['IT']));
  assert.equal(guide.title, 'Habilitar los accesos recibidos');
  assert.equal(guide.message, '1 de 2 habilitados.');
}
{
  const d = base();
  d.movimiento.ticket_referencia = 'REQ-1';
  d.tareas = [
    task('ON-003', 'COMPLETADA'), task('ON-004', 'COMPLETADA'),
    task('ON-005-CORREO', 'COMPLETADA', { sistema_id: 'CORREO' }),
    task('ON-005-PROKEY', 'COMPLETADA', { sistema_id: 'PROKEY' }),
    task('ON-011', 'COMPLETADA', { responsable_email: 'it@example.test', responsable_rol: 'ASIGNAR_EQUIPO' }),
    task('ON-010', 'PENDIENTE', { responsable_email: 'rrhh@example.test', responsable_rol: 'RRHH', categoria: 'OPERATIVA' })
  ];
  d.activos = [{ estado: 'ASIGNADO', tipo_activo: 'LAPTOP' }];
  d.accesos = [{ sistema_id: 'CORREO', estado: 'HABILITADO' }, { sistema_id: 'PROKEY', estado: 'HABILITADO' }];
  const guide = ux.onboardingGuideV18_(d, user('rrhh@example.test'));
  assert.equal(guide.action, 'Ver tareas');
  assert.equal(guide.destination, 'tasks');
}
{
  const d = base();
  d.tareas = [task('ON-003', 'PENDIENTE', { responsable_email: 'otra@example.test', responsable_rol: 'RRHH' })];
  assert.match(ux.onboardingGuideV18_(d, user('yo@example.test')).title, /^En espera de RR/);
  d.movimiento.estado = 'COMPLETADO';
  assert.equal(ux.onboardingGuideV18_(d, user('yo@example.test')).title, 'Onboarding completado');
}

assert.equal(JSON.stringify(ux.onboardingTaskActionsV18_({ estado: 'PENDIENTE' }).map(x => x.state)), JSON.stringify(['EN_PROCESO', 'BLOQUEADA', 'NO_APLICA']));
assert.equal(JSON.stringify(ux.onboardingTaskActionsV18_({ estado: 'EN_PROCESO' }).map(x => x.state)), JSON.stringify(['BLOQUEADA', 'NO_APLICA']));
assert.equal(JSON.stringify(ux.onboardingTaskActionsV18_({ estado: 'BLOQUEADA' }).map(x => x.state)), JSON.stringify(['NO_APLICA']));
assert.equal(JSON.stringify(ux.onboardingTaskActionsV18_({ estado: 'COMPLETADA' }).map(x => x.state)), JSON.stringify(['PENDIENTE']));
const autoTaskHtml = ux.renderTask(task('ON-005-CORREO', 'PENDIENTE', { sistema_id: 'CORREO' }));
assert.match(autoTaskHtml, /Ir a Accesos/);
assert.doesNotMatch(autoTaskHtml, /data-task-state="COMPLETADA"/);
const manualTaskHtml = ux.renderTask(task('ON-010', 'PENDIENTE', { categoria: 'OPERATIVA' }));
assert.match(manualTaskHtml, /data-task-state="COMPLETADA"/);
assert.match(manualTaskHtml, /Más ▾/);
context.STATE.taskMutationPending = { taskId: 'ON-010', requestedState: 'COMPLETADA' };
const busyTaskHtml = ux.renderTask(task('ON-010', 'PENDIENTE', { categoria: 'OPERATIVA' }));
assert.match(busyTaskHtml, /disabled aria-disabled="true"/);
assert.match(busyTaskHtml, /Guardando…/);
assert.match(busyTaskHtml, /aria-disabled="true" tabindex="-1"/);
assert.equal(ux.taskMutationButtonStateV18_(context.STATE, 'ON-020', 'COMPLETADA').disabled, true);
context.STATE.taskMutationPending = null;
assert.match(html, /data-workflow-go=/);
assert.match(html, /aria-expanded="false"/);
const ticketHandler = html.match(/async function saveTicket[\s\S]*?\n  }\n/)[0];
assert.match(ticketHandler, /renderDetail\(\);/);
assert.doesNotMatch(ticketHandler, /apiWebDetalleMovimiento|apiDetalleOnboarding|refreshDashboard/);
assert.match(html, /function batchReceive[\s\S]*?renderDetail\(\);/);
const workflowHandler = html.match(/const workflowGo = target\.closest[\s\S]*?if \(\s*open\s*\)/)[0];
assert.doesNotMatch(workflowHandler, /server\(/);
console.log('Onboarding UX V1.8 pure tests passed.');
