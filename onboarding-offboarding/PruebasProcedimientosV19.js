function pruebaProcedimientosV19Pura() {
  const assert = (condition, message) => {
    if (!condition) throw new Error('Pruebas procedimientos V1.9: ' + message);
  };
  const profiles = [
    { perfil_proceso_id: 'PP-SV-SS', codigo: 'PP-SV-SS', nombre: 'San Salvador', activo: true },
    { perfil_proceso_id: 'PP-SV-SA-SM', codigo: 'PP-SV-SA-SM', nombre: 'Santa Ana / San Miguel', activo: true },
    { perfil_proceso_id: 'PP-MX', codigo: 'PP-MX', nombre: 'México', activo: true }
  ];
  const operations = [
    { operacion_id: 'SV-SS', perfil_proceso_id: 'PP-SV-SS' },
    { operacion_id: 'SV-SA', perfil_proceso_id: 'PP-SV-SA-SM' },
    { operacion_id: 'SV-SM', perfil_proceso_id: 'PP-SV-SA-SM' },
    { operacion_id: 'MX-AGS', perfil_proceso_id: 'PP-MX' },
    { operacion_id: 'MX-GPE', perfil_proceso_id: 'PP-MX' },
    { operacion_id: 'MX-01', perfil_proceso_id: 'PP-MX' },
    { operacion_id: 'MX-02', perfil_proceso_id: 'PP-MX' }
  ];
  const adjustments = [
    { ajuste_id: 'AJ-GEN-1', alcance_tipo: 'GENERAL', alcance_id: '', tipo_movimiento: 'ONBOARDING', accion: 'MODIFICAR', codigo_tarea: 'ON-001', atributos_json: '{"obligatoria":false}', activo: true },
    { ajuste_id: 'AJ-PROF-1', alcance_tipo: 'PERFIL', alcance_id: 'PP-SV-SS', tipo_movimiento: 'ONBOARDING', accion: 'MODIFICAR', codigo_tarea: 'ON-001', atributos_json: '{"desfase_dias":-3}', activo: true },
    { ajuste_id: 'AJ-OP-1', alcance_tipo: 'OPERACION', alcance_id: 'SV-SS', tipo_movimiento: 'ONBOARDING', accion: 'MODIFICAR', codigo_tarea: 'ON-001', atributos_json: '{"descripcion":"Ajuste exclusivo de San Salvador"}', activo: true },
    { ajuste_id: 'AJ-PROF-EX', alcance_tipo: 'PERFIL', alcance_id: 'PP-SV-SS', tipo_movimiento: 'ONBOARDING', accion: 'EXCLUIR', codigo_tarea: 'ON-002', atributos_json: '', activo: true },
    { ajuste_id: 'AJ-GEN-ADD', alcance_tipo: 'GENERAL', alcance_id: '', tipo_movimiento: 'ONBOARDING', accion: 'AGREGAR', codigo_tarea: 'ON-003', atributos_json: JSON.stringify({ descripcion: 'Tarea añadida', categoria: 'GENERAL', regla_responsable: 'IT', momento: 'PREINGRESO', obligatoria: true, critica_preingreso: false, desfase_dias: 0, dependencia_codigo: 'ON-001', sistema_id: '', condicion: 'SIEMPRE' }), activo: true },
    { ajuste_id: 'AJ-INACTIVO', alcance_tipo: 'OPERACION', alcance_id: 'SV-SS', tipo_movimiento: 'ONBOARDING', accion: 'EXCLUIR', codigo_tarea: 'ON-004', atributos_json: '', activo: false }
  ];
  const milestones = [{
    regla_hito_id: 'H-1', alcance_tipo: 'GENERAL', alcance_id: '', tipo_movimiento: 'OFFBOARDING',
    hito_codigo: 'SOLICITAR_BAJA_FRANQUICIANTE', condicion_codigo: 'RESPALDOS_COMPLETOS',
    rol_aprobador: 'GERENCIA', aprobacion_requerida: true, orden: 1, activo: true
  }];
  const base = [
    { plantilla_id: 'TPL-1', codigo: 'ON-001', tipo_movimiento: 'ONBOARDING', activa: true, descripcion: 'Original', categoria: 'GENERAL', pais: 'TODOS', operacion_id: 'TODOS', departamento_id: 'TODOS', puesto_id: 'TODOS', perfil: 'TODOS', regla_responsable: 'IT', momento: 'PREINGRESO', obligatoria: true, critica_preingreso: true, desfase_dias: -5, dependencia_codigo: '', sistema_id: '', condicion: 'SIEMPRE' },
    { plantilla_id: 'TPL-2', codigo: 'ON-002', tipo_movimiento: 'ONBOARDING', activa: true, descripcion: 'Excluible', categoria: 'GENERAL', pais: 'TODOS', operacion_id: 'TODOS', departamento_id: 'TODOS', puesto_id: 'TODOS', perfil: 'TODOS', regla_responsable: 'RRHH', momento: 'PREINGRESO', obligatoria: true, critica_preingreso: false, desfase_dias: 0, dependencia_codigo: '', sistema_id: '', condicion: 'SIEMPRE' }
  ];
  const input = {
    datos: { operacion_id: 'SV-SS', tipo: 'ONBOARDING', pais: 'SV', departamento_id: 'VENTAS', puesto_id: 'VENDEDOR', perfil: 'NO_TECNICO', condiciones: {} },
    operaciones: operations, perfiles: profiles, ajustes: adjustments, hitos: milestones,
    reglas_responsables: [{ operacion_id: 'SV-SS', accion: 'ASIGNAR_IT', rol_responsable: 'IT', seleccion_manual: false }],
    plantillas: base
  };
  const result = procedimientosV19EvaluarPlantillas_(input);
  const byCode = Object.fromEntries(result.plantillas.map(row => [row.codigo, row]));
  assert(result.perfil_proceso_id === 'PP-SV-SS', 'resuelve el perfil editable de la operación');
  assert(Object.keys(byCode).sort().join(',') === 'ON-001,ON-003', 'excluye ON-002 y añade la nueva tarea');
  assert(byCode['ON-001'].descripcion === 'Ajuste exclusivo de San Salvador', 'la operación reemplaza solo el atributo indicado');
  assert(byCode['ON-001'].obligatoria === false && byCode['ON-001'].desfase_dias === -3 && byCode['ON-001'].critica_preingreso === true,
    'hereda atributos de general y perfil, preservando los restantes');
  assert(byCode['ON-003'].plantilla_id === 'PROC:AJ-GEN-ADD' && byCode['ON-003'].dependencia_codigo === 'ON-001', 'la tarea agregada tiene identidad estable y dependencia validada');
  assert(result.snapshot.tareas.length === 2 && result.snapshot.ajustes_aplicados.length === 5, 'crea snapshot declarativo con reglas efectivas');
  assert(!JSON.stringify(result.snapshot).includes('@') && !JSON.stringify(result.snapshot).includes('persona'), 'snapshot omite información personal');

  const otherOperation = procedimientosV19EvaluarPlantillas_(Object.assign({}, input, { datos: Object.assign({}, input.datos, { operacion_id: 'SV-SA' }) }));
  const otherTask = otherOperation.plantillas.find(row => row.codigo === 'ON-001');
  assert(otherTask.descripcion === 'Original' && otherTask.obligatoria === false && otherTask.desfase_dias === -5,
    'una operación del perfil hermano solo hereda el ajuste general');
  const mexico = procedimientosV19EvaluarPlantillas_(Object.assign({}, input, { datos: Object.assign({}, input.datos, { operacion_id: 'MX-GPE' }) }));
  assert(mexico.perfil_proceso_id === 'PP-MX' && mexico.plantillas.some(row => row.codigo === 'ON-002'), 'las cuatro operaciones mexicanas comparten su perfil sin alterar base');

  const offboarding = procedimientosV19EvaluarPlantillas_(Object.assign({}, input, {
    datos: Object.assign({}, input.datos, { tipo: 'OFFBOARDING' }),
    plantillas: [{ plantilla_id: 'OFF-1', codigo: 'OFF-001', tipo_movimiento: 'OFFBOARDING', activa: true, descripcion: 'Baja', categoria: 'SEGURIDAD', pais: 'TODOS', operacion_id: 'TODOS', departamento_id: 'TODOS', puesto_id: 'TODOS', perfil: 'TODOS', regla_responsable: 'IT', momento: 'SALIDA', obligatoria: true, critica_preingreso: false, desfase_dias: 0, dependencia_codigo: '', sistema_id: '', condicion: 'SIEMPRE' }],
    ajustes: [], hitos: milestones
  }));
  assert(offboarding.hitos.length === 1 && offboarding.hitos[0].condicion_codigo === 'RESPALDOS_COMPLETOS', 'evalúa reglas de hito declarativas y reconoce el requisito previo de respaldos');

  const expectError = (mutate, text) => {
    const candidate = JSON.parse(JSON.stringify(input));
    mutate(candidate);
    let error = '';
    try { procedimientosV19EvaluarPlantillas_(candidate); } catch (e) { error = e.message || ''; }
    assert(error.includes(text), 'rechaza configuración inválida: ' + text + ' (recibido ' + error + ')');
  };
  expectError(candidate => { candidate.ajustes.push(Object.assign({}, candidate.ajustes[0], { ajuste_id: 'AJ-DUP', atributos_json: '{"obligatoria":true}' })); }, 'más de un ajuste');
  expectError(candidate => { candidate.ajustes[0].atributos_json = '{"codigo":"malicioso"}'; }, 'atributo no permitido');
  expectError(candidate => { candidate.ajustes[0].atributos_json = 'function(){return true}'; }, 'JSON válido');
  expectError(candidate => { candidate.operaciones[0].perfil_proceso_id = 'NO-EXISTE'; }, 'perfil inexistente');
  expectError(candidate => { candidate.datos.operacion_id = 'NO-EXISTE'; }, 'No se encontró la operación');
  expectError(candidate => { candidate.ajustes.find(row => row.ajuste_id === 'AJ-GEN-ADD').atributos_json = '{"descripcion":"Nueva","categoria":"X","regla_responsable":"IT","momento":"PREINGRESO","obligatoria":true,"desfase_dias":0,"dependencia_codigo":"NO-EXISTE"}'; }, 'Dependencia inexistente');

  assert(instaladorPerfilInicialPorOperacionV19_()['SV-SS'] === 'PP-SV-SS' &&
    instaladorPerfilInicialPorOperacionV19_()['SV-SA'] === instaladorPerfilInicialPorOperacionV19_()['SV-SM'] &&
    ['MX-AGS', 'MX-GPE', 'MX-01', 'MX-02'].every(id => instaladorPerfilInicialPorOperacionV19_()[id] === 'PP-MX'),
  'asigna los tres perfiles iniciales a las siete operaciones acordadas');
  assert(PROCEDIMIENTOS_V19_HITOS_.includes('CIERRE_DEFINITIVO') &&
    PROCEDIMIENTOS_V19_CONDICIONES_HITO_.includes('CONTINUIDAD_LIBERADA'), 'el catálogo de hitos incluye cierre final y seguimiento de continuidad');
  assert(procedimientosV19FlagActivo_({ tables: { Configuracion: [{ clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'NO' }] } }) === false &&
    procedimientosV19FlagActivo_({ tables: { Configuracion: [{ clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'SI' }] } }) === true,
  'el flag NO conserva el generador actual y SI activa evaluación para nuevos movimientos');
  let flagInvalido = '';
  try { procedimientosV19FlagActivo_({ tables: { Configuracion: [{ clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'TRUE' }] } }); } catch (error) { flagInvalido = error.message; }
  assert(flagInvalido.includes('debe ser SI o NO'), 'valor de flag desconocido aborta en vez de activar o degradar silenciosamente');
  return { ok: true, perfiles: profiles.length, herencia: true, soloLectura: true };
}
