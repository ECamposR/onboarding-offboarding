/** Configuración declarativa de procedimientos V1.9. No ejecuta código de Sheets. */

const PROCEDIMIENTOS_V19_HITOS_ = Object.freeze([
  'ASEGURAR_CUENTAS',
  'RESPALDAR_DATOS',
  'TRANSFERIR_RESPONSABILIDADES',
  'RESOLVER_ACTIVOS',
  'SOLICITAR_BAJA_FRANQUICIANTE',
  'CONTINUIDAD_CUENTA',
  'CIERRE_OPERATIVO',
  'CIERRE_DEFINITIVO'
]);

const PROCEDIMIENTOS_V19_CONDICIONES_HITO_ = Object.freeze([
  'CUENTAS_ASEGURADAS',
  'RESPALDOS_COMPLETOS',
  'CONTINUIDAD_LIBERADA',
  'RESPONSABILIDADES_TRANSFERIDAS',
  'ACTIVOS_RESUELTOS',
  'APROBACIONES_RESUELTAS',
  'BAJA_EXTERNA_VERIFICADA',
  'OBLIGACIONES_FINALES_RESUELTAS',
  'CONTINUIDAD_SOLICITADA',
  'CAMBIO_CUSTODIO_SOLICITADO',
  'LIBERACION_CONTINUIDAD_SOLICITADA'
]);

const PROCEDIMIENTOS_V19_ATRIBUTOS_ = Object.freeze({
  descripcion: 'texto',
  categoria: 'texto',
  regla_responsable: 'texto',
  momento: 'texto',
  obligatoria: 'booleano',
  critica_preingreso: 'booleano',
  desfase_dias: 'entero',
  dependencia_codigo: 'texto',
  sistema_id: 'texto',
  condicion: 'texto'
});

const PROCEDIMIENTOS_V19_CONDICIONES_ = Object.freeze([
  'SIEMPRE', 'EQUIPO_ASIGNADO', 'RECURSO_ASIGNADO', 'REQUIERE_DOMINIO',
  'REQUIERE_IMPRESORA', 'REQUIERE_EXTENSION', 'REQUIERE_IVENTAS',
  'ACCESOS_EXTERNOS_CONOCIDOS', 'ACCESOS_REGISTRADOS', 'EXTENSION_ASIGNADA',
  'TIENE_DATOS_DRIVE', 'INFORMACION_A_TRANSFERIR', 'ACTIVO:COMPUTADORA',
  'ACTIVO:TELEFONO', 'ACTIVOS_ADICIONALES', 'ACTIVOS_PENDIENTES',
  'EQUIPO_RECUPERADO'
]);

const PROCEDIMIENTOS_V19_PERFILES_INICIALES_ = Object.freeze([
  ['PP-SV-SS', 'San Salvador', 'Perfil inicial para la operación San Salvador.'],
  ['PP-SV-SA-SM', 'Santa Ana / San Miguel', 'Perfil inicial compartido por Santa Ana y San Miguel.'],
  ['PP-MX', 'México', 'Perfil inicial compartido por las operaciones de México.']
]);

const PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_ = Object.freeze([
  'SOLICITAR_CREDENCIALES', 'CONFIRMAR_CREDENCIALES', 'ASIGNAR_EQUIPO',
  'SOLICITAR_BAJA_EXTERNA', 'CONFIRMAR_BAJA_EXTERNA', 'CONFIRMAR_DEVOLUCION'
]);

const PROCEDIMIENTOS_V19_ACCIONES_CONTINUIDAD_ = Object.freeze([
  'ASEGURAR_ACCESO_PERSONAL',
  'SOLICITAR_CONTINUIDAD_ACCESO',
  'REVISAR_CONTINUIDAD_ACCESO',
  'CAMBIAR_CUSTODIO_CONTINUIDAD',
  'LIBERAR_CONTINUIDAD_ACCESO',
  'EJECUTAR_CAMBIO_CUSTODIO_CONTINUIDAD',
  'EJECUTAR_LIBERACION_CONTINUIDAD'
]);

const PROCEDIMIENTOS_V19_ACCIONES_PROVEEDOR_ = Object.freeze([
  'PREPARAR_BAJA_CONJUNTA',
  'REGISTRAR_TICKET_BAJA_CONJUNTA',
  'SEGUIR_TICKET_BAJA_CONJUNTA',
  'CONFIRMAR_BAJA_CONJUNTA',
  'CONFIRMAR_REDIRECCION_CORREO',
  'REGISTRAR_INCIDENCIA_TICKET_BAJA'
]);

const PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_ = Object.freeze([
  ...PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_,
  ...PROCEDIMIENTOS_V19_ACCIONES_CONTINUIDAD_,
  ...PROCEDIMIENTOS_V19_ACCIONES_PROVEEDOR_,
  'CONFIRMAR_SALIDA_EFECTIVA'
]);

const PROCEDIMIENTOS_V19_ACTUACIONES_SEGURIDAD_ = Object.freeze([
  'CAMBIO_CREDENCIALES',
  'REVISION_SESIONES',
  'REVISION_PERMISOS_PERSONALES',
  'BLOQUEO_ACCESO_PERSONAL',
  'OTRA_VERIFICACION_REGISTRADA'
]);

const PROCEDIMIENTOS_V19_DESTINOS_FINALES_ = Object.freeze([
  'DESACTIVACION_INTERNA',
  'DESACTIVACION_EXTERNA',
  'TRANSFERENCIA_DEFINITIVA',
  'RESOLUCION_ADMINISTRATIVA'
]);

function asegurarConfiguracionProcedimientosV19_(ss) {
  const sh = ss.getSheetByName('Configuracion');
  const last = sh.getLastRow();
  const rows = last > 1 ? sh.getRange(2, 1, last - 1, DB.Configuracion.length).getValues() : [];
  const existing = new Set(rows.map(row => String(row[0] || '')));
  if (!existing.has('PROCEDIMIENTOS_V19_ACTIVO')) {
    sh.getRange(sh.getLastRow() + 1, 1, 1, 3).setValues([[
      'PROCEDIMIENTOS_V19_ACTIVO', 'NO',
      'Aplicar perfiles y ajustes declarativos solo a movimientos nuevos; NO conserva el generador actual.'
    ]]);
  }
}

function cargarPerfilesProcesoV19_(ss) {
  const sh = ss.getSheetByName('PerfilesProceso');
  const last = sh.getLastRow();
  const rows = last > 1 ? sh.getRange(2, 1, last - 1, DB.PerfilesProceso.length).getValues() : [];
  const ids = new Set(rows.map(row => String(row[0] || '')));
  const additions = PROCEDIMIENTOS_V19_PERFILES_INICIALES_
    .filter(profile => !ids.has(profile[0]))
    .map(([id, name, description]) => [id, id, name, description, true]);
  if (additions.length) sh.getRange(sh.getLastRow() + 1, 1, additions.length, DB.PerfilesProceso.length).setValues(additions);
}

function asegurarVinculosPerfilesProcesoV19_(ss) {
  const sh = ss.getSheetByName('Operaciones');
  const headers = instaladorLeerEncabezados_(sh);
  const colId = headers.indexOf('operacion_id') + 1;
  const colProfile = headers.indexOf('perfil_proceso_id') + 1;
  if (!colId || !colProfile || sh.getLastRow() < 2) return;
  const map = instaladorPerfilInicialPorOperacionV19_();
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, headers.length).getValues();
  rows.forEach((row, index) => {
    const operationId = String(row[colId - 1] || '');
    const current = String(row[colProfile - 1] || '').trim();
    if (!current && map[operationId]) sh.getRange(index + 2, colProfile).setValue(map[operationId]);
  });
}

