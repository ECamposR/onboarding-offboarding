/**
 * ============================================================
 * ONBOARDING / OFFBOARDING
 * BackendTareas.gs
 * Versión: 1.4.0
 * ============================================================
 *
 * Gestión operativa de tareas:
 *
 * - Listar tareas de un movimiento.
 * - Cambiar estado de tareas.
 * - Completar tareas.
 * - Bloquear tareas.
 * - Marcar tareas como No aplica.
 * - Reabrir tareas.
 * - Crear tareas manuales.
 * - Auditoría automática.
 * - Recalcular estado del movimiento.
 * - Activar colaborador al llegar su fecha de ingreso.
 *
 * DEPENDENCIAS:
 *
 * Instalador.gs
 * BackendDB.gs >= 1.2.1
 * BackendAuth.gs
 * BackendMovimientos.gs >= 1.3.1
 *
 * NO almacena contraseñas.
 * NO integra sistemas externos.
 */

const TAREAS_VERSION = '1.4.0';


/**
 * ============================================================
 * CONSTANTES
 * ============================================================
 */

const TAREA_ESTADOS = Object.freeze([
  'PENDIENTE',
  'EN_PROCESO',
  'BLOQUEADA',
  'COMPLETADA',
  'NO_APLICA'
]);


const TAREA_ROLES = Object.freeze([
  'RRHH',
  'IT',
  'GERENCIA'
]);


const TAREA_CATEGORIAS_MANUALES = Object.freeze([
  'GESTION_ADMINISTRATIVA',
  'CREDENCIALES',
  'IT',
  'EQUIPAMIENTO',
  'INDUCCION',
  'CAPACITACION',
  'SEGURIDAD',
  'INFORMACION',
  'OTRAS'
]);


/**
 * ============================================================
 * UTILIDADES GENERALES
 * ============================================================
 */

