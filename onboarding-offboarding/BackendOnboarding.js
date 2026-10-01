/**
 * ============================================================
 * ONBOARDING / OFFBOARDING
 * BackendOnboarding.gs
 * Versión: 1.5.0
 * ============================================================
 *
 * Gestión de datos permanentes del onboarding:
 *
 * - Registrar referencia del ticket.
 * - Confirmar recepción individual de accesos.
 * - Registrar accesos conocidos.
 * - Confirmar accesos habilitados.
 * - Registrar equipo asignado.
 * - Generar tareas condicionales posteriormente.
 * - Reasignar responsables.
 * - Agregar observaciones al movimiento.
 * - Obtener detalle integral del onboarding.
 *
 * NO almacena contraseñas.
 * NO integra sistemas externos.
 *
 * DEPENDENCIAS:
 *
 * Instalador.gs
 * BackendDB.gs >= 1.2.1
 * BackendAuth.gs
 * BackendMovimientos.gs >= 1.3.1
 * BackendTareas.gs >= 1.4.0
 */

const ONB_VERSION = '1.5.0';


/**
 * ============================================================
 * CONSTANTES
 * ============================================================
 */

const ONB_CONDICIONES_TECNICAS = Object.freeze([
  'REQUIERE_DOMINIO',
  'REQUIERE_IMPRESORA',
  'REQUIERE_EXTENSION',
  'REQUIERE_IVENTAS'
]);

const ONB_CONDICIONES_EQUIPO = Object.freeze([
  'EQUIPO_ASIGNADO',
  'RECURSO_ASIGNADO'
]);

const ONB_TIPOS_EQUIPO = Object.freeze([
  'LAPTOP',
  'ESCRITORIO'
]);


/**
 * ============================================================
 * UTILIDADES
 * ============================================================
 */

function onbTexto_(valor, max = 1000) {

  const texto = String(
    valor == null ? '' : valor
  ).trim();

  if (texto.length > max) {

    throw new Error(
      'El texto excede la longitud permitida.'
    );

  }

  return texto;
}


function onbExigirOnboarding_(movimientoId) {

  const movimiento =
    tareaMovimiento_(
      movimientoId
    );

  if (
    movimiento.tipo !==
    'ONBOARDING'
  ) {

    throw new Error(
      'El movimiento indicado no es un onboarding.'
    );

  }

  return movimiento;
}


function onbExigirAbierto_(movimiento) {

  if (
    movimiento.estado === 'COMPLETADO' ||
    movimiento.estado === 'CANCELADO'
  ) {

    throw new Error(
      'El onboarding ya está cerrado.'
    );

  }

}


function onbEsAdmin_(perfil) {

  return tareaEsAdminGlobal_(
    perfil
  );

}


/**
 * ============================================================
 * DATOS DEL MOVIMIENTO PARA PLANTILLAS
 * ============================================================
 */

function onbDatosPlantilla_(movimiento) {

  const operacion =
    dbPorId_(
      'Operaciones',
      'operacion_id',
      movimiento.operacion_id
    );

  if (
    !operacion ||
    operacion.activa !== true
  ) {

    throw new Error(
      'La operación del movimiento no es válida.'
    );

  }

  return {

    operacion_id:
      movimiento.operacion_id,

    pais:
      operacion.pais,

    departamento_id:
      movimiento.departamento_id,

    puesto_id:
      movimiento.puesto_id,

    perfil:
      movimiento.perfil,

    rrhh_email:
      movimiento.rrhh_email,

    it_email:
      movimiento.it_email,

    jefatura_email:
      movimiento.jefatura_email,

    fecha_ingreso:
      movimiento.fecha_efectiva

  };

}


/**
 * ============================================================
 * TAREAS
 * ============================================================
 */

function onbBuscarTareaCodigo_(
  movimientoId,
  codigo
) {

  const tareas =
    dbBuscar_(
      'Tareas',
      {
        movimiento_id:
          movimientoId
      }
    ).filter(
      t =>
        t.codigo_catalogo ===
        codigo
    );

  if (tareas.length > 1) {

    throw new Error(
      'Existe más de una tarea con código ' +
      codigo +
      '.'
    );

  }

  return tareas.length
    ? tareas[0]
    : null;
}


/**
 * Completa una tarea dentro de un lock existente.
 *
 * Si ya estaba resuelta, no realiza cambios.
 */