function procedimientosV19FlagActivo_(ctx) {
  const rows = ctxLeerTablaV18_(ctx, 'Configuracion').filter(row => row.clave === 'PROCEDIMIENTOS_V19_ACTIVO');
  if (rows.length > 1) throw new Error('Configuración duplicada: PROCEDIMIENTOS_V19_ACTIVO.');
  if (!rows.length) return false;
  const value = String(rows[0].valor || '').trim().toUpperCase();
  if (value === 'SI') return true;
  if (value === 'NO') return false;
  throw new Error('PROCEDIMIENTOS_V19_ACTIVO debe ser SI o NO.');
}

function procedimientosV19FlagActivoLegacy_() {
  const rows = dbBuscar_('Configuracion', { clave: 'PROCEDIMIENTOS_V19_ACTIVO' });
  if (rows.length > 1) throw new Error('Configuración duplicada: PROCEDIMIENTOS_V19_ACTIVO.');
  if (!rows.length) return false;
  const value = String(rows[0].valor || '').trim().toUpperCase();
  if (value === 'SI') return true;
  if (value === 'NO') return false;
  throw new Error('PROCEDIMIENTOS_V19_ACTIVO debe ser SI o NO.');
}

function procedimientosV19ParsearAtributos_(json, etiqueta) {
  if (json == null || String(json).trim() === '') return {};
  if (String(json).length > 5000) throw new Error(etiqueta + ': atributos_json excede el tamaño permitido.');
  let values;
  try { values = JSON.parse(String(json)); } catch (_) { throw new Error(etiqueta + ': atributos_json no contiene JSON válido.'); }
  if (!values || Array.isArray(values) || typeof values !== 'object') throw new Error(etiqueta + ': atributos_json debe ser un objeto.');
  Object.keys(values).forEach(key => {
    if (!Object.prototype.hasOwnProperty.call(PROCEDIMIENTOS_V19_ATRIBUTOS_, key)) throw new Error(etiqueta + ': atributo no permitido: ' + key + '.');
    const type = PROCEDIMIENTOS_V19_ATRIBUTOS_[key];
    const value = values[key];
    if (type === 'texto' && typeof value !== 'string') throw new Error(etiqueta + ': ' + key + ' debe ser texto.');
    if (type === 'booleano' && typeof value !== 'boolean') throw new Error(etiqueta + ': ' + key + ' debe ser booleano.');
    if (type === 'entero' && !Number.isSafeInteger(value)) throw new Error(etiqueta + ': desfase_dias debe ser un entero válido.');
  });
  if (values.momento && !['PREINGRESO', 'INGRESO', 'POST_INGRESO', 'PRESALIDA', 'SALIDA'].includes(values.momento)) throw new Error(etiqueta + ': momento no admitido.');
  if (values.condicion && !PROCEDIMIENTOS_V19_CONDICIONES_.includes(values.condicion) && !/^ACCESO:[A-Z0-9_-]+$/.test(values.condicion)) throw new Error(etiqueta + ': condición no admitida.');
  return values;
}

function procedimientosV19ValidarReglas_(input) {
  const operations = input.operaciones || [];
  const profiles = input.perfiles || [];
  const adjustments = input.ajustes || [];
  const milestones = input.hitos || [];
  const operationIds = new Set();
  operations.forEach(op => {
    const id = String(op.operacion_id || '').trim();
    if (!id || operationIds.has(id)) throw new Error('Operaciones contiene un identificador vacío o duplicado.');
    operationIds.add(id);
  });
  const profileIds = new Set();
  const profileCodes = new Set();
  profiles.forEach(profile => {
    const id = String(profile.perfil_proceso_id || '').trim();
    if (!id || profileIds.has(id)) throw new Error('PerfilesProceso contiene un identificador vacío o duplicado.');
    if (!String(profile.codigo || '').trim() || !String(profile.nombre || '').trim() || typeof profile.activo !== 'boolean') throw new Error('PerfilesProceso contiene un registro incompleto o un estado inválido.');
    if (profileCodes.has(String(profile.codigo))) throw new Error('PerfilesProceso contiene un código duplicado.');
    profileCodes.add(String(profile.codigo));
    profileIds.add(id);
  });
  operations.forEach(op => {
    if (op.perfil_proceso_id && !profileIds.has(String(op.perfil_proceso_id))) throw new Error('La operación ' + op.operacion_id + ' referencia un perfil inexistente.');
  });
  procedimientosV19ValidarResponsabilidades_(input.reglas_responsables || [], operations, profiles);
  const keys = new Set();
  const adjustmentIds = new Set();
  const systemIds = new Set((input.sistemas || []).filter(system => system.activo === true).map(system => String(system.sistema_id || '')));
  adjustments.forEach(row => {
    const label = 'Ajuste ' + String(row.ajuste_id || '(sin ID)');
    if (row.activo !== true && row.activo !== false) throw new Error(label + ': activo debe ser booleano.');
    const scope = String(row.alcance_tipo || '').trim().toUpperCase();
    const scopeId = String(row.alcance_id || '').trim();
    const type = String(row.tipo_movimiento || '').trim().toUpperCase();
    const action = String(row.accion || '').trim().toUpperCase();
    const code = String(row.codigo_tarea || '').trim();
    if (!row.ajuste_id || !code || !['GENERAL', 'PERFIL', 'OPERACION'].includes(scope) || !['ONBOARDING', 'OFFBOARDING'].includes(type) || !['AGREGAR', 'MODIFICAR', 'EXCLUIR'].includes(action)) throw new Error(label + ': alcance, tipo, acción e identificador de tarea son obligatorios y válidos.');
    if (adjustmentIds.has(String(row.ajuste_id))) throw new Error(label + ': identificador duplicado.');
    adjustmentIds.add(String(row.ajuste_id));
    if ((scope === 'GENERAL' && scopeId) || (scope === 'PERFIL' && !profileIds.has(scopeId)) || (scope === 'OPERACION' && !operationIds.has(scopeId))) throw new Error(label + ': referencia de alcance inválida.');
    const key = [scope, scopeId, type, code].join('|');
    if (keys.has(key)) throw new Error(label + ': hay más de un ajuste para la misma tarea y alcance.');
    keys.add(key);
    const attrs = procedimientosV19ParsearAtributos_(row.atributos_json, label);
    if (attrs.sistema_id && input.sistemas && !systemIds.has(String(attrs.sistema_id))) throw new Error(label + ': sistema_id no referencia un sistema activo.');
    if (attrs.condicion && attrs.condicion.startsWith('ACCESO:') && input.sistemas && !systemIds.has(attrs.condicion.slice(7))) throw new Error(label + ': la condición refiere un sistema inexistente o inactivo.');
    if (action === 'EXCLUIR' && Object.keys(attrs).length) throw new Error(label + ': EXCLUIR no admite atributos.');
    if (action === 'MODIFICAR' && !Object.keys(attrs).length) throw new Error(label + ': MODIFICAR requiere al menos un atributo.');
    if (action === 'AGREGAR') {
      ['descripcion', 'categoria', 'regla_responsable', 'momento', 'obligatoria', 'desfase_dias'].forEach(keyName => {
        if (!Object.prototype.hasOwnProperty.call(attrs, keyName)) throw new Error(label + ': AGREGAR requiere ' + keyName + '.');
      });
      if (!String(attrs.descripcion).trim() || !String(attrs.categoria).trim() || !String(attrs.regla_responsable).trim()) throw new Error(label + ': descripción, categoría y responsabilidad no pueden estar vacías.');
    }
  });
  const milestoneIds = new Set();
  const milestoneKeys = new Set();
  milestones.forEach(row => {
    const label = 'Regla de hito ' + String(row.regla_hito_id || '(sin ID)');
    if (row.activo !== true && row.activo !== false) throw new Error(label + ': activo debe ser booleano.');
    const scope = String(row.alcance_tipo || '').trim().toUpperCase();
    const scopeId = String(row.alcance_id || '').trim();
    const systemId = String(row.sistema_id || '').trim();
    if (!row.regla_hito_id || !['GENERAL', 'PERFIL', 'OPERACION'].includes(scope) || !['ONBOARDING', 'OFFBOARDING'].includes(String(row.tipo_movimiento || '').toUpperCase())) throw new Error(label + ': alcance y tipo de movimiento inválidos.');
    if (milestoneIds.has(String(row.regla_hito_id))) throw new Error(label + ': identificador duplicado.');
    milestoneIds.add(String(row.regla_hito_id));
    if ((scope === 'GENERAL' && scopeId) || (scope === 'PERFIL' && !profileIds.has(scopeId)) || (scope === 'OPERACION' && !operationIds.has(scopeId))) throw new Error(label + ': referencia de alcance inválida.');
    if (systemId && !systemIds.has(systemId)) throw new Error(label + ': sistema_id no referencia un sistema activo.');
    if (!PROCEDIMIENTOS_V19_HITOS_.includes(row.hito_codigo) || !PROCEDIMIENTOS_V19_CONDICIONES_HITO_.includes(row.condicion_codigo) || !['RRHH', 'IT', 'GERENCIA', 'ADMIN', 'JEFE_INMEDIATO'].includes(row.rol_aprobador)) throw new Error(label + ': hito, condición o rol no admitido.');
    if (typeof row.aprobacion_requerida !== 'boolean' || !Number.isInteger(Number(row.orden)) || Number(row.orden) < 1) throw new Error(label + ': aprobación requerida y orden deben ser válidos.');
    const logicalKey = [scope, scopeId, String(row.tipo_movimiento).toUpperCase(), row.hito_codigo, row.condicion_codigo, systemId].join('|');
    if (milestoneKeys.has(logicalKey)) throw new Error(label + ': hay reglas duplicadas para el mismo hito, condición, sistema y alcance.');
    milestoneKeys.add(logicalKey);
  });
  return { operaciones: operations.length, perfiles: profiles.length, ajustes_activos: adjustments.filter(r => r.activo === true).length, hitos_activos: milestones.filter(r => r.activo === true).length };
}

