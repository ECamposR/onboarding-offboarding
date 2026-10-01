/**
 * ============================================================
 * ONBOARDING / OFFBOARDING
 * Pruebas.gs
 * Versión: 1.4.1-dev
 * ============================================================
 *
 * Herramientas controladas de prueba del backend.
 *
 * CAMBIOS 1.4.1:
 *
 * - La limpieza elimina auditoría del MOVIMIENTO
 *   y también auditoría de TODAS sus TAREAS.
 *
 * - verificarLimpiezaPrueba() comprueba también
 *   que no queden registros de auditoría relacionados.
 *
 * - Se añade limpiarAuditoriaPruebaHuerfana()
 *   para eliminar de forma controlada los eventos
 *   de tareas de desarrollo que quedaron huérfanos
 *   por la versión anterior de la limpieza.
 *
 * IMPORTANTE:
 *
 * - Este archivo es únicamente para desarrollo.
 * - No forma parte de la lógica productiva.
 * - TEST_EMAIL debe utilizar la cuenta de desarrollo.
 */


/**
 * ============================================================
 * CONFIGURACIÓN
 * ============================================================
 *
 * MODIFICAR ÚNICAMENTE EL CORREO.
 */

const TEST_EMAIL = 'jaime.campos@prohygiene.com';


/**
 * Identificadores reservados para pruebas.
 */

const TEST_MARKER =
  '[TEST_BACKEND_ONBOARDING_V13]';

const TEST_PERSON_NAME =
  '__TEST__ Empleado Backend';

const TEST_OPERATION =
  'SV-SS';

const TEST_DEPARTMENT =
  'VENTAS';

const TEST_POSITION =
  'VENDEDOR';

const TEST_ENTRY_DATE =
  '2026-10-15';


/**
 * ScriptProperties utilizadas por la prueba activa.
 */

const TEST_PROP_MOVIMIENTO =
  'OO_TEST_MOVIMIENTO_ID';

const TEST_PROP_PERSONA =
  'OO_TEST_PERSONA_ID';

const TEST_PROP_CODIGO =
  'OO_TEST_MOVIMIENTO_CODIGO';


/**
 * ============================================================
 * UTILIDADES
 * ============================================================
 */

function testEmail_() {

  const email =
    authNormalizarEmail_(
      TEST_EMAIL
    );

  if (
    !email ||
    email === 'tu_correo@empresa.com'
  ) {

    throw new Error(
      'Debés configurar TEST_EMAIL con tu correo corporativo real.'
    );

  }

  return email;

}


/**
 * Obtiene las propiedades de la prueba activa.
 */

function testEstadoGuardado_() {

  const props =
    PropertiesService
      .getScriptProperties();

  return {

    movimiento_id:
      props.getProperty(
        TEST_PROP_MOVIMIENTO
      ) || '',

    persona_id:
      props.getProperty(
        TEST_PROP_PERSONA
      ) || '',

    codigo:
      props.getProperty(
        TEST_PROP_CODIGO
      ) || ''

  };

}


/**
 * Guarda los identificadores de la prueba.
 */

function testGuardarEstado_(
  movimientoId,
  personaId,
  codigo
) {

  PropertiesService
    .getScriptProperties()
    .setProperties({

      [TEST_PROP_MOVIMIENTO]:
        movimientoId,

      [TEST_PROP_PERSONA]:
        personaId,

      [TEST_PROP_CODIGO]:
        codigo

    });

}


/**
 * Elimina las propiedades de control.
 */

function testLimpiarEstado_() {

  const props =
    PropertiesService
      .getScriptProperties();

  props.deleteProperty(
    TEST_PROP_MOVIMIENTO
  );

  props.deleteProperty(
    TEST_PROP_PERSONA
  );

  props.deleteProperty(
    TEST_PROP_CODIGO
  );

}


/**
 * ============================================================
 * USUARIO DE DESARROLLO
 * ============================================================
 */