function onbCompletarTareaSinLock_(
  tarea,
  usuario,
  nota
) {

  if (!tarea) {
    return null;
  }

  if (
    tareaEsResuelta_(
      tarea.estado
    )
  ) {

    return tarea;
  }

  const ahora =
    new Date();

  const observaciones =
    nota
      ? tareaAgregarNota_(
          tarea.observaciones,
          nota
        )
      : tarea.observaciones;

  const resultado =
    tareaActualizarSinLock_(
      'Tareas',
      'tarea_id',
      tarea.tarea_id,
      {

        estado:
          'COMPLETADA',

        motivo_bloqueo:
          '',

        observaciones:
          observaciones,

        completado_at:
          ahora,

        completado_por:
          usuario

      }
    );

  tareaRegistrarAuditoriaSinLock_(

    usuario,

    'TAREA',

    tarea.tarea_id,

    'COMPLETAR_TAREA_AUTOMATICA',

    {
      estado:
        tarea.estado
    },

    {
      estado:
        'COMPLETADA'
    },

    nota || 'Acción vinculada al onboarding'

  );

  return resultado.actual;
}


/**
 * ============================================================
 * SISTEMAS
 * ============================================================
 */

function onbSistema_(sistemaId) {

  const sistema =
    dbPorId_(
      'Sistemas',
      'sistema_id',
      sistemaId
    );

  if (
    !sistema ||
    sistema.activo !== true
  ) {

    throw new Error(
      'Sistema inexistente o inactivo.'
    );

  }

  return sistema;
}


/**
 * ============================================================
 * ACCESOS
 * ============================================================
 */

function onbBuscarAccesoPersona_(
  personaId,
  sistemaId
) {

  const accesos =
    dbBuscar_(
      'Accesos',
      {
        persona_id:
          personaId,

        sistema_id:
          sistemaId
      }
    );

  if (accesos.length > 1) {

    throw new Error(
      'Existen accesos duplicados para el mismo sistema.'
    );

  }

  return accesos.length
    ? accesos[0]
    : null;
}


function onbUpsertAccesoSinLock_(
  movimiento,
  sistemaId,
  estadoSolicitado,
  usuarioSistema,
  usuario
) {

  onbSistema_(
    sistemaId
  );

  const existente =
    onbBuscarAccesoPersona_(
      movimiento.persona_id,
      sistemaId
    );

  const ahora =
    new Date();

  /**
   * No degradar HABILITADO a REPORTADO.
   */
  let estadoFinal =
    estadoSolicitado;

  if (
    existente &&
    existente.estado === 'HABILITADO' &&
    estadoSolicitado === 'REPORTADO'
  ) {

    estadoFinal =
      'HABILITADO';

  }

  /**
   * CREAR.
   */
  if (!existente) {

    const acceso = {

      acceso_id:
        dbNuevoId_(),

      persona_id:
        movimiento.persona_id,

      sistema_id:
        sistemaId,

      usuario_sistema:
        usuarioSistema,

      estado:
        estadoFinal,

      movimiento_alta_id:
        movimiento.movimiento_id,

      fecha_alta:
        estadoFinal === 'HABILITADO'
          ? ahora
          : '',

      movimiento_baja_id:
        '',

      fecha_revocacion:
        '',

      confirmado_por:
        usuario

    };

    movInsertarFilas_(
      'Accesos',
      [acceso]
    );

    tareaRegistrarAuditoriaSinLock_(

      usuario,

      'ACCESO',

      acceso.acceso_id,

      'CREAR_ACCESO',

      '',

      {
        persona_id:
          movimiento.persona_id,

        sistema_id:
          sistemaId,

        estado:
          estadoFinal
      },

      'Acceso registrado desde onboarding'

    );

    return acceso;
  }

  /**
   * ACTUALIZAR.
   */
  const cambios = {

    estado:
      estadoFinal,

    confirmado_por:
      usuario

  };

  if (usuarioSistema) {

    cambios.usuario_sistema =
      usuarioSistema;

  }

  if (
    existente.estado === 'REVOCADO' &&
    estadoFinal !== 'REVOCADO'
  ) {

    cambios.movimiento_alta_id =
      movimiento.movimiento_id;

    cambios.movimiento_baja_id =
      '';

    cambios.fecha_revocacion =
      '';

  }

  if (
    estadoFinal === 'HABILITADO' &&
    !existente.fecha_alta
  ) {

    cambios.fecha_alta =
      ahora;

  }

  const resultado =
    tareaActualizarSinLock_(
      'Accesos',
      'acceso_id',
      existente.acceso_id,
      cambios
    );

  tareaRegistrarAuditoriaSinLock_(

    usuario,

    'ACCESO',

    existente.acceso_id,

    'ACTUALIZAR_ACCESO',

    {
      estado:
        existente.estado,

      usuario_sistema:
        existente.usuario_sistema
    },

    {
      estado:
        resultado.actual.estado,

      usuario_sistema:
        resultado.actual.usuario_sistema
    },

    'Actualización desde onboarding'

  );

  return resultado.actual;
}


/**
 * ============================================================
 * ACTIVOS
 * ============================================================
 */

