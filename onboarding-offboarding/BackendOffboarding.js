/**
 * ============================================================
 * ONBOARDING / OFFBOARDING
 * BackendOffboarding.gs
 * Versión: 1.6.0
 * ============================================================
 *
 * Motor de Offboarding.
 *
 * Funcionalidades:
 *
 * - Vista previa de una baja.
 * - Crear offboarding de empleado existente.
 * - Crear offboarding de empleado antiguo/no registrado.
 * - Incorporar accesos conocidos.
 * - Incorporar activos conocidos.
 * - Generar tareas según accesos y activos reales.
 * - Resolver responsabilidades por operación.
 * - Soportar responsable variable en México 1 / México 2.
 * - Registrar solicitud de baja externa.
 * - Confirmar revocación de accesos externos.
 * - Revocar accesos locales.
 * - Confirmar devolución de activos.
 * - Generar tarea IT posterior a devolución de equipo.
 * - Recalcular y cerrar el offboarding.
 * - Marcar persona INACTIVA al alcanzar su fecha de salida.
 * - Auditoría de todas las acciones.
 *
 * NO almacena contraseñas.
 * NO integra Jira, Workspace, Salesforce ni otros sistemas.
 *
 * DEPENDENCIAS:
 *
 * Instalador.gs
 * BackendDB.gs >= 1.2.1
 * BackendAuth.gs
 * BackendMovimientos.gs >= 1.3.1
 * BackendTareas.gs >= 1.4.0
 * BackendOnboarding.gs >= 1.5.0
 */

const OFF_VERSION = '1.6.0';


/**
 * ============================================================
 * CONSTANTES
 * ============================================================
 */

const OFF_ESTADOS_ACCESO_CONOCIDO = Object.freeze([
  'REPORTADO',
  'HABILITADO',
  'POR_VERIFICAR'
]);


const OFF_TIPOS_COMPUTADORA = Object.freeze([
  'LAPTOP',
  'ESCRITORIO',
  'COMPUTADORA'
]);


const OFF_ROLES_BAJA_VARIABLE = Object.freeze([
  'RRHH',
  'GERENCIA'
]);


/**
 * ============================================================
 * UTILIDADES
 * ============================================================
 */

function offTexto_(valor, max = 1000) {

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


function offEmailOpcional_(valor) {

  const texto =
    authNormalizarEmail_(
      String(
        valor == null ? '' : valor
      )
    );

  if (!texto) {
    return '';
  }

  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/
      .test(texto)
  ) {

    throw new Error(
      'Correo corporativo inválido.'
    );

  }

  return texto;
}


function offTipoActivo_(valor) {

  const tipo =
    offTexto_(
      valor,
      40
    ).toUpperCase();

  if (!tipo) {

    throw new Error(
      'El tipo de activo es obligatorio.'
    );

  }

  return tipo;
}


function offFechaHoyZona_(operacionId) {

  const zona =
    tareaZonaOperacion_(
      operacionId
    );

  return Utilities.formatDate(
    new Date(),
    zona,
    'yyyy-MM-dd'
  );
}


/**
 * ============================================================
 * MOVIMIENTO
 * ============================================================
 */

function offExigirOffboarding_(
  movimientoId
) {

  const movimiento =
    tareaMovimiento_(
      movimientoId
    );

  if (
    movimiento.tipo !==
    'OFFBOARDING'
  ) {

    throw new Error(
      'El movimiento indicado no es un offboarding.'
    );

  }

  return movimiento;
}


function offExigirAbierto_(
  movimiento
) {

  if (
    movEstadoTerminalV18_(movimiento.estado)
  ) {

    throw new Error(
      'El offboarding ya está cerrado.'
    );

  }
}


/**
 * ============================================================
 * SISTEMAS
 * ============================================================
 */

function offSistema_(sistemaId) {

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
      'Sistema inexistente o inactivo: ' +
      sistemaId
    );

  }

  return sistema;
}


function offEsSistemaExterno_(sistemaId) {

  return (
    offSistema_(
      sistemaId
    ).administracion ===
    'FRANQUICIANTE'
  );
}


function offEsSistemaLocal_(sistemaId) {

  return (
    offSistema_(
      sistemaId
    ).administracion ===
    'LOCAL'
  );
}


/**
 * ============================================================
 * ACTIVOS
 * ============================================================
 */

function offEsComputadora_(tipo) {

  return OFF_TIPOS_COMPUTADORA.includes(
    String(
      tipo || ''
    ).toUpperCase()
  );
}


function offEsTelefono_(tipo) {

  return (
    String(
      tipo || ''
    ).toUpperCase() ===
    'TELEFONO'
  );
}


function offEsActivoAdicional_(tipo) {

  return (
    !offEsComputadora_(tipo) &&
    !offEsTelefono_(tipo)
  );
}


/**
 * ============================================================
 * PREPARAR ENTRADA
 * ============================================================
 */

