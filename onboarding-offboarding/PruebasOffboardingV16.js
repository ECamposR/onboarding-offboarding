/**
 * ============================================================
 * ONBOARDING / OFFBOARDING
 * PruebasOffboardingV16.gs
 * Versión: 1.6.0-dev
 * ============================================================
 *
 * Prueba integral del motor de offboarding.
 *
 * Utiliza un EMPLEADO LEGACY:
 *
 * - No existe previamente en Personas.
 * - No tiene onboarding.
 * - Se conocen algunos accesos.
 * - Se conoce una laptop asignada.
 *
 * Prueba:
 *
 * - Creación de persona legacy.
 * - Creación de OFF-2026-XXXX.
 * - Generación condicional de tareas.
 * - Baja externa.
 * - Revocación local.
 * - Recuperación de activos.
 * - Generación de OFF-034.
 * - Cierre completo.
 * - Persona INACTIVA.
 *
 * Al finalizar NO limpia automáticamente.
 */

const TEST_OFF_MARKER =
  '[TEST_OFFBOARDING_V16]';

const TEST_OFF_PERSON_NAME =
  '__TEST__ Empleado Legacy Offboarding';

const TEST_OFF_EMAIL =
  'legacy.offboarding@prohygiene.com';

const TEST_OFF_LAPTOP =
  'TEST-OFF-LAP-001';

const TEST_OFF_TICKET =
  'TEST-OFF-JIRA-001';

const TEST_OFF_PROP_MOV =
  'OO_TEST_OFF_MOVIMIENTO';

const TEST_OFF_PROP_PERSONA =
  'OO_TEST_OFF_PERSONA';


/**
 * ============================================================
 * ESTADO DE PRUEBA
 * ============================================================
 */

function testOffEstado_() {

  const props =
    PropertiesService
      .getScriptProperties();

  return {

    movimiento_id:
      props.getProperty(
        TEST_OFF_PROP_MOV
      ) || '',

    persona_id:
      props.getProperty(
        TEST_OFF_PROP_PERSONA
      ) || ''

  };
}


function testOffGuardar_(
  movimientoId,
  personaId
) {

  PropertiesService
    .getScriptProperties()
    .setProperties({

      [TEST_OFF_PROP_MOV]:
        movimientoId,

      [TEST_OFF_PROP_PERSONA]:
        personaId

    });
}


function testOffLimpiarProps_() {

  const props =
    PropertiesService
      .getScriptProperties();

  props.deleteProperty(
    TEST_OFF_PROP_MOV
  );

  props.deleteProperty(
    TEST_OFF_PROP_PERSONA
  );
}


/**
 * ============================================================
 * ENTRADA DE PRUEBA
 * ============================================================
 */

function testOffEntrada_() {

  const email =
    testEmail_();

  return {

    nombre_completo:
      TEST_OFF_PERSON_NAME,

    correo_corporativo:
      TEST_OFF_EMAIL,

    operacion_id:
      'SV-SS',

    departamento_id:
      'VENTAS',

    puesto_id:
      'VENDEDOR',

    /**
     * Fecha actual del ciclo de prueba.
     *
     * El cierre puede realizarse inmediatamente.
     */
    fecha_salida:
      '2026-09-30',

    rrhh_email:
      email,

    it_email:
      email,

    jefatura_email:
      email,

    observaciones:
      TEST_OFF_MARKER +
      ' Empleado ficticio legacy.',

    contexto: {

      extension_asignada:
        true,

      tiene_datos_drive:
        true,

      informacion_a_transferir:
        true

    },

    accesos_conocidos: [

      {

        sistema_id:
          'CORREO',

        usuario_sistema:
          TEST_OFF_EMAIL,

        estado:
          'HABILITADO'

      },

      {

        sistema_id:
          'REQUISICIONES',

        usuario_sistema:
          'legacy.test',

        estado:
          'HABILITADO'

      }

    ],

    activos_conocidos: [

      {

        tipo_activo:
          'LAPTOP',

        identificador:
          TEST_OFF_LAPTOP,

        descripcion:
          'Laptop ficticia prueba Offboarding V1.6',

        fecha_asignacion:
          '2025-01-15'

      }

    ]

  };
}


/**
 * ============================================================
 * PRUEBA INTEGRAL
 * ============================================================
 */