function onbRegistrarActivoSinLock_(
  movimiento,
  tipoActivo,
  identificador,
  descripcion,
  fechaAsignacion,
  usuario
) {

  const activosActuales =
    dbBuscar_(
      'Activos',
      {
        persona_id:
          movimiento.persona_id
      }
    ).filter(
      a =>
        a.estado === 'ASIGNADO' &&
        ONB_TIPOS_EQUIPO.includes(
          a.tipo_activo
        )
    );

  if (
    activosActuales.length
  ) {

    throw new Error(
      'La persona ya tiene una computadora asignada.'
    );

  }

  const activo = {

    asignacion_id:
      dbNuevoId_(),

    persona_id:
      movimiento.persona_id,

    tipo_activo:
      tipoActivo,

    identificador:
      identificador,

    descripcion:
      descripcion,

    fecha_asignacion:
      fechaAsignacion,

    movimiento_alta_id:
      movimiento.movimiento_id,

    estado:
      'ASIGNADO',

    fecha_devolucion:
      '',

    devolucion_confirmada_por:
      ''

  };

  movInsertarFilas_(
    'Activos',
    [activo]
  );

  tareaRegistrarAuditoriaSinLock_(

    usuario,

    'ACTIVO',

    activo.asignacion_id,

    'ASIGNAR_ACTIVO',

    '',

    {
      persona_id:
        movimiento.persona_id,

      tipo_activo:
        tipoActivo,

      identificador:
        identificador
    },

    'Equipo asignado durante onboarding'

  );

  return activo;
}


/**
 * ============================================================
 * GENERACIÓN CONDICIONAL DE TAREAS
 * ============================================================
 */

function onbGenerarCondicionalesSinLock_(
  movimiento,
  condiciones,
  usuario
) {

  const datos =
    onbDatosPlantilla_(
      movimiento
    );

  const existentes =
    dbBuscar_(
      'Tareas',
      {
        movimiento_id:
          movimiento.movimiento_id
      }
    );

  const codigosExistentes =
    new Set(
      existentes.map(
        t =>
          t.codigo_catalogo
      )
    );

  const plantillas =
    dbBuscar_(
      'Plantillas',
      {
        activa: true
      }
    ).filter(
      p =>
        p.tipo_movimiento ===
          'ONBOARDING' &&
        condiciones.includes(
          p.condicion
        )
    );

  const coincide =
    (regla, valor) =>
      regla === 'TODOS' ||
      regla === valor;

  const aplicables =
    plantillas.filter(
      p =>

        coincide(
          p.pais,
          datos.pais
        ) &&

        coincide(
          p.operacion_id,
          datos.operacion_id
        ) &&

        coincide(
          p.departamento_id,
          datos.departamento_id
        ) &&

        coincide(
          p.puesto_id,
          datos.puesto_id
        ) &&

        coincide(
          p.perfil,
          datos.perfil
        ) &&

        !codigosExistentes.has(
          p.codigo
        )

    );

  const ahora =
    new Date();

  const nuevos =
    aplicables.map(
      p => {

        const responsable =
          movResolverResponsable_(
            datos,
            p.regla_responsable
          );

        return {

          tarea_id:
            dbNuevoId_(),

          movimiento_id:
            movimiento.movimiento_id,

          plantilla_id:
            p.plantilla_id,

          origen:
            'PLANTILLA',

          codigo_catalogo:
            p.codigo,

          descripcion:
            p.descripcion,

          categoria:
            p.categoria,

          sistema_id:
            p.sistema_id,

          responsable_rol:
            responsable.rol,

          responsable_email:
            responsable.email,

          obligatoria:
            p.obligatoria === true,

          critica_preingreso:
            p.critica_preingreso === true,

          fecha_limite:
            movFechaLimite_(
              movimiento.fecha_efectiva,
              p.desfase_dias
            ),

          estado:
            'PENDIENTE',

          motivo_bloqueo:
            '',

          observaciones:
            '',

          creado_at:
            ahora,

          creado_por:
            usuario,

          completado_at:
            '',

          completado_por:
            ''

        };

      }
    );

  /**
   * Validar dependencias contra tareas
   * ya existentes + nuevas.
   */
  const codigosDisponibles =
    new Set(
      [
        ...codigosExistentes,
        ...nuevos.map(
          n =>
            n.codigo_catalogo
        )
      ]
    );

  aplicables.forEach(
    p => {

      if (
        p.dependencia_codigo &&
        !codigosDisponibles.has(
          p.dependencia_codigo
        )
      ) {

        throw new Error(
          'Dependencia inexistente para ' +
          p.codigo +
          ': ' +
          p.dependencia_codigo
        );

      }

    }
  );

  if (
    nuevos.length
  ) {

    movInsertarFilas_(
      'Tareas',
      nuevos
    );

    tareaRegistrarAuditoriaSinLock_(

      usuario,

      'MOVIMIENTO',

      movimiento.movimiento_id,

      'GENERAR_TAREAS_CONDICIONALES',

      '',

      {
        condiciones:
          condiciones,

        tareas:
          nuevos.map(
            t =>
              t.codigo_catalogo
          )
      },

      'Nuevos requisitos identificados durante onboarding'

    );

  }

  return nuevos;
}