function offPreparar_(entrada, responsabilidadCtx) {

  if (
    !entrada ||
    typeof entrada !== 'object' ||
    Array.isArray(entrada)
  ) {

    throw new Error(
      'Datos de offboarding inválidos.'
    );

  }

  const operacionId =
    offTexto_(
      entrada.operacion_id,
      30
    );

  const operacion =
    dbPorId_(
      'Operaciones',
      'operacion_id',
      operacionId
    );

  if (
    !operacion ||
    operacion.activa !== true
  ) {

    throw new Error(
      'Operación inexistente o inactiva.'
    );

  }

  /**
   * El movimiento de baja lo registra RRHH.
   * ADMIN puede hacerlo durante administración/desarrollo.
   */
  const creador =
    authExigirAlguno_(
      ['RRHH', 'ADMIN'],
      operacionId
    );

  const departamentoId =
    offTexto_(
      entrada.departamento_id,
      40
    );

  const puestoId =
    offTexto_(
      entrada.puesto_id,
      40
    );

  movCatalogo_(
    'DEPARTAMENTO',
    departamentoId
  );

  const puesto =
    movCatalogo_(
      'PUESTO',
      puestoId
    );

  if (
    puesto.codigo_padre !==
    departamentoId
  ) {

    throw new Error(
      'El puesto no corresponde al departamento.'
    );

  }

  const perfil =
    departamentoId === 'TECNICOS'
      ? 'TECNICO'
      : 'NO_TECNICO';

  const fechaSalidaTexto =
    offTexto_(
      entrada.fecha_salida,
      10
    );

  const fechaSalida =
    movFecha_(
      fechaSalidaTexto
    );

  const rrhhEmail =
    movValidarResponsable_(
      entrada.rrhh_email,
      'RRHH',
      operacionId
    );

  const itEmail =
    movValidarResponsable_(
      entrada.it_email,
      'IT',
      operacionId
    );

  const jefaturaEmail =
    movValidarResponsable_(
      entrada.jefatura_email,
      'GERENCIA',
      operacionId
    );

  /**
   * ----------------------------------------------------------
   * PERSONA EXISTENTE O LEGACY
   * ----------------------------------------------------------
   */

  const personaId =
    entrada.persona_id
      ? offTexto_(
          entrada.persona_id,
          100
        )
      : '';

  let personaExistente =
    null;

  let nombreCompleto = '';

  let correoCorporativo = '';

  if (personaId) {

    personaExistente =
      dbPorId_(
        'Personas',
        'persona_id',
        personaId
      );

    if (!personaExistente) {

      throw new Error(
        'La persona indicada no existe.'
      );

    }

    if (
      personaExistente.estado_laboral ===
      'INACTIVO'
    ) {

      throw new Error(
        'La persona ya figura como inactiva.'
      );

    }

    nombreCompleto =
      personaExistente.nombre_completo;

    correoCorporativo =
      personaExistente.correo_corporativo || '';

    const abiertos =
      dbBuscar_(
        'Movimientos',
        {
          persona_id:
            personaId
        }
      ).filter(
        m =>
          !movEstadoTerminalV18_(m.estado)
      );

    if (abiertos.length) {

      throw new Error(
        'La persona ya tiene un movimiento abierto.'
      );

    }

  } else {

    nombreCompleto =
      offTexto_(
        entrada.nombre_completo,
        150
      );

    if (
      nombreCompleto.length < 3
    ) {

      throw new Error(
        'El nombre completo es obligatorio.'
      );

    }

    correoCorporativo =
      offEmailOpcional_(
        entrada.correo_corporativo
      );

  }

  /**
   * ----------------------------------------------------------
   * CONTEXTO ADICIONAL
   * ----------------------------------------------------------
   */

  const contextoEntrada =
    entrada.contexto || {};

  if (
    typeof contextoEntrada !== 'object' ||
    Array.isArray(contextoEntrada)
  ) {

    throw new Error(
      'Contexto de offboarding inválido.'
    );

  }

  const contexto = {

    extension_asignada:
      contextoEntrada.extension_asignada === true,

    tiene_datos_drive:
      contextoEntrada.tiene_datos_drive === true,

    informacion_a_transferir:
      contextoEntrada.informacion_a_transferir === true

  };

  /**
   * ----------------------------------------------------------
   * ACCESOS CONOCIDOS
   * ----------------------------------------------------------
   */

  const accesosEntrada =
    Array.isArray(
      entrada.accesos_conocidos
    )
      ? entrada.accesos_conocidos
      : [];

  const accesosConocidos =
    accesosEntrada.map(
      acceso => {

        if (
          !acceso ||
          typeof acceso !== 'object' ||
          Array.isArray(acceso)
        ) {

          throw new Error(
            'Acceso conocido inválido.'
          );

        }

        const sistemaId =
          offTexto_(
            acceso.sistema_id,
            50
          );

        offSistema_(
          sistemaId
        );

        const estado =
          offTexto_(
            acceso.estado ||
              'POR_VERIFICAR',
            30
          );

        if (
          !OFF_ESTADOS_ACCESO_CONOCIDO
            .includes(estado)
        ) {

          throw new Error(
            'Estado de acceso inválido: ' +
            estado
          );

        }

        const usuarioSistema =
          offTexto_(
            acceso.usuario_sistema,
            150
          );

        return {

          sistema_id:
            sistemaId,

          usuario_sistema:
            usuarioSistema,

          estado:
            estado

        };

      }
    );

  /**
   * No permitir duplicados en la entrada.
   */
  const sistemasEntrada =
    accesosConocidos.map(
      a =>
        a.sistema_id
    );

  if (
    new Set(
      sistemasEntrada
    ).size !==
    sistemasEntrada.length
  ) {

    throw new Error(
      'Existen sistemas duplicados en accesos_conocidos.'
    );

  }

  /**
   * ----------------------------------------------------------
   * ACTIVOS CONOCIDOS
   * ----------------------------------------------------------
   */

  const activosEntrada =
    Array.isArray(
      entrada.activos_conocidos
    )
      ? entrada.activos_conocidos
      : [];

  const activosConocidos =
    activosEntrada.map(
      activo => {

        if (
          !activo ||
          typeof activo !== 'object' ||
          Array.isArray(activo)
        ) {

          throw new Error(
            'Activo conocido inválido.'
          );

        }

        const tipoActivo =
          offTipoActivo_(
            activo.tipo_activo
          );

        const identificador =
          offTexto_(
            activo.identificador,
            100
          );

        if (
          identificador.length < 2
        ) {

          throw new Error(
            'El identificador del activo es obligatorio.'
          );

        }

        const descripcion =
          offTexto_(
            activo.descripcion,
            250
          );

        let fechaAsignacion = '';

        if (
          activo.fecha_asignacion
        ) {

          fechaAsignacion =
            movFecha_(
              offTexto_(
                activo.fecha_asignacion,
                10
              )
            );

        }

        return {

          tipo_activo:
            tipoActivo,

          identificador:
            identificador,

          descripcion:
            descripcion,

          fecha_asignacion:
            fechaAsignacion

        };

      }
    );

  const activosIds =
    activosConocidos.map(
      a =>
        a.identificador
    );

  if (
    new Set(
      activosIds
    ).size !==
    activosIds.length
  ) {

    throw new Error(
      'Existen identificadores de activo duplicados.'
    );

  }

  /**
   * ----------------------------------------------------------
   * RESPONSABLE VARIABLE DE BAJA EXTERNA
   * ----------------------------------------------------------
   */

  const flagResponsablesNuevo = !!responsabilidadCtx && procedimientosV19FlagActivo_(responsabilidadCtx);
  const reglasConfiguradas = flagResponsablesNuevo
    ? [procedimientosV19ResolverResponsableContexto_(responsabilidadCtx || ctxCrearV18_(), operacionId, 'SOLICITAR_BAJA_EXTERNA').regla]
    : dbBuscar_('ReglasResponsables', { operacion_id: operacionId, accion: 'SOLICITAR_BAJA_EXTERNA' })
      .filter(rule => !rule.alcance_tipo && !rule.alcance_id);
  const reglaBaja = reglasConfiguradas;

  if (
    reglaBaja.length !== 1
  ) {

    throw new Error(
      'No existe la regla de baja externa.'
    );

  }

  let responsableBajaRol = '';

  if (
    reglaBaja[0].seleccion_manual === true ||
    reglaBaja[0].rol_responsable === 'VARIABLE'
  ) {

    responsableBajaRol =
      offTexto_(
        entrada.responsable_baja_externa_rol,
        30
      );

    if (
      !OFF_ROLES_BAJA_VARIABLE.includes(
        responsableBajaRol
      )
    ) {

      throw new Error(
        'Debés seleccionar RRHH o GERENCIA ' +
        'como responsable de la baja externa.'
      );

    }

  } else {

    responsableBajaRol =
      reglaBaja[0].rol_responsable;

  }

  return {

    persona_id:
      personaId,

    persona_existente:
      personaExistente,

    nombre_completo:
      nombreCompleto,

    correo_corporativo:
      correoCorporativo,

    operacion_id:
      operacionId,

    pais:
      operacion.pais,

    departamento_id:
      departamentoId,

    puesto_id:
      puestoId,

    perfil:
      perfil,

    fecha_salida:
      fechaSalida,

    fecha_salida_iso:
      fechaSalidaTexto,

    rrhh_email:
      rrhhEmail,

    it_email:
      itEmail,

    jefatura_email:
      jefaturaEmail,

    responsable_baja_externa_rol:
      responsableBajaRol,

    contexto:
      contexto,

    accesos_conocidos:
      accesosConocidos,

    activos_conocidos:
      activosConocidos,

    observaciones:
      offTexto_(
        entrada.observaciones,
        1000
      ),

    creado_por:
      creador.email

  };
}


/**
 * ============================================================
 * CONTEXTO PARA GENERACIÓN DE TAREAS
 * ============================================================
 */