function tareaTexto_(valor, max = 1000) {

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


function tareaEsResuelta_(estado) {

  return (
    estado === 'COMPLETADA' ||
    estado === 'NO_APLICA'
  );

}


function tareaEsAdminGlobal_(perfil) {

  return perfil.permisos.some(p =>
    p.rol === 'ADMIN' &&
    p.operacion_id === '*'
  );

}


/**
 * Añade una nota sin destruir observaciones previas.
 */
function tareaAgregarNota_(
  observacionesActuales,
  nuevaNota
) {

  const anterior = String(
    observacionesActuales || ''
  ).trim();

  const nueva = String(
    nuevaNota || ''
  ).trim();

  if (!nueva) {
    return anterior;
  }

  const resultado = anterior
    ? anterior + '\n' + nueva
    : nueva;

  if (resultado.length > 5000) {

    throw new Error(
      'Las observaciones acumuladas exceden el límite permitido.'
    );

  }

  return resultado;

}


/**
 * ============================================================
 * LOCALIZAR UNA FILA REAL
 * ============================================================
 *
 * Devuelve:
 *
 * {
 *   fila: 2,
 *   registro: {...}
 * }
 */

function tareaBuscarFilaUnica_(
  tabla,
  campo,
  valor
) {

  const sh = dbHoja_(tabla);

  const columnas = dbColumnas_(tabla);

  const indiceCampo =
    columnas.indexOf(campo);

  if (indiceCampo < 0) {

    throw new Error(
      'Campo inexistente en ' +
      tabla +
      ': ' +
      campo
    );

  }

  const ultimaFila =
    dbUltimaFilaDatos_(tabla);

  if (ultimaFila <= 1) {
    return null;
  }

  const datos = sh.getRange(
    2,
    1,
    ultimaFila - 1,
    columnas.length
  ).getValues();

  const coincidencias = [];

  datos.forEach(
    (fila, indice) => {

      if (
        fila[indiceCampo] === valor
      ) {

        coincidencias.push({

          fila: indice + 2,

          registro:
            dbFilaObjeto_(
              tabla,
              fila
            )

        });

      }

    }
  );

  if (coincidencias.length > 1) {

    throw new Error(
      'Existen registros duplicados en ' +
      tabla +
      ' para ' +
      campo +
      '.'
    );

  }

  return coincidencias.length
    ? coincidencias[0]
    : null;

}


/**
 * ============================================================
 * ACTUALIZACIÓN INTERNA SIN LOCK
 * ============================================================
 *
 * IMPORTANTE:
 *
 * Esta función NO obtiene LockService.
 *
 * Solo debe utilizarse dentro de operaciones que ya hayan
 * adquirido el bloqueo global de escritura.
 */

function tareaActualizarSinLock_(
  tabla,
  campoId,
  valorId,
  cambios
) {

  return perfV18Fase_(
    'escritura',
    () => tareaActualizarSinLockInternoV18_(
      tabla,
      campoId,
      valorId,
      cambios
    ),
    'writesMs'
  );

}


function tareaActualizarSinLockInternoV18_(
  tabla,
  campoId,
  valorId,
  cambios
) {

  const localizado =
    tareaBuscarFilaUnica_(
      tabla,
      campoId,
      valorId
    );

  if (!localizado) {

    throw new Error(
      'No se encontró el registro en ' +
      tabla +
      '.'
    );

  }

  const columnas =
    dbColumnas_(tabla);

  Object.keys(cambios)
    .forEach(campo => {

      if (!columnas.includes(campo)) {

        throw new Error(
          'Campo desconocido en ' +
          tabla +
          ': ' +
          campo
        );

      }

      if (campo === campoId) {

        throw new Error(
          'No se permite modificar el identificador.'
        );

      }

    });

  const anterior =
    localizado.registro;

  const nuevo = {

    ...anterior,

    ...cambios

  };

  const fila =
    dbObjetoFila_(
      tabla,
      nuevo
    );

  dbHoja_(tabla)
    .getRange(
      localizado.fila,
      1,
      1,
      columnas.length
    )
    .setValues([
      fila
    ]);

  return {

    anterior: anterior,

    actual: nuevo,

    fila: localizado.fila

  };

}


/**
 * ============================================================
 * AUDITORÍA
 * ============================================================
 */

function tareaRegistrarAuditoriaSinLock_(
  usuario,
  entidad,
  entidadId,
  accion,
  anterior,
  nuevo,
  motivo = ''
) {

  return perfV18Fase_(
    'escrituraAuditoria',
    () => tareaRegistrarAuditoriaInternoV18_(
      usuario,
      entidad,
      entidadId,
      accion,
      anterior,
      nuevo,
      motivo
    ),
    'writesMs'
  );

}


function tareaRegistrarAuditoriaInternoV18_(
  usuario,
  entidad,
  entidadId,
  accion,
  anterior,
  nuevo,
  motivo
) {

  const evento = tareaCrearEventoAuditoriaV18_(
    usuario,
    entidad,
    entidadId,
    accion,
    anterior,
    nuevo,
    motivo
  );

  movInsertarFilas_(
    'Auditoria',
    [evento]
  );

  return evento;

}


/**
 * ============================================================
 * ACCESO A MOVIMIENTOS
 * ============================================================
 */

function tareaMovimiento_(movimientoId) {

  const movimiento =
    dbPorId_(
      'Movimientos',
      'movimiento_id',
      movimientoId
    );

  if (!movimiento) {

    throw new Error(
      'Movimiento inexistente.'
    );

  }

  return movimiento;

}


/**
 * Exige que el usuario tenga algún rol operativo
 * válido sobre la operación del movimiento.
 */
function tareaExigirAccesoMovimiento_(
  movimiento
) {

  const perfil =
    authPerfil_();

  const roles = [
    'RRHH',
    'IT',
    'GERENCIA',
    'ADMIN'
  ];

  const autorizado =
    roles.some(rol =>
      authTienePermiso_(
        perfil,
        rol,
        movimiento.operacion_id
      )
    );

  if (!autorizado) {

    throw new Error(
      'No tenés acceso a este movimiento.'
    );

  }

  return perfil;

}


/**
 * ============================================================
 * ETIQUETAS DE ESTADO
 * ============================================================
 */

function tareaEtiquetaMovimiento_(estado) {

  const etiquetas = {

    NUEVO:
      'Nuevo',

    ESPERANDO_CREDENCIALES:
      'A la espera de usuarios y credenciales',

    PREPARACION:
      'Preparación del ingreso',

    LISTO_PARA_INGRESO:
      'Listo para ingreso',

    PENDIENTE_CONFIRMACION:
      'Confirmación de ingreso pendiente',

    INGRESO_NO_REALIZADO:
      'Ingreso no realizado',

    CANCELACION_EN_PROCESO:
      'Cancelación en proceso',

    POST_INGRESO:
      'Seguimiento posterior al ingreso',

    COMPLETADO:
      'Completado',

    EN_BAJA:
      'Offboarding en proceso',

    CANCELADO:
      'Cancelado'

  };

  return etiquetas[estado] ||
    estado;

}


/**
 * ============================================================
 * ZONA HORARIA
 * ============================================================
 */

function tareaZonaOperacion_(operacionId) {

  const operacion =
    dbPorId_(
      'Operaciones',
      'operacion_id',
      operacionId
    );

  if (!operacion) {

    throw new Error(
      'No se encontró la operación.'
    );

  }

  return (
    operacion.zona_horaria ||
    Session.getScriptTimeZone()
  );

}


function tareaFechaISOZona_(
  fecha,
  zona
) {

  if (
    !fecha ||
    !(fecha instanceof Date)
  ) {
    return '';
  }

  return Utilities.formatDate(
    fecha,
    zona,
    'yyyy-MM-dd'
  );

}


/**
 * ============================================================
 * SERIALIZACIÓN PARA WEB APP
 * ============================================================
 *
 * Evitamos devolver objetos Date directamente
 * a google.script.run.
 */

function tareaSerializarTarea_(
  tarea,
  zona
) {

  return {

    tarea_id:
      tarea.tarea_id,

    movimiento_id:
      tarea.movimiento_id,

    plantilla_id:
      tarea.plantilla_id,

    origen:
      tarea.origen,

    codigo_catalogo:
      tarea.codigo_catalogo,

    descripcion:
      tarea.descripcion,

    categoria:
      tarea.categoria,

    sistema_id:
      tarea.sistema_id,

    responsable_rol:
      tarea.responsable_rol,

    responsable_email:
      tarea.responsable_email,

    obligatoria:
      tarea.obligatoria === true,

    critica_preingreso:
      tarea.critica_preingreso === true,

    fecha_limite:
      tareaFechaISOZona_(
        tarea.fecha_limite,
        zona
      ),

    estado:
      tarea.estado,

    motivo_bloqueo:
      tarea.motivo_bloqueo || '',

    observaciones:
      tarea.observaciones || '',

    creado_at:
      tarea.creado_at instanceof Date
        ? Utilities.formatDate(
            tarea.creado_at,
            zona,
            'yyyy-MM-dd HH:mm:ss'
          )
        : '',

    creado_por:
      tarea.creado_por || '',

    completado_at:
      tarea.completado_at instanceof Date
        ? Utilities.formatDate(
            tarea.completado_at,
            zona,
            'yyyy-MM-dd HH:mm:ss'
          )
        : '',

    completado_por:
      tarea.completado_por || ''

  };

}


/**
 * ============================================================
 * RESUMEN DE TAREAS
 * ============================================================
 */

function tareaResumenEstados_(tareas) {

  const obligatorias =
    tareas.filter(
      t =>
        t.obligatoria === true
    );

  const pendientesObligatorias =
    obligatorias.filter(
      t =>
        !tareaEsResuelta_(
          t.estado
        )
    );

  const criticasPendientes =
    obligatorias.filter(
      t =>
        t.critica_preingreso === true &&
        !tareaEsResuelta_(
          t.estado
        )
    );

  const credencialesPendientes =
    obligatorias.filter(
      t =>
        t.categoria ===
          'CREDENCIALES' &&
        !tareaEsResuelta_(
          t.estado
        )
    );

  const bloqueadas =
    tareas.filter(
      t =>
        t.estado ===
        'BLOQUEADA'
    );

  const resueltas =
    tareas.filter(
      t =>
        tareaEsResuelta_(
          t.estado
        )
    );

  const iniciadas =
    tareas.filter(
      t =>
        t.estado !==
        'PENDIENTE'
    );

  return {

    total:
      tareas.length,

    obligatorias:
      obligatorias.length,

    pendientes_obligatorias:
      pendientesObligatorias.length,

    criticas_pendientes:
      criticasPendientes.length,

    credenciales_pendientes:
      credencialesPendientes.length,

    bloqueadas:
      bloqueadas.length,

    resueltas:
      resueltas.length,

    iniciadas:
      iniciadas.length,

    progreso:
      tareas.length
        ? Math.round(
            (
              resueltas.length /
              tareas.length
            ) * 100
          )
        : 0

  };

}


/**
 * ============================================================
 * CALCULAR ESTADO DEL ONBOARDING
 * ============================================================
 */

function tareaCalcularEstadoOnboarding_(
  movimiento,
  tareas,
  zonaContexto,
  hoyFechaOverride,
  fechaIngresoOverride
) {

  if (movimiento.estado === 'CANCELACION_EN_PROCESO') return 'CANCELACION_EN_PROCESO';
  if (movimiento.estado === 'CANCELADO') return 'CANCELADO';

  const resumen =
    tareaResumenEstados_(
      tareas
    );

  const zona = zonaContexto ||
    tareaZonaOperacion_(movimiento.operacion_id);

  const hoy = hoyFechaOverride || Utilities.formatDate(
    new Date(),
    zona,
    'yyyy-MM-dd'
  );

  const fechaIngreso = fechaIngresoOverride === undefined
    ? tareaFechaISOZona_(
      movimiento.fecha_efectiva,
      zona
    )
    : fechaIngresoOverride;

  const incorporacion = String(movimiento.estado_incorporacion || 'PENDIENTE').toUpperCase();
  if (incorporacion === 'NO_SE_PRESENTO') return 'INGRESO_NO_REALIZADO';
  if (incorporacion === 'CONFIRMADO') {
    return resumen.obligatorias > 0 && resumen.pendientes_obligatorias === 0
      ? 'COMPLETADO'
      : 'POST_INGRESO';
  }
  if (fechaIngreso && hoy >= fechaIngreso) return 'PENDIENTE_CONFIRMACION';

  /**
   * Todas las tareas obligatorias resueltas.
   */
  if (
    resumen.obligatorias > 0 &&
    resumen.pendientes_obligatorias === 0
  ) {
    return 'LISTO_PARA_INGRESO';

  }


  /**
   * Todavía no se ha realizado ninguna acción.
   */
  if (
    resumen.iniciadas === 0
  ) {

    return 'NUEVO';

  }

  /**
   * Mientras falten usuarios/credenciales,
   * mantenemos visible este estado aunque
   * existan tareas de IT ejecutándose en paralelo.
   */
  if (
    resumen.credenciales_pendientes > 0
  ) {

    return 'ESPERANDO_CREDENCIALES';

  }

  /**
   * Llegó la fecha de ingreso pero quedaron
   * tareas obligatorias pendientes.
   */
  if (
    fechaIngreso &&
    hoy >= fechaIngreso
  ) {

    return 'POST_INGRESO';

  }

  /**
   * Todo lo crítico previo al ingreso está listo,
   * aunque exista alguna tarea no crítica pendiente.
   */
  if (
    resumen.criticas_pendientes === 0
  ) {

    return 'LISTO_PARA_INGRESO';

  }

  return 'PREPARACION';

}


/**
 * ============================================================
 * RECALCULAR MOVIMIENTO
 * ============================================================
 *
 * Se ejecuta después de:
 *
 * - Cambiar una tarea.
 * - Añadir una tarea manual.
 */

function tareaRecalcularMovimientoSinLock_(
  movimientoId,
  usuario,
  motivo
) {

  return perfV18Fase_(
    'recalculo',
    () => tareaRecalcularMovimientoSinLockInternoV18_(
      movimientoId,
      usuario,
      motivo
    ),
    'recalcMs'
  );

}


function tareaRecalcularMovimientoSinLockInternoV18_(
  movimientoId,
  usuario,
  motivo
) {

  const movimiento =
    tareaMovimiento_(
      movimientoId
    );

  const tareas =
    dbBuscar_(
      'Tareas',
      {
        movimiento_id:
          movimientoId
      }
    );

  const resumen =
    tareaResumenEstados_(
      tareas
    );

  /**
   * Por ahora la lógica completa de estados
   * está implementada para ONBOARDING.
   *
   * El motor de offboarding se completará
   * al implementar su módulo específico.
   */
  let nuevoEstado =
    movimiento.estado;

  if (
    movimiento.tipo ===
    'ONBOARDING'
  ) {

    nuevoEstado =
      tareaCalcularEstadoOnboarding_(
        movimiento,
        tareas
      );

  }

  const zona =
    tareaZonaOperacion_(
      movimiento.operacion_id
    );

  const hoy =
    Utilities.formatDate(
      new Date(),
      zona,
      'yyyy-MM-dd'
    );

  const fechaEfectiva =
    tareaFechaISOZona_(
      movimiento.fecha_efectiva,
      zona
    );

  /**
   * El empleado pasa a ACTIVO cuando llega
   * realmente su fecha de ingreso.
   *
   * El estado laboral NO depende de que el
   * onboarding ya esté completamente cerrado.
   */
  if (
    movimiento.tipo ===
      'ONBOARDING' &&
    String(movimiento.estado_incorporacion || 'PENDIENTE').toUpperCase() === 'CONFIRMADO' &&
    fechaEfectiva &&
    hoy >= fechaEfectiva
  ) {

    const persona =
      dbPorId_(
        'Personas',
        'persona_id',
        movimiento.persona_id
      );

    if (
      persona &&
      persona.estado_laboral ===
        'PREINGRESO'
    ) {

      const cambioPersona =
        tareaActualizarSinLock_(
          'Personas',
          'persona_id',
          movimiento.persona_id,
          {
            estado_laboral:
              'ACTIVO'
          }
        );

      tareaRegistrarAuditoriaSinLock_(

        usuario,

        'PERSONA',

        movimiento.persona_id,

        'ACTIVAR_PERSONA',

        {
          estado_laboral:
            cambioPersona
              .anterior
              .estado_laboral
        },

        {
          estado_laboral:
            'ACTIVO'
        },

        'Fecha efectiva de ingreso alcanzada'

      );

    }

  }

  /**
   * Actualizar estado del movimiento si cambió.
   */
  if (
    nuevoEstado !==
    movimiento.estado
  ) {

    const cambios = {

      estado:
        nuevoEstado

    };

    /**
     * Solo se cierra cuando queda COMPLETADO.
     */
    if (
      nuevoEstado ===
      'COMPLETADO'
    ) {

      cambios.cerrado_at =
        new Date();

    } else if (
      movimiento.estado ===
        'COMPLETADO'
    ) {

      /**
       * Si un administrador reabre una tarea
       * de un onboarding ya cerrado.
       */
      cambios.cerrado_at = '';

    }

    tareaActualizarSinLock_(
      'Movimientos',
      'movimiento_id',
      movimientoId,
      cambios
    );

    tareaRegistrarAuditoriaSinLock_(

      usuario,

      'MOVIMIENTO',

      movimientoId,

      'CAMBIAR_ESTADO_MOVIMIENTO',

      {
        estado:
          movimiento.estado
      },

      {
        estado:
          nuevoEstado
      },

      motivo ||
        'Recalculado automáticamente'

    );

  }

  return {

    movimiento_id:
      movimientoId,

    estado:
      nuevoEstado,

    estado_etiqueta:
      tareaEtiquetaMovimiento_(
        nuevoEstado
      ),

    resumen:
      resumen

  };

}


/**
 * Ruta transaccional V1.8 para el endpoint Web de cambio de estado.
 * Conserva las validaciones legacy y prepara todo el delta antes de escribir.
 */
function tareaCambiarEstadoContextoV18_(ctx, entrada) {
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) {
    throw new Error('Datos de tarea inválidos.');
  }

  if (!entrada.tarea_id) {
    throw new Error('Tarea inválida.');
  }

  const tareaId = tareaTexto_(entrada.tarea_id, 100);
  const nuevoEstado = tareaTexto_(entrada.estado, 30);
  const motivo = tareaTexto_(entrada.motivo, 1000);
  const observacionesNuevas = tareaTexto_(entrada.observaciones, 1000);
  const estadoEsperadoOriginal = entrada.estado_esperado == null ? '' : String(entrada.estado_esperado);
  const estadoEsperado = entrada.estado_esperado == null
    ? ''
    : tareaTexto_(entrada.estado_esperado, 30);

  if (!TAREA_ESTADOS.includes(nuevoEstado)) {
    throw new Error('Estado de tarea inválido.');
  }

  const perfil = authPerfilContextoV18_(ctx);
  let estadoObservadoAntesLock = '';

  // Compatibilidad con clientes Web todavía abiertos que no mandan el
  // estado que tenían renderizado. La versión actual evita esta lectura.
  if (!estadoEsperado) {
    const inicial = ctxFilasPorIndiceV18_(
      ctx,
      'Tareas',
      'tarea_id',
      entrada.tarea_id
    );
    if (inicial.length > 1) {
      throw new Error('Existen registros duplicados en Tareas para tarea_id.');
    }
    if (!inicial.length) throw new Error('Tarea inexistente.');
    estadoObservadoAntesLock = inicial[0].data.estado;
  }

  const lock = LockService.getScriptLock();
  const marcaLock = perfV18FaseInicio_('lockWait');
  let lockObtenido = false;
  try {
    lockObtenido = lock.tryLock(30000);
  } finally {
    perfV18FaseFin_(marcaLock, 'lockWaitMs');
  }

  if (!lockObtenido) {
    throw new Error('El sistema está procesando otra operación.');
  }

  try {
    // El conflicto y el recálculo deben usar siempre un snapshot posterior a
    // adquirir el lock, incluso si un helper ya hubiera cargado Tareas antes.
    // La respuesta delta anterior solo actualiza el navegador; no sustituye
    // esta revalidación autoritativa bajo lock.
    ctxInvalidarTablaV18_(ctx, 'Tareas');

    const coincidencias = ctxFilasPorIndiceV18_(
      ctx,
      'Tareas',
      'tarea_id',
      entrada.tarea_id
    );

    if (coincidencias.length > 1) {
      throw new Error('Existen registros duplicados en Tareas para tarea_id.');
    }

    if (!coincidencias.length) {
      throw new Error(
        estadoEsperado || estadoObservadoAntesLock
          ? 'La tarea dejó de existir.'
          : 'Tarea inexistente.'
      );
    }

    const tareaFila = coincidencias[0];
    const tareaActual = tareaFila.data;
    const movimiento = tareaMovimientoContextoV18_(ctx, tareaActual.movimiento_id);
    tareaExigirAccesoMovimientoContextoV18_(movimiento, perfil, ctx);
    if (movimiento.estado === 'CANCELACION_EN_PROCESO') {
      throw new Error('No se pueden modificar tareas de preparación mientras la cancelación está en proceso.');
    }
    const estadoBaseConflicto = estadoEsperado || estadoObservadoAntesLock;
    if (tareaActual.estado !== estadoBaseConflicto) {
      const actualRaw = String(tareaActual.estado == null ? '' : tareaActual.estado);
      const actualNormalizado = actualRaw.trim();
      const esperadoNormalizado = String(estadoBaseConflicto).trim();
      perfV18RegistrarConflictoTarea_({
        taskCode: tareaActual.codigo_catalogo,
        expectedState: estadoBaseConflicto,
        actualState: tareaActual.estado,
        requestedState: nuevoEstado,
        requestSeq: entrada.diag_task_action_seq,
        normalizationDifference: actualRaw !== actualNormalizado ||
          (estadoEsperado && estadoEsperadoOriginal !== estadoEsperado) ||
          (actualNormalizado.toLocaleUpperCase() === esperadoNormalizado.toLocaleUpperCase() && actualNormalizado !== esperadoNormalizado)
      });
      tareaValidarConflictoV18_(tareaActual, estadoBaseConflicto);
    }
    tareaValidarResponsableV18_(tareaActual, perfil);
    tareaValidarCambioEstadoV18_(
      tareaActual,
      movimiento,
      perfil,
      nuevoEstado,
      motivo
    );

    // Preparar estado, recálculo y auditorías antes de la primera escritura.
    const ahora = new Date();
    const cambiosTarea = tareaCalcularCambiosEstadoV18_(
      tareaActual,
      nuevoEstado,
      motivo,
      observacionesNuevas,
      perfil.email,
      ahora
    );
    const tareaActualizada = { ...tareaActual, ...cambiosTarea };
    const tareasMovimiento = ctxFilasPorIndiceV18_(
      ctx,
      'Tareas',
      'movimiento_id',
      movimiento.movimiento_id
    ).map(fila => fila.data === tareaActual ? tareaActualizada : fila.data);

    // Reemplazar por ID conserva el orden físico del snapshot.
    const tareasPostCambio = tareasMovimiento.map(tarea =>
      tarea.tarea_id === tareaId ? tareaActualizada : tarea
    );

    const perfilCalculo = perfV18Fase_(
      'recalculo',
      () => tareaPrepararRecalculoContextoV18_(
        ctx,
        movimiento,
        tareasPostCambio,
        perfil.email,
        motivo
      ),
      'recalcMs'
    );

    const eventos = [
      tareaCrearAuditoriaCambioEstadoV18_(perfil.email, tareaId, tareaActual, nuevoEstado, cambiosTarea, motivo),
      ...perfilCalculo.eventos
    ];

    const columnasAuditoria = ctxColumnasV18_(ctx, 'Auditoria');
    eventos.forEach(evento => {
      Object.keys(evento).forEach(campo => {
        if (!columnasAuditoria.includes(campo)) {
          throw new Error('Campo desconocido en Auditoria: ' + campo);
        }
      });
    });

    // Auditoria solo necesita encabezados y límites físicos; no cargamos su
    // historial completo en memoria para añadir unos pocos eventos.
    const columnasAuditoriaValidadas = ctxCabecerasV18_(ctx, 'Auditoria');
    const hojaAuditoria = ctxHojaV18_(ctx, 'Auditoria');
    ctxContarV18_(ctx, 'rowBoundaryReads');
    const ultimaFilaAuditoria = hojaAuditoria.getLastRow();
    const primeraFilaAuditoria = Math.max(2, ultimaFilaAuditoria + 1);
    ctxAsegurarFilasV18_(
      ctx,
      'Auditoria',
      primeraFilaAuditoria + eventos.length - 1
    );
    const filasAuditoria = eventos.map(evento =>
      columnasAuditoriaValidadas.map(columna => evento[columna] ?? '')
    );

    perfV18Fase_(
      'escritura',
      () => {
        tareaEscribirFilaContextoV18_(
          ctx,
          'Tareas',
          tareaFila.rowNumber,
          tareaActualizada
        );

        if (perfilCalculo.personaActualizada) {
          tareaEscribirFilaContextoV18_(
            ctx,
            'Personas',
            perfilCalculo.personaFila.rowNumber,
            perfilCalculo.personaActualizada
          );
        }

        if (perfilCalculo.movimientoActualizado) {
          tareaEscribirFilaContextoV18_(
            ctx,
            'Movimientos',
            perfilCalculo.movimientoFila.rowNumber,
            perfilCalculo.movimientoActualizado
          );
        }

        ctxEscribirRangoV18_(
          ctx,
          'Auditoria',
          primeraFilaAuditoria,
          1,
          filasAuditoria
        );
      },
      'writesMs'
    );

    const actualRaw = String(tareaActual.estado == null ? '' : tareaActual.estado);
    perfV18RegistrarTransicionTarea_({
      taskCode: tareaActual.codigo_catalogo,
      expectedState: estadoBaseConflicto,
      actualStateBefore: tareaActual.estado,
      requestedState: nuevoEstado,
      finalState: tareaActualizada.estado,
      requestSeq: entrada.diag_task_action_seq,
      normalizationDifference: actualRaw !== actualRaw.trim() ||
        (estadoEsperado && estadoEsperadoOriginal !== estadoEsperado),
      relatedTaskChanges: []
    });

    if (tareaActual.estado !== 'BLOQUEADA' && nuevoEstado === 'BLOQUEADA' && tareaActual.critica_preingreso === true) {
      if (!ctx._notificacionV19DespuesCommit) ctx._notificacionV19DespuesCommit = [];
      ctx._notificacionV19DespuesCommit.push({
        movimiento_id: movimiento.movimiento_id,
        tarea_id: tareaActual.tarea_id,
        tarea_codigo: tareaActual.codigo_catalogo || '',
        transicion_id: eventos[0].evento_id
      });
    }

    return {
      ok: true,
      delta: {
        tarea: tareaSerializarTarea_(tareaActualizada, perfilCalculo.zona),
        resumen: perfilCalculo.resumen,
        movimiento: {
          movimiento_id: movimiento.movimiento_id,
          estado: perfilCalculo.movimiento.estado,
          estado_etiqueta: tareaEtiquetaMovimiento_(perfilCalculo.movimiento.estado),
          cerrado_at: perfilCalculo.movimiento.cerrado_at instanceof Date
            ? Utilities.formatDate(
                perfilCalculo.movimiento.cerrado_at,
                perfilCalculo.zona,
                'yyyy-MM-dd HH:mm:ss'
              )
            : ''
        },
        persona: perfilCalculo.personaActualizada
          ? {
              persona_id: perfilCalculo.personaActualizada.persona_id,
              nombre_completo: perfilCalculo.personaActualizada.nombre_completo,
              correo_corporativo: perfilCalculo.personaActualizada.correo_corporativo || '',
              estado_laboral: perfilCalculo.personaActualizada.estado_laboral
            }
          : null
      }
    };
  } finally {
    lock.releaseLock();
  }
}


