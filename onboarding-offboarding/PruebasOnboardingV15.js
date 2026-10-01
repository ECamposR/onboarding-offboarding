/**
 * ============================================================
 * ONBOARDING / OFFBOARDING
 * PruebasOnboardingV15.gs
 * Versión: 1.5.0-dev
 * ============================================================
 *
 * Prueba integral V1.5.
 *
 * REQUIERE:
 *
 * Pruebas.gs
 * TEST_EMAIL configurado.
 *
 * ESTA PRUEBA SÍ ESCRIBE INFORMACIÓN FICTICIA.
 *
 * Al terminar:
 *
 * 1. Revisar Sheets.
 * 2. Ejecutar limpiarOnboardingPruebaV15().
 * 3. Ejecutar verificarLimpiezaPruebaV15().
 */

const TEST_V15_TICKET =
  'TEST-JIRA-001';

const TEST_V15_CORREO =
  'empleado.prueba@prohygiene.com';

const TEST_V15_EQUIPO =
  'TEST-LAP-001';


/**
 * ============================================================
 * PRUEBA INTEGRAL
 * ============================================================
 */

function pruebaOnboardingV15() {

  Logger.log(
    '===================================='
  );

  Logger.log(
    'PRUEBA ONBOARDING V1.5'
  );

  Logger.log(
    '===================================='
  );

  const previo =
    testEstadoGuardado_();

  if (
    previo.movimiento_id ||
    previo.persona_id
  ) {

    throw new Error(
      'Ya existe una prueba activa.'
    );

  }

  /**
   * 1. Crear onboarding base.
   */
  const creado =
    crearOnboardingPruebaControlado();

  const movimientoId =
    creado.movimiento_id;

  /**
   * 2. Registrar ticket.
   */
  const ticket =
    apiRegistrarReferenciaTicket({

      movimiento_id:
        movimientoId,

      referencia:
        TEST_V15_TICKET

    });

  if (
    ticket.referencia !==
    TEST_V15_TICKET
  ) {

    throw new Error(
      'No se registró correctamente el ticket.'
    );

  }

  Logger.log(
    'Ticket: OK'
  );

  /**
   * 3. Confirmar recepción del correo.
   *
   * Debe crear Acceso = REPORTADO.
   */
  apiConfirmarRecepcionAcceso({

    movimiento_id:
      movimientoId,

    sistema_id:
      'CORREO',

    usuario_sistema:
      TEST_V15_CORREO,

    observaciones:
      'Correo recibido durante prueba V1.5.'

  });

  let accesos =
    dbBuscar_(
      'Accesos',
      {
        persona_id:
          creado.persona_id,

        sistema_id:
          'CORREO'
      }
    );

  if (
    accesos.length !== 1 ||
    accesos[0].estado !==
      'REPORTADO'
  ) {

    throw new Error(
      'El acceso CORREO no quedó REPORTADO.'
    );

  }

  Logger.log(
    'Recepción CORREO: REPORTADO OK'
  );

  /**
   * 4. IT confirma que funciona.
   *
   * Debe pasar a HABILITADO.
   */
  apiConfirmarAccesoHabilitado({

    movimiento_id:
      movimientoId,

    sistema_id:
      'CORREO',

    usuario_sistema:
      TEST_V15_CORREO

  });

  accesos =
    dbBuscar_(
      'Accesos',
      {
        persona_id:
          creado.persona_id,

        sistema_id:
          'CORREO'
      }
    );

  if (
    accesos.length !== 1 ||
    accesos[0].estado !==
      'HABILITADO'
  ) {

    throw new Error(
      'El acceso CORREO no quedó HABILITADO.'
    );

  }

  Logger.log(
    'CORREO HABILITADO: OK'
  );

  /**
   * Confirmar que Personas recibió el correo.
   */
  const persona =
    dbPorId_(
      'Personas',
      'persona_id',
      creado.persona_id
    );

  if (
    persona.correo_corporativo !==
    TEST_V15_CORREO
  ) {

    throw new Error(
      'No se actualizó correo_corporativo.'
    );

  }

  Logger.log(
    'Correo en Personas: OK'
  );

  /**
   * 5. Registrar equipo.
   *
   * Debe:
   * - crear Activo;
   * - completar ON-011;
   * - generar ON-012/013/014/015;
   * - completar ON-012.
   */
  const equipo =
    apiRegistrarEquipoOnboarding({

      movimiento_id:
        movimientoId,

      tipo_activo:
        'LAPTOP',

      identificador:
        TEST_V15_EQUIPO,

      descripcion:
        'Laptop ficticia para pruebas V1.5',

      fecha_asignacion:
        '2026-10-14'

    });

  if (
    equipo.tareas_generadas.length !== 4
  ) {

    throw new Error(
      'Se esperaban 4 tareas generadas por equipo.'
    );

  }

  Logger.log(
    'Equipo registrado: OK'
  );

  Logger.log(
    'Tareas equipo: ' +
    equipo.tareas_generadas.join(', ')
  );

  /**
   * 6. Activar requisitos técnicos.
   */
  const tecnicas =
    apiActivarRequisitosTecnicosOnboarding({

      movimiento_id:
        movimientoId,

      condiciones: [
        'REQUIERE_DOMINIO',
        'REQUIERE_IMPRESORA',
        'REQUIERE_EXTENSION',
        'REQUIERE_IVENTAS'
      ]

    });

  if (
    tecnicas.cantidad_generada !== 5
  ) {

    throw new Error(
      'Se esperaban 5 tareas técnicas adicionales.'
    );

  }

  Logger.log(
    'Requisitos técnicos: OK'
  );

  /**
   * 7. Ejecutar nuevamente.
   *
   * Debe ser idempotente y generar 0.
   */
  const repetida =
    apiActivarRequisitosTecnicosOnboarding({

      movimiento_id:
        movimientoId,

      condiciones: [
        'REQUIERE_DOMINIO',
        'REQUIERE_IMPRESORA',
        'REQUIERE_EXTENSION',
        'REQUIERE_IVENTAS'
      ]

    });

  if (
    repetida.cantidad_generada !== 0
  ) {

    throw new Error(
      'Se generaron tareas duplicadas.'
    );

  }

  Logger.log(
    'Idempotencia: OK'
  );

  /**
   * 8. Verificar total.
   *
   * 12 iniciales
   * + 4 equipo
   * + 5 técnicas
   * = 21
   */
  const detalle =
    apiDetalleOnboarding(
      movimientoId
    );

  if (
    detalle.tareas.length !== 21
  ) {

    throw new Error(
      'Se esperaban 21 tareas. Encontradas: ' +
      detalle.tareas.length
    );

  }

  if (
    detalle.accesos.length !== 1
  ) {

    throw new Error(
      'Se esperaba 1 acceso registrado.'
    );

  }

  if (
    detalle.activos.length !== 1
  ) {

    throw new Error(
      'Se esperaba 1 activo registrado.'
    );

  }

  if (
    detalle.movimiento.ticket_referencia !==
    TEST_V15_TICKET
  ) {

    throw new Error(
      'La referencia del ticket no coincide.'
    );

  }

  Logger.log(
    '===================================='
  );

  Logger.log(
    'RESULTADO V1.5'
  );

  Logger.log(
    '===================================='
  );

  Logger.log(
    JSON.stringify(
      {

        codigo:
          detalle.movimiento.codigo,

        estado:
          detalle.movimiento.estado_etiqueta,

        ticket:
          detalle.movimiento.ticket_referencia,

        tareas:
          detalle.tareas.length,

        accesos:
          detalle.accesos.length,

        estado_correo:
          detalle.accesos[0].estado,

        activos:
          detalle.activos.length,

        equipo:
          detalle.activos[0].identificador,

        progreso:
          detalle.resumen.progreso

      },
      null,
      2
    )
  );

  Logger.log(
    '===================================='
  );

  Logger.log(
    'PRUEBA V1.5 CORRECTA'
  );

  Logger.log(
    'NO LIMPIAR TODAVÍA.'
  );

  Logger.log(
    'Revisá Accesos, Activos, Tareas y Auditoria.'
  );

  Logger.log(
    '===================================='
  );

  return detalle;
}