function offContextoGeneracion_(datos) {

  let accesos = [];

  let activos = [];

  /**
   * Datos ya existentes.
   */
  if (
    datos.persona_id
  ) {

    accesos =
      dbBuscar_(
        'Accesos',
        {
          persona_id:
            datos.persona_id
        }
      ).filter(
        a =>
          a.estado !== 'REVOCADO'
      );

    activos =
      dbBuscar_(
        'Activos',
        {
          persona_id:
            datos.persona_id
        }
      ).filter(
        a =>
          a.estado === 'ASIGNADO'
      );

  }

  /**
   * Incorporar / sustituir accesos conocidos
   * suministrados al registrar el offboarding.
   */
  const mapaAccesos =
    new Map();

  accesos.forEach(
    a =>
      mapaAccesos.set(
        a.sistema_id,
        {
          sistema_id:
            a.sistema_id,

          usuario_sistema:
            a.usuario_sistema || '',

          estado:
            a.estado
        }
      )
  );

  datos.accesos_conocidos
    .forEach(
      a =>
        mapaAccesos.set(
          a.sistema_id,
          a
        )
    );

  /**
   * Incorporar activos conocidos.
   */
  const mapaActivos =
    new Map();

  activos.forEach(
    a =>
      mapaActivos.set(
        a.identificador,
        {
          tipo_activo:
            a.tipo_activo,

          identificador:
            a.identificador,

          descripcion:
            a.descripcion || '',

          fecha_asignacion:
            a.fecha_asignacion || ''
        }
      )
  );

  datos.activos_conocidos
    .forEach(
      a =>
        mapaActivos.set(
          a.identificador,
          a
        )
    );

  return {

    accesos:
      [
        ...mapaAccesos.values()
      ],

    activos:
      [
        ...mapaActivos.values()
      ],

    extension_asignada:
      datos.contexto.extension_asignada,

    tiene_datos_drive:
      datos.contexto.tiene_datos_drive,

    informacion_a_transferir:
      datos.contexto.informacion_a_transferir

  };
}


/**
 * ============================================================
 * CONDICIONES DE PLANTILLAS
 * ============================================================
 */

function offAplicaCondicion_(
  condicion,
  contexto
) {

  const regla =
    condicion ||
    'SIEMPRE';

  if (
    regla === 'SIEMPRE'
  ) {
    return true;
  }

  const accesos =
    contexto.accesos;

  const activos =
    contexto.activos;

  if (
    regla === 'ACCESOS_EXTERNOS_CONOCIDOS'
  ) {

    return accesos.some(
      a =>
        offEsSistemaExterno_(
          a.sistema_id
        ) &&
        a.estado !== 'REVOCADO'
    );

  }

  if (
    regla === 'ACCESOS_REGISTRADOS'
  ) {

    return accesos.some(
      a =>
        a.estado !== 'REVOCADO'
    );

  }

  if (
    regla.startsWith(
      'ACCESO:'
    )
  ) {

    const sistemaId =
      regla.substring(
        'ACCESO:'.length
      );

    return accesos.some(
      a =>
        a.sistema_id ===
          sistemaId &&
        a.estado !==
          'REVOCADO'
    );

  }

  if (
    regla === 'EXTENSION_ASIGNADA'
  ) {

    return (
      contexto.extension_asignada ===
      true
    );

  }

  if (
    regla === 'TIENE_DATOS_DRIVE'
  ) {

    return (
      contexto.tiene_datos_drive ===
      true
    );

  }

  if (
    regla === 'INFORMACION_A_TRANSFERIR'
  ) {

    return (
      contexto.informacion_a_transferir ===
      true
    );

  }

  if (
    regla === 'EQUIPO_ASIGNADO'
  ) {

    return activos.some(
      a =>
        offEsComputadora_(
          a.tipo_activo
        )
    );

  }

  if (
    regla === 'ACTIVO:COMPUTADORA'
  ) {

    return activos.some(
      a =>
        offEsComputadora_(
          a.tipo_activo
        )
    );

  }

  if (
    regla === 'ACTIVO:TELEFONO'
  ) {

    return activos.some(
      a =>
        offEsTelefono_(
          a.tipo_activo
        )
    );

  }

  if (
    regla === 'ACTIVOS_ADICIONALES'
  ) {

    return activos.some(
      a =>
        offEsActivoAdicional_(
          a.tipo_activo
        )
    );

  }

  if (
    regla === 'ACTIVOS_PENDIENTES'
  ) {

    return (
      activos.length > 0
    );

  }

  /**
   * Solo aparece después de devolver físicamente
   * una computadora.
   */
  if (
    regla === 'EQUIPO_RECUPERADO'
  ) {

    return false;
  }

  return false;
}


/**
 * ============================================================
 * RESPONSABLE DE UNA TAREA
 * ============================================================
 */

function offResolverResponsable_(
  datos,
  reglaResponsable,
  responsabilidadCtx
) {

  let rol =
    reglaResponsable;

  if (
    ![
      'RRHH',
      'IT',
      'GERENCIA'
    ].includes(rol)
  ) {

    const ctx = responsabilidadCtx || (procedimientosV19FlagActivoLegacy_() ? ctxCrearV18_() : null);
    if (ctx && procedimientosV19FlagActivo_(ctx)) {
      const configurado = procedimientosV19ResolverResponsableContexto_(ctx, datos.operacion_id, reglaResponsable);
      if (configurado.seleccion_manual || configurado.rol === 'VARIABLE') {
        if (reglaResponsable === 'SOLICITAR_BAJA_EXTERNA' || reglaResponsable === 'CONFIRMAR_BAJA_EXTERNA') {
          rol = datos.responsable_baja_externa_rol;
        } else {
          throw new Error('La tarea requiere selección manual de responsable.');
        }
      } else {
        rol = configurado.rol;
      }
    } else {

    const reglas =
      dbBuscar_(
        'ReglasResponsables',
        {
          operacion_id:
            datos.operacion_id,

          accion:
            reglaResponsable
        }
      ).filter(rule => !rule.alcance_tipo && !rule.alcance_id);

    if (
      reglas.length !== 1
    ) {

      throw new Error(
        'No existe una regla de responsabilidad para: ' +
        reglaResponsable
      );

    }

    const regla =
      reglas[0];

    if (
      regla.seleccion_manual === true ||
      regla.rol_responsable ===
        'VARIABLE'
    ) {

      if (
        reglaResponsable ===
          'SOLICITAR_BAJA_EXTERNA' ||
        reglaResponsable ===
          'CONFIRMAR_BAJA_EXTERNA'
      ) {

        rol =
          datos
            .responsable_baja_externa_rol;

      } else {

        throw new Error(
          'La tarea requiere selección manual de responsable.'
        );

      }

    } else {

      rol =
        regla.rol_responsable;

    }

    }

  }

  const responsables = {

    RRHH:
      datos.rrhh_email,

    IT:
      datos.it_email,

    GERENCIA:
      datos.jefatura_email

  };

  if (
    !responsables[rol]
  ) {

    throw new Error(
      'No se pudo resolver el responsable del rol ' +
      rol +
      '.'
    );

  }

  return {

    rol:
      rol,

    email:
      responsables[rol]

  };
}


/**
 * ============================================================
 * GENERAR TAREAS
 * ============================================================
 */