function pruebaOffboardingV16() {

  Logger.log(
    '===================================='
  );

  Logger.log(
    'PRUEBA OFFBOARDING V1.6'
  );

  Logger.log(
    '===================================='
  );

  const previo =
    testOffEstado_();

  if (
    previo.movimiento_id ||
    previo.persona_id
  ) {

    throw new Error(
      'Ya existe una prueba de offboarding activa.'
    );

  }

  /**
   * ----------------------------------------------------------
   * 1. VISTA PREVIA
   * ----------------------------------------------------------
   */

  const entrada =
    testOffEntrada_();

  const preview =
    apiPrevisualizarOffboarding(
      entrada
    );

  if (
    preview.cantidad_tareas !==
    13
  ) {

    throw new Error(
      'Se esperaban 13 tareas iniciales. ' +
      'Encontradas: ' +
      preview.cantidad_tareas
    );

  }

  Logger.log(
    'Vista previa: 13 tareas OK'
  );

  /**
   * ----------------------------------------------------------
   * 2. CREAR OFFBOARDING
   * ----------------------------------------------------------
   */

  const creado =
    apiCrearOffboarding(
      entrada
    );

  testOffGuardar_(

    creado.movimiento_id,

    creado.persona_id

  );

  if (
    creado.tareas_generadas !==
    13
  ) {

    throw new Error(
      'La creación no generó 13 tareas.'
    );

  }

  Logger.log(
    'Movimiento creado: ' +
    creado.codigo
  );

  Logger.log(
    'Persona legacy creada: OK'
  );

  /**
   * ----------------------------------------------------------
   * 3. SOLICITUD DE BAJA EXTERNA
   * ----------------------------------------------------------
   */

  const solicitud =
    apiRegistrarSolicitudBajaExterna({

      movimiento_id:
        creado.movimiento_id,

      referencia:
        TEST_OFF_TICKET

    });

  if (
    solicitud.accesos_solicitados !==
    1
  ) {

    throw new Error(
      'Se esperaba 1 acceso externo.'
    );

  }

  let correo =
    dbBuscar_(
      'Accesos',
      {
        persona_id:
          creado.persona_id,

        sistema_id:
          'CORREO'
      }
    )[0];

  if (
    correo.estado !==
    'BAJA_SOLICITADA'
  ) {

    throw new Error(
      'Correo no quedó en BAJA_SOLICITADA.'
    );

  }

  Logger.log(
    'Solicitud baja externa: OK'
  );

  /**
   * ----------------------------------------------------------
   * 4. CONFIRMAR REVOCACIÓN EXTERNA
   * ----------------------------------------------------------
   */

  apiConfirmarRevocacionExterna({

    movimiento_id:
      creado.movimiento_id,

    sistema_id:
      'CORREO'

  });

  correo =
    dbBuscar_(
      'Accesos',
      {
        persona_id:
          creado.persona_id,

        sistema_id:
          'CORREO'
      }
    )[0];

  if (
    correo.estado !==
    'REVOCADO'
  ) {

    throw new Error(
      'Correo no quedó REVOCADO.'
    );

  }

  Logger.log(
    'Revocación externa: OK'
  );

  /**
   * ----------------------------------------------------------
   * 5. REVOCAR REQUISICIONES
   * ----------------------------------------------------------
   */

  apiRevocarAccesoLocal({

    movimiento_id:
      creado.movimiento_id,

    sistema_id:
      'REQUISICIONES'

  });

  const requisiciones =
    dbBuscar_(
      'Accesos',
      {
        persona_id:
          creado.persona_id,

        sistema_id:
          'REQUISICIONES'
      }
    )[0];

  if (
    requisiciones.estado !==
    'REVOCADO'
  ) {

    throw new Error(
      'Requisiciones no quedó REVOCADO.'
    );

  }

  Logger.log(
    'Revocación local: OK'
  );

  /**
   * ----------------------------------------------------------
   * 6. DEVOLUCIÓN DE LAPTOP
   * ----------------------------------------------------------
   */

  const laptop =
    dbBuscar_(
      'Activos',
      {
        persona_id:
          creado.persona_id
      }
    ).find(
      a =>
        a.identificador ===
        TEST_OFF_LAPTOP
    );

  if (!laptop) {

    throw new Error(
      'No se encontró laptop de prueba.'
    );

  }

  apiConfirmarDevolucionActivo({

    movimiento_id:
      creado.movimiento_id,

    asignacion_id:
      laptop.asignacion_id

  });

  const laptopDevuelta =
    dbPorId_(
      'Activos',
      'asignacion_id',
      laptop.asignacion_id
    );

  if (
    laptopDevuelta.estado !==
    'DEVUELTO'
  ) {

    throw new Error(
      'Laptop no quedó DEVUELTA.'
    );

  }

  Logger.log(
    'Devolución de laptop: OK'
  );

  /**
   * Debió generarse OFF-034.
   */

  let tareas =
    dbBuscar_(
      'Tareas',
      {
        movimiento_id:
          creado.movimiento_id
      }
    );

  if (
    tareas.length !==
    14
  ) {

    throw new Error(
      'Después de recuperar equipo se esperaban 14 tareas. ' +
      'Encontradas: ' +
      tareas.length
    );

  }

  if (
    !tareas.some(
      t =>
        t.codigo_catalogo ===
        'OFF-034'
    )
  ) {

    throw new Error(
      'No se generó OFF-034.'
    );

  }

  Logger.log(
    'OFF-034 generado: OK'
  );

  /**
   * ----------------------------------------------------------
   * 7. COMPLETAR EL RESTO DEL CHECKLIST
   * ----------------------------------------------------------
   *
   * Los pasos especializados anteriores ya completaron:
   *
   * OFF-004
   * OFF-005
   * OFF-012
   * OFF-030
   *
   * El resto se simula como completado mediante
   * el motor genérico de tareas.
   */

  tareas =
    dbBuscar_(
      'Tareas',
      {
        movimiento_id:
          creado.movimiento_id
      }
    );

  const pendientes =
    tareas.filter(
      t =>
        !tareaEsResuelta_(
          t.estado
        )
    );

  pendientes.forEach(
    tarea => {

      apiCambiarEstadoTareaOffboarding({

        tarea_id:
          tarea.tarea_id,

        estado:
          'COMPLETADA',

        motivo:
          '',

        observaciones:
          'Completada durante prueba V1.6.'

      });

    }
  );

  /**
   * ----------------------------------------------------------
   * 8. VERIFICAR CIERRE
   * ----------------------------------------------------------
   */

  const detalle =
    apiDetalleOffboarding(
      creado.movimiento_id
    );

  if (
    detalle.movimiento.estado !==
    'COMPLETADO'
  ) {

    throw new Error(
      'El offboarding no quedó COMPLETADO.'
    );

  }

  if (
    detalle.persona.estado_laboral !==
    'INACTIVO'
  ) {

    throw new Error(
      'La persona no quedó INACTIVA.'
    );

  }

  if (
    detalle.resumen
      .pendientes_obligatorias !==
    0
  ) {

    throw new Error(
      'Quedaron tareas obligatorias pendientes.'
    );

  }

  Logger.log(
    '===================================='
  );

  Logger.log(
    'RESULTADO V1.6'
  );

  Logger.log(
    '===================================='
  );

  Logger.log(
    JSON.stringify(
      {

        codigo:
          detalle.movimiento.codigo,

        persona:
          detalle.persona.nombre_completo,

        estado_persona:
          detalle.persona.estado_laboral,

        estado_movimiento:
          detalle.movimiento.estado,

        tareas:
          detalle.tareas.length,

        pendientes:
          detalle.resumen
            .pendientes_obligatorias,

        accesos:
          detalle.accesos.map(
            a => ({
              sistema:
                a.sistema_id,

              estado:
                a.estado
            })
          ),

        activos:
          detalle.activos.map(
            a => ({
              identificador:
                a.identificador,

              estado:
                a.estado
            })
          )

      },
      null,
      2
    )
  );

  Logger.log(
    '===================================='
  );

  Logger.log(
    'PRUEBA V1.6 CORRECTA'
  );

  Logger.log(
    'NO LIMPIAR TODAVÍA.'
  );

  Logger.log(
    'Revisá Movimientos, Tareas, Accesos, Activos y Auditoria.'
  );

  Logger.log(
    '===================================='
  );

  return detalle;
}


