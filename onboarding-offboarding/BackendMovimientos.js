/**
 * ============================================================
 * ONBOARDING / OFFBOARDING
 * BackendMovimientos.gs
 * Versión: 1.3.1
 * ============================================================
 *
 * Funcionalidades:
 * - Validación de nuevos ingresos.
 * - Vista previa de tareas.
 * - Resolución de responsables.
 * - Registro de personas.
 * - Creación de onboarding.
 * - Correlativos automáticos.
 * - Registro inicial de auditoría.
 *
 * No envía correos.
 * No almacena credenciales.
 * No realiza acciones en sistemas externos.
 *
 * DEPENDENCIAS:
 * Instalador.gs
 * BackendDB.gs
 * BackendAuth.gs
 *
 * CAMBIO 1.3.1:
 * - Las inserciones múltiples utilizan dbSiguienteFila_()
 *   en lugar de getLastRow().
 *
 * Esto evita que validaciones o checkboxes en filas vacías
 * provoquen escrituras en la fila 1001.
 */

const MOV_VERSION = '1.3.1';

// Únicos estados terminales reconocidos por el modelo de movimientos.
const MOV_ESTADOS_TERMINALES_V18_ = Object.freeze(['COMPLETADO', 'CANCELADO']);

function movEstadoTerminalV18_(estado) {
  return MOV_ESTADOS_TERMINALES_V18_.includes(String(estado || '').toUpperCase());
}


/**
 * ============================================================
 * UTILIDADES
 * ============================================================
 */

function movTexto_(
  valor,
  max = 200
) {

  const texto =
    String(
      valor == null
        ? ''
        : valor
    ).trim();

  if (
    texto.length > max
  ) {

    throw new Error(
      'Se excedió la longitud permitida.'
    );

  }

  return texto;

}


function movEmail_(valor) {

  const email =
    authNormalizarEmail_(
      valor
    );

  if (
    !email ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/
      .test(email)
  ) {

    throw new Error(
      'Dirección de correo inválida.'
    );

  }

  return email;

}


/**
 * Fecha de calendario YYYY-MM-DD.
 */
function movFecha_(texto) {

  if (
    typeof texto !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/
      .test(texto)
  ) {

    throw new Error(
      'La fecha debe utilizar el formato YYYY-MM-DD.'
    );

  }

  const [y, m, d] =
    texto
      .split('-')
      .map(Number);

  const fecha =
    new Date(
      Date.UTC(
        y,
        m - 1,
        d,
        12,
        0,
        0
      )
    );

  if (
    fecha.getUTCFullYear() !== y ||
    fecha.getUTCMonth() !== m - 1 ||
    fecha.getUTCDate() !== d
  ) {

    throw new Error(
      'Fecha de ingreso inválida.'
    );

  }

  return fecha;

}


function movFechaLimite_(
  fecha,
  desfase,
  ctx,
  operacionId
) {
  return tareaCalcularFechaLimiteV19_(ctx || ctxCrearV18_(), operacionId, fecha, desfase);

}


function movFechaISO_(fecha) {

  return Utilities.formatDate(
    fecha,
    'UTC',
    'yyyy-MM-dd'
  );

}


/**
 * ============================================================
 * CATÁLOGOS Y RESPONSABLES
 * ============================================================
 */

function movCatalogo_(
  tipo,
  codigo,
  ctx
) {

  const resultados = ctx
    ? ctxFilasPorIndiceV18_(ctx, 'Catalogos', 'tipo', tipo)
        .map(registro => registro.data)
        .filter(registro => registro.codigo === codigo && registro.activo === true)
    : dbBuscar_(
        'Catalogos',
        { tipo: tipo, codigo: codigo, activo: true }
      );

  if (
    resultados.length !== 1
  ) {

    throw new Error(
      'Catálogo inválido o inactivo: ' +
      codigo
    );

  }

  return resultados[0];

}