function offGenerarTareas_(
  datos,
  contexto,
  responsabilidadCtx
) {

  const calendarioCtx = responsabilidadCtx || ctxCrearV18_();

  const plantillas =
    dbBuscar_(
      'Plantillas',
      {
        activa: true
      }
    ).filter(
      p =>
        p.tipo_movimiento ===
        'OFFBOARDING'
    );

  const coincide =
    (regla, valor) =>
      regla === 'TODOS' ||
      regla === valor;

  let aplicables =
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

        offAplicaCondicion_(
          p.condicion,
          contexto
        )

    );

  let procedimiento = null;
  if (procedimientosV19FlagActivo_(calendarioCtx)) {
    const procedimientoCtx = calendarioCtx;
    procedimiento = procedimientosV19EvaluarContexto_(
      procedimientoCtx,
      Object.assign({}, datos, { tipo: 'OFFBOARDING' }),
      plantillas,
      contexto
    );
    aplicables = procedimiento.plantillas;
  }

  const codigos =
    new Set();

  const tareas =
    aplicables.map(
      p => {

        if (
          codigos.has(
            p.codigo
          )
        ) {

          throw new Error(
            'Existe una tarea duplicada: ' +
            p.codigo
          );

        }

        codigos.add(
          p.codigo
        );

        const responsable =
          offResolverResponsable_(
            datos,
            p.regla_responsable,
            calendarioCtx
          );

        return {

          plantilla_id:
            p.plantilla_id,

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
            false,

          fecha_limite:
            movFechaLimite_(
              datos.fecha_salida,
              p.desfase_dias,
              calendarioCtx,
              datos.operacion_id
            ),

          dependencia_codigo:
            p.dependencia_codigo || ''

        };

      }
    );

  tareas.forEach(
    t => {

      if (
        t.dependencia_codigo &&
        !codigos.has(
          t.dependencia_codigo
        )
      ) {

        throw new Error(
          'Dependencia inexistente: ' +
          t.dependencia_codigo +
          ' para ' +
          t.codigo_catalogo
        );

      }

    }
  );

  if (procedimiento) {
    tareas.perfil_proceso_id = procedimiento.perfil_proceso_id;
    tareas.procedimiento_snapshot_json = JSON.stringify(procedimiento.snapshot);
  }
  return tareas;
}


/**
 * ============================================================
 * VISTA PREVIA
 * ============================================================
 */

function apiPrevisualizarOffboarding(
  entrada
) {

  const responsabilidadCtx = procedimientosV19FlagActivoLegacy_() ? ctxCrearV18_() : null;

  const datos =
    offPreparar_(
      entrada,
      responsabilidadCtx
    );

  const contexto =
    offContextoGeneracion_(
      datos
    );

  const tareas =
    offGenerarTareas_(
      datos,
      contexto,
      responsabilidadCtx
    );

  const hoy =
    offFechaHoyZona_(
      datos.operacion_id
    );

  return {

    ok: true,

    empleado:
      datos.nombre_completo,

    persona_existente:
      !!datos.persona_id,

    operacion:
      datos.operacion_id,

    fecha_salida:
      datos.fecha_salida_iso,

    aviso_tardio:
      hoy >
      datos.fecha_salida_iso,

    cantidad_tareas:
      tareas.length,

    accesos_detectados:
      contexto.accesos.length,

    activos_detectados:
      contexto.activos.length,

    tareas:
      tareas.map(
        t => ({

          codigo:
            t.codigo_catalogo,

          descripcion:
            t.descripcion,

          responsable_rol:
            t.responsable_rol,

          responsable_email:
            t.responsable_email,

          fecha_limite:
            movFechaISO_(
              t.fecha_limite
            )

        })
      )

  };
}


/**
 * ============================================================
 * CREAR OFFBOARDING
 * ============================================================
 */

function offAuditarCreacionMedidoV19_(
  usuario,
  entidad,
  entidadId,
  accion,
  anterior,
  nuevo,
  motivo
) {
  return perfV18Fase_(
    'offboarding.auditoria',
    () => tareaRegistrarAuditoriaSinLock_(
      usuario, entidad, entidadId, accion, anterior, nuevo, motivo
    ),
    'auditMs'
  );
}