function tareaValidarCambioEstadoV18_(tarea, movimiento, perfil, nuevoEstado, motivo) {
  const motivoNoVacio = String(motivo == null ? '' : motivo).trim();
  if (movimiento.estado === 'CANCELACION_EN_PROCESO') {
    throw new Error('No se puede modificar un movimiento cancelado o en cancelación.');
  }

  if (movEstadoTerminalV18_(movimiento.estado)) {
    throw new Error('El movimiento ya está cerrado.');
  }

  if (tarea.estado === nuevoEstado) {
    throw new Error('La tarea ya se encuentra en ese estado.');
  }

  if (nuevoEstado === 'BLOQUEADA' && motivoNoVacio.length < 3) {
    throw new Error('Debés indicar el motivo del bloqueo.');
  }

  if (tarea.estado === 'BLOQUEADA' && nuevoEstado === 'EN_PROCESO' && motivoNoVacio.length < 3) {
    throw new Error('Debés justificar la reanudación de la tarea.');
  }

  if (nuevoEstado === 'NO_APLICA' && motivoNoVacio.length < 3) {
    throw new Error('Debés justificar por qué la tarea no aplica.');
  }

  if (
    tareaEsResuelta_(tarea.estado) &&
    !tareaEsResuelta_(nuevoEstado) &&
    motivoNoVacio.length < 3
  ) {
    throw new Error('Debés indicar el motivo de la reapertura.');
  }
}