function procedimientosV19LeerFilasInstalador_(ss, nombre, columnas) {
  const sheet = ss.getSheetByName(nombre);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const width = Math.min(sheet.getMaxColumns(), columnas.length);
  const values = sheet.getRange(1, 1, sheet.getLastRow(), width).getValues();
  const headers = values[0];
  const index = Object.create(null);
  headers.forEach((header, i) => { if (header) index[String(header)] = i; });
  return values.slice(1).filter(row => row[0] !== '' && row[0] != null).map(row => {
    const item = {};
    columnas.forEach(name => { item[name] = index[name] == null ? '' : row[index[name]]; });
    return item;
  });
}

/** Validación semántica read-only antes de que el instalador haga su primera escritura. */
function procedimientosV19ValidarInstaladorPreflight_(ss) {
  const operationSheet = ss.getSheetByName('Operaciones');
  const opHeaders = operationSheet && operationSheet.getLastRow() > 0
    ? instaladorLeerEncabezados_(operationSheet)
    : DB.Operaciones;
  const operations = procedimientosV19LeerFilasInstalador_(ss, 'Operaciones', opHeaders);
  const profileSeeds = PROCEDIMIENTOS_V19_PERFILES_INICIALES_.map(([id, name, description]) => ({
    perfil_proceso_id: id, codigo: id, nombre: name, descripcion: description, activo: true
  }));
  const storedProfiles = procedimientosV19LeerFilasInstalador_(ss, 'PerfilesProceso', DB.PerfilesProceso);
  const profilesById = new Map(profileSeeds.map(profile => [profile.perfil_proceso_id, profile]));
  storedProfiles.forEach(profile => profilesById.set(String(profile.perfil_proceso_id), profile));
  const initialMap = instaladorPerfilInicialPorOperacionV19_();
  operations.forEach(op => {
    if (!op.perfil_proceso_id) op.perfil_proceso_id = initialMap[op.operacion_id] || '';
  });
  procedimientosV19ValidarReglas_({
    operaciones: operations,
    perfiles: Array.from(profilesById.values()),
    ajustes: procedimientosV19LeerFilasInstalador_(ss, 'AjustesPlantillas', DB.AjustesPlantillas),
    hitos: procedimientosV19LeerFilasInstalador_(ss, 'ReglasHitos', DB.ReglasHitos),
    sistemas: procedimientosV19LeerFilasInstalador_(ss, 'Sistemas', DB.Sistemas)
  });
  if (typeof bajaProveedorV19ValidarReglas_ === 'function') {
    bajaProveedorV19ValidarReglas_(
      procedimientosV19LeerFilasInstalador_(ss, 'ReglasProveedor', DB.ReglasProveedor),
      operations,
      Array.from(profilesById.values()),
      procedimientosV19LeerFilasInstalador_(ss, 'Sistemas', DB.Sistemas)
    );
  }
}