function apiCrearOffboarding(
  entrada
) {

  const responsabilidadCtx = procedimientosV19FlagActivoLegacy_() ? ctxCrearV18_() : null;

  const datos =
    perfV18Fase_(
      'offboarding.validacion_autorizacion',
      () => offPreparar_(entrada, responsabilidadCtx),
      'authMs'
    );

  const contexto =
    perfV18Fase_(
      'offboarding.lectura_persona_recursos',
      () => offContextoGeneracion_(datos)
    );

  const tareas =
    perfV18Fase_(
      'offboarding.generacion_tareas',
      () => offGenerarTareas_(datos, contexto, responsabilidadCtx)
    );

  if (
    !tareas.length
  ) {

    throw new Error(
      'No se generaron tareas para el offboarding.'
    );

  }

  const lock =
    LockService.getScriptLock();

  const marcaEsperaLock =
    perfV18FaseInicio_('offboarding.espera_lock');

  if (
    !lock.tryLock(30000)
  ) {

    perfV18FaseFin_(marcaEsperaLock, 'lockWaitMs');

    throw new Error(
      'El sistema está procesando otra solicitud.'
    );

  }

  perfV18FaseFin_(marcaEsperaLock, 'lockWaitMs');

  const marcaCommit =
    perfV18FaseInicio_('offboarding.commit_y_auditoria');

  try {

    /**
     * Revalidar persona existente.
     */
    if (
      datos.persona_id
    ) {

      const personaActual =
        dbPorId_(
          'Personas',
          'persona_id',
          datos.persona_id
        );

      if (
        !personaActual ||
        personaActual.estado_laboral ===
          'INACTIVO'
      ) {

        throw new Error(
          'El estado de la persona cambió.'
        );

      }

      const abiertos =
        dbBuscar_(
          'Movimientos',
          {
            persona_id:
              datos.persona_id
          }
        ).filter(
          m =>
            !movEstadoTerminalV18_(m.estado)
        );

      if (
        abiertos.length
      ) {

        throw new Error(
          'La persona ya tiene un movimiento abierto.'
        );

      }

    }

    const ahora =
      new Date();

    const personaId =
      datos.persona_id ||
      dbNuevoId_();

    const movimientoId =
      dbNuevoId_();

    const codigo =
      movSiguienteCodigo_(
        'OFFBOARDING',
        ahora
      );

    const hoy =
      offFechaHoyZona_(
        datos.operacion_id
      );

    // El snapshot V1.9 identifica inequívocamente el flujo configurable. En
    // ese flujo fecha_efectiva es prevista; la ruta V1.8 conserva su semántica.
    const salidaYaEfectiva = salidaEfectivaV19TransicionLegacyPorFecha_({
      tipo: 'OFFBOARDING', perfil_proceso_id: tareas.perfil_proceso_id,
      procedimiento_snapshot_json: tareas.procedimiento_snapshot_json
    }, hoy, datos.fecha_salida_iso);

    const jefaturaCtx = ctxCrearV18_();
    const personaSnapshot = datos.persona_id
      ? ctxPorIndiceV18_(jefaturaCtx, 'Personas', 'persona_id', personaId)
      : { persona_id: personaId, nombre_completo: datos.nombre_completo, correo_corporativo: datos.correo_corporativo, estado_laboral: salidaYaEfectiva ? 'INACTIVO' : 'ACTIVO' };
    const jefaturaSnapshot = jefaturaV19CapturarSnapshotMovimiento_(jefaturaCtx, personaSnapshot, datos.operacion_id,
      datos.jefatura_email, ahora, datos.creado_por, !datos.persona_id);
    const jefaturaPersonaAuditId = !datos.persona_id && jefaturaSnapshot.jefe_inmediato_usuario_id_snapshot ? dbNuevoId_() : '';
    if (jefaturaPersonaAuditId) {
      personaSnapshot.jefatura_ultima_auditoria_id = jefaturaPersonaAuditId;
      personaSnapshot.jefatura_ultima_anterior_id = '';
      personaSnapshot.jefatura_ultima_motivo = 'Asignación inicial de jefatura verificada por RR. HH. al registrar el offboarding.';
    }

    /**
     * --------------------------------------------------------
     * PERSONA LEGACY
     * --------------------------------------------------------
     */

    if (
      !datos.persona_id
    ) {

      movInsertarFilas_(
        'Personas',
        [{

          persona_id:
            personaId,

          nombre_completo:
            datos.nombre_completo,

          correo_corporativo:
            datos.correo_corporativo,

          estado_laboral:
            salidaYaEfectiva
              ? 'INACTIVO'
              : 'ACTIVO',
          jefe_inmediato_usuario_id: personaSnapshot.jefe_inmediato_usuario_id || '',
          jefatura_actualizado_por: personaSnapshot.jefatura_actualizado_por || '',
          jefatura_actualizada_at: personaSnapshot.jefatura_actualizada_at || '',
          jefatura_ultima_auditoria_id: personaSnapshot.jefatura_ultima_auditoria_id || '',
          jefatura_ultima_anterior_id: personaSnapshot.jefatura_ultima_anterior_id || '',
          jefatura_ultima_motivo: personaSnapshot.jefatura_ultima_motivo || ''

        }]
      );

    } else if (
      salidaYaEfectiva &&
      datos.persona_existente
        .estado_laboral !==
        'INACTIVO'
    ) {

      tareaActualizarSinLock_(
        'Personas',
        'persona_id',
        personaId,
        {
          estado_laboral:
            'INACTIVO'
        }
      );

    }

    /**
     * --------------------------------------------------------
     * MOVIMIENTO
     * --------------------------------------------------------
     */

    const movimiento = {

      movimiento_id:
        movimientoId,

      codigo:
        codigo,

      persona_id:
        personaId,

      tipo:
        'OFFBOARDING',

      operacion_id:
        datos.operacion_id,

      departamento_id:
        datos.departamento_id,

      puesto_id:
        datos.puesto_id,

      perfil:
        datos.perfil,

      jefatura_email:
        datos.jefatura_email,

      rrhh_email:
        datos.rrhh_email,

      it_email:
        datos.it_email,

      fecha_efectiva:
        datos.fecha_salida,

      registrado_at:
        ahora,

      creado_por:
        datos.creado_por,

      estado:
        'EN_BAJA',

      ticket_referencia:
        '',

      cerrado_at:
        '',

      observaciones:
        datos.observaciones,

      perfil_proceso_id:
        tareas.perfil_proceso_id || '',

      procedimiento_snapshot_json:
        tareas.procedimiento_snapshot_json || '',

      ...jefaturaSnapshot

    };

    movInsertarFilas_(
      'Movimientos',
      [movimiento]
    );

    /**
     * --------------------------------------------------------
     * ACCESOS CONOCIDOS NUEVOS / EXISTENTES
     * --------------------------------------------------------
     */

    const accesosActuales =
      dbBuscar_(
        'Accesos',
        {
          persona_id:
            personaId
        }
      );

    const mapaActual =
      new Map(
        accesosActuales.map(
          a => [
            a.sistema_id,
            a
          ]
        )
      );

    contexto.accesos.forEach(
      acceso => {

        const existente =
          mapaActual.get(
            acceso.sistema_id
          );

        if (existente) {

          const cambios = {

            movimiento_baja_id:
              movimientoId

          };

          /**
           * Si fue suministrado explícitamente
           * al crear la baja, actualizar conocimiento.
           */
          const entradaExplicita =
            datos.accesos_conocidos
              .find(
                x =>
                  x.sistema_id ===
                  acceso.sistema_id
              );

          if (
            entradaExplicita
          ) {

            cambios.estado =
              entradaExplicita.estado;

            if (
              entradaExplicita
                .usuario_sistema
            ) {

              cambios.usuario_sistema =
                entradaExplicita
                  .usuario_sistema;

            }

          }

          tareaActualizarSinLock_(
            'Accesos',
            'acceso_id',
            existente.acceso_id,
            cambios
          );

        } else {

          const nuevoAcceso = {

            acceso_id:
              dbNuevoId_(),

            persona_id:
              personaId,

            sistema_id:
              acceso.sistema_id,

            usuario_sistema:
              acceso.usuario_sistema || '',

            estado:
              acceso.estado,

            movimiento_alta_id:
              '',

            fecha_alta:
              '',

            movimiento_baja_id:
              movimientoId,

            fecha_revocacion:
              '',

            confirmado_por:
              datos.creado_por

          };

          movInsertarFilas_(
            'Accesos',
            [nuevoAcceso]
          );

          offAuditarCreacionMedidoV19_(

            datos.creado_por,

            'ACCESO',

            nuevoAcceso.acceso_id,

            'REGISTRAR_ACCESO_LEGACY',

            '',

            {
              sistema_id:
                acceso.sistema_id,

              estado:
                acceso.estado
            },

            'Acceso conocido al registrar offboarding'

          );

        }

      }
    );

    /**
     * --------------------------------------------------------
     * ACTIVOS CONOCIDOS NUEVOS
     * --------------------------------------------------------
     */

    const activosActuales =
      dbBuscar_(
        'Activos',
        {
          persona_id:
            personaId
        }
      );

    const idsActivos =
      new Set(
        activosActuales.map(
          a =>
            a.identificador
        )
      );

    datos.activos_conocidos
      .forEach(
        activo => {

          if (
            idsActivos.has(
              activo.identificador
            )
          ) {
            return;
          }

          const nuevoActivo = {

            asignacion_id:
              dbNuevoId_(),

            persona_id:
              personaId,

            tipo_activo:
              activo.tipo_activo,

            identificador:
              activo.identificador,

            descripcion:
              activo.descripcion,

            fecha_asignacion:
              activo.fecha_asignacion,

            movimiento_alta_id:
              '',

            estado:
              'ASIGNADO',

            fecha_devolucion:
              '',

            devolucion_confirmada_por:
              ''

          };

          movInsertarFilas_(
            'Activos',
            [nuevoActivo]
          );

          offAuditarCreacionMedidoV19_(

            datos.creado_por,

            'ACTIVO',

            nuevoActivo.asignacion_id,

            'REGISTRAR_ACTIVO_LEGACY',

            '',

            {
              tipo_activo:
                nuevoActivo.tipo_activo,

              identificador:
                nuevoActivo.identificador
            },

            'Activo conocido al registrar offboarding'

          );

        }
      );

    /**
     * --------------------------------------------------------
     * TAREAS
     * --------------------------------------------------------
     */

    const registrosTareas =
      tareas.map(
        t => ({

          tarea_id:
            dbNuevoId_(),

          movimiento_id:
            movimientoId,

          plantilla_id:
            t.plantilla_id,

          origen:
            'PLANTILLA',

          codigo_catalogo:
            t.codigo_catalogo,

          descripcion:
            t.descripcion,

          categoria:
            t.categoria,

          sistema_id:
            t.sistema_id,

          responsable_rol:
            t.responsable_rol,

          responsable_email:
            t.responsable_email,

          obligatoria:
            t.obligatoria,

          critica_preingreso:
            false,

          fecha_limite:
            t.fecha_limite,

          estado:
            'PENDIENTE',

          motivo_bloqueo:
            '',

          observaciones:
            '',

          creado_at:
            ahora,

          creado_por:
            datos.creado_por,

          completado_at:
            '',

          completado_por:
            ''

        })
      );

    movInsertarFilas_(
      'Tareas',
      registrosTareas
    );

    /**
     * --------------------------------------------------------
     * AUDITORÍA
     * --------------------------------------------------------
     */

    offAuditarCreacionMedidoV19_(

      datos.creado_por,

      'MOVIMIENTO',

      movimientoId,

      'CREAR_OFFBOARDING',

      '',

      {
        codigo:
          codigo,

        persona_id:
          personaId,

        fecha_salida:
          datos.fecha_salida_iso,

        tareas_generadas:
          registrosTareas.length,

        jefe_inmediato_usuario_id_snapshot:
          jefaturaSnapshot.jefe_inmediato_usuario_id_snapshot,

        jefatura_verificacion_estado:
          jefaturaSnapshot.jefatura_verificacion_estado,

        persona_legacy:
          !datos.persona_id
      },

      'Registro inicial de offboarding'

    );

    if (!datos.persona_id && jefaturaSnapshot.jefe_inmediato_usuario_id_snapshot) {
      perfV18Fase_('offboarding.auditoria', () => jefaturaV19RecuperarAuditoriaPersona_(jefaturaCtx, personaSnapshot), 'auditMs');
    }

    /**
     * Aviso tardío.
     */
    if (
      hoy >
      datos.fecha_salida_iso
    ) {

      offAuditarCreacionMedidoV19_(

        datos.creado_por,

        'MOVIMIENTO',

        movimientoId,

        'AVISO_TARDIO_OFFBOARDING',

        '',

        {
          fecha_salida:
            datos.fecha_salida_iso,

          registrado:
            hoy
        },

        'El offboarding fue registrado después de la fecha efectiva'

      );

    }

    perfV18Fase_(
      'offboarding.flush',
      () => SpreadsheetApp.flush()
    );

    return {

      ok: true,

      movimiento_id:
        movimientoId,

      codigo:
        codigo,

      persona_id:
        personaId,

      tareas_generadas:
        registrosTareas.length,

      accesos_detectados:
        contexto.accesos.length,

      activos_detectados:
        contexto.activos.length,

      aviso_tardio:
        hoy >
        datos.fecha_salida_iso,

      estado:
        'EN_BAJA'

    };

  } finally {

    try {
      lock.releaseLock();
    } finally {
      perfV18FaseFin_(marcaCommit, 'commitMs');
    }

  }
}


