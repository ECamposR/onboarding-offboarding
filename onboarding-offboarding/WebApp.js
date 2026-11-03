/**
 * ============================================================
 * ONBOARDING / OFFBOARDING
 * WebApp.gs
 * Versión: 1.7.0
 * ============================================================
 *
 * Primera Web App operativa.
 *
 * Responsabilidades:
 *
 * - Renderizar Index.html.
 * - Bootstrap de usuario / permisos / catálogos.
 * - Dashboard.
 * - Movimientos abiertos.
 * - Personas activas.
 * - Detalle de onboarding / offboarding.
 * - Wrappers seguros para acciones del frontend.
 *
 * NO contiene lógica de negocio principal.
 * Reutiliza los módulos backend ya validados.
 *
 * DEPENDENCIAS:
 *
 * Instalador.gs
 * BackendDB.gs
 * BackendAuth.gs
 * BackendMovimientos.gs
 * BackendTareas.gs
 * BackendOnboarding.gs
 * BackendOffboarding.gs
 */

const WEB_VERSION = '1.7.0';


/**
 * ============================================================
 * WEB APP
 * ============================================================
 */

function doGet() {

  return HtmlService
    .createHtmlOutputFromFile('Index')
    .setTitle('Onboarding / Offboarding');

}


/**
 * ============================================================
 * UTILIDADES
 * ============================================================
 */

function webFechaZona_(
  fecha,
  operacionId,
  conHora = false
) {

  if (
    !fecha ||
    !(fecha instanceof Date)
  ) {
    return '';
  }

  const zona =
    tareaZonaOperacion_(
      operacionId
    );

  return Utilities.formatDate(
    fecha,
    zona,
    conHora
      ? 'yyyy-MM-dd HH:mm:ss'
      : 'yyyy-MM-dd'
  );

}


function webEsAdminGlobal_(
  perfil
) {

  return perfil.permisos.some(
    p =>
      p.rol === 'ADMIN' &&
      p.operacion_id === '*'
  );

}


function webTieneRol_(
  perfil,
  rol,
  operacionId
) {

  return authTienePermiso_(
    perfil,
    rol,
    operacionId
  );

}


/**
 * ============================================================
 * USUARIOS RESPONSABLES
 * ============================================================
 */

function webResponsables_(
  operacionId,
  rol
) {

  const usuarios =
    dbBuscar_(
      'Usuarios',
      {
        activo: true
      }
    );

  const permisos =
    dbBuscar_(
      'Permisos',
      {
        rol: rol
      }
    );

  const autorizados =
    new Set(
      permisos
        .filter(
          p =>
            p.operacion_id === '*' ||
            p.operacion_id ===
              operacionId
        )
        .map(
          p =>
            authNormalizarEmail_(
              p.email
            )
        )
    );

  return usuarios
    .filter(
      u =>
        autorizados.has(
          authNormalizarEmail_(
            u.email
          )
        )
    )
    .map(
      u => ({

        email:
          authNormalizarEmail_(
            u.email
          ),

        nombre:
          u.nombre || u.email

      })
    )
    .sort(
      (a, b) =>
        a.nombre.localeCompare(
          b.nombre
        )
    );

}


/**
 * ============================================================
 * MOVIMIENTOS VISIBLES
 * ============================================================
 */

function webOperacionesIds_(
  perfil
) {

  return new Set(
    authOperacionesVisibles_(
      perfil
    ).map(
      op =>
        op.operacion_id
    )
  );

}