function tareaValidarResponsableV18_(tarea, perfil) {
  if (
    !tareaEsAdminGlobal_(perfil) &&
    authNormalizarEmail_(tarea.responsable_email) !== perfil.email
  ) {
    throw new Error('La tarea está asignada a otro responsable.');
  }
}


function tareaValidarConflictoV18_(tareaActual, estadoInicial) {
  if (!tareaActual || tareaActual.estado !== estadoInicial) {
    throw new Error(
      'La tarea fue modificada por otro usuario. ' +
      'Actualizá la vista e intentá nuevamente.'
    );
  }
}


function tareaCalcularCambiosEstadoV18_(actual, nuevoEstado, motivo, observacionesNuevas, email, ahora) {
  const cambios = {
    estado: nuevoEstado,
    motivo_bloqueo: '',
    completado_at: '',
    completado_por: ''
  };

  let observaciones = actual.observaciones || '';
  if (observacionesNuevas) {
    observaciones = tareaAgregarNota_(observaciones, observacionesNuevas);
  }
  if (nuevoEstado === 'BLOQUEADA') cambios.motivo_bloqueo = motivo;
  if (tareaEsResuelta_(nuevoEstado)) {
    cambios.completado_at = ahora;
    cambios.completado_por = email;
  }
  if (nuevoEstado === 'NO_APLICA') {
    observaciones = tareaAgregarNota_(observaciones, 'NO APLICA: ' + motivo);
  }
  if (tareaEsResuelta_(actual.estado) && !tareaEsResuelta_(nuevoEstado)) {
    observaciones = tareaAgregarNota_(observaciones, 'REAPERTURA: ' + motivo);
  }
  if (actual.estado === 'BLOQUEADA' && nuevoEstado === 'EN_PROCESO') {
    observaciones = tareaAgregarNota_(observaciones, 'REANUDACIÓN: ' + motivo);
  }
  cambios.observaciones = observaciones;
  return cambios;
}