/**
 * ============================================================
 * BUSCAR TAREA POR CÓDIGO
 * ============================================================
 */

function offTareaCodigo_(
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

  if (
    tareas.length > 1
  ) {

    throw new Error(
      'Existe más de una tarea ' +
      codigo +
      '.'
    );

  }

  return tareas.length
    ? tareas[0]
    : null;
}


/**
 * ============================================================
 * COMPLETAR TAREA SIN LOCK
 * ============================================================
 */

function offCompletarTareaSinLock_(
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
          new Date(),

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

    nota || 'Acción de offboarding'

  );

  return resultado.actual;
}


/**
 * ============================================================
 * ACCESOS EXTERNOS
 * ============================================================
 */

function offAccesosExternos_(
  personaId
) {

  return dbBuscar_(
    'Accesos',
    {
      persona_id:
        personaId
    }
  ).filter(
    a =>
      offEsSistemaExterno_(
        a.sistema_id
      )
  );
}


/**
 * ============================================================
 * SOLICITAR BAJA EXTERNA
 * ============================================================
 */

function apiRegistrarSolicitudBajaExterna(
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
    offTexto_(
      entrada.movimiento_id,
      100
    );

  const referencia =
    offTexto_(
      entrada.referencia,
      100
    );

  const movimiento =
    offExigirOffboarding_(
      movimientoId
    );

  offExigirAbierto_(
    movimiento
  );

  const tarea =
    offTareaCodigo_(
      movimientoId,
      'OFF-004'
    );

  if (!tarea) {

    throw new Error(
      'No existe tarea de baja externa.'
    );

  }

  const perfil =
    tareaExigirAccesoMovimiento_(
      movimiento
    );

  const admin =
    tareaEsAdminGlobal_(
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
      'No sos responsable de solicitar la baja externa.'
    );

  }

  const externos =
    offAccesosExternos_(
      movimiento.persona_id
    ).filter(
      a =>
        a.estado !== 'REVOCADO'
    );

  if (!externos.length) {

    throw new Error(
      'No existen accesos externos pendientes.'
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

    externos.forEach(
      acceso => {

        tareaActualizarSinLock_(
          'Accesos',
          'acceso_id',
          acceso.acceso_id,
          {

            estado:
              'BAJA_SOLICITADA',

            movimiento_baja_id:
              movimientoId,

            confirmado_por:
              perfil.email

          }
        );

        tareaRegistrarAuditoriaSinLock_(

          perfil.email,

          'ACCESO',

          acceso.acceso_id,

          'SOLICITAR_BAJA_ACCESO',

          {
            estado:
              acceso.estado
          },

          {
            estado:
              'BAJA_SOLICITADA'
          },

          'Solicitud de baja externa'

        );

      }
    );

    if (referencia) {

      tareaActualizarSinLock_(
        'Movimientos',
        'movimiento_id',
        movimientoId,
        {
          ticket_referencia:
            referencia
        }
      );

    }

    offCompletarTareaSinLock_(

      dbPorId_(
        'Tareas',
        'tarea_id',
        tarea.tarea_id
      ),

      perfil.email,

      referencia
        ? 'Solicitud registrada: ' +
          referencia
        : 'Solicitud de baja registrada'

    );

    const recalculo =
      offRecalcularMovimientoSinLock_(

        movimientoId,

        perfil.email,

        'Solicitud de baja externa registrada'

      );

    SpreadsheetApp.flush();

    return {

      ok: true,

      accesos_solicitados:
        externos.length,

      referencia:
        referencia,

      movimiento:
        recalculo

    };

  } finally {

    lock.releaseLock();

  }
}


/**
 * ============================================================
 * CONFIRMAR REVOCACIÓN EXTERNA INDIVIDUAL
 * ============================================================
 */

function apiConfirmarRevocacionExterna(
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
    offTexto_(
      entrada.movimiento_id,
      100
    );

  const sistemaId =
    offTexto_(
      entrada.sistema_id,
      50
    );

  const movimiento =
    offExigirOffboarding_(
      movimientoId
    );

  offExigirAbierto_(
    movimiento
  );

  if (
    !offEsSistemaExterno_(
      sistemaId
    )
  ) {

    throw new Error(
      'El sistema no es administrado externamente.'
    );

  }

  const tarea =
    offTareaCodigo_(
      movimientoId,
      'OFF-005'
    );

  if (!tarea) {

    throw new Error(
      'No existe tarea de confirmación de baja externa.'
    );

  }

  const perfil =
    tareaExigirAccesoMovimiento_(
      movimiento
    );

  const admin =
    tareaEsAdminGlobal_(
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
      'No sos responsable de confirmar la baja externa.'
    );

  }

  const accesos =
    dbBuscar_(
      'Accesos',
      {
        persona_id:
          movimiento.persona_id,

        sistema_id:
          sistemaId
      }
    );

  if (
    accesos.length !== 1
  ) {

    throw new Error(
      'No se encontró un acceso único para ese sistema.'
    );

  }

  const acceso =
    accesos[0];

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

    if (
      acceso.estado !==
      'REVOCADO'
    ) {

      tareaActualizarSinLock_(
        'Accesos',
        'acceso_id',
        acceso.acceso_id,
        {

          estado:
            'REVOCADO',

          movimiento_baja_id:
            movimientoId,

          fecha_revocacion:
            new Date(),

          confirmado_por:
            perfil.email

        }
      );

      tareaRegistrarAuditoriaSinLock_(

        perfil.email,

        'ACCESO',

        acceso.acceso_id,

        'CONFIRMAR_REVOCACION_EXTERNA',

        {
          estado:
            acceso.estado
        },

        {
          estado:
            'REVOCADO'
        },

        'Revocación externa confirmada'

      );

    }

    /**
     * Completar OFF-005 solo cuando no quede
     * ningún acceso externo sin revocar.
     */
    const pendientes =
      offAccesosExternos_(
        movimiento.persona_id
      ).filter(
        a =>
          a.estado !==
          'REVOCADO'
      );

    if (
      pendientes.length === 0
    ) {

      offCompletarTareaSinLock_(

        dbPorId_(
          'Tareas',
          'tarea_id',
          tarea.tarea_id
        ),

        perfil.email,

        'Todos los accesos externos fueron revocados'

      );

    }

    const recalculo =
      offRecalcularMovimientoSinLock_(

        movimientoId,

        perfil.email,

        'Confirmación de revocación externa'

      );

    SpreadsheetApp.flush();

    return {

      ok: true,

      sistema_id:
        sistemaId,

      externos_pendientes:
        pendientes.length,

      movimiento:
        recalculo

    };

  } finally {

    lock.releaseLock();

  }
}