/**
 * ============================================================
 * REFERENCIA DEL TICKET
 * ============================================================
 */

function apiRegistrarReferenciaTicket(
  entrada
) {

  if (
    !entrada ||
    typeof entrada !== 'object' ||
    Array.isArray(entrada)
  ) {

    throw new Error(
      'Datos inválidos.'
    );

  }

  const movimientoId =
    onbTexto_(
      entrada.movimiento_id,
      100
    );

  const referencia =
    onbTexto_(
      entrada.referencia,
      100
    );

  if (
    referencia.length < 2
  ) {

    throw new Error(
      'La referencia del ticket es obligatoria.'
    );

  }

  const movimiento =
    onbExigirOnboarding_(
      movimientoId
    );

  onbExigirAbierto_(
    movimiento
  );

  const perfil =
    tareaExigirAccesoMovimiento_(
      movimiento
    );

  const tSolicitud =
    onbBuscarTareaCodigo_(
      movimientoId,
      'ON-003'
    );

  const tReferencia =
    onbBuscarTareaCodigo_(
      movimientoId,
      'ON-004'
    );

  const admin =
    onbEsAdmin_(
      perfil
    );

  const autorizado =
    admin ||
    [
      tSolicitud,
      tReferencia
    ].some(
      t =>
        t &&
        authNormalizarEmail_(
          t.responsable_email
        ) ===
          perfil.email
    );

  if (!autorizado) {

    throw new Error(
      'No sos responsable de registrar esta solicitud.'
    );

  }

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

    const actual =
      onbExigirOnboarding_(
        movimientoId
      );

    const anterior =
      actual.ticket_referencia || '';

    if (
      anterior !== referencia
    ) {

      tareaActualizarSinLock_(
        'Movimientos',
        'movimiento_id',
        movimientoId,
        {
          ticket_referencia:
            referencia
        }
      );

      tareaRegistrarAuditoriaSinLock_(

        perfil.email,

        'MOVIMIENTO',

        movimientoId,

        'REGISTRAR_REFERENCIA_TICKET',

        {
          ticket_referencia:
            anterior
        },

        {
          ticket_referencia:
            referencia
        },

        'Registro de solicitud de usuarios y credenciales'

      );

    }

    onbCompletarTareaSinLock_(

      onbBuscarTareaCodigo_(
        movimientoId,
        'ON-003'
      ),

      perfil.email,

      'Solicitud registrada: ' +
        referencia

    );

    onbCompletarTareaSinLock_(

      onbBuscarTareaCodigo_(
        movimientoId,
        'ON-004'
      ),

      perfil.email,

      'Referencia registrada: ' +
        referencia

    );

    const estado =
      tareaRecalcularMovimientoSinLock_(

        movimientoId,

        perfil.email,

        'Referencia de solicitud registrada'

      );

    SpreadsheetApp.flush();

    return {

      ok: true,

      referencia:
        referencia,

      movimiento:
        estado

    };

  } finally {

    lock.releaseLock();

  }

}


/**
 * ============================================================
 * CONFIRMAR RECEPCIÓN DE UN ACCESO
 * ============================================================
 *
 * Esto NO significa que el acceso esté funcionando.
 *
 * Se registra inicialmente como REPORTADO.
 */