function tareaMovimientoContextoV18_(ctx, movimientoId) {
  const movimiento = ctxPorIndiceV18_(
    ctx,
    'Movimientos',
    'movimiento_id',
    movimientoId
  );
  if (!movimiento) throw new Error('Movimiento inexistente.');
  return movimiento;
}


function tareaLeerFilaContextoV18_(ctx, tabla, rowNumber) {
  const columnas = ctxColumnasV18_(ctx, tabla);
  const hoja = ctxHojaV18_(ctx, tabla);
  ctxContarV18_(ctx, 'rangeReads');
  const fila = hoja.getRange(rowNumber, 1, 1, columnas.length).getValues()[0];
  return dbFilaObjeto_(tabla, fila);
}


function tareaEscribirFilaContextoV18_(ctx, tabla, rowNumber, objeto) {
  ctxColumnasV18_(ctx, tabla);
  const fila = dbObjetoFila_(tabla, objeto);
  ctxEscribirRangoV18_(ctx, tabla, rowNumber, 1, [fila]);
}


function tareaPrepararRecalculoContextoV18_(ctx, movimiento, tareas, usuario, motivo, ahora) {
  const operacion = ctxPorIndiceV18_(
    ctx,
    'Operaciones',
    'operacion_id',
    movimiento.operacion_id
  );
  if (!operacion) throw new Error('No se encontró la operación.');
  const zona = operacion.zona_horaria || Session.getScriptTimeZone();
  const instante = ahora instanceof Date ? ahora : new Date(ahora == null ? Date.now() : ahora);
  const hoy = typeof calendarioV19HoyOperacion_ === 'function'
    ? calendarioV19HoyOperacion_(ctx, movimiento.operacion_id, instante)
    : Utilities.formatDate(instante, zona, 'yyyy-MM-dd');
  const fechaMovimiento = typeof calendarioV19FechaClave_ === 'function'
    ? calendarioV19FechaClave_(movimiento.fecha_efectiva, zona)
    : tareaFechaISOZona_(movimiento.fecha_efectiva, zona);
  const resumen = tareaResumenEstados_(tareas);
  const movimientoActualizado = { ...movimiento };
  let personaActualizada = null;
  let personaFila = null;
  const eventos = [];

  if (movimiento.tipo === 'ONBOARDING') {
    movimientoActualizado.estado = tareaCalcularEstadoOnboarding_(
      movimiento,
      tareas,
      zona,
      hoy,
      fechaMovimiento
    );

    if (String(movimiento.estado_incorporacion || 'PENDIENTE').toUpperCase() === 'CONFIRMADO' && fechaMovimiento && hoy >= fechaMovimiento) {
      const personaCoincidencias = ctxFilasPorIndiceV18_(
        ctx,
        'Personas',
        'persona_id',
        movimiento.persona_id
      );
      if (personaCoincidencias.length > 1) {
        throw new Error('Se encontraron identificadores duplicados en Personas');
      }
      personaFila = personaCoincidencias[0] || null;
      if (personaFila && personaFila.data.estado_laboral === 'PREINGRESO') {
        personaActualizada = {
          ...personaFila.data,
          estado_laboral: 'ACTIVO'
        };
        eventos.push(tareaCrearEventoAuditoriaV18_(
          usuario,
          'PERSONA',
          movimiento.persona_id,
          'ACTIVAR_PERSONA',
          { estado_laboral: personaFila.data.estado_laboral },
          { estado_laboral: 'ACTIVO' },
          'Fecha efectiva de ingreso alcanzada'
        ));
      }
    }
  } else if (movimiento.tipo === 'OFFBOARDING') {
    const flujoSalidaV19 = typeof salidaEfectivaV19EsMovimientoGestionado_ === 'function' &&
      salidaEfectivaV19EsMovimientoGestionado_(movimiento);
    if (!flujoSalidaV19 && fechaMovimiento && hoy >= fechaMovimiento) {
      const personaCoincidencias = ctxFilasPorIndiceV18_(
        ctx,
        'Personas',
        'persona_id',
        movimiento.persona_id
      );
      if (personaCoincidencias.length > 1) {
        throw new Error('Se encontraron identificadores duplicados en Personas');
      }
      personaFila = personaCoincidencias[0] || null;
      if (personaFila && personaFila.data.estado_laboral !== 'INACTIVO') {
        personaActualizada = {
          ...personaFila.data,
          estado_laboral: 'INACTIVO'
        };
        eventos.push(tareaCrearEventoAuditoriaV18_(
          usuario,
          'PERSONA',
          movimiento.persona_id,
          'DESACTIVAR_PERSONA',
          { estado_laboral: personaFila.data.estado_laboral },
          { estado_laboral: 'INACTIVO' },
          'Fecha efectiva de salida alcanzada'
        ));
      }
    }

    // Para V1.9, los recálculos de tareas no completan el offboarding. Una
    // futura acción administrativa explícita resolverá estado y cierre.
    if (flujoSalidaV19) {
      movimientoActualizado.estado = movimiento.estado;
    } else {
      movimientoActualizado.estado = 'EN_BAJA';
      if (movimiento.estado === 'CANCELACION_EN_PROCESO') {
        movimientoActualizado.estado = 'CANCELACION_EN_PROCESO';
      } else if (movimiento.estado === 'CANCELADO') {
        movimientoActualizado.estado = 'CANCELADO';
      } else if (
      resumen.obligatorias > 0 &&
      resumen.pendientes_obligatorias === 0 &&
      fechaMovimiento &&
      hoy >= fechaMovimiento
      ) {
        movimientoActualizado.estado = 'COMPLETADO';
      }
    }
  }

  const cambioMovimiento = movimientoActualizado.estado !== movimiento.estado;
  if (cambioMovimiento) {
    if (movimientoActualizado.estado === 'COMPLETADO') {
      movimientoActualizado.cerrado_at = new Date();
    } else if (movimiento.estado === 'COMPLETADO') {
      movimientoActualizado.cerrado_at = '';
    }
    const accion = movimiento.tipo === 'OFFBOARDING'
      ? 'CAMBIAR_ESTADO_OFFBOARDING'
      : 'CAMBIAR_ESTADO_MOVIMIENTO';
    eventos.push(tareaCrearEventoAuditoriaV18_(
      usuario,
      'MOVIMIENTO',
      movimiento.movimiento_id,
      accion,
      { estado: movimiento.estado },
      { estado: movimientoActualizado.estado },
      motivo || 'Recalculado automáticamente'
    ));
  }

  const movimientoCoincidencias = ctxFilasPorIndiceV18_(
    ctx,
    'Movimientos',
    'movimiento_id',
    movimiento.movimiento_id
  );

  return {
    zona,
    resumen,
    movimiento: movimientoActualizado,
    movimientoActualizado: cambioMovimiento ? movimientoActualizado : null,
    movimientoFila: movimientoCoincidencias[0] || null,
    personaActualizada,
    personaFila,
    eventos
  };
}