function webMovimientoResumen_(
  movimiento,
  perfil
) {

  const persona =
    dbPorId_(
      'Personas',
      'persona_id',
      movimiento.persona_id
    );

  const tareas =
    dbBuscar_(
      'Tareas',
      {
        movimiento_id:
          movimiento.movimiento_id
      }
    );

  const resumen =
    tareaResumenEstados_(
      tareas
    );

  const misPendientes =
    tareas.filter(
      t =>
        authNormalizarEmail_(
          t.responsable_email
        ) === perfil.email &&
        !tareaEsResuelta_(
          t.estado
        )
    ).length;

  return {

    movimiento_id:
      movimiento.movimiento_id,

    codigo:
      movimiento.codigo,

    tipo:
      movimiento.tipo,

    persona_id:
      movimiento.persona_id,

    persona:
      persona
        ? persona.nombre_completo
        : 'Persona no encontrada',

    operacion_id:
      movimiento.operacion_id,

    departamento_id:
      movimiento.departamento_id,

    puesto_id:
      movimiento.puesto_id,

    fecha_efectiva:
      webFechaZona_(
        movimiento.fecha_efectiva,
        movimiento.operacion_id
      ),

    estado:
      movimiento.estado,

    estado_etiqueta:
      tareaEtiquetaMovimiento_(
        movimiento.estado
      ),

    progreso:
      resumen.progreso,

    tareas_total:
      resumen.total,

    pendientes_obligatorias:
      resumen.pendientes_obligatorias,

    bloqueadas:
      resumen.bloqueadas,

    mis_tareas:
      misPendientes

  };

}


/**
 * ============================================================
 * DASHBOARD
 * ============================================================
 */

function webDashboard_(
  perfil
) {

  const operaciones =
    webOperacionesIds_(
      perfil
    );

  const movimientos =
    dbLeer_(
      'Movimientos'
    )
      .filter(
        m =>
          operaciones.has(
            m.operacion_id
          ) &&
          !movEstadoTerminalV18_(m.estado)
      )
      .map(
        m =>
          webMovimientoResumen_(
            m,
            perfil
          )
      );

  movimientos.sort(
    (a, b) => {

      if (
        a.fecha_efectiva !==
        b.fecha_efectiva
      ) {

        return a.fecha_efectiva
          .localeCompare(
            b.fecha_efectiva
          );

      }

      return a.codigo.localeCompare(
        b.codigo
      );

    }
  );

  const movimientosPorId =
    new Map(
      movimientos.map(
        m => [
          m.movimiento_id,
          m
        ]
      )
    );

  const misTareas =
    dbLeer_(
      'Tareas'
    )
      .filter(
        t =>
          authNormalizarEmail_(
            t.responsable_email
          ) === perfil.email &&
          !tareaEsResuelta_(
            t.estado
          ) &&
          movimientosPorId.has(
            t.movimiento_id
          )
      )
      .map(
        t => {

          const mov =
            movimientosPorId.get(
              t.movimiento_id
            );

          return {

            tarea_id:
              t.tarea_id,

            movimiento_id:
              t.movimiento_id,

            codigo_movimiento:
              mov.codigo,

            persona:
              mov.persona,

            tipo_movimiento:
              mov.tipo,

            operacion_id:
              mov.operacion_id,

            codigo_tarea:
              t.codigo_catalogo,

            descripcion:
              t.descripcion,

            estado:
              t.estado,

            fecha_limite:
              webFechaZona_(
                t.fecha_limite,
                mov.operacion_id
              ),

            obligatoria:
              t.obligatoria === true,

            critica:
              t.critica_preingreso ===
              true

          };

        }
      );

  misTareas.sort(
    (a, b) => {

      const fa =
        a.fecha_limite || '9999';

      const fb =
        b.fecha_limite || '9999';

      return fa.localeCompare(
        fb
      );

    }
  );

  return {

    movimientos:
      movimientos,

    mis_tareas:
      misTareas,

    resumen: {

      movimientos_abiertos:
        movimientos.length,

      mis_tareas_pendientes:
        misTareas.length,

      bloqueadas:
        movimientos.reduce(
          (total, m) =>
            total + m.bloqueadas,
          0
        ),

      onboardings:
        movimientos.filter(
          m =>
            m.tipo ===
            'ONBOARDING'
        ).length,

      offboardings:
        movimientos.filter(
          m =>
            m.tipo ===
            'OFFBOARDING'
        ).length

    }

  };

}


/**
 * ============================================================
 * PERSONAS ACTIVAS PARA OFFBOARDING
 * ============================================================
 */