function apiConfirmarRecepcionAcceso(
  entrada
) {

  if (
    !entrada ||
    typeof entrada !== 'object' ||
    Array.isArray(entrada)
  ) {

    throw new Error(
      'Datos inválidos.'
    );

  }

  const movimientoId =
    onbTexto_(
      entrada.movimiento_id,
      100
    );

  const sistemaId =
    onbTexto_(
      entrada.sistema_id,
      50
    );

  const usuarioSistema =
    onbTexto_(
      entrada.usuario_sistema,
      150
    );

  const observaciones =
    onbTexto_(
      entrada.observaciones,
      1000
    );

  const movimiento =
    onbExigirOnboarding_(
      movimientoId
    );

  onbExigirAbierto_(
    movimiento
  );

  onbSistema_(
    sistemaId
  );

  const tareas =
    dbBuscar_(
      'Tareas',
      {
        movimiento_id:
          movimientoId
      }
    ).filter(
      t =>
        t.sistema_id ===
          sistemaId &&
        t.categoria ===
          'CREDENCIALES' &&
        (
          String(
            t.codigo_catalogo
          ).startsWith(
            'ON-005-'
          ) ||
          String(
            t.codigo_catalogo
          ).startsWith(
            'ON-030-'
          )
        )
    );

  if (
    tareas.length !== 1
  ) {

    throw new Error(
      'No se encontró una tarea única de recepción para ese sistema.'
    );

  }

  const tarea =
    tareas[0];

  const perfil =
    tareaExigirAccesoMovimiento_(
      movimiento
    );

  const admin =
    onbEsAdmin_(
      perfil
    );

  if (
    !admin &&
    authNormalizarEmail_(
      tarea.responsable_email
    ) !==
      perfil.email
  ) {

    throw new Error(
      'No sos responsable de confirmar este acceso.'
    );

  }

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

    const tareaActual =
      dbPorId_(
        'Tareas',
        'tarea_id',
        tarea.tarea_id
      );

    onbCompletarTareaSinLock_(

      tareaActual,

      perfil.email,

      observaciones ||
        'Usuarios/credenciales recibidos'

    );

    const acceso =
      onbUpsertAccesoSinLock_(

        movimiento,

        sistemaId,

        'REPORTADO',

        usuarioSistema,

        perfil.email

      );

    const estado =
      tareaRecalcularMovimientoSinLock_(

        movimientoId,

        perfil.email,

        'Recepción de acceso ' +
          sistemaId

      );

    SpreadsheetApp.flush();

    return {

      ok: true,

      acceso:
        acceso,

      movimiento:
        estado

    };

  } finally {

    lock.releaseLock();

  }

}


/**
 * ============================================================
 * CONFIRMAR ACCESO HABILITADO
 * ============================================================
 *
 * IT confirma que el acceso existe y funciona.
 */

function apiConfirmarAccesoHabilitado(
  entrada
) {

  if (
    !entrada ||
    typeof entrada !== 'object' ||
    Array.isArray(entrada)
  ) {

    throw new Error(
      'Datos inválidos.'
    );

  }

  const movimientoId =
    onbTexto_(
      entrada.movimiento_id,
      100
    );

  const sistemaId =
    onbTexto_(
      entrada.sistema_id,
      50
    );

  const usuarioSistema =
    onbTexto_(
      entrada.usuario_sistema,
      150
    );

  const movimiento =
    onbExigirOnboarding_(
      movimientoId
    );

  onbExigirAbierto_(
    movimiento
  );

  onbSistema_(
    sistemaId
  );

  const perfil =
    authExigirAlguno_(
      ['IT', 'ADMIN'],
      movimiento.operacion_id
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

    const acceso =
      onbUpsertAccesoSinLock_(

        movimiento,

        sistemaId,

        'HABILITADO',

        usuarioSistema,

        perfil.email

      );

    /**
     * Si estamos confirmando el correo corporativo
     * y recibimos una dirección válida, la guardamos
     * también en Personas.
     */
    if (
      sistemaId === 'CORREO' &&
      usuarioSistema &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/
        .test(usuarioSistema)
    ) {

      const persona =
        dbPorId_(
          'Personas',
          'persona_id',
          movimiento.persona_id
        );

      if (
        persona &&
        persona.correo_corporativo !==
          usuarioSistema
      ) {

        tareaActualizarSinLock_(
          'Personas',
          'persona_id',
          movimiento.persona_id,
          {
            correo_corporativo:
              usuarioSistema
          }
        );

        tareaRegistrarAuditoriaSinLock_(

          perfil.email,

          'PERSONA',

          movimiento.persona_id,

          'REGISTRAR_CORREO_CORPORATIVO',

          {
            correo_corporativo:
              persona.correo_corporativo
          },

          {
            correo_corporativo:
              usuarioSistema
          },

          'Correo confirmado durante onboarding'

        );

      }

    }

    SpreadsheetApp.flush();

    return {

      ok: true,

      acceso:
        acceso

    };

  } finally {

    lock.releaseLock();

  }

}


/**
 * ============================================================
 * REGISTRAR EQUIPO
 * ============================================================
 *
 * Registrar el equipo implica:
 *
 * - Crear Activo.
 * - Completar ON-011.
 * - Activar EQUIPO_ASIGNADO.
 * - Activar RECURSO_ASIGNADO.
 * - Generar ON-012, ON-013, ON-014 y ON-015.
 * - Completar ON-012 porque el identificador ya fue registrado.
 */