function procedimientosV19EvaluarPlantillas_(input) {
  const operationId = String(input.datos.operacion_id || '');
  const operation = (input.operaciones || []).find(row => row.operacion_id === operationId);
  if (!operation) throw new Error('No se encontró la operación para evaluar el procedimiento.');
  const validation = procedimientosV19ValidarReglas_(input);
  const profileId = String(operation.perfil_proceso_id || '');
  if (!profileId) throw new Error('La operación no está vinculada a un perfil de proceso.');
  const profile = (input.perfiles || []).find(row => row.perfil_proceso_id === profileId && row.activo === true);
  if (!profile) throw new Error('El perfil de proceso de la operación no existe o está inactivo.');
  const scopes = [
    { tipo: 'GENERAL', id: '' },
    { tipo: 'PERFIL', id: profileId },
    { tipo: 'OPERACION', id: operationId }
  ];
  const templates = (input.plantillas || []).filter(row => row.tipo_movimiento === input.datos.tipo && row.activa === true).map(row => Object.assign({}, row));
  const relevant = (input.ajustes || []).filter(row => row.activo === true && row.tipo_movimiento === input.datos.tipo && scopes.some(scope => scope.tipo === row.alcance_tipo && scope.id === String(row.alcance_id || '')));
  const baseCodes = new Set();
  templates.forEach(row => {
    if (!row.codigo || baseCodes.has(String(row.codigo))) throw new Error('Las plantillas base tienen códigos vacíos o duplicados para el tipo de movimiento.');
    baseCodes.add(String(row.codigo));
  });
  const byCode = new Map(templates.map(row => [String(row.codigo), row]));
  const applied = [];
  scopes.forEach(scope => {
    relevant.filter(row => row.alcance_tipo === scope.tipo && String(row.alcance_id || '') === scope.id).forEach(row => {
      const code = String(row.codigo_tarea || '');
      const action = String(row.accion || '').toUpperCase();
      const attrs = procedimientosV19ParsearAtributos_(row.atributos_json, 'Ajuste ' + row.ajuste_id);
      const existing = byCode.get(code);
      if (action === 'EXCLUIR') {
        if (!existing) throw new Error('El ajuste ' + row.ajuste_id + ' intenta excluir una tarea no heredada: ' + code + '.');
        byCode.delete(code);
      } else if (action === 'MODIFICAR') {
        if (!existing) throw new Error('El ajuste ' + row.ajuste_id + ' modifica una tarea inexistente: ' + code + '.');
        Object.keys(attrs).forEach(key => { existing[key] = attrs[key]; });
      } else {
        if (existing) throw new Error('El ajuste ' + row.ajuste_id + ' agrega un código de tarea ya existente: ' + code + '.');
        const added = Object.assign({
          plantilla_id: 'PROC:' + row.ajuste_id,
          codigo: code,
          tipo_movimiento: input.datos.tipo,
          pais: 'TODOS', operacion_id: 'TODOS', departamento_id: 'TODOS', puesto_id: 'TODOS', perfil: 'TODOS',
          dependencia_codigo: '', sistema_id: '', condicion: 'SIEMPRE', activa: true
        }, attrs);
        byCode.set(code, added);
      }
      applied.push(row.ajuste_id);
    });
  });
  const coincide = (rule, value) => rule === '' || rule === 'TODOS' || rule === value;
  const finalTemplates = Array.from(byCode.values()).filter(row => {
    if (!row.activa || !coincide(row.pais, input.datos.pais) || !coincide(row.operacion_id, operationId) || !coincide(row.departamento_id, input.datos.departamento_id) || !coincide(row.puesto_id, input.datos.puesto_id) || !coincide(row.perfil, input.datos.perfil)) return false;
    const condition = row.condicion || 'SIEMPRE';
    return condition === 'SIEMPRE' || input.datos.condiciones && input.datos.condiciones[condition] === true || input.contexto && offAplicaCondicion_(condition, input.contexto);
  });
  const codes = new Set();
  finalTemplates.forEach(row => {
    if (!row.codigo || codes.has(row.codigo)) throw new Error('La configuración efectiva contiene código de tarea vacío o duplicado.');
    codes.add(row.codigo);
    if (row.regla_responsable && !['RRHH', 'IT', 'GERENCIA'].includes(row.regla_responsable)) {
      procedimientosV19ResolverResponsable_(input, operationId, row.regla_responsable);
    }
  });
  finalTemplates.forEach(row => {
    if (row.dependencia_codigo && !codes.has(row.dependencia_codigo)) throw new Error('Dependencia inexistente: ' + row.dependencia_codigo + ' para ' + row.codigo + '.');
  });
  const effectiveMilestones = [];
  (input.hitos || []).filter(row => row.activo === true && row.tipo_movimiento === input.datos.tipo && scopes.some(scope => scope.tipo === row.alcance_tipo && scope.id === String(row.alcance_id || '')))
    .sort((a, b) => scopes.findIndex(s => s.tipo === a.alcance_tipo && s.id === String(a.alcance_id || '')) - scopes.findIndex(s => s.tipo === b.alcance_tipo && s.id === String(b.alcance_id || '')) || Number(a.orden) - Number(b.orden))
    .forEach(row => effectiveMilestones.push(Object.assign({}, row)));
  const snapshot = {
    schema: 1,
    perfil_proceso_id: profileId,
    perfil_codigo: profile.codigo,
    operacion_id: operationId,
    tipo_movimiento: input.datos.tipo,
    ajustes_aplicados: applied,
    reglas_hito: effectiveMilestones.map(row => ({
      regla_hito_id: row.regla_hito_id,
      alcance_tipo: row.alcance_tipo,
      alcance_id: row.alcance_id || '',
      hito_codigo: row.hito_codigo,
      condicion_codigo: row.condicion_codigo,
      rol_aprobador: row.rol_aprobador,
      aprobacion_requerida: row.aprobacion_requerida,
      orden: Number(row.orden)
    })),
    tareas: finalTemplates.map(row => ({
      codigo: row.codigo, plantilla_id: row.plantilla_id, descripcion: row.descripcion,
      categoria: row.categoria, regla_responsable: row.regla_responsable, momento: row.momento,
      obligatoria: row.obligatoria === true, critica_preingreso: row.critica_preingreso === true,
      desfase_dias: Number(row.desfase_dias), dependencia_codigo: row.dependencia_codigo || '',
      sistema_id: row.sistema_id || '', condicion: row.condicion || 'SIEMPRE'
    }))
  };
  return { perfil_proceso_id: profileId, plantillas: finalTemplates, hitos: effectiveMilestones, snapshot, validacion: validation };
}

