/**
 * Dashboard y bootstrap V1.8.
 * Lee tablas una vez por contexto y conserva el contrato V1.7.3.
 */

function webAgruparV18_(registros, campo) {

  const grupos = new Map();

  registros.forEach(registro => {

    const clave = registro[campo];

    if (!grupos.has(clave)) {
      grupos.set(clave, []);
    }

    grupos.get(clave).push(registro);

  });

  return grupos;

}


function webIndiceOperativoV18_(ctx) {

  const movimientos = ctxLeerTablaV18_(ctx, 'Movimientos');

  const personas = ctxLeerTablaV18_(ctx, 'Personas');

  const tareas = ctxLeerTablaV18_(ctx, 'Tareas');

  const operaciones = ctxLeerTablaV18_(ctx, 'Operaciones');

  const activos = ctxLeerTablaV18_(ctx, 'Activos');

  return {

    movimientos: movimientos,

    personas: personas,

    tareas: tareas,

    activos: activos,

    activosPorMovimientoAlta: webAgruparV18_(activos, 'movimiento_alta_id'),

    operaciones: operaciones,

    personasPorId: ctxIndiceV18_(ctx, 'Personas', 'persona_id'),

    tareasPorMovimiento: ctxIndiceV18_(ctx, 'Tareas', 'movimiento_id'),

    operacionesPorId: ctxIndiceV18_(ctx, 'Operaciones', 'operacion_id'),

    movimientosPorPersona: webAgruparV18_(
      movimientos,
      'persona_id'
    )

  };

}


function webFechaZonaContextoV18_(
  fecha,
  operacionId,
  operacionesPorId,
  conHora
) {

  if (!fecha || !(fecha instanceof Date)) {
    return '';
  }

  const coincidencias =
    operacionesPorId.get(operacionId) || [];

  if (coincidencias.length > 1) {

    throw new Error(
      'Se encontraron identificadores duplicados en Operaciones'
    );

  }

  const operacion = coincidencias.length
    ? coincidencias[0].data
    : null;

  if (!operacion) {

    throw new Error(
      'No se encontró la operación.'
    );

  }

  const zona =
    operacion.zona_horaria ||
    Session.getScriptTimeZone();

  return Utilities.formatDate(
    fecha,
    zona,
    conHora
      ? 'yyyy-MM-dd HH:mm:ss'
      : 'yyyy-MM-dd'
  );

}


function webMovimientoResumenV18_(movimiento, perfil, indices) {

  const persona = ctxPorIndiceDesdeMapaV18_(
    indices.personasPorId,
    movimiento.persona_id,
    'Personas'
  );

  const tareas = (
    indices.tareasPorMovimiento.get(
      movimiento.movimiento_id
    ) || []
  ).map(registro => registro.data);

  const resumen = tareaResumenEstados_(tareas);
  const primeraBloqueada = tareas.find(t => t.estado === 'BLOQUEADA') || null;

  const equipo = webEquipoEstadoMovimientoV18_(
    movimiento,
    indices.activosPorMovimientoAlta
      ? indices.activosPorMovimientoAlta.get(movimiento.movimiento_id) || []
      : []
  );

  const misPendientes = tareas.filter(t =>
    authNormalizarEmail_(t.responsable_email) === perfil.email &&
    !tareaEsResuelta_(t.estado) &&
    !(equipo.completo && ['ON-011', 'ON-012'].includes(t.codigo_catalogo))
  ).length;

  return {

    movimiento_id: movimiento.movimiento_id,

    codigo: movimiento.codigo,

    tipo: movimiento.tipo,

    persona_id: movimiento.persona_id,

    persona: persona
      ? persona.nombre_completo
      : 'Persona no encontrada',

    operacion_id: movimiento.operacion_id,

    departamento_id: movimiento.departamento_id,

    puesto_id: movimiento.puesto_id,

    fecha_efectiva: webFechaZonaContextoV18_(
      movimiento.fecha_efectiva,
      movimiento.operacion_id,
      indices.operacionesPorId,
      false
    ),

    registrado_at: webFechaZonaContextoV18_(
      movimiento.registrado_at,
      movimiento.operacion_id,
      indices.operacionesPorId,
      true
    ),

    estado: movimiento.estado,

    ...(movimiento.tipo === 'OFFBOARDING' && salidaEfectivaV19EsMovimientoGestionado_(movimiento)
      ? { flujo_v19_gestionado: true, salida_efectiva_v19_estado: salidaEfectivaV19EstadoResumen_(movimiento) }
      : {}),


    estado_etiqueta: tareaEtiquetaMovimiento_(movimiento.estado),

    progreso: resumen.progreso,

    tareas_total: resumen.total,

    pendientes_obligatorias: resumen.pendientes_obligatorias,

    bloqueadas: resumen.bloqueadas,

    bloqueo_tarea: primeraBloqueada ? primeraBloqueada.descripcion || '' : '',

    bloqueo_motivo: primeraBloqueada ? primeraBloqueada.motivo_bloqueo || '' : '',

    mis_tareas: misPendientes,

    equipo_asignado: equipo.asignado,

    equipo_asignado_completo: equipo.completo,

    equipo_identificador_pendiente: equipo.identificador_pendiente,

    equipo_asignacion_ambigua: equipo.ambigua

  };

}


