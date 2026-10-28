
/**
 * ============================================================
 * ONBOARDING / OFFBOARDING
 * INSTALADOR DE BASE DE DATOS
 * Versión: 1.7.0
 * ============================================================
 *
 * Ejecutar desde Apps Script vinculado a un Spreadsheet vacío.
 *
 * Función de instalación:
 * instalarBaseDatos()
 *
 * Función de verificación:
 * verificarInstalacion()
 *
 * IMPORTANTE:
 * - No almacena contraseñas ni credenciales.
 * - No utiliza integraciones externas.
 * - No elimina datos existentes.
 * - No duplica registros al ejecutarse nuevamente.
 * - No crea movimientos ni empleados ficticios.
 */

const DB_VERSION = '1.7.0';

const DB = {

  Operaciones: [
    'operacion_id',
    'pais',
    'nombre',
    'zona_horaria',
    'activa',
    'perfil_proceso_id'
  ],

  Usuarios: [
    'email',
    'nombre',
    'activo',
    'usuario_id'
  ],

  Permisos: [
    'email',
    'rol',
    'operacion_id'
  ],

  Catalogos: [
    'tipo',
    'codigo',
    'nombre',
    'codigo_padre',
    'activo'
  ],

  Personas: [
    'persona_id',
    'nombre_completo',
    'correo_corporativo',
    'estado_laboral',
    'jefe_inmediato_usuario_id',
    'jefatura_actualizado_por',
    'jefatura_actualizada_at',
    'jefatura_ultima_auditoria_id',
    'jefatura_ultima_anterior_id',
    'jefatura_ultima_motivo'
  ],

  Movimientos: [
    'movimiento_id',
    'codigo',
    'persona_id',
    'tipo',
    'operacion_id',
    'departamento_id',
    'puesto_id',
    'perfil',
    'jefatura_email',
    'rrhh_email',
    'it_email',
    'fecha_efectiva',
    'registrado_at',
    'creado_por',
    'estado',
    'ticket_referencia',
    'cerrado_at',
    'observaciones',
    'estado_incorporacion',
    'fecha_incorporacion_real',
    'incorporacion_confirmada_por',
    'incorporacion_confirmada_at',
    'motivo_cancelacion',
    'detalle_cancelacion',
    'cancelacion_solicitada_por',
    'cancelacion_solicitada_at',
    'perfil_proceso_id',
    'procedimiento_snapshot_json',
    'jefe_inmediato_usuario_id_snapshot',
    'jefe_inmediato_email_snapshot',
    'jefatura_verificacion_estado',
    'jefatura_autorizador_actual_usuario_id',
    'jefatura_reasignada_por',
    'jefatura_reasignada_at',
    'jefatura_reasignacion_motivo',
    'jefatura_ultima_auditoria_id',
    'jefatura_ultima_auditoria_anterior_json',
    'jefatura_ultima_auditoria_nuevo_json',
    'fecha_salida_real_confirmada',
    'salida_efectiva_confirmada_por_usuario_id',
    'salida_efectiva_confirmada_por_email',
    'salida_efectiva_confirmada_at'
  ],

  Tareas: [
    'tarea_id',
    'movimiento_id',
    'plantilla_id',
    'origen',
    'codigo_catalogo',
    'descripcion',
    'categoria',
    'sistema_id',
    'responsable_rol',
    'responsable_email',
    'obligatoria',
    'critica_preingreso',
    'fecha_limite',
    'estado',
    'motivo_bloqueo',
    'observaciones',
    'creado_at',
    'creado_por',
    'completado_at',
    'completado_por'
  ],

  Plantillas: [
    'plantilla_id',
    'codigo',
    'version',
    'tipo_movimiento',
    'descripcion',
    'categoria',
    'pais',
    'operacion_id',
    'departamento_id',
    'puesto_id',
    'perfil',
    'regla_responsable',
    'momento',
    'obligatoria',
    'critica_preingreso',
    'desfase_dias',
    'dependencia_codigo',
    'sistema_id',
    'condicion',
    'activa'
  ],

  PerfilesProceso: [
    'perfil_proceso_id',
    'codigo',
    'nombre',
    'descripcion',
    'activo'
  ],

  AjustesPlantillas: [
    'ajuste_id',
    'alcance_tipo',
    'alcance_id',
    'tipo_movimiento',
    'accion',
    'codigo_tarea',
    'atributos_json',
    'activo',
    'comentario'
  ],

  ReglasResponsables: [
    'operacion_id',
    'accion',
    'rol_responsable',
    'seleccion_manual',
    'alcance_tipo',
    'alcance_id',
    'activo',
    'hereda_de_accion'
  ],

  ReglasHitos: [
    'regla_hito_id',
    'alcance_tipo',
    'alcance_id',
    'tipo_movimiento',
    'hito_codigo',
    'condicion_codigo',
    'rol_aprobador',
    'aprobacion_requerida',
    'orden',
    'activo',
    'comentario',
    'sistema_id'
  ],

  ReglasProveedor: [
    'regla_proveedor_id',
    'alcance_tipo',
    'alcance_id',
    'proveedor_codigo',
    'aplicable',
    'sistemas_ids_json',
    'activo',
    'comentario'
  ],

  SolicitudesBajaExterna: [
    'solicitud_id', 'movimiento_id', 'persona_id', 'operacion_id', 'proveedor_codigo',
    'sistemas_ids_json', 'estado_ticket', 'referencia_externa', 'solicitado_at', 'solicitado_por',
    'decision_redireccion', 'destinatario_id', 'destinatario_email', 'observaciones_redireccion',
    'observaciones_ticket', 'estado_baja_externa', 'baja_confirmada_at', 'baja_confirmada_por',
    'estado_redireccion', 'redireccion_confirmada_at', 'redireccion_confirmada_por',
    'riesgos_accesos_no_asegurados_json', 'incidencia_actual', 'creado_at', 'creado_por',
    'actualizado_at', 'actualizado_por', 'ultima_accion', 'ultima_auditoria_id',
    'ultima_auditoria_accion', 'ultima_auditoria_anterior_json', 'ultima_auditoria_nuevo_json',
    'ultima_auditoria_motivo'
  ],

  Sistemas: [
    'sistema_id',
    'nombre',
    'administracion',
    'activo'
  ],

  Accesos: [
    'acceso_id',
    'persona_id',
    'sistema_id',
    'usuario_sistema',
    'estado',
    'movimiento_alta_id',
    'fecha_alta',
    'movimiento_baja_id',
    'fecha_revocacion',
    'confirmado_por',
    'movimiento_cancelacion_id'
  ],

  ContinuidadAccesos: [
    'continuidad_id',
    'movimiento_baja_id',
    'acceso_id',
    'persona_id',
    'operacion_id',
    'sistema_id',
    'estado_acceso_origen',
    'movimiento_alta_origen_id',
    'estado_aseguramiento',
    'actuacion_seguridad',
    'asegurado_por',
    'asegurado_at',
    'estado_continuidad',
    'autorizacion_requerida',
    'rol_aprobador',
    'regla_hito_id',
    'alcance_regla_tipo',
    'alcance_regla_id',
    'estado_autorizacion',
    'solicitud_tipo',
    'custodio_email',
    'custodio_propuesto_email',
    'justificacion',
    'proxima_revision',
    'proxima_revision_propuesta',
    'solicitada_por',
    'solicitada_at',
    'decidida_por',
    'decidida_at',
    'motivo_decision',
    'liberada_por',
    'liberada_at',
    'destino_final',
    'destino_final_propuesto',
    'destino_final_estado',
    'creado_por',
    'creado_at',
    'actualizado_por',
    'actualizado_at',
    'ultima_accion',
    'ultimo_estado_anterior',
    'ultima_auditoria_id',
    'ultima_auditoria_accion',
    'ultima_auditoria_anterior_json',
    'ultima_auditoria_nuevo_json',
    'ultima_auditoria_motivo',
    'aprobador_esperado_usuario_id',
    'aprobador_esperado_email'
  ],

  Activos: [
    'asignacion_id',
    'persona_id',
    'tipo_activo',
    'identificador',
    'descripcion',
    'fecha_asignacion',
    'movimiento_alta_id',
    'estado',
    'fecha_devolucion',
    'devolucion_confirmada_por',
    'movimiento_cancelacion_id'
  ],

  Auditoria: [
    'evento_id',
    'fecha_hora',
    'usuario',
    'entidad',
    'entidad_id',
    'accion',
    'valor_anterior',
    'valor_nuevo',
    'motivo'
  ],

  Notificaciones: [
    'notificacion_id',
    'evento_id',
    'movimiento_id',
    'evento_codigo',
    'destinatario',
    'canal',
    'modo',
    'estado',
    'intentos',
    'creado_at',
    'procesando_at',
    'enviado_at',
    'clave_deduplicacion',
    'error'
  ],

  Audiencias: ['audiencia_id', 'codigo', 'nombre', 'descripcion', 'activo', 'creado_en', 'actualizado_en'],
  MiembrosAudiencia: ['miembro_id', 'audiencia_id', 'nombre', 'email', 'alcance_tipo', 'operacion_id', 'activo', 'creado_en', 'actualizado_en'],
  ReglasNotificacion: ['regla_id', 'evento_codigo', 'destinatario_tipo', 'destinatario_ref', 'operacion_id', 'canal', 'activo', 'comentario', 'creado_en', 'actualizado_en'],
  EventosNotificacion: ['evento_id', 'evento_codigo', 'movimiento_id', 'operacion_id', 'tarea_id', 'alerta_id', 'datos_json', 'dedupe_key', 'estado', 'intentos', 'creado_en', 'procesado_en', 'ultimo_error', 'origen'],

  DiasNoLaborales: ['dia_no_laboral_id', 'fecha', 'operacion_id', 'descripcion', 'activo', 'creado_en', 'actualizado_en'],
  Alertas: ['alerta_id', 'tipo_alerta', 'movimiento_id', 'tarea_id', 'operacion_id', 'condition_key', 'fecha_objetivo', 'estado', 'detectada_en', 'ultima_evaluacion_en', 'resuelta_en', 'evento_id'],

  Configuracion: [
    'clave',
    'valor',
    'descripcion'
  ]

};


/**
 * ============================================================
 * 1. INSTALACIÓN PRINCIPAL
 * ============================================================
 */

function instalarBaseDatos() {

  const lock = LockService.getScriptLock();

  if (!lock.tryLock(30000)) {
    throw new Error(
      'Ya existe otra instalación en ejecución.'
    );
  }

  try {

    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (!ss) {
      throw new Error(
        'El proyecto debe estar vinculado a un Google Sheet.'
      );
    }

    // Preflight completo: clasifica todas las hojas sin escribir. Las únicas
    // diferencias legacy admitidas son las migraciones explícitas y seguras.
    const planMigraciones = verificarDestino_(ss);

    // Aplicar migraciones reconocidas solo después de validar el destino entero.
    planMigraciones.forEach(migracion => migracion());

    // La validación estricta final confirma el esquema actual antes de preparar.
    verificarDestinoEstrictamente_(ss);
    instaladorVerificarIdentidadesJefaturaV19_(ss);

    // Crear estructura.
    Object.entries(DB).forEach(([nombre, columnas]) => {
      prepararHoja_(ss, nombre, columnas);
    });

    // Cargar información inicial.
    cargarOperaciones_(ss);
    cargarCatalogos_(ss);
    cargarSistemas_(ss);
    cargarResponsables_(ss);
    cargarPlantillas_(ss);
    cargarConfiguracion_(ss);
    asegurarConfiguracionNotificacionV19_(ss);
    asegurarConfiguracionEmailPruebaV19_(ss);
    cargarAudienciasNotificacionV19_(ss);
    asegurarConfiguracionAlertasV19_(ss);
    asegurarConfiguracionEstadosFechaV19_(ss);
    asegurarConfiguracionProcedimientosV19_(ss);
    cargarPerfilesProcesoV19_(ss);
    asegurarVinculosPerfilesProcesoV19_(ss);

    // Actualizar primero las validaciones heredadas de evento_codigo: una
    // hoja V1.9-D aún puede rechazar los eventos nuevos al insertar semillas.
    aplicarValidaciones_(ss);
    cargarReglasNotificacionV19_(ss);

    // Publicar la versión solo cuando todas las fases de instalación terminaron.
    instaladorActualizarVersionDB_(ss);

    SpreadsheetApp.flush();

    Logger.log(
      'INSTALACIÓN COMPLETADA CORRECTAMENTE'
    );

    Logger.log(
      'Versión: ' + DB_VERSION
    );

    Logger.log(ss.getUrl());

    ss.toast(
      'Base de datos instalada correctamente.',
      'Onboarding / Offboarding',
      8
    );

  } finally {

    lock.releaseLock();

  }

}


/**
 * ============================================================
 * 2. PROTECCIÓN DEL ARCHIVO DESTINO
 * ============================================================
 */

