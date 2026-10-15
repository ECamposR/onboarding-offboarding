/** Configuración declarativa de procedimientos V1.9. No ejecuta código de Sheets. */

const PROCEDIMIENTOS_V19_HITOS_ = Object.freeze([
  'ASEGURAR_CUENTAS',
  'RESPALDAR_DATOS',
  'TRANSFERIR_RESPONSABILIDADES',
  'RESOLVER_ACTIVOS',
  'SOLICITAR_BAJA_FRANQUICIANTE',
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
  'OBLIGACIONES_FINALES_RESUELTAS'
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
    if (!row.regla_hito_id || !['GENERAL', 'PERFIL', 'OPERACION'].includes(scope) || !['ONBOARDING', 'OFFBOARDING'].includes(String(row.tipo_movimiento || '').toUpperCase())) throw new Error(label + ': alcance y tipo de movimiento inválidos.');
    if (milestoneIds.has(String(row.regla_hito_id))) throw new Error(label + ': identificador duplicado.');
    milestoneIds.add(String(row.regla_hito_id));
    if ((scope === 'GENERAL' && scopeId) || (scope === 'PERFIL' && !profileIds.has(scopeId)) || (scope === 'OPERACION' && !operationIds.has(scopeId))) throw new Error(label + ': referencia de alcance inválida.');
    if (!PROCEDIMIENTOS_V19_HITOS_.includes(row.hito_codigo) || !PROCEDIMIENTOS_V19_CONDICIONES_HITO_.includes(row.condicion_codigo) || !['RRHH', 'IT', 'GERENCIA', 'ADMIN'].includes(row.rol_aprobador)) throw new Error(label + ': hito, condición o rol no admitido.');
    if (typeof row.aprobacion_requerida !== 'boolean' || !Number.isInteger(Number(row.orden)) || Number(row.orden) < 1) throw new Error(label + ': aprobación requerida y orden deben ser válidos.');
    const logicalKey = [scope, scopeId, row.tipo_movimiento, row.hito_codigo, row.condicion_codigo, row.rol_aprobador].join('|');
    if (milestoneKeys.has(logicalKey)) throw new Error(label + ': hito, condición y rol duplican una regla del mismo alcance.');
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
  const rules = (input.reglas_responsables || []).filter(row => row.operacion_id === operationId);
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
      const matches = rules.filter(rule => rule.accion === row.regla_responsable);
      if (matches.length !== 1) throw new Error('No existe una regla de responsable única para ' + row.regla_responsable + ' en ' + operationId + '.');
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
      'Las reglas de hitos son declarativas y se validan, pero todavía no gobiernan el cierre de offboarding; ese flujo requiere una integración completa posterior.',
      'El seguimiento de continuidad de cuentas aún no tiene registro operativo ni acciones en esta fase.'
    ].filter(Boolean)
  };
  Logger.log(JSON.stringify(result, null, 2));
  return result;
}