function tareaCrearEventoAuditoriaV18_(usuario, entidad, entidadId, accion, anterior, nuevo, motivo) {
  return {
    evento_id: dbNuevoId_(),
    fecha_hora: new Date(),
    usuario,
    entidad,
    entidad_id: entidadId,
    accion,
    valor_anterior: anterior === '' || anterior == null ? '' : JSON.stringify(anterior),
    valor_nuevo: nuevo === '' || nuevo == null ? '' : JSON.stringify(nuevo),
    motivo: tareaTexto_(motivo, 1000)
  };
}


function tareaCrearAuditoriaCambioEstadoV18_(usuario, tareaId, anterior, nuevoEstado, cambios, motivo) {
  const reanudacion = anterior.estado === 'BLOQUEADA' && nuevoEstado === 'EN_PROCESO';
  return tareaCrearEventoAuditoriaV18_(
    usuario,
    'TAREA',
    tareaId,
    'CAMBIAR_ESTADO_TAREA',
    {
      estado: anterior.estado,
      motivo_bloqueo: anterior.motivo_bloqueo || ''
    },
    reanudacion
      ? {
          estado: nuevoEstado,
          motivo_bloqueo: cambios.motivo_bloqueo,
          justificacion_reanudacion: motivo
        }
      : {
          estado: nuevoEstado,
          motivo_bloqueo: cambios.motivo_bloqueo
        },
    motivo
  );
}


/**
 * ============================================================
 * LISTAR TAREAS DE UN MOVIMIENTO
 * ============================================================
 */

function apiListarTareasMovimiento(
  movimientoId
) {

  const id =
    tareaTexto_(
      movimientoId,
      100
    );

  const movimiento =
    tareaMovimiento_(id);

  tareaExigirAccesoMovimiento_(
    movimiento
  );

  const zona =
    tareaZonaOperacion_(
      movimiento.operacion_id
    );

  const tareas =
    dbBuscar_(
      'Tareas',
      {
        movimiento_id: id
      }
    );

  const serializadas =
    tareas
      .map(
        t =>
          tareaSerializarTarea_(
            t,
            zona
          )
      )
      .sort(
        (a, b) => {

          const fechaA =
            a.fecha_limite || '';

          const fechaB =
            b.fecha_limite || '';

          if (
            fechaA !== fechaB
          ) {

            return fechaA.localeCompare(
              fechaB
            );

          }

          return a.descripcion
            .localeCompare(
              b.descripcion
            );

        }
      );

  return {

    ok: true,

    movimiento_id:
      id,

    codigo:
      movimiento.codigo,

    estado:
      movimiento.estado,

    estado_etiqueta:
      tareaEtiquetaMovimiento_(
        movimiento.estado
      ),

    resumen:
      tareaResumenEstados_(
        tareas
      ),

    tareas:
      serializadas

  };

}