function apiRegistrarEquipoOnboarding(
  entrada
) {

  if (
    !entrada ||
    typeof entrada !== 'object' ||
    Array.isArray(entrada)
  ) {

    throw new Error(
      'Datos inválidos.'
    );

  }

  const movimientoId =
    onbTexto_(
      entrada.movimiento_id,
      100
    );

  const tipoActivo =
    onbTexto_(
      entrada.tipo_activo,
      30
    );

  const identificador =
    onbTexto_(
      entrada.identificador,
      100
    );

  const descripcion =
    onbTexto_(
      entrada.descripcion,
      250
    );

  const fechaTexto =
    onbTexto_(
      entrada.fecha_asignacion,
      10
    );

  if (
    !ONB_TIPOS_EQUIPO.includes(
      tipoActivo
    )
  ) {

    throw new Error(
      'Tipo de equipo inválido.'
    );

  }

  if (
    identificador.length < 2
  ) {

    throw new Error(
      'El identificador del equipo es obligatorio.'
    );

  }

  const fechaAsignacion =
    movFecha_(
      fechaTexto
    );

  const movimiento =
    onbExigirOnboarding_(
      movimientoId
    );

  onbExigirAbierto_(
    movimiento
  );

  const tareaAsignacion =
    onbBuscarTareaCodigo_(
      movimientoId,
      'ON-011'
    );

  if (!tareaAsignacion) {

    throw new Error(
      'No existe la tarea de asignación de equipo.'
    );

  }

  const perfil =
    tareaExigirAccesoMovimiento_(
      movimiento
    );

  const admin =
    onbEsAdmin_(
      perfil
    );

  if (
    !admin &&
    authNormalizarEmail_(
      tareaAsignacion.responsable_email
    ) !==
      perfil.email
  ) {

    throw new Error(
      'No sos responsable de asignar el equipo.'
    );

  }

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

    const activo =
      onbRegistrarActivoSinLock_(

        movimiento,

        tipoActivo,

        identificador,

        descripcion,

        fechaAsignacion,

        perfil.email

      );

    onbCompletarTareaSinLock_(

      dbPorId_(
        'Tareas',
        'tarea_id',
        tareaAsignacion.tarea_id
      ),

      perfil.email,

      'Equipo asignado: ' +
        identificador

    );

    const nuevas =
      onbGenerarCondicionalesSinLock_(

        movimiento,

        ONB_CONDICIONES_EQUIPO,

        perfil.email

      );

    /**
     * ON-012 se genera porque existe equipo,
     * pero el identificador ya fue registrado
     * en este mismo proceso.
     */
    const registrarId =
      onbBuscarTareaCodigo_(
        movimientoId,
        'ON-012'
      );

    onbCompletarTareaSinLock_(

      registrarId,

      perfil.email,

      'Activo registrado: ' +
        identificador

    );

    const estado =
      tareaRecalcularMovimientoSinLock_(

        movimientoId,

        perfil.email,

        'Equipo asignado'

      );

    SpreadsheetApp.flush();

    return {

      ok: true,

      activo:
        activo,

      tareas_generadas:
        nuevas.map(
          t =>
            t.codigo_catalogo
        ),

      movimiento:
        estado

    };

  } finally {

    lock.releaseLock();

  }

}


/**
 * ============================================================
 * ACTIVAR REQUISITOS TÉCNICOS
 * ============================================================
 *
 * Solo añade tareas.
 *
 * No elimina automáticamente requisitos ya activados.
 * Si una tarea deja de aplicar, se utilizará NO_APLICA
 * con justificación.
 */

function apiActivarRequisitosTecnicosOnboarding(
  entrada
) {

  if (
    !entrada ||
    typeof entrada !== 'object' ||
    Array.isArray(entrada)
  ) {

    throw new Error(
      'Datos inválidos.'
    );

  }

  const movimientoId =
    onbTexto_(
      entrada.movimiento_id,
      100
    );

  const condiciones =
    Array.isArray(
      entrada.condiciones
    )
      ? [
          ...new Set(
            entrada.condiciones
          )
        ]
      : [];

  if (
    !condiciones.length
  ) {

    throw new Error(
      'Debés indicar al menos un requisito.'
    );

  }

  condiciones.forEach(
    condicion => {

      if (
        !ONB_CONDICIONES_TECNICAS
          .includes(condicion)
      ) {

        throw new Error(
          'Condición técnica inválida: ' +
          condicion
        );

      }

    }
  );

  const movimiento =
    onbExigirOnboarding_(
      movimientoId
    );

  onbExigirAbierto_(
    movimiento
  );

  const perfil =
    authExigirAlguno_(
      ['IT', 'ADMIN'],
      movimiento.operacion_id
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

    const nuevas =
      onbGenerarCondicionalesSinLock_(

        movimiento,

        condiciones,

        perfil.email

      );

    const estado =
      tareaRecalcularMovimientoSinLock_(

        movimientoId,

        perfil.email,

        'Activación de requisitos técnicos'

      );

    SpreadsheetApp.flush();

    return {

      ok: true,

      condiciones:
        condiciones,

      tareas_generadas:
        nuevas.map(
          t =>
            t.codigo_catalogo
        ),

      cantidad_generada:
        nuevas.length,

      movimiento:
        estado

    };

  } finally {

    lock.releaseLock();

  }

}


