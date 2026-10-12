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
    movimiento.estado === 'CANCELADO' ||
    movimiento.estado === 'CANCELACION_EN_PROCESO'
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

  const calendarioCtx = ctxCrearV18_();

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
              p.desfase_dias,
              calendarioCtx,
              movimiento.operacion_id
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
 * Planifica el mismo flujo de apiRegistrarReferenciaTicket sobre snapshots
 * V1.8. Las comprobaciones y el delta quedan listos antes de cualquier write.
 */
function onbPrepararReferenciaTicketContextoV18_(ctx, entrada, perfil) {
  const movimientoId = onbTexto_(entrada.movimiento_id, 100);
  const referencia = onbTexto_(entrada.referencia, 100);
  if (referencia.length < 2) {
    throw new Error('La referencia del ticket es obligatoria.');
  }

  const movimiento = webExigirMovimientoContextoV18_(ctx, movimientoId);
  if (movimiento.tipo !== 'ONBOARDING') {
    throw new Error('El movimiento indicado no es un onboarding.');
  }
  onbExigirAbierto_(movimiento);
  tareaExigirAccesoMovimientoContextoV18_(movimiento, perfil, ctx);

  const filasTareas = ctxFilasPorIndiceV18_(ctx, 'Tareas', 'movimiento_id', movimientoId);
  const porCodigo = codigo => {
    const encontradas = filasTareas.filter(f => f.data.codigo_catalogo === codigo);
    if (encontradas.length > 1) {
      throw new Error('Existe más de una tarea con código ' + codigo + '.');
    }
    return encontradas[0] || null;
  };
  const tareasTicket = [porCodigo('ON-003'), porCodigo('ON-004')];
  const admin = onbEsAdmin_(perfil);
  const autorizado = admin || tareasTicket.some(f => f &&
    authNormalizarEmail_(f.data.responsable_email) === perfil.email);
  if (!autorizado) {
    throw new Error('No sos responsable de registrar esta solicitud.');
  }

  const ticketActual = movimiento.ticket_referencia || '';
  const ticketAplicadoPorIntentoAnterior = onbTicketValidarVersionEsperadaV18_(
    movimiento,
    referencia,
    entrada.ticket_referencia_esperada,
    entrada.estado_esperado,
    entrada.tareas_esperadas,
    tareasTicket
  );

  const ahora = new Date();
  const eventos = [];
  const tareasActualizadas = [];
  const idsTareasActualizadas = Object.create(null);
  const filasParaEscribir = [];

  if (ticketActual !== referencia) {
    eventos.push(tareaCrearEventoAuditoriaV18_(
      perfil.email,
      'MOVIMIENTO',
      movimientoId,
      'REGISTRAR_REFERENCIA_TICKET',
      { ticket_referencia: ticketActual },
      { ticket_referencia: referencia },
      'Registro de solicitud de usuarios y credenciales'
    ));
  }

  const notas = [
    'Solicitud registrada: ' + referencia,
    'Referencia registrada: ' + referencia
  ];
  tareasTicket.forEach((fila, indice) => {
    if (!fila) return;
    const tarea = fila.data;
    if (tareaEsResuelta_(tarea.estado)) return;
    const actualizada = {
      ...tarea,
      estado: 'COMPLETADA',
      motivo_bloqueo: '',
      observaciones: tareaAgregarNota_(tarea.observaciones, notas[indice]),
      completado_at: ahora,
      completado_por: perfil.email
    };
    const coincidenciasId = ctxFilasPorIndiceV18_(ctx, 'Tareas', 'tarea_id', tarea.tarea_id);
    if (coincidenciasId.length !== 1) {
      throw new Error('Existen registros duplicados en Tareas para tarea_id.');
    }
    filasParaEscribir.push({ rowNumber: coincidenciasId[0].rowNumber, data: actualizada });
    tareasActualizadas.push(actualizada);
    idsTareasActualizadas[tarea.tarea_id] = actualizada;
    eventos.push(tareaCrearEventoAuditoriaV18_(
      perfil.email,
      'TAREA',
      tarea.tarea_id,
      'COMPLETAR_TAREA_AUTOMATICA',
      { estado: tarea.estado },
      { estado: 'COMPLETADA' },
      notas[indice]
    ));
  });

  const tareasFinales = filasTareas.map(f => idsTareasActualizadas[f.data.tarea_id] || f.data);
  const recalculo = perfV18Fase_('recalculo', () => tareaPrepararRecalculoContextoV18_(
    ctx,
    movimiento,
    tareasFinales,
    perfil.email,
    'Referencia de solicitud registrada'
  ), 'recalcMs');
  eventos.push(...recalculo.eventos);

  const movimientoFila = ctxFilasPorIndiceV18_(ctx, 'Movimientos', 'movimiento_id', movimientoId);
  if (movimientoFila.length !== 1) {
    throw new Error('Existen identificadores duplicados en Movimientos.');
  }
  const ticketCambia = ticketActual !== referencia;
  const cambioMovimiento = ticketCambia || !!recalculo.movimientoActualizado;
  const movimientoFinal = {
    ...(recalculo.movimiento || movimiento),
    ticket_referencia: referencia
  };

  const columnasMovimiento = ctxColumnasV18_(ctx, 'Movimientos');
  const columnasTareas = ctxColumnasV18_(ctx, 'Tareas');
  const columnasAuditoria = ctxColumnasV18_(ctx, 'Auditoria');
  const validarColumnas = (obj, columnas, tabla) => Object.keys(obj).forEach(campo => {
    if (!columnas.includes(campo)) throw new Error('Campo desconocido en ' + tabla + ': ' + campo);
  });
  if (cambioMovimiento) {
    validarColumnas({ ticket_referencia: referencia }, columnasMovimiento, 'Movimientos');
    if (recalculo.movimientoActualizado) validarColumnas(recalculo.movimientoActualizado, columnasMovimiento, 'Movimientos');
  }
  filasParaEscribir.forEach(f => validarColumnas(f.data, columnasTareas, 'Tareas'));
  eventos.forEach(e => validarColumnas(e, columnasAuditoria, 'Auditoria'));

  const resumen = recalculo.resumen;
  const zona = recalculo.zona;
  const delta = {
    referencia,
    tareas: tareasActualizadas.map(t => tareaSerializarTarea_(t, zona)),
    resumen,
    movimiento: {
      movimiento_id: movimientoId,
      ticket_referencia: referencia,
      estado: movimientoFinal.estado,
      estado_etiqueta: tareaEtiquetaMovimiento_(movimientoFinal.estado),
      cerrado_at: movimientoFinal.cerrado_at instanceof Date
        ? Utilities.formatDate(movimientoFinal.cerrado_at, zona, 'yyyy-MM-dd HH:mm:ss')
        : ''
    },
    persona: recalculo.personaActualizada || null
  };

  return {
    referencia,
    movimiento: {
      movimiento_id: movimientoId,
      estado: movimientoFinal.estado,
      estado_etiqueta: tareaEtiquetaMovimiento_(movimientoFinal.estado),
      resumen
    },
    delta,
    eventos,
    tareasActualizadas: filasParaEscribir,
    movimientoActualizado: cambioMovimiento ? movimientoFinal : null,
    movimientoRowNumber: movimientoFila[0].rowNumber,
    recalculo
  };
}