function pruebaUsuarioDesarrollo() {

  const email =
    testEmail_();

  const usuario =
    dbPorId_(
      'Usuarios',
      'email',
      email
    );

  if (!usuario) {

    throw new Error(
      'El usuario de prueba no existe en Usuarios.'
    );

  }

  if (
    usuario.activo !== true
  ) {

    throw new Error(
      'El usuario de prueba existe pero no está activo.'
    );

  }

  const permisos =
    dbBuscar_(
      'Permisos',
      {
        email: email
      }
    );

  const rolesEsperados = [
    'ADMIN',
    'IT',
    'RRHH',
    'GERENCIA'
  ];

  const resultadoRoles = {};

  rolesEsperados.forEach(
    rol => {

      resultadoRoles[rol] =
        permisos.some(
          p =>
            p.rol === rol &&
            p.operacion_id === '*'
        );

    }
  );

  const faltantes =
    rolesEsperados.filter(
      rol =>
        !resultadoRoles[rol]
    );

  Logger.log(
    '===================================='
  );

  Logger.log(
    'USUARIO DE DESARROLLO'
  );

  Logger.log(
    '===================================='
  );

  Logger.log(
    'Usuario activo: SI'
  );

  rolesEsperados.forEach(
    rol => {

      Logger.log(
        rol +
        ': ' +
        (
          resultadoRoles[rol]
            ? 'OK'
            : 'FALTA'
        )
      );

    }
  );

  if (
    faltantes.length
  ) {

    throw new Error(
      'Faltan permisos globales: ' +
      faltantes.join(', ')
    );

  }

  Logger.log(
    'RESULTADO: CONFIGURACIÓN CORRECTA'
  );

  return {

    ok: true,

    email: email,

    roles:
      resultadoRoles

  };

}


/**
 * ============================================================
 * PERFIL ACTUAL
 * ============================================================
 */

function pruebaPerfilActual() {

  const resultado =
    apiMiPerfil();

  Logger.log(
    JSON.stringify(
      resultado,
      null,
      2
    )
  );

  return resultado;

}


/**
 * ============================================================
 * DATOS ESTÁNDAR DE PRUEBA
 * ============================================================
 */

function testEntradaOnboarding_(
  completo = false
) {

  const email =
    testEmail_();

  return {

    nombre_completo:
      TEST_PERSON_NAME,

    operacion_id:
      TEST_OPERATION,

    departamento_id:
      TEST_DEPARTMENT,

    puesto_id:
      TEST_POSITION,

    fecha_ingreso:
      TEST_ENTRY_DATE,

    rrhh_email:
      email,

    it_email:
      email,

    jefatura_email:
      email,

    observaciones:
      TEST_MARKER +
      ' Registro creado exclusivamente para pruebas del backend.',

    condiciones: {

      EQUIPO_ASIGNADO:
        completo,

      RECURSO_ASIGNADO:
        completo,

      REQUIERE_DOMINIO:
        completo,

      REQUIERE_IMPRESORA:
        completo,

      REQUIERE_EXTENSION:
        completo,

      REQUIERE_IVENTAS:
        completo

    }

  };

}


/**
 * ============================================================
 * VISTA PREVIA BÁSICA
 * ============================================================
 */

function pruebaVistaPreviaOnboarding() {

  const resultado =
    apiPrevisualizarOnboarding(
      testEntradaOnboarding_(false)
    );

  Logger.log(
    '===================================='
  );

  Logger.log(
    'VISTA PREVIA ONBOARDING'
  );

  Logger.log(
    '===================================='
  );

  Logger.log(
    JSON.stringify(
      resultado,
      null,
      2
    )
  );

  return resultado;

}


/**
 * ============================================================
 * VISTA PREVIA COMPLETA
 * ============================================================
 */