/**
 * ============================================================
 * REASIGNAR RESPONSABLES DEL MOVIMIENTO
 * ============================================================
 *
 * Solo RRHH o Admin.
 *
 * Las tareas de plantilla pendientes del rol modificado
 * se reasignan automáticamente.
 *
 * Las tareas manuales NO se reasignan silenciosamente.
 */

function apiActualizarResponsablesOnboarding(
  entrada
) {

  if (
    !entrada ||
    typeof entrada !== 'object' ||
    Array.isArray(entrada)
  ) {

    throw new Error(
      'Datos inválidos.'
    );

  }

  const movimientoId =
    onbTexto_(
      entrada.movimiento_id,
      100
    );

  const movimiento =
    onbExigirOnboarding_(
      movimientoId
    );

  onbExigirAbierto_(
    movimiento
  );

  const perfil =
    authExigirAlguno_(
      ['RRHH', 'ADMIN'],
      movimiento.operacion_id
    );

  const mapa = {

    rrhh_email: {
      rol: 'RRHH'
    },

    it_email: {
      rol: 'IT'
    },

    jefatura_email: {
      rol: 'GERENCIA'
    }

  };

  const cambiosMovimiento = {};

  Object.entries(mapa)
    .forEach(
      ([campo, config]) => {

        if (
          entrada[campo] === undefined
        ) {
          return;
        }

        const nuevo =
          movValidarResponsable_(

            entrada[campo],

            config.rol,

            movimiento.operacion_id

          );

        if (
          nuevo !==
          movimiento[campo]
        ) {

          cambiosMovimiento[campo] =
            nuevo;

        }

      }
    );

  if (
    !Object.keys(
      cambiosMovimiento
    ).length
  ) {

    return {

      ok: true,

      cambios:
        0,

      tareas_reasignadas:
        0

    };

  }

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

    const actual =
      onbExigirOnboarding_(
        movimientoId
      );

    let reasignadas = 0;

    const tareas =
      dbBuscar_(
        'Tareas',
        {
          movimiento_id:
            movimientoId
        }
      );

    Object.entries(
      cambiosMovimiento
    ).forEach(
      ([campo, nuevoEmail]) => {

        const rol =
          mapa[campo].rol;

        const anteriorEmail =
          actual[campo];

        tareas
          .filter(
            t =>
              t.origen ===
                'PLANTILLA' &&
              t.responsable_rol ===
                rol &&
              authNormalizarEmail_(
                t.responsable_email
              ) ===
                authNormalizarEmail_(
                  anteriorEmail
                ) &&
              !tareaEsResuelta_(
                t.estado
              )
          )
          .forEach(
            t => {

              tareaActualizarSinLock_(

                'Tareas',

                'tarea_id',

                t.tarea_id,

                {
                  responsable_email:
                    nuevoEmail
                }

              );

              tareaRegistrarAuditoriaSinLock_(

                perfil.email,

                'TAREA',

                t.tarea_id,

                'REASIGNAR_TAREA',

                {
                  responsable_email:
                    anteriorEmail
                },

                {
                  responsable_email:
                    nuevoEmail
                },

                'Cambio de responsable del onboarding'

              );

              reasignadas++;

            }
          );

      }
    );

    tareaActualizarSinLock_(

      'Movimientos',

      'movimiento_id',

      movimientoId,

      cambiosMovimiento

    );

    tareaRegistrarAuditoriaSinLock_(

      perfil.email,

      'MOVIMIENTO',

      movimientoId,

      'ACTUALIZAR_RESPONSABLES',

      {

        rrhh_email:
          actual.rrhh_email,

        it_email:
          actual.it_email,

        jefatura_email:
          actual.jefatura_email

      },

      {

        rrhh_email:
          cambiosMovimiento.rrhh_email ||
          actual.rrhh_email,

        it_email:
          cambiosMovimiento.it_email ||
          actual.it_email,

        jefatura_email:
          cambiosMovimiento.jefatura_email ||
          actual.jefatura_email

      },

      'Actualización de responsables'

    );

    SpreadsheetApp.flush();

    return {

      ok: true,

      cambios:
        Object.keys(
          cambiosMovimiento
        ).length,

      tareas_reasignadas:
        reasignadas

    };

  } finally {

    lock.releaseLock();

  }

}


/**
 * ============================================================
 * AGREGAR OBSERVACIÓN AL MOVIMIENTO
 * ============================================================
 */