function webPersonasActivas_(
  perfil
) {

  const operaciones =
    webOperacionesIds_(
      perfil
    );

  const personas =
    dbBuscar_(
      'Personas',
      {
        estado_laboral:
          'ACTIVO'
      }
    );

  const movimientos =
    dbLeer_(
      'Movimientos'
    );

  const resultado = [];

  personas.forEach(
    persona => {

      const dePersona =
        movimientos.filter(
          m =>
            m.persona_id ===
            persona.persona_id
        );

      /**
       * No ofrecer personas con un movimiento abierto.
       */
      const abierto =
        dePersona.some(
          m =>
            m.estado !==
              'COMPLETADO' &&
            m.estado !==
              'CANCELADO'
        );

      if (abierto) {
        return;
      }

      /**
       * Buscar el movimiento más reciente con contexto.
       */
      const ordenados =
        dePersona
          .slice()
          .sort(
            (a, b) => {

              const ta =
                a.registrado_at
                  instanceof Date
                  ? a.registrado_at
                      .getTime()
                  : 0;

              const tb =
                b.registrado_at
                  instanceof Date
                  ? b.registrado_at
                      .getTime()
                  : 0;

              return tb - ta;

            }
          );

      const contexto =
        ordenados.find(
          m =>
            operaciones.has(
              m.operacion_id
            )
        );

      if (!contexto) {
        return;
      }

      resultado.push({

        persona_id:
          persona.persona_id,

        nombre_completo:
          persona.nombre_completo,

        correo_corporativo:
          persona.correo_corporativo || '',

        operacion_id:
          contexto.operacion_id,

        departamento_id:
          contexto.departamento_id,

        puesto_id:
          contexto.puesto_id,

        perfil:
          contexto.perfil

      });

    }
  );

  return resultado.sort(
    (a, b) =>
      a.nombre_completo.localeCompare(
        b.nombre_completo
      )
  );

}


/**
 * ============================================================
 * BOOTSTRAP
 * ============================================================
 */

function apiWebBootstrap() {

  return perfV18Ejecutar_(
    'apiWebBootstrap',
    () => apiWebBootstrapInternoV18_()
  );

}


function apiWebBootstrapInternoV18_() {

  const ctx = ctxCrearV18_({
    metricas: !!PERF_DIAGNOSTICO_V18_ACTUAL_
  });

  try {
    const perfil = authPerfilContextoV18_(ctx);
    return webBootstrapRespuestaV18_(ctx, perfil);
  } finally {
    perfV18AdjuntarMetricasDB_(ctx);
  }

}


/**
 * ============================================================
 * REFRESCAR DASHBOARD
 * ============================================================
 */

function apiWebDashboard() {

  return perfV18Ejecutar_(
    'apiWebDashboard',
    () => apiWebDashboardInternoV18_()
  );

}


function apiWebDashboardInternoV18_() {

  const ctx = ctxCrearV18_({
    metricas: !!PERF_DIAGNOSTICO_V18_ACTUAL_
  });

  try {
    const perfil = authPerfilContextoV18_(ctx);
    return webDashboardRespuestaV18_(ctx, perfil);
  } finally {
    perfV18AdjuntarMetricasDB_(ctx);
  }

}

/** Administración de jefaturas: operaciones administrativas separadas del motor operativo V1.9. */
function apiWebJefaturasAdministracionV19() {
  return perfV18Ejecutar_('apiWebJefaturasAdministracionV19', () => jefaturaV19DatosAdministracion_());
}

function apiWebPrevisualizarAsignacionJefaturaV19(entrada) {
  if (!entrada || typeof entrada !== 'object') throw new Error('Datos de jefatura inválidos.');
  return perfV18Ejecutar_('apiWebPrevisualizarAsignacionJefaturaV19', () =>
    jefaturaV19PrevisualizarAsignacionActual_(entrada.persona_id, entrada.jefe_usuario_id));
}

function apiWebAsignarJefaturaV19(entrada) {
  if (!entrada || typeof entrada !== 'object') throw new Error('Datos de jefatura inválidos.');
  return perfV18Ejecutar_('apiWebAsignarJefaturaV19', () =>
    jefaturaV19AsignarActual_(entrada.persona_id, entrada.jefe_usuario_id, entrada.motivo));
}