function verificarDestino_(ss) {

  const nombres = Object.keys(DB);

  const desconocidas = ss.getSheets().filter(sh =>
    !nombres.includes(sh.getName())
  );

  // Solo se admite una pestaña inicial vacía.
  if (desconocidas.length > 1) {
    throw new Error(
      'El archivo contiene pestañas ajenas al proyecto. ' +
      'Utilizá un Spreadsheet vacío.'
    );
  }

  desconocidas.forEach(sh => {

    if (sh.getLastRow() > 0) {

      const datos = sh.getDataRange().getValues();

      const tieneDatos = datos.some(fila =>
        fila.some(valor => valor !== '')
      );

      if (tieneDatos) {
        throw new Error(
          'La pestaña "' + sh.getName() +
          '" contiene información. No se modificará.'
        );
      }

    }

  });

  const migraciones = [];

  // Clasificar todas las estructuras antes de escribir. No se acepta una
  // diferencia genérica de columnas: cada schema legacy debe estar enumerado.
  Object.entries(DB).forEach(([nombre, columnas]) => {

    const sh = ss.getSheetByName(nombre);

    if (!sh || sh.getLastRow() === 0) return;

    if (sh.getMaxColumns() < columnas.length && !['Notificaciones', 'EventosNotificacion', 'Movimientos', 'Accesos', 'Activos', 'Operaciones', 'Usuarios', 'Personas', 'ContinuidadAccesos', 'ReglasResponsables'].includes(nombre)) {
      throw new Error(
        'La hoja "' + nombre +
        '" tiene menos columnas de las esperadas.'
      );
    }

    const actuales = instaladorLeerEncabezados_(sh);
    if (JSON.stringify(actuales) === JSON.stringify(columnas)) {
      if (nombre === 'Usuarios' && instaladorUsuariosJefaturasRequiereBackfillV19_(sh, columnas)) {
        migraciones.push(() => instaladorMigrarJefaturasV19_(sh, nombre, columnas));
      }
      return;
    }

    if (['Usuarios', 'Personas', 'Movimientos', 'ContinuidadAccesos'].includes(nombre) &&
        instaladorJefaturasSchemaReconocidoV19_(nombre, actuales, columnas)) {
      instaladorValidarRangoColumnasJefaturasV19_(sh, actuales.length, columnas.length);
      migraciones.push(() => instaladorMigrarJefaturasV19_(sh, nombre, columnas));
      return;
    }

    if (nombre === 'Operaciones' && JSON.stringify(actuales) === JSON.stringify(INSTALADOR_OPERACIONES_V19_D_)) {
      migraciones.push(() => instaladorAnexarColumnasV19_(sh, nombre, INSTALADOR_OPERACIONES_V19_D_, columnas));
      return;
    }

    if (nombre === 'ReglasResponsables' && JSON.stringify(actuales) === JSON.stringify(INSTALADOR_REGLAS_RESPONSABLES_LEGACY_V19_)) {
      migraciones.push(() => instaladorAnexarColumnasV19_(sh, nombre, INSTALADOR_REGLAS_RESPONSABLES_LEGACY_V19_, columnas));
      return;
    }

    if (nombre === 'ReglasResponsables' && JSON.stringify(actuales) === JSON.stringify(INSTALADOR_REGLAS_RESPONSABLES_V19_5_)) {
      migraciones.push(() => instaladorMigrarHerenciaResponsablesV19_(sh, columnas));
      return;
    }

    if (nombre === 'ReglasHitos' && JSON.stringify(actuales) === JSON.stringify(INSTALADOR_REGLAS_HITOS_V19_3_)) {
      migraciones.push(() => instaladorAnexarColumnasV19_(sh, nombre, INSTALADOR_REGLAS_HITOS_V19_3_, columnas));
      return;
    }

    if (nombre === 'Movimientos' && [
      INSTALADOR_MOVIMIENTOS_V19_E_,
      INSTALADOR_MOVIMIENTOS_V19_E_ACTUAL_,
      INSTALADOR_MOVIMIENTOS_PROCESO_PARCIAL_V19_
    ].some(schema => JSON.stringify(actuales) === JSON.stringify(schema))) {
      if (JSON.stringify(actuales) === JSON.stringify(INSTALADOR_MOVIMIENTOS_V19_E_)) {
        migraciones.push(() => {
          instaladorMigrarAppendV19E_(sh, nombre, INSTALADOR_MOVIMIENTOS_V19_E_, INSTALADOR_MOVIMIENTOS_V19_E_ACTUAL_);
          instaladorAnexarColumnasV19_(sh, nombre, INSTALADOR_MOVIMIENTOS_V19_E_ACTUAL_, columnas, [INSTALADOR_MOVIMIENTOS_PROCESO_PARCIAL_V19_]);
        });
      } else {
        migraciones.push(() => instaladorAnexarColumnasV19_(sh, nombre, INSTALADOR_MOVIMIENTOS_V19_E_ACTUAL_, columnas, [INSTALADOR_MOVIMIENTOS_PROCESO_PARCIAL_V19_]));
      }
      return;
    }

    if (nombre === 'Notificaciones' &&
        JSON.stringify(actuales) === JSON.stringify(INSTALADOR_NOTIFICACIONES_V19_A_)) {
      const registros = instaladorContarFilasLogicas_(sh, 'notificacion_id');
      if (registros > 0) {
        throw new Error('Notificaciones conserva ' + registros +
          ' entrega(s) legacy con schema V1.9-A. No se modificará; requiere migración explícita.');
      }
      migraciones.push(() => instaladorMigrarNotificacionesV19A_(sh, columnas));
      return;
    }

    if (nombre === 'EventosNotificacion' &&
        JSON.stringify(actuales) === JSON.stringify(INSTALADOR_EVENTOS_V19_C_)) {
      migraciones.push(() => instaladorMigrarEventosV19C_(sh, columnas));
      return;
    }

    const legacy = INSTALADOR_SCHEMAS_V19_E_[nombre];
    if (legacy && JSON.stringify(actuales) === JSON.stringify(legacy)) {
      migraciones.push(() => instaladorMigrarAppendV19E_(sh, nombre, legacy, columnas));
      return;
    }

    throw new Error(
      'La estructura de "' + nombre +
      '" no coincide con la versión ' +
      DB_VERSION +
      '. No se realizará ninguna modificación.'
    );

  });

  if (typeof procedimientosV19ValidarInstaladorPreflight_ === 'function') {
    procedimientosV19ValidarInstaladorPreflight_(ss);
  }
  instaladorValidarUsuariosJefaturasPreflightV19_(ss);

  return migraciones;

}

function instaladorUsuariosJefaturasRequiereBackfillV19_(sheet, columnas) {
  const idIndex = columnas.indexOf('usuario_id');
  if (idIndex < 0 || sheet.getLastRow() < 2) return false;
  return sheet.getRange(2, idIndex + 1, sheet.getLastRow() - 1, 1).getValues()
    .some(row => !String(row[0] || '').trim());
}

function instaladorJefaturasSchemaReconocidoV19_(nombre, actuales, columnas) {
  const anteriores = {
    Usuarios: ['email', 'nombre', 'activo'],
    Personas: ['persona_id', 'nombre_completo', 'correo_corporativo', 'estado_laboral'],
    Movimientos: columnas.slice(0, columnas.indexOf('jefe_inmediato_usuario_id_snapshot')),
    ContinuidadAccesos: columnas.slice(0, columnas.indexOf('aprobador_esperado_usuario_id'))
  }[nombre];
  if (!anteriores || actuales.length < anteriores.length || actuales.length > columnas.length) return false;
  return JSON.stringify(actuales) === JSON.stringify(columnas.slice(0, actuales.length)) &&
    JSON.stringify(columnas.slice(0, anteriores.length)) === JSON.stringify(anteriores);
}

function instaladorValidarRangoColumnasJefaturasV19_(sheet, currentWidth, targetWidth) {
  const lastRow = Math.max(1, sheet.getLastRow());
  const existingTargetWidth = Math.min(targetWidth, sheet.getMaxColumns());
  if (existingTargetWidth > currentWidth) {
    const values = sheet.getRange(1, currentWidth + 1, lastRow, existingTargetWidth - currentWidth).getValues();
    if (values.some(row => row.some(value => value !== '' && value != null))) {
      throw new Error('Las columnas que se agregarían para jefaturas contienen datos fuera del esquema reconocido; no se migrará.');
    }
  }
}

function instaladorValidarUsuariosJefaturasPreflightV19_(ss) {
  const sheet = ss.getSheetByName('Usuarios');
  if (!sheet || sheet.getLastRow() < 2) return;
  const headers = instaladorLeerEncabezados_(sheet);
  const emailCol = headers.indexOf('email');
  const idCol = headers.indexOf('usuario_id');
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getValues();
  const emails = new Set();
  const ids = new Set();
  rows.forEach((row, index) => {
    const email = authNormalizarEmail_(String(row[emailCol] || ''));
    const name = String(row[headers.indexOf('nombre')] || '').trim();
    const id = idCol >= 0 ? String(row[idCol] || '').trim() : '';
    // `activo` may contain FALSE in a validated checkbox row without a user.
    if (!email && !name && !id) return;
    if (!email) throw new Error('Usuarios tiene una fila lógica sin email en la fila ' + (index + 2) + '; no se asignarán identidades.');
    if (emails.has(email)) throw new Error('Usuarios contiene emails duplicados; no se asignarán identidades nominativas.');
    emails.add(email);
    if (id && ids.has(id)) throw new Error('Usuarios contiene usuario_id duplicados; no se migrará.');
    if (id) ids.add(id);
  });
}

function instaladorMigrarJefaturasV19_(sheet, nombre, columnas) {
  const headers = instaladorLeerEncabezados_(sheet);
  if (JSON.stringify(headers) !== JSON.stringify(columnas)) {
    if (!instaladorJefaturasSchemaReconocidoV19_(nombre, headers, columnas)) throw new Error('El schema de ' + nombre + ' cambió después del preflight; no se migrará.');
    instaladorValidarRangoColumnasJefaturasV19_(sheet, headers.length, columnas.length);
    const missing = columnas.slice(headers.length);
    if (sheet.getMaxColumns() < columnas.length) sheet.insertColumnsAfter(sheet.getMaxColumns(), columnas.length - sheet.getMaxColumns());
    sheet.getRange(1, headers.length + 1, 1, missing.length).setValues([missing]);
  }
  if (nombre === 'Usuarios' && sheet.getLastRow() > 1) {
    const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, columnas.length).getValues();
    const idIndex = columnas.indexOf('usuario_id');
    const emailIndex = columnas.indexOf('email');
    const nameIndex = columnas.indexOf('nombre');
    values.forEach((row, index) => {
      const email = authNormalizarEmail_(String(row[emailIndex] || ''));
      const name = String(row[nameIndex] || '').trim();
      const id = String(row[idIndex] || '').trim();
      if (!email && !name && !id) return;
      if (!email) throw new Error('Usuarios tiene una fila lógica sin email en la fila ' + (index + 2) + '; no se asignará usuario_id.');
      if (!id) sheet.getRange(index + 2, idIndex + 1).setValue(Utilities.getUuid());
    });
  }
}

function instaladorVerificarIdentidadesJefaturaV19_(ss) {
  const sheet = ss.getSheetByName('Usuarios');
  if (!sheet || sheet.getLastRow() < 2) return;
  const headers = instaladorLeerEncabezados_(sheet);
  const emailIndex = headers.indexOf('email');
  const idIndex = headers.indexOf('usuario_id');
  if (emailIndex < 0 || idIndex < 0) throw new Error('Usuarios carece de las columnas de identidad requeridas.');
  const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getValues();
  const ids = new Set();
  rows.forEach(row => {
    const email = authNormalizarEmail_(String(row[emailIndex] || ''));
    const nameIndex = headers.indexOf('nombre');
    const name = nameIndex >= 0 ? String(row[nameIndex] || '').trim() : '';
    const id = String(row[idIndex] || '').trim();
    if (!email && !name && !id) return;
    if (!email || !id || ids.has(id)) throw new Error('Usuarios contiene una identidad vacía o duplicada; verifique la migración antes de continuar.');
    ids.add(id);
  });
}

const INSTALADOR_NOTIFICACIONES_V19_A_ = [
  'notificacion_id', 'movimiento_id', 'tipo', 'destinatario', 'estado',
  'intentos', 'creado_at', 'enviado_at', 'clave_deduplicacion', 'error'
];

const INSTALADOR_EVENTOS_V19_C_ = [
  'evento_id', 'evento_codigo', 'movimiento_id', 'operacion_id', 'tarea_id', 'alerta_id',
  'datos_json', 'dedupe_key', 'estado', 'intentos', 'creado_en', 'procesado_en', 'ultimo_error'
];

const INSTALADOR_SCHEMAS_V19_E_ = Object.freeze({
  Movimientos: ['movimiento_id','codigo','persona_id','tipo','operacion_id','departamento_id','puesto_id','perfil','jefatura_email','rrhh_email','it_email','fecha_efectiva','registrado_at','creado_por','estado','ticket_referencia','cerrado_at','observaciones'],
  Accesos: ['acceso_id','persona_id','sistema_id','usuario_sistema','estado','movimiento_alta_id','fecha_alta','movimiento_baja_id','fecha_revocacion','confirmado_por'],
  Activos: ['asignacion_id','persona_id','tipo_activo','identificador','descripcion','fecha_asignacion','movimiento_alta_id','estado','fecha_devolucion','devolucion_confirmada_por']
});