function onbTicketValidarVersionEsperadaV18_(movimiento, referencia, ticketEsperadoEntrada, estadoEsperadoEntrada, tareasEsperadasEntrada, tareasTicket) {
  const ticketEsperado = ticketEsperadoEntrada == null
    ? null
    : onbTexto_(ticketEsperadoEntrada, 100);
  const estadoEsperado = estadoEsperadoEntrada == null
    ? null
    : onbTexto_(estadoEsperadoEntrada, 30);
  const ticketActual = movimiento.ticket_referencia || '';
  const ticketAplicadoPorIntentoAnterior = ticketEsperado !== null &&
    ticketEsperado !== referencia && ticketActual === referencia;
  const conflictoTicket = ticketEsperado !== null && ticketActual !== ticketEsperado && !ticketAplicadoPorIntentoAnterior;
  const conflictoEstado = estadoEsperado !== null && movimiento.estado !== estadoEsperado && !ticketAplicadoPorIntentoAnterior;
  if (conflictoTicket || conflictoEstado) onbTicketErrorConflictoV18_();

  if (tareasEsperadasEntrada == null) return ticketAplicadoPorIntentoAnterior;
  if (!Array.isArray(tareasEsperadasEntrada)) throw new Error('Datos inválidos.');
  const esperadas = Object.create(null);
  tareasEsperadasEntrada.forEach(item => {
    if (!item || !['ON-003', 'ON-004'].includes(item.codigo_catalogo) ||
        Object.prototype.hasOwnProperty.call(esperadas, item.codigo_catalogo)) {
      throw new Error('Datos inválidos.');
    }
    esperadas[item.codigo_catalogo] = onbTexto_(item.estado, 30);
  });
  ['ON-003', 'ON-004'].forEach((codigo, indice) => {
    const filaActual = tareasTicket[indice];
    const esperadoExiste = Object.prototype.hasOwnProperty.call(esperadas, codigo);
    if (!!filaActual !== esperadoExiste) onbTicketErrorConflictoV18_();
    if (!filaActual || filaActual.data.estado === esperadas[codigo]) return;
    // Reintento: el primer intento ya guardó la referencia y completó una
    // tarea antes de que una escritura posterior fallara.
    const notaEsperada = codigo === 'ON-003'
      ? 'Solicitud registrada: ' + referencia
      : 'Referencia registrada: ' + referencia;
    const notaDeEsteTicket = String(filaActual.data.observaciones || '')
      .split('\n')
      .some(nota => nota === notaEsperada);
    if (ticketAplicadoPorIntentoAnterior && filaActual.data.estado === 'COMPLETADA' && notaDeEsteTicket) return;
    onbTicketErrorConflictoV18_();
  });
  return ticketAplicadoPorIntentoAnterior;
}


function onbTicketErrorConflictoV18_() {
  throw new Error('El movimiento fue modificado por otro usuario. Actualizá la vista e intentá nuevamente.');
}