/**
 * ============================================================
 * LIMPIEZA V1.5
 * ============================================================
 *
 * Elimina primero:
 *
 * - Auditoría de accesos.
 * - Auditoría de activos.
 * - Accesos.
 * - Activos.
 *
 * Después reutiliza limpiarOnboardingPrueba(),
 * que elimina:
 *
 * - Auditoría movimiento/tareas.
 * - Tareas.
 * - Movimiento.
 * - Persona.
 */

function limpiarOnboardingPruebaV15() {

  const estado =
    testEstadoGuardado_();

  if (
    !estado.movimiento_id ||
    !estado.persona_id
  ) {

    throw new Error(
      'No existe una prueba V1.5 activa.'
    );

  }

  const accesos =
    dbBuscar_(
      'Accesos',
      {
        persona_id:
          estado.persona_id
      }
    ).filter(
      a =>
        a.movimiento_alta_id ===
        estado.movimiento_id
    );

  const activos =
    dbBuscar_(
      'Activos',
      {
        persona_id:
          estado.persona_id
      }
    ).filter(
      a =>
        a.movimiento_alta_id ===
        estado.movimiento_id
    );

  const accesoIds =
    new Set(
      accesos.map(
        a =>
          a.acceso_id
      )
    );

  const activoIds =
    new Set(
      activos.map(
        a =>
          a.asignacion_id
      )
    );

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
          accesoIds.has(
            r.entidad_id
          ) ||
          activoIds.has(
            r.entidad_id
          )
      );

    const accesosEliminados =
      testEliminarFilas_(
        'Accesos',
        r =>
          accesoIds.has(
            r.acceso_id
          )
      );

    const activosEliminados =
      testEliminarFilas_(
        'Activos',
        r =>
          activoIds.has(
            r.asignacion_id
          )
      );

    SpreadsheetApp.flush();

    Logger.log(
      'Auditorías acceso/activo eliminadas: ' +
      auditoriasEliminadas
    );

    Logger.log(
      'Accesos eliminados: ' +
      accesosEliminados
    );

    Logger.log(
      'Activos eliminados: ' +
      activosEliminados
    );

  } finally {

    lock.releaseLock();

  }

  /**
   * Ahora eliminar movimiento, tareas y persona.
   */
  return limpiarOnboardingPrueba();
}


/**
 * ============================================================
 * VERIFICACIÓN DE LIMPIEZA V1.5
 * ============================================================
 */

function verificarLimpiezaPruebaV15() {

  const base =
    verificarLimpiezaPrueba();

  const accesosTest =
    dbLeer_(
      'Accesos'
    ).filter(
      a =>
        a.usuario_sistema ===
        TEST_V15_CORREO
    );

  const activosTest =
    dbLeer_(
      'Activos'
    ).filter(
      a =>
        a.identificador ===
        TEST_V15_EQUIPO
    );

  const correcto =
    base.ok &&
    accesosTest.length === 0 &&
    activosTest.length === 0;

  const resultado = {

    ok:
      correcto,

    base_limpia:
      base.ok,

    accesos_prueba:
      accesosTest.length,

    activos_prueba:
      activosTest.length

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
      'Todavía existen residuos de la prueba V1.5.'
    );

  }

  Logger.log(
    'RESULTADO: BASE V1.5 LIMPIA'
  );

  return resultado;
}