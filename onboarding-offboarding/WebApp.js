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
          m.estado !==
            'COMPLETADO' &&
          m.estado !==
            'CANCELADO'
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

  const perfil =
    authPerfil_();

  const operaciones =
    authOperacionesVisibles_(
      perfil
    );

  const catalogos =
    dbBuscar_(
      'Catalogos',
      {
        activo: true
      }
    );

  const departamentos =
    catalogos
      .filter(
        c =>
          c.tipo ===
          'DEPARTAMENTO'
      )
      .map(
        c => ({

          codigo:
            c.codigo,

          nombre:
            c.nombre

        })
      );

  const puestos =
    catalogos
      .filter(
        c =>
          c.tipo ===
          'PUESTO'
      )
      .map(
        c => ({

          codigo:
            c.codigo,

          nombre:
            c.nombre,

          departamento_id:
            c.codigo_padre

        })
      );

  const sistemas =
    dbBuscar_(
      'Sistemas',
      {
        activo: true
      }
    ).map(
      s => ({

        sistema_id:
          s.sistema_id,

        nombre:
          s.nombre,

        administracion:
          s.administracion

      })
    );

  const responsables = {};

  operaciones.forEach(
    op => {

      responsables[
        op.operacion_id
      ] = {

        RRHH:
          webResponsables_(
            op.operacion_id,
            'RRHH'
          ),

        IT:
          webResponsables_(
            op.operacion_id,
            'IT'
          ),

        GERENCIA:
          webResponsables_(
            op.operacion_id,
            'GERENCIA'
          )

      };

    }
  );

  const reglasVariables =
    dbBuscar_(
      'ReglasResponsables',
      {
        accion:
          'SOLICITAR_BAJA_EXTERNA'
      }
    )
      .filter(
        r =>
          r.seleccion_manual === true ||
          r.rol_responsable ===
            'VARIABLE'
      )
      .map(
        r =>
          r.operacion_id
      );

  const puedeCrear =
    operaciones.some(
      op =>
        webTieneRol_(
          perfil,
          'RRHH',
          op.operacion_id
        ) ||
        webTieneRol_(
          perfil,
          'ADMIN',
          op.operacion_id
        )
    );

  return {

    ok: true,

    version:
      WEB_VERSION,

    usuario: {

      email:
        perfil.email,

      nombre:
        perfil.nombre,

      roles:
        perfil.roles,

      permisos:
        perfil.permisos,

      admin_global:
        webEsAdminGlobal_(
          perfil
        )

    },

    capacidades: {

      crear_movimientos:
        puedeCrear

    },

    operaciones:
      operaciones,

    departamentos:
      departamentos,

    puestos:
      puestos,

    sistemas:
      sistemas,

    responsables:
      responsables,

    operaciones_baja_variable:
      reglasVariables,

    personas_activas:
      webPersonasActivas_(
        perfil
      ),

    dashboard:
      webDashboard_(
        perfil
      )

  };

}


/**
 * ============================================================
 * REFRESCAR DASHBOARD
 * ============================================================
 */

function apiWebDashboard() {

  const perfil =
    authPerfil_();

  return {

    ok: true,

    dashboard:
      webDashboard_(
        perfil
      ),

    personas_activas:
      webPersonasActivas_(
        perfil
      )

  };

}


/**
 * ============================================================
 * DETALLE MOVIMIENTO
 * ============================================================
 */

function apiWebDetalleMovimiento(
  movimientoId
) {

  const movimiento =
    tareaMovimiento_(
      movimientoId
    );

  tareaExigirAccesoMovimiento_(
    movimiento
  );

  if (
    movimiento.tipo ===
    'ONBOARDING'
  ) {

    return apiDetalleOnboarding(
      movimientoId
    );

  }

  if (
    movimiento.tipo ===
    'OFFBOARDING'
  ) {

    return apiDetalleOffboarding(
      movimientoId
    );

  }

  throw new Error(
    'Tipo de movimiento desconocido.'
  );

}


/**
 * ============================================================
 * CREAR MOVIMIENTOS
 * ============================================================
 */

function apiWebCrearOnboarding(
  entrada
) {

  const creado =
    apiCrearOnboarding(
      entrada
    );

  return {

    ok: true,

    creado:
      creado,

    detalle:
      apiDetalleOnboarding(
        creado.movimiento_id
      )

  };

}


function apiWebCrearOffboarding(
  entrada
) {

  const creado =
    apiCrearOffboarding(
      entrada
    );

  return {

    ok: true,

    creado:
      creado,

    detalle:
      apiDetalleOffboarding(
        creado.movimiento_id
      )

  };

}


/**
 * ============================================================
 * TAREAS
 * ============================================================
 */

function apiWebCambiarEstadoTarea(
  entrada
) {

  if (
    !entrada ||
    !entrada.tarea_id
  ) {

    throw new Error(
      'Tarea inválida.'
    );

  }

  const tarea =
    dbPorId_(
      'Tareas',
      'tarea_id',
      entrada.tarea_id
    );

  if (!tarea) {

    throw new Error(
      'Tarea inexistente.'
    );

  }

  const movimiento =
    tareaMovimiento_(
      tarea.movimiento_id
    );

  let resultado;

  if (
    movimiento.tipo ===
    'OFFBOARDING'
  ) {

    resultado =
      apiCambiarEstadoTareaOffboarding(
        entrada
      );

  } else {

    resultado =
      apiCambiarEstadoTarea(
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

  const nuevasObservaciones =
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

  const resultado =
    apiRegistrarReferenciaTicket(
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

  const resultado =
    apiRegistrarEquipoOnboarding(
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