const INSTALADOR_OPERACIONES_V19_D_ = ['operacion_id','pais','nombre','zona_horaria','activa'];
const INSTALADOR_REGLAS_RESPONSABLES_LEGACY_V19_ = ['operacion_id','accion','rol_responsable','seleccion_manual'];
const INSTALADOR_REGLAS_RESPONSABLES_V19_5_ = ['operacion_id','accion','rol_responsable','seleccion_manual','alcance_tipo','alcance_id','activo'];
const INSTALADOR_MOVIMIENTOS_V19_16_ = Object.freeze(DB.Movimientos.slice(0, -4));
const INSTALADOR_VERSION_HERENCIA_RESP_ORIGEN_V19_ = '1.5.0';
const INSTALADOR_VERSION_HERENCIA_RESP_OBJETIVO_V19_ = '1.6.0';
const INSTALADOR_REGLAS_HITOS_V19_3_ = ['regla_hito_id','alcance_tipo','alcance_id','tipo_movimiento','hito_codigo','condicion_codigo','rol_aprobador','aprobacion_requerida','orden','activo','comentario'];
const INSTALADOR_MOVIMIENTOS_V19_E_ = INSTALADOR_SCHEMAS_V19_E_.Movimientos;
const INSTALADOR_MOVIMIENTOS_V19_E_ACTUAL_ = INSTALADOR_MOVIMIENTOS_V19_E_.concat(['estado_incorporacion','fecha_incorporacion_real','incorporacion_confirmada_por','incorporacion_confirmada_at','motivo_cancelacion','detalle_cancelacion','cancelacion_solicitada_por','cancelacion_solicitada_at']);
const INSTALADOR_MOVIMIENTOS_PROCESO_PARCIAL_V19_ = INSTALADOR_MOVIMIENTOS_V19_E_ACTUAL_.concat(['perfil_proceso_id']);

function instaladorAnexarColumnasV19_(sh, nombre, anteriores, actuales, extras) {
  const headers = instaladorLeerEncabezados_(sh);
  if (JSON.stringify(headers) === JSON.stringify(actuales)) return;
  const reconocidos = [anteriores].concat(extras || []);
  if (!reconocidos.some(schema => JSON.stringify(headers) === JSON.stringify(schema))) {
    throw new Error('El schema de ' + nombre + ' cambió después del preflight; no se migrará.');
  }
  const faltantes = actuales.slice(headers.length);
  if (sh.getMaxColumns() < actuales.length) sh.insertColumnsAfter(sh.getMaxColumns(), actuales.length - sh.getMaxColumns());
  sh.getRange(1, headers.length + 1, 1, faltantes.length).setValues([faltantes]);
  if (nombre === 'Operaciones') {
    const map = instaladorPerfilInicialPorOperacionV19_();
    const last = sh.getLastRow();
    if (last > 1) {
      const ops = sh.getRange(2, 1, last - 1, 1).getValues();
      const values = ops.map(row => [map[String(row[0] || '')] || '']);
      sh.getRange(2, actuales.indexOf('perfil_proceso_id') + 1, values.length, 1).setValues(values);
    }
  }
  if (nombre === 'Movimientos') {
    const last = sh.getLastRow();
    if (last > 1) {
      // No inferir perfiles históricos ni reconstruir su configuración.
      sh.getRange(2, headers.length + 1, last - 1, faltantes.length).clearContent();
    }
  }
}

/** Migración aditiva 1.5.0 -> 1.6.0; reconoce únicamente la octava columna vacía. */
function instaladorMigrarHerenciaResponsablesV19_(sheet, columnas) {
  const headers = instaladorLeerEncabezados_(sheet);
  if (JSON.stringify(headers) === JSON.stringify(columnas)) return;
  if (JSON.stringify(headers) !== JSON.stringify(INSTALADOR_REGLAS_RESPONSABLES_V19_5_)) {
    throw new Error('ReglasResponsables no conserva exactamente el esquema 1.5.0; no se migrará.');
  }
  const nextColumn = headers.length + 1;
  if (sheet.getMaxColumns() >= nextColumn && sheet.getLastRow() > 0) {
    const target = sheet.getRange(1, nextColumn, sheet.getLastRow(), 1);
    const existing = target.getValues();
    const formulas = target.getFormulas();
    if (existing.some(row => row[0] !== '' && row[0] != null)) {
      throw new Error('La columna destinada a hereda_de_accion contiene datos; no se migrará.');
    }
    if (formulas.some(row => String(row[0] || '') !== '')) {
      throw new Error('La columna destinada a hereda_de_accion contiene fórmulas; no se migrará.');
    }
  }
  instaladorAnexarColumnasV19_(sheet, 'ReglasResponsables', INSTALADOR_REGLAS_RESPONSABLES_V19_5_, columnas);
}

/** Preflight read-only for the isolated 1.5.0 -> 1.6.0 migration. */
function previsualizarMigracionHerenciaResponsablesV19() {
  authExigirAdminGlobal_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const result = instaladorEvaluarMigracionHerenciaResponsablesV19_(ss);
  Logger.log(JSON.stringify(result));
  return result;
}

/** Applies only the ReglasResponsables inheritance-column migration. */
function migrarHerenciaResponsablesV19() {
  authExigirAdminGlobal_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('Ya existe otra operación administrativa en ejecución.');
  try {
    authExigirAdminGlobal_();
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const plan = instaladorEvaluarMigracionHerenciaResponsablesV19_(ss);
    if (!plan.apta_para_migrar) {
      throw new Error('Migración rechazada: ' + plan.errores.join(' '));
    }
    if (plan.ya_migrada) {
      const repeated = { ok: true, ya_migrada: true, cambios_realizados: false,
        version: INSTALADOR_VERSION_HERENCIA_RESP_OBJETIVO_V19_, reglas_preservadas: plan.registros_existentes };
      Logger.log(JSON.stringify(repeated));
      return repeated;
    }

    const sheet = ss.getSheetByName('ReglasResponsables');
    const before = instaladorSnapshotReglasResponsablesV19_(sheet);
    instaladorMigrarHerenciaResponsablesV19_(sheet, DB.ReglasResponsables);
    SpreadsheetApp.flush();

    if (JSON.stringify(instaladorLeerEncabezados_(sheet)) !== JSON.stringify(DB.ReglasResponsables)) {
      throw new Error('La columna se escribió, pero la verificación de encabezados falló. VERSION_DB no se actualizó; ejecute la previsualización antes de reintentar.');
    }
    instaladorValidarColumnaHerenciaVaciaV19_(sheet, true);
    const afterColumn = instaladorSnapshotReglasResponsablesV19_(sheet);
    if (JSON.stringify(before) !== JSON.stringify(afterColumn)) {
      throw new Error('La nueva columna se agregó, pero cambió el contenido previo de ReglasResponsables. VERSION_DB no se actualizó; detener y revisar.');
    }

    const config = instaladorLeerConfiguracionMigracionV19_(ss);
    const versionRow = config.version_row;
    instaladorEscribirVersionComoTexto_(config.sheet.getRange(versionRow, config.value_column, 1, 1), INSTALADOR_VERSION_HERENCIA_RESP_OBJETIVO_V19_);
    SpreadsheetApp.flush();

    const finalConfig = instaladorLeerConfiguracionMigracionV19_(ss);
    const finalHeaders = instaladorLeerEncabezados_(sheet);
    const finalRows = instaladorSnapshotReglasResponsablesV19_(sheet);
    if (finalConfig.version !== INSTALADOR_VERSION_HERENCIA_RESP_OBJETIVO_V19_ || finalConfig.version_is_text !== true || finalConfig.version_format !== '@' ||
        JSON.stringify(finalHeaders) !== JSON.stringify(DB.ReglasResponsables) ||
        JSON.stringify(before) !== JSON.stringify(finalRows)) {
      throw new Error('La migración pudo persistirse parcialmente; no se revirtió. Ejecute la previsualización y repita solo si marca una recuperación segura.');
    }

    const result = { ok: true, migrado: true, ya_migrada: false, cambios_realizados: true,
      version: finalConfig.version, encabezados: finalHeaders, reglas_preservadas: plan.registros_existentes,
      alcance: 'ReglasResponsables.hereda_de_accion y Configuracion.VERSION_DB' };
    Logger.log(JSON.stringify(result));
    return result;
  } finally {
    lock.releaseLock();
  }
}

function instaladorEvaluarMigracionHerenciaResponsablesV19_(ss) {
  const errors = [], warnings = [];
  if (!ss) return { solo_lectura: true, apta_para_migrar: false, errores: ['No existe un Spreadsheet vinculado.'], advertencias: [] };
  let config, sheet, headers = [], lastRow = 1, recordCount = 0, maxColumns = 0;
  let version = '', flag = '', state = 'INVALIDO', alreadyMigrated = false;
  try {
    config = instaladorLeerConfiguracionMigracionV19_(ss);
    version = config.version;
    flag = config.procedimientos_flag;
    if (flag !== 'NO') errors.push('PROCEDIMIENTOS_V19_ACTIVO debe existir exactamente una vez y tener valor NO.');
    if (![INSTALADOR_VERSION_HERENCIA_RESP_ORIGEN_V19_, INSTALADOR_VERSION_HERENCIA_RESP_OBJETIVO_V19_].includes(version)) errors.push('VERSION_DB debe ser ' + INSTALADOR_VERSION_HERENCIA_RESP_ORIGEN_V19_ + ' o ' + INSTALADOR_VERSION_HERENCIA_RESP_OBJETIVO_V19_ + ' como texto literal.');
    if (!config.version_is_literal) errors.push('VERSION_DB no es una cadena literal sin espacios externos.');
    if (config.version_has_formula) errors.push('VERSION_DB contiene una fórmula; no se sobrescribirá.');
    if (version === INSTALADOR_VERSION_HERENCIA_RESP_OBJETIVO_V19_ && config.version_format !== '@') errors.push('VERSION_DB ' + INSTALADOR_VERSION_HERENCIA_RESP_OBJETIVO_V19_ + ' no tiene formato de texto literal @.');
  } catch (error) { errors.push(String(error && error.message || error)); }

  try {
    sheet = ss.getSheetByName('ReglasResponsables');
    if (!sheet) throw new Error('No existe la hoja ReglasResponsables.');
    headers = instaladorLeerEncabezados_(sheet);
    lastRow = Math.max(1, sheet.getLastRow());
    maxColumns = sheet.getMaxColumns();
    const isV15 = JSON.stringify(headers) === JSON.stringify(INSTALADOR_REGLAS_RESPONSABLES_V19_5_);
    const isV16 = JSON.stringify(headers) === JSON.stringify(DB.ReglasResponsables);
    if (version === '1.5.0' && isV15) state = 'LISTA';
    else if (version === '1.5.0' && isV16) state = 'RECUPERABLE_TRAS_ENCABEZADO';
    else if (version === INSTALADOR_VERSION_HERENCIA_RESP_OBJETIVO_V19_ && isV16) { state = 'YA_MIGRADA'; alreadyMigrated = true; }
    else if (version === INSTALADOR_VERSION_HERENCIA_RESP_OBJETIVO_V19_ && isV15) errors.push('VERSION_DB es ' + INSTALADOR_VERSION_HERENCIA_RESP_OBJETIVO_V19_ + ' pero ReglasResponsables conserva siete encabezados.');
    else errors.push('Versión y encabezados de ReglasResponsables no forman un estado migrable reconocido.');

    if (headers.length && (isV15 || isV16)) {
      const data = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, INSTALADOR_REGLAS_RESPONSABLES_V19_5_.length).getValues() : [];
      recordCount = data.filter(row => String(row[0] || '').trim() !== '' || String(row[1] || '').trim() !== '').length;
    }

    if (!alreadyMigrated && state !== 'INVALIDO') {
      if (maxColumns >= 8) {
        const hValues = sheet.getRange(1, 8, lastRow, 1).getValues();
        const hFormulas = sheet.getRange(1, 8, lastRow, 1).getFormulas();
        const start = state === 'RECUPERABLE_TRAS_ENCABEZADO' ? 1 : 0;
        if (state === 'LISTA' && hValues[0] && hValues[0][0] !== '' && hValues[0][0] != null) {
          errors.push('H1 contiene un valor contradictorio; no se sobrescribirá.');
        }
        const valuesInTarget = hValues.slice(start).filter(row => row[0] !== '' && row[0] != null).length;
        const formulasInTarget = hFormulas.slice(start).filter(row => String(row[0] || '') !== '').length;
        if (valuesInTarget) errors.push('La columna H contiene ' + valuesInTarget + ' valores; no se sobrescribirá.');
        if (formulasInTarget) errors.push('La columna H contiene ' + formulasInTarget + ' fórmulas (incluidas fórmulas con resultado vacío); no se sobrescribirá.');
        if (state === 'LISTA' && hFormulas[0] && String(hFormulas[0][0] || '') !== '') {
          errors.push('H1 contiene una fórmula; no se sobrescribirá.');
        }
        if (state === 'RECUPERABLE_TRAS_ENCABEZADO' && hFormulas[0] && String(hFormulas[0][0] || '') !== '') {
          errors.push('H1 contiene una fórmula en el encabezado recuperable; no se actualizará VERSION_DB.');
        }
      } else if (state === 'RECUPERABLE_TRAS_ENCABEZADO' || alreadyMigrated) {
        errors.push('Falta la columna H requerida por los encabezados existentes.');
      } else {
        warnings.push('La hoja no tiene columna H; se insertará al final antes de escribir el encabezado.');
      }
    }
  } catch (error) { errors.push(String(error && error.message || error)); }

  if (state === 'RECUPERABLE_TRAS_ENCABEZADO') warnings.push('Se detectó encabezado 1.6.0 con VERSION_DB 1.5.0; puede completarse actualizando VERSION_DB tras validar que H2:H no tiene valores ni fórmulas.');
  if (alreadyMigrated) warnings.push('El esquema ya está migrado; la repetición será de solo lectura y no modificará celdas.');
  const canApply = errors.length === 0;
  return { solo_lectura: true, version_instalada: version || 'NO_DISPONIBLE', version_objetivo: INSTALADOR_VERSION_HERENCIA_RESP_OBJETIVO_V19_,
    estado: state, ya_migrada: alreadyMigrated, migracion_parcial_recuperable: state === 'RECUPERABLE_TRAS_ENCABEZADO' && canApply,
    registros_existentes: recordCount, encabezados_actuales: headers, encabezados_objetivo: DB.ReglasResponsables,
    columna_h_disponible: maxColumns >= 8, requiere_insertar_columna: maxColumns < 8 && state === 'LISTA',
    motor_v19_desactivado: flag === 'NO', apta_para_migrar: canApply, errores: errors, advertencias: warnings };
}