function movValidarResponsable_(
  email,
  rol,
  operacionId,
  ctx
) {

  const correo =
    movEmail_(email);

  const usuario = ctx
    ? ctxPorIndiceV18_(ctx, 'Usuarios', 'email', correo)
    : dbPorId_('Usuarios', 'email', correo);

  if (
    !usuario ||
    usuario.activo !== true
  ) {

    throw new Error(
      'El responsable ' +
      correo +
      ' no es un usuario activo.'
    );

  }

  const permisos = ctx
    ? ctxFilasPorIndiceV18_(ctx, 'Permisos', 'email', correo)
        .map(registro => registro.data)
        .filter(permiso => permiso.rol === rol)
    : dbBuscar_('Permisos', { email: correo, rol: rol });

  const autorizado =
    permisos.some(
      p =>
        p.operacion_id === '*' ||
        p.operacion_id === operacionId
    );

  if (!autorizado) {

    throw new Error(
      'El usuario ' +
      correo +
      ' no tiene el rol ' +
      rol +
      ' en esta operación.'
    );

  }

  return correo;

}


function movExigirCreadorContextoV18_(perfil, operacionId, ctx) {
  const autorizado = ['RRHH', 'ADMIN'].some(rol =>
    authTienePermisoContextoV18_(perfil, rol, operacionId, ctx)
  );
  if (!autorizado) {
    throw new Error('No tenés permisos suficientes para esta operación.');
  }
  return perfil;
}


/**
 * ============================================================
 * PREPARAR ONBOARDING
 * ============================================================
 *
 * Valida toda la entrada.
 *
 * No escribe información.
 */