/**
 * ============================================================
 * LIMPIEZA V1.6
 * ============================================================
 */

function limpiarOffboardingPruebaV16() {

  const estado =
    testOffEstado_();

  if (
    !estado.movimiento_id ||
    !estado.persona_id
  ) {

    throw new Error(
      'No existe una prueba V1.6 activa.'
    );

  }

  const movimiento =
    dbPorId_(
      'Movimientos',
      'movimiento_id',
      estado.movimiento_id
    );

  const persona =
    dbPorId_(
      'Personas',
      'persona_id',
      estado.persona_id
    );

  if (
    !movimiento ||
    !persona
  ) {

    throw new Error(
      'La prueba V1.6 está incompleta.'
    );

  }

  if (
    persona.nombre_completo !==
    TEST_OFF_PERSON_NAME
  ) {

    throw new Error(
      'SEGURIDAD: persona incorrecta.'
    );

  }

  if (
    !String(
      movimiento.observaciones || ''
    ).includes(
      TEST_OFF_MARKER
    )
  ) {

    throw new Error(
      'SEGURIDAD: movimiento sin marcador de prueba.'
    );

  }

  const tareas =
    dbBuscar_(
      'Tareas',
      {
        movimiento_id:
          estado.movimiento_id
      }
    );

  const accesos =
    dbBuscar_(
      'Accesos',
      {
        persona_id:
          estado.persona_id
      }
    );

  const activos =
    dbBuscar_(
      'Activos',
      {
        persona_id:
          estado.persona_id
      }
    );

  const entidadIds =
    new Set([
      estado.movimiento_id,
      estado.persona_id,
      ...tareas.map(
        t =>
          t.tarea_id
      ),
      ...accesos.map(
        a =>
          a.acceso_id
      ),
      ...activos.map(
        a =>
          a.asignacion_id
      )
    ]);

  const lock =
    LockService.getScriptLock();

  if (
    !lock.tryLock(30000)
  ) {

    throw new Error(
      'No fue posible obtener el bloqueo.'
    );

  }

  try {

    const auditoriasEliminadas =
      testEliminarFilas_(
        'Auditoria',
        r =>
          entidadIds.has(
            r.entidad_id
          )
      );

    const tareasEliminadas =
      testEliminarFilas_(
        'Tareas',
        r =>
          r.movimiento_id ===
          estado.movimiento_id
      );

    const accesosEliminados =
      testEliminarFilas_(
        'Accesos',
        r =>
          r.persona_id ===
          estado.persona_id
      );

    const activosEliminados =
      testEliminarFilas_(
        'Activos',
        r =>
          r.persona_id ===
          estado.persona_id
      );

    const movimientosEliminados =
      testEliminarFilas_(
        'Movimientos',
        r =>
          r.movimiento_id ===
          estado.movimiento_id
      );

    const personasEliminadas =
      testEliminarFilas_(
        'Personas',
        r =>
          r.persona_id ===
            estado.persona_id &&
          r.nombre_completo ===
            TEST_OFF_PERSON_NAME
      );

    SpreadsheetApp.flush();

    testOffLimpiarProps_();

    const resultado = {

      ok: true,

      auditorias_eliminadas:
        auditoriasEliminadas,

      tareas_eliminadas:
        tareasEliminadas,

      accesos_eliminados:
        accesosEliminados,

      activos_eliminados:
        activosEliminados,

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
      'RESULTADO: LIMPIEZA V1.6 COMPLETADA'
    );

    return resultado;

  } finally {

    lock.releaseLock();

  }
}