/**
 * ============================================================
 * REVOCAR ACCESO LOCAL
 * ============================================================
 */

function apiRevocarAccesoLocal(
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
    offTexto_(
      entrada.movimiento_id,
      100
    );

  const sistemaId =
    offTexto_(
      entrada.sistema_id,
      50
    );

  const movimiento =
    offExigirOffboarding_(
      movimientoId
    );

  offExigirAbierto_(
    movimiento
  );

  if (
    !offEsSistemaLocal_(
      sistemaId
    )
  ) {

    throw new Error(
      'El acceso indicado no es local.'
    );

  }

  const perfil =
    authExigirAlguno_(
      ['IT', 'ADMIN'],
      movimiento.operacion_id
    );

  const accesos =
    dbBuscar_(
      'Accesos',
      {
        persona_id:
          movimiento.persona_id,

        sistema_id:
          sistemaId
      }
    );

  if (
    accesos.length !== 1
  ) {

    throw new Error(
      'No se encontró un acceso único para ese sistema.'
    );

  }

  const acceso =
    accesos[0];

  const mapaTareas = {

    DOMINIO:
      'OFF-011',

    REQUISICIONES:
      'OFF-012',

    DEMOS:
      'OFF-013',

    IVENTAS:
      'OFF-014'

  };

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

    if (
      acceso.estado !==
      'REVOCADO'
    ) {

      tareaActualizarSinLock_(
        'Accesos',
        'acceso_id',
        acceso.acceso_id,
        {

          estado:
            'REVOCADO',

          movimiento_baja_id:
            movimientoId,

          fecha_revocacion:
            new Date(),

          confirmado_por:
            perfil.email

        }
      );

      tareaRegistrarAuditoriaSinLock_(

        perfil.email,

        'ACCESO',

        acceso.acceso_id,

        'REVOCAR_ACCESO_LOCAL',

        {
          estado:
            acceso.estado
        },

        {
          estado:
            'REVOCADO'
        },

        'Revocación local confirmada'

      );

    }

    const codigoTarea =
      mapaTareas[
        sistemaId
      ];

    if (codigoTarea) {

      const tarea =
        offTareaCodigo_(
          movimientoId,
          codigoTarea
        );

      if (tarea) {

        offCompletarTareaSinLock_(

          dbPorId_(
            'Tareas',
            'tarea_id',
            tarea.tarea_id
          ),

          perfil.email,

          'Acceso ' +
            sistemaId +
            ' revocado'

        );

      }

    }

    const recalculo =
      offRecalcularMovimientoSinLock_(

        movimientoId,

        perfil.email,

        'Revocación de acceso local ' +
          sistemaId

      );

    SpreadsheetApp.flush();

    return {

      ok: true,

      sistema_id:
        sistemaId,

      movimiento:
        recalculo

    };

  } finally {

    lock.releaseLock();

  }
}


/**
 * ============================================================
 * GENERAR UNA TAREA ESPECÍFICA SI NO EXISTE
 * ============================================================
 */

function offGenerarTareaCodigoSinLock_(
  movimiento,
  codigo,
  usuario
) {

  const existente =
    offTareaCodigo_(
      movimiento.movimiento_id,
      codigo
    );

  if (existente) {

    return existente;
  }

  const plantilla =
    dbBuscar_(
      'Plantillas',
      {
        codigo:
          codigo,

        activa:
          true
      }
    );

  if (
    plantilla.length !== 1
  ) {

    throw new Error(
      'No se encontró una plantilla única para ' +
      codigo
    );

  }

  const operacion =
    dbPorId_(
      'Operaciones',
      'operacion_id',
      movimiento.operacion_id
    );

  const datos = {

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

    responsable_baja_externa_rol:
      ''

  };

  const responsable =
    offResolverResponsable_(
      datos,
      plantilla[0].regla_responsable
    );

  const registro = {

    tarea_id:
      dbNuevoId_(),

    movimiento_id:
      movimiento.movimiento_id,

    plantilla_id:
      plantilla[0].plantilla_id,

    origen:
      'PLANTILLA',

    codigo_catalogo:
      plantilla[0].codigo,

    descripcion:
      plantilla[0].descripcion,

    categoria:
      plantilla[0].categoria,

    sistema_id:
      plantilla[0].sistema_id,

    responsable_rol:
      responsable.rol,

    responsable_email:
      responsable.email,

    obligatoria:
      plantilla[0].obligatoria === true,

    critica_preingreso:
      false,

    fecha_limite:
      movFechaLimite_(
        movimiento.fecha_efectiva,
        plantilla[0].desfase_dias,
        ctxCrearV18_(),
        movimiento.operacion_id
      ),

    estado:
      'PENDIENTE',

    motivo_bloqueo:
      '',

    observaciones:
      '',

    creado_at:
      new Date(),

    creado_por:
      usuario,

    completado_at:
      '',

    completado_por:
      ''

  };

  movInsertarFilas_(
    'Tareas',
    [registro]
  );

  tareaRegistrarAuditoriaSinLock_(

    usuario,

    'TAREA',

    registro.tarea_id,

    'GENERAR_TAREA_OFFBOARDING',

    '',

    {
      codigo:
        codigo
    },

    'Tarea generada por cambio de contexto del offboarding'

  );

  return registro;
}


/**
 * ============================================================
 * CONFIRMAR DEVOLUCIÓN DE ACTIVO
 * ============================================================
 */