/** Valida tanto filas legacy (solo operación) como filas con alcance explícito. */
function procedimientosV19ValidarResponsabilidades_(rows, operations, profiles) {
  const operationIds = new Set(operations.map(row => String(row.operacion_id || '')));
  const profileIds = new Set(profiles.map(row => String(row.perfil_proceso_id || '')));
  const keys = new Set();
  const meaningfulRows = (rows || []).filter(row => !procedimientosV19FilaResponsabilidadVacia_(row));
  meaningfulRows.forEach(row => {
    const operationId = String(row.operacion_id || '').trim();
    const action = String(row.accion || '').trim().toUpperCase();
    const role = String(row.rol_responsable || '').trim().toUpperCase();
    const scope = String(row.alcance_tipo || '').trim().toUpperCase();
    const scopeId = String(row.alcance_id || '').trim();
    const inheritedAction = String(row.hereda_de_accion || '').trim().toUpperCase();
    const legacy = procedimientosV19EsLegacyResponsabilidad_(row);
    if (!PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_.includes(action)) {
      throw new Error('ReglasResponsables contiene una acción no admitida: ' + (action || '(vacía)') + '.');
    }
    if (legacy) {
      if (!['RRHH', 'IT', 'GERENCIA', 'VARIABLE'].includes(role)) {
        throw new Error('ReglasResponsables contiene un rol no admitido para ' + action + '.');
      }
      if (typeof row.seleccion_manual !== 'boolean' || (row.seleccion_manual !== (role === 'VARIABLE'))) {
        throw new Error('ReglasResponsables tiene una combinación inválida de rol y selección manual para ' + action + '.');
      }
      if (role === 'VARIABLE' && action !== 'SOLICITAR_BAJA_EXTERNA' && action !== 'CONFIRMAR_BAJA_EXTERNA') {
        throw new Error('La selección manual solo está admitida para acciones de baja externa.');
      }
      if (!operationIds.has(operationId)) throw new Error('Regla legacy refiere una operación inexistente: ' + operationId + '.');
      // El campo activo se agregó al modelo explícito. En una fila legacy,
      // cuyo alcance sigue vacío, no tiene semántica y no invalida la regla.
      const key = 'LEGACY|' + operationId + '|' + action;
      if (keys.has(key)) throw new Error('ReglasResponsables contiene reglas legacy duplicadas para ' + operationId + ' / ' + action + '.');
      keys.add(key);
      return;
    }
    if (!['GENERAL', 'PERFIL', 'OPERACION'].includes(scope)) throw new Error('ReglasResponsables contiene un alcance inválido para ' + action + '.');
    if (typeof row.activo !== 'boolean') throw new Error('La regla explícita de ' + action + ' debe tener activo como booleano.');
    const hasRole = role !== '';
    const hasManual = row.seleccion_manual !== '' && row.seleccion_manual != null;
    if (inheritedAction && !PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_.includes(inheritedAction)) {
      throw new Error('ReglasResponsables hereda una acción inexistente para ' + action + ': ' + inheritedAction + '.');
    }
    if (inheritedAction && inheritedAction === action) throw new Error('ReglasResponsables no permite autorreferencia de acción: ' + action + '.');
    if (inheritedAction && (hasRole || hasManual)) throw new Error('La regla heredada de ' + action + ' no puede definir rol ni selección manual a la vez.');
    if (inheritedAction && row.activo !== true && row.activo !== false) throw new Error('La relación heredada de ' + action + ' debe tener activo como booleano.');
    if (hasRole && !['RRHH', 'IT', 'GERENCIA', 'VARIABLE'].includes(role)) {
      throw new Error('ReglasResponsables contiene un rol no admitido para ' + action + '.');
    }
    if (hasManual && typeof row.seleccion_manual !== 'boolean') {
      throw new Error('ReglasResponsables tiene un valor de selección manual inválido para ' + action + '.');
    }
    if (!hasRole && !hasManual && !inheritedAction) throw new Error('La regla explícita de ' + action + ' no modifica ningún atributo.');
    if (hasRole && hasManual && row.seleccion_manual !== (role === 'VARIABLE')) {
      throw new Error('ReglasResponsables tiene una combinación inválida de rol y selección manual para ' + action + '.');
    }
    if (role === 'VARIABLE' && action !== 'SOLICITAR_BAJA_EXTERNA' && action !== 'CONFIRMAR_BAJA_EXTERNA') {
      throw new Error('La selección manual solo está admitida para acciones de baja externa.');
    }
    if (scope === 'GENERAL' && (scopeId || operationId)) throw new Error('Una regla GENERAL no debe referir operación ni alcance_id.');
    if (scope === 'PERFIL' && (!profileIds.has(scopeId) || operationId)) throw new Error('La regla PERFIL refiere un perfil inexistente o contiene operación_id.');
    if (scope === 'OPERACION' && (!operationIds.has(scopeId) || (operationId && operationId !== scopeId))) throw new Error('La regla OPERACION refiere una operación inexistente o contradictoria.');
    const key = scope + '|' + scopeId + '|' + action;
    if (keys.has(key)) throw new Error('ReglasResponsables contiene reglas duplicadas para el mismo alcance y acción: ' + key + '.');
    keys.add(key);
  });
  const edges = new Map();
  meaningfulRows.filter(row => !procedimientosV19EsLegacyResponsabilidad_(row) && row.activo === true && String(row.hereda_de_accion || '').trim())
    .forEach(row => {
      const action = String(row.accion || '').trim().toUpperCase();
      if (!edges.has(action)) edges.set(action, new Set());
      edges.get(action).add(String(row.hereda_de_accion).trim().toUpperCase());
    });
  const visiting = new Set(), visited = new Set();
  const visit = action => {
    if (visiting.has(action)) throw new Error('ReglasResponsables contiene una herencia circular que incluye ' + action + '.');
    if (visited.has(action)) return;
    visiting.add(action);
    (edges.get(action) || []).forEach(visit);
    visiting.delete(action);
    visited.add(action);
  };
  edges.forEach((_targets, action) => visit(action));
  return { reglas: meaningfulRows.length, legacy: meaningfulRows.filter(procedimientosV19EsLegacyResponsabilidad_).length,
    explicitas: meaningfulRows.filter(row => !procedimientosV19EsLegacyResponsabilidad_(row)).length };
}

/** Una fila con solo checkboxes false no representa una regla configurada. */
function procedimientosV19FilaResponsabilidadVacia_(row) {
  if (!row || typeof row !== 'object') return false;
  const fields = ['operacion_id', 'accion', 'rol_responsable', 'alcance_tipo', 'alcance_id', 'hereda_de_accion'];
  if (fields.some(field => String(row[field] == null ? '' : row[field]).trim() !== '')) return false;
  return row.seleccion_manual !== true && row.activo !== true;
}

function procedimientosV19EsLegacyResponsabilidad_(row) {
  // Una fila sin acción nunca es legacy válida: puede ser el residuo de una
  // escritura incompleta y debe bloquear la resolución de forma explícita.
  return !!String(row && row.accion || '').trim() &&
    !String(row && row.alcance_tipo || '').trim() && !String(row && row.alcance_id || '').trim() &&
    !String(row && row.hereda_de_accion || '').trim();
}

