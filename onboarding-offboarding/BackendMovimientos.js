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


/**
 * Desplazamiento provisional en días calendario.
 *
 * El tratamiento de días hábiles se añadirá
 * en el motor de vencimientos.
 */
function movFechaLimite_(
  fecha,
  desfase
) {

  const resultado =
    new Date(
      fecha.getTime()
    );

  resultado.setUTCDate(
    resultado.getUTCDate() +
    Number(
      desfase || 0
    )
  );

  return resultado;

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
  codigo
) {

  const resultados =
    dbBuscar_(
      'Catalogos',
      {
        tipo: tipo,
        codigo: codigo,
        activo: true
      }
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
  operacionId
) {

  const correo =
    movEmail_(email);

  const usuario =
    dbPorId_(
      'Usuarios',
      'email',
      correo
    );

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

  const permisos =
    dbBuscar_(
      'Permisos',
      {
        email: correo,
        rol: rol
      }
    );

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


/**
 * ============================================================
 * PREPARAR ONBOARDING
 * ============================================================
 *
 * Valida toda la entrada.
 *
 * No escribe información.
 */

function movPrepararOnboarding_(entrada) {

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
   * Crear onboarding:
   *
   * RRHH autorizado
   * o ADMIN global/autorizado.
   */
  const creador =
    authExigirAlguno_(
      ['RRHH', 'ADMIN'],
      operacionId
    );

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

  const personaId =
    entrada.persona_id
      ? movTexto_(
          entrada.persona_id,
          100
        )
      : '';

  if (personaId) {

    const persona =
      dbPorId_(
        'Personas',
        'persona_id',
        personaId
      );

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

    const abiertos =
      dbBuscar_(
        'Movimientos',
        {
          persona_id:
            personaId
        }
      ).filter(
        m =>
          m.estado !== 'COMPLETADO' &&
          m.estado !== 'CANCELADO'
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
  reglaResponsable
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

    const reglas =
      dbBuscar_(
        'ReglasResponsables',
        {
          operacion_id:
            datos.operacion_id,

          accion:
            reglaResponsable
        }
      );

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

function movGenerarTareas_(datos) {

  const plantillas =
    dbBuscar_(
      'Plantillas',
      {
        activa: true
      }
    );

  const aplicables =
    plantillas.filter(
      p =>
        movAplicaPlantilla_(
          p,
          datos
        )
    );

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
            p.regla_responsable
          );

        const fechaLimite =
          movFechaLimite_(
            datos.fecha_ingreso,
            p.desfase_dias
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
  fechaRegistro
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

  const movimientos =
    dbLeer_(
      'Movimientos'
    );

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
            m.estado !== 'COMPLETADO' &&
            m.estado !== 'CANCELADO'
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
        datos.observaciones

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

          tareas_generadas:
            registrosTareas.length

        }),

      motivo:
        'Registro inicial de onboarding'

    };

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

    dbObjetoFila_(
      'Auditoria',
      auditoria
    );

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

    movInsertarFilas_(
      'Auditoria',
      [
        auditoria
      ]
    );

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