function apiWebPrevisualizarVinculacionJefaturaV19(entrada) {
  if (!entrada || typeof entrada !== 'object') throw new Error('Datos de vinculación inválidos.');
  return perfV18Ejecutar_('apiWebPrevisualizarVinculacionJefaturaV19', () =>
    jefaturaV19PrevisualizarVinculacionInicial_(entrada.movimiento_id, entrada.jefe_usuario_id));
}

function apiWebVincularJefaturaMovimientoV19(entrada) {
  if (!entrada || typeof entrada !== 'object') throw new Error('Datos de vinculación inválidos.');
  return perfV18Ejecutar_('apiWebVincularJefaturaMovimientoV19', () =>
    jefaturaV19ConfirmarVinculacionInicial_(entrada.movimiento_id, entrada.jefe_usuario_id, entrada.motivo));
}

function apiWebPrevisualizarReasignacionJefaturaV19(entrada) {
  if (!entrada || typeof entrada !== 'object') throw new Error('Datos de reasignación inválidos.');
  return perfV18Ejecutar_('apiWebPrevisualizarReasignacionJefaturaV19', () => jefaturaV19PrevisualizarReasignacion_(entrada.movimiento_id));
}

function apiWebConfirmarReasignacionJefaturaV19(entrada) {
  if (!entrada || typeof entrada !== 'object') throw new Error('Datos de reasignación inválidos.');
  return perfV18Ejecutar_('apiWebConfirmarReasignacionJefaturaV19', () =>
    jefaturaV19ConfirmarReasignacion_(entrada.movimiento_id, entrada.motivo));
}


/** Historial terminal bajo demanda, paginado y limitado a operaciones autorizadas. */
function apiWebListarHistorialMovimientosV19(filtros) {
  return perfV18Ejecutar_('apiWebListarHistorialMovimientosV19', () => {
    const ctx = ctxCrearV18_({ metricas: !!PERF_DIAGNOSTICO_V18_ACTUAL_ });
    try {
      const perfil = authPerfilContextoV18_(ctx);
      return webHistorialMovimientosContextoV19_(ctx, perfil, filtros);
    } finally {
      perfV18AdjuntarMetricasDB_(ctx);
    }
  });
}


/**
 * ============================================================
 * DETALLE MOVIMIENTO
 * ============================================================
 */

function apiWebDetalleMovimiento(
  movimientoId
) {
  const traza = movimientoId === '754d3849-fa9e-4513-a045-3410c16c53f6'
    ? { activa: true, correlacion_id: Utilities.getUuid(), iniciado: Date.now(), hitos: [], movimiento_terminal: false }
    : null;
  webDetalleRegistrarHitoV19_(traza, 'DETAIL_RPC_RECEIVED', {
    estado: 'INICIO',
    argumento_tipo: typeof movimientoId
  });
  try {
    const respuesta = perfV18Ejecutar_(
      'apiWebDetalleMovimiento',
      () => apiWebDetalleMovimientoInternoV18_(movimientoId, traza)
    );
    webDetalleRegistrarHitoV19_(traza, 'DETAIL_RESPONSE_BUILT', {
      estado: respuesta ? 'OK' : 'NULL',
      tipo_resultado: respuesta === null ? 'null' : typeof respuesta,
      claves_superiores: respuesta && typeof respuesta === 'object' ? Object.keys(respuesta) : [],
      problemas_serializacion: respuesta && typeof respuesta === 'object'
        ? webDetalleProblemasSerializacionV19_(respuesta).slice(0, 10)
        : []
    });
    webDetalleRegistrarHitoV19_(traza, 'DETAIL_RETURNING', { estado: respuesta ? 'OK' : 'NULL' });
    return respuesta;
  } catch (error) {
    webDetalleRegistrarHitoV19_(traza, 'DETAIL_RPC_FAILED', {
      estado: 'ERROR',
      error: webDetalleErrorSanitizadoV19_(error)
    });
    throw error;
  }

}