/** Resuelve por atributo: las filas explícitas se fusionan GENERAL < PERFIL < OPERACION. */
function procedimientosV19ResolverResponsable_(input, operationId, action) {
  const operation = (input.operaciones || []).find(row => String(row.operacion_id) === String(operationId));
  if (!operation) throw new Error('No se encontró la operación para resolver responsable: ' + operationId + '.');
  if (operation.perfil_proceso_id && !(input.perfiles || []).some(row => row.perfil_proceso_id === operation.perfil_proceso_id && row.activo === true)) {
    throw new Error('El perfil de proceso de ' + operationId + ' no existe o está inactivo.');
  }
  const validation = procedimientosV19ValidarResponsabilidades_(input.reglas_responsables || [], input.operaciones || [], input.perfiles || []);
  const stack = new Set();
  const resolve = currentAction => {
    const normalizedAction = String(currentAction || '').trim().toUpperCase();
    if (stack.has(normalizedAction)) throw new Error('Herencia circular al resolver ' + normalizedAction + ' para ' + operationId + '.');
    stack.add(normalizedAction);
    const legacy = (input.reglas_responsables || []).find(row => procedimientosV19EsLegacyResponsabilidad_(row) &&
      String(row.operacion_id) === String(operationId) && String(row.accion || '').trim().toUpperCase() === normalizedAction);
    let role = legacy ? String(legacy.rol_responsable).trim().toUpperCase() : '';
    let manual = legacy ? legacy.seleccion_manual === true : null;
    let roleSource = legacy ? 'LEGACY_OPERACION' : '';
    let manualSource = legacy ? 'LEGACY_OPERACION' : '';
    let roleScopeId = legacy ? String(operationId) : '';
    let manualScopeId = legacy ? String(operationId) : '';
    let inheritedFrom = '';
    let inheritedScope = '';
    let baseAction = normalizedAction;
    const scopes = [
      { tipo: 'GENERAL', id: '' },
      { tipo: 'PERFIL', id: String(operation.perfil_proceso_id || '') },
      { tipo: 'OPERACION', id: String(operationId) }
    ];
    for (const scope of scopes) {
      if (scope.tipo === 'PERFIL' && !scope.id) continue;
      const match = (input.reglas_responsables || []).find(row =>
        !procedimientosV19EsLegacyResponsabilidad_(row) &&
        String(row.alcance_tipo || '').trim().toUpperCase() === scope.tipo &&
        String(row.alcance_id || '').trim() === scope.id &&
        String(row.accion || '').trim().toUpperCase() === normalizedAction && row.activo === true
      );
      if (!match) continue;
      const sourceAction = String(match.hereda_de_accion || '').trim().toUpperCase();
      if (sourceAction) {
        const source = resolve(sourceAction);
        role = source.rol;
        manual = source.seleccion_manual;
        roleSource = source.origen_rol;
        manualSource = source.origen_seleccion_manual;
        roleScopeId = source.alcance_id;
        manualScopeId = source.alcance_id;
        inheritedFrom = sourceAction;
        inheritedScope = scope.tipo;
        baseAction = source.accion_base || sourceAction;
        continue;
      }
      const configuredRole = String(match.rol_responsable || '').trim().toUpperCase();
      const configuredManual = match.seleccion_manual;
      if (configuredRole) {
        role = configuredRole;
        roleSource = scope.tipo;
        roleScopeId = scope.id;
        inheritedFrom = '';
        inheritedScope = '';
        baseAction = normalizedAction;
      }
      if (configuredManual !== '' && configuredManual != null) { manual = configuredManual === true; manualSource = scope.tipo; manualScopeId = scope.id; }
    }
    stack.delete(normalizedAction);
    if (!role || manual == null) throw new Error('No existe una resolución completa de responsable para ' + normalizedAction + ' en ' + operationId + '.');
    if (manual !== (role === 'VARIABLE')) throw new Error('La resolución efectiva combina rol y selección manual incompatibles para ' + normalizedAction + ' en ' + operationId + '.');
    const origin = inheritedFrom ? 'HEREDADA:' + inheritedScope : (roleSource === manualSource ? roleSource : 'MIXTO');
    return { accion: normalizedAction, accion_base: baseAction, rol: role, seleccion_manual: manual, origen: origin,
      origen_rol: roleSource, origen_seleccion_manual: manualSource, hereda_de_accion: inheritedFrom,
      alcance_id: roleScopeId || manualScopeId, regla: { rol_responsable: role, seleccion_manual: manual }, validacion: validation };
  };
  return resolve(action);
}

function procedimientosV19ResolverResponsableContexto_(ctx, operationId, action) {
  return procedimientosV19ResolverResponsable_({
    operaciones: ctxLeerTablaV18_(ctx, 'Operaciones'),
    perfiles: ctxLeerTablaV18_(ctx, 'PerfilesProceso'),
    reglas_responsables: ctxLeerTablaV18_(ctx, 'ReglasResponsables')
  }, operationId, action);
}

/** Propone filas por alcance a partir de la configuración legacy sin editarla. */
function procedimientosV19PlanificarNormalizacionResponsables_(input) {
  const operations = input.operaciones || [];
  const profiles = input.perfiles || [];
  const rows = input.reglas_responsables || [];
  procedimientosV19ValidarResponsabilidades_(rows, operations, profiles);
  const byKey = new Map();
  rows.filter(procedimientosV19EsLegacyResponsabilidad_).forEach(row => {
    byKey.set(String(row.operacion_id) + '|' + String(row.accion), row);
  });
  const explicit = new Map();
  rows.filter(row => !procedimientosV19EsLegacyResponsabilidad_(row)).forEach(row => {
    explicit.set(String(row.alcance_tipo).trim().toUpperCase() + '|' + String(row.alcance_id || '').trim() + '|' + String(row.accion).trim().toUpperCase(), row);
  });
  const proposed = [];
  const errors = [];
  let targetCount = 0;
  const profileIds = Array.from(new Set(operations.map(op => String(op.perfil_proceso_id || '')).filter(Boolean)));
  profileIds.forEach(profileId => {
    const members = operations.filter(op => String(op.perfil_proceso_id || '') === profileId);
    if (!profiles.some(profile => profile.perfil_proceso_id === profileId && profile.activo === true)) {
      errors.push('Perfil inexistente o inactivo: ' + profileId);
      return;
    }
    PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_.forEach(action => {
      const memberRules = members.map(op => ({ op, rule: byKey.get(op.operacion_id + '|' + action) }));
      if (memberRules.some(item => !item.rule)) {
        errors.push('No hay una regla legacy única para cada operación de ' + profileId + ' / ' + action + '.');
        return;
      }
      const signature = item => String(item.rule.rol_responsable).trim().toUpperCase() + '|' + (item.rule.seleccion_manual === true);
      const same = memberRules.every(item => signature(item) === signature(memberRules[0]));
      const targets = same
        ? [{ scope: 'PERFIL', id: profileId, operationId: '', rule: memberRules[0].rule }]
        : memberRules.map(item => ({ scope: 'OPERACION', id: item.op.operacion_id, operationId: item.op.operacion_id, rule: item.rule }));
      targets.forEach(target => {
        targetCount++;
        const key = target.scope + '|' + target.id + '|' + action;
        const current = explicit.get(key);
        if (current) {
          const matches = String(current.rol_responsable).trim().toUpperCase() === String(target.rule.rol_responsable).trim().toUpperCase() &&
            current.seleccion_manual === target.rule.seleccion_manual && current.activo === true;
          if (!matches) errors.push('La regla explícita existente contradice el valor legacy de ' + key + '.');
          return;
        }
        proposed.push({
          operacion_id: target.operationId,
          accion: action,
          rol_responsable: String(target.rule.rol_responsable).trim().toUpperCase(),
          seleccion_manual: target.rule.seleccion_manual === true,
          alcance_tipo: target.scope,
          alcance_id: target.id,
          activo: true
        });
      });
    });
  });
  return {
    solo_lectura: true,
    reglas_legacy: rows.filter(procedimientosV19EsLegacyResponsabilidad_).length,
    reglas_explicitas_existentes: explicit.size,
    cantidad_objetivo: targetCount,
    filas_propuestas: proposed,
    cantidad_propuesta: proposed.length,
    errores: errors,
    aplicable_sin_conflictos: errors.length === 0
  };
}

function procedimientosV19LeerDatosResponsables_(ctx) {
  return {
    operaciones: ctxLeerTablaV18_(ctx, 'Operaciones'),
    perfiles: ctxLeerTablaV18_(ctx, 'PerfilesProceso'),
    reglas_responsables: ctxLeerTablaV18_(ctx, 'ReglasResponsables')
  };
}

