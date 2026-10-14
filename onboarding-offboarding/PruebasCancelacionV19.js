function pruebaCancelacionProcesoBackendV19Pura() {
  const assert = (condition, message) => { if (!condition) throw new Error('Cancelación V1.9: ' + message); };
  const names = [
    'perfV18Ejecutar_', 'ctxCrearV18_', 'authPerfilContextoV18_', 'perfV18AdjuntarMetricasDB_',
    'perfV18FaseInicio_', 'perfV18FaseFin_', 'ctxInvalidarTablaV18_', 'ctxFilasPorIndiceV18_',
    'tareaMovimientoContextoV18_', 'tareaExigirAccesoMovimientoContextoV18_', 'dbBuscar_', 'dbPorId_',
    'authExigirAlguno_', 'tareaActualizarSinLock_', 'tareaRegistrarAuditoriaSinLock_',
    'tareaMovimiento_', 'tareaExigirAccesoMovimiento_', 'authTienePermiso_'
  ];
  const saved = Object.fromEntries(names.map(name => [name, globalThis[name]]));
  const movement = { movimiento_id: 'M-CANCEL', tipo: 'ONBOARDING', estado: 'CANCELACION_EN_PROCESO', operacion_id: 'SV-SS' };
  const task = { tarea_id: 'T-CANCEL', movimiento_id: 'M-CANCEL', estado: 'PENDIENTE', responsable_email: 'owner@example.test' };
  const writes = { task: 0, audit: 0, access: 0, asset: 0 };
  let actorRole = 'RRHH';
  try {
    perfV18Ejecutar_ = (_name, callback) => callback({});
    ctxCrearV18_ = () => ({});
    authPerfilContextoV18_ = () => ({ email: actorRole.toLowerCase() + '@example.test', permisos: [{ rol: actorRole, operacion_id: 'SV-SS' }] });
    perfV18AdjuntarMetricasDB_ = () => {};
    perfV18FaseInicio_ = () => null;
    perfV18FaseFin_ = () => {};
    ctxInvalidarTablaV18_ = () => {};
    ctxFilasPorIndiceV18_ = (_ctx, table, _column, id) => table === 'Tareas' && id === task.tarea_id ? [{ data: task, rowNumber: 2 }] : [];
    tareaMovimientoContextoV18_ = () => movement;
    tareaExigirAccesoMovimientoContextoV18_ = (_movement, profile) => {
      if (profile.permisos[0].rol === 'LECTURA') throw new Error('No tenés acceso a este movimiento.');
    };
    tareaMovimiento_ = () => movement;
    tareaExigirAccesoMovimiento_ = () => ({ email: actorRole.toLowerCase() + '@example.test' });
    authTienePermiso_ = () => true;
    const access = { acceso_id: 'A-CANCEL', movimiento_alta_id: movement.movimiento_id, estado: 'REPORTADO' };
    dbBuscar_ = (table, filter) => {
      const rows = table === 'Movimientos' ? [movement] : table === 'Accesos' ? [access] : [];
      return rows.filter(row => !filter || Object.keys(filter).every(key => row[key] === filter[key]));
    };
    dbPorId_ = (table, key, id) => dbBuscar_(table).find(row => row[key] === id) || null;
    authExigirAlguno_ = roles => {
      if (!roles.includes(actorRole)) throw new Error('No tenés permisos suficientes.');
      return { email: actorRole.toLowerCase() + '@example.test' };
    };
    tareaActualizarSinLock_ = () => { writes.access++; };
    tareaRegistrarAuditoriaSinLock_ = () => { writes.audit++; };

    for (actorRole of ['RRHH', 'IT', 'GERENCIA', 'ADMIN']) {
      let errorMessage = '';
      try {
        apiWebCambiarEstadoTarea({ tarea_id: task.tarea_id, estado: 'COMPLETADA', estado_esperado: 'PENDIENTE' });
      } catch (error) { errorMessage = error.message; }
      assert(/cancelación está en proceso/.test(errorMessage), 'el endpoint Web de tareas rechaza preparación para ' + actorRole + ' tras revalidar bajo ScriptLock');
    }
    assert(task.estado === 'PENDIENTE' && writes.task === 0 && writes.audit === 0, 'rechazo no escribe tareas ni Auditoría');

    let manualTaskRejected = false;
    try { apiAgregarTareaManual({ movimiento_id: movement.movimiento_id }); }
    catch (error) { manualTaskRejected = /cancelación está en proceso/.test(error.message); }
    assert(manualTaskRejected, 'la ruta de creación manual de tareas también bloquea preparación en cancelación');
    let observationRejected = false;
    try { apiWebAgregarObservacionMovimiento({ movimiento_id: movement.movimiento_id, observacion: 'nota' }); }
    catch (error) { observationRejected = /durante la cancelación/.test(error.message); }
    assert(observationRejected, 'la ruta Web de observaciones no permite mutaciones operativas durante cancelación');

    actorRole = 'RRHH';
    let permissionRejected = false;
    try { apiWebResolverAccesoCancelacionV19({ movimiento_id: movement.movimiento_id, acceso_id: access.acceso_id }); }
    catch (error) { permissionRejected = /permisos/.test(error.message); }
    assert(permissionRejected && access.estado === 'REPORTADO', 'RRHH no puede resolver una revocación autorizada para TI');
    actorRole = 'IT';
    let invalidAccessStateRejected = false;
    try { apiWebResolverAccesoCancelacionV19({ movimiento_id: movement.movimiento_id, acceso_id: access.acceso_id }); }
    catch (error) { invalidAccessStateRejected = /estado del acceso/.test(error.message); }
    assert(invalidAccessStateRejected && access.estado === 'REPORTADO' && writes.access === 0 && writes.audit === 0,
      'el endpoint de resolución rechaza REPORTADO y no lo transforma en revocación');
    access.estado = 'ESTADO_DESCONOCIDO';
    let unknownStateBlocksClosure = false;
    try { onbV19CerrarCancelacionSiLista_(movement, 'it@example.test'); }
    catch (error) { unknownStateBlocksClosure = /estado no reconocido/.test(error.message); }
    assert(unknownStateBlocksClosure && movement.estado === 'CANCELACION_EN_PROCESO', 'un estado de seguridad desconocido bloquea cierre terminal en lugar de tratarse como dependencia resuelta');
    access.estado = 'REPORTADO';

    const reportado = { estado: 'REPORTADO' };
    assert(!onbV19AccesoRequiereRevocacion_(reportado), 'un acceso REPORTADO no se convierte en obligación de revocación');
    assert(onbV19AccesoRequiereRevocacion_({ estado: 'BAJA_SOLICITADA' }), 'BAJA_SOLICITADA permanece pendiente de resolución');
    assert(onbV19AccesoRequiereRevocacion_({ estado: 'HABILITADO' }), 'acceso habilitado requiere resolución');
    assert(!onbV19AccesoRequiereRevocacion_({ estado: 'REVOCADO' }), 'acceso revocado ya está resuelto');
    assert(onbV19ActivoRequiereResolucion_({ estado: 'ASIGNADO' }) && !onbV19ActivoRequiereResolucion_({ estado: 'DEVUELTO' }), 'activo asignado requiere resolución y devuelto no');
    let rejectedUnknownAccess = false;
    const eligibleAccess = { acceso_id: 'A', movimiento_alta_id: movement.movimiento_id, estado: 'REPORTADO' };
    if (eligibleAccess.estado !== 'REVOCADO' && !onbV19AccesoRequiereRevocacion_(eligibleAccess)) rejectedUnknownAccess = true;
    assert(rejectedUnknownAccess, 'estados ajenos a la lista de revocación no se aceptan como permiso para mutar');
    return { ok: true, task_rejected: true, writes };
  } finally {
    names.forEach(name => { globalThis[name] = saved[name]; });
  }
}