function movPrepararOnboarding_(entrada, ctx, perfilContexto) {

  if (
    !entrada ||
    typeof entrada !== 'object' ||
    Array.isArray(entrada)
  ) {

    throw new Error(
      'Datos de onboarding inválidos.'
    );

  }

  const operacionId =
    movTexto_(
      entrada.operacion_id,
      30
    );

  const operacion = ctx
    ? ctxPorIndiceV18_(ctx, 'Operaciones', 'operacion_id', operacionId)
    : dbPorId_('Operaciones', 'operacion_id', operacionId);

  if (
    !operacion ||
    operacion.activa !== true
  ) {

    throw new Error(
      'Operación inexistente o inactiva.'
    );

  }

  /**
   * Crear onboarding:
   *
   * RRHH autorizado
   * o ADMIN global/autorizado.
   */
  const creador = ctx
    ? movExigirCreadorContextoV18_(perfilContexto, operacionId, ctx)
    : authExigirAlguno_(['RRHH', 'ADMIN'], operacionId);

  const nombre =
    movTexto_(
      entrada.nombre_completo,
      150
    );

  if (
    nombre.length < 3
  ) {

    throw new Error(
      'El nombre completo es obligatorio.'
    );

  }

  const departamentoId =
    movTexto_(
      entrada.departamento_id,
      40
    );

  const puestoId =
    movTexto_(
      entrada.puesto_id,
      40
    );

  movCatalogo_(
    'DEPARTAMENTO',
    departamentoId,
    ctx
  );

  const puesto =
    movCatalogo_(
      'PUESTO',
      puestoId,
      ctx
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

  const fechaISO =
    movTexto_(
      entrada.fecha_ingreso,
      10
    );

  const fechaIngreso =
    movFecha_(fechaISO);

  const rrhhEmail =
    movValidarResponsable_(
      entrada.rrhh_email,
      'RRHH',
      operacionId,
      ctx
    );

  const itEmail =
    movValidarResponsable_(
      entrada.it_email,
      'IT',
      operacionId,
      ctx
    );

  const jefaturaEmail =
    movValidarResponsable_(
      entrada.jefatura_email,
      'GERENCIA',
      operacionId,
      ctx
    );

  const personaId =
    entrada.persona_id
      ? movTexto_(
          entrada.persona_id,
          100
        )
      : '';

  if (personaId) {

    const persona = ctx
      ? ctxPorIndiceV18_(ctx, 'Personas', 'persona_id', personaId)
      : dbPorId_('Personas', 'persona_id', personaId);

    if (!persona) {

      throw new Error(
        'La persona indicada no existe.'
      );

    }

    if (
      persona.estado_laboral ===
      'ACTIVO'
    ) {

      throw new Error(
        'La persona ya figura como empleada activa.'
      );

    }

    const abiertos = (ctx
      ? ctxFilasPorIndiceV18_(ctx, 'Movimientos', 'persona_id', personaId)
          .map(registro => registro.data)
      : dbBuscar_('Movimientos', { persona_id: personaId })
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

  const condiciones =
    entrada.condiciones || {};

  const condicionesPermitidas = [

    'EQUIPO_ASIGNADO',

    'RECURSO_ASIGNADO',

    'REQUIERE_DOMINIO',

    'REQUIERE_IMPRESORA',

    'REQUIERE_EXTENSION',

    'REQUIERE_IVENTAS'

  ];

  if (
    !condiciones ||
    typeof condiciones !== 'object' ||
    Array.isArray(condiciones)
  ) {

    throw new Error(
      'Condiciones inválidas.'
    );

  }

  const condicionesValidas = {};

  Object
    .keys(condiciones)
    .forEach(
      clave => {

        if (
          !condicionesPermitidas
            .includes(clave)
        ) {

          throw new Error(
            'Condición desconocida: ' +
            clave
          );

        }

        if (
          typeof condiciones[clave] !==
          'boolean'
        ) {

          throw new Error(
            'La condición debe ser TRUE o FALSE: ' +
            clave
          );

        }

        condicionesValidas[clave] =
          condiciones[clave];

      }
    );

  return {

    persona_id:
      personaId,

    nombre_completo:
      nombre,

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

    rrhh_email:
      rrhhEmail,

    it_email:
      itEmail,

    jefatura_email:
      jefaturaEmail,

    fecha_ingreso:
      fechaIngreso,

    fecha_ingreso_iso:
      fechaISO,

    condiciones:
      condicionesValidas,

    observaciones:
      movTexto_(
        entrada.observaciones,
        1000
      ),

    creado_por:
      creador.email

  };

}


/**
 * ============================================================
 * RESOLUCIÓN DE RESPONSABLES
 * ============================================================
 */

function movResolverResponsable_(
  datos,
  reglaResponsable,
  ctx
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

    if (ctx && procedimientosV19FlagActivo_(ctx)) {
      const configurado = procedimientosV19ResolverResponsableContexto_(ctx, datos.operacion_id, reglaResponsable);
      if (configurado.seleccion_manual || configurado.rol === 'VARIABLE') {
        throw new Error('La responsabilidad requiere selección manual.');
      }
      rol = configurado.rol;
    } else {

    const reglas = ctx
      ? ctxFilasPorIndiceV18_(ctx, 'ReglasResponsables', 'operacion_id', datos.operacion_id)
          .map(registro => registro.data)
          .filter(regla => !regla.alcance_tipo && !regla.alcance_id && regla.accion === reglaResponsable)
      : dbBuscar_('ReglasResponsables', {
          operacion_id: datos.operacion_id,
          accion: reglaResponsable
        }).filter(regla => !regla.alcance_tipo && !regla.alcance_id);

    if (
      reglas.length !== 1
    ) {

      throw new Error(
        'No existe una regla de responsable para: ' +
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

      throw new Error(
        'La responsabilidad requiere selección manual.'
      );

    }

    rol =
      regla.rol_responsable;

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
      'No se encontró responsable para el rol: ' +
      rol
    );

  }

  return {

    rol: rol,

    email:
      responsables[rol]

  };

}


/**
 * ============================================================
 * APLICABILIDAD DE PLANTILLAS
 * ============================================================
 */

function movAplicaPlantilla_(
  plantilla,
  datos
) {

  if (
    plantilla.activa !== true
  ) {
    return false;
  }

  if (
    plantilla.tipo_movimiento !==
    'ONBOARDING'
  ) {
    return false;
  }

  const coincide =
    (regla, valor) =>
      regla === 'TODOS' ||
      regla === valor;

  if (
    !coincide(
      plantilla.pais,
      datos.pais
    )
  ) {
    return false;
  }

  if (
    !coincide(
      plantilla.operacion_id,
      datos.operacion_id
    )
  ) {
    return false;
  }

  if (
    !coincide(
      plantilla.departamento_id,
      datos.departamento_id
    )
  ) {
    return false;
  }

  if (
    !coincide(
      plantilla.puesto_id,
      datos.puesto_id
    )
  ) {
    return false;
  }

  if (
    !coincide(
      plantilla.perfil,
      datos.perfil
    )
  ) {
    return false;
  }

  const condicion =
    plantilla.condicion ||
    'SIEMPRE';

  if (
    condicion === 'SIEMPRE'
  ) {
    return true;
  }

  return (
    datos.condiciones[
      condicion
    ] === true
  );

}


/**
 * ============================================================
 * GENERAR TAREAS
 * ============================================================
 *
 * Devuelve objetos en memoria.
 *
 * No escribe información.
 */

function movGenerarTareas_(datos, ctx) {

  const calendarioCtx = ctx || ctxCrearV18_();

  const plantillas = ctx
    ? ctxLeerTablaV18_(ctx, 'Plantillas').filter(p => p.activa === true)
    : dbBuscar_('Plantillas', { activa: true });

  let aplicables =
    plantillas.filter(
      p =>
        movAplicaPlantilla_(
          p,
          datos
        )
    );

  let procedimiento = null;
  if (procedimientosV19FlagActivo_(calendarioCtx)) {
    procedimiento = procedimientosV19EvaluarContexto_(
      calendarioCtx,
      Object.assign({}, datos, { tipo: 'ONBOARDING' }),
      plantillas,
      null
    );
    aplicables = procedimiento.plantillas;
  }

  const codigos =
    new Set();

  const tareas =
    aplicables.map(
      p => {

        if (
          codigos.has(p.codigo)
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
          movResolverResponsable_(
            datos,
            p.regla_responsable,
            calendarioCtx
          );

        const fechaLimite =
          movFechaLimite_(
            datos.fecha_ingreso,
            p.desfase_dias,
            calendarioCtx,
            datos.operacion_id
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
            p.critica_preingreso === true,

          fecha_limite:
            fechaLimite,

          dependencia_codigo:
            p.dependencia_codigo || ''

        };

      }
    );

  /**
   * Verificar dependencias.
   */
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
          ' en ' +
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
 * CORRELATIVOS
 * ============================================================
 *
 * Debe ejecutarse dentro del bloqueo de escritura
 * de apiCrearOnboarding().
 */

function movSiguienteCodigo_(
  tipo,
  fechaRegistro,
  ctx
) {

  const prefijo =
    tipo === 'ONBOARDING'
      ? 'ONB'
      : 'OFF';

  const anio =
    fechaRegistro
      .getFullYear();

  const inicio =
    prefijo +
    '-' +
    anio +
    '-';

  const movimientos = ctx
    ? ctxLeerTablaV18_(ctx, 'Movimientos')
    : dbLeer_('Movimientos');

  let mayor = 0;

  movimientos.forEach(
    m => {

      const codigo =
        String(
          m.codigo || ''
        );

      if (
        !codigo.startsWith(
          inicio
        )
      ) {
        return;
      }

      const numero =
        Number(
          codigo.substring(
            inicio.length
          )
        );

      if (
        Number.isInteger(numero) &&
        numero > mayor
      ) {

        mayor =
          numero;

      }

    }
  );

  return (
    inicio +
    String(
      mayor + 1
    ).padStart(
      4,
      '0'
    )
  );

}


/**
 * ============================================================
 * VISTA PREVIA
 * ============================================================
 *
 * NO escribe información.
 */

function apiPrevisualizarOnboarding(
  entrada
) {

  const datos =
    movPrepararOnboarding_(
      entrada
    );

  const tareas =
    movGenerarTareas_(
      datos
    );

  return {

    ok: true,

    empleado:
      datos.nombre_completo,

    operacion:
      datos.operacion_id,

    perfil:
      datos.perfil,

    fecha_ingreso:
      datos.fecha_ingreso_iso,

    cantidad_tareas:
      tareas.length,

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
            ),

          obligatoria:
            t.obligatoria,

          critica_preingreso:
            t.critica_preingreso

        })
      )

  };

}


/**
 * ============================================================
 * INSERCIÓN MÚLTIPLE
 * ============================================================
 *
 * Uso exclusivo bajo bloqueo de escritura.
 *
 * IMPORTANTE:
 * utiliza dbSiguienteFila_(), no getLastRow().
 */

function movInsertarFilas_(
  tabla,
  objetos
) {

  if (
    !objetos ||
    !objetos.length
  ) {
    return;
  }

  const sh =
    dbHoja_(tabla);

  const columnas =
    dbColumnas_(tabla);

  const filas =
    objetos.map(
      obj =>
        dbObjetoFila_(
          tabla,
          obj
        )
    );

  const inicio =
    dbSiguienteFila_(
      tabla
    );

  const ultimaNecesaria =
    inicio +
    filas.length -
    1;

  dbAsegurarFila_(
    sh,
    ultimaNecesaria
  );

  sh.getRange(
    inicio,
    1,
    filas.length,
    columnas.length
  ).setValues(
    filas
  );

}


/**
 * ============================================================
 * CREAR ONBOARDING
 * ============================================================
 *
 * Endpoint público controlado.
 */

function apiCrearOnboarding(
  entrada
) {

  const datos =
    movPrepararOnboarding_(
      entrada
    );

  const tareas =
    movGenerarTareas_(
      datos
    );

  if (
    !tareas.length
  ) {

    throw new Error(
      'No se encontraron plantillas aplicables.'
    );

  }

  const lock =
    LockService.getScriptLock();

  if (
    !lock.tryLock(30000)
  ) {

    throw new Error(
      'El sistema está procesando otra solicitud. ' +
      'Intentá nuevamente.'
    );

  }

  try {

    const ahora =
      new Date();

    const personaId =
      datos.persona_id ||
      dbNuevoId_();

    /**
     * Revalidación bajo bloqueo.
     */
    if (
      datos.persona_id
    ) {

      const persona =
        dbPorId_(
          'Personas',
          'persona_id',
          personaId
        );

      if (
        !persona ||
        persona.estado_laboral ===
          'ACTIVO'
      ) {

        throw new Error(
          'El estado de la persona ha cambiado.'
        );

      }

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

      if (
        abiertos.length
      ) {

        throw new Error(
          'La persona ya tiene un movimiento abierto.'
        );

      }

    }

    const movimientoId =
      dbNuevoId_();

    const codigo =
      movSiguienteCodigo_(
        'ONBOARDING',
        ahora
      );

    const personaNueva =
      !datos.persona_id;

    /**
     * Registro de persona.
     */
    const registroPersona = {

      persona_id:
        personaId,

      nombre_completo:
        datos.nombre_completo,

      correo_corporativo:
        '',

      estado_laboral:
        'PREINGRESO'

    };

    const jefaturaCtx = ctxCrearV18_();
    const personaParaSnapshot = personaNueva
      ? registroPersona
      : ctxPorIndiceV18_(jefaturaCtx, 'Personas', 'persona_id', personaId);
    if (!personaParaSnapshot) throw new Error('La persona indicada no existe.');
    const jefaturaSnapshot = jefaturaV19CapturarSnapshotMovimiento_(jefaturaCtx, personaParaSnapshot, datos.operacion_id,
      datos.jefatura_email, ahora, datos.creado_por, personaNueva);
    if (personaNueva) {
      registroPersona.jefe_inmediato_usuario_id = personaParaSnapshot.jefe_inmediato_usuario_id || '';
      registroPersona.jefatura_actualizado_por = personaParaSnapshot.jefatura_actualizado_por || '';
      registroPersona.jefatura_actualizada_at = personaParaSnapshot.jefatura_actualizada_at || '';
    }

    /**
     * Registro del movimiento.
     */
    const registroMovimiento = {

      movimiento_id:
        movimientoId,

      codigo:
        codigo,

      persona_id:
        personaId,

      tipo:
        'ONBOARDING',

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
        datos.fecha_ingreso,

      registrado_at:
        ahora,

      creado_por:
        datos.creado_por,

      estado:
        'NUEVO',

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

    /**
     * Tareas.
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
            t.critica_preingreso,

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

    /**
     * Auditoría inicial.
     */
    const auditoria = {

      evento_id:
        dbNuevoId_(),

      fecha_hora:
        ahora,

      usuario:
        datos.creado_por,

      entidad:
        'MOVIMIENTO',

      entidad_id:
        movimientoId,

      accion:
        'CREAR_ONBOARDING',

      valor_anterior:
        '',

      valor_nuevo:
        JSON.stringify({

          codigo:
            codigo,

          persona_id:
            personaId,

          operacion_id:
            datos.operacion_id,

          fecha_ingreso:
            datos.fecha_ingreso_iso,

          jefe_inmediato_usuario_id_snapshot:
            jefaturaSnapshot.jefe_inmediato_usuario_id_snapshot,

          jefatura_verificacion_estado:
            jefaturaSnapshot.jefatura_verificacion_estado,

          tareas_generadas:
            registrosTareas.length

        }),

      motivo:
        'Registro inicial de onboarding'

    };

    const auditorias = [auditoria];
    if (personaNueva && jefaturaSnapshot.jefe_inmediato_usuario_id_snapshot) {
      const assignmentAuditId = dbNuevoId_();
      registroPersona.jefatura_ultima_auditoria_id = assignmentAuditId;
      registroPersona.jefatura_ultima_anterior_id = '';
      registroPersona.jefatura_ultima_motivo = 'Asignación inicial de jefatura verificada por RR. HH. al registrar el onboarding.';
      auditorias.push({ evento_id: assignmentAuditId, fecha_hora: ahora, usuario: datos.creado_por, entidad: 'JEFATURA_PERSONA', entidad_id: personaId,
        accion: 'ASIGNAR_JEFE_INMEDIATO', valor_anterior: JSON.stringify({ usuario_id: '' }),
        valor_nuevo: JSON.stringify({ usuario_id: jefaturaSnapshot.jefe_inmediato_usuario_id_snapshot }), motivo: registroPersona.jefatura_ultima_motivo });
    }

    /**
     * Validar estructuras antes de escribir.
     */
    if (
      personaNueva
    ) {

      dbObjetoFila_(
        'Personas',
        registroPersona
      );

    }

    dbObjetoFila_(
      'Movimientos',
      registroMovimiento
    );

    registrosTareas.forEach(
      t =>
        dbObjetoFila_(
          'Tareas',
          t
        )
    );

    auditorias.forEach(row => dbObjetoFila_('Auditoria', row));

    /**
     * Escrituras.
     */
    if (
      personaNueva
    ) {

      movInsertarFilas_(
        'Personas',
        [
          registroPersona
        ]
      );

    }

    movInsertarFilas_(
      'Movimientos',
      [
        registroMovimiento
      ]
    );

    movInsertarFilas_(
      'Tareas',
      registrosTareas
    );

    movInsertarFilas_('Auditoria', auditorias);

    SpreadsheetApp.flush();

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

      estado:
        'NUEVO'

    };

  } finally {

    lock.releaseLock();

  }

}


/**
 * Creación Web contextual V1.8. El perfil viene de authPerfilContextoV18_;
 * las referencias y snapshots mutables se leen una vez dentro del lock.
 */
function apiCrearOnboardingContextoV18_(ctx, entrada, perfil) {
  const marcaLock = perfV18FaseInicio_('lockWait');
  const lock = LockService.getScriptLock();
  let lockHeld = false;
  let obtenido = false;
  try {
    try {
      obtenido = lock.tryLock(30000);
    } finally {
      perfV18FaseFin_(marcaLock, 'lockWaitMs');
    }
    if (!obtenido) {
      throw new Error('El sistema está procesando otra solicitud. Intentá nuevamente.');
    }
    lockHeld = true;

    // El correlativo y las comprobaciones de persona/movimientos usan datos frescos bajo lock.
    ctxLeerTablaV18_(ctx, 'Movimientos');
    const datos = movPrepararOnboarding_(entrada, ctx, perfil);
    const tareasBase = movGenerarTareas_(datos, ctx);
    if (!tareasBase.length) {
      throw new Error('No se encontraron plantillas aplicables.');
    }

    const ahora = new Date();
    const personaNueva = !datos.persona_id;
    const personaId = datos.persona_id || dbNuevoId_();
    const persona = personaNueva
      ? {
          persona_id: personaId,
          nombre_completo: datos.nombre_completo,
          correo_corporativo: '',
          estado_laboral: 'PREINGRESO'
        }
      : ctxPorIndiceV18_(ctx, 'Personas', 'persona_id', personaId);
    if (!persona) {
      throw new Error('La persona indicada no existe.');
    }
    const jefaturaSnapshot = jefaturaV19CapturarSnapshotMovimiento_(ctx, persona, datos.operacion_id, datos.jefatura_email, ahora, datos.creado_por, personaNueva);

    const movimientoId = dbNuevoId_();
    const codigo = movSiguienteCodigo_('ONBOARDING', ahora, ctx);
    const movimiento = {
      movimiento_id: movimientoId,
      codigo,
      persona_id: personaId,
      tipo: 'ONBOARDING',
      operacion_id: datos.operacion_id,
      departamento_id: datos.departamento_id,
      puesto_id: datos.puesto_id,
      perfil: datos.perfil,
      jefatura_email: datos.jefatura_email,
      rrhh_email: datos.rrhh_email,
      it_email: datos.it_email,
      fecha_efectiva: datos.fecha_ingreso,
      registrado_at: ahora,
      creado_por: datos.creado_por,
      estado: 'NUEVO',
      ticket_referencia: '',
      cerrado_at: '',
      observaciones: datos.observaciones,
      perfil_proceso_id: tareasBase.perfil_proceso_id || '',
      procedimiento_snapshot_json: tareasBase.procedimiento_snapshot_json || '',
      ...jefaturaSnapshot,
      estado_incorporacion: 'PENDIENTE',
      fecha_incorporacion_real: '',
      incorporacion_confirmada_por: '',
      incorporacion_confirmada_at: '',
      motivo_cancelacion: '',
      detalle_cancelacion: '',
      cancelacion_solicitada_por: '',
      cancelacion_solicitada_at: ''
    };
    const tareas = tareasBase.map(t => ({
      tarea_id: dbNuevoId_(),
      movimiento_id: movimientoId,
      plantilla_id: t.plantilla_id,
      origen: 'PLANTILLA',
      codigo_catalogo: t.codigo_catalogo,
      descripcion: t.descripcion,
      categoria: t.categoria,
      sistema_id: t.sistema_id,
      responsable_rol: t.responsable_rol,
      responsable_email: t.responsable_email,
      obligatoria: t.obligatoria,
      critica_preingreso: t.critica_preingreso,
      fecha_limite: t.fecha_limite,
      estado: 'PENDIENTE',
      motivo_bloqueo: '',
      observaciones: '',
      creado_at: ahora,
      creado_por: datos.creado_por,
      completado_at: '',
      completado_por: ''
    }));
    const auditoria = {
      evento_id: dbNuevoId_(),
      fecha_hora: ahora,
      usuario: datos.creado_por,
      entidad: 'MOVIMIENTO',
      entidad_id: movimientoId,
      accion: 'CREAR_ONBOARDING',
      valor_anterior: '',
      valor_nuevo: JSON.stringify({
        codigo,
        persona_id: personaId,
        operacion_id: datos.operacion_id,
        fecha_ingreso: datos.fecha_ingreso_iso,
        tareas_generadas: tareas.length,
        jefe_inmediato_usuario_id_snapshot: jefaturaSnapshot.jefe_inmediato_usuario_id_snapshot,
        jefatura_verificacion_estado: jefaturaSnapshot.jefatura_verificacion_estado
      }),
      motivo: 'Registro inicial de onboarding'
    };

    // Validar todas las filas completas, encabezados y límites antes del primer dato.
    const auditorias = [auditoria];
    if (personaNueva && jefaturaSnapshot.jefe_inmediato_usuario_id_snapshot) {
      const assignmentAuditId = dbNuevoId_();
      persona.jefatura_ultima_auditoria_id = assignmentAuditId;
      persona.jefatura_ultima_anterior_id = '';
      persona.jefatura_ultima_motivo = 'Asignación inicial de jefatura verificada por RR. HH. al registrar el onboarding.';
      auditorias.push({ evento_id: assignmentAuditId, fecha_hora: ahora, usuario: datos.creado_por, entidad: 'JEFATURA_PERSONA', entidad_id: personaId,
        accion: 'ASIGNAR_JEFE_INMEDIATO', valor_anterior: JSON.stringify({ usuario_id: '' }), valor_nuevo: JSON.stringify({ usuario_id: jefaturaSnapshot.jefe_inmediato_usuario_id_snapshot }),
        motivo: persona.jefatura_ultima_motivo });
    }
    const filas = { Personas: personaNueva ? [persona] : [], Movimientos: [movimiento], Tareas: tareas, Auditoria: auditorias };
    const limites = {};
    ['Personas', 'Movimientos', 'Tareas'].forEach(tabla => {
      if (filas[tabla].length) {
        ctxCabecerasV18_(ctx, tabla);
        filas[tabla].forEach(obj => dbObjetoFila_(tabla, obj));
        limites[tabla] = ctxLimitesFilasV18_(ctx, tabla);
      }
    });
    ctxCabecerasV18_(ctx, 'Auditoria');
    auditorias.forEach(dbObjetoFila_.bind(null, 'Auditoria'));
    const hojaAuditoria = ctxHojaV18_(ctx, 'Auditoria');
    const inicioAuditoria = Math.max(2, hojaAuditoria.getLastRow() + 1);
    const auditoriaFilas = auditorias.map(item => dbObjetoFila_('Auditoria', item));
    const operacion = ctxPorIndiceV18_(ctx, 'Operaciones', 'operacion_id', datos.operacion_id);
    if (!operacion) throw new Error('Operación inexistente o inactiva.');

    const salida = movConstruirDetalleYDashboardCreacionV18_(
      ctx, movimiento, persona, tareas, operacion, perfil, personaNueva
    );

    // Ampliar filas requeridas antes de escribir datos en cualquier tabla.
    if (filas.Personas.length) ctxAsegurarFilasV18_(ctx, 'Personas', limites.Personas.firstAvailableRow);
    ctxAsegurarFilasV18_(ctx, 'Movimientos', limites.Movimientos.firstAvailableRow);
    ctxAsegurarFilasV18_(ctx, 'Tareas', limites.Tareas.firstAvailableRow + tareas.length - 1);
    ctxAsegurarFilasV18_(ctx, 'Auditoria', inicioAuditoria + auditorias.length - 1);

    perfV18Fase_('escritura', () => {
      const medicion = PERF_DIAGNOSTICO_V18_ACTUAL_;
      if (personaNueva) {
        ctxEscribirRangoV18_(ctx, 'Personas', limites.Personas.firstAvailableRow, 1, [dbObjetoFila_('Personas', persona)]);
        if (medicion) medicion.personaInsertada = 1;
      }
      ctxEscribirRangoV18_(ctx, 'Movimientos', limites.Movimientos.firstAvailableRow, 1, [dbObjetoFila_('Movimientos', movimiento)]);
      if (medicion) medicion.movimientosInsertados = 1;
      ctxEscribirRangoV18_(ctx, 'Tareas', limites.Tareas.firstAvailableRow, 1, tareas.map(t => dbObjetoFila_('Tareas', t)));
      if (medicion) medicion.tareasInsertadas = tareas.length;
      ctxEscribirRangoV18_(ctx, 'Auditoria', inicioAuditoria, 1, auditoriaFilas);
      if (medicion) medicion.auditoriasInsertadas = auditorias.length;
    }, 'writesMs');

    const creado = {
      ok: true,
      movimiento_id: movimientoId,
      codigo,
      persona_id: personaId,
      tareas_generadas: tareas.length,
      estado: 'NUEVO'
    };
    return {
      ok: true,
      creado,
      detalle: salida.detalle,
      dashboard_patch: salida.dashboard_patch
    };
  } finally {
    if (lockHeld) lock.releaseLock();
  }
}


function movConstruirDetalleYDashboardCreacionV18_(ctx, movimiento, persona, tareas, operacion, perfil, personaNueva) {
  // Una persona recién creada no puede tener historiales previos de acceso/activos.
  // Si se reutiliza una persona, el detalle legacy sí incluye sus historiales.
  const accesos = personaNueva
    ? []
    : ctxLeerTablaV18_(ctx, 'Accesos').filter(a => a.persona_id === persona.persona_id);
  const activos = personaNueva
    ? []
    : ctxLeerTablaV18_(ctx, 'Activos').filter(a => a.persona_id === persona.persona_id);
  const zona = operacion.zona_horaria || Session.getScriptTimeZone();
  const detalle = webDetalleRespuestaDesdeDatosV18_(
    movimiento, persona, zona, tareas, accesos, activos, 'ONBOARDING'
  );
  const indices = movIndicesDashboardCreacionV18_(movimiento, persona, tareas, operacion);
  const dashboard = webDashboardV18_(perfil, indices, [{ operacion_id: operacion.operacion_id }]);
  return {
    detalle,
    dashboard_patch: {
      movimiento: dashboard.movimientos[0],
      mis_tareas: dashboard.mis_tareas,
      resumen_delta: {
        movimientos_abiertos: 1,
        mis_tareas_pendientes: dashboard.mis_tareas.length,
        bloqueadas: dashboard.resumen.bloqueadas,
        onboardings: 1,
        offboardings: 0
      }
    }
  };
}


function movIndicesDashboardCreacionV18_(movimiento, persona, tareas, operacion) {
  const wrap = data => [{ data }];
  return {
    movimientos: [movimiento],
    personas: [persona],
    tareas,
    operaciones: [operacion],
    personasPorId: new Map([[persona.persona_id, wrap(persona)]]),
    tareasPorMovimiento: new Map([[movimiento.movimiento_id, tareas.map(t => ({ data: t }))]]),
    operacionesPorId: new Map([[operacion.operacion_id, wrap(operacion)]]),
    movimientosPorPersona: new Map([[persona.persona_id, [movimiento]]])
  };
}