/**
 * ============================================================
 * OBTENER RESUMEN DE MOVIMIENTO
 * ============================================================
 */

function apiResumenMovimiento(
  movimientoId
) {

  const id =
    tareaTexto_(
      movimientoId,
      100
    );

  const movimiento =
    tareaMovimiento_(id);

  tareaExigirAccesoMovimiento_(
    movimiento
  );

  const tareas =
    dbBuscar_(
      'Tareas',
      {
        movimiento_id:
          id
      }
    );

  const zona =
    tareaZonaOperacion_(
      movimiento.operacion_id
    );

  return {

    ok: true,

    movimiento_id:
      movimiento.movimiento_id,

    codigo:
      movimiento.codigo,

    tipo:
      movimiento.tipo,

    operacion_id:
      movimiento.operacion_id,

    persona_id:
      movimiento.persona_id,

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

    resumen:
      tareaResumenEstados_(
        tareas
      )

  };

}


/**
 * ============================================================
 * CAMBIAR ESTADO DE UNA TAREA
 * ============================================================
 *
 * entrada:
 *
 * {
 *   tarea_id: "...",
 *   estado: "COMPLETADA",
 *   motivo: "...",
 *   observaciones: "..."
 * }
 */

function apiCambiarEstadoTarea(
  entrada
) {

  return perfV18Ejecutar_(
    'apiCambiarEstadoTarea',
    () => apiCambiarEstadoTareaInternoV18_(entrada)
  );

}


function apiCambiarEstadoTareaInternoV18_(
  entrada
) {

  if (
    !entrada ||
    typeof entrada !== 'object' ||
    Array.isArray(entrada)
  ) {

    throw new Error(
      'Datos de tarea inválidos.'
    );

  }

  const tareaId =
    tareaTexto_(
      entrada.tarea_id,
      100
    );

  const nuevoEstado =
    tareaTexto_(
      entrada.estado,
      30
    );

  const motivo =
    tareaTexto_(
      entrada.motivo,
      1000
    );

  const observacionesNuevas =
    tareaTexto_(
      entrada.observaciones,
      1000
    );

  if (
    !TAREA_ESTADOS.includes(
      nuevoEstado
    )
  ) {

    throw new Error(
      'Estado de tarea inválido.'
    );

  }

  const localizado =
    tareaBuscarFilaUnica_(
      'Tareas',
      'tarea_id',
      tareaId
    );

  if (!localizado) {

    throw new Error(
      'Tarea inexistente.'
    );

  }

  const tarea =
    localizado.registro;

  const movimiento =
    tareaMovimiento_(
      tarea.movimiento_id
    );

  if (movimiento.estado === 'CANCELACION_EN_PROCESO') {
    throw new Error('No se pueden modificar tareas de preparación mientras la cancelación está en proceso.');
  }

  const perfil =
    tareaExigirAccesoMovimiento_(
      movimiento
    );

  const admin =
    tareaEsAdminGlobal_(
      perfil
    );

  /**
   * Solo la persona asignada o un administrador
   * global puede modificar la tarea.
   */
  if (
    !admin &&
    authNormalizarEmail_(
      tarea.responsable_email
    ) !==
      perfil.email
  ) {

    throw new Error(
      'La tarea está asignada a otro responsable.'
    );

  }

  if (
    movimiento.estado ===
      'CANCELADO'
  ) {

    throw new Error(
      'No se puede modificar un movimiento cancelado.'
    );

  }

  /**
   * Un movimiento ya cerrado solo puede
   * corregirse mediante administrador.
   */
  if (
    movimiento.estado ===
      'COMPLETADO' &&
    !admin
  ) {

    throw new Error(
      'El movimiento ya está cerrado.'
    );

  }

  const estadoAnterior =
    tarea.estado;

  if (
    estadoAnterior ===
    nuevoEstado
  ) {

    throw new Error(
      'La tarea ya se encuentra en ese estado.'
    );

  }

  /**
   * BLOQUEADA requiere explicación.
   */
  if (
    nuevoEstado ===
      'BLOQUEADA' &&
    motivo.length < 3
  ) {

    throw new Error(
      'Debés indicar el motivo del bloqueo.'
    );

  }

  /**
   * NO_APLICA siempre requiere justificación.
   */
  if (
    nuevoEstado ===
      'NO_APLICA' &&
    motivo.length < 3
  ) {

    throw new Error(
      'Debés justificar por qué la tarea no aplica.'
    );

  }

  /**
   * Reabrir una tarea resuelta requiere motivo.
   */
  if (
    tareaEsResuelta_(
      estadoAnterior
    ) &&
    !tareaEsResuelta_(
      nuevoEstado
    ) &&
    motivo.length < 3
  ) {

    throw new Error(
      'Debés indicar el motivo de la reapertura.'
    );

  }

  const lock =
    LockService.getScriptLock();

  const marcaLock = perfV18FaseInicio_('lockWait');
  let lockObtenido = false;
  try {
    lockObtenido = lock.tryLock(30000);
  } finally {
    perfV18FaseFin_(marcaLock, 'lockWaitMs');
  }

  if (!lockObtenido) {

    throw new Error(
      'El sistema está procesando otra operación.'
    );

  }

  try {

    /**
     * Releer bajo bloqueo.
     */
    const actualLocalizada =
      tareaBuscarFilaUnica_(
        'Tareas',
        'tarea_id',
        tareaId
      );

    if (!actualLocalizada) {

      throw new Error(
        'La tarea dejó de existir.'
      );

    }

    const actual =
      actualLocalizada.registro;

    const movimientoActual = tareaMovimiento_(actual.movimiento_id);
    if (movimientoActual.estado === 'CANCELACION_EN_PROCESO') {
      throw new Error('No se pueden modificar tareas de preparación mientras la cancelación está en proceso.');
    }

    if (
      actual.estado !==
      estadoAnterior
    ) {

      throw new Error(
        'La tarea fue modificada por otro usuario. ' +
        'Actualizá la vista e intentá nuevamente.'
      );

    }

    const ahora =
      new Date();

    const cambios = tareaCalcularCambiosEstadoV18_(
      actual,
      nuevoEstado,
      motivo,
      observacionesNuevas,
      perfil.email,
      ahora
    );

    const resultadoCambio =
      tareaActualizarSinLock_(
        'Tareas',
        'tarea_id',
        tareaId,
        cambios
      );

    tareaRegistrarAuditoriaSinLock_(

      perfil.email,

      'TAREA',

      tareaId,

      'CAMBIAR_ESTADO_TAREA',

      {
        estado:
          estadoAnterior,

        motivo_bloqueo:
          actual.motivo_bloqueo || ''
      },

      {
        estado:
          nuevoEstado,

        motivo_bloqueo:
          cambios.motivo_bloqueo
      },

      motivo

    );

    const movimientoActualizado =
      tareaRecalcularMovimientoSinLock_(

        actual.movimiento_id,

        perfil.email,

        'Cambio de estado de tarea ' +
          actual.codigo_catalogo

      );

    SpreadsheetApp.flush();

    const zona =
      tareaZonaOperacion_(
        movimiento.operacion_id
      );

    return {

      ok: true,

      tarea:
        tareaSerializarTarea_(
          resultadoCambio.actual,
          zona
        ),

      movimiento:
        movimientoActualizado

    };

  } finally {

    lock.releaseLock();

  }

}