function apiAgregarObservacionOnboarding(
  entrada
) {

  if (
    !entrada ||
    typeof entrada !== 'object' ||
    Array.isArray(entrada)
  ) {

    throw new Error(
      'Datos inválidos.'
    );

  }

  const movimientoId =
    onbTexto_(
      entrada.movimiento_id,
      100
    );

  const texto =
    onbTexto_(
      entrada.observacion,
      1000
    );

  if (
    texto.length < 2
  ) {

    throw new Error(
      'La observación está vacía.'
    );

  }

  const movimiento =
    onbExigirOnboarding_(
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

  const anterior =
    movimiento.observaciones || '';

  const nuevo =
    tareaAgregarNota_(
      anterior,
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
          nuevo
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

      'Observación añadida al onboarding'

    );

    SpreadsheetApp.flush();

    return {

      ok: true

    };

  } finally {

    lock.releaseLock();

  }

}


/**
 * ============================================================
 * SERIALIZACIÓN
 * ============================================================
 */

function onbSerializarAcceso_(
  acceso,
  zona
) {

  return {

    acceso_id:
      acceso.acceso_id,

    sistema_id:
      acceso.sistema_id,

    usuario_sistema:
      acceso.usuario_sistema || '',

    estado:
      acceso.estado,

    movimiento_alta_id:
      acceso.movimiento_alta_id || '',

    fecha_alta:
      acceso.fecha_alta instanceof Date
        ? Utilities.formatDate(
            acceso.fecha_alta,
            zona,
            'yyyy-MM-dd'
          )
        : '',

    confirmado_por:
      acceso.confirmado_por || ''

  };
}


function onbSerializarActivo_(
  activo,
  zona
) {

  return {

    asignacion_id:
      activo.asignacion_id,

    tipo_activo:
      activo.tipo_activo,

    identificador:
      activo.identificador,

    descripcion:
      activo.descripcion || '',

    fecha_asignacion:
      activo.fecha_asignacion instanceof Date
        ? Utilities.formatDate(
            activo.fecha_asignacion,
            zona,
            'yyyy-MM-dd'
          )
        : '',

    estado:
      activo.estado

  };
}


/**
 * ============================================================
 * DETALLE INTEGRAL DEL ONBOARDING
 * ============================================================
 *
 * Será útil posteriormente para la Web App.
 */

function apiDetalleOnboarding(
  movimientoId
) {

  return perfV18Ejecutar_(
    'apiDetalleOnboarding',
    () => perfV18Fase_(
      'reconstruccionDetalle',
      () => apiDetalleOnboardingInternoV18_(movimientoId),
      'detailMs'
    )
  );

}


function apiDetalleOnboardingInternoV18_(
  movimientoId
) {

  const id =
    onbTexto_(
      movimientoId,
      100
    );

  const movimiento =
    onbExigirOnboarding_(
      id
    );

  tareaExigirAccesoMovimiento_(
    movimiento
  );

  const persona =
    dbPorId_(
      'Personas',
      'persona_id',
      movimiento.persona_id
    );

  if (!persona) {

    throw new Error(
      'No se encontró la persona del movimiento.'
    );

  }

  const zona =
    tareaZonaOperacion_(
      movimiento.operacion_id
    );

  const tareas =
    dbBuscar_(
      'Tareas',
      {
        movimiento_id:
          id
      }
    );

  const accesos =
    dbBuscar_(
      'Accesos',
      {
        persona_id:
          movimiento.persona_id
      }
    );

  const activos =
    dbBuscar_(
      'Activos',
      {
        persona_id:
          movimiento.persona_id
      }
    );

  return {

    ok: true,

    persona: {

      persona_id:
        persona.persona_id,

      nombre_completo:
        persona.nombre_completo,

      correo_corporativo:
        persona.correo_corporativo || '',

      estado_laboral:
        persona.estado_laboral

    },

    movimiento: {

      movimiento_id:
        movimiento.movimiento_id,

      codigo:
        movimiento.codigo,

      operacion_id:
        movimiento.operacion_id,

      departamento_id:
        movimiento.departamento_id,

      puesto_id:
        movimiento.puesto_id,

      perfil:
        movimiento.perfil,

      fecha_efectiva:
        tareaFechaISOZona_(
          movimiento.fecha_efectiva,
          zona
        ),

      estado:
        movimiento.estado,

      estado_etiqueta:
        tareaEtiquetaMovimiento_(
          movimiento.estado
        ),

      ticket_referencia:
        movimiento.ticket_referencia || '',

      rrhh_email:
        movimiento.rrhh_email,

      it_email:
        movimiento.it_email,

      jefatura_email:
        movimiento.jefatura_email,

      observaciones:
        movimiento.observaciones || ''

    },

    resumen:
      tareaResumenEstados_(
        tareas
      ),

    tareas:
      tareas.map(
        t =>
          tareaSerializarTarea_(
            t,
            zona
          )
      ),

    accesos:
      accesos.map(
        a =>
          onbSerializarAcceso_(
            a,
            zona
          )
      ),

    activos:
      activos.map(
        a =>
          onbSerializarActivo_(
            a,
            zona
          )
      )

  };
}
