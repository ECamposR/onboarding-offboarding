/**
 * ============================================================
 * ONBOARDING / OFFBOARDING
 * PruebasTareas.gs
 * Versión: 1.4.0-dev
 * ============================================================
 *
 * Prueba controlada del motor de tareas V1.4.
 *
 * REQUIERE:
 *
 * - Pruebas.gs existente.
 * - TEST_EMAIL configurado.
 * - BackendTareas.gs.
 *
 * ESTA PRUEBA SÍ ESCRIBE DATOS FICTICIOS.
 *
 * Al finalizar NO limpia automáticamente,
 * para permitir inspeccionar Sheets.
 *
 * Después ejecutar:
 *
 * limpiarOnboardingPrueba()
 * verificarLimpiezaPrueba()
 */

function pruebaGestionTareasV14() {

  Logger.log(
    '===================================='
  );

  Logger.log(
    'PRUEBA GESTIÓN TAREAS V1.4'
  );

  Logger.log(
    '===================================='
  );

  /**
   * No permitir superponer pruebas.
   */
  const estadoPrevio =
    testEstadoGuardado_();

  if (
    estadoPrevio.movimiento_id ||
    estadoPrevio.persona_id
  ) {

    throw new Error(
      'Ya existe una prueba activa. ' +
      'Ejecutá limpiarOnboardingPrueba() antes.'
    );

  }

  /**
   * 1. Crear onboarding ficticio.
   */
  const creado =
    crearOnboardingPruebaControlado();

  const movimientoId =
    creado.movimiento_id;

  Logger.log(
    'Movimiento creado: ' +
    creado.codigo
  );

  /**
   * 2. Validar que existan inicialmente 12 tareas.
   */
  let listado =
    apiListarTareasMovimiento(
      movimientoId
    );

  if (
    listado.tareas.length !== 12
  ) {

    throw new Error(
      'Se esperaban 12 tareas iniciales.'
    );

  }

  Logger.log(
    'Tareas iniciales: 12 OK'
  );

  /**
   * 3. Completar ON-003.
   */
  const solicitar =
    listado.tareas.find(
      t =>
        t.codigo_catalogo ===
        'ON-003'
    );

  if (!solicitar) {

    throw new Error(
      'No se encontró ON-003.'
    );

  }

  const cambioSolicitud =
    apiCambiarEstadoTarea({

      tarea_id:
        solicitar.tarea_id,

      estado:
        'COMPLETADA',

      motivo:
        '',

      observaciones:
        'Prueba V1.4 - solicitud realizada.'

    });

  if (
    cambioSolicitud
      .movimiento
      .estado !==
    'ESPERANDO_CREDENCIALES'
  ) {

    throw new Error(
      'El movimiento debería estar ' +
      'ESPERANDO_CREDENCIALES.'
    );

  }

  Logger.log(
    'ON-003 completada: OK'
  );

  Logger.log(
    'Estado movimiento: ' +
    cambioSolicitud
      .movimiento
      .estado_etiqueta
  );

  /**
   * 4. Bloquear ProKey.
   */
  listado =
    apiListarTareasMovimiento(
      movimientoId
    );

  const prokey =
    listado.tareas.find(
      t =>
        t.codigo_catalogo ===
        'ON-005-PROKEY'
    );

  if (!prokey) {

    throw new Error(
      'No se encontró ON-005-PROKEY.'
    );

  }

  const bloqueo =
    apiCambiarEstadoTarea({

      tarea_id:
        prokey.tarea_id,

      estado:
        'BLOQUEADA',

      motivo:
        'Credenciales todavía no recibidas.',

      observaciones:
        'Prueba de bloqueo V1.4.'

    });

  if (
    bloqueo.tarea.estado !==
    'BLOQUEADA'
  ) {

    throw new Error(
      'La tarea no quedó bloqueada.'
    );

  }

  if (
    !bloqueo.tarea.motivo_bloqueo
  ) {

    throw new Error(
      'No se registró el motivo del bloqueo.'
    );

  }

  Logger.log(
    'Bloqueo de tarea: OK'
  );

  /**
   * 5. Crear tarea manual.
   */
  const manual =
    apiAgregarTareaManual({

      movimiento_id:
        movimientoId,

      descripcion:
        'Confirmar entrega de recurso adicional',

      categoria:
        'OTRAS',

      responsable_rol:
        'IT',

      responsable_email:
        authNormalizarEmail_(
          TEST_EMAIL
        ),

      fecha_limite:
        '2026-10-14',

      obligatoria:
        false,

      critica_preingreso:
        false,

      sistema_id:
        '',

      observaciones:
        'Tarea ficticia para validar V1.4.'

    });

  if (
    manual.tarea.origen !==
    'MANUAL'
  ) {

    throw new Error(
      'La tarea manual no fue identificada correctamente.'
    );

  }

  Logger.log(
    'Tarea manual creada: ' +
    manual.tarea.codigo_catalogo
  );

  /**
   * 6. Pasarla a EN_PROCESO.
   */
  apiCambiarEstadoTarea({

    tarea_id:
      manual.tarea.tarea_id,

    estado:
      'EN_PROCESO',

    motivo:
      '',

    observaciones:
      'Inicio de tarea manual.'

  });

  /**
   * 7. Marcarla NO APLICA.
   */
  const noAplica =
    apiCambiarEstadoTarea({

      tarea_id:
        manual.tarea.tarea_id,

      estado:
        'NO_APLICA',

      motivo:
        'Recurso adicional finalmente no requerido.',

      observaciones:
        ''

    });

  if (
    noAplica.tarea.estado !==
    'NO_APLICA'
  ) {

    throw new Error(
      'La tarea manual no quedó en NO_APLICA.'
    );

  }

  Logger.log(
    'NO_APLICA con justificación: OK'
  );

  /**
   * 8. Verificar cantidad final.
   */
  const final =
    apiListarTareasMovimiento(
      movimientoId
    );

  if (
    final.tareas.length !== 13
  ) {

    throw new Error(
      'Se esperaban 13 tareas después de agregar la manual.'
    );

  }

  const resumen =
    apiResumenMovimiento(
      movimientoId
    );

  Logger.log(
    '===================================='
  );

  Logger.log(
    'RESULTADO FINAL'
  );

  Logger.log(
    '===================================='
  );

  Logger.log(
    JSON.stringify(
      resumen,
      null,
      2
    )
  );

  Logger.log(
    'Tareas totales: ' +
    final.tareas.length
  );

  Logger.log(
    'Bloqueadas: ' +
    final.resumen.bloqueadas
  );

  Logger.log(
    'Resueltas: ' +
    final.resumen.resueltas
  );

  Logger.log(
    'Progreso: ' +
    final.resumen.progreso +
    '%'
  );

  Logger.log(
    '===================================='
  );

  Logger.log(
    'PRUEBA V1.4 COMPLETADA'
  );

  Logger.log(
    'NO LIMPIAR TODAVÍA.'
  );

  Logger.log(
    'Revisá Tareas, Movimientos y Auditoria.'
  );

  Logger.log(
    'Después ejecutá limpiarOnboardingPrueba().'
  );

  Logger.log(
    '===================================='
  );

  return {

    ok: true,

    movimiento:
      resumen,

    tareas:
      final

  };

}