/** Compara la matriz legacy con la configuración que resultaría de agregar las filas explícitas. */
function procedimientosV19ComprobarEquivalenciaNormalizacion_(input, proposedRows) {
  const legacyRows = (input.reglas_responsables || []).filter(procedimientosV19EsLegacyResponsabilidad_);
  const candidateRows = (input.reglas_responsables || []).concat(proposedRows || []);
  const errors = [];
  try {
    procedimientosV19ValidarResponsabilidades_(candidateRows, input.operaciones || [], input.perfiles || []);
  } catch (error) {
    errors.push(String(error.message || error));
  }
  const baseline = Object.assign({}, input, { reglas_responsables: legacyRows });
  const candidate = Object.assign({}, input, { reglas_responsables: candidateRows });
  const comparisons = [];
  (input.operaciones || []).forEach(operation => PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_.forEach(action => {
    try {
      const before = procedimientosV19ResolverResponsable_(baseline, operation.operacion_id, action);
      const after = procedimientosV19ResolverResponsable_(candidate, operation.operacion_id, action);
      const equal = before.rol === after.rol && before.seleccion_manual === after.seleccion_manual;
      comparisons.push({ operacion_id: operation.operacion_id, accion: action, equivalente: equal,
        rol_anterior: before.rol, seleccion_manual_anterior: before.seleccion_manual,
        rol_resultante: after.rol, seleccion_manual_resultante: after.seleccion_manual });
      if (!equal) errors.push('La normalización cambiaría la responsabilidad de ' + operation.operacion_id + ' / ' + action + '.');
    } catch (error) {
      errors.push(operation.operacion_id + ' / ' + action + ': ' + String(error.message || error));
    }
  }));
  if (comparisons.length !== 42) errors.push('Se esperaban 42 combinaciones operación/acción; se comprobaron ' + comparisons.length + '.');
  if (legacyRows.length !== 42) errors.push('Se esperaban conservar 42 reglas legacy; se encontraron ' + legacyRows.length + '.');
  return { errores: errors, comparaciones: comparisons, reglas_legacy: legacyRows.length,
    responsabilidades_comprobadas: comparisons.length };
}

/** Acción administrativa manual. No se invoca desde el instalador ni desde la Web App. */
function aplicarNormalizacionResponsablesV19() {
  authExigirAdminGlobal_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    const error = new Error('No se pudo adquirir el lock para normalizar responsabilidades.');
    Logger.log(JSON.stringify({ ok: false, etapa: 'LOCK', error: error.message }));
    throw error;
  }
  try {
    const ctx = ctxCrearV18_();
    if (procedimientosV19FlagActivo_(ctx)) throw new Error('La normalización requiere PROCEDIMIENTOS_V19_ACTIVO=NO.');
    const input = procedimientosV19LeerDatosResponsables_(ctx);
    const plan = procedimientosV19PlanificarNormalizacionResponsables_(input);
    if (plan.errores.length || !plan.aplicable_sin_conflictos || plan.cantidad_objetivo !== 24) {
      throw new Error('Normalización cancelada por conflictos: ' + plan.errores.join(' | '));
    }
    const equivalence = procedimientosV19ComprobarEquivalenciaNormalizacion_(input, plan.filas_propuestas);
    if (equivalence.errores.length) throw new Error('Normalización cancelada: no se garantiza equivalencia: ' + equivalence.errores.join(' | '));

    const legacyBefore = input.reglas_responsables.filter(procedimientosV19EsLegacyResponsabilidad_)
      .map(row => DB.ReglasResponsables.map(column => row[column] == null ? '' : row[column]));
    if (plan.cantidad_propuesta) {
      const sheet = ctxHojaV18_(ctx, 'ReglasResponsables');
      const values = plan.filas_propuestas.map(row => DB.ReglasResponsables.map(column => row[column] == null ? '' : row[column]));
      sheet.getRange(sheet.getLastRow() + 1, 1, values.length, DB.ReglasResponsables.length).setValues(values);
    }

    // Releer con contexto nuevo: no verificar contra las tablas cacheadas antes del append.
    const verifyCtx = ctxCrearV18_();
    if (procedimientosV19FlagActivo_(verifyCtx)) throw new Error('Verificación fallida: el flag de procedimientos cambió durante la operación.');
    const verifiedInput = procedimientosV19LeerDatosResponsables_(verifyCtx);
    const verifiedValidation = procedimientosV19ValidarResponsabilidades_(verifiedInput.reglas_responsables,
      verifiedInput.operaciones, verifiedInput.perfiles);
    const legacyAfter = verifiedInput.reglas_responsables.filter(procedimientosV19EsLegacyResponsabilidad_)
      .map(row => DB.ReglasResponsables.map(column => row[column] == null ? '' : row[column]));
    if (JSON.stringify(legacyBefore) !== JSON.stringify(legacyAfter)) throw new Error('Verificación fallida: las filas legacy cambiaron. No se intentó revertir; inspeccione las filas agregadas antes de reintentar.');
    const postPlan = procedimientosV19PlanificarNormalizacionResponsables_(verifiedInput);
    if (postPlan.errores.length || postPlan.cantidad_propuesta !== 0 || postPlan.cantidad_objetivo !== 24) {
      throw new Error('Verificación fallida: quedan reglas por aplicar o conflictos. Puede volver a ejecutar tras revisar el estado persistido.');
    }
    const postEquivalence = procedimientosV19ComprobarEquivalenciaNormalizacion_(verifiedInput, []);
    if (postEquivalence.errores.length) throw new Error('Verificación fallida de equivalencia: ' + postEquivalence.errores.join(' | '));
    const summary = { ok: true, solo_admin_global: true, modelo_activo: false,
      filas_agregadas: plan.cantidad_propuesta, reglas_legacy_conservadas: verifiedValidation.legacy,
      reglas_explicitas_para_normalizacion: postPlan.cantidad_objetivo, reglas_explicitas_totales: verifiedValidation.explicitas,
      responsabilidades_equivalentes: postEquivalence.responsabilidades_comprobadas,
      seleccion_manual_preservada: postEquivalence.comparaciones.filter(row => row.rol_resultante === 'VARIABLE' && row.seleccion_manual_resultante).length,
      duplicados: 0, escrituras: plan.cantidad_propuesta > 0 ? 1 : 0 };
    Logger.log(JSON.stringify(summary));
    return summary;
  } catch (error) {
    Logger.log(JSON.stringify({ ok: false, etapa: 'NORMALIZACION', error: String(error && error.message || error) }));
    throw error;
  } finally {
    lock.releaseLock();
  }
}