function apiWebDetalleMovimientoInternoV18_(
  movimientoId,
  traza
) {

  const ctx = ctxCrearV18_({
    metricas: !!PERF_DIAGNOSTICO_V18_ACTUAL_
  });

  try {
    webDetalleRegistrarHitoV19_(traza, 'DETAIL_CONTEXT_READY', { estado: 'OK' });
    const movimiento = webExigirMovimientoContextoV18_(
      ctx,
      movimientoId
    );
    traza && (traza.movimiento_terminal = movEstadoTerminalV18_(movimiento.estado));
    webDetalleRegistrarHitoV19_(traza, 'DETAIL_MOVEMENT_FOUND', {
      estado: 'OK',
      movimiento_terminal: movEstadoTerminalV18_(movimiento.estado),
      tipo_movimiento: movimiento.tipo
    });

    const perfil = authPerfilContextoV18_(ctx);

    return webDetalleMovimientoContextoV18_(
      ctx,
      movimiento,
      movimientoId,
      perfil,
      traza
    );
  } finally {
    perfV18AdjuntarMetricasDB_(ctx);
  }

}


/**
 * ============================================================
 * CREAR MOVIMIENTOS
 * ============================================================
 */

function apiWebCrearOnboarding(
  entrada
) {
  return perfV18Ejecutar_('apiWebCrearOnboarding', medicion => {
    const ctx = ctxCrearV18_({ metricas: !!medicion });
    try {
      if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) {
        throw new Error('Datos de onboarding inválidos.');
      }
      // El flujo legacy valida primero que la operación exista y esté activa,
      // antes de construir el perfil y validar el permiso de creación.
      const operacionId = movTexto_(entrada.operacion_id, 30);
      const operacion = ctxPorIndiceV18_(ctx, 'Operaciones', 'operacion_id', operacionId);
      if (!operacion || operacion.activa !== true) {
        throw new Error('Operación inexistente o inactiva.');
      }
      const perfil = authPerfilContextoV18_(ctx);
      if (medicion) medicion.detailMs = 0;
      const resultado = apiCrearOnboardingContextoV18_(ctx, entrada, perfil);
      if (resultado && resultado.ok && resultado.creado && resultado.creado.movimiento_id) {
        try { notificacionV19EncolarMovimientoCreadoSeguro_(ctx, resultado.creado.movimiento_id, 'ALTA_CREADA'); }
        catch (error) { notificacionV19RegistrarFalloEncolado_(error); }
      }
      return resultado;
    } finally {
      if (medicion) perfV18AdjuntarMetricasDB_(ctx);
    }
  });

}


function apiWebCrearOffboarding(
  entrada
) {

  return perfV18Ejecutar_('apiWebCrearOffboarding', () => {
    const creado = apiCrearOffboarding(entrada);

    if (creado && creado.ok && creado.movimiento_id) {
      perfV18Fase_('offboarding.encolado_evento', () => {
        let ctx = null;
        try {
          ctx = ctxCrearV18_({ metricas: !!PERF_DIAGNOSTICO_V18_ACTUAL_ });
          notificacionV19EncolarMovimientoCreadoSeguro_(
            ctx, creado.movimiento_id, 'BAJA_CREADA'
          );
        } catch (error) {
          notificacionV19RegistrarFalloEncolado_(error);
        } finally {
          if (ctx) perfV18AdjuntarMetricasDB_(ctx);
        }
      });
    }

    let detalle = null;
    let detalleDisponible = true;
    try {
      detalle = perfV18Fase_(
        'offboarding.respuesta_detalle',
        () => apiDetalleOffboarding(creado.movimiento_id),
        'detailMs'
      );
    } catch (error) {
      // El commit ya terminó. Permitir recuperar el detalle con una
      // consulta de solo lectura, sin presentar la creación como fallida.
      detalleDisponible = false;
    }
    if (!detalle) detalleDisponible = false;
    if (PERF_DIAGNOSTICO_V18_ACTUAL_) {
      PERF_DIAGNOSTICO_V18_ACTUAL_.offboardingDetailAvailable = detalleDisponible;
    }

    return {
      ok: true,
      creado: creado,
      detalle: detalle,
      detalle_disponible: detalleDisponible
    };
  });

}