function instaladorLeerConfiguracionMigracionV19_(ss) {
  const sheet = ss.getSheetByName('Configuracion');
  if (!sheet) throw new Error('No existe la hoja Configuracion.');
  const headers = instaladorLeerEncabezados_(sheet);
  if (JSON.stringify(headers) !== JSON.stringify(DB.Configuracion)) throw new Error('Los encabezados de Configuracion no coinciden con el esquema esperado.');
  const keyColumn = headers.indexOf('clave') + 1, valueColumn = headers.indexOf('valor') + 1;
  const lastRow = sheet.getLastRow();
  const values = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, headers.length).getValues() : [];
  const versionRows = values.map((row, index) => ({ row, rowNumber: index + 2 })).filter(item => item.row[keyColumn - 1] === 'VERSION_DB');
  const flagRows = values.filter(row => row[keyColumn - 1] === 'PROCEDIMIENTOS_V19_ACTIVO');
  if (versionRows.length !== 1) throw new Error('Configuracion debe contener exactamente una fila VERSION_DB.');
  if (flagRows.length !== 1) throw new Error('Configuracion debe contener exactamente una fila PROCEDIMIENTOS_V19_ACTIVO.');
  const versionValue = versionRows[0].row[valueColumn - 1];
  const version = typeof versionValue === 'string' ? versionValue.trim() : '';
  const versionCell = sheet.getRange(versionRows[0].rowNumber, valueColumn, 1, 1);
  const versionFormat = versionCell.getNumberFormat();
  const versionFormula = versionCell.getFormulas()[0][0];
  return { sheet, version_row: versionRows[0].rowNumber, value_column: valueColumn,
    version, version_is_text: typeof versionValue === 'string' && versionValue === version && /^\d+\.\d+\.\d+$/.test(version),
    version_is_literal: typeof versionValue === 'string' && versionValue === version,
    version_has_formula: String(versionFormula || '') !== '',
    version_format: versionFormat,
    procedimientos_flag: String(flagRows[0][valueColumn - 1] || '').trim().toUpperCase() };
}

function instaladorValidarColumnaHerenciaVaciaV19_(sheet, includeHeader) {
  const lastRow = Math.max(1, sheet.getLastRow());
  const firstRow = includeHeader ? 1 : 2;
  const count = Math.max(0, lastRow - firstRow + 1);
  if (!count) return;
  const range = sheet.getRange(firstRow, 8, count, 1);
  const values = range.getValues(), formulas = range.getFormulas();
  for (let i = 0; i < count; i++) {
    if (includeHeader && i === 0) {
      if (values[i][0] !== 'hereda_de_accion' || String(formulas[i][0] || '') !== '') {
        throw new Error('El encabezado hereda_de_accion no es un valor literal verificable.');
      }
      continue;
    }
    if (values[i][0] !== '' && values[i][0] != null) throw new Error('La columna H contiene datos en la fila ' + (firstRow + i) + '.');
    if (String(formulas[i][0] || '') !== '') throw new Error('La columna H contiene una fórmula en la fila ' + (firstRow + i) + '.');
  }
}

function instaladorSnapshotReglasResponsablesV19_(sheet) {
  const lastRow = Math.max(1, sheet.getLastRow());
  const count = Math.max(0, lastRow - 1);
  if (!count) return { valores: [], formulas: [] };
  const range = sheet.getRange(2, 1, count, INSTALADOR_REGLAS_RESPONSABLES_V19_5_.length);
  return { valores: range.getValues(), formulas: range.getFormulas() };
}

function instaladorPerfilInicialPorOperacionV19_() {
  return {
    'SV-SS': 'PP-SV-SS',
    'SV-SA': 'PP-SV-SA-SM',
    'SV-SM': 'PP-SV-SA-SM',
    'MX-AGS': 'PP-MX',
    'MX-GPE': 'PP-MX',
    'MX-01': 'PP-MX',
    'MX-02': 'PP-MX'
  };
}

function instaladorMigrarAppendV19E_(sh, nombre, legacy, actual) {
  const headers = instaladorLeerEncabezados_(sh);
  if (JSON.stringify(headers) === JSON.stringify(actual)) return;
  if (JSON.stringify(headers) !== JSON.stringify(legacy)) throw new Error('El schema de ' + nombre + ' cambió después del preflight; no se migrará.');
  if (sh.getMaxColumns() < actual.length) sh.insertColumnsAfter(sh.getMaxColumns(), actual.length - sh.getMaxColumns());
  sh.getRange(1, 1, 1, actual.length).setValues([actual]);
  if (nombre === 'Movimientos') {
    const last = sh.getLastRow();
    if (last > 1) {
      const idCol = legacy.indexOf('movimiento_id') + 1;
      const stateCol = actual.indexOf('estado_incorporacion') + 1;
      const ids = sh.getRange(2, idCol, last - 1, 1).getValues();
      const states = sh.getRange(2, stateCol, last - 1, 1).getValues();
      const rows = states.map((r, i) => [ids[i][0] ? (r[0] || 'PENDIENTE') : r[0]]);
      sh.getRange(2, stateCol, rows.length, 1).setValues(rows);
    }
  }
}

function instaladorLeerEncabezados_(sh) {
  const ancho = sh.getMaxColumns();
  const values = sh.getRange(1, 1, 1, ancho).getValues()[0];
  while (values.length && (values[values.length - 1] === '' || values[values.length - 1] == null)) values.pop();
  return values;
}

function instaladorContarFilasLogicas_(sh, clave) {
  const headers = instaladorLeerEncabezados_(sh);
  const indice = headers.indexOf(clave);
  if (indice < 0 || sh.getLastRow() < 2) return 0;
  const valores = sh.getRange(2, indice + 1, sh.getLastRow() - 1, 1).getValues();
  return valores.filter(fila => fila[0] !== '' && fila[0] != null).length;
}

function instaladorMigrarNotificacionesV19A_(sh, columnasActuales) {
  const actuales = instaladorLeerEncabezados_(sh);
  if (JSON.stringify(actuales) === JSON.stringify(columnasActuales)) return;
  if (JSON.stringify(actuales) !== JSON.stringify(INSTALADOR_NOTIFICACIONES_V19_A_)) {
    throw new Error('El schema de Notificaciones cambió después del preflight; no se migrará.');
  }
  if (instaladorContarFilasLogicas_(sh, 'notificacion_id') > 0) {
    throw new Error('Notificaciones contiene entregas legacy; no se migrará automáticamente.');
  }
  if (sh.getMaxColumns() < columnasActuales.length) {
    sh.insertColumnsAfter(sh.getMaxColumns(), columnasActuales.length - sh.getMaxColumns());
  }
  sh.getRange(1, 1, 1, columnasActuales.length).setValues([columnasActuales]);
  sh.getRange(2, 1, sh.getMaxRows() - 1, columnasActuales.length).clearDataValidations();
}

function instaladorMigrarEventosV19C_(sh, columnasActuales) {
  const actuales = instaladorLeerEncabezados_(sh);
  if (JSON.stringify(actuales) === JSON.stringify(columnasActuales)) return;
  if (JSON.stringify(actuales) !== JSON.stringify(INSTALADOR_EVENTOS_V19_C_)) {
    throw new Error('El schema de EventosNotificacion cambió después del preflight; no se migrará.');
  }
  if (sh.getMaxColumns() < columnasActuales.length) {
    sh.insertColumnsAfter(sh.getMaxColumns(), columnasActuales.length - sh.getMaxColumns());
  }
  sh.getRange(1, 1, 1, columnasActuales.length).setValues([columnasActuales]);
}

function verificarDestinoEstrictamente_(ss) {
  Object.entries(DB).forEach(([nombre, columnas]) => {
    const sh = ss.getSheetByName(nombre);
    if (!sh || sh.getLastRow() === 0) return;
    const actuales = instaladorLeerEncabezados_(sh);
    if (JSON.stringify(actuales) !== JSON.stringify(columnas)) {
      throw new Error('La estructura final de "' + nombre + '" no coincide con la versión ' + DB_VERSION + '.');
    }
  });
}


/**
 * ============================================================
 * 3. CREACIÓN Y FORMATO DE PESTAÑAS
 * ============================================================
 */

function prepararHoja_(ss, nombre, columnas) {

  let sh = ss.getSheetByName(nombre);

  if (!sh) {

    const existentes = ss.getSheets();

    const inicial = existentes.find(x =>
      !Object.keys(DB).includes(x.getName())
    );

    if (
      inicial &&
      existentes.length === 1 &&
      inicial.getLastRow() === 0
    ) {

      inicial.setName(nombre);
      sh = inicial;

    } else {

      sh = ss.insertSheet(nombre);

    }

  }

  // Asegurar cantidad suficiente de columnas.
  if (sh.getMaxColumns() < columnas.length) {

    sh.insertColumnsAfter(
      sh.getMaxColumns(),
      columnas.length - sh.getMaxColumns()
    );

  }

  // Solo colocar encabezados si no existen.
  if (sh.getLastRow() === 0) {

    sh.getRange(
      1, 1, 1, columnas.length
    ).setValues([columnas]);

  }

  if (nombre === 'Notificaciones') {
    if (JSON.stringify(instaladorLeerEncabezados_(sh)) !== JSON.stringify(columnas)) {
      throw new Error('Notificaciones debe migrarse mediante el preflight reconocido del instalador.');
    }
  }

  sh.setFrozenRows(1);

  const encabezado = sh.getRange(
    1, 1, 1, columnas.length
  );

  encabezado
    .setBackground('#E8EAED')
    .setFontColor('#202124')
    .setFontWeight('bold')
    .setVerticalAlignment('middle')
    .setWrap(true);

  sh.setRowHeight(1, 42);

  encabezado.setFontFamily('Arial');

  // Formato de columnas.
  for (let c = 1; c <= columnas.length; c++) {

    const nombreColumna = columnas[c - 1];

    let ancho = 155;

    if (
      nombreColumna.includes('descripcion') ||
      nombreColumna.includes('observaciones') ||
      nombreColumna.includes('motivo')
    ) {
      ancho = 290;
    }

    if (
      nombreColumna.includes('email') ||
      nombreColumna.includes('correo')
    ) {
      ancho = 230;
    }

    sh.setColumnWidth(c, ancho);

  }

  // Filtro.
  if (!sh.getFilter()) {

    sh.getRange(
      1,
      1,
      sh.getMaxRows(),
      columnas.length
    ).createFilter();

  }

}


/**
 * ============================================================
 * 4. INSERCIÓN SEGURA DE DATOS INICIALES
 * ============================================================
 */

function insertarIniciales_(ss, nombre, filas) {

  const sh = ss.getSheetByName(nombre);

  if (!sh) {
    throw new Error(
      'No existe la hoja: ' + nombre
    );
  }

  // Si ya existen registros, no volver a insertarlos.
  if (sh.getLastRow() > 1) return;

  if (!filas.length) return;

  const cantidadColumnas = DB[nombre].length;

  filas.forEach((fila, indice) => {

    if (fila.length !== cantidadColumnas) {

      throw new Error(
        'Error de estructura en ' + nombre +
        ', registro ' + (indice + 1) +
        '. Esperadas: ' + cantidadColumnas +
        ', recibidas: ' + fila.length
      );

    }

  });

  const filasNecesarias = filas.length + 1;

  if (sh.getMaxRows() < filasNecesarias) {

    sh.insertRowsAfter(
      sh.getMaxRows(),
      filasNecesarias - sh.getMaxRows()
    );

  }

  sh.getRange(
    2,
    1,
    filas.length,
    cantidadColumnas
  ).setValues(filas);

}

function instaladorActualizarVersionDB_(ss) {
  const sh = ss.getSheetByName('Configuracion');
  if (!sh || sh.getLastRow() < 1) throw new Error('No se encontró el encabezado de Configuracion.');
  const headers = instaladorLeerEncabezados_(sh);
  const keyCol = headers.indexOf('clave') + 1;
  const valueCol = headers.indexOf('valor') + 1;
  if (!keyCol || !valueCol) throw new Error('Configuracion no contiene las columnas clave/valor.');
  const lastRow = sh.getLastRow();
  const values = lastRow >= 2 ? sh.getRange(2, keyCol, lastRow - 1, 1).getValues() : [];
  const matches = values.map((row, index) => row[0] === 'VERSION_DB' ? index + 2 : 0).filter(Boolean);
  if (matches.length > 1) throw new Error('Configuracion contiene claves VERSION_DB duplicadas.');
  if (!matches.length) {
    const row = lastRow + 1;
    sh.getRange(row, 1, 1, DB.Configuracion.length).setValues([[
      'VERSION_DB', '', 'Versión del esquema de la base de datos.'
    ]]);
    instaladorEscribirVersionComoTexto_(sh.getRange(row, valueCol, 1, 1));
    return;
  }
  // Read through getValues(), which is also used by the V1.8 spreadsheet
  // context and keeps the installer compatible with its range contract.
  instaladorEscribirVersionComoTexto_(sh.getRange(matches[0], valueCol, 1, 1));
}

