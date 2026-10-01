/**
 * Pruebas puras de dashboard/bootstrap V1.8 con hojas en memoria.
 * No se conecta a SpreadsheetApp ni escribe datos reales.
 */

function pruebaDashboardBootstrapV18Pura() {

  const contexto = webTestContextoV18_(webTestDatosV18_(4), true);

  const perfil = authConstruirPerfilContextoV18_(
    contexto,
    'local@ejemplo.test'
  );

  const respuestaDashboard = webDashboardRespuestaV18_(
    contexto,
    perfil
  );

  const esperado = webTestDashboardLegacyV173_(
    perfil,
    contexto.tables.Movimientos,
    contexto.tables.Personas,
    contexto.tables.Tareas,
    contexto.tables.Operaciones,
    [
      { operacion_id: 'SV1' },
      { operacion_id: 'SV2' }
    ]
  );

  webTestAssertV18_(
    JSON.stringify(respuestaDashboard.dashboard) === JSON.stringify(esperado),
    'El dashboard V1.8 debe conservar el resultado funcional V1.7.3. ' +
    'Actual: ' + JSON.stringify(respuestaDashboard.dashboard) +
    ' Esperado: ' + JSON.stringify(esperado)
  );

  webTestAssertV18_(
    Object.keys(respuestaDashboard).join(',') ===
      'ok,dashboard,personas_activas',
    'La respuesta pública de dashboard debe conservar sus campos y orden.'
  );

  const metricasDashboard = ctxMetricasV18_(contexto);

  ['Movimientos', 'Personas', 'Tareas', 'Operaciones'].forEach(tabla => {

    webTestAssertV18_(
      metricasDashboard.tables[tabla].loads === 1,
      'Dashboard carga ' + tabla + ' una vez.'
    );

  });

  const grande = webTestContextoV18_(webTestDatosV18_(30), true);

  const perfilGrande = authConstruirPerfilContextoV18_(
    grande,
    'local@ejemplo.test'
  );

  webDashboardRespuestaV18_(grande, perfilGrande);

  const cargasGrandes = ctxMetricasV18_(grande).tables;

  ['Movimientos', 'Personas', 'Tareas', 'Operaciones'].forEach(tabla => {

    webTestAssertV18_(
      cargasGrandes[tabla].loads === 1,
      'Aumentar movimientos no debe aumentar cargas de ' + tabla + '.'
    );

  });

  const perfilLocal = authConstruirPerfilContextoV18_(
    contexto,
    'local@ejemplo.test'
  );

  const visiblesLocal = authOperacionesVisiblesContextoV18_(
    perfilLocal,
    contexto
  );

  webTestAssertV18_(
    visiblesLocal.map(op => op.operacion_id).join(',') === 'SV1,SV2',
    'Operaciones visibles deben seguir el conjunto de todos los roles asignados.'
  );

  webTestAssertV18_(
    authTienePermisoContextoV18_(perfilLocal, 'RRHH', 'SV1', contexto),
    'Debe conservar el rol local en la operación asignada.'
  );

  webTestAssertV18_(
    !authTienePermisoContextoV18_(perfilLocal, 'RRHH', 'SV2', contexto),
    'No debe ampliar el permiso local a otra operación.'
  );

  const perfilGlobal = authConstruirPerfilContextoV18_(
    contexto,
    'global@ejemplo.test'
  );

  const visiblesGlobal = authOperacionesVisiblesContextoV18_(
    perfilGlobal,
    contexto
  );

  webTestAssertV18_(
    visiblesGlobal.map(op => op.operacion_id).join(',') === 'SV1,SV2',
    'El permiso global debe incluir todas las operaciones activas.'
  );

  webTestAssertV18_(
    authTienePermisoContextoV18_(perfilGlobal, 'RRHH', 'SV2', contexto),
    'ADMIN global conserva la autorización global existente.'
  );

  webTestAssertV18_(
    !authTienePermisoContextoV18_(perfilGlobal, 'RRHH', 'OFF', contexto),
    'El permiso global no debe incluir operaciones desactivadas.'
  );

  webTestAssertV18_(
    !visiblesGlobal.some(op => op.operacion_id === 'OFF'),
    'La operación inactiva debe quedar excluida.'
  );

  const tareasIndex = ctxIndiceV18_(contexto, 'Tareas', 'movimiento_id');

  webTestAssertV18_(
    (tareasIndex.get('MOV-SIN-TAREAS') || []).length === 0,
    'El movimiento sin tareas debe tener agrupación vacía.'
  );

  const movimientoSinPersona = contexto.tables.Movimientos.find(
    m => m.movimiento_id === 'MOV-SIN-PERSONA'
  );

  const resumenSinPersona = webMovimientoResumenV18_(
    movimientoSinPersona,
    perfilLocal,
    webIndiceOperativoV18_(contexto)
  );

  webTestAssertV18_(
    resumenSinPersona.persona === 'Persona no encontrada',
    'Debe conservar el texto para persona inexistente.'
  );

  webTestAssertV18_(
    resumenSinPersona.tareas_total === 0 &&
      resumenSinPersona.progreso === 0 &&
      resumenSinPersona.mis_tareas === 0,
    'Movimiento sin tareas debe conservar resumen vacío.'
  );

  const indices = webIndiceOperativoV18_(contexto);

  webTestAssertV18_(
    webFechaZonaContextoV18_(
      new Date('2026-10-01T03:30:00Z'),
      'SV1',
      indices.operacionesPorId,
      false
    ) === '2026-09-30',
    'La fecha debe usar la zona horaria de la operación.'
  );

  webTestAssertV18_(
    JSON.stringify(webResponsablesContextoV18_(
      'SV1',
      'RRHH',
      contexto.tables.Usuarios,
      contexto.tables.Permisos
    )) === JSON.stringify([
      { email: 'global@ejemplo.test', nombre: 'Global' },
      { email: 'local@ejemplo.test', nombre: 'Local' }
    ]),
    'Los responsables locales/globales deben coincidir con las reglas V1.7.3.'
  );

  const contextoBootstrap = webTestContextoV18_(
    webTestDatosV18_(4),
    true
  );

  const perfilBootstrap = authConstruirPerfilContextoV18_(
    contextoBootstrap,
    'local@ejemplo.test'
  );

  const bootstrap = webBootstrapRespuestaV18_(
    contextoBootstrap,
    perfilBootstrap
  );

  const dashboardBootstrapEsperado = webTestDashboardLegacyV173_(
    perfilBootstrap,
    contextoBootstrap.tables.Movimientos,
    contextoBootstrap.tables.Personas,
    contextoBootstrap.tables.Tareas,
    contextoBootstrap.tables.Operaciones,
    [
      { operacion_id: 'SV1' },
      { operacion_id: 'SV2' }
    ]
  );

  const responsablesGlobales = [
    { email: 'global@ejemplo.test', nombre: 'Global' }
  ];

  const bootstrapEsperado = {

    ok: true,

    version: WEB_VERSION,

    usuario: {

      email: 'local@ejemplo.test',

      nombre: 'Local',

      roles: ['RRHH', 'IT'],

      permisos: [
        { rol: 'RRHH', operacion_id: 'SV1' },
        { rol: 'IT', operacion_id: 'SV2' }
      ],

      admin_global: false

    },

    capacidades: {

      crear_movimientos: true

    },

    operaciones: [
      { operacion_id: 'SV1', nombre: 'Local', pais: 'SV' },
      { operacion_id: 'SV2', nombre: 'Global', pais: 'US' }
    ],

    departamentos: [
      { codigo: 'VENTAS', nombre: 'Ventas' }
    ],

    puestos: [
      { codigo: 'VENDEDOR', nombre: 'Vendedor', departamento_id: 'VENTAS' }
    ],

    sistemas: [
      { sistema_id: 'CORREO', nombre: 'Correo', administracion: 'EXTERNO' }
    ],

    responsables: {

      SV1: {

        RRHH: [
          { email: 'global@ejemplo.test', nombre: 'Global' },
          { email: 'local@ejemplo.test', nombre: 'Local' }
        ],

        IT: responsablesGlobales,

        GERENCIA: responsablesGlobales

      },

      SV2: {

        RRHH: responsablesGlobales,

        IT: [
          { email: 'global@ejemplo.test', nombre: 'Global' },
          { email: 'local@ejemplo.test', nombre: 'Local' }
        ],

        GERENCIA: responsablesGlobales

      }

    },

    operaciones_baja_variable: ['SV1'],

    personas_activas: [],

    dashboard: dashboardBootstrapEsperado

  };

  webTestAssertV18_(
    JSON.stringify(bootstrap) === JSON.stringify(bootstrapEsperado),
    'El bootstrap V1.8 debe conservar campos y valores funcionales V1.7.3.'
  );

  const metricasBootstrap = ctxMetricasV18_(contextoBootstrap);

  [
    'Operaciones',
    'Catalogos',
    'Sistemas',
    'ReglasResponsables',
    'Usuarios',
    'Permisos',
    'Personas',
    'Movimientos',
    'Tareas'
  ].forEach(tabla => {

    webTestAssertV18_(
      metricasBootstrap.tables[tabla].loads === 1,
      'Bootstrap carga ' + tabla + ' una vez.'
    );

  });

  webTestAssertV18_(
    bootstrap.operaciones.map(op => op.operacion_id).join(',') === 'SV1,SV2',
    'Bootstrap debe conservar el alcance local de operaciones.'
  );

  webTestAssertV18_(
    bootstrap.responsables.SV1.RRHH.length === 2 &&
      bootstrap.responsables.SV1.IT.length === 1 &&
      bootstrap.responsables.SV1.GERENCIA.length === 1,
    'Bootstrap debe preservar los grupos de responsables.'
  );

  const contextoDiagnostico = webTestContextoV18_(
    webTestDatosV18_(2),
    true
  );

  const perfilDiagnostico = authConstruirPerfilContextoV18_(
    contextoDiagnostico,
    'local@ejemplo.test'
  );

  webDiagnosticarRespuestaContextoV18_(
    'DASHBOARD',
    contextoDiagnostico,
    perfilDiagnostico
  );

  const cargasDiagnostico = ctxMetricasV18_(contextoDiagnostico).tables;

  webTestAssertV18_(
    cargasDiagnostico.Movimientos.loads === 1 &&
      cargasDiagnostico.Personas.loads === 1 &&
      cargasDiagnostico.Tareas.loads === 1 &&
      cargasDiagnostico.Operaciones.loads === 1,
    'El diagnóstico debe medir el mismo builder productivo.'
  );

  return {

    ok: true,

    pruebas: [
      'dashboard contra referencia V1.7.3',
      'cargas constantes al crecer movimientos',
      'permisos locales y globales con operación activa',
      'operación desactivada',
      'movimiento sin persona ni tareas',
      'lookup de zona horaria desde operaciones',
      'responsables desde snapshots precargados',
      'bootstrap con una carga por tabla',
      'diagnóstico estructural sobre builder compartido'
    ]

  };

}