/**
 * ============================================================
 * TAREAS
 * ============================================================
 */

function apiWebCambiarEstadoTarea(
  entrada
) {

  return perfV18Ejecutar_(
    'apiWebCambiarEstadoTarea',
    medicion => apiWebCambiarEstadoTareaInternoV18_(
      entrada,
      ctxCrearV18_({
        metricas: !!medicion
      })
    )
  );

}

/** Confirmación nominativa V1.9; la identidad se reconstruye dentro del servicio y el circuito mantiene su barrera propia. */
function apiWebConfirmarSalidaEfectivaV19(entrada) {
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) throw new Error('Datos de confirmación inválidos.');
  const movimientoId = String(entrada.movimiento_id || '').trim();
  const fecha = String(entrada.fecha_salida_real || '').trim();
  if (!movimientoId || movimientoId.length > 100 || !salidaEfectivaV19FechaISOValida_(fecha)) {
    throw new Error('Indicá el movimiento y una fecha real válida.');
  }
  return perfV18Ejecutar_('apiWebConfirmarSalidaEfectivaV19', () => {
    const resultado = salidaEfectivaV19ConfirmarInterno_(movimientoId, fecha);
    const detalle = apiWebDetalleMovimientoInternoV18_(movimientoId, null);
    return { ok: true, resultado: resultado, detalle: detalle };
  });
}


function apiWebCambiarEstadoTareaInternoV18_(
  entrada,
  ctx
) {

  if (
    !entrada ||
    !entrada.tarea_id
  ) {

    throw new Error(
      'Tarea inválida.'
    );

  }

  try {
    const resultado = tareaCambiarEstadoContextoV18_(ctx, entrada);
    (ctx._notificacionV19DespuesCommit || []).forEach(transicion => {
      notificacionV19EncolarBloqueoCriticoSeguro_(ctx, transicion);
    });
    return resultado;
  } finally {
    perfV18AdjuntarMetricasDB_(ctx);
  }

}


function apiWebAgregarTareaManual(
  entrada
) {

  const movimiento =
    tareaMovimiento_(
      entrada.movimiento_id
    );

  let resultado;

  if (
    movimiento.tipo ===
    'OFFBOARDING'
  ) {

    resultado =
      apiAgregarTareaManualOffboarding(
        entrada
      );

  } else {

    resultado =
      apiAgregarTareaManual(
        entrada
      );

  }

  return {

    ok: true,

    resultado:
      resultado,

    detalle:
      apiWebDetalleMovimiento(
        movimiento.movimiento_id
      )

  };

}


/**
 * ============================================================
 * OBSERVACIONES
 * ============================================================
 */