/** Fuerza VERSION_DB como texto aun si la celda arrastra formato de fecha. */
function instaladorEscribirVersionComoTexto_(range, versionOverride) {
  range.setNumberFormat('@');
  range.setValue(String(versionOverride || DB_VERSION));
}


/**
 * ============================================================
 * 5. OPERACIONES
 * ============================================================
 */

function cargarOperaciones_(ss) {

  insertarIniciales_(ss, 'Operaciones', [

    [
      'SV-SS', 'SV', 'San Salvador',
      'America/El_Salvador', true, 'PP-SV-SS'
    ],

    [
      'SV-SA', 'SV', 'Santa Ana',
      'America/El_Salvador', true, 'PP-SV-SA-SM'
    ],

    [
      'SV-SM', 'SV', 'San Miguel',
      'America/El_Salvador', true, 'PP-SV-SA-SM'
    ],

    [
      'MX-AGS', 'MX', 'Aguascalientes',
      'America/Mexico_City', true, 'PP-MX'
    ],

    [
      'MX-GPE', 'MX', 'Guadalupe',
      'America/Mexico_City', true, 'PP-MX'
    ],

    [
      'MX-01', 'MX', 'México 1',
      'America/Mexico_City', true, 'PP-MX'
    ],

    [
      'MX-02', 'MX', 'México 2',
      'America/Mexico_City', true, 'PP-MX'
    ]

  ]);

}


/**
 * ============================================================
 * 6. CATÁLOGOS
 * ============================================================
 */

function cargarCatalogos_(ss) {

  insertarIniciales_(ss, 'Catalogos', [

    ['DEPARTAMENTO', 'VENTAS', 'Ventas', '', true],

    ['DEPARTAMENTO', 'CUENTAS', 'Cuentas', '', true],

    ['DEPARTAMENTO', 'ADMIN', 'Administración', '', true],

    ['DEPARTAMENTO', 'TECNICOS', 'Técnicos', '', true],

    ['PUESTO', 'VENDEDOR', 'Vendedor', 'VENTAS', true],

    [
      'PUESTO', 'EJEC_CUENTAS',
      'Ejecutivo de cuentas', 'CUENTAS', true
    ],

    [
      'PUESTO', 'TECNICO',
      'Técnico de servicio', 'TECNICOS', true
    ],

    ['ROL', 'RRHH', 'Recursos Humanos', '', true],

    ['ROL', 'IT', 'Tecnologías de Información', '', true],

    ['ROL', 'GERENCIA', 'Gerencia', '', true],

    ['ROL', 'ADMIN', 'Administrador', '', true]

  ]);

}


/**
 * ============================================================
 * 7. CATÁLOGO DE SISTEMAS
 * ============================================================
 */

function cargarSistemas_(ss) {

  insertarIniciales_(ss, 'Sistemas', [

    [
      'CORREO',
      'Correo corporativo',
      'FRANQUICIANTE',
      true
    ],

    [
      'PROCLOUD',
      'ProCloud',
      'FRANQUICIANTE',
      true
    ],

    [
      'PROKEY',
      'ProKey',
      'FRANQUICIANTE',
      true
    ],

    [
      'SALESFORCE',
      'Salesforce',
      'FRANQUICIANTE',
      true
    ],

    [
      'ACADEMIA',
      'Academia ProHygiene',
      'FRANQUICIANTE',
      true
    ],

    [
      'USUARIO-TEC',
      'Usuario técnico',
      'FRANQUICIANTE',
      true
    ],

    [
      'PROKEY-ROUTE',
      'ProKey / App Route Planner',
      'FRANQUICIANTE',
      true
    ],

    [
      'DOMINIO',
      'Dominio Windows',
      'LOCAL',
      true
    ],

    [
      'REQUISICIONES',
      'Requisiciones',
      'LOCAL',
      true
    ],

    [
      'DEMOS',
      'Aplicación de demostraciones',
      'LOCAL',
      true
    ],

    [
      'IVENTAS',
      'iVentas',
      'LOCAL',
      true
    ]

  ]);

}


/**
 * ============================================================
 * 8. MATRIZ DE RESPONSABILIDADES
 * ============================================================
 */

function cargarResponsables_(ss) {

  const filas = [];

  const operaciones = [
    'SV-SS',
    'SV-SA',
    'SV-SM',
    'MX-AGS',
    'MX-GPE',
    'MX-01',
    'MX-02'
  ];

  operaciones.forEach(op => {

    // Solicitud y recepción de credenciales.
    const ingresoRRHH =
      op === 'SV-SS' || op.startsWith('MX-');

    const responsableIngreso = ingresoRRHH
      ? 'RRHH'
      : 'GERENCIA';

    // Asignación de equipo.
    const responsableEquipo = op === 'SV-SS'
      ? 'IT'
      : 'GERENCIA';

    // Baja de accesos externos.
    let responsableBaja = 'GERENCIA';
    let seleccionManual = false;

    if (op === 'SV-SS') {
      responsableBaja = 'RRHH';
    }

    if (op === 'MX-01' || op === 'MX-02') {
      responsableBaja = 'VARIABLE';
      seleccionManual = true;
    }

    filas.push([
      op,
      'SOLICITAR_CREDENCIALES',
      responsableIngreso,
      false,
      '', '', '', ''
    ]);

    filas.push([
      op,
      'CONFIRMAR_CREDENCIALES',
      responsableIngreso,
      false,
      '', '', '', ''
    ]);

    filas.push([
      op,
      'ASIGNAR_EQUIPO',
      responsableEquipo,
      false,
      '', '', '', ''
    ]);

    filas.push([
      op,
      'SOLICITAR_BAJA_EXTERNA',
      responsableBaja,
      seleccionManual,
      '', '', '', ''
    ]);

    filas.push([
      op,
      'CONFIRMAR_BAJA_EXTERNA',
      responsableBaja,
      seleccionManual,
      '', '', '', ''
    ]);

    filas.push([
      op,
      'CONFIRMAR_DEVOLUCION',
      'GERENCIA',
      false,
      '', '', '', ''
    ]);

  });

  insertarIniciales_(
    ss,
    'ReglasResponsables',
    filas
  );

}


/**
 * ============================================================
 * 9. CATÁLOGO MAESTRO DE PLANTILLAS
 * ============================================================
 *
 * IMPORTANTE:
 *
 * - Las plantillas NO son tareas ejecutadas.
 * - El backend generará las tareas correspondientes
 *   cuando se registre un movimiento.
 * - La columna condicion permite aplicar tareas solamente
 *   cuando corresponda.
 * - Los plazos son valores iniciales configurables.
 */

function cargarPlantillas_(ss) {

  const filas = [];

  const TODOS = 'TODOS';
  const ALTA = 'ONBOARDING';
  const BAJA = 'OFFBOARDING';

  /**
   * Agregar plantilla.
   */
  function agregar(
    codigo,
    tipo,
    descripcion,
    categoria,
    pais,
    operacion,
    departamento,
    puesto,
    perfil,
    responsable,
    momento,
    obligatoria,
    critica,
    desfase,
    dependencia,
    sistema,
    condicion = 'SIEMPRE'
  ) {

    filas.push([

      'TPL-' + codigo,
      codigo,
      1,
      tipo,
      descripcion,
      categoria,
      pais,
      operacion,
      departamento,
      puesto,
      perfil,
      responsable,
      momento,
      obligatoria,
      critica,
      desfase,
      dependencia,
      sistema,
      condicion,
      true

    ]);

  }


  // ----------------------------------------------------------
  // A. SOLICITUD DE USUARIOS Y CREDENCIALES
  // ----------------------------------------------------------

  agregar(
    'ON-003',
    ALTA,
    'Solicitar usuarios y credenciales',
    'CREDENCIALES',
    TODOS, TODOS, TODOS, TODOS, TODOS,
    'SOLICITAR_CREDENCIALES',
    'PREINGRESO',
    true, true, -5, '', ''
  );

  agregar(
    'ON-004',
    ALTA,
    'Registrar referencia del ticket de solicitud',
    'CREDENCIALES',
    TODOS, TODOS, TODOS, TODOS, TODOS,
    'SOLICITAR_CREDENCIALES',
    'PREINGRESO',
    true, false, -5, 'ON-003', ''
  );


  // ----------------------------------------------------------
  // B. RECEPCIÓN INDIVIDUAL - NO TÉCNICOS
  // ----------------------------------------------------------

  const accesosGenerales = [

    ['CORREO', 'Correo corporativo'],

    ['PROCLOUD', 'ProCloud'],

    ['PROKEY', 'ProKey'],

    ['SALESFORCE', 'Salesforce'],

    ['ACADEMIA', 'Academia ProHygiene']

  ];

  accesosGenerales.forEach(([sistema, nombre]) => {

    agregar(
      'ON-005-' + sistema,
      ALTA,
      'Confirmar recepción: ' + nombre,
      'CREDENCIALES',
      TODOS, TODOS, TODOS, TODOS, 'NO_TECNICO',
      'CONFIRMAR_CREDENCIALES',
      'PREINGRESO',
      true, true, -2, 'ON-003',
      sistema
    );

  });


  // ----------------------------------------------------------
  // C. RECEPCIÓN INDIVIDUAL - TÉCNICOS
  // ----------------------------------------------------------

  const accesosTecnicos = [

    ['USUARIO-TEC', 'Usuario técnico'],

    ['ACADEMIA', 'Academia ProHygiene'],

    ['CORREO', 'Correo corporativo'],

    ['PROKEY-ROUTE', 'ProKey / App Route Planner']

  ];

  accesosTecnicos.forEach(([sistema, nombre]) => {

    agregar(
      'ON-030-' + sistema,
      ALTA,
      'Confirmar recepción: ' + nombre,
      'CREDENCIALES',
      TODOS, TODOS, TODOS, TODOS, 'TECNICO',
      'CONFIRMAR_CREDENCIALES',
      'PREINGRESO',
      true, true, -2, 'ON-003',
      sistema
    );

  });


  // ----------------------------------------------------------
  // D. PREPARACIÓN GENERAL
  // ----------------------------------------------------------

  const tareasGenerales = [

    [
      'ON-010',
      'Registrar credenciales en Bitwarden',
      'IT',
      -2,
      '',
      'SIEMPRE'
    ],

    [
      'ON-011',
      'Confirmar equipo asignado',
      'ASIGNAR_EQUIPO',
      -3,
      '',
      'SIEMPRE'
    ],

    [
      'ON-012',
      'Registrar identificador del equipo',
      'IT',
      -3,
      'ON-011',
      'EQUIPO_ASIGNADO'
    ],

    [
      'ON-013',
      'Preparar y configurar equipo',
      'IT',
      -2,
      'ON-011',
      'EQUIPO_ASIGNADO'
    ],

    [
      'ON-014',
      'Configurar usuario y correo',
      'IT',
      -1,
      '',
      'RECURSO_ASIGNADO'
    ],

    [
      'ON-015',
      'Configurar Google Drive',
      'IT',
      -1,
      '',
      'RECURSO_ASIGNADO'
    ],

    [
      'ON-016',
      'Validar funcionamiento de equipo y accesos',
      'IT',
      -1,
      '',
      'SIEMPRE'
    ]

  ];

  tareasGenerales.forEach(t => {

    agregar(
      t[0],
      ALTA,
      t[1],
      'IT',
      TODOS, TODOS, TODOS, TODOS, TODOS,
      t[2],
      'PREINGRESO',
      true,
      true,
      t[3],
      t[4],
      '',
      t[5]
    );

  });


  // ----------------------------------------------------------
  // E. CONFIGURACIONES LOCALES - EL SALVADOR
  // ----------------------------------------------------------

  const tareasSV = [

    [
      'ON-020',
      'Crear usuario de dominio',
      TODOS,
      'DOMINIO',
      'REQUIERE_DOMINIO'
    ],

    [
      'ON-021',
      'Configurar acceso a impresoras',
      TODOS,
      '',
      'REQUIERE_IMPRESORA'
    ],

    [
      'ON-022',
      'Configurar o reasignar extensión telefónica',
      TODOS,
      '',
      'REQUIERE_EXTENSION'
    ],

    [
      'ON-023',
      'Renombrar extensión y habilitar llamadas externas',
      TODOS,
      '',
      'REQUIERE_EXTENSION'
    ],

    [
      'ON-024',
      'Configurar aplicación de requisiciones',
      'CUENTAS',
      'REQUISICIONES',
      'SIEMPRE'
    ],

    [
      'ON-024-V',
      'Configurar aplicación de requisiciones',
      'VENTAS',
      'REQUISICIONES',
      'SIEMPRE'
    ],

    [
      'ON-025',
      'Configurar aplicación de demostraciones',
      'VENTAS',
      'DEMOS',
      'SIEMPRE'
    ],

    [
      'ON-026',
      'Configurar iVentas',
      TODOS,
      'IVENTAS',
      'REQUIERE_IVENTAS'
    ]

  ];

  tareasSV.forEach(t => {

    agregar(
      t[0],
      ALTA,
      t[1],
      'IT',
      'SV',
      TODOS,
      t[2],
      TODOS,
      TODOS,
      'IT',
      'PREINGRESO',
      true,
      true,
      -1,
      '',
      t[3],
      t[4]
    );

  });


  // ----------------------------------------------------------
  // F. OFFBOARDING: ACCESOS EXTERNOS
  // ----------------------------------------------------------

  agregar(
    'OFF-004',
    BAJA,
    'Solicitar desactivación de accesos al franquiciante',
    'CREDENCIALES',
    TODOS, TODOS, TODOS, TODOS, TODOS,
    'SOLICITAR_BAJA_EXTERNA',
    'SALIDA',
    true, true, 0, '', '',
    'ACCESOS_EXTERNOS_CONOCIDOS'
  );

  agregar(
    'OFF-005',
    BAJA,
    'Confirmar desactivación de accesos externos',
    'CREDENCIALES',
    TODOS, TODOS, TODOS, TODOS, TODOS,
    'CONFIRMAR_BAJA_EXTERNA',
    'SALIDA',
    true, true, 0, 'OFF-004', '',
    'ACCESOS_EXTERNOS_CONOCIDOS'
  );


  // ----------------------------------------------------------
  // G. OFFBOARDING: SEGURIDAD Y ACCESOS INTERNOS
  // ----------------------------------------------------------

  const tareasSeguridad = [

    ['OFF-010', 'Gestionar revocación de Workspace',
      'CORREO', 'ACCESO:CORREO'],

    ['OFF-011', 'Deshabilitar cuenta de dominio',
      'DOMINIO', 'ACCESO:DOMINIO'],

    ['OFF-012', 'Revocar acceso a requisiciones',
      'REQUISICIONES', 'ACCESO:REQUISICIONES'],

    ['OFF-013', 'Revocar acceso a demostraciones',
      'DEMOS', 'ACCESO:DEMOS'],

    ['OFF-014', 'Revocar acceso a iVentas',
      'IVENTAS', 'ACCESO:IVENTAS'],

    ['OFF-015', 'Actualizar registro en Bitwarden',
      '', 'ACCESOS_REGISTRADOS'],

    ['OFF-016', 'Liberar o reasignar extensión telefónica',
      '', 'EXTENSION_ASIGNADA'],

    ['OFF-017', 'Verificar accesos internos pendientes',
      '', 'SIEMPRE']

  ];

  tareasSeguridad.forEach(t => {

    agregar(
      t[0],
      BAJA,
      t[1],
      'SEGURIDAD',
      TODOS, TODOS, TODOS, TODOS, TODOS,
      'IT',
      'SALIDA',
      true,
      true,
      0,
      '',
      t[2],
      t[3]
    );

  });


  // ----------------------------------------------------------
  // H. RESPALDOS DE INFORMACIÓN
  // ----------------------------------------------------------

  const tareasInformacion = [

    [
      'OFF-020',
      'Respaldar información del correo',
      'ACCESO:CORREO'
    ],

    [
      'OFF-021',
      'Respaldar o transferir archivos de Drive',
      'TIENE_DATOS_DRIVE'
    ],

    [
      'OFF-022',
      'Respaldar archivos locales del equipo',
      'EQUIPO_ASIGNADO'
    ],

    [
      'OFF-023',
      'Confirmar destino de información relevante',
      'INFORMACION_A_TRANSFERIR'
    ]

  ];

  tareasInformacion.forEach(t => {

    agregar(
      t[0],
      BAJA,
      t[1],
      'INFORMACION',
      TODOS, TODOS, TODOS, TODOS, TODOS,
      'IT',
      'SALIDA',
      true,
      false,
      0,
      '',
      '',
      t[2]
    );

  });


  // ----------------------------------------------------------
  // I. RECUPERACIÓN DE ACTIVOS
  // ----------------------------------------------------------

  const tareasActivos = [

    [
      'OFF-030',
      'Confirmar devolución de computadora',
      'ACTIVO:COMPUTADORA'
    ],

    [
      'OFF-031',
      'Confirmar devolución de teléfono y accesorios',
      'ACTIVO:TELEFONO'
    ],

    [
      'OFF-032',
      'Confirmar devolución de otros activos',
      'ACTIVOS_ADICIONALES'
    ],

    [
      'OFF-033',
      'Registrar activos pendientes de recuperación',
      'ACTIVOS_PENDIENTES'
    ]

  ];

  tareasActivos.forEach(t => {

    agregar(
      t[0],
      BAJA,
      t[1],
      'EQUIPAMIENTO',
      TODOS, TODOS, TODOS, TODOS, TODOS,
      'CONFIRMAR_DEVOLUCION',
      'SALIDA',
      true,
      false,
      0,
      '',
      '',
      t[2]
    );

  });

  agregar(
    'OFF-034',
    BAJA,
    'Actualizar estado del equipo recuperado',
    'EQUIPAMIENTO',
    TODOS, TODOS, TODOS, TODOS, TODOS,
    'IT',
    'SALIDA',
    true,
    false,
    0,
    '',
    '',
    'EQUIPO_RECUPERADO'
  );


  // ----------------------------------------------------------
  // INSERTAR PLANTILLAS
  // ----------------------------------------------------------

  insertarIniciales_(
    ss,
    'Plantillas',
    filas
  );

}