function onbEscribirFilasContinuasContextoV18_(ctx, tabla, filas) {
  if (!filas.length) return;
  const columnas = ctxCabecerasV18_(ctx, tabla);
  const ordenadas = filas.slice().sort((a, b) => a.rowNumber - b.rowNumber);
  let inicio = 0;
  while (inicio < ordenadas.length) {
    let fin = inicio + 1;
    while (fin < ordenadas.length && ordenadas[fin].rowNumber === ordenadas[fin - 1].rowNumber + 1) fin++;
    const bloque = ordenadas.slice(inicio, fin);
    ctxEscribirRangoV18_(ctx, tabla, bloque[0].rowNumber, 1,
      bloque.map(f => columnas.map(c => f.data[c] == null ? '' : f.data[c])));
    inicio = fin;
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
 * Preparación pura de tareas que se desbloquean al asignar equipo.
 * Mantiene los mismos filtros y reglas del generador legacy, pero consume
 * snapshots del request para validar todo antes de persistir el activo.
 */
function onbPrepararTareasEquipoV18_(ctx, movimiento, perfil, tareasActuales) {
  const operacion = ctxPorIndiceV18_(ctx, 'Operaciones', 'operacion_id', movimiento.operacion_id);
  if (!operacion || operacion.activa !== true) {
    throw new Error('La operación del movimiento no es válida.');
  }
  const datos = {
    operacion_id: movimiento.operacion_id,
    pais: operacion.pais,
    departamento_id: movimiento.departamento_id,
    puesto_id: movimiento.puesto_id,
    perfil: movimiento.perfil,
    rrhh_email: movimiento.rrhh_email,
    it_email: movimiento.it_email,
    jefatura_email: movimiento.jefatura_email,
    fecha_ingreso: movimiento.fecha_efectiva,
    condiciones: { EQUIPO_ASIGNADO: true, RECURSO_ASIGNADO: true }
  };
  const existentes = new Set(tareasActuales.map(t => t.codigo_catalogo));
  const plantillas = ctxLeerTablaV18_(ctx, 'Plantillas').filter(p =>
    p.activa === true && p.tipo_movimiento === 'ONBOARDING' &&
    ONB_CONDICIONES_EQUIPO.includes(p.condicion) &&
    movAplicaPlantilla_(p, datos) && !existentes.has(p.codigo)
  );
  const codigos = new Set();
  const ahora = new Date();
  const nuevas = plantillas.map(p => {
    if (codigos.has(p.codigo)) throw new Error('Existe una tarea duplicada: ' + p.codigo);
    codigos.add(p.codigo);
    const responsable = movResolverResponsable_(datos, p.regla_responsable, ctx);
    return {
      tarea_id: dbNuevoId_(), movimiento_id: movimiento.movimiento_id,
      plantilla_id: p.plantilla_id, origen: 'PLANTILLA', codigo_catalogo: p.codigo,
      descripcion: p.descripcion, categoria: p.categoria, sistema_id: p.sistema_id,
      responsable_rol: responsable.rol, responsable_email: responsable.email,
      obligatoria: p.obligatoria === true, critica_preingreso: p.critica_preingreso === true,
      fecha_limite: movFechaLimite_(movimiento.fecha_efectiva, p.desfase_dias, ctx, movimiento.operacion_id),
      estado: 'PENDIENTE', motivo_bloqueo: '', observaciones: '', creado_at: ahora,
      creado_por: perfil.email, completado_at: '', completado_por: ''
    };
  });
  const disponibles = new Set([...existentes, ...nuevas.map(t => t.codigo_catalogo)]);
  plantillas.forEach(p => {
    if (p.dependencia_codigo && !disponibles.has(p.dependencia_codigo)) {
      throw new Error('Dependencia inexistente para ' + p.codigo + ': ' + p.dependencia_codigo);
    }
  });
  // Valida columnas y filas de todas las tareas antes de iniciar escrituras.
  nuevas.forEach(t => dbObjetoFila_('Tareas', t));
  return nuevas;
}


function onbEquipoAplicarComplecionV18_(fila, usuario, nota) {
  if (!fila || tareaEsResuelta_(fila.data.estado)) return null;
  const anterior = fila.data;
  const actualizada = {
    ...anterior, estado: 'COMPLETADA', motivo_bloqueo: '',
    observaciones: tareaAgregarNota_(anterior.observaciones, nota),
    completado_at: new Date(), completado_por: usuario
  };
  return {
    rowNumber: fila.rowNumber, data: actualizada,
    evento: tareaCrearEventoAuditoriaV18_(usuario, 'TAREA', anterior.tarea_id,
      'COMPLETAR_TAREA_AUTOMATICA', { estado: anterior.estado },
      { estado: 'COMPLETADA' }, nota || 'Acción vinculada al onboarding')
  };
}


function onbEquipoTareaEsRegistroIdentificadorV18_(tarea, plantillas) {
  if (!tarea || tarea.codigo_catalogo !== 'ON-012' || tarea.origen !== 'PLANTILLA' || !tarea.movimiento_id) return false;
  const coincidencias = (plantillas || []).filter(plantilla =>
    plantilla.plantilla_id === tarea.plantilla_id &&
    plantilla.codigo === 'ON-012' &&
    plantilla.tipo_movimiento === 'ONBOARDING' &&
    plantilla.condicion === 'EQUIPO_ASIGNADO' &&
    plantilla.dependencia_codigo === 'ON-011'
  );
  return coincidencias.length === 1;
}


function onbEquipoActivoTieneIdentificadorV18_(activo, movimiento) {
  const identificador = String(activo && activo.identificador || '').trim();
  return !!activo &&
    activo.estado === 'ASIGNADO' &&
    ONB_TIPOS_EQUIPO.includes(activo.tipo_activo) &&
    identificador.length >= 2 && identificador.length <= 100 &&
    activo.persona_id === movimiento.persona_id &&
    activo.movimiento_alta_id === movimiento.movimiento_id;
}


function onbEquipoCrearTareaNuevaResueltaV18_(tarea, usuario, motivo) {
  if (!tarea || tareaEsResuelta_(tarea.estado)) return null;
  const actualizada = {
    ...tarea,
    estado: 'COMPLETADA',
    motivo_bloqueo: '',
    observaciones: tareaAgregarNota_(tarea.observaciones, motivo),
    completado_at: new Date(),
    completado_por: usuario
  };
  return {
    data: actualizada,
    evento: tareaCrearEventoAuditoriaV18_(
      usuario,
      'TAREA',
      tarea.tarea_id,
      'COMPLETAR_TAREA_AUTOMATICA',
      { estado: tarea.estado },
      { estado: actualizada.estado },
      motivo
    )
  };
}


/** Aplica únicamente el hecho explícito de que el Activo asignado ya tiene identificador. */
function onbEquipoAplicarHechoIdentificadorV18_(tareasExistentes, tareasNuevas, activo, movimiento, plantillas, usuario) {
  if (!onbEquipoActivoTieneIdentificadorV18_(activo, movimiento)) {
    return { cambios: [], tareasNuevas: tareasNuevas.slice(), eventos: [], aplicada: false };
  }

  const existentes = (tareasExistentes || []).filter(f => f.data.codigo_catalogo === 'ON-012' && f.data.movimiento_id === movimiento.movimiento_id);
  const nuevas = (tareasNuevas || []).filter(t => t.codigo_catalogo === 'ON-012' && t.movimiento_id === movimiento.movimiento_id);
  if (existentes.length + nuevas.length > 1) {
    throw new Error('Existe más de una tarea con código ON-012.');
  }

  if (existentes.length === 1) {
    const fila = existentes[0];
    if (!onbEquipoTareaEsRegistroIdentificadorV18_(fila.data, plantillas)) {
      return { cambios: [], tareasNuevas: tareasNuevas.slice(), eventos: [], aplicada: false };
    }
    const motivo = 'Activo registrado durante la asignación de equipo: ' + String(activo.identificador).trim();
    const cambio = onbEquipoAplicarComplecionV18_(fila, usuario, motivo);
    return {
      cambios: cambio ? [cambio] : [],
      tareasNuevas: tareasNuevas.slice(),
      eventos: cambio ? [cambio.evento] : [],
      aplicada: !!cambio
    };
  }

  if (nuevas.length === 1) {
    const tarea = nuevas[0];
    if (!onbEquipoTareaEsRegistroIdentificadorV18_(tarea, plantillas)) {
      return { cambios: [], tareasNuevas: tareasNuevas.slice(), eventos: [], aplicada: false };
    }
    const motivo = 'Activo registrado durante la asignación de equipo: ' + String(activo.identificador).trim();
    const resuelta = onbEquipoCrearTareaNuevaResueltaV18_(tarea, usuario, motivo);
    const nuevasFinales = tareasNuevas.map(item => item.tarea_id === tarea.tarea_id ? resuelta.data : item);
    return { cambios: [], tareasNuevas: nuevasFinales, eventos: resuelta ? [resuelta.evento] : [], aplicada: !!resuelta };
  }

  return { cambios: [], tareasNuevas: tareasNuevas.slice(), eventos: [], aplicada: false };
}


function onbEquipoPlanReconciliacionV18_(movimiento, tareas, activos, plantillas, usuario) {
  const candidatas = (tareas || []).filter(f => f.data.codigo_catalogo === 'ON-012');
  const candidatasSanitizadas = candidatas.map(f => ({
    tarea_id: f.data.tarea_id,
    codigo: 'ON-012',
    estado: f.data.estado
  }));
  const base = {
    candidatas: candidatasSanitizadas,
    cambio: null,
    motivo: ''
  };

  if (!movimiento || movimiento.tipo !== 'ONBOARDING') return { ...base, motivo: 'No es un movimiento onboarding.' };
  if (movimiento.estado === 'CANCELADO') return { ...base, motivo: 'El movimiento está cancelado.' };
  if (candidatas.length === 0) return { ...base, motivo: 'No existe una tarea ON-012 candidata.' };
  if (candidatas.length > 1) return { ...base, motivo: 'Hay varias tareas ON-012; se requiere revisión manual.' };

  const fila = candidatas[0];
  if (!onbEquipoTareaEsRegistroIdentificadorV18_(fila.data, plantillas)) {
    return { ...base, motivo: 'No se pudo confirmar que la tarea provenga de la plantilla EQUIPO_ASIGNADO.' };
  }
  if (tareaEsResuelta_(fila.data.estado)) return { ...base, motivo: 'La tarea ya está resuelta.' };

  const activosPersona = (activos || []).filter(activo =>
    activo.persona_id === movimiento.persona_id &&
    activo.estado === 'ASIGNADO' &&
    ONB_TIPOS_EQUIPO.includes(activo.tipo_activo)
  );
  if (activosPersona.length > 1) return { ...base, motivo: 'Hay varios equipos asignados a la persona; la coincidencia es ambigua.' };
  if (activosPersona.length === 0) return { ...base, motivo: 'No existe un equipo asignado que pruebe el hecho.' };

  const activo = activosPersona[0];
  if (activo.movimiento_alta_id !== movimiento.movimiento_id) {
    return { ...base, motivo: 'El equipo pertenece a otro movimiento.' };
  }
  if (!onbEquipoActivoTieneIdentificadorV18_(activo, movimiento)) {
    return { ...base, motivo: 'El equipo no tiene un identificador válido o su asignación no coincide.' };
  }

  const motivo = 'Activo identificado ya asignado al mismo onboarding; reconciliación automática.';
  return {
    ...base,
    cambio: onbEquipoAplicarComplecionV18_(fila, usuario, motivo),
    motivo: motivo
  };
}


function onbEquipoActivoCoincideReintentoV18_(activo, movimiento, input, zona) {
  const normalizar = valor => String(valor == null ? '' : valor).trim().toLocaleLowerCase();
  return !!activo && activo.estado === 'ASIGNADO' &&
    activo.persona_id === movimiento.persona_id &&
    activo.movimiento_alta_id === movimiento.movimiento_id &&
    activo.tipo_activo === input.tipo_activo &&
    normalizar(activo.identificador) === normalizar(input.identificador) &&
    tareaFechaISOZona_(activo.fecha_asignacion, zona) ===
      Utilities.formatDate(input.fecha_asignacion, zona, 'yyyy-MM-dd');
}


function onbEquipoResolverActivoExistenteV18_(activos, movimiento, input, zona) {
  const asignados = activos.filter(a => a.persona_id === movimiento.persona_id &&
    a.estado === 'ASIGNADO' && ONB_TIPOS_EQUIPO.includes(a.tipo_activo));
  const exactos = asignados.filter(a => onbEquipoActivoCoincideReintentoV18_(a, movimiento, input, zona));
  if (movimiento.estado === 'CANCELADO') onbExigirAbierto_(movimiento);
  if (asignados.length === 1 && exactos.length === 1) return { activo: exactos[0], recuperado: true };
  if (['COMPLETADO', 'CANCELADO'].includes(movimiento.estado)) onbExigirAbierto_(movimiento);
  if (asignados.length) throw new Error('La persona ya tiene una computadora asignada.');
  return { activo: null, recuperado: false };
}


function onbEquipoAuditoriaV18_(ctx, eventos) {
  if (!eventos.length) return null;
  eventos.forEach(e => dbObjetoFila_('Auditoria', e));
  const headers = ctxCabecerasV18_(ctx, 'Auditoria');
  const sheet = ctxHojaV18_(ctx, 'Auditoria');
  ctxContarV18_(ctx, 'rowBoundaryReads');
  const firstRow = Math.max(2, sheet.getLastRow() + 1);
  ctxAsegurarFilasV18_(ctx, 'Auditoria', firstRow + eventos.length - 1);
  return {
    firstRow,
    values: eventos.map(e => headers.map(c => e[c] == null ? '' : e[c]))
  };
}


function onbNormalizarEntradaEquipoV18_(entrada) {
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) throw new Error('Datos inválidos.');
  const input = {
    movimiento_id: onbTexto_(entrada.movimiento_id, 100),
    tipo_activo: onbTexto_(entrada.tipo_activo, 30),
    identificador: onbTexto_(entrada.identificador, 100),
    descripcion: onbTexto_(entrada.descripcion, 250),
    fecha_asignacion: movFecha_(onbTexto_(entrada.fecha_asignacion, 10))
  };
  if (!ONB_TIPOS_EQUIPO.includes(input.tipo_activo)) throw new Error('Tipo de equipo inválido.');
  if (input.identificador.length < 2) throw new Error('El identificador del equipo es obligatorio.');
  return input;
}


function onbValidarMovimientoEquipoContextoV18_(ctx, input, perfil) {
  const movimientos = ctxFilasPorIndiceV18_(ctx, 'Movimientos', 'movimiento_id', input.movimiento_id);
  if (movimientos.length > 1) throw new Error('Existen registros duplicados en Movimientos para movimiento_id.');
  if (!movimientos.length) throw new Error('Movimiento inexistente.');
  const movimientoFila = movimientos[0];
  const movimiento = movimientoFila.data;
  if (movimiento.tipo !== 'ONBOARDING') throw new Error('El movimiento indicado no es un onboarding.');
  if (movimiento.estado === 'CANCELACION_EN_PROCESO') throw new Error('No se puede modificar equipo mientras la cancelación está en proceso.');
  const cerrado = ['COMPLETADO', 'CANCELADO'].includes(movimiento.estado);
  if (cerrado) {
    const operacion = ctxPorIndiceV18_(ctx, 'Operaciones', 'operacion_id', movimiento.operacion_id);
    if (!operacion || operacion.activa !== true) onbExigirAbierto_(movimiento);
    onbEquipoResolverActivoExistenteV18_(ctxLeerTablaV18_(ctx, 'Activos'), movimiento, input,
      operacion.zona_horaria || Session.getScriptTimeZone());
  }
  tareaExigirAccesoMovimientoContextoV18_(movimiento, perfil, ctx);
  const tareas = ctxFilasPorIndiceV18_(ctx, 'Tareas', 'movimiento_id', input.movimiento_id);
  const asignacion = tareas.filter(f => f.data.codigo_catalogo === 'ON-011');
  if (asignacion.length > 1) throw new Error('Existe más de una tarea con código ON-011.');
  if (!asignacion.length) throw new Error('No existe la tarea de asignación de equipo.');
  if (!onbEsAdmin_(perfil) && authNormalizarEmail_(asignacion[0].data.responsable_email) !== perfil.email) {
    throw new Error('No sos responsable de asignar el equipo.');
  }
  return { movimientoFila, movimiento, tareas, tareaAsignacion: asignacion[0], cerrado };
}


function onbEquipoTieneAuditoriaActivoV18_(ctx, asignacionId) {
  const headers = ctxCabecerasV18_(ctx, 'Auditoria');
  const idCol = headers.indexOf('entidad_id') + 1;
  if (!idCol) throw new Error('Encabezados incorrectos en Auditoria.');
  const sheet = ctxHojaV18_(ctx, 'Auditoria');
  ctxContarV18_(ctx, 'rowBoundaryReads');
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return false;
  // Búsqueda dirigida por entidad; no se carga el historial completo.
  ctxContarV18_(ctx, 'rangeReads');
  const encontrados = sheet.getRange(2, idCol, lastRow - 1, 1)
    .createTextFinder(String(asignacionId)).matchEntireCell(true).findAll();
  for (let i = 0; i < encontrados.length; i++) {
    ctxContarV18_(ctx, 'rangeReads');
    const fila = sheet.getRange(encontrados[i].getRow(), 1, 1, headers.length).getValues()[0];
    const registro = {};
    headers.forEach((h, j) => { registro[h] = fila[j]; });
    if (registro.entidad === 'ACTIVO' && registro.accion === 'ASIGNAR_ACTIVO') return true;
  }
  return false;
}


/** Contrato serializable para google.script.run: datos simples y delta solamente. */
function onbEquipoRespuestaV18_(delta) {
  return {
    ok: true,
    delta: {
      activo: delta.activo,
      tareas: delta.tareas,
      resumen: delta.resumen,
      movimiento: delta.movimiento,
      equipo: delta.equipo,
      persona: delta.persona || null,
      recuperado: delta.recuperado === true
    }
  };
}


/** Ruta contextual V1.8 del endpoint Web de registro de equipo. */
function onbRegistrarEquipoContextoV18_(entrada, medicion) {
  const input = onbNormalizarEntradaEquipoV18_(entrada);

  const ctx = ctxCrearV18_({ metricas: !!medicion });
  let lock = null;
  let lockHeld = false;
  try {
    const perfil = authPerfilContextoV18_(ctx);
    if (medicion) medicion.detailMs = 0;
    lock = LockService.getScriptLock();
    const marcaLock = perfV18FaseInicio_('lockWait');
    let obtenido = false;
    try { obtenido = lock.tryLock(30000); }
    finally { perfV18FaseFin_(marcaLock, 'lockWaitMs'); }
    if (!obtenido) throw new Error('El sistema está procesando otra operación.');
    lockHeld = true;

    // Snapshots mutables se toman bajo lock. La autenticación ya comparte sus
    // tablas de usuarios/permisos/operaciones dentro del mismo contexto.
    ctxLeerTablaV18_(ctx, 'Movimientos');
    ctxLeerTablaV18_(ctx, 'Tareas');
    ctxLeerTablaV18_(ctx, 'Activos');
    const validacion = onbValidarMovimientoEquipoContextoV18_(ctx, input, perfil);
    const movimientoFila = validacion.movimientoFila;
    const movimiento = validacion.movimiento;
    const tareas = validacion.tareas;

    const todosActivos = ctxLeerTablaV18_(ctx, 'Activos');
    const operacion = ctxPorIndiceV18_(ctx, 'Operaciones', 'operacion_id', movimiento.operacion_id);
    const zonaOperacion = operacion.zona_horaria || Session.getScriptTimeZone();
    const existente = onbEquipoResolverActivoExistenteV18_(todosActivos, movimiento, input, zonaOperacion);
    const recuperado = existente.recuperado;
    if (validacion.cerrado && !recuperado) onbExigirAbierto_(movimiento);
    let activo = existente.activo;
    if (!recuperado) {
      activo = {
        asignacion_id: dbNuevoId_(), persona_id: movimiento.persona_id,
        tipo_activo: input.tipo_activo, identificador: input.identificador,
        descripcion: input.descripcion, fecha_asignacion: input.fecha_asignacion,
        movimiento_alta_id: movimiento.movimiento_id, estado: 'ASIGNADO',
        fecha_devolucion: '', devolucion_confirmada_por: ''
      };
      dbObjetoFila_('Activos', activo);
    }

    const tarea011 = tareas.find(f => f.data.codigo_catalogo === 'ON-011');
    const cambio011 = onbEquipoAplicarComplecionV18_(tarea011, perfil.email, 'Equipo asignado: ' + input.identificador);
    const nuevas = onbPrepararTareasEquipoV18_(ctx, movimiento, perfil, tareas.map(f => f.data));
    // Primero incorpora todas las tareas condicionales al plan; después evalúa
    // el hecho satisfecho por el mismo Activo, incluida una ON-012 recién creada.
    const hechoIdentificador = onbEquipoAplicarHechoIdentificadorV18_(
      tareas,
      nuevas,
      activo,
      movimiento,
      ctxLeerTablaV18_(ctx, 'Plantillas'),
      perfil.email
    );
    const cambios = [];
    if (cambio011) cambios.push(cambio011);
    cambios.push(...hechoIdentificador.cambios);
    const nuevasFinales = hechoIdentificador.tareasNuevas;
    const eventos = [];
    const eventoCondicional = nuevas.length ? tareaCrearEventoAuditoriaV18_(perfil.email, 'MOVIMIENTO', movimiento.movimiento_id,
        'GENERAR_TAREAS_CONDICIONALES', '', {
          condiciones: ONB_CONDICIONES_EQUIPO,
          tareas: nuevas.map(t => t.codigo_catalogo)
        }, 'Nuevos requisitos identificados durante onboarding') : null;
    let eventoActivo = null;
    if (recuperado) {
      if (!onbEquipoTieneAuditoriaActivoV18_(ctx, activo.asignacion_id)) {
        eventoActivo = tareaCrearEventoAuditoriaV18_(perfil.email, 'ACTIVO', activo.asignacion_id,
          'ASIGNAR_ACTIVO', '', {
            persona_id: movimiento.persona_id,
            tipo_activo: activo.tipo_activo,
            identificador: activo.identificador
          }, 'Equipo asignado durante onboarding');
      }
    }
    else {
      eventoActivo = tareaCrearEventoAuditoriaV18_(perfil.email, 'ACTIVO', activo.asignacion_id,
        'ASIGNAR_ACTIVO', '', {
          persona_id: movimiento.persona_id,
          tipo_activo: input.tipo_activo,
          identificador: input.identificador
        }, 'Equipo asignado durante onboarding');
    }
    // Se conserva el orden histórico de auditoría del flujo.
    if (eventoActivo) eventos.push(eventoActivo);
    if (cambio011) eventos.push(cambio011.evento);
    if (eventoCondicional) eventos.push(eventoCondicional);
    eventos.push(...hechoIdentificador.eventos);

    const tareasFinales = tareas.map(f => {
      const cambio = cambios.find(c => c.data.tarea_id === f.data.tarea_id);
      return cambio ? cambio.data : f.data;
    }).concat(nuevasFinales);
    const recalculo = perfV18Fase_('recalculo', () => tareaPrepararRecalculoContextoV18_(
      ctx, movimiento, tareasFinales, perfil.email, 'Equipo asignado'
    ), 'recalcMs');
    eventos.push(...recalculo.eventos);

    // Validar estructura, filas de destino y auditoría antes de persistir
    // cualquier registro de negocio.
    cambios.forEach(c => dbObjetoFila_('Tareas', c.data));
    nuevasFinales.forEach(t => dbObjetoFila_('Tareas', t));
    if (recalculo.movimientoActualizado) dbObjetoFila_('Movimientos', recalculo.movimientoActualizado);
    if (recalculo.personaActualizada) dbObjetoFila_('Personas', recalculo.personaActualizada);
    const appendAuditoria = onbEquipoAuditoriaV18_(ctx, eventos);
    const firstTasks = nuevas.length ? ctxLimitesFilasV18_(ctx, 'Tareas').firstAvailableRow : null;
    if (nuevas.length) ctxAsegurarFilasV18_(ctx, 'Tareas', firstTasks + nuevas.length - 1);

    // Construir y serializar el delta antes del primer write: tras persistir
    // no queda reconstrucción ni cálculo de respuesta que pueda fallar.
    const zona = recalculo.zona;
    const afectadas = cambios.map(c => c.data).concat(nuevasFinales);
    const delta = {
      activo: onbSerializarActivo_(activo, zona),
      activos: [onbSerializarActivo_(activo, zona)],
      equipo: webEquipoEstadoMovimientoV18_(movimiento, recuperado
        ? todosActivos
        : todosActivos.concat([activo])),
      tareas: afectadas.map(t => tareaSerializarTarea_(t, zona)),
      resumen: recalculo.resumen,
      movimiento: {
        movimiento_id: recalculo.movimiento.movimiento_id,
        tipo: recalculo.movimiento.tipo,
        estado: recalculo.movimiento.estado,
        estado_etiqueta: tareaEtiquetaMovimiento_(recalculo.movimiento.estado),
        cerrado_at: recalculo.movimiento.cerrado_at instanceof Date
          ? Utilities.formatDate(recalculo.movimiento.cerrado_at, zona, 'yyyy-MM-dd HH:mm:ss')
          : recalculo.movimiento.cerrado_at || ''
      },
      persona: recalculo.personaActualizada ? {
        persona_id: recalculo.personaActualizada.persona_id,
        nombre_completo: recalculo.personaActualizada.nombre_completo,
        correo_corporativo: recalculo.personaActualizada.correo_corporativo || '',
        estado_laboral: recalculo.personaActualizada.estado_laboral
      } : null,
      recuperado: recuperado
    };
    const respuesta = onbEquipoRespuestaV18_(delta);

    if (medicion) {
      medicion.assetInserted = recuperado ? 0 : 1;
      medicion.assetReused = recuperado ? 1 : 0;
      medicion.tasksUpdated = cambios.length;
      medicion.conditionalTasksInserted = nuevas.length;
      medicion.auditEvents = eventos.length;
    }
    perfV18Fase_('escritura', () => {
      if (!recuperado) ctxInsertarFilasV18_(ctx, 'Activos', [activo]);
      onbEscribirFilasContinuasContextoV18_(ctx, 'Tareas', cambios);
      if (nuevasFinales.length) ctxEscribirRangoV18_(ctx, 'Tareas', firstTasks, 1, nuevasFinales.map(t => dbObjetoFila_('Tareas', t)));
      if (recalculo.movimientoActualizado) tareaEscribirFilaContextoV18_(ctx, 'Movimientos', movimientoFila.rowNumber, recalculo.movimientoActualizado);
      if (recalculo.personaActualizada) tareaEscribirFilaContextoV18_(ctx, 'Personas', recalculo.personaFila.rowNumber, recalculo.personaActualizada);
      if (appendAuditoria) ctxEscribirRangoV18_(ctx, 'Auditoria', appendAuditoria.firstRow, 1, appendAuditoria.values);
    }, 'writesMs');

    return respuesta;
  } finally {
    if (medicion) perfV18AdjuntarMetricasDB_(ctx);
    if (lockHeld) lock.releaseLock();
  }
}


/**
 * Reconciliación explícita y administrativa; no se invoca desde APIs de lectura
 * ni desde la Web App. Puede ejecutarse con { dryRun: true } para inspeccionar.
 */
function reconciliarTareasEquipoV18_(movimientoId, opciones) {
  const id = onbTexto_(movimientoId, 100);
  if (!id) throw new Error('Movimiento inexistente.');
  const dryRun = !!(opciones && opciones.dryRun === true);
  const ctx = ctxCrearV18_({ metricas: false });
  let lock = null;
  let lockHeld = false;

  try {
    const perfil = authPerfilContextoV18_(ctx);
    if (!onbEsAdmin_(perfil)) throw new Error('Solo un administrador global puede reconciliar tareas de equipo.');

    lock = LockService.getScriptLock();
    if (!lock.tryLock(30000)) throw new Error('El sistema está procesando otra operación.');
    lockHeld = true;

    const movimientos = ctxFilasPorIndiceV18_(ctx, 'Movimientos', 'movimiento_id', id);
    if (movimientos.length > 1) throw new Error('Existen registros duplicados en Movimientos para movimiento_id.');
    if (!movimientos.length) throw new Error('Movimiento inexistente.');
    const movimientoFila = movimientos[0];
    const movimiento = movimientoFila.data;
    if (movimiento.tipo !== 'ONBOARDING') throw new Error('El movimiento indicado no es un onboarding.');

    const tareas = ctxFilasPorIndiceV18_(ctx, 'Tareas', 'movimiento_id', id);
    const activos = ctxLeerTablaV18_(ctx, 'Activos');
    const plantillas = ctxLeerTablaV18_(ctx, 'Plantillas');
    if (opciones && opciones.expected) {
      onbEquipoValidarExpectativasReconciliacionV19_(
        ctx,
        movimiento,
        tareas,
        activos,
        opciones.expected
      );
    }
    const plan = onbEquipoPlanReconciliacionV18_(
      movimiento,
      tareas,
      activos,
      plantillas,
      perfil.email
    );
    const candidatas = plan.candidatas;

    if (!plan.cambio) {
      return {
        ok: true,
        dry_run: dryRun,
        movimiento_id: id,
        candidatas,
        reparaciones: [],
        cambios: 0,
        motivo: plan.motivo
      };
    }

    const cambios = [plan.cambio];
    const tareasFinales = tareas.map(f => f.data.tarea_id === plan.cambio.data.tarea_id ? plan.cambio.data : f.data);
    const operacion = ctxPorIndiceV18_(ctx, 'Operaciones', 'operacion_id', movimiento.operacion_id);
    if (!operacion) throw new Error('No se encontró la operación.');
    const zona = operacion.zona_horaria || Session.getScriptTimeZone();
    const fechaEfectiva = tareaFechaISOZona_(movimiento.fecha_efectiva, zona);
    const hoy = Utilities.formatDate(new Date(), zona, 'yyyy-MM-dd');
    if (fechaEfectiva && hoy >= fechaEfectiva) ctxLeerTablaV18_(ctx, 'Personas');

    const recalculo = tareaPrepararRecalculoContextoV18_(
      ctx,
      movimiento,
      tareasFinales,
      perfil.email,
      'Reconciliación de tarea derivada del registro de equipo'
    );
    cambios.forEach(c => dbObjetoFila_('Tareas', c.data));
    if (recalculo.movimientoActualizado) dbObjetoFila_('Movimientos', recalculo.movimientoActualizado);
    if (recalculo.personaActualizada) dbObjetoFila_('Personas', recalculo.personaActualizada);
    const eventos = [plan.cambio.evento].concat(recalculo.eventos);
    eventos.forEach(evento => dbObjetoFila_('Auditoria', evento));

    const reparacion = {
      tarea_id: plan.cambio.data.tarea_id,
      codigo: 'ON-012',
      estado_anterior: plan.candidatas[0].estado,
      estado_nuevo: 'COMPLETADA',
      motivo: plan.motivo
    };
    if (dryRun) {
      return {
        ok: true,
        dry_run: true,
        movimiento_id: id,
        candidatas,
        reparaciones: [reparacion],
        cambios: 1,
        resumen: recalculo.resumen,
        estado_movimiento_resultante: recalculo.movimiento.estado,
        persona_se_actualizaria: !!recalculo.personaActualizada,
        escrituras: 0
      };
    }

    const appendAuditoria = onbEquipoAuditoriaV18_(ctx, eventos);
    perfV18Fase_('escritura', () => {
      onbEscribirFilasContinuasContextoV18_(ctx, 'Tareas', cambios);
      if (recalculo.movimientoActualizado) tareaEscribirFilaContextoV18_(ctx, 'Movimientos', movimientoFila.rowNumber, recalculo.movimientoActualizado);
      if (recalculo.personaActualizada) tareaEscribirFilaContextoV18_(ctx, 'Personas', recalculo.personaFila.rowNumber, recalculo.personaActualizada);
      if (appendAuditoria) ctxEscribirRangoV18_(ctx, 'Auditoria', appendAuditoria.firstRow, 1, appendAuditoria.values);
    }, 'writesMs');

    return {
      ok: true,
      dry_run: false,
      movimiento_id: id,
      candidatas,
      reparaciones: [reparacion],
      cambios: 1,
      resumen: recalculo.resumen,
      movimiento: {
        movimiento_id: recalculo.movimiento.movimiento_id,
        estado: recalculo.movimiento.estado,
        estado_etiqueta: tareaEtiquetaMovimiento_(recalculo.movimiento.estado),
        cerrado_at: recalculo.movimiento.cerrado_at || ''
      },
      persona_actualizada: !!recalculo.personaActualizada,
      eventos_auditoria: eventos.length,
      escrituras: ctxMetricasV18_(ctx).rangeWrites
    };
  } finally {
    if (lockHeld) lock.releaseLock();
  }
}


function onbEquipoValidarExpectativasReconciliacionV19_(ctx, movimiento, tareas, activos, expected) {
  const e = expected || {};
  if (movimiento.codigo !== e.movimiento_codigo || movimiento.persona_id !== e.persona_id) {
    throw new Error('Conflicto de identidad del movimiento o persona; no se aplicó la reconciliación.');
  }
  const candidatas = (tareas || []).filter(f => f.data.codigo_catalogo === 'ON-012');
  if (candidatas.length !== 1 || candidatas[0].data.tarea_id !== e.tarea_id) {
    throw new Error('Conflicto de identidad de ON-012; no se aplicó la reconciliación.');
  }
  if (!['PENDIENTE', 'COMPLETADA'].includes(candidatas[0].data.estado)) {
    throw new Error('ON-012 cambió de estado; no se aplicó la reconciliación.');
  }
  const asignados = (activos || []).filter(a => a.persona_id === e.persona_id &&
    a.estado === 'ASIGNADO' && ONB_TIPOS_EQUIPO.includes(a.tipo_activo));
  if (asignados.length !== 1 || asignados[0].identificador !== e.identificador ||
      !onbEquipoActivoTieneIdentificadorV18_(asignados[0], movimiento)) {
    throw new Error('El equipo esperado cambió o es ambiguo; no se aplicó la reconciliación.');
  }
  if (e.estado_laboral) {
    const personas = ctxFilasPorIndiceV18_(ctx, 'Personas', 'persona_id', e.persona_id);
    if (personas.length !== 1 || personas[0].data.estado_laboral !== e.estado_laboral) {
      throw new Error('El estado laboral de Test Beta cambió; no se aplicó la reconciliación.');
    }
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
      activo.estado,

    movimiento_alta_id:
      activo.movimiento_alta_id || ''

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

  return webDetalleRespuestaDesdeDatosV18_(
    movimiento,
    persona,
    zona,
    tareas,
    accesos,
    activos,
    'ONBOARDING'
  );
}