function apiConfirmarDevolucionActivo(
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
    offTexto_(
      entrada.movimiento_id,
      100
    );

  const asignacionId =
    offTexto_(
      entrada.asignacion_id,
      100
    );

  const movimiento =
    offExigirOffboarding_(
      movimientoId
    );

  offExigirAbierto_(
    movimiento
  );

  const perfil =
    authExigirAlguno_(
      ['GERENCIA', 'ADMIN'],
      movimiento.operacion_id
    );

  const activo =
    dbPorId_(
      'Activos',
      'asignacion_id',
      asignacionId
    );

  if (
    !activo ||
    activo.persona_id !==
      movimiento.persona_id
  ) {

    throw new Error(
      'El activo no pertenece a esta persona.'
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

    if (
      activo.estado !==
      'DEVUELTO'
    ) {

      tareaActualizarSinLock_(
        'Activos',
        'asignacion_id',
        asignacionId,
        {

          estado:
            'DEVUELTO',

          fecha_devolucion:
            new Date(),

          devolucion_confirmada_por:
            perfil.email

        }
      );

      tareaRegistrarAuditoriaSinLock_(

        perfil.email,

        'ACTIVO',

        asignacionId,

        'CONFIRMAR_DEVOLUCION_ACTIVO',

        {
          estado:
            activo.estado
        },

        {
          estado:
            'DEVUELTO'
        },

        'Activo devuelto'

      );

    }

    let codigoCategoria = '';

    if (
      offEsComputadora_(
        activo.tipo_activo
      )
    ) {

      codigoCategoria =
        'OFF-030';

      /**
       * La devolución física genera el paso IT
       * para actualizar el estado técnico del equipo.
       */
      offGenerarTareaCodigoSinLock_(

        movimiento,

        'OFF-034',

        perfil.email

      );

    } else if (
      offEsTelefono_(
        activo.tipo_activo
      )
    ) {

      codigoCategoria =
        'OFF-031';

    } else {

      codigoCategoria =
        'OFF-032';

    }

    /**
     * Verificar si quedan activos pendientes
     * en la misma categoría.
     */

    const activosPersona =
      dbBuscar_(
        'Activos',
        {
          persona_id:
            movimiento.persona_id
        }
      );

    const pendientesCategoria =
      activosPersona.filter(
        a => {

          if (
            a.estado !== 'ASIGNADO'
          ) {
            return false;
          }

          if (
            codigoCategoria ===
            'OFF-030'
          ) {

            return offEsComputadora_(
              a.tipo_activo
            );
          }

          if (
            codigoCategoria ===
            'OFF-031'
          ) {

            return offEsTelefono_(
              a.tipo_activo
            );
          }

          return offEsActivoAdicional_(
            a.tipo_activo
          );

        }
      );

    if (
      pendientesCategoria.length ===
      0
    ) {

      const tarea =
        offTareaCodigo_(
          movimientoId,
          codigoCategoria
        );

      if (tarea) {

        offCompletarTareaSinLock_(

          dbPorId_(
            'Tareas',
            'tarea_id',
            tarea.tarea_id
          ),

          perfil.email,

          'Todos los activos de esta categoría fueron devueltos'

        );

      }

    }

    const recalculo =
      offRecalcularMovimientoSinLock_(

        movimientoId,

        perfil.email,

        'Devolución de activo'

      );

    SpreadsheetApp.flush();

    return {

      ok: true,

      activo_id:
        asignacionId,

      tarea_categoria:
        codigoCategoria,

      movimiento:
        recalculo

    };

  } finally {

    lock.releaseLock();

  }
}


/**
 * ============================================================
 * RECALCULAR OFFBOARDING
 * ============================================================
 */

function offRecalcularMovimientoSinLock_(
  movimientoId,
  usuario,
  motivo
) {

  const movimiento =
    offExigirOffboarding_(
      movimientoId
    );

  // Los movimientos con snapshot declarativo V1.9 requieren confirmación
  // explícita; el recálculo legacy conserva intactas las filas sin marcador.
  if (salidaEfectivaV19EsMovimientoGestionado_(movimiento)) {
    const tareasV19 = dbBuscar_('Tareas', { movimiento_id: movimientoId });
    return {
      movimiento_id: movimientoId,
      estado: movimiento.estado,
      estado_etiqueta: tareaEtiquetaMovimiento_(movimiento.estado),
      resumen: tareaResumenEstados_(tareasV19)
    };
  }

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

  const fechaSalida =
    tareaFechaISOZona_(
      movimiento.fecha_efectiva,
      zona
    );

  /**
   * La condición laboral depende de la fecha,
   * no de que IT haya terminado todas sus tareas.
   */
  if (
    fechaSalida &&
    hoy >= fechaSalida
  ) {

    const persona =
      dbPorId_(
        'Personas',
        'persona_id',
        movimiento.persona_id
      );

    if (
      persona &&
      persona.estado_laboral !==
        'INACTIVO'
    ) {

      tareaActualizarSinLock_(
        'Personas',
        'persona_id',
        movimiento.persona_id,
        {
          estado_laboral:
            'INACTIVO'
        }
      );

      tareaRegistrarAuditoriaSinLock_(

        usuario,

        'PERSONA',

        movimiento.persona_id,

        'DESACTIVAR_PERSONA',

        {
          estado_laboral:
            persona.estado_laboral
        },

        {
          estado_laboral:
            'INACTIVO'
        },

        'Fecha efectiva de salida alcanzada'

      );

    }

  }

  let nuevoEstado =
    'EN_BAJA';

  if (
    movimiento.estado ===
    'CANCELADO'
  ) {

    nuevoEstado =
      'CANCELADO';

  } else if (
    resumen.obligatorias > 0 &&
    resumen.pendientes_obligatorias === 0 &&
    fechaSalida &&
    hoy >= fechaSalida
  ) {

    nuevoEstado =
      'COMPLETADO';

  }

  if (
    nuevoEstado !==
    movimiento.estado
  ) {

    const cambios = {

      estado:
        nuevoEstado

    };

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

      cambios.cerrado_at =
        '';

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

      'CAMBIAR_ESTADO_OFFBOARDING',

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
 * ============================================================
 * RECALCULAR OFFBOARDING - API
 * ============================================================
 */

function apiRecalcularOffboarding(
  movimientoId
) {

  const id =
    offTexto_(
      movimientoId,
      100
    );

  const movimiento =
    offExigirOffboarding_(
      id
    );

  const perfil =
    tareaExigirAccesoMovimiento_(
      movimiento
    );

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

    const resultado =
      perfV18Fase_(
        'recalculoOffboarding',
        () => offRecalcularMovimientoSinLock_(

          id,

          perfil.email,

          'Recalculo manual del offboarding'

        ),
        'recalcMs'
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


/**
 * ============================================================
 * WRAPPER PARA CAMBIAR ESTADO DE TAREA DE OFFBOARDING
 * ============================================================
 *
 * Reutiliza todo el motor V1.4 y posteriormente
 * aplica el cierre específico de offboarding.
 */

function apiCambiarEstadoTareaOffboarding(
  entrada
) {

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
    offExigirOffboarding_(
      tarea.movimiento_id
    );

  const cambio =
    apiCambiarEstadoTarea(
      entrada
    );

  const recalculo =
    apiRecalcularOffboarding(
      movimiento.movimiento_id
    );

  return {

    ok: true,

    tarea:
      cambio.tarea,

    movimiento:
      recalculo

  };
}


/**
 * ============================================================
 * WRAPPER PARA TAREA MANUAL DE OFFBOARDING
 * ============================================================
 */

function apiAgregarTareaManualOffboarding(
  entrada
) {

  const movimiento =
    offExigirOffboarding_(
      entrada.movimiento_id
    );

  const resultado =
    apiAgregarTareaManual(
      entrada
    );

  const recalculo =
    apiRecalcularOffboarding(
      movimiento.movimiento_id
    );

  return {

    ok: true,

    tarea:
      resultado.tarea,

    movimiento:
      recalculo

  };
}


/**
 * ============================================================
 * DETALLE DEL OFFBOARDING
 * ============================================================
 */

function apiDetalleOffboarding(
  movimientoId
) {

  return perfV18Fase_(
    'reconstruccionDetalle',
    () => apiDetalleOffboardingInternoPerfV18_(movimientoId),
    'detailMs'
  );

}


function apiDetalleOffboardingInternoPerfV18_(
  movimientoId
) {

  const id =
    offTexto_(
      movimientoId,
      100
    );

  const movimiento =
    offExigirOffboarding_(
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

  return webDetalleRespuestaDesdeDatosV18_(
    movimiento,
    persona,
    zona,
    tareas,
    accesos,
    activos,
    'OFFBOARDING'
  );
}