/**
 * ============================================================
 * 10. CONFIGURACIÓN GENERAL
 * ============================================================
 */

function cargarConfiguracion_(ss) {

  insertarIniciales_(ss, 'Configuracion', [

    [
      'VERSION_DB',
      DB_VERSION,
      'Versión de la estructura de datos'
    ],

    [
      'ANTICIPACION_ONBOARDING',
      5,
      'Propuesta inicial de días hábiles mínimos de aviso'
    ],

    [
      'RECORDATORIOS_ACTIVOS',
      true,
      'Habilitar recordatorios automáticos'
    ],

    [
      'NOTIFICAR_AL_CREAR',
      true,
      'Notificar inmediatamente los nuevos movimientos'
    ],

    ['NOTIFICACIONES_V19_ACTIVAS', 'NO', 'Habilitar procesamiento futuro de notificaciones V1.9'],
    ['NOTIFICACIONES_V19_MODO', 'PRUEBA', 'Modo de notificaciones V1.9: PRUEBA o PRODUCCION'],
    ['NOTIFICACIONES_V19_EMAIL_PRUEBA', '', 'Dirección única de destino para correos en modo PRUEBA'],
    ['NOTIFICACIONES_V19_DESDE', '', 'Fecha/hora desde la que se permite procesar eventos; no procesa históricos anteriores'],
    ['ESTADOS_LABORALES_V19_AUTO', 'NO', 'Habilitar sincronización diaria por fecha efectiva de estados laborales y movimientos'],
    ['ESTADOS_LABORALES_V19_MOVIMIENTO_PRUEBA', '', 'Movimiento opcional para previsualización o sincronización manual focalizada V1.9'],

    [
      'CERRAR_AUTOMATICAMENTE',
      true,
      'Evaluar cierre cuando se resuelvan las tareas obligatorias'
    ]

  ]);

}

function cargarAudienciasNotificacionV19_(ss) {
  const sh = ss.getSheetByName('Audiencias');
  const ultimaLogica = dbV19UltimaFilaLogicaHoja_(sh, [1]);
  const existentes = ultimaLogica > 1
    ? sh.getRange(2, 1, ultimaLogica - 1, DB.Audiencias.length).getValues()
    : [];
  const codigos = new Set(existentes.map(f => String(f[1] || '').trim().toUpperCase()));
  const ahora = new Date();
  const filas = [];
  [['IT', 'IT'], ['ADMINISTRACION', 'Administración']].forEach(([codigo, nombre]) => {
    if (!codigos.has(codigo)) filas.push([dbNuevoId_(), codigo, nombre, '', true, ahora, ahora]);
  });
  if (filas.length) sh.getRange(ultimaLogica + 1, 1, filas.length, DB.Audiencias.length).setValues(filas);
}

function cargarReglasNotificacionV19_(ss) {
  const shAud = ss.getSheetByName('Audiencias');
  const ultimaAudienciaLogica = dbV19UltimaFilaLogicaHoja_(shAud, [1]);
  const audRows = ultimaAudienciaLogica > 1 ? shAud.getRange(2, 1, ultimaAudienciaLogica - 1, DB.Audiencias.length).getValues() : [];
  const ids = Object.fromEntries(audRows.map(f => [String(f[1]).toUpperCase(), f[0]]));
  const sh = ss.getSheetByName('ReglasNotificacion');
  const ultimaReglaLogica = dbV19UltimaFilaLogicaHoja_(sh, [1]);
  const actuales = ultimaReglaLogica > 1 ? sh.getRange(2, 1, ultimaReglaLogica - 1, DB.ReglasNotificacion.length).getValues() : [];
  const claves = new Set(actuales.map(f => [f[1], f[2], f[3], f[4] || ''].join('|')));
  const semillas = [];
  const agregar = (evento, tipo, ref) => {
    const clave = [evento, tipo, ref || '', ''].join('|');
    if (!claves.has(clave)) {
      claves.add(clave);
      const ahora = new Date();
      semillas.push([dbNuevoId_(), evento, tipo, ref || '', '', 'EMAIL', false, 'Semilla V1.9; desactivada hasta configuración explícita.', ahora, ahora]);
    }
  };
  ['ALTA_CREADA', 'BAJA_CREADA', 'MOVIMIENTO_CANCELADO', 'FECHA_EFECTIVA_CAMBIADA'].forEach(evento => {
    ['IT', 'ADMINISTRACION'].forEach(codigo => { if (ids[codigo]) agregar(evento, 'AUDIENCIA', ids[codigo]); });
    agregar(evento, 'RESPONSABLE_MOVIMIENTO', '');
  });
  ['INGRESO_CONFIRMADO', 'INGRESO_NO_REALIZADO', 'FECHA_EFECTIVA_CAMBIADA', 'CANCELACION_INICIADA', 'MOVIMIENTO_CANCELADO'].forEach(evento => {
    ['IT', 'ADMINISTRACION'].forEach(codigo => { if (ids[codigo]) agregar(evento, 'AUDIENCIA', ids[codigo]); });
    agregar(evento, 'RESPONSABLE_OPERATIVO', '');
  });
  ['MOVIMIENTO_BLOQUEADO_CRITICO', 'TAREA_OBLIGATORIA_VENCIDA'].forEach(evento => {
    agregar(evento, 'RESPONSABLE_TAREA', '');
    agregar(evento, 'RESPONSABLE_OPERATIVO', '');
  });
  ['ALTA_PROXIMA_ACCESOS_PENDIENTES', 'BAJA_PROXIMA_ACCESOS_ACTIVOS'].forEach(evento => { if (ids.IT) agregar(evento, 'AUDIENCIA', ids.IT); });
  agregar('ALTA_PROXIMA_ACCESOS_PENDIENTES', 'RESPONSABLE_ACCESOS', '');
  agregar('BAJA_PROXIMA_ACCESOS_ACTIVOS', 'RESPONSABLE_DESACTIVACION', '');
  if (semillas.length) sh.getRange(ultimaReglaLogica + 1, 1, semillas.length, DB.ReglasNotificacion.length).setValues(semillas);
}

function asegurarConfiguracionAlertasV19_(ss) {
  const sh = ss.getSheetByName('Configuracion');
  const ultima = dbV19UltimaFilaLogicaHoja_(sh, [1]);
  const filas = ultima > 1 ? sh.getRange(2, 1, ultima - 1, DB.Configuracion.length).getValues() : [];
  const existentes = new Set(filas.map(f => String(f[0] || '')));
  const defaults = [
    ['ALERTAS_V19_ACTIVAS', 'NO', 'Habilitar evaluación manual de alertas temporales'],
    ['ALERTA_ALTA_ACCESOS_DIAS_HABILES', 2, 'Días hábiles antes de fecha efectiva para alerta de alta'],
    ['ALERTA_BAJA_ACCESOS_DIAS_HABILES', 1, 'Días hábiles antes de fecha efectiva para alerta de baja'],
    ['ALERTAS_V19_MOVIMIENTO_PRUEBA', '', 'Movimiento seleccionado para previsualizar o probar alertas V1.9']
  ];
  const nuevas = defaults.filter(f => !existentes.has(f[0]));
  if (nuevas.length) sh.getRange(ultima + 1, 1, nuevas.length, DB.Configuracion.length).setValues(nuevas);
}

function asegurarConfiguracionEstadosFechaV19_(ss) {
  const sh = ss.getSheetByName('Configuracion');
  const ultima = dbV19UltimaFilaLogicaHoja_(sh, [1]);
  const filas = ultima > 1 ? sh.getRange(2, 1, ultima - 1, DB.Configuracion.length).getValues() : [];
  const existentes = new Set(filas.map(f => String(f[0] || '')));
  const defaults = [
    ['ESTADOS_LABORALES_V19_AUTO', 'NO', 'Habilitar sincronización diaria por fecha efectiva de estados laborales y movimientos'],
    ['ESTADOS_LABORALES_V19_MOVIMIENTO_PRUEBA', '', 'Movimiento opcional para previsualización o sincronización manual focalizada V1.9']
  ];
  const nuevas = defaults.filter(f => !existentes.has(f[0]));
  if (nuevas.length) sh.getRange(ultima + 1, 1, nuevas.length, DB.Configuracion.length).setValues(nuevas);
}

function asegurarConfiguracionNotificacionV19_(ss) {
  const sh = ss.getSheetByName('Configuracion');
  const ultima = dbV19UltimaFilaLogicaHoja_(sh, [1]);
  const filas = ultima > 1 ? sh.getRange(2, 1, ultima - 1, DB.Configuracion.length).getValues() : [];
  const existentes = new Set(filas.map(f => String(f[0] || '')));
  const nuevas = [];
  if (!existentes.has('NOTIFICACIONES_V19_ACTIVAS')) nuevas.push(['NOTIFICACIONES_V19_ACTIVAS', 'NO', 'Habilitar procesamiento futuro de notificaciones V1.9']);
  if (!existentes.has('NOTIFICACIONES_V19_MODO')) nuevas.push(['NOTIFICACIONES_V19_MODO', 'PRUEBA', 'Modo de notificaciones V1.9: PRUEBA o PRODUCCION']);
  if (!existentes.has('NOTIFICACIONES_V19_DESDE')) nuevas.push(['NOTIFICACIONES_V19_DESDE', '', 'Fecha/hora desde la que se permite procesar eventos; no procesa históricos anteriores']);
  if (nuevas.length) sh.getRange(ultima + 1, 1, nuevas.length, DB.Configuracion.length).setValues(nuevas);
}

function asegurarConfiguracionEmailPruebaV19_(ss) {
  const sh = ss.getSheetByName('Configuracion');
  const ultima = dbV19UltimaFilaLogicaHoja_(sh, [1]);
  const filas = ultima > 1 ? sh.getRange(2, 1, ultima - 1, DB.Configuracion.length).getValues() : [];
  if (filas.some(f => String(f[0] || '') === 'NOTIFICACIONES_V19_EMAIL_PRUEBA')) return;
  sh.getRange(ultima + 1, 1, 1, DB.Configuracion.length).setValues([['NOTIFICACIONES_V19_EMAIL_PRUEBA', '', 'Dirección única de destino para correos en modo PRUEBA']]);
}


/**
 * ============================================================
 * 11. VALIDACIONES DE DATOS
 * ============================================================
 */

function aplicarValidaciones_(ss) {

  /**
   * Validación de lista desplegable.
   */
  const lista = (hoja, columna, opciones) => {

    const sh = ss.getSheetByName(hoja);

    const indice = DB[hoja].indexOf(columna) + 1;

    if (!indice) return;

    const regla = SpreadsheetApp.newDataValidation()
      .requireValueInList(opciones, true)
      .setAllowInvalid(false)
      .build();

    sh.getRange(
      2,
      indice,
      sh.getMaxRows() - 1,
      1
    ).setDataValidation(regla);

  };


  /**
   * Validación booleana mediante checkbox.
   *
   * IMPORTANTE:
   * No utiliza insertCheckboxes().
   * Conserva los TRUE/FALSE ya existentes.
   */
  const booleano = (hoja, columna) => {

    const sh = ss.getSheetByName(hoja);

    const indice = DB[hoja].indexOf(columna) + 1;

    if (!indice) return;

    const regla = SpreadsheetApp.newDataValidation()
      .requireCheckbox()
      .setAllowInvalid(false)
      .build();

    sh.getRange(
      2,
      indice,
      sh.getMaxRows() - 1,
      1
    ).setDataValidation(regla);

  };


  /**
   * Formato de fecha.
   */
  const fecha = (hoja, columna, conHora = false) => {

    const sh = ss.getSheetByName(hoja);

    const indice = DB[hoja].indexOf(columna) + 1;

    if (!indice) return;

    sh.getRange(
      2,
      indice,
      sh.getMaxRows() - 1,
      1
    ).setNumberFormat(
      conHora
        ? 'dd/MM/yyyy HH:mm:ss'
        : 'dd/MM/yyyy'
    );

  };


  // ----------------------------------------------------------
  // LISTAS DESPLEGABLES
  // ----------------------------------------------------------

  lista('Permisos', 'rol', [
    'RRHH',
    'IT',
    'GERENCIA',
    'ADMIN'
  ]);

  lista('Movimientos', 'tipo', [
    'ONBOARDING',
    'OFFBOARDING'
  ]);

  lista('Movimientos', 'perfil', [
    'TECNICO',
    'NO_TECNICO'
  ]);

  lista('Movimientos', 'estado', [
    'NUEVO',
    'ESPERANDO_CREDENCIALES',
    'PREPARACION',
    'LISTO_PARA_INGRESO',
    'PENDIENTE_CONFIRMACION',
    'INGRESO_NO_REALIZADO',
    'POST_INGRESO',
    'COMPLETADO',
    'EN_BAJA',
    'CANCELACION_EN_PROCESO',
    'CANCELADO'
  ]);

  lista('Tareas', 'origen', [
    'PLANTILLA',
    'MANUAL'
  ]);

  lista('Tareas', 'estado', [
    'PENDIENTE',
    'EN_PROCESO',
    'BLOQUEADA',
    'COMPLETADA',
    'NO_APLICA'
  ]);

  lista('Plantillas', 'tipo_movimiento', [
    'ONBOARDING',
    'OFFBOARDING'
  ]);

  lista('Plantillas', 'perfil', [
    'TODOS',
    'TECNICO',
    'NO_TECNICO'
  ]);

  lista('Plantillas', 'momento', [
    'PREINGRESO',
    'INGRESO',
    'POST_INGRESO',
    'PRESALIDA',
    'SALIDA'
  ]);

  lista('AjustesPlantillas', 'alcance_tipo', ['GENERAL', 'PERFIL', 'OPERACION']);
  lista('AjustesPlantillas', 'tipo_movimiento', ['ONBOARDING', 'OFFBOARDING']);
  lista('AjustesPlantillas', 'accion', ['AGREGAR', 'MODIFICAR', 'EXCLUIR']);
  lista('ReglasResponsables', 'alcance_tipo', ['GENERAL', 'PERFIL', 'OPERACION']);
  // Catálogo canónico compartido con el backend; incluye las actuaciones
  // técnicas de continuidad y evita que el dropdown físico quede obsoleto.
  lista('ReglasResponsables', 'accion', PROCEDIMIENTOS_V19_ACCIONES_RESPONSABLE_VALIDAS_);
  lista('ReglasResponsables', 'rol_responsable', ['RRHH', 'IT', 'GERENCIA', 'VARIABLE']);
  booleano('ReglasResponsables', 'seleccion_manual');
  booleano('ReglasResponsables', 'activo');
  const profileSheet = ss.getSheetByName('PerfilesProceso');
  if (profileSheet && profileSheet.getMaxRows() > 1) {
    const profileIds = profileSheet.getRange(2, 1, profileSheet.getMaxRows() - 1, 1);
    const profileRule = SpreadsheetApp.newDataValidation()
      .requireValueInRange(profileIds, true)
      .setAllowInvalid(false)
      .build();
    const operationProfileCol = DB.Operaciones.indexOf('perfil_proceso_id') + 1;
    ss.getSheetByName('Operaciones').getRange(2, operationProfileCol, ss.getSheetByName('Operaciones').getMaxRows() - 1, 1).setDataValidation(profileRule);
  }
  lista('ReglasHitos', 'alcance_tipo', ['GENERAL', 'PERFIL', 'OPERACION']);
  lista('ReglasHitos', 'tipo_movimiento', ['ONBOARDING', 'OFFBOARDING']);
  lista('ReglasHitos', 'hito_codigo', PROCEDIMIENTOS_V19_HITOS_);
  lista('ReglasHitos', 'condicion_codigo', PROCEDIMIENTOS_V19_CONDICIONES_HITO_);
  lista('ReglasHitos', 'rol_aprobador', ['RRHH', 'IT', 'GERENCIA', 'ADMIN', 'JEFE_INMEDIATO']);
  booleano('ReglasHitos', 'aprobacion_requerida');
  booleano('ReglasHitos', 'activo');
  const systemSheet = ss.getSheetByName('Sistemas');
  if (systemSheet && systemSheet.getMaxRows() > 1) {
    const systemIds = systemSheet.getRange(2, DB.Sistemas.indexOf('sistema_id') + 1, systemSheet.getMaxRows() - 1, 1);
    const systemRule = SpreadsheetApp.newDataValidation().requireValueInRange(systemIds, true).setAllowInvalid(false).build();
    const milestoneSystemColumn = DB.ReglasHitos.indexOf('sistema_id') + 1;
    ss.getSheetByName('ReglasHitos').getRange(2, milestoneSystemColumn, ss.getSheetByName('ReglasHitos').getMaxRows() - 1, 1).setDataValidation(systemRule);
  }
  lista('ReglasProveedor', 'alcance_tipo', ['GENERAL', 'PERFIL', 'OPERACION']);
  lista('ReglasProveedor', 'proveedor_codigo', ['ARGENTINA_FRANQUICIANTE']);
  booleano('ReglasProveedor', 'aplicable');
  booleano('ReglasProveedor', 'activo');
  lista('SolicitudesBajaExterna', 'proveedor_codigo', ['ARGENTINA_FRANQUICIANTE']);
  lista('SolicitudesBajaExterna', 'estado_ticket', ['PREPARACION', 'ENVIADA', 'EN_SEGUIMIENTO', 'INCIDENCIA']);
  lista('SolicitudesBajaExterna', 'decision_redireccion', ['SI', 'NO']);
  lista('SolicitudesBajaExterna', 'estado_baja_externa', ['PENDIENTE', 'CONFIRMADA']);
  lista('SolicitudesBajaExterna', 'estado_redireccion', ['PENDIENTE_DECISION', 'NO_APLICA', 'PENDIENTE', 'CONFIRMADA']);
  booleano('AjustesPlantillas', 'activo');

  lista('ContinuidadAccesos', 'estado_acceso_origen', ['REPORTADO', 'HABILITADO', 'BAJA_SOLICITADA', 'REVOCADO', 'POR_VERIFICAR']);
  lista('ContinuidadAccesos', 'estado_aseguramiento', ['PENDIENTE', 'ASEGURADO']);
  lista('ContinuidadAccesos', 'actuacion_seguridad', PROCEDIMIENTOS_V19_ACTUACIONES_SEGURIDAD_);
  lista('ContinuidadAccesos', 'estado_continuidad', ['NO_SOLICITADA', 'SOLICITADA', 'EN_CONTINUIDAD', 'RECHAZADA', 'LIBERADA']);
  lista('ContinuidadAccesos', 'rol_aprobador', ['RRHH', 'IT', 'GERENCIA', 'ADMIN', 'JEFE_INMEDIATO']);
  lista('ContinuidadAccesos', 'estado_autorizacion', ['NO_REQUERIDA', 'PENDIENTE', 'AUTORIZADA', 'RECHAZADA']);
  lista('ContinuidadAccesos', 'solicitud_tipo', ['CONSERVACION', 'RENOVACION', 'CAMBIO_CUSTODIO', 'LIBERACION']);
  lista('ContinuidadAccesos', 'destino_final', PROCEDIMIENTOS_V19_DESTINOS_FINALES_);
  lista('ContinuidadAccesos', 'destino_final_propuesto', PROCEDIMIENTOS_V19_DESTINOS_FINALES_);
  lista('ContinuidadAccesos', 'destino_final_estado', ['PENDIENTE_RESOLUCION']);
  booleano('ContinuidadAccesos', 'autorizacion_requerida');

  lista('Accesos', 'estado', [
    'REPORTADO',
    'HABILITADO',
    'BAJA_SOLICITADA',
    'REVOCADO',
    'POR_VERIFICAR'
  ]);
  lista('Movimientos', 'estado_incorporacion', ['PENDIENTE', 'CONFIRMADO', 'NO_SE_PRESENTO']);

  lista('Activos', 'estado', [
    'ASIGNADO',
    'DEVUELTO',
    'PENDIENTE',
    'NO_ENTREGADO'
  ]);

  lista('Notificaciones', 'estado', [
    'PENDIENTE',
    'ENVIANDO',
    'ENVIADA',
    'ERROR',
    'INCIERTA',
    'DESCARTADA'
  ]);
  lista('Notificaciones', 'modo', ['PRUEBA', 'PRODUCCION']);
  lista('Notificaciones', 'canal', ['EMAIL']);

  lista('MiembrosAudiencia', 'alcance_tipo', ['GLOBAL', 'OPERACION']);
  lista('ReglasNotificacion', 'evento_codigo', NOTIFICACION_V19_EVENTOS);
  lista('ReglasNotificacion', 'destinatario_tipo', NOTIFICACION_V19_DESTINATARIOS);
  lista('ReglasNotificacion', 'canal', ['EMAIL']);
  lista('EventosNotificacion', 'evento_codigo', NOTIFICACION_V19_EVENTOS);
  lista('EventosNotificacion', 'estado', NOTIFICACION_V19_ESTADOS_EVENTO);
  lista('Alertas', 'estado', ['ABIERTA', 'RESUELTA']);
  lista('Alertas', 'tipo_alerta', ALERTA_V19_TIPOS);

  lista('Personas', 'estado_laboral', [
    'PREINGRESO',
    'ACTIVO',
    'INACTIVO'
  ]);


  // ----------------------------------------------------------
  // CHECKBOXES
  // ----------------------------------------------------------

  const camposBooleanos = [

    ['Operaciones', 'activa'],

    ['Usuarios', 'activo'],

    ['Catalogos', 'activo'],

    ['Plantillas', 'obligatoria'],

    ['Plantillas', 'critica_preingreso'],

    ['Plantillas', 'activa'],

    ['ReglasResponsables', 'seleccion_manual'],

    ['Sistemas', 'activo'],

    ['Tareas', 'obligatoria'],

    ['Tareas', 'critica_preingreso'],
    ['Audiencias', 'activo'],
    ['MiembrosAudiencia', 'activo'],
    ['ReglasNotificacion', 'activo'],
    ['DiasNoLaborales', 'activo']

  ];

  camposBooleanos.forEach(([hoja, columna]) => {
    booleano(hoja, columna);
  });


  // ----------------------------------------------------------
  // FECHAS
  // ----------------------------------------------------------

  const camposFecha = [

    ['Movimientos', 'fecha_efectiva', false],

    ['Movimientos', 'registrado_at', true],

    ['Movimientos', 'cerrado_at', true],
    ['Movimientos', 'fecha_incorporacion_real', false],
    ['Movimientos', 'incorporacion_confirmada_at', true],
    ['Movimientos', 'cancelacion_solicitada_at', true],
    ['Movimientos', 'fecha_salida_real_confirmada', false],
    ['Movimientos', 'salida_efectiva_confirmada_at', true],

    ['Tareas', 'fecha_limite', false],

    ['Tareas', 'creado_at', true],

    ['Tareas', 'completado_at', true],

    ['Accesos', 'fecha_alta', false],

    ['Accesos', 'fecha_revocacion', true],
    ['ContinuidadAccesos', 'asegurado_at', true],
    ['ContinuidadAccesos', 'solicitada_at', true],
    ['ContinuidadAccesos', 'decidida_at', true],
    ['ContinuidadAccesos', 'liberada_at', true],
    ['ContinuidadAccesos', 'creado_at', true],
    ['ContinuidadAccesos', 'actualizado_at', true],
    ['ContinuidadAccesos', 'proxima_revision', false],
    ['ContinuidadAccesos', 'proxima_revision_propuesta', false],

    ['SolicitudesBajaExterna', 'solicitado_at', true],
    ['SolicitudesBajaExterna', 'baja_confirmada_at', true],
    ['SolicitudesBajaExterna', 'redireccion_confirmada_at', true],
    ['SolicitudesBajaExterna', 'creado_at', true],
    ['SolicitudesBajaExterna', 'actualizado_at', true],

    ['Activos', 'fecha_asignacion', false],

    ['Activos', 'fecha_devolucion', false],

    ['Auditoria', 'fecha_hora', true],

    ['Notificaciones', 'creado_at', true],
    ['Notificaciones', 'procesando_at', true],
    ['Notificaciones', 'enviado_at', true],
    ['DiasNoLaborales', 'fecha', false],
    ['DiasNoLaborales', 'creado_en', true],
    ['DiasNoLaborales', 'actualizado_en', true],
    ['Alertas', 'fecha_objetivo', false],
    ['Alertas', 'detectada_en', true],
    ['Alertas', 'ultima_evaluacion_en', true],
    ['Alertas', 'resuelta_en', true],

    ['Audiencias', 'creado_en', true],
    ['Audiencias', 'actualizado_en', true],
    ['MiembrosAudiencia', 'creado_en', true],
    ['MiembrosAudiencia', 'actualizado_en', true],
    ['ReglasNotificacion', 'creado_en', true],
    ['ReglasNotificacion', 'actualizado_en', true],
    ['EventosNotificacion', 'creado_en', true],
    ['EventosNotificacion', 'procesado_en', true]

  ];

  camposFecha.forEach(([hoja, columna, hora]) => {
    fecha(hoja, columna, hora);
  });

}