function pruebaVistaPreviaOnboardingCompleto() {

  const resultado =
    apiPrevisualizarOnboarding(
      testEntradaOnboarding_(true)
    );

  Logger.log(
    '===================================='
  );

  Logger.log(
    'VISTA PREVIA COMPLETA'
  );

  Logger.log(
    '===================================='
  );

  Logger.log(
    JSON.stringify(
      resultado,
      null,
      2
    )
  );

  return resultado;

}


/**
 * ============================================================
 * PRUEBAS SEGURAS
 * ============================================================
 *
 * NO escriben información operativa.
 */

function ejecutarPruebasSeguras() {

  Logger.log(
    '===================================='
  );

  Logger.log(
    'INICIO PRUEBAS SEGURAS'
  );

  Logger.log(
    '===================================='
  );

  pruebaUsuarioDesarrollo();

  pruebaPerfilActual();

  pruebaVistaPreviaOnboarding();

  pruebaVistaPreviaOnboardingCompleto();

  Logger.log(
    '===================================='
  );

  Logger.log(
    'PRUEBAS SEGURAS COMPLETADAS'
  );

  Logger.log(
    'No se escribieron movimientos.'
  );

  Logger.log(
    '===================================='
  );

}


/**
 * ============================================================
 * CREAR ONBOARDING CONTROLADO
 * ============================================================
 */

function crearOnboardingPruebaControlado() {

  pruebaUsuarioDesarrollo();

  const existente =
    testEstadoGuardado_();

  if (
    existente.movimiento_id ||
    existente.persona_id
  ) {

    throw new Error(
      'Ya existe una prueba registrada. ' +
      'Ejecutá verificarOnboardingPrueba() o ' +
      'limpiarOnboardingPrueba() antes de crear otra.'
    );

  }

  /**
   * Evitar duplicar movimientos de prueba.
   */

  const movimientosMarcados =
    dbLeer_(
      'Movimientos'
    ).filter(
      m =>
        String(
          m.observaciones || ''
        ).includes(
          TEST_MARKER
        )
    );

  if (
    movimientosMarcados.length
  ) {

    throw new Error(
      'Ya existe un movimiento marcado como prueba.'
    );

  }

  const personasMarcadas =
    dbLeer_(
      'Personas'
    ).filter(
      p =>
        p.nombre_completo ===
        TEST_PERSON_NAME
    );

  if (
    personasMarcadas.length
  ) {

    throw new Error(
      'Ya existe una persona de prueba con el nombre reservado.'
    );

  }

  const entrada =
    testEntradaOnboarding_(
      false
    );

  Logger.log(
    '===================================='
  );

  Logger.log(
    'CREANDO ONBOARDING DE PRUEBA'
  );

  Logger.log(
    '===================================='
  );

  const resultado =
    apiCrearOnboarding(
      entrada
    );

  testGuardarEstado_(

    resultado.movimiento_id,

    resultado.persona_id,

    resultado.codigo

  );

  Logger.log(
    JSON.stringify(
      resultado,
      null,
      2
    )
  );

  Logger.log(
    '===================================='
  );

  Logger.log(
    'PRUEBA CREADA'
  );

  Logger.log(
    'Código: ' +
    resultado.codigo
  );

  Logger.log(
    'Tareas: ' +
    resultado.tareas_generadas
  );

  Logger.log(
    '===================================='
  );

  return resultado;

}


/**
 * ============================================================
 * VERIFICAR ONBOARDING
 * ============================================================
 */