/** Estado derivado de equipo: solo cuenta un activo vigente del movimiento. */
function webEquipoEstadoMovimientoV18_(movimiento, activos) {
  const asignados = (activos || []).filter(activo =>
    activo.persona_id === movimiento.persona_id &&
    activo.movimiento_alta_id === movimiento.movimiento_id &&
    activo.estado === 'ASIGNADO' &&
    typeof ONB_TIPOS_EQUIPO !== 'undefined' &&
    ONB_TIPOS_EQUIPO.includes(activo.tipo_activo)
  );
  const completos = asignados.filter(activo => onbEquipoActivoTieneIdentificadorV18_(activo, movimiento));
  return {
    asignado: asignados.length > 0,
    completo: asignados.length === 1 && completos.length === 1,
    identificador_pendiente: asignados.length === 1 && completos.length === 0,
    ambigua: asignados.length > 1
  };
}


function ctxPorIndiceDesdeMapaV18_(indice, valor, tabla) {

  const coincidencias = indice.get(valor) || [];

  if (coincidencias.length > 1) {

    throw new Error(
      'Se encontraron identificadores duplicados en ' + tabla
    );

  }

  return coincidencias.length
    ? coincidencias[0].data
    : null;

}


function webDashboardV18_(perfil, indices, operacionesVisibles) {

  const operaciones = new Set(
    operacionesVisibles.map(op => op.operacion_id)
  );

  const movimientos = indices.movimientos
    .filter(m =>
      operaciones.has(m.operacion_id) &&
      !movEstadoTerminalV18_(m.estado)
    )
    .map(m => webMovimientoResumenV18_(m, perfil, indices));

  movimientos.sort((a, b) => {

    if (a.fecha_efectiva !== b.fecha_efectiva) {

      return a.fecha_efectiva.localeCompare(b.fecha_efectiva);

    }

    return a.codigo.localeCompare(b.codigo);

  });

  const movimientosPorId = new Map(
    movimientos.map(m => [m.movimiento_id, m])
  );

  const misTareas = indices.tareas
    .filter(t =>
      authNormalizarEmail_(t.responsable_email) === perfil.email &&
      !tareaEsResuelta_(t.estado) &&
      movimientosPorId.has(t.movimiento_id)
    )
    .map(t => {

      const mov = movimientosPorId.get(t.movimiento_id);

      return {

        tarea_id: t.tarea_id,

        movimiento_id: t.movimiento_id,

        codigo_movimiento: mov.codigo,

        persona: mov.persona,

        tipo_movimiento: mov.tipo,

        operacion_id: mov.operacion_id,

        codigo_tarea: t.codigo_catalogo,

        descripcion: t.descripcion,

        estado: t.estado,

        motivo_bloqueo: t.motivo_bloqueo || '',

        fecha_limite: webFechaZonaContextoV18_(
          t.fecha_limite,
          mov.operacion_id,
          indices.operacionesPorId,
          false
        ),

        registrado_at: mov.registrado_at,

        obligatoria: t.obligatoria === true,

        critica: t.critica_preingreso === true

      };

    })
    // Una asignación válida satisface el requisito operativo aunque una tarea
    // histórica ON-011/ON-012 haya quedado pendiente. No se altera la tarea;
    // solo se evita recomendar de nuevo una acción ya demostrada por Activos.
    .filter(t => {
      const movimiento = movimientosPorId.get(t.movimiento_id);
      return !(movimiento && movimiento.equipo_asignado_completo &&
        ['ON-011', 'ON-012'].includes(t.codigo_tarea));
    });

  misTareas.sort((a, b) => {

    const fa = a.fecha_limite || '9999';

    const fb = b.fecha_limite || '9999';

    return fa.localeCompare(fb);

  });

  return {

    movimientos: movimientos,

    mis_tareas: misTareas,

    resumen: {

      movimientos_abiertos: movimientos.length,

      mis_tareas_pendientes: misTareas.length,

      bloqueadas: movimientos.reduce(
        (total, movimiento) => total + movimiento.bloqueadas,
        0
      ),

      onboardings: movimientos.filter(m => m.tipo === 'ONBOARDING').length,

      offboardings: movimientos.filter(m => m.tipo === 'OFFBOARDING').length

    }

  };

}