/**
 * ============================================================
 * VERIFICAR LIMPIEZA V1.6
 * ============================================================
 */

function verificarLimpiezaOffboardingV16() {

  const propiedades =
    testOffEstado_();

  const personas =
    dbLeer_(
      'Personas'
    ).filter(
      p =>
        p.nombre_completo ===
        TEST_OFF_PERSON_NAME
    );

  const movimientos =
    dbLeer_(
      'Movimientos'
    ).filter(
      m =>
        String(
          m.observaciones || ''
        ).includes(
          TEST_OFF_MARKER
        )
    );

  const accesos =
    dbLeer_(
      'Accesos'
    ).filter(
      a =>
        a.usuario_sistema ===
          TEST_OFF_EMAIL
    );

  const activos =
    dbLeer_(
      'Activos'
    ).filter(
      a =>
        a.identificador ===
          TEST_OFF_LAPTOP
    );

  const correcto =
    !propiedades.movimiento_id &&
    !propiedades.persona_id &&
    personas.length === 0 &&
    movimientos.length === 0 &&
    accesos.length === 0 &&
    activos.length === 0;

  const resultado = {

    ok:
      correcto,

    propiedades_activas:
      !!(
        propiedades.movimiento_id ||
        propiedades.persona_id
      ),

    personas:
      personas.length,

    movimientos:
      movimientos.length,

    accesos:
      accesos.length,

    activos:
      activos.length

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
      'Todavía quedan residuos de la prueba V1.6.'
    );

  }

  Logger.log(
    'RESULTADO: BASE V1.6 LIMPIA'
  );

  return resultado;
}