function verificarOnboardingPrueba() {

  const estado =
    testEstadoGuardado_();

  if (
    !estado.movimiento_id ||
    !estado.persona_id
  ) {

    throw new Error(
      'No hay una prueba activa registrada.'
    );

  }

  const persona =
    dbPorId_(
      'Personas',
      'persona_id',
      estado.persona_id
    );

  const movimiento =
    dbPorId_(
      'Movimientos',
      'movimiento_id',
      estado.movimiento_id
    );

  const tareas =
    dbBuscar_(
      'Tareas',
      {
        movimiento_id:
          estado.movimiento_id
      }
    );

  /**
   * IDs de todas las tareas.
   */

  const tareaIds =
    new Set(
      tareas.map(
        t => t.tarea_id
      )
    );

  /**
   * Auditoría del movimiento y sus tareas.
   */

  const auditorias =
    dbLeer_(
      'Auditoria'
    ).filter(
      a =>
        a.entidad_id ===
          estado.movimiento_id ||
        tareaIds.has(
          a.entidad_id
        )
    );

  if (!persona) {

    throw new Error(
      'ERROR: No se encontró la persona de prueba.'
    );

  }

  if (
    persona.nombre_completo !==
    TEST_PERSON_NAME
  ) {

    throw new Error(
      'ERROR: Identidad de prueba incorrecta.'
    );

  }

  if (!movimiento) {

    throw new Error(
      'ERROR: No se encontró el movimiento.'
    );

  }

  if (
    !String(
      movimiento.observaciones || ''
    ).includes(
      TEST_MARKER
    )
  ) {

    throw new Error(
      'ERROR: El movimiento no contiene el marcador de prueba.'
    );

  }

  if (
    movimiento.persona_id !==
    estado.persona_id
  ) {

    throw new Error(
      'ERROR: Relación persona/movimiento incorrecta.'
    );

  }

  if (
    movimiento.tipo !==
    'ONBOARDING'
  ) {

    throw new Error(
      'ERROR: El movimiento no es onboarding.'
    );

  }

  if (
    movimiento.operacion_id !==
    TEST_OPERATION
  ) {

    throw new Error(
      'ERROR: Operación incorrecta.'
    );

  }

  if (
    movimiento.departamento_id !==
    TEST_DEPARTMENT
  ) {

    throw new Error(
      'ERROR: Departamento incorrecto.'
    );

  }

  if (
    movimiento.puesto_id !==
    TEST_POSITION
  ) {

    throw new Error(
      'ERROR: Puesto incorrecto.'
    );

  }

  /**
   * En la prueba base esperamos 12.
   *
   * En V1.4 puede haber más si ya se añadió
   * una tarea manual.
   */

  if (
    tareas.length < 12
  ) {

    throw new Error(
      'ERROR: Se esperaban al menos 12 tareas.'
    );

  }

  const ids =
    tareas.map(
      t => t.tarea_id
    );

  if (
    new Set(ids).size !==
    ids.length
  ) {

    throw new Error(
      'ERROR: Existen tarea_id duplicados.'
    );

  }

  const auditoriaCreacion =
    auditorias.filter(
      a =>
        a.entidad ===
          'MOVIMIENTO' &&
        a.entidad_id ===
          estado.movimiento_id &&
        a.accion ===
          'CREAR_ONBOARDING'
    );

  if (
    auditoriaCreacion.length !== 1
  ) {

    throw new Error(
      'ERROR: Debe existir exactamente un evento CREAR_ONBOARDING.'
    );

  }

  const resultado = {

    ok: true,

    persona: {

      persona_id:
        persona.persona_id,

      nombre:
        persona.nombre_completo,

      estado:
        persona.estado_laboral

    },

    movimiento: {

      movimiento_id:
        movimiento.movimiento_id,

      codigo:
        movimiento.codigo,

      estado:
        movimiento.estado,

      operacion:
        movimiento.operacion_id

    },

    tareas: {

      encontradas:
        tareas.length

    },

    auditoria: {

      eventos_relacionados:
        auditorias.length,

      crear_onboarding:
        auditoriaCreacion.length

    }

  };

  Logger.log(
    '===================================='
  );

  Logger.log(
    'VERIFICACIÓN ONBOARDING DE PRUEBA'
  );

  Logger.log(
    '===================================='
  );

  Logger.log(
    JSON.stringify(
      resultado,
      null,
      2
    )
  );

  Logger.log(
    'RESULTADO: PRUEBA CORRECTA'
  );

  return resultado;

}


/**
 * ============================================================
 * ELIMINAR FILAS SEGÚN CONDICIÓN
 * ============================================================
 */