function apiWebAgregarObservacionMovimiento(
  entrada
) {

  if (
    !entrada ||
    typeof entrada !== 'object'
  ) {

    throw new Error(
      'Datos inválidos.'
    );

  }

  const movimientoId =
    String(
      entrada.movimiento_id || ''
    ).trim();

  const texto =
    String(
      entrada.observacion || ''
    ).trim();

  if (
    texto.length < 2
  ) {

    throw new Error(
      'La observación está vacía.'
    );

  }

  if (
    texto.length > 1000
  ) {

    throw new Error(
      'La observación es demasiado larga.'
    );

  }

  const movimiento =
    tareaMovimiento_(
      movimientoId
    );

  if (movimiento.estado === 'CANCELACION_EN_PROCESO') {
    throw new Error('No se pueden agregar observaciones operativas durante la cancelación.');
  }

  if (movEstadoTerminalV18_(movimiento.estado)) {
    throw new Error('El movimiento ya está cerrado.');
  }

  const perfil =
    tareaExigirAccesoMovimiento_(
      movimiento
    );

  const zona =
    tareaZonaOperacion_(
      movimiento.operacion_id
    );

  const marca =
    Utilities.formatDate(
      new Date(),
      zona,
      'yyyy-MM-dd HH:mm'
    );

  const nota =
    '[' +
    marca +
    '] ' +
    perfil.email +
    ': ' +
    texto;

  let nuevasObservaciones =
    tareaAgregarNota_(
      movimiento.observaciones,
      nota
    );

  const lock =
    LockService.getScriptLock();

  if (
    !lock.tryLock(30000)
  ) {

    throw new Error(
      'El sistema está procesando otra operación.'
    );

  }

  try {

    const movimientoActual = tareaMovimiento_(movimientoId);
    if (movimientoActual.estado === 'CANCELACION_EN_PROCESO') {
      throw new Error('No se pueden agregar observaciones operativas durante la cancelación.');
    }
    if (movEstadoTerminalV18_(movimientoActual.estado)) throw new Error('El movimiento ya está cerrado.');
    nuevasObservaciones = tareaAgregarNota_(movimientoActual.observaciones, nota);

    tareaActualizarSinLock_(
      'Movimientos',
      'movimiento_id',
      movimientoId,
      {
        observaciones:
          nuevasObservaciones
      }
    );

    tareaRegistrarAuditoriaSinLock_(

      perfil.email,

      'MOVIMIENTO',

      movimientoId,

      'AGREGAR_OBSERVACION',

      '',

      {
        observacion:
          texto
      },

      'Observación agregada desde Web App'

    );

    SpreadsheetApp.flush();

  } finally {

    lock.releaseLock();

  }

  return {

    ok: true,

    detalle:
      apiWebDetalleMovimiento(
        movimientoId
      )

  };

}


/**
 * ============================================================
 * ONBOARDING - ACCIONES ESPECÍFICAS
 * ============================================================
 */

function apiWebRegistrarTicket(
  entrada
) {
  return perfV18Ejecutar_('apiWebRegistrarTicket', medicion => {
    const valores = onbNormalizarEntradaTicketV18_(entrada);
    const ctx = ctxCrearV18_({ metricas: !!medicion });
    let lock = null;
    let lockHeld = false;
    try {
      const perfil = authPerfilContextoV18_(ctx);
      if (medicion) medicion.detailMs = 0;
      lock = LockService.getScriptLock();
      const marcaLock = perfV18FaseInicio_('lockWait');
      let obtenido = false;
      try {
        obtenido = lock.tryLock(30000);
      } finally {
        perfV18FaseFin_(marcaLock, 'lockWaitMs');
      }
      if (!obtenido) throw new Error('El sistema está procesando otra operación.');
      lockHeld = true;

      // Ambos snapshots mutables se cargan frescos dentro del único lock.
      ctxLeerTablaV18_(ctx, 'Movimientos');
      ctxLeerTablaV18_(ctx, 'Tareas');
      const plan = onbPrepararReferenciaTicketContextoV18_(ctx, valores, perfil);

      const columnasAuditoria = plan.eventos.length
        ? ctxCabecerasV18_(ctx, 'Auditoria')
        : [];
      let primeraFilaAuditoria = null;
      let filasAuditoria = [];
      if (plan.eventos.length) {
        const hojaAuditoria = ctxHojaV18_(ctx, 'Auditoria');
        const ultimaFila = hojaAuditoria.getLastRow();
        primeraFilaAuditoria = Math.max(2, ultimaFila + 1);
        ctxAsegurarFilasV18_(ctx, 'Auditoria', primeraFilaAuditoria + plan.eventos.length - 1);
        filasAuditoria = plan.eventos.map(evento => columnasAuditoria.map(c => evento[c] == null ? '' : evento[c]));
      }

      if (medicion) {
        medicion.ticketTasksUpdated = plan.tareasActualizadas.length;
        medicion.ticketAuditEvents = plan.eventos.length;
      }
      perfV18Fase_('escritura', () => {
        if (plan.movimientoActualizado) {
          tareaEscribirFilaContextoV18_(ctx, 'Movimientos', plan.movimientoRowNumber, plan.movimientoActualizado);
        }
        onbEscribirFilasContinuasContextoV18_(ctx, 'Tareas', plan.tareasActualizadas);
        if (plan.recalculo.personaActualizada) {
          tareaEscribirFilaContextoV18_(ctx, 'Personas', plan.recalculo.personaFila.rowNumber, plan.recalculo.personaActualizada);
        }
        if (filasAuditoria.length) {
          ctxEscribirRangoV18_(ctx, 'Auditoria', primeraFilaAuditoria, 1, filasAuditoria);
        }
      }, 'writesMs');

      return {
        ok: true,
        resultado: {
          ok: true,
          referencia: plan.referencia,
          movimiento: plan.movimiento
        },
        delta: plan.delta
      };
    } finally {
      if (medicion) perfV18AdjuntarMetricasDB_(ctx);
      if (lockHeld) lock.releaseLock();
    }
  });

}


function onbNormalizarEntradaTicketV18_(entrada) {
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) {
    throw new Error('Datos inválidos.');
  }
  const valores = {
    movimiento_id: onbTexto_(entrada.movimiento_id, 100),
    referencia: onbTexto_(entrada.referencia, 100),
    ticket_referencia_esperada: entrada.ticket_referencia_esperada,
    estado_esperado: entrada.estado_esperado,
    tareas_esperadas: entrada.tareas_esperadas
  };
  if (valores.referencia.length < 2) {
    throw new Error('La referencia del ticket es obligatoria.');
  }
  return valores;
}


function apiWebConfirmarRecepcionAcceso(
  entrada
) {

  const resultado =
    apiConfirmarRecepcionAcceso(
      entrada
    );

  return {

    ok: true,

    resultado:
      resultado,

    detalle:
      apiDetalleOnboarding(
        entrada.movimiento_id
      )

  };

}


function apiWebConfirmarAccesoHabilitado(
  entrada
) {

  const resultado =
    apiConfirmarAccesoHabilitado(
      entrada
    );

  return {

    ok: true,

    resultado:
      resultado,

    detalle:
      apiDetalleOnboarding(
        entrada.movimiento_id
      )

  };

}


function apiWebRegistrarEquipo(
  entrada
) {

  return perfV18Ejecutar_('apiWebRegistrarEquipo', medicion =>
    onbRegistrarEquipoContextoV18_(entrada, medicion)
  );

}


function apiWebActivarRequisitosTecnicos(
  entrada
) {

  const resultado =
    apiActivarRequisitosTecnicosOnboarding(
      entrada
    );

  return {

    ok: true,

    resultado:
      resultado,

    detalle:
      apiDetalleOnboarding(
        entrada.movimiento_id
      )

  };

}


/**
 * ============================================================
 * OFFBOARDING - ACCIONES ESPECÍFICAS
 * ============================================================
 */

function apiWebRegistrarSolicitudBajaExterna(
  entrada
) {

  const resultado =
    apiRegistrarSolicitudBajaExterna(
      entrada
    );

  return {

    ok: true,

    resultado:
      resultado,

    detalle:
      apiDetalleOffboarding(
        entrada.movimiento_id
      )

  };

}


function apiWebConfirmarRevocacionExterna(
  entrada
) {

  const resultado =
    apiConfirmarRevocacionExterna(
      entrada
    );

  return {

    ok: true,

    resultado:
      resultado,

    detalle:
      apiDetalleOffboarding(
        entrada.movimiento_id
      )

  };

}


function apiWebRevocarAccesoLocal(
  entrada
) {

  const resultado =
    apiRevocarAccesoLocal(
      entrada
    );

  return {

    ok: true,

    resultado:
      resultado,

    detalle:
      apiDetalleOffboarding(
        entrada.movimiento_id
      )

  };

}


function apiWebConfirmarDevolucionActivo(
  entrada
) {

  const resultado =
    apiConfirmarDevolucionActivo(
      entrada
    );

  return {

    ok: true,

    resultado:
      resultado,

    detalle:
      apiDetalleOffboarding(
        entrada.movimiento_id
      )

  };

}