/** Diagnóstico acotado de solo lectura; incluye resolución y procedencia. */
function diagnosticarResponsabilidadesV19() {
  authExigirAdminGlobal_();
  const ctx = ctxCrearV18_();
  const input = procedimientosV19LeerDatosResponsables_(ctx);
  let validation = { reglas: input.reglas_responsables.length, legacy: 0, explicitas: 0 };
  const errors = [];
  try { validation = procedimientosV19ValidarResponsabilidades_(input.reglas_responsables, input.operaciones, input.perfiles); }
  catch (error) { errors.push(String(error.message || error)); }
  const effective = [];
  let active = false;
  try { active = procedimientosV19FlagActivo_(ctx); }
  catch (error) { errors.push(String(error.message || error)); }
  const runtimeInput = active ? input : Object.assign({}, input, {
    reglas_responsables: input.reglas_responsables.filter(procedimientosV19EsLegacyResponsabilidad_)
  });
  if (!errors.length) input.operaciones.forEach(operation => {
    PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_.forEach(action => {
      try {
        const result = procedimientosV19ResolverResponsable_(runtimeInput, operation.operacion_id, action);
        effective.push({ operacion_id: operation.operacion_id, accion: action, rol: result.rol,
          seleccion_manual: result.seleccion_manual, origen: result.origen,
          origen_rol: result.origen_rol, origen_seleccion_manual: result.origen_seleccion_manual,
          alcance_id: result.alcance_id });
      } catch (error) { errors.push(operation.operacion_id + ' / ' + action + ': ' + String(error.message || error)); }
    });
  });
  const warnings = [];
  if (!active) warnings.push('PROCEDIMIENTOS_V19_ACTIVO=NO: se conserva la matriz legacy; el motor configurable no está habilitado.');
  if (!validation.explicitas) warnings.push('No hay reglas explícitas; la normalización administrativa está pendiente y las 42 reglas legacy siguen siendo la fuente de respaldo.');
  else warnings.push('Las reglas explícitas se validan, pero no gobiernan la resolución mientras el feature flag esté en NO.');
  const result = { solo_lectura: true, modelo_activo: active,
    perfiles: input.perfiles.length, operaciones: input.operaciones.length,
    reglas_analizadas: validation.reglas, reglas_legacy: validation.legacy,
    reglas_explicitas: validation.explicitas, responsables_efectivos: effective,
    errores: errors, advertencias: warnings };
  const compact = {
    solo_lectura: result.solo_lectura,
    modelo_activo: result.modelo_activo,
    perfiles: result.perfiles,
    operaciones: result.operaciones,
    reglas_analizadas: result.reglas_analizadas,
    reglas_legacy: result.reglas_legacy,
    reglas_explicitas: result.reglas_explicitas,
    responsables_efectivos: effective.map(item => ({
      operacion_id: item.operacion_id,
      accion: item.accion,
      rol: item.rol,
      manual: item.seleccion_manual,
      origen: item.origen === 'LEGACY_OPERACION' ? 'LEGACY' : item.origen + (item.alcance_id ? ':' + item.alcance_id : ''),
      origen_rol: item.origen_rol,
      origen_seleccion_manual: item.origen_seleccion_manual
    })),
    errores: errors,
    advertencias: result.advertencias
  };
  Logger.log(JSON.stringify(compact));
  return result;
}

/** Diagnóstico manual del plan de normalización; no escribe ni cambia el flag. */
function previsualizarNormalizacionResponsablesV19() {
  authExigirAdminGlobal_();
  const ctx = ctxCrearV18_();
  const result = procedimientosV19PlanificarNormalizacionResponsables_(procedimientosV19LeerDatosResponsables_(ctx));
  Logger.log(JSON.stringify({ solo_lectura: true, cantidad_propuesta: result.cantidad_propuesta,
    errores: result.errores, aplicable_sin_conflictos: result.aplicable_sin_conflictos,
    filas_propuestas: result.filas_propuestas }));
  return result;
}

function procedimientosV19EvaluarContexto_(ctx, datos, plantillasBase, contexto) {
  const result = procedimientosV19EvaluarPlantillas_({
    datos,
    contexto,
    operaciones: ctxLeerTablaV18_(ctx, 'Operaciones'),
    perfiles: ctxLeerTablaV18_(ctx, 'PerfilesProceso'),
    ajustes: ctxLeerTablaV18_(ctx, 'AjustesPlantillas'),
    hitos: ctxLeerTablaV18_(ctx, 'ReglasHitos'),
    reglas_responsables: ctxLeerTablaV18_(ctx, 'ReglasResponsables'),
    sistemas: ctxLeerTablaV18_(ctx, 'Sistemas'),
    plantillas: plantillasBase
  });
  return result;
}

/** Diagnóstico administrativo, de solo lectura; no crea movimientos ni tareas. */
function diagnosticarConfiguracionProcedimientosV19() {
  authExigirAdminGlobal_();
  const ctx = ctxCrearV18_();
  const input = {
    operaciones: ctxLeerTablaV18_(ctx, 'Operaciones'),
    perfiles: ctxLeerTablaV18_(ctx, 'PerfilesProceso'),
    ajustes: ctxLeerTablaV18_(ctx, 'AjustesPlantillas'),
    hitos: ctxLeerTablaV18_(ctx, 'ReglasHitos'),
    responsables: ctxLeerTablaV18_(ctx, 'ReglasResponsables'),
    sistemas: ctxLeerTablaV18_(ctx, 'Sistemas')
  };
  const validation = procedimientosV19ValidarReglas_(input);
  const activo = procedimientosV19FlagActivo_(ctx);
  const result = {
    solo_lectura: true,
    modelo_activo: activo,
    perfiles: input.perfiles.map(p => ({ perfil_proceso_id: p.perfil_proceso_id, codigo: p.codigo, nombre: p.nombre, activo: p.activo === true })),
    operaciones: input.operaciones.map(op => {
      const profile = input.perfiles.find(p => p.perfil_proceso_id === op.perfil_proceso_id && p.activo === true);
      const scopes = [
        { tipo: 'GENERAL', id: '' },
        { tipo: 'PERFIL', id: op.perfil_proceso_id || '' },
        { tipo: 'OPERACION', id: op.operacion_id }
      ];
      const scopeMatches = row => scopes.some(scope => scope.tipo === row.alcance_tipo && scope.id === String(row.alcance_id || ''));
      return {
        operacion_id: op.operacion_id,
        perfil_proceso_id: op.perfil_proceso_id || '',
        perfil_nombre: profile ? profile.nombre : '',
        vinculo_valido: !!profile,
        ajustes: ['ONBOARDING', 'OFFBOARDING'].reduce((resultByType, type) => {
          resultByType[type] = input.ajustes.filter(row => row.activo === true && row.tipo_movimiento === type && scopeMatches(row))
            .sort((a, b) => scopes.findIndex(s => s.tipo === a.alcance_tipo && s.id === String(a.alcance_id || '')) - scopes.findIndex(s => s.tipo === b.alcance_tipo && s.id === String(b.alcance_id || '')))
            .map(row => ({ alcance_tipo: row.alcance_tipo, ajuste_id: row.ajuste_id, accion: row.accion, codigo_tarea: row.codigo_tarea }));
          return resultByType;
        }, {}),
        reglas_hito: input.hitos.filter(row => row.activo === true && row.tipo_movimiento === 'OFFBOARDING' && scopeMatches(row))
          .sort((a, b) => scopes.findIndex(s => s.tipo === a.alcance_tipo && s.id === String(a.alcance_id || '')) - scopes.findIndex(s => s.tipo === b.alcance_tipo && s.id === String(b.alcance_id || '')) || Number(a.orden) - Number(b.orden))
          .map(row => ({ alcance_tipo: row.alcance_tipo, hito_codigo: row.hito_codigo, condicion_codigo: row.condicion_codigo, rol_aprobador: row.rol_aprobador, aprobacion_requerida: row.aprobacion_requerida, orden: Number(row.orden) })),
        responsabilidades_actuales: input.responsables.filter(row => row.operacion_id === op.operacion_id)
          .map(row => ({ accion: row.accion, rol_responsable: row.rol_responsable, seleccion_manual: row.seleccion_manual === true }))
      };
    }),
    ajustes_activos: validation.ajustes_activos,
    reglas_hito_activas: validation.hitos_activos,
    advertencias: [
      validation.hitos_activos ? '' : 'No hay reglas de hitos configuradas.',
      'Las reglas CONTINUIDAD_CUENTA gobiernan únicamente la autorización de los servicios internos de continuidad; no implementan cierres de offboarding.',
      'Los servicios internos de continuidad todavía no están conectados a la Web App; la mutación permanece bloqueada mientras PROCEDIMIENTOS_V19_ACTIVO=NO.'
    ].filter(Boolean)
  };
  Logger.log(JSON.stringify(result, null, 2));
  return result;
}