function testEliminarFilas_(
  tabla,
  condicion
) {

  const sh =
    dbHoja_(tabla);

  const columnas =
    dbColumnas_(tabla);

  const ultimaFila =
    dbUltimaFilaDatos_(
      tabla
    );

  if (
    ultimaFila <= 1
  ) {
    return 0;
  }

  const datos =
    sh.getRange(
      2,
      1,
      ultimaFila - 1,
      columnas.length
    ).getValues();

  const filasEliminar = [];

  datos.forEach(
    (fila, indice) => {

      const objeto =
        dbFilaObjeto_(
          tabla,
          fila
        );

      if (
        condicion(
          objeto
        )
      ) {

        filasEliminar.push(
          indice + 2
        );

      }

    }
  );

  /**
   * Siempre borrar de abajo hacia arriba.
   */

  filasEliminar
    .sort(
      (a, b) =>
        b - a
    )
    .forEach(
      numeroFila => {

        sh.deleteRow(
          numeroFila
        );

      }
    );

  return filasEliminar.length;

}


/**
 * ============================================================
 * LIMPIAR ONBOARDING DE PRUEBA
 * ============================================================
 *
 * ORDEN:
 *
 * 1. Obtener IDs de todas las tareas.
 * 2. Eliminar auditoría del movimiento Y las tareas.
 * 3. Eliminar tareas.
 * 4. Eliminar movimiento.
 * 5. Eliminar persona.
 * 6. Verificar.
 * 7. Eliminar ScriptProperties.
 */

