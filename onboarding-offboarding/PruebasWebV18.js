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

  const movimientoBloqueadoDashboard = respuestaDashboard.dashboard.movimientos.find(m => m.movimiento_id === 'MOV-1');
  webTestAssertV18_(movimientoBloqueadoDashboard && movimientoBloqueadoDashboard.bloqueo_tarea === 'Preparar acceso' &&
    movimientoBloqueadoDashboard.bloqueo_motivo === 'Esperando confirmación del sistema.',
    'Dashboard expone tarea bloqueada y motivo desde la carga agrupada');
  webTestAssertV18_(respuestaDashboard.dashboard.mis_tareas.some(t => t.movimiento_id === 'MOV-1' &&
    t.estado === 'BLOQUEADA' && t.motivo_bloqueo === 'Esperando confirmación del sistema.'),
    'La lista de tareas del dashboard incluye el motivo bloqueado sin consultas individuales');

  webTestAssertV18_(
    Object.keys(respuestaDashboard).join(',') ===
      'ok,dashboard,personas_activas',
    'La respuesta pública de dashboard debe conservar sus campos y orden.'
  );

  const datosEquipoDashboard = webTestDatosV18_(1);
  datosEquipoDashboard.Tareas.push(webTestRegistroV18_('Tareas', {
    tarea_id: 'T-EQ-PENDIENTE', movimiento_id: 'MOV-0', codigo_catalogo: 'ON-011',
    descripcion: 'Asignar equipo', responsable_email: 'local@ejemplo.test',
    obligatoria: true, estado: 'PENDIENTE'
  }));
  datosEquipoDashboard.Activos.push(webTestRegistroV18_('Activos', {
    asignacion_id: 'AS-EQ-DASH', persona_id: 'PX-0', tipo_activo: 'LAPTOP',
    identificador: 'LT-TEST-001', movimiento_alta_id: 'MOV-0', estado: 'ASIGNADO'
  }));
  const contextoEquipoDashboard = webTestContextoV18_(datosEquipoDashboard, true);
  const perfilEquipoDashboard = authConstruirPerfilContextoV18_(contextoEquipoDashboard, 'local@ejemplo.test');
  const dashboardEquipo = webDashboardRespuestaV18_(contextoEquipoDashboard, perfilEquipoDashboard).dashboard;
  const movimientoEquipo = dashboardEquipo.movimientos.find(m => m.movimiento_id === 'MOV-0');
  webTestAssertV18_(movimientoEquipo.equipo_asignado_completo === true && movimientoEquipo.mis_tareas === 1 &&
    dashboardEquipo.mis_tareas.filter(t => t.movimiento_id === 'MOV-0' && t.codigo_tarea === 'ON-011').length === 0,
    'Activo vigente y completo excluye ON-011 histórico de la cola de acciones sin cambiar la tarea');

  const metricasDashboard = ctxMetricasV18_(contexto);

  ['Movimientos', 'Personas', 'Tareas', 'Operaciones', 'Activos'].forEach(tabla => {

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

  ['Movimientos', 'Personas', 'Tareas', 'Operaciones', 'Activos'].forEach(tabla => {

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
    webFechaZonaContextoV18_(
      new Date('2026-10-13T05:30:00Z'),
      'SV1',
      indices.operacionesPorId,
      true
    ) === '2026-10-12 23:30:00',
    'El timestamp de registro debe serializarse en la zona local de operación antes de comparar vencimientos.'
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

  const datosVacios = webTestDatosV18_(0);
  ['Personas', 'Movimientos', 'Tareas', 'Activos'].forEach(tabla => { datosVacios[tabla] = [DB[tabla]]; });
  const contextoVacio = webTestContextoV18_(datosVacios, true);
  const perfilVacio = authConstruirPerfilContextoV18_(contextoVacio, 'local@ejemplo.test');
  const dashboardVacio = webDashboardRespuestaV18_(contextoVacio, perfilVacio);
  const bootstrapVacio = webBootstrapRespuestaV18_(contextoVacio, perfilVacio);
  webTestAssertV18_(dashboardVacio.ok && dashboardVacio.dashboard.movimientos.length === 0 &&
    dashboardVacio.dashboard.mis_tareas.length === 0 && dashboardVacio.personas_activas.length === 0,
  'dashboard y selector de offboarding toleran Personas/Movimientos/Tareas vacíos');
  webTestAssertV18_(bootstrapVacio.ok && bootstrapVacio.personas_activas.length === 0 &&
    bootstrapVacio.dashboard.resumen.movimientos_abiertos === 0,
  'bootstrap de Web App funciona con una base operativa recién limpiada');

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
        motivo_bloqueo: i === 1 ? 'Esperando confirmación del sistema.' : '',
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
      const primeraBloqueada = tareas.find(tarea => tarea.estado === 'BLOQUEADA') || null;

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

        registrado_at: webTestFechaLegacyV173_(m.registrado_at, operacion, true),

        estado: m.estado,

        estado_etiqueta: tareaEtiquetaMovimiento_(m.estado),

        progreso: resumen.progreso,

        tareas_total: resumen.total,

        pendientes_obligatorias: resumen.pendientes_obligatorias,

        bloqueadas: resumen.bloqueadas,

        bloqueo_tarea: primeraBloqueada ? primeraBloqueada.descripcion || '' : '',

        bloqueo_motivo: primeraBloqueada ? primeraBloqueada.motivo_bloqueo || '' : '',

        mis_tareas: tareas.filter(tarea =>
          authNormalizarEmail_(tarea.responsable_email) === perfil.email &&
          !tareaEsResuelta_(tarea.estado)
        ).length,

        equipo_asignado: false,
        equipo_asignado_completo: false,
        equipo_identificador_pendiente: false,
        equipo_asignacion_ambigua: false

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

        motivo_bloqueo: tarea.motivo_bloqueo || '',

        fecha_limite: webTestFechaLegacyV173_(
          tarea.fecha_limite,
          operacion,
          false
        ),

        registrado_at: movimiento.registrado_at,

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


function pruebaDetalleMovimientoV18Pura() {
  const datos = webTestDatosV18_(0);
  const fechaEfectiva = new Date('2026-10-01T03:30:00Z');

  datos.Movimientos.push(
    webTestRegistroV18_('Movimientos', {
      movimiento_id: 'MOV-DETALLE',
      codigo: 'ONB-DETALLE',
      persona_id: 'P-1',
      tipo: 'ONBOARDING',
      operacion_id: 'SV1',
      departamento_id: 'VENTAS',
      puesto_id: 'VENDEDOR',
      perfil: 'OPERATIVO',
      jefatura_email: 'jefatura@example.test',
      rrhh_email: 'rrhh@example.test',
      it_email: 'it@example.test',
      fecha_efectiva: fechaEfectiva,
      registrado_at: new Date('2026-10-13T05:30:00Z'),
      estado: 'PREPARACION',
      ticket_referencia: '',
      observaciones: ''
    }),
    webTestRegistroV18_('Movimientos', {
      movimiento_id: 'MOV-DETALLE-OFF',
      codigo: 'OFF-DETALLE',
      persona_id: 'P-1',
      tipo: 'OFFBOARDING',
      operacion_id: 'SV1',
      departamento_id: 'VENTAS',
      puesto_id: 'VENDEDOR',
      fecha_efectiva: new Date('2026-10-02T03:30:00Z'),
      estado: 'EN_BAJA',
      ticket_referencia: 'TK-1',
      observaciones: 'nota de baja'
    })
  );

  datos.Tareas.push(
    webTestRegistroV18_('Tareas', {
      tarea_id: 'T-DET-2',
      movimiento_id: 'MOV-DETALLE',
      codigo_catalogo: 'ON-2',
      descripcion: 'Segunda tarea',
      categoria: 'IT',
      fecha_limite: new Date('2026-10-02T03:30:00Z'),
      obligatoria: true,
      estado: 'COMPLETADA',
      creado_at: new Date('2026-09-29T15:00:00Z'),
      completado_at: new Date('2026-09-30T15:30:00Z')
    }),
    webTestRegistroV18_('Tareas', {
      tarea_id: 'T-DET-1',
      movimiento_id: 'MOV-DETALLE',
      codigo_catalogo: 'ON-1',
      descripcion: 'Primera tarea',
      categoria: 'RRHH',
      fecha_limite: new Date('2026-10-01T03:30:00Z'),
      obligatoria: true,
      estado: 'PENDIENTE',
      creado_at: new Date('2026-09-28T15:00:00Z')
    }),
    webTestRegistroV18_('Tareas', {
      tarea_id: 'T-DET-3',
      movimiento_id: 'MOV-DETALLE',
      codigo_catalogo: 'ON-3',
      descripcion: 'Tercera tarea',
      categoria: 'IT',
      fecha_limite: new Date('2026-10-03T03:30:00Z'),
      obligatoria: true,
      estado: 'NO_APLICA',
      creado_at: new Date('2026-09-30T15:00:00Z'),
      completado_at: new Date('2026-09-30T16:30:00Z'),
      observaciones: ''
    })
  );

  datos.Accesos.push(
    webTestRegistroV18_('Accesos', {
      acceso_id: 'A-2',
      persona_id: 'P-1',
      sistema_id: 'CORREO',
      usuario_sistema: 'p1',
      estado: 'PENDIENTE',
      fecha_alta: new Date('2026-10-01T03:30:00Z')
    }),
    webTestRegistroV18_('Accesos', {
      acceso_id: 'A-1',
      persona_id: 'P-1',
      sistema_id: 'CORREO',
      usuario_sistema: '',
      estado: 'ACTIVO',
      fecha_alta: new Date('2026-10-02T03:30:00Z'),
      confirmado_por: 'it@example.test'
    })
  );

  datos.Activos.push(
    webTestRegistroV18_('Activos', {
      asignacion_id: 'AS-2',
      persona_id: 'P-1',
      tipo_activo: 'LAPTOP',
      identificador: 'LT-2',
      descripcion: '',
      fecha_asignacion: new Date('2026-10-01T03:30:00Z'),
      estado: 'ASIGNADO'
    }),
    webTestRegistroV18_('Activos', {
      asignacion_id: 'AS-1',
      persona_id: 'P-1',
      tipo_activo: 'CELULAR',
      identificador: 'CE-1',
      descripcion: 'Equipo devuelto',
      fecha_asignacion: new Date('2026-09-29T03:30:00Z'),
      estado: 'DEVUELTO'
    })
  );

  const ctx = webTestContextoV18_(datos, true);
  const perfil = authConstruirPerfilContextoV18_(
    ctx,
    'local@ejemplo.test'
  );

  const movimiento = webExigirMovimientoContextoV18_(
    ctx,
    'MOV-DETALLE'
  );

  const actual = webDetalleMovimientoContextoV18_(
    ctx,
    movimiento,
    'MOV-DETALLE',
    perfil
  );

  const esperado = webTestDetalleLegacyV173_(
    datos,
    'MOV-DETALLE',
    'ONBOARDING'
  );

  webTestAssertV18_(
    JSON.stringify(actual) === JSON.stringify(esperado),
    'Detalle onboarding debe conservar la respuesta semántica V1.7.3.'
  );

  const movimientoCancelacion = {
    movimiento_id: 'MOV-CANCEL-SUMMARY', persona_id: 'P-CANCEL-SUMMARY', tipo: 'ONBOARDING',
    operacion_id: 'SV1', fecha_efectiva: new Date('2026-10-13T12:00:00Z'), estado: 'NUEVO'
  };
  const detalleCancelacion = webDetalleRespuestaDesdeDatosV18_(
    movimientoCancelacion,
    { persona_id: 'P-CANCEL-SUMMARY', nombre_completo: 'Fixture', estado_laboral: 'PREINGRESO' },
    'UTC', [],
    [
      { persona_id: 'P-CANCEL-SUMMARY', movimiento_alta_id: 'MOV-CANCEL-SUMMARY', estado: 'HABILITADO' },
      { persona_id: 'P-CANCEL-SUMMARY', movimiento_alta_id: 'MOV-CANCEL-SUMMARY', estado: 'BAJA_SOLICITADA' },
      { persona_id: 'P-CANCEL-SUMMARY', movimiento_alta_id: 'MOV-CANCEL-SUMMARY', estado: 'RECIBIDO' },
      { persona_id: 'P-CANCEL-SUMMARY', movimiento_alta_id: 'OTRO', estado: 'HABILITADO' }
    ],
    [
      { persona_id: 'P-CANCEL-SUMMARY', movimiento_alta_id: 'MOV-CANCEL-SUMMARY', estado: 'ASIGNADO' },
      { persona_id: 'P-CANCEL-SUMMARY', movimiento_alta_id: 'MOV-CANCEL-SUMMARY', estado: 'PENDIENTE' },
      { persona_id: 'P-CANCEL-SUMMARY', movimiento_alta_id: 'MOV-CANCEL-SUMMARY', estado: 'DEVUELTO' },
      { persona_id: 'P-CANCEL-SUMMARY', movimiento_alta_id: 'OTRO', estado: 'ASIGNADO' }
    ],
    'ONBOARDING'
  );
  webTestAssertV18_(
    detalleCancelacion.cancelacion_seguridad.accesos_pendientes === 2 && detalleCancelacion.cancelacion_seguridad.activos_pendientes === 2,
    'El resumen de cancelación debe usar los mismos estados canónicos del backend y limitarse al movimiento actual.'
  );

  webTestAssertV18_(
    actual.tareas.map(t => t.tarea_id).join(',') ===
      'T-DET-2,T-DET-1,T-DET-3',
    'Debe conservar el orden físico de tareas.'
  );

  webTestAssertV18_(
    actual.movimiento.tipo === 'ONBOARDING',
    'El detalle RPC debe incluir el tipo canónico del movimiento para su presentación.'
  );

  webTestAssertV18_(
    actual.accesos.map(a => a.acceso_id).join(',') === 'A-2,A-1' &&
      actual.activos.map(a => a.asignacion_id).join(',') === 'AS-2,AS-1',
    'Debe conservar el orden físico de accesos y activos.'
  );

  webTestAssertV18_(
    actual.movimiento.fecha_efectiva === '2026-09-30' &&
      actual.tareas[0].fecha_limite === '2026-10-01' &&
      actual.accesos[0].fecha_alta === '2026-09-30',
    'Fechas del detalle deben usar la zona horaria de la operación.'
  );

  const detailProfile = {
    email: 'local@ejemplo.test',
    permisos: [{ rol: 'RRHH', operacion_id: 'SV1' }]
  };
  const offMovimiento = webExigirMovimientoContextoV18_(
    ctx,
    'MOV-DETALLE-OFF'
  );

  webTestAssertV18_(
    JSON.stringify(webDetalleMovimientoContextoV18_(
      ctx,
      offMovimiento,
      'MOV-DETALLE-OFF',
      detailProfile
    )) === JSON.stringify(webTestDetalleLegacyV173_(
      datos,
      'MOV-DETALLE-OFF',
      'OFFBOARDING'
    )),
    'Detalle offboarding debe conservar su respuesta V1.7.3.'
  );

  webTestAssertV18_(
    webDetalleMovimientoContextoV18_(ctx, offMovimiento, 'MOV-DETALLE-OFF', detailProfile).movimiento.tipo === 'OFFBOARDING',
    'El detalle RPC de baja debe conservar OFFBOARDING como tipo canónico.'
  );

  const cargas = ctxMetricasV18_(ctx).tables;
  [
    'Movimientos', 'Usuarios', 'Permisos', 'Operaciones',
    'Personas', 'Tareas', 'Accesos', 'Activos'
  ].forEach(tabla => {
    webTestAssertV18_(
      cargas[tabla] && cargas[tabla].loads === 1,
      'La tabla ' + tabla + ' debe cargarse una sola vez por contexto.'
    );
  });

  webTestAssertErrorV18_(
    () => webExigirMovimientoContextoV18_(ctx, 'NO-EXISTE'),
    'Movimiento inexistente.'
  );

  webTestAssertErrorV18_(
    () => webDetalleMovimientoContextoV18_(
      ctx,
      movimiento,
      'MOV-DETALLE',
      {
        email: 'local@ejemplo.test',
        permisos: [{ rol: 'RRHH', operacion_id: 'SV2' }]
      }
    ),
    'No tenés acceso a este movimiento.'
  );

  const movimientoSinPersona = webTestRegistroV18_(
    'Movimientos',
    {
      movimiento_id: 'MOV-SIN-PERSONA-DET',
      persona_id: 'P-NO-EXISTE',
      tipo: 'ONBOARDING',
      operacion_id: 'SV1'
    }
  );
  const datosSinPersona = webTestDatosV18_(0);
  datosSinPersona.Movimientos.push(movimientoSinPersona);
  const ctxSinPersona = webTestContextoV18_(datosSinPersona, true);
  const moveSinPersona = webExigirMovimientoContextoV18_(
    ctxSinPersona,
    'MOV-SIN-PERSONA-DET'
  );

  webTestAssertErrorV18_(
    () => webDetalleMovimientoContextoV18_(
      ctxSinPersona,
      moveSinPersona,
      'MOV-SIN-PERSONA-DET',
      perfil
    ),
    'No se encontró la persona del movimiento.'
  );

  return {
    ok: true,
    comprobaciones: [
      'respuesta onboarding vs semántica V1.7.3',
      'respuesta offboarding vs semántica V1.7.3',
      'estados de tareas y resumen',
      'accesos/activos en varios estados',
      'campos vacíos, fechas y zona horaria',
      'orden físico de arrays',
      'cargas únicas de las ocho tablas',
      'movimiento inexistente',
      'acceso no autorizado',
      'persona inexistente'
    ]
  };
}


/** Regresión de apertura de detalle para snapshots V1.9 y permisos de salida efectiva. */
function pruebaDetalleSalidaEfectivaV19ContextoPura() {
  const datos = webTestDatosV18_(0);
  const operationId = 'SV1';
  const profileId = 'PP-DETALLE-V19';
  const actorEmail = 'rrhh-detalle@example.test';
  const actorId = 'U-RRHH-DETALLE';
  const snapshot = JSON.stringify({ schema: 1, perfil_proceso_id: profileId,
    operacion_id: operationId, tipo_movimiento: 'OFFBOARDING' });

  datos.PerfilesProceso.push(webTestRegistroV18_('PerfilesProceso', {
    perfil_proceso_id: profileId, codigo: 'DETALLE-V19', nombre: 'Fixture de detalle', activo: true
  }));
  datos.Usuarios.push(webTestRegistroV18_('Usuarios', {
    usuario_id: actorId, email: actorEmail, nombre: 'RRHH de prueba', activo: true
  }), webTestRegistroV18_('Usuarios', {
    usuario_id: 'U-IT-DETALLE', email: 'it-detalle@example.test', nombre: 'IT de prueba', activo: true
  }));
  datos.Permisos.push(webTestRegistroV18_('Permisos', {
    email: actorEmail, rol: 'RRHH', operacion_id: operationId
  }), webTestRegistroV18_('Permisos', {
    email: 'it-detalle@example.test', rol: 'IT', operacion_id: operationId
  }));
  datos.ReglasResponsables.push(webTestRegistroV18_('ReglasResponsables', {
    operacion_id: operationId, accion: 'CONFIRMAR_SALIDA_EFECTIVA', rol_responsable: 'RRHH',
    seleccion_manual: false, alcance_tipo: 'OPERACION', alcance_id: operationId,
    activo: true, hereda_de_accion: ''
  }));

  const cases = [
    { id: 'OFF-V19-100', code: 'OFF-100', taskState: 'COMPLETADA', expectedAction: true },
    { id: 'OFF-V19-PENDING', code: 'OFF-PENDING', taskState: 'PENDIENTE', expectedAction: true },
    { id: 'OFF-V19-BLOCKED', code: 'OFF-BLOCKED', taskState: 'BLOQUEADA', expectedAction: true },
    { id: 'OFF-V19-CONFIRMED', code: 'OFF-CONFIRMED', taskState: 'PENDIENTE', confirmed: true, expectedAction: false }
  ];
  cases.forEach((item, index) => {
    const personId = 'P-DETALLE-V19-' + index;
    datos.Personas.push(webTestRegistroV18_('Personas', {
      persona_id: personId, nombre_completo: 'Persona sintética ' + index, estado_laboral: 'ACTIVO'
    }));
    datos.Movimientos.push(webTestRegistroV18_('Movimientos', {
      movimiento_id: item.id, codigo: item.code, persona_id: personId, tipo: 'OFFBOARDING',
      operacion_id: operationId, fecha_efectiva: new Date('2026-10-30T12:00:00Z'), estado: 'EN_BAJA',
      perfil_proceso_id: profileId, procedimiento_snapshot_json: snapshot,
      fecha_salida_real_confirmada: item.confirmed ? '2026-10-30' : '',
      salida_efectiva_confirmada_por_usuario_id: item.confirmed ? actorId : '',
      salida_efectiva_confirmada_por_email: item.confirmed ? actorEmail : '',
      salida_efectiva_confirmada_at: item.confirmed ? '2026-10-30T18:00:00Z' : ''
    }));
    datos.Tareas.push(webTestRegistroV18_('Tareas', {
      tarea_id: 'T-' + item.id, movimiento_id: item.id, codigo_catalogo: 'OFF-017',
      descripcion: 'Verificar accesos internos pendientes', categoria: 'IT',
      responsable_email: 'it-detalle@example.test', obligatoria: true, estado: item.taskState,
      motivo_bloqueo: item.taskState === 'BLOQUEADA' ? 'Esperando validación del proveedor.' : ''
    }));
  });
  const onboardingId = 'ONB-V19-DETAIL';
  datos.Movimientos.push(webTestRegistroV18_('Movimientos', {
    movimiento_id: onboardingId, codigo: 'ONB-DETAIL', persona_id: 'P-1', tipo: 'ONBOARDING',
    operacion_id: operationId, departamento_id: 'VENTAS', puesto_id: 'VENDEDOR', estado: 'PREPARACION'
  }), webTestRegistroV18_('Movimientos', {
    movimiento_id: 'OFF-LEGACY-DETAIL', codigo: 'OFF-LEGACY', persona_id: 'P-1',
    tipo: 'OFFBOARDING', operacion_id: operationId, estado: 'EN_BAJA'
  }));

  const ctx = webTestContextoV18_(datos, true);
  const authorized = authConstruirPerfilContextoV18_(ctx, actorEmail);
  let currentProfile = authorized;
  const originals = {
    createContext: globalThis.ctxCrearV18_,
    resolveProfile: globalThis.authPerfilContextoV18_,
    attachMetrics: globalThis.perfV18AdjuntarMetricasDB_,
    exitBarrier: globalThis.salidaEfectivaV19BarreraAbierta_
  };
  globalThis.salidaEfectivaV19BarreraAbierta_ = () => false;
  globalThis.ctxCrearV18_ = () => ctx;
  globalThis.authPerfilContextoV18_ = () => currentProfile;
  globalThis.perfV18AdjuntarMetricasDB_ = () => {};
  const readDetail = (movementId, profile) => {
    currentProfile = profile;
    return apiWebDetalleMovimientoInternoV18_(movementId, null);
  };

  try {
    cases.forEach(item => {
      const detail = readDetail(item.id, authorized);
      webTestAssertV18_(detail.ok === true && detail.movimiento.tipo === 'OFFBOARDING' &&
        detail.movimiento.flujo_v19_gestionado === true,
        'La ruta contextual abre detalle V1.9 sin referencias fuera de ámbito: ' + item.id);
      webTestAssertV18_(detail.movimiento.salida_efectiva_v19_estado.estado ===
        (item.confirmed ? 'CONFIRMADA' : 'PENDIENTE'),
        'Detalle expone correctamente el estado de confirmación: ' + item.id);
      webTestAssertV18_(detail.salida_efectiva_v19_accion.visible === item.expectedAction &&
        detail.salida_efectiva_v19_accion.habilitada === false,
        'Permiso de UI válido y barrera de producción cerrada: ' + item.id);
      webTestAssertV18_(detail.tareas.length === 1 && detail.tareas[0].estado === item.taskState,
        'El detalle conserva el estado operativo de la tarea: ' + item.id);
    });

    globalThis.salidaEfectivaV19BarreraAbierta_ = () => true;
    const enabled = readDetail('OFF-V19-100', authorized);
    webTestAssertV18_(enabled.salida_efectiva_v19_accion.visible && enabled.salida_efectiva_v19_accion.autorizada &&
      enabled.salida_efectiva_v19_accion.habilitada === true,
      'Detalle habilita la confirmación solamente para la identidad autorizada cuando la barrera está abierta.');
    globalThis.salidaEfectivaV19BarreraAbierta_ = () => false;

    const withoutRole = authConstruirPerfilContextoV18_(ctx, 'it-detalle@example.test');
    const denied = readDetail('OFF-V19-100', withoutRole);
    webTestAssertV18_(denied.ok && denied.salida_efectiva_v19_accion.visible === false &&
      denied.salida_efectiva_v19_accion.autorizada === false,
      'Usuario IT puede abrir el detalle por su permiso pero no recibe autorización para confirmar.');

    const onboarding = readDetail(onboardingId, authorized);
    webTestAssertV18_(onboarding.ok && onboarding.movimiento.tipo === 'ONBOARDING' &&
      !onboarding.movimiento.flujo_v19_gestionado && !onboarding.salida_efectiva_v19_accion,
      'Onboarding conserva su detalle y no recibe proyección de salida efectiva.');

    const legacyId = 'OFF-LEGACY-DETAIL';
    const legacy = readDetail(legacyId, authorized);
    webTestAssertV18_(legacy.ok && legacy.movimiento.tipo === 'OFFBOARDING' &&
      !legacy.movimiento.flujo_v19_gestionado && !legacy.salida_efectiva_v19_accion,
      'Offboarding legacy conserva contrato sin estado ni acción V1.9.');
  } finally {
    globalThis.ctxCrearV18_ = originals.createContext;
    globalThis.authPerfilContextoV18_ = originals.resolveProfile;
    globalThis.perfV18AdjuntarMetricasDB_ = originals.attachMetrics;
    globalThis.salidaEfectivaV19BarreraAbierta_ = originals.exitBarrier;
  }

  return { ok: true, escenarios: 8, detalle: 'V1.9 abierto, barrera cerrada simulada, permisos efectivos, legacy y onboarding preservados',
    barrera_abierta: salidaEfectivaV19BarreraAbierta_() };
}


function webTestDetalleLegacyV173_(datos, movimientoId, tipo) {
  const id = tipo === 'ONBOARDING'
    ? onbTexto_(movimientoId, 100)
    : offTexto_(movimientoId, 100);

  const movimiento = datos.Movimientos
    .map(fila => webTestObjetoDesdeFilaV18_('Movimientos', fila))
    .find(registro => registro.movimiento_id === id);

  if (!movimiento) throw new Error('Movimiento inexistente.');

  const persona = datos.Personas
    .map(fila => webTestObjetoDesdeFilaV18_('Personas', fila))
    .find(registro => registro.persona_id === movimiento.persona_id);

  if (!persona && tipo === 'ONBOARDING') {
    throw new Error('No se encontró la persona del movimiento.');
  }

  const operacion = datos.Operaciones
    .map(fila => webTestObjetoDesdeFilaV18_('Operaciones', fila))
    .find(registro => registro.operacion_id === movimiento.operacion_id);

  if (!operacion) throw new Error('No se encontró la operación.');

  const zona = operacion.zona_horaria || Session.getScriptTimeZone();
  const tareas = datos.Tareas
    .map(fila => webTestObjetoDesdeFilaV18_('Tareas', fila))
    .filter(registro => registro.movimiento_id === id);
  const accesos = datos.Accesos
    .map(fila => webTestObjetoDesdeFilaV18_('Accesos', fila))
    .filter(registro => registro.persona_id === movimiento.persona_id);
  const activos = datos.Activos
    .map(fila => webTestObjetoDesdeFilaV18_('Activos', fila))
    .filter(registro => registro.persona_id === movimiento.persona_id);

  const movimientoRespuesta = {
    movimiento_id: movimiento.movimiento_id,
    codigo: movimiento.codigo,
    tipo: movimiento.tipo,
    operacion_id: movimiento.operacion_id,
    departamento_id: movimiento.departamento_id,
    puesto_id: movimiento.puesto_id
  };
  if (tipo === 'ONBOARDING') movimientoRespuesta.perfil = movimiento.perfil;
  movimientoRespuesta[tipo === 'ONBOARDING' ? 'fecha_efectiva' : 'fecha_salida'] =
    tareaFechaISOZona_(movimiento.fecha_efectiva, zona);
  movimientoRespuesta.estado = movimiento.estado;
  movimientoRespuesta.cerrado_at = webDetalleFechaHoraSerializadaV19_(movimiento.cerrado_at, zona);
  movimientoRespuesta.registrado_at = movimiento.registrado_at instanceof Date
    ? Utilities.formatDate(movimiento.registrado_at, zona, 'yyyy-MM-dd HH:mm:ss')
    : (typeof movimiento.registrado_at === 'string' ? movimiento.registrado_at : '');
  movimientoRespuesta.estado_etiqueta = tareaEtiquetaMovimiento_(movimiento.estado);
  movimientoRespuesta.ticket_referencia = movimiento.ticket_referencia || '';
  movimientoRespuesta.rrhh_email = movimiento.rrhh_email;
  movimientoRespuesta.it_email = movimiento.it_email;
  movimientoRespuesta.jefatura_email = movimiento.jefatura_email;
  movimientoRespuesta.observaciones = movimiento.observaciones || '';
  if (tipo === 'ONBOARDING') {
    movimientoRespuesta.estado_incorporacion = movimiento.estado_incorporacion || 'PENDIENTE';
    movimientoRespuesta.fecha_incorporacion_real = movimiento.fecha_incorporacion_real
      ? tareaFechaISOZona_(movimiento.fecha_incorporacion_real, zona) : '';
    movimientoRespuesta.incorporacion_confirmada_por = movimiento.incorporacion_confirmada_por || '';
    movimientoRespuesta.incorporacion_confirmada_at = movimiento.incorporacion_confirmada_at || '';
    movimientoRespuesta.motivo_cancelacion = movimiento.motivo_cancelacion || '';
    movimientoRespuesta.detalle_cancelacion = movimiento.detalle_cancelacion || '';
    movimientoRespuesta.cancelacion_solicitada_at = movimiento.cancelacion_solicitada_at || '';
  }

  return {
    ok: true,
    persona: {
      persona_id: persona.persona_id,
      nombre_completo: persona.nombre_completo,
      correo_corporativo: persona.correo_corporativo || '',
      estado_laboral: persona.estado_laboral
    },
    movimiento: movimientoRespuesta,
    resumen: tareaResumenEstados_(tareas),
    tareas: tareas.map(tarea => tareaSerializarTarea_(tarea, zona)),
    accesos: accesos.map(acceso => onbSerializarAcceso_(acceso, zona)),
    activos: activos.map(activo => onbSerializarActivo_(activo, zona)),
    cancelacion_seguridad: tipo === 'ONBOARDING' ? {
      accesos_pendientes: accesos.filter(acceso => acceso.persona_id === movimiento.persona_id && acceso.movimiento_alta_id === id && onbV19AccesoRequiereRevocacion_(acceso)).length,
      activos_pendientes: activos.filter(activo => activo.persona_id === movimiento.persona_id && activo.movimiento_alta_id === id && onbV19ActivoRequiereResolucion_(activo)).length
    } : null,
    equipo: webEquipoEstadoMovimientoV18_(movimiento, activos)
  };
}


function webTestObjetoDesdeFilaV18_(tabla, fila) {
  const registro = {};
  DB[tabla].forEach((columna, indice) => {
    registro[columna] = fila[indice];
  });
  return registro;
}


function webTestAssertErrorV18_(ejecutar, mensajeEsperado) {
  let mensaje = '';
  try {
    ejecutar();
  } catch (error) {
    mensaje = error.message;
  }

  webTestAssertV18_(
    mensaje === mensajeEsperado,
    'Error esperado "' + mensajeEsperado + '", recibido "' + mensaje + '".'
  );
}


function pruebaDetalleTerminalHistorialV19Pura() {
  const datos = webTestDatosV18_(0);
  const movimientoId = '754d3849-fa9e-4513-a045-3410c16c53f6';
  const personaId = 'P-HISTORIAL-TERMINAL';
  datos.Personas.push(webTestRegistroV18_('Personas', {
    persona_id: personaId,
    nombre_completo: 'Persona Histórica',
    estado_laboral: 'ACTIVO'
  }));
  datos.Movimientos.push(webTestRegistroV18_('Movimientos', {
    movimiento_id: movimientoId,
    codigo: 'ONB-2026-0001',
    persona_id: personaId,
    tipo: 'ONBOARDING',
    operacion_id: 'SV1',
    departamento_id: 'VENTAS',
    puesto_id: 'VENDEDOR',
    perfil: 'OPERATIVO',
    fecha_efectiva: new Date('2026-10-12T12:00:00Z'),
    fecha_incorporacion_real: new Date('2026-10-12T12:00:00Z'),
    estado_incorporacion: 'CONFIRMADO',
    incorporacion_confirmada_at: new Date('2026-10-12T18:47:22Z'),
    estado: 'COMPLETADO',
    cerrado_at: new Date('2026-10-12T18:47:22Z'),
    ticket_referencia: 'REQ-1'
  }));
  datos.Movimientos.push(webTestRegistroV18_('Movimientos', {
    movimiento_id: 'MOV-HISTORIAL-ONB-CANCELADO',
    codigo: 'ONB-2026-0003',
    persona_id: personaId,
    tipo: 'ONBOARDING',
    operacion_id: 'SV1',
    fecha_efectiva: new Date('2026-10-10T12:00:00Z'),
    estado_incorporacion: 'NO_SE_PRESENTO',
    estado: 'CANCELADO',
    cancelacion_solicitada_at: new Date('2026-10-12T17:30:00Z')
  }));
  datos.Movimientos.push(webTestRegistroV18_('Movimientos', {
    movimiento_id: 'MOV-HISTORIAL-CANCELADO',
    codigo: 'ONB-2026-0002',
    persona_id: 'P-1',
    tipo: 'OFFBOARDING',
    operacion_id: 'SV1',
    fecha_efectiva: new Date('2026-10-11T12:00:00Z'),
    estado: 'CANCELADO',
    cerrado_at: new Date('2026-10-12T18:00:00Z'),
    cancelacion_solicitada_at: new Date('2026-10-12T17:30:00Z'),
    motivo_cancelacion: 'DECISION_EMPRESA'
  }));
  datos.Movimientos.push(webTestRegistroV18_('Movimientos', {
    movimiento_id: 'MOV-HISTORIAL-OFF-COMPLETADO',
    codigo: 'OFF-2026-0001',
    persona_id: 'P-1',
    tipo: 'OFFBOARDING',
    operacion_id: 'SV1',
    fecha_efectiva: new Date('2026-10-10T12:00:00Z'),
    estado: 'COMPLETADO',
    cerrado_at: new Date('2026-10-12T18:00:00Z')
  }));
  for (let i = 0; i < 15; i++) {
    datos.Tareas.push(webTestRegistroV18_('Tareas', {
      tarea_id: 'HT-' + i,
      movimiento_id: movimientoId,
      codigo_catalogo: 'ON-' + String(i + 1).padStart(3, '0'),
      descripcion: 'Tarea histórica ' + i,
      categoria: 'GENERAL',
      responsable_email: 'local@ejemplo.test',
      obligatoria: true,
      estado: 'COMPLETADA',
      fecha_limite: new Date('2026-10-12T12:00:00Z')
    }));
  }
  for (let i = 0; i < 5; i++) {
    datos.Accesos.push(webTestRegistroV18_('Accesos', {
      acceso_id: 'HA-' + i,
      persona_id: personaId,
      movimiento_alta_id: movimientoId,
      sistema_id: 'CORREO',
      estado: 'HABILITADO',
      fecha_alta: new Date('2026-10-12T12:00:00Z')
    }));
  }
  datos.Activos.push(webTestRegistroV18_('Activos', {
    asignacion_id: 'HAS-1',
    persona_id: personaId,
    movimiento_alta_id: movimientoId,
    tipo_activo: 'LAPTOP',
    identificador: 'V19-LAP-001',
    estado: 'ASIGNADO',
    fecha_asignacion: new Date('2026-10-12T12:00:00Z')
  }));
  datos.Auditoria.push(webTestRegistroV18_('Auditoria', {
    evento_id: 'AUD-HIST-1',
    entidad: 'Movimientos',
    entidad_id: movimientoId,
    accion: 'INGRESO_CONFIRMADO'
  }));

  const ctx = webTestContextoV18_(datos, false);
  const perfil = { email: 'local@ejemplo.test', nombre: 'Local', roles: ['RRHH'], permisos: [{ rol: 'RRHH', operacion_id: 'SV1' }] };
  const originales = {
    crear: ctxCrearV18_,
    perfil: authPerfilContextoV18_,
    perf: perfV18Ejecutar_,
    adjuntar: perfV18AdjuntarMetricasDB_,
    flag: PERF_DIAGNOSTICO_V18_ACTUAL_,
    log: Logger.log
  };
  const logs = [];
  try {
    ctxCrearV18_ = () => ctx;
    authPerfilContextoV18_ = () => perfil;
    perfV18Ejecutar_ = (endpoint, callback) => callback();
    perfV18AdjuntarMetricasDB_ = () => {};
    PERF_DIAGNOSTICO_V18_ACTUAL_ = false;
    Logger.log = value => logs.push(String(value));

    const dashboard = webDashboardRespuestaV18_(ctx, perfil);
    if (dashboard.dashboard.movimientos.some(item => item.movimiento_id === movimientoId)) {
      throw new Error('La fixture terminal debe estar ausente de la lista activa del dashboard.');
    }

    const detalle = apiWebDetalleMovimiento(movimientoId);
    if (!detalle || detalle.ok !== true || detalle.movimiento.movimiento_id !== movimientoId ||
        detalle.movimiento.estado !== 'COMPLETADO' || detalle.persona.estado_laboral !== 'ACTIVO' ||
        detalle.movimiento.fecha_incorporacion_real !== '2026-10-12' || detalle.tareas.length !== 15 ||
        detalle.movimiento.incorporacion_confirmada_at !== '2026-10-12 12:47:22' ||
        detalle.tareas.some(tarea => tarea.estado !== 'COMPLETADA') || detalle.accesos.length !== 5 ||
        detalle.accesos.some(acceso => acceso.estado !== 'HABILITADO') || detalle.activos.length !== 1 ||
        detalle.activos[0].identificador !== 'V19-LAP-001' || detalle.activos[0].estado !== 'ASIGNADO') {
      throw new Error('El endpoint debe reconstruir íntegramente el detalle terminal por ID, incluidos persona, tareas, accesos, activo y fecha real.');
    }
    if (webDetalleProblemasSerializacionV19_(detalle).length !== 0) throw new Error('La respuesta de detalle contiene valores que google.script.run no puede serializar.');
    const expectedMilestones = ['DETAIL_RPC_RECEIVED', 'DETAIL_CONTEXT_READY', 'DETAIL_MOVEMENT_FOUND', 'DETAIL_AUTH_CHECKED', 'DETAIL_RELATIONS_LOADED', 'DETAIL_OBJECT_BUILT', 'DETAIL_RESPONSE_BUILT', 'DETAIL_RETURNING'];
    const loggedMilestones = logs.map(line => { try { return JSON.parse(line).hito; } catch (error) { return ''; } });
    if (expectedMilestones.some(hito => !loggedMilestones.includes(hito))) throw new Error('La ruta RPC debe emitir cada hito seguro del diagnóstico runtime.');
    const cancelado = apiWebDetalleMovimiento('MOV-HISTORIAL-CANCELADO');
    if (!cancelado || cancelado.movimiento.movimiento_id !== 'MOV-HISTORIAL-CANCELADO' || cancelado.movimiento.estado !== 'CANCELADO' || cancelado.movimiento.fecha_salida !== '2026-10-11' || cancelado.movimiento.cerrado_at !== '2026-10-12 12:00:00') {
      throw new Error('El endpoint debe permitir consulta del offboarding cancelado sin reactivarlo.');
    }
    const onboardingCancelado = apiWebDetalleMovimiento('MOV-HISTORIAL-ONB-CANCELADO');
    if (onboardingCancelado.movimiento.cancelacion_solicitada_at !== '2026-10-12 11:30:00' || onboardingCancelado.movimiento.cerrado_at !== '') {
      throw new Error('El inicio de cancelación y la ausencia de cierre deben serializarse como texto local sin inventar fecha de cierre.');
    }
    const offboardingCompletado = apiWebDetalleMovimiento('MOV-HISTORIAL-OFF-COMPLETADO');
    if (!offboardingCompletado || offboardingCompletado.movimiento.estado !== 'COMPLETADO' || offboardingCompletado.movimiento.movimiento_id !== 'MOV-HISTORIAL-OFF-COMPLETADO') {
      throw new Error('El endpoint debe permitir consulta del offboarding completado.');
    }

    let denegado = false;
    authPerfilContextoV18_ = () => ({ email: 'otro@example.test', nombre: 'Otro', roles: ['RRHH'], permisos: [{ rol: 'RRHH', operacion_id: 'SV2' }] });
    try { apiWebDetalleMovimiento(movimientoId); } catch (error) { denegado = /acceso/.test(error.message); }
    if (!denegado) throw new Error('El endpoint de detalle histórico debe respetar autorización por operación.');

    let inexistente = false;
    authPerfilContextoV18_ = () => perfil;
    try { apiWebDetalleMovimiento('MOV-NO-EXISTE'); } catch (error) { inexistente = /inexistente/.test(error.message); }
    if (!inexistente) throw new Error('El endpoint debe distinguir el movimiento inexistente.');

    authPerfilContextoV18_ = () => ({ email: 'admin@example.test', nombre: 'Admin', roles: ['ADMIN'], permisos: [{ rol: 'ADMIN', operacion_id: '*' }] });
    const diagnostico = diagnosticarDetalleHistoricoV19();
    if (diagnostico.estado !== 'COMPLETADO' || diagnostico.solo_lectura !== true || diagnostico.serializable_google_script_run !== true || diagnostico.registros_relacionados.tareas !== 15) {
      throw new Error('El diagnóstico manual dirigido debe validar el detalle de forma administrativa y de solo lectura.');
    }

    return { ok: true, activo: false, movimientos: detalle.movimiento.estado, tareas: detalle.tareas.length, accesos: detalle.accesos.length, activos: detalle.activos.length };
  } finally {
    ctxCrearV18_ = originales.crear;
    authPerfilContextoV18_ = originales.perfil;
    perfV18Ejecutar_ = originales.perf;
    perfV18AdjuntarMetricasDB_ = originales.adjuntar;
    PERF_DIAGNOSTICO_V18_ACTUAL_ = originales.flag;
    Logger.log = originales.log;
  }
}