function webPersonasActivasV18_(indices, operacionesVisibles) {

  const operaciones = new Set(
    operacionesVisibles.map(op => op.operacion_id)
  );

  const personasActivas = indices.personas.filter(
    persona => persona.estado_laboral === 'ACTIVO'
  );

  const resultado = [];

  personasActivas.forEach(persona => {

    const dePersona = indices.movimientosPorPersona.get(
      persona.persona_id
    ) || [];

    const abierto = dePersona.some(m =>
      !movEstadoTerminalV18_(m.estado)
    );

    if (abierto) {
      return;
    }

    const ordenados = dePersona.slice().sort((a, b) => {

      const ta = a.registrado_at instanceof Date
        ? a.registrado_at.getTime()
        : 0;

      const tb = b.registrado_at instanceof Date
        ? b.registrado_at.getTime()
        : 0;

      return tb - ta;

    });

    const contexto = ordenados.find(m =>
      operaciones.has(m.operacion_id)
    );

    if (!contexto) {
      return;
    }

    resultado.push({

      persona_id: persona.persona_id,

      nombre_completo: persona.nombre_completo,

      correo_corporativo: persona.correo_corporativo || '',

      operacion_id: contexto.operacion_id,

      departamento_id: contexto.departamento_id,

      puesto_id: contexto.puesto_id,

      perfil: contexto.perfil

    });

  });

  return resultado.sort((a, b) =>
    a.nombre_completo.localeCompare(b.nombre_completo)
  );

}


function webResponsablesContextoV18_(operacionId, rol, usuarios, permisos) {

  const autorizados = new Set(
    permisos
      .filter(p =>
        p.rol === rol &&
        (
          p.operacion_id === '*' ||
          p.operacion_id === operacionId
        )
      )
      .map(p => authNormalizarEmail_(p.email))
  );

  return usuarios
    .filter(u =>
      u.activo === true &&
      autorizados.has(authNormalizarEmail_(u.email))
    )
    .map(u => ({

      email: authNormalizarEmail_(u.email),

      nombre: u.nombre || u.email

    }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre));

}


function webDashboardRespuestaV18_(ctx, perfil) {

  const operaciones = authOperacionesVisiblesContextoV18_(perfil, ctx);

  const indices = webIndiceOperativoV18_(ctx);

  return {

    ok: true,

    dashboard: webDashboardV18_(perfil, indices, operaciones),

    personas_activas: webPersonasActivasV18_(indices, operaciones)

  };

}