function limpiarOnboardingPrueba() {

  const estado =
    testEstadoGuardado_();

  if (
    !estado.movimiento_id ||
    !estado.persona_id
  ) {

    throw new Error(
      'No existe una prueba activa registrada.'
    );

  }

  const persona =
    dbPorId_(
      'Personas',
      'persona_id',
      estado.persona_id
    );

  const movimiento =
    dbPorId_(
      'Movimientos',
      'movimiento_id',
      estado.movimiento_id
    );

  if (
    !persona ||
    !movimiento
  ) {

    throw new Error(
      'La prueba está incompleta. ' +
      'No se realizará ninguna eliminación automática.'
    );

  }

  if (
    persona.nombre_completo !==
    TEST_PERSON_NAME
  ) {

    throw new Error(
      'SEGURIDAD: La persona no coincide con el registro ficticio.'
    );

  }

  if (
    !String(
      movimiento.observaciones || ''
    ).includes(
      TEST_MARKER
    )
  ) {

    throw new Error(
      'SEGURIDAD: El movimiento no contiene el marcador de prueba.'
    );

  }

  if (
    movimiento.persona_id !==
    estado.persona_id
  ) {

    throw new Error(
      'SEGURIDAD: Relación persona/movimiento incorrecta.'
    );

  }

  const movimientosPersona =
    dbBuscar_(
      'Movimientos',
      {
        persona_id:
          estado.persona_id
      }
    );

  if (
    movimientosPersona.length !== 1
  ) {

    throw new Error(
      'SEGURIDAD: La persona ficticia tiene más de un movimiento.'
    );

  }

  /**
   * Capturar tareas ANTES de eliminarlas.
   */

  const tareas =
    dbBuscar_(
      'Tareas',
      {
        movimiento_id:
          estado.movimiento_id
      }
    );

  const tareaIds =
    new Set(
      tareas.map(
        t =>
          t.tarea_id
      )
    );

  const lock =
    LockService
      .getScriptLock();

  if (
    !lock.tryLock(
      30000
    )
  ) {

    throw new Error(
      'No fue posible obtener el bloqueo de escritura.'
    );

  }

  try {

    Logger.log(
      '===================================='
    );

    Logger.log(
      'LIMPIEZA DE PRUEBA'
    );

    Logger.log(
      '===================================='
    );

    /**
     * 1. Auditoría relacionada.
     *
     * Se borra cuando:
     *
     * entidad_id = movimiento
     * O
     * entidad_id = cualquiera de sus tareas.
     */

    const auditoriasEliminadas =
      testEliminarFilas_(
        'Auditoria',
        r =>
          r.entidad_id ===
            estado.movimiento_id ||
          tareaIds.has(
            r.entidad_id
          )
      );

    /**
     * 2. Tareas.
     */

    const tareasEliminadas =
      testEliminarFilas_(
        'Tareas',
        r =>
          r.movimiento_id ===
          estado.movimiento_id
      );

    /**
     * 3. Movimiento.
     */

    const movimientosEliminados =
      testEliminarFilas_(
        'Movimientos',
        r =>
          r.movimiento_id ===
          estado.movimiento_id
      );

    /**
     * 4. Persona.
     */

    const personasEliminadas =
      testEliminarFilas_(
        'Personas',
        r =>
          r.persona_id ===
            estado.persona_id &&
          r.nombre_completo ===
            TEST_PERSON_NAME
      );

    SpreadsheetApp.flush();

    /**
     * Verificación posterior.
     */

    const movimientoRestante =
      dbPorId_(
        'Movimientos',
        'movimiento_id',
        estado.movimiento_id
      );

    const personaRestante =
      dbPorId_(
        'Personas',
        'persona_id',
        estado.persona_id
      );

    const tareasRestantes =
      dbBuscar_(
        'Tareas',
        {
          movimiento_id:
            estado.movimiento_id
        }
      );

    const auditoriasRestantes =
      dbLeer_(
        'Auditoria'
      ).filter(
        a =>
          a.entidad_id ===
            estado.movimiento_id ||
          tareaIds.has(
            a.entidad_id
          )
      );

    if (
      movimientoRestante ||
      personaRestante ||
      tareasRestantes.length ||
      auditoriasRestantes.length
    ) {

      throw new Error(
        'La limpieza no pudo verificarse completamente.'
      );

    }

    /**
     * Solo después de confirmar la limpieza.
     */

    testLimpiarEstado_();

    const resultado = {

      ok: true,

      auditorias_eliminadas:
        auditoriasEliminadas,

      tareas_eliminadas:
        tareasEliminadas,

      movimientos_eliminados:
        movimientosEliminados,

      personas_eliminadas:
        personasEliminadas

    };

    Logger.log(
      JSON.stringify(
        resultado,
        null,
        2
      )
    );

    Logger.log(
      '===================================='
    );

    Logger.log(
      'RESULTADO: LIMPIEZA COMPLETADA'
    );

    Logger.log(
      '===================================='
    );

    return resultado;

  } finally {

    lock.releaseLock();

  }

}


/**
 * ============================================================
 * VERIFICAR LIMPIEZA
 * ============================================================
 */