/**
 * ============================================================
 * AGREGAR TAREA MANUAL
 * ============================================================
 *
 * RRHH, IT o Gerencia pueden crear tareas
 * dentro de movimientos autorizados.
 *
 * entrada:
 *
 * {
 *   movimiento_id: "...",
 *   descripcion: "...",
 *   categoria: "OTRAS",
 *   responsable_rol: "IT",
 *   responsable_email: "...",
 *   fecha_limite: "2026-10-10",
 *   obligatoria: true,
 *   critica_preingreso: false,
 *   sistema_id: "",
 *   observaciones: ""
 * }
 */

function apiAgregarTareaManual(
  entrada
) {

  if (
    !entrada ||
    typeof entrada !== 'object' ||
    Array.isArray(entrada)
  ) {

    throw new Error(
      'Datos de tarea manual inválidos.'
    );

  }

  const movimientoId =
    tareaTexto_(
      entrada.movimiento_id,
      100
    );

  const movimiento =
    tareaMovimiento_(
      movimientoId
    );

  const perfil =
    tareaExigirAccesoMovimiento_(
      movimiento
    );

  /**
   * La creación manual está permitida para
   * RRHH, IT, Gerencia y Admin autorizados.
   */
  const puedeCrear = [
    'RRHH',
    'IT',
    'GERENCIA',
    'ADMIN'
  ].some(
    rol =>
      authTienePermiso_(
        perfil,
        rol,
        movimiento.operacion_id
      )
  );

  if (!puedeCrear) {

    throw new Error(
      'No tenés autorización para agregar tareas.'
    );

  }

  if (movimiento.estado === 'CANCELACION_EN_PROCESO') {
    throw new Error('No se pueden agregar tareas de preparación mientras la cancelación está en proceso.');
  }

  if (
    movimiento.estado ===
      'COMPLETADO' ||
    movimiento.estado ===
      'CANCELADO'
  ) {

    throw new Error(
      'No se pueden agregar tareas a un movimiento cerrado.'
    );

  }

  const descripcion =
    tareaTexto_(
      entrada.descripcion,
      250
    );

  if (
    descripcion.length < 3
  ) {

    throw new Error(
      'La descripción de la tarea es obligatoria.'
    );

  }

  const categoria =
    tareaTexto_(
      entrada.categoria,
      50
    );

  if (
    !TAREA_CATEGORIAS_MANUALES.includes(
      categoria
    )
  ) {

    throw new Error(
      'Categoría de tarea inválida.'
    );

  }

  const responsableRol =
    tareaTexto_(
      entrada.responsable_rol,
      30
    );

  if (
    !TAREA_ROLES.includes(
      responsableRol
    )
  ) {

    throw new Error(
      'Rol responsable inválido.'
    );

  }

  const responsableEmail =
    movValidarResponsable_(

      entrada.responsable_email,

      responsableRol,

      movimiento.operacion_id

    );

  const fechaTexto =
    tareaTexto_(
      entrada.fecha_limite,
      10
    );

  const fechaLimite =
    movFecha_(
      fechaTexto
    );

  if (
    typeof entrada.obligatoria !==
    'boolean'
  ) {

    throw new Error(
      'Debés indicar si la tarea es obligatoria.'
    );

  }

  if (
    typeof entrada.critica_preingreso !==
    'boolean'
  ) {

    throw new Error(
      'Debés indicar si la tarea es crítica para el ingreso.'
    );

  }

  const sistemaId =
    tareaTexto_(
      entrada.sistema_id,
      50
    );

  if (sistemaId) {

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

  }

  const observaciones =
    tareaTexto_(
      entrada.observaciones,
      1000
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

    /**
     * Revalidar movimiento bajo bloqueo.
     */
    const movimientoActual =
      tareaMovimiento_(
        movimientoId
      );

    if (movimientoActual.estado === 'CANCELACION_EN_PROCESO') {
      throw new Error('No se pueden agregar tareas de preparación mientras la cancelación está en proceso.');
    }

    if (
      movimientoActual.estado ===
        'COMPLETADO' ||
      movimientoActual.estado ===
        'CANCELADO'
    ) {

      throw new Error(
        'El movimiento fue cerrado mientras se procesaba la solicitud.'
      );

    }

    const ahora =
      new Date();

    const tareaId =
      dbNuevoId_();

    const codigoManual =
      'MAN-' +
      tareaId
        .replace(/-/g, '')
        .substring(0, 8)
        .toUpperCase();

    const registro = {

      tarea_id:
        tareaId,

      movimiento_id:
        movimientoId,

      plantilla_id:
        '',

      origen:
        'MANUAL',

      codigo_catalogo:
        codigoManual,

      descripcion:
        descripcion,

      categoria:
        categoria,

      sistema_id:
        sistemaId,

      responsable_rol:
        responsableRol,

      responsable_email:
        responsableEmail,

      obligatoria:
        entrada.obligatoria,

      critica_preingreso:
        movimiento.tipo ===
          'ONBOARDING'
          ? entrada.critica_preingreso
          : false,

      fecha_limite:
        fechaLimite,

      estado:
        'PENDIENTE',

      motivo_bloqueo:
        '',

      observaciones:
        observaciones,

      creado_at:
        ahora,

      creado_por:
        perfil.email,

      completado_at:
        '',

      completado_por:
        ''

    };

    dbObjetoFila_(
      'Tareas',
      registro
    );

    movInsertarFilas_(
      'Tareas',
      [registro]
    );

    tareaRegistrarAuditoriaSinLock_(

      perfil.email,

      'TAREA',

      tareaId,

      'CREAR_TAREA_MANUAL',

      '',

      {
        movimiento_id:
          movimientoId,

        codigo_catalogo:
          codigoManual,

        descripcion:
          descripcion,

        responsable_rol:
          responsableRol,

        responsable_email:
          responsableEmail,

        obligatoria:
          entrada.obligatoria
      },

      'Tarea agregada manualmente'

    );

    const movimientoActualizado =
      tareaRecalcularMovimientoSinLock_(

        movimientoId,

        perfil.email,

        'Creación de tarea manual'

      );

    SpreadsheetApp.flush();

    const zona =
      tareaZonaOperacion_(
        movimiento.operacion_id
      );

    return {

      ok: true,

      tarea:
        tareaSerializarTarea_(
          registro,
          zona
        ),

      movimiento:
        movimientoActualizado

    };

  } finally {

    lock.releaseLock();

  }

}


/**
 * ============================================================
 * RECALCULAR MANUALMENTE UN MOVIMIENTO
 * ============================================================
 *
 * Función útil para diagnóstico y mantenimiento.
 */

function apiRecalcularMovimiento(
  movimientoId
) {

  const id =
    tareaTexto_(
      movimientoId,
      100
    );

  const movimiento =
    tareaMovimiento_(id);

  const perfil =
    tareaExigirAccesoMovimiento_(
      movimiento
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

    const resultado =
      tareaRecalcularMovimientoSinLock_(

        id,

        perfil.email,

        'Recalculo manual solicitado'

      );

    SpreadsheetApp.flush();

    return {

      ok: true,

      ...resultado

    };

  } finally {

    lock.releaseLock();

  }

}