function webBootstrapRespuestaV18_(ctx, perfil) {

  const operaciones = authOperacionesVisiblesContextoV18_(perfil, ctx);

  const catalogos = ctxLeerTablaV18_(ctx, 'Catalogos')
    .filter(c => c.activo === true);

  const departamentos = catalogos
    .filter(c => c.tipo === 'DEPARTAMENTO')
    .map(c => ({

      codigo: c.codigo,

      nombre: c.nombre

    }));

  const puestos = catalogos
    .filter(c => c.tipo === 'PUESTO')
    .map(c => ({

      codigo: c.codigo,

      nombre: c.nombre,

      departamento_id: c.codigo_padre

    }));

  const sistemas = ctxLeerTablaV18_(ctx, 'Sistemas')
    .filter(s => s.activo === true)
    .map(s => ({

      sistema_id: s.sistema_id,

      nombre: s.nombre,

      administracion: s.administracion

    }));

  const usuarios = ctxLeerTablaV18_(ctx, 'Usuarios');

  const permisos = ctxLeerTablaV18_(ctx, 'Permisos');

  const responsables = {};

  operaciones.forEach(op => {

    responsables[op.operacion_id] = {

      RRHH: webResponsablesContextoV18_(
        op.operacion_id,
        'RRHH',
        usuarios,
        permisos
      ),

      IT: webResponsablesContextoV18_(
        op.operacion_id,
        'IT',
        usuarios,
        permisos
      ),

      GERENCIA: webResponsablesContextoV18_(
        op.operacion_id,
        'GERENCIA',
        usuarios,
        permisos
      )

    };

  });

  const reglasVariables = procedimientosV19FlagActivo_(ctx)
    ? operaciones.filter(op => {
        const regla = procedimientosV19ResolverResponsableContexto_(ctx, op.operacion_id, 'SOLICITAR_BAJA_EXTERNA');
        return regla.seleccion_manual || regla.rol === 'VARIABLE';
      }).map(op => op.operacion_id)
    : ctxLeerTablaV18_(ctx, 'ReglasResponsables')
      .filter(r => !r.alcance_tipo && !r.alcance_id && r.accion === 'SOLICITAR_BAJA_EXTERNA' &&
        (r.seleccion_manual === true || r.rol_responsable === 'VARIABLE'))
      .map(r => r.operacion_id);

  const puedeCrear = operaciones.some(op =>
    authTienePermisoContextoV18_(perfil, 'RRHH', op.operacion_id, ctx) ||
    authTienePermisoContextoV18_(perfil, 'ADMIN', op.operacion_id, ctx)
  );

  const indices = webIndiceOperativoV18_(ctx);

  return {

    ok: true,

    version: WEB_VERSION,

    usuario: {

      email: perfil.email,

      nombre: perfil.nombre,

      roles: perfil.roles,

      permisos: perfil.permisos,

      admin_global: webEsAdminGlobal_(perfil)

    },

    capacidades: {

      crear_movimientos: puedeCrear

    },

    operaciones: operaciones,

    departamentos: departamentos,

    puestos: puestos,

    sistemas: sistemas,

    responsables: responsables,

    operaciones_baja_variable: reglasVariables,

    personas_activas: webPersonasActivasV18_(indices, operaciones),

    dashboard: webDashboardV18_(perfil, indices, operaciones)

  };

}


function webDiagnosticarLecturasV18_(flujo) {

  if (!['DASHBOARD', 'BOOTSTRAP'].includes(flujo)) {

    throw new Error(
      'Flujo de diagnóstico inválido.'
    );

  }

  const ctx = ctxCrearV18_({

    metricas: true

  });

  const perfil = authPerfilContextoV18_(ctx);

  if (flujo === 'DASHBOARD') {

    webDashboardRespuestaV18_(ctx, perfil);

  } else {

    webBootstrapRespuestaV18_(ctx, perfil);

  }

  const metricas = ctxMetricasV18_(ctx);

  const tableLoads = {};

  Object.keys(metricas.tables).forEach(tabla => {

    tableLoads[tabla] = metricas.tables[tabla].loads;

  });

  return {

    flujo: flujo,

    tableLoads: tableLoads,

    rangeReads: metricas.rangeReads,

    sheetGets: metricas.sheetGets,

    spreadsheetGets: metricas.spreadsheetGets,

    headerReads: metricas.headerReads,

    tableReads: metricas.tableReads

  };

}