function verificarLimpiezaPrueba() {

  const propiedades =
    testEstadoGuardado_();

  const movimientos =
    dbLeer_(
      'Movimientos'
    ).filter(
      m =>
        String(
          m.observaciones || ''
        ).includes(
          TEST_MARKER
        )
    );

  const personas =
    dbLeer_(
      'Personas'
    ).filter(
      p =>
        p.nombre_completo ===
        TEST_PERSON_NAME
    );

  const tareas =
    dbLeer_(
      'Tareas'
    ).filter(
      t => {

        /**
         * Una tarea de prueba normal desaparece
         * junto con su movimiento.
         *
         * Aquí detectamos tareas cuyo movimiento
         * ya no existe.
         */

        const movimiento =
          dbPorId_(
            'Movimientos',
            'movimiento_id',
            t.movimiento_id
          );

        return (
          !movimiento &&
          (
            t.creado_por ===
              testEmail_()
          )
        );

      }
    );

  /**
   * Auditoría huérfana de tareas.
   *
   * En producción no eliminaremos tareas,
   * por lo que una auditoría TAREA sin tarea
   * asociada indica residuos de pruebas.
   */

  const idsTareasExistentes =
    new Set(
      dbLeer_(
        'Tareas'
      ).map(
        t =>
          t.tarea_id
      )
    );

  const auditoriasHuerfanas =
    dbLeer_(
      'Auditoria'
    ).filter(
      a =>
        a.usuario ===
          testEmail_() &&
        a.entidad ===
          'TAREA' &&
        !idsTareasExistentes.has(
          a.entidad_id
        )
    );

  const correcto =
    !propiedades.movimiento_id &&
    !propiedades.persona_id &&
    movimientos.length === 0 &&
    personas.length === 0 &&
    tareas.length === 0 &&
    auditoriasHuerfanas.length === 0;

  const resultado = {

    ok:
      correcto,

    propiedades_activas:
      !!(
        propiedades.movimiento_id ||
        propiedades.persona_id
      ),

    movimientos_prueba:
      movimientos.length,

    personas_prueba:
      personas.length,

    tareas_huerfanas:
      tareas.length,

    auditorias_tarea_huerfanas:
      auditoriasHuerfanas.length

  };

  Logger.log(
    JSON.stringify(
      resultado,
      null,
      2
    )
  );

  if (!correcto) {

    throw new Error(
      'Todavía quedan referencias de la prueba.'
    );

  }

  Logger.log(
    'RESULTADO: BASE LIMPIA'
  );

  return resultado;

}


/**
 * ============================================================
 * LIMPIAR AUDITORÍA HUÉRFANA DE PRUEBAS ANTERIORES
 * ============================================================
 *
 * ESTA FUNCIÓN ES PARA EL CASO ACTUAL:
 *
 * La limpieza antigua borró movimiento/persona/tareas,
 * pero dejó eventos de auditoría cuyo entidad_id
 * correspondía a tarea_id.
 *
 * Seguridad:
 *
 * - Solo considera entidad = TAREA.
 * - Solo considera eventos creados por TEST_EMAIL.
 * - Solo elimina auditorías cuyo entidad_id YA NO EXISTE
 *   en la tabla Tareas.
 *
 * No toca auditorías de movimientos.
 * No toca auditorías de tareas existentes.
 */

function limpiarAuditoriaPruebaHuerfana() {

  pruebaUsuarioDesarrollo();

  const email =
    testEmail_();

  const tareasExistentes =
    dbLeer_(
      'Tareas'
    );

  const idsExistentes =
    new Set(
      tareasExistentes.map(
        t =>
          t.tarea_id
      )
    );

  const candidatas =
    dbLeer_(
      'Auditoria'
    ).filter(
      a =>
        a.usuario === email &&
        a.entidad === 'TAREA' &&
        !idsExistentes.has(
          a.entidad_id
        )
    );

  if (!candidatas.length) {

    Logger.log(
      'No existen auditorías huérfanas de tareas.'
    );

    return {

      ok: true,

      eliminadas: 0

    };

  }

  const idsCandidatos =
    new Set(
      candidatas.map(
        a =>
          a.evento_id
      )
    );

  const lock =
    LockService
      .getScriptLock();

  if (
    !lock.tryLock(
      30000
    )
  ) {

    throw new Error(
      'No fue posible obtener el bloqueo de escritura.'
    );

  }

  try {

    const eliminadas =
      testEliminarFilas_(
        'Auditoria',
        r =>
          idsCandidatos.has(
            r.evento_id
          )
      );

    SpreadsheetApp.flush();

    const restantes =
      dbLeer_(
        'Auditoria'
      ).filter(
        a =>
          idsCandidatos.has(
            a.evento_id
          )
      );

    if (
      restantes.length
    ) {

      throw new Error(
        'No fue posible limpiar completamente la auditoría huérfana.'
      );

    }

    Logger.log(
      'Auditorías huérfanas eliminadas: ' +
      eliminadas
    );

    return {

      ok: true,

      eliminadas:
        eliminadas

    };

  } finally {

    lock.releaseLock();

  }

}