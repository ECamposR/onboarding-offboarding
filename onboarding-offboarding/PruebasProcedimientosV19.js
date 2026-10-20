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
    reglas_responsables: [{ operacion_id: 'SV-SS', accion: 'ASIGNAR_EQUIPO', rol_responsable: 'IT', seleccion_manual: false }],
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

  const currentAssignments = {
    'SV-SS': ['RRHH', 'RRHH', 'IT', 'RRHH', 'RRHH', 'GERENCIA'],
    'SV-SA': ['GERENCIA', 'GERENCIA', 'GERENCIA', 'GERENCIA', 'GERENCIA', 'GERENCIA'],
    'SV-SM': ['GERENCIA', 'GERENCIA', 'GERENCIA', 'GERENCIA', 'GERENCIA', 'GERENCIA'],
    'MX-AGS': ['RRHH', 'RRHH', 'GERENCIA', 'GERENCIA', 'GERENCIA', 'GERENCIA'],
    'MX-GPE': ['RRHH', 'RRHH', 'GERENCIA', 'GERENCIA', 'GERENCIA', 'GERENCIA'],
    'MX-01': ['RRHH', 'RRHH', 'GERENCIA', 'VARIABLE', 'VARIABLE', 'GERENCIA'],
    'MX-02': ['RRHH', 'RRHH', 'GERENCIA', 'VARIABLE', 'VARIABLE', 'GERENCIA']
  };
  const legacyResponsibilities = operations.flatMap(operation => PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_.map((action, index) => ({
    operacion_id: operation.operacion_id, accion: action,
    rol_responsable: currentAssignments[operation.operacion_id][index],
    seleccion_manual: currentAssignments[operation.operacion_id][index] === 'VARIABLE'
  })));
  const responsibilityInput = { operaciones: operations, perfiles: profiles, reglas_responsables: legacyResponsibilities };
  const auditBeforeNormalization = JSON.stringify(legacyResponsibilities);
  assert(procedimientosV19ValidarResponsabilidades_(legacyResponsibilities, operations, profiles).legacy === 42,
    'valida las 42 reglas actuales como filas legacy sin reescribirlas');
  [false, '', null].forEach(activeValue => {
    const legacyWithNewColumnValue = legacyResponsibilities.map(row => Object.assign({}, row, { activo: activeValue }));
    assert(procedimientosV19ValidarResponsabilidades_(legacyWithNewColumnValue, operations, profiles).legacy === 42,
      'la fila legacy sigue válida aunque activo sea ' + String(activeValue));
    const result = procedimientosV19ResolverResponsable_(Object.assign({}, responsibilityInput,
      { reglas_responsables: legacyWithNewColumnValue }), 'SV-SS', 'SOLICITAR_CREDENCIALES');
    assert(result.rol === 'RRHH', 'activo no desactiva una responsabilidad legacy (' + String(activeValue) + ')');
  });
  operations.forEach(operation => PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_.forEach((action, index) => {
    const effective = procedimientosV19ResolverResponsable_(responsibilityInput, operation.operacion_id, action);
    assert(effective.rol === currentAssignments[operation.operacion_id][index], 'conserva la responsabilidad de ' + operation.operacion_id + ' / ' + action);
    assert(effective.seleccion_manual === (effective.rol === 'VARIABLE') && effective.origen === 'LEGACY_OPERACION', 'conserva selección manual y origen legacy');
  }));
  const normalization = procedimientosV19PlanificarNormalizacionResponsables_(responsibilityInput);
  assert(normalization.cantidad_propuesta === 24 && normalization.aplicable_sin_conflictos,
    'propone compartir reglas homogéneas por perfil y conserva las dos acciones mexicanas sin consenso como reglas explícitas por operación');
  assert(JSON.stringify(legacyResponsibilities) === auditBeforeNormalization, 'el dry-run no muta ni convierte las 42 filas originales');
  const normalizedInput = Object.assign({}, responsibilityInput, { reglas_responsables: legacyResponsibilities.concat(normalization.filas_propuestas) });
  assert(procedimientosV19PlanificarNormalizacionResponsables_(normalizedInput).cantidad_propuesta === 0,
    'la propuesta es idempotente cuando sus filas ya existen');
  const equivalence = procedimientosV19ComprobarEquivalenciaNormalizacion_(responsibilityInput, normalization.filas_propuestas);
  assert(equivalence.errores.length === 0 && equivalence.responsabilidades_comprobadas === 42,
    'verifica la equivalencia completa de las 42 responsabilidades antes de escribir');

  const explicitRules = [
    { operacion_id: '', accion: 'SOLICITAR_CREDENCIALES', rol_responsable: 'RRHH', seleccion_manual: false, alcance_tipo: 'GENERAL', alcance_id: '', activo: true },
    { operacion_id: '', accion: 'SOLICITAR_CREDENCIALES', rol_responsable: 'GERENCIA', seleccion_manual: false, alcance_tipo: 'PERFIL', alcance_id: 'PP-SV-SS', activo: true },
    { operacion_id: '', accion: 'SOLICITAR_CREDENCIALES', rol_responsable: 'GERENCIA', seleccion_manual: false, alcance_tipo: 'PERFIL', alcance_id: 'PP-SV-SA-SM', activo: true },
    { operacion_id: 'SV-SS', accion: 'SOLICITAR_CREDENCIALES', rol_responsable: 'IT', seleccion_manual: false, alcance_tipo: 'OPERACION', alcance_id: 'SV-SS', activo: true }
  ];
  const scopedInput = Object.assign({}, responsibilityInput, { reglas_responsables: legacyResponsibilities.concat(explicitRules) });
  assert(procedimientosV19ResolverResponsable_(scopedInput, 'SV-SS', 'SOLICITAR_CREDENCIALES').rol === 'IT' &&
    procedimientosV19ResolverResponsable_(scopedInput, 'SV-SA', 'SOLICITAR_CREDENCIALES').rol === 'GERENCIA' &&
    procedimientosV19ResolverResponsable_(scopedInput, 'MX-AGS', 'SOLICITAR_CREDENCIALES').rol === 'RRHH',
  'aplica precedencia OPERACION > PERFIL > GENERAL');
  const partialOverride = legacyResponsibilities.concat([
    { operacion_id: '', accion: 'SOLICITAR_CREDENCIALES', rol_responsable: 'GERENCIA', seleccion_manual: '', alcance_tipo: 'PERFIL', alcance_id: 'PP-SV-SS', activo: true }
  ]);
  const partialResolution = procedimientosV19ResolverResponsable_(
    Object.assign({}, responsibilityInput, { reglas_responsables: partialOverride }), 'SV-SS', 'SOLICITAR_CREDENCIALES'
  );
  assert(partialResolution.rol === 'GERENCIA' && partialResolution.seleccion_manual === false &&
    partialResolution.origen_rol === 'PERFIL' && partialResolution.origen_seleccion_manual === 'LEGACY_OPERACION',
  'una excepción cambia solo el rol y conserva la selección manual heredada');
  explicitRules[3].activo = false;
  assert(procedimientosV19ResolverResponsable_(scopedInput, 'SV-SS', 'SOLICITAR_CREDENCIALES').origen === 'PERFIL',
    'una regla de operación desactivada hereda desde perfil');
  explicitRules[1].activo = false;
  assert(procedimientosV19ResolverResponsable_(scopedInput, 'SV-SS', 'SOLICITAR_CREDENCIALES').origen === 'GENERAL',
    'una regla de perfil desactivada hereda desde general');
  explicitRules[0].activo = false;
  assert(procedimientosV19ResolverResponsable_(scopedInput, 'SV-SS', 'SOLICITAR_CREDENCIALES').origen === 'LEGACY_OPERACION',
    'si toda la configuración explícita está desactivada, conserva fallback legacy');
  const variableInput = Object.assign({}, responsibilityInput, { reglas_responsables: legacyResponsibilities.concat([
    { operacion_id: '', accion: 'SOLICITAR_BAJA_EXTERNA', rol_responsable: 'VARIABLE', seleccion_manual: true, alcance_tipo: 'PERFIL', alcance_id: 'PP-MX', activo: true }
  ]) });
  const variableResolution = procedimientosV19ResolverResponsable_(variableInput, 'MX-AGS', 'SOLICITAR_BAJA_EXTERNA');
  assert(variableResolution.rol === 'VARIABLE' && variableResolution.seleccion_manual && variableResolution.origen === 'PERFIL',
    'conserva responsabilidad variable y selección manual desde perfil');
  const duplicatedResponsibility = legacyResponsibilities.concat([Object.assign({}, legacyResponsibilities[0])]);
  let duplicateMessage = '';
  try { procedimientosV19ValidarResponsabilidades_(duplicatedResponsibility, operations, profiles); } catch (error) { duplicateMessage = error.message; }
  assert(duplicateMessage.includes('legacy duplicadas'), 'detecta filas de responsable legacy duplicadas');
  const invalidScope = legacyResponsibilities.concat([{ operacion_id: '', accion: 'ASIGNAR_EQUIPO', rol_responsable: 'IT', seleccion_manual: false, alcance_tipo: 'PERFIL', alcance_id: 'NO-EXISTE', activo: true }]);
  let invalidReferenceMessage = '';
  try { procedimientosV19ValidarResponsabilidades_(invalidScope, operations, profiles); } catch (error) { invalidReferenceMessage = error.message; }
  assert(invalidReferenceMessage.includes('perfil inexistente'), 'rechaza referencias de perfil inexistentes');

  // Ejercita la función pública de normalización con un Spreadsheet falso que
  // persiste exactamente las siete columnas y permite simular escrituras parciales.
  const makeAdminSpreadsheet = (ruleRows, flagValue) => {
    const data = Object.create(null);
    const makeRows = (columns, rows) => [columns].concat(rows.map(row => columns.map(column => row[column] == null ? '' : row[column])));
    data.Configuracion = makeRows(DB.Configuracion, [{ clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: flagValue || 'NO', descripcion: 'test' }]);
    data.Operaciones = makeRows(DB.Operaciones, operations.map(row => Object.assign({ nombre: row.operacion_id, activo: true }, row)));
    data.PerfilesProceso = makeRows(DB.PerfilesProceso, profiles.map(row => Object.assign({ descripcion: '', activo: true }, row)));
    data.ReglasResponsables = makeRows(DB.ReglasResponsables, ruleRows);
    const sheets = Object.create(null);
    Object.keys(data).forEach(name => {
      const values = data[name];
      sheets[name] = {
        getLastRow: () => values.length,
        getMaxRows: () => Math.max(values.length, 100),
        getMaxColumns: () => values[0].length,
        getRange: (row, column, height, width) => ({
          getValues: () => Array.from({ length: height }, (_, r) => Array.from({ length: width }, (_, c) =>
            values[row - 1 + r] && values[row - 1 + r][column - 1 + c] !== undefined ? values[row - 1 + r][column - 1 + c] : '')),
          setValues: matrix => {
            for (let r = 0; r < matrix.length; r++) {
              const targetRow = row - 1 + r;
              if (!values[targetRow]) values[targetRow] = Array(values[0].length).fill('');
              for (let c = 0; c < matrix[r].length; c++) values[targetRow][column - 1 + c] = matrix[r][c];
              if (sheets[name].failAfterRows != null && r + 1 >= sheets[name].failAfterRows) {
                sheets[name].failAfterRows = null;
                throw new Error('simulated partial write');
              }
            }
          }
        })
      };
    });
    return {
      getSheetByName: name => sheets[name] || null,
      sheets,
      rows: name => data[name]
    };
  };
  const originalSpreadsheet = SpreadsheetApp.activeSpreadsheet;
  const originalAuth = authExigirAdminGlobal_;
  const originalLockFactory = LockService.getScriptLock;
  let lockAcquisitions = 0;
  try {
    authExigirAdminGlobal_ = () => ({ ok: true });
    LockService.getScriptLock = () => ({ tryLock: () => { lockAcquisitions++; return true; }, releaseLock: () => {} });
    const adminDb = makeAdminSpreadsheet(legacyResponsibilities.map(row => Object.assign({}, row, { activo: false })), 'NO');
    const legacySheetRowsBefore = JSON.stringify(adminDb.rows('ReglasResponsables').slice(1, 43));
    SpreadsheetApp.activeSpreadsheet = adminDb;
    const adminResult = aplicarNormalizacionResponsablesV19();
    assert(adminResult.filas_agregadas === 24 && adminResult.reglas_legacy_conservadas === 42 && adminResult.responsabilidades_equivalentes === 42,
      'la función administrativa agrega las 24 reglas y conserva las 42 responsabilidades');
    const rowCountAfterFirstRun = adminDb.rows('ReglasResponsables').length;
    const secondRun = aplicarNormalizacionResponsablesV19();
    assert(secondRun.filas_agregadas === 0 && secondRun.escrituras === 0 && adminDb.rows('ReglasResponsables').length === rowCountAfterFirstRun,
      'la segunda normalización es idempotente y no escribe');
    assert(JSON.stringify(adminDb.rows('ReglasResponsables').slice(1, 43)) === legacySheetRowsBefore,
      'las filas legacy originales permanecen byte por byte iguales');
    assert(lockAcquisitions === 2, 'cada intento administrativo mantiene su propio lock');

    const partialDb = makeAdminSpreadsheet(legacyResponsibilities, 'NO');
    partialDb.sheets.ReglasResponsables.failAfterRows = 9;
    SpreadsheetApp.activeSpreadsheet = partialDb;
    let partialError = '';
    try { aplicarNormalizacionResponsablesV19(); } catch (error) { partialError = error.message || ''; }
    assert(partialError.includes('simulated partial write') && partialDb.rows('ReglasResponsables').length === 52,
      'una interrupción parcial se hace visible y deja las filas ya escritas para recuperación segura');
    const recovered = aplicarNormalizacionResponsablesV19();
    assert(recovered.filas_agregadas === 15 && recovered.reglas_legacy_conservadas === 42 && recovered.responsabilidades_equivalentes === 42,
      'el reintento reconoce las nueve filas persistidas y agrega únicamente las faltantes');

    const conflictDb = makeAdminSpreadsheet(legacyResponsibilities.concat([Object.assign({}, normalization.filas_propuestas[0], { rol_responsable: 'IT' })]), 'NO');
    SpreadsheetApp.activeSpreadsheet = conflictDb;
    const beforeConflict = conflictDb.rows('ReglasResponsables').length;
    let conflictError = '';
    try { aplicarNormalizacionResponsablesV19(); } catch (error) { conflictError = error.message || ''; }
    assert(conflictError.includes('contradice') && conflictDb.rows('ReglasResponsables').length === beforeConflict,
      'un conflicto explícito aborta sin modificar datos');

    const enabledDb = makeAdminSpreadsheet(legacyResponsibilities, 'SI');
    SpreadsheetApp.activeSpreadsheet = enabledDb;
    let enabledError = '';
    try { aplicarNormalizacionResponsablesV19(); } catch (error) { enabledError = error.message || ''; }
    assert(enabledError.includes('requiere PROCEDIMIENTOS_V19_ACTIVO=NO') && enabledDb.rows('ReglasResponsables').length === 43,
      'la normalización se bloquea si el motor ya está activo');

    const diagnosticDb = makeAdminSpreadsheet(legacyResponsibilities.map(row => Object.assign({}, row, { activo: false })), 'NO');
    SpreadsheetApp.activeSpreadsheet = diagnosticDb;
    const diagnostic = diagnosticarResponsabilidadesV19();
    assert(diagnostic.reglas_legacy === 42 && diagnostic.reglas_explicitas === 0 && diagnostic.responsables_efectivos.length === 42 &&
      diagnostic.errores.length === 0 && diagnostic.advertencias.some(value => value.includes('normalización administrativa está pendiente')),
      'el diagnóstico reconoce el fallback legacy sin errores espurios y advierte la normalización pendiente');

    SpreadsheetApp.activeSpreadsheet = makeAdminSpreadsheet(legacyResponsibilities, 'NO');
    authExigirAdminGlobal_ = () => { throw new Error('sin ADMIN global'); };
    const lockCountBeforeUnauthorized = lockAcquisitions;
    let authError = '';
    try { aplicarNormalizacionResponsablesV19(); } catch (error) { authError = error.message || ''; }
    assert(authError.includes('sin ADMIN global') && lockAcquisitions === lockCountBeforeUnauthorized,
      'rechaza un usuario no autorizado antes de adquirir el lock');

    authExigirAdminGlobal_ = () => ({ ok: true });
    LockService.getScriptLock = () => ({ tryLock: () => false, releaseLock: () => {} });
    let lockError = '';
    try { aplicarNormalizacionResponsablesV19(); } catch (error) { lockError = error.message || ''; }
    assert(lockError.includes('No se pudo adquirir el lock') && diagnosticDb.rows('ReglasResponsables').length === 43,
      'un lock no disponible impide escribir');
  } finally {
    SpreadsheetApp.activeSpreadsheet = originalSpreadsheet;
    authExigirAdminGlobal_ = originalAuth;
    LockService.getScriptLock = originalLockFactory;
  }

  assert(procedimientosV19FlagActivo_({ tables: { Configuracion: [{ clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'NO' }] } }) === false &&
    procedimientosV19FlagActivo_({ tables: { Configuracion: [{ clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'SI' }] } }) === true,
  'el flag NO conserva el generador actual y SI activa evaluación para nuevos movimientos');
  const originalDbBuscar = dbBuscar_;
  try {
    dbBuscar_ = (table, filter) => table === 'Configuracion'
      ? [{ clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'NO' }]
      : [{ operacion_id: 'SV-SS', accion: filter.accion, rol_responsable: 'RRHH', seleccion_manual: false, alcance_tipo: '', alcance_id: '', activo: false }];
    const legacyAssignment = { operacion_id: 'SV-SS', rrhh_email: 'rrhh@example.invalid', it_email: 'it@example.invalid', jefatura_email: 'gerencia@example.invalid' };
    assert(movResolverResponsable_(legacyAssignment, 'SOLICITAR_CREDENCIALES', null).rol === 'RRHH' &&
      offResolverResponsable_(legacyAssignment, 'CONFIRMAR_CREDENCIALES', null).rol === 'RRHH',
      'con el flag NO, onboarding y offboarding conservan el fallback legacy aunque activo esté desmarcado');
  } finally { dbBuscar_ = originalDbBuscar; }
  let flagInvalido = '';
  try { procedimientosV19FlagActivo_({ tables: { Configuracion: [{ clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'TRUE' }] } }); } catch (error) { flagInvalido = error.message; }
  assert(flagInvalido.includes('debe ser SI o NO'), 'valor de flag desconocido aborta en vez de activar o degradar silenciosamente');
  return { ok: true, perfiles: profiles.length, herencia: true, soloLectura: true };
}