function webDiagnosticarRespuestaContextoV18_(flujo, ctx, perfil) {

  if (flujo === 'DASHBOARD') {
    return webDashboardRespuestaV18_(ctx, perfil);
  }

  return webBootstrapRespuestaV18_(ctx, perfil);

}


function webTestPerfilV18_() {

  return {

    email: 'local@ejemplo.test',

    nombre: 'Local',

    roles: ['RRHH'],

    permisos: [
      { rol: 'RRHH', operacion_id: 'SV1' }
    ]

  };

}


function webTestDatosV18_(cantidadMovimientos) {

  const datos = {};

  Object.keys(DB).forEach(tabla => {

    datos[tabla] = [DB[tabla]];

  });

  datos.Operaciones.push(
    webTestRegistroV18_('Operaciones', {
      operacion_id: 'SV1',
      pais: 'SV',
      nombre: 'Local',
      zona_horaria: 'America/El_Salvador',
      activa: true
    }),
    webTestRegistroV18_('Operaciones', {
      operacion_id: 'SV2',
      pais: 'US',
      nombre: 'Global',
      zona_horaria: 'America/New_York',
      activa: true
    }),
    webTestRegistroV18_('Operaciones', {
      operacion_id: 'OFF',
      pais: 'SV',
      nombre: 'Inactiva',
      zona_horaria: 'America/El_Salvador',
      activa: false
    })
  );

  datos.Usuarios.push(
    webTestRegistroV18_('Usuarios', {
      email: 'local@ejemplo.test',
      nombre: 'Local',
      activo: true
    }),
    webTestRegistroV18_('Usuarios', {
      email: 'global@ejemplo.test',
      nombre: 'Global',
      activo: true
    }),
    webTestRegistroV18_('Usuarios', {
      email: 'disabled@ejemplo.test',
      nombre: 'Inactivo',
      activo: false
    })
  );

  datos.Permisos.push(
    webTestRegistroV18_('Permisos', {
      email: 'local@ejemplo.test',
      rol: 'RRHH',
      operacion_id: 'SV1'
    }),
    webTestRegistroV18_('Permisos', {
      email: 'local@ejemplo.test',
      rol: 'IT',
      operacion_id: 'SV2'
    }),
    webTestRegistroV18_('Permisos', {
      email: 'local@ejemplo.test',
      rol: 'GERENCIA',
      operacion_id: 'OFF'
    }),
    webTestRegistroV18_('Permisos', {
      email: 'global@ejemplo.test',
      rol: 'ADMIN',
      operacion_id: '*'
    }),
    webTestRegistroV18_('Permisos', {
      email: 'global@ejemplo.test',
      rol: 'RRHH',
      operacion_id: '*'
    }),
    webTestRegistroV18_('Permisos', {
      email: 'global@ejemplo.test',
      rol: 'IT',
      operacion_id: '*'
    }),
    webTestRegistroV18_('Permisos', {
      email: 'global@ejemplo.test',
      rol: 'GERENCIA',
      operacion_id: '*'
    }),
    webTestRegistroV18_('Permisos', {
      email: 'disabled@ejemplo.test',
      rol: 'RRHH',
      operacion_id: 'SV1'
    })
  );

  datos.Catalogos.push(
    webTestRegistroV18_('Catalogos', {
      tipo: 'DEPARTAMENTO',
      codigo: 'VENTAS',
      nombre: 'Ventas',
      codigo_padre: '',
      activo: true
    }),
    webTestRegistroV18_('Catalogos', {
      tipo: 'PUESTO',
      codigo: 'VENDEDOR',
      nombre: 'Vendedor',
      codigo_padre: 'VENTAS',
      activo: true
    })
  );

  datos.Sistemas.push(
    webTestRegistroV18_('Sistemas', {
      sistema_id: 'CORREO',
      nombre: 'Correo',
      administracion: 'EXTERNO',
      activo: true
    })
  );

  datos.ReglasResponsables.push(
    webTestRegistroV18_('ReglasResponsables', {
      operacion_id: 'SV1',
      accion: 'SOLICITAR_BAJA_EXTERNA',
      rol_responsable: 'VARIABLE',
      seleccion_manual: true
    })
  );

  datos.Personas.push(
    webTestRegistroV18_('Personas', {
      persona_id: 'P-1',
      nombre_completo: 'Persona 1',
      correo_corporativo: '',
      estado_laboral: 'ACTIVO'
    })
  );

  datos.Movimientos.push(
    webTestRegistroV18_('Movimientos', {
      movimiento_id: 'MOV-SIN-TAREAS',
      codigo: 'ONB-2026-0001',
      persona_id: 'P-1',
      tipo: 'ONBOARDING',
      operacion_id: 'SV1',
      departamento_id: 'VENTAS',
      puesto_id: 'VENDEDOR',
      fecha_efectiva: new Date('2026-10-01T03:30:00Z'),
      registrado_at: new Date('2026-09-01T12:00:00Z'),
      estado: 'NUEVO'
    }),
    webTestRegistroV18_('Movimientos', {
      movimiento_id: 'MOV-SIN-PERSONA',
      codigo: 'ONB-2026-0002',
      persona_id: 'NO-EXISTE',
      tipo: 'ONBOARDING',
      operacion_id: 'SV1',
      departamento_id: 'VENTAS',
      puesto_id: 'VENDEDOR',
      fecha_efectiva: new Date('2026-10-02T03:30:00Z'),
      registrado_at: new Date('2026-09-02T12:00:00Z'),
      estado: 'NUEVO'
    })
  );

  for (let i = 0; i < cantidadMovimientos; i++) {

    const movimientoId = 'MOV-' + i;

    const personaId = 'PX-' + i;

    datos.Personas.push(
      webTestRegistroV18_('Personas', {
        persona_id: personaId,
        nombre_completo: 'Persona ' + i,
        estado_laboral: 'PREINGRESO'
      })
    );

    datos.Movimientos.push(
      webTestRegistroV18_('Movimientos', {
        movimiento_id: movimientoId,
        codigo: 'ONB-2026-' + String(i + 10).padStart(4, '0'),
        persona_id: personaId,
        tipo: 'ONBOARDING',
        operacion_id: i % 2 ? 'SV1' : 'SV2',
        departamento_id: 'VENTAS',
        puesto_id: 'VENDEDOR',
        fecha_efectiva: new Date('2026-10-03T12:00:00Z'),
        registrado_at: new Date('2026-09-03T12:00:00Z'),
        estado: 'PREPARACION'
      })
    );

    datos.Tareas.push(
      webTestRegistroV18_('Tareas', {
        tarea_id: 'T-' + i,
        movimiento_id: movimientoId,
        codigo_catalogo: 'ON-TEST',
        descripcion: 'Preparar acceso',
        categoria: 'IT',
        responsable_email: 'local@ejemplo.test',
        obligatoria: true,
        critica_preingreso: i === 1,
        estado: i === 1 ? 'BLOQUEADA' : 'PENDIENTE',
        fecha_limite: new Date('2026-10-02T12:00:00Z')
      })
    );

  }

  return datos;

}


function webTestRegistroV18_(tabla, valores) {

  const registro = {};

  DB[tabla].forEach(campo => {
    registro[campo] = '';
  });

  Object.keys(valores).forEach(campo => {
    registro[campo] = valores[campo];
  });

  return DB[tabla].map(campo => registro[campo]);

}


function webTestContextoV18_(datos, metricas) {

  const hojas = {};

  Object.keys(datos).forEach(tabla => {

    hojas[tabla] = webTestHojaV18_(datos[tabla]);

  });

  const spreadsheet = {

    getSheetByName: nombre => hojas[nombre] || null

  };

  return ctxCrearV18_({

    metricas: metricas === true,

    spreadsheetFactory: () => spreadsheet

  });

}


function webTestHojaV18_(valores) {

  const matriz = valores.map(fila => fila.slice());

  return {

    getMaxColumns: () => matriz[0].length,

    getMaxRows: () => Math.max(matriz.length, 10),

    getLastRow: () => {

      for (let i = matriz.length - 1; i >= 0; i--) {

        if (matriz[i].some(valor => valor !== '' && valor != null)) {
          return i + 1;
        }

      }

      return 0;

    },

    getRange: (fila, columna, alto, ancho) => ({

      getValues: () => {

        const salida = [];

        for (let y = 0; y < alto; y++) {

          const filaValores = [];

          for (let x = 0; x < ancho; x++) {

            filaValores.push(
              matriz[fila - 1 + y] &&
              matriz[fila - 1 + y][columna - 1 + x] !== undefined
                ? matriz[fila - 1 + y][columna - 1 + x]
                : ''
            );

          }

          salida.push(filaValores);

        }

        return salida;

      }

    })

  };

}


function webTestDashboardLegacyV173_(
  perfil,
  movimientosDatos,
  personasDatos,
  tareasDatos,
  operacionesDatos,
  operacionesVisibles
) {

  const operaciones = new Set(
    operacionesVisibles.map(op => op.operacion_id)
  );

  const movimientos = movimientosDatos
    .filter(m =>
      operaciones.has(m.operacion_id) &&
      m.estado !== 'COMPLETADO' &&
      m.estado !== 'CANCELADO'
    )
    .map(m => {

      const persona = personasDatos.find(
        p => p.persona_id === m.persona_id
      ) || null;

      const tareas = tareasDatos.filter(
        tarea => tarea.movimiento_id === m.movimiento_id
      );

      const resumen = tareaResumenEstados_(tareas);

      const operacion = operacionesDatos.find(
        op => op.operacion_id === m.operacion_id
      );

      return {

        movimiento_id: m.movimiento_id,

        codigo: m.codigo,

        tipo: m.tipo,

        persona_id: m.persona_id,

        persona: persona
          ? persona.nombre_completo
          : 'Persona no encontrada',

        operacion_id: m.operacion_id,

        departamento_id: m.departamento_id,

        puesto_id: m.puesto_id,

        fecha_efectiva: webTestFechaLegacyV173_(
          m.fecha_efectiva,
          operacion,
          false
        ),

        estado: m.estado,

        estado_etiqueta: tareaEtiquetaMovimiento_(m.estado),

        progreso: resumen.progreso,

        tareas_total: resumen.total,

        pendientes_obligatorias: resumen.pendientes_obligatorias,

        bloqueadas: resumen.bloqueadas,

        mis_tareas: tareas.filter(tarea =>
          authNormalizarEmail_(tarea.responsable_email) === perfil.email &&
          !tareaEsResuelta_(tarea.estado)
        ).length

      };

    });

  movimientos.sort((a, b) => {

    if (a.fecha_efectiva !== b.fecha_efectiva) {
      return a.fecha_efectiva.localeCompare(b.fecha_efectiva);
    }

    return a.codigo.localeCompare(b.codigo);

  });

  const movimientosPorId = new Map(
    movimientos.map(m => [m.movimiento_id, m])
  );

  const misTareas = tareasDatos
    .filter(tarea =>
      authNormalizarEmail_(tarea.responsable_email) === perfil.email &&
      !tareaEsResuelta_(tarea.estado) &&
      movimientosPorId.has(tarea.movimiento_id)
    )
    .map(tarea => {

      const movimiento = movimientosPorId.get(tarea.movimiento_id);

      const operacion = operacionesDatos.find(
        op => op.operacion_id === movimiento.operacion_id
      );

      return {

        tarea_id: tarea.tarea_id,

        movimiento_id: tarea.movimiento_id,

        codigo_movimiento: movimiento.codigo,

        persona: movimiento.persona,

        tipo_movimiento: movimiento.tipo,

        operacion_id: movimiento.operacion_id,

        codigo_tarea: tarea.codigo_catalogo,

        descripcion: tarea.descripcion,

        estado: tarea.estado,

        fecha_limite: webTestFechaLegacyV173_(
          tarea.fecha_limite,
          operacion,
          false
        ),

        obligatoria: tarea.obligatoria === true,

        critica: tarea.critica_preingreso === true

      };

    });

  misTareas.sort((a, b) =>
    (a.fecha_limite || '9999').localeCompare(b.fecha_limite || '9999')
  );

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


function webTestFechaLegacyV173_(fecha, operacion, conHora) {

  if (!fecha || !(fecha instanceof Date)) {
    return '';
  }

  if (!operacion) {
    throw new Error('No se encontró la operación.');
  }

  const zona = operacion.zona_horaria || Session.getScriptTimeZone();

  return Utilities.formatDate(
    fecha,
    zona,
    conHora ? 'yyyy-MM-dd HH:mm:ss' : 'yyyy-MM-dd'
  );

}


function webTestAssertV18_(condicion, mensaje) {

  if (!condicion) {
    throw new Error(mensaje);
  }

}