/**
 * ============================================================
 * 12. VERIFICACIÓN DE LA INSTALACIÓN
 * ============================================================
 */

function verificarInstalacion() {

  const inicio = Date.now();
  Logger.log('[DB_VERIFY] INICIO version=' + DB_VERSION + ' hojas=' + Object.keys(DB).length);
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  if (!ss) {
    throw new Error(
      'No existe un Spreadsheet vinculado.'
    );
  }

  let errores = 0;
  const resultado = [];

  Object.entries(DB).forEach(([nombre, columnas]) => {
    const inicioHoja = Date.now();
    let etapa = 'getSheetByName';
    Logger.log('[DB_VERIFY] HOJA_INICIO hoja=' + nombre + ' elapsed_ms=' + (Date.now() - inicio));
    try {
      const sh = ss.getSheetByName(nombre);
      if (!sh) {
        errores++;
        resultado.push(nombre + ': NO EXISTE');
        Logger.log('[DB_VERIFY] HOJA_RESULTADO hoja=' + nombre + ' estado=NO_EXISTE duracion_ms=' + (Date.now() - inicioHoja));
        return;
      }

      etapa = 'leer_encabezados';
      Logger.log('[DB_VERIFY] ETAPA_INICIO hoja=' + nombre + ' etapa=' + etapa);
      const tHeaders = Date.now();
      const encabezados = sh.getRange(1, 1, 1, columnas.length).getValues()[0];
      const encabezadosMs = Date.now() - tHeaders;
      const correcta = JSON.stringify(encabezados) === JSON.stringify(columnas);
      Logger.log('[DB_VERIFY] ETAPA_FIN hoja=' + nombre + ' etapa=' + etapa + ' duracion_ms=' + encabezadosMs + ' correcto=' + correcta);

      etapa = 'getLastRow';
      Logger.log('[DB_VERIFY] ETAPA_INICIO hoja=' + nombre + ' etapa=' + etapa);
      const tLastRow = Date.now();
      const ultimaFila = sh.getLastRow();
      Logger.log('[DB_VERIFY] ETAPA_FIN hoja=' + nombre + ' etapa=' + etapa + ' duracion_ms=' + (Date.now() - tLastRow) + ' ultima_fila=' + ultimaFila);

      etapa = 'contar_registros_logicos';
      Logger.log('[DB_VERIFY] ETAPA_INICIO hoja=' + nombre + ' etapa=' + etapa);
      const tCount = Date.now();
      const registros = dbV19ContarFilasLogicasHoja_(nombre, sh, columnas, ultimaFila);
      const conteoMs = Date.now() - tCount;
      Logger.log('[DB_VERIFY] ETAPA_FIN hoja=' + nombre + ' etapa=' + etapa + ' duracion_ms=' + conteoMs + ' registros=' + registros);

      if (!correcta) errores++;
      resultado.push(nombre + ': ' + (correcta ? 'OK' : 'ERROR') + ' (' + registros + ' registros)');
      Logger.log('[DB_VERIFY] HOJA_RESULTADO hoja=' + nombre + ' estado=' + (correcta ? 'OK' : 'ERROR') + ' registros=' + registros + ' duracion_ms=' + (Date.now() - inicioHoja));
    } catch (error) {
      errores++;
      const message = String(error && error.message || error || 'error desconocido').replace(/[\r\n]+/g, ' ').slice(0, 240);
      resultado.push(nombre + ': ERROR DE LECTURA (' + etapa + ')');
      Logger.log('[DB_VERIFY] HOJA_ERROR hoja=' + nombre + ' etapa=' + etapa + ' tipo=' + String(error && error.name || 'Error') + ' mensaje=' + message + ' duracion_ms=' + (Date.now() - inicioHoja));
    }
  });

  Logger.log(
    '===================================='
  );

  Logger.log(
    'VERIFICACIÓN BASE DE DATOS ' + DB_VERSION
  );

  Logger.log(
    '===================================='
  );

  resultado.forEach(linea => Logger.log(linea));

  Logger.log(
    '===================================='
  );

  Logger.log(
    'Hojas esperadas: ' + Object.keys(DB).length
  );

  Logger.log(
    'Errores encontrados: ' + errores
  );
  Logger.log('[DB_VERIFY] FIN duracion_total_ms=' + (Date.now() - inicio) + ' errores=' + errores);

  if (errores === 0) {

    Logger.log(
      'RESULTADO: ESTRUCTURA CORRECTA'
    );

    ss.toast(
      'Verificación correcta: ' + Object.keys(DB).length + ' hojas.',
      'Base de datos',
      6
    );

  } else {

    Logger.log(
      'RESULTADO: REVISAR INSTALACIÓN'
    );

  }

  return resultado;

}

/**
 * Comprobación rápida, exclusivamente de lectura: valida nombres y
 * encabezados de todas las hojas y la versión registrada, sin recorrer filas
 * de negocio para calcular conteos. Útil como primer diagnóstico de esquema.
 */
function verificarEstructuraInstalacionV19() {
  const inicio = Date.now();
  Logger.log('[DB_SCHEMA] INICIO version_esperada=' + DB_VERSION);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('No existe un Spreadsheet vinculado.');

  const hojas = ss.getSheets();
  const porNombre = new Map(hojas.map(sheet => [sheet.getName(), sheet]));
  const esperadas = Object.keys(DB);
  const faltantes = esperadas.filter(nombre => !porNombre.has(nombre));
  const inesperadas = hojas.map(sheet => sheet.getName()).filter(nombre => !Object.prototype.hasOwnProperty.call(DB, nombre));
  const errores = [];
  if (hojas.length !== esperadas.length) errores.push('cantidad_hojas');
  if (faltantes.length) errores.push('hojas_faltantes');
  if (inesperadas.length) errores.push('hojas_inesperadas');

  esperadas.forEach(nombre => {
    const sheet = porNombre.get(nombre);
    if (!sheet) return;
    const t0 = Date.now();
    Logger.log('[DB_SCHEMA] HOJA_INICIO hoja=' + nombre);
    try {
      const expected = DB[nombre];
      const actual = sheet.getRange(1, 1, 1, expected.length).getValues()[0];
      const correct = JSON.stringify(actual) === JSON.stringify(expected);
      if (!correct) errores.push('encabezados:' + nombre);
      Logger.log('[DB_SCHEMA] HOJA_RESULTADO hoja=' + nombre + ' encabezados=' + (correct ? 'OK' : 'ERROR') + ' duracion_ms=' + (Date.now() - t0));
    } catch (error) {
      errores.push('lectura:' + nombre);
      const message = String(error && error.message || error || 'error desconocido').replace(/[\r\n]+/g, ' ').slice(0, 240);
      Logger.log('[DB_SCHEMA] HOJA_ERROR hoja=' + nombre + ' tipo=' + String(error && error.name || 'Error') + ' mensaje=' + message + ' duracion_ms=' + (Date.now() - t0));
    }
  });

  let versionRegistrada = '';
  const config = porNombre.get('Configuracion');
  if (config) {
    try {
      const lastRow = config.getLastRow();
      if (lastRow >= 2) {
        const pairs = config.getRange(2, 1, lastRow - 1, 2).getValues();
        const matches = pairs.filter(row => row[0] === 'VERSION_DB');
        if (matches.length === 1) versionRegistrada = String(matches[0][1] || '');
        else errores.push(matches.length ? 'VERSION_DB_duplicada' : 'VERSION_DB_ausente');
      } else {
        errores.push('VERSION_DB_ausente');
      }
    } catch (error) {
      errores.push('lectura:Configuracion.VERSION_DB');
      Logger.log('[DB_SCHEMA] VERSION_ERROR tipo=' + String(error && error.name || 'Error') + ' mensaje=' + String(error && error.message || error || '').replace(/[\r\n]+/g, ' ').slice(0, 240));
    }
  }
  if (versionRegistrada && versionRegistrada !== DB_VERSION) errores.push('version_registrada_distinta');

  const result = { solo_lectura: true, version_esperada: DB_VERSION, version_registrada: versionRegistrada,
    hojas_esperadas: esperadas.length, hojas_encontradas: hojas.length, faltantes, inesperadas, errores,
    duracion_total_ms: Date.now() - inicio };
  Logger.log('[DB_SCHEMA] FIN ' + JSON.stringify(result));
  return result;
}

function dbV19ColumnasClaveTabla_(nombre) {
  if (nombre === 'Catalogos') return ['tipo', 'codigo'];
  // Explicit profile/general rules intentionally leave operation_id empty.
  if (nombre === 'ReglasResponsables') return ['accion'];
  return [DB[nombre][0]];
}

function dbV19ContarFilasLogicasHoja_(nombre, sh, columnas, ultimaFilaConocida) {
  if (!columnas || !columnas.length) return 0;
  const claves = dbV19ColumnasClaveTabla_(nombre).map(c => columnas.indexOf(c) + 1).filter(c => c > 0);
  const ultima = Number.isInteger(ultimaFilaConocida) ? ultimaFilaConocida : sh.getLastRow();
  if (ultima <= 1 || !claves.length) return 0;
  const valores = claves.map(col => sh.getRange(2, col, ultima - 1, 1).getValues());
  let total = 0;
  for (let i = 0; i < ultima - 1; i++) {
    const existe = nombre === 'Catalogos'
      ? valores.every(col => col[i][0] !== '' && col[i][0] != null)
      : valores[0][i][0] !== '' && valores[0][i][0] != null;
    if (existe) total++;
  }
  return total;
}

function dbV19UltimaFilaLogicaHoja_(sh, columnasClave, todasObligatorias) {
  const ultima = sh.getLastRow();
  if (ultima <= 1 || !columnasClave.length) return 1;
  const valores = columnasClave.map(col => sh.getRange(2, col, ultima - 1, 1).getValues());
  for (let i = ultima - 2; i >= 0; i--) {
    const existe = todasObligatorias
      ? valores.every(col => col[i][0] !== '' && col[i][0] != null)
      : valores.some(col => col[i][0] !== '' && col[i][0] != null);
    if (existe) return i + 2;
  }
  return 1;
}

function dbV19ContarRegistrosLogicos_(nombre, filas, columnas) {
  const indices = dbV19ColumnasClaveTabla_(nombre).map(c => columnas.indexOf(c)).filter(i => i >= 0);
  return filas.filter(f => indices.length && (nombre === 'Catalogos'
    ? indices.every(i => f[i] !== '' && f[i] != null)
    : f[indices[0]] !== '' && f[indices[0]] != null)).length;
}
