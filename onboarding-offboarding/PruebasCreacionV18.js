/** Pruebas puras de preparación/respuesta de creación Web V1.8. */
function pruebaCreacionOnboardingV18Pura() {
  const email = 'rrhh@example.test';
  const perfil = onboardingPerfilCreacionV18_(email);
  const data = onboardingFixtureTablasV18_();
  const ctx = webTestContextoV18_(data, true);
  const perfilCtx = authConstruirPerfilContextoV18_(ctx, email);
  ctxLeerTablaV18_(ctx, 'Movimientos');
  const entrada = onboardingEntradaCreacionV18_();
  const preparados = movPrepararOnboarding_(entrada, ctx, perfilCtx);
  const generadas = movGenerarTareas_(preparados, ctx);

  onboardingAfirmarV18_(preparados.perfil === 'TECNICO', 'perfil técnico se deriva del departamento');
  onboardingAfirmarV18_(generadas.length === 2, 'plantillas base y condicional se aplican');
  onboardingAfirmarV18_(generadas[1].responsable_rol === 'IT', 'regla de responsable se resuelve desde snapshot');
  onboardingAfirmarV18_(generadas[1].dependencia_codigo === 'ON-001', 'dependencia se conserva');
  const configurableData = onboardingFixtureTablasV18_({
    Operaciones: [{ operacion_id: 'OP-1', pais: 'SV', nombre: 'El Salvador', zona_horaria: 'America/El_Salvador', activa: true, perfil_proceso_id: 'PP-SV-SS' }],
    PerfilesProceso: [{ perfil_proceso_id: 'PP-SV-SS', codigo: 'PP-SV-SS', nombre: 'San Salvador', descripcion: '', activo: true }],
    AjustesPlantillas: [{ ajuste_id: 'AJ-OP-ON1', alcance_tipo: 'OPERACION', alcance_id: 'OP-1', tipo_movimiento: 'ONBOARDING', accion: 'MODIFICAR', codigo_tarea: 'ON-001', atributos_json: '{"descripcion":"Tarea configurada solo para nuevas altas"}', activo: true, comentario: '' }],
    ReglasHitos: [],
    Sistemas: [],
    Configuracion: [{ clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'SI', descripcion: 'Prueba' }]
  });
  const configurableCtx = webTestContextoV18_(configurableData, true);
  const configurableProfile = authConstruirPerfilContextoV18_(configurableCtx, email);
  const configurableTasks = movGenerarTareas_(movPrepararOnboarding_(entrada, configurableCtx, configurableProfile), configurableCtx);
  onboardingAfirmarV18_(configurableTasks[0].descripcion === 'Tarea configurada solo para nuevas altas' &&
    configurableTasks.procedimiento_snapshot_json.includes('AJ-OP-ON1') && configurableTasks.perfil_proceso_id === 'PP-SV-SS',
  'modelo activo aplica ajuste de operación solo al generar tareas nuevas y conserva el snapshot');

  const responsibilityBase = {
    operacion_id: 'OP-1', pais: 'SV', departamento_id: 'TECNICOS', puesto_id: 'SOPORTE', perfil: 'TECNICO',
    rrhh_email: 'rrhh@example.test', it_email: 'it@example.test', jefatura_email: 'gerencia@example.test',
    fecha_ingreso: '2026-11-02', fecha_ingreso_iso: '2026-11-02', condiciones: {}
  };
  const responsibilityRows = [
    { operacion_id: 'OP-1', accion: 'SOLICITAR_CREDENCIALES', rol_responsable: 'IT', seleccion_manual: false },
    { operacion_id: '', accion: 'SOLICITAR_CREDENCIALES', rol_responsable: 'GERENCIA', seleccion_manual: false, alcance_tipo: 'PERFIL', alcance_id: 'PP-SV-SS', activo: true }
  ];
  const responsibilityTemplate = [onboardingPlantillaV18_('ON-001', 'SOLICITAR_CREDENCIALES')];
  const responsibilityFixture = onboardingFixtureTablasV18_({
    Operaciones: [{ operacion_id: 'OP-1', pais: 'SV', nombre: 'El Salvador', zona_horaria: 'America/El_Salvador', activa: true, perfil_proceso_id: 'PP-SV-SS' }],
    PerfilesProceso: [{ perfil_proceso_id: 'PP-SV-SS', codigo: 'PP-SV-SS', nombre: 'San Salvador', descripcion: '', activo: true }],
    Plantillas: responsibilityTemplate,
    ReglasResponsables: responsibilityRows,
    Configuracion: [{ clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'SI', descripcion: 'Prueba aislada' }]
  });
  const responsibilityCtx = webTestContextoV18_(responsibilityFixture, true);
  onboardingAfirmarV18_(procedimientosV19FlagActivo_(responsibilityCtx) === true &&
    procedimientosV19ResolverResponsableContexto_(responsibilityCtx, 'OP-1', 'SOLICITAR_CREDENCIALES').rol === 'GERENCIA',
  'contexto nuevo carga el flag y la regla de perfil');
  const profileResolvedTasks = movGenerarTareas_(responsibilityBase, responsibilityCtx);
  onboardingAfirmarV18_(profileResolvedTasks[0].responsable_rol === 'GERENCIA' && profileResolvedTasks[0].responsable_email === 'gerencia@example.test',
    'al activar el modelo, una regla de perfil se integra a la generación real de tareas y prevalece sobre legado (' + profileResolvedTasks[0].responsable_rol + ')');
  responsibilityRows.push({ operacion_id: 'OP-1', accion: 'SOLICITAR_CREDENCIALES', rol_responsable: 'RRHH', seleccion_manual: false, alcance_tipo: 'OPERACION', alcance_id: 'OP-1', activo: true });
  const operationFixture = onboardingFixtureTablasV18_({
    Operaciones: [{ operacion_id: 'OP-1', pais: 'SV', nombre: 'El Salvador', zona_horaria: 'America/El_Salvador', activa: true, perfil_proceso_id: 'PP-SV-SS' }],
    PerfilesProceso: [{ perfil_proceso_id: 'PP-SV-SS', codigo: 'PP-SV-SS', nombre: 'San Salvador', descripcion: '', activo: true }],
    Plantillas: responsibilityTemplate, ReglasResponsables: responsibilityRows,
    Configuracion: [{ clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'SI', descripcion: 'Prueba aislada' }]
  });
  const operationResolved = movGenerarTareas_(responsibilityBase, webTestContextoV18_(operationFixture, true));
  onboardingAfirmarV18_(operationResolved[0].responsable_rol === 'RRHH', 'la regla de operación reemplaza solamente la resolución heredada para ese ámbito');
  const legacyFixture = onboardingFixtureTablasV18_({
    Operaciones: [{ operacion_id: 'OP-1', pais: 'SV', nombre: 'El Salvador', zona_horaria: 'America/El_Salvador', activa: true, perfil_proceso_id: 'PP-SV-SS' }],
    PerfilesProceso: [{ perfil_proceso_id: 'PP-SV-SS', codigo: 'PP-SV-SS', nombre: 'San Salvador', descripcion: '', activo: true }],
    Plantillas: responsibilityTemplate, ReglasResponsables: responsibilityRows,
    Configuracion: [{ clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'NO', descripcion: 'Prueba aislada' }]
  });
  const legacyResolved = movGenerarTareas_(responsibilityBase, webTestContextoV18_(legacyFixture, true));
  onboardingAfirmarV18_(legacyResolved[0].responsable_rol === 'IT', 'con el flag NO se conserva exactamente el responsable legacy');

  const offboardingResponsibilityCtx = webTestContextoV18_({
    Operaciones: [DB.Operaciones, webTestRegistroV18_('Operaciones', { operacion_id: 'OP-1', pais: 'SV', nombre: 'El Salvador', zona_horaria: 'America/El_Salvador', activa: true, perfil_proceso_id: 'PP-SV-SS' })],
    PerfilesProceso: [DB.PerfilesProceso, webTestRegistroV18_('PerfilesProceso', { perfil_proceso_id: 'PP-SV-SS', codigo: 'PP-SV-SS', nombre: 'San Salvador', activo: true })],
    ReglasResponsables: [DB.ReglasResponsables,
      webTestRegistroV18_('ReglasResponsables', { operacion_id: 'OP-1', accion: 'SOLICITAR_BAJA_EXTERNA', rol_responsable: 'RRHH', seleccion_manual: false }),
      webTestRegistroV18_('ReglasResponsables', { accion: 'SOLICITAR_BAJA_EXTERNA', rol_responsable: 'GERENCIA', seleccion_manual: false, alcance_tipo: 'PERFIL', alcance_id: 'PP-SV-SS', activo: true })],
    Configuracion: [DB.Configuracion, webTestRegistroV18_('Configuracion', { clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'SI' })]
  }, true);
  const offboardingResponsibility = offResolverResponsable_({
    operacion_id: 'OP-1', rrhh_email: 'rrhh@example.test', it_email: 'it@example.test',
    jefatura_email: 'gerencia@example.test', responsable_baja_externa_rol: 'RRHH'
  }, 'SOLICITAR_BAJA_EXTERNA', offboardingResponsibilityCtx);
  onboardingAfirmarV18_(offboardingResponsibility.rol === 'GERENCIA' && offboardingResponsibility.email === 'gerencia@example.test',
    'el resolutor de tareas de offboarding respeta la regla de perfil y conserva la asignación de responsables');

  onboardingAfirmarV18_(movSiguienteCodigo_('ONBOARDING', new Date('2026-10-01T12:00:00Z'), ctx) === 'ONB-2026-0008', 'correlativo usa el mayor del año desde snapshot');

  const personaNueva = {
    persona_id: 'P-NEW', nombre_completo: preparados.nombre_completo,
    correo_corporativo: '', estado_laboral: 'PREINGRESO'
  };
  const movimientoNuevo = onboardingMovimientoFixtureV18_(preparados, personaNueva.persona_id, 'ONB-2026-0008');
  const tareasNuevas = onboardingMaterializarTareasV18_(generadas, movimientoNuevo, email);
  const salidaNueva = movConstruirDetalleYDashboardCreacionV18_(
    ctx, movimientoNuevo, personaNueva, tareasNuevas,
    ctxPorIndiceV18_(ctx, 'Operaciones', 'operacion_id', 'OP-1'), perfilCtx, true
  );
  const detalleLecturaPosterior = webDetalleRespuestaDesdeDatosV18_(
    movimientoNuevo, personaNueva, 'America/El_Salvador', tareasNuevas, [], [], 'ONBOARDING'
  );
  onboardingAfirmarV18_(JSON.stringify(salidaNueva.detalle) === JSON.stringify(detalleLecturaPosterior), 'respuesta creada equivale al detalle contextual posterior');
  onboardingAfirmarV18_(salidaNueva.detalle.movimiento.codigo === 'ONB-2026-0008', 'detalle incluye correlativo autoritativo');
  onboardingAfirmarV18_(salidaNueva.detalle.persona.estado_laboral === 'PREINGRESO', 'persona nueva coincide con detalle');
  onboardingAfirmarV18_(salidaNueva.detalle.tareas.length === 2, 'detalle incluye todas las tareas generadas');
  onboardingAfirmarV18_(salidaNueva.detalle.accesos.length === 0 && salidaNueva.detalle.activos.length === 0, 'persona nueva tiene historiales vacíos sin cargar esas tablas');
  onboardingAfirmarV18_(salidaNueva.dashboard_patch.movimiento.movimiento_id === movimientoNuevo.movimiento_id, 'dashboard patch identifica el movimiento');
  onboardingAfirmarV18_(salidaNueva.dashboard_patch.resumen_delta.movimientos_abiertos === 1, 'dashboard patch incrementa abiertos');
  onboardingAfirmarV18_(salidaNueva.dashboard_patch.mis_tareas.length === 1, 'mis tareas solo incluye asignaciones del usuario actual');
  onboardingAfirmarV18_(!Object.prototype.hasOwnProperty.call(ctx.tables, 'Accesos'), 'persona nueva no carga Accesos');
  onboardingAfirmarV18_(!Object.prototype.hasOwnProperty.call(ctx.tables, 'Activos'), 'persona nueva no carga Activos');

  const datosSinHistorial = onboardingFixtureTablasV18_({
    Personas: [], Movimientos: [], Tareas: [], Accesos: [], Activos: [], Auditoria: []
  });
  const ctxSinHistorial = webTestContextoV18_(datosSinHistorial, true);
  const perfilSinHistorial = authConstruirPerfilContextoV18_(ctxSinHistorial, email);
  ctxLeerTablaV18_(ctxSinHistorial, 'Movimientos');
  const preparadaSinHistorial = movPrepararOnboarding_(entrada, ctxSinHistorial, perfilSinHistorial);
  const tareasSinHistorial = movGenerarTareas_(preparadaSinHistorial, ctxSinHistorial);
  onboardingAfirmarV18_(movSiguienteCodigo_('ONBOARDING', new Date('2026-10-01T12:00:00Z'), ctxSinHistorial) === 'ONB-2026-0001',
    'el correlativo anual vuelve al primer código cuando no quedan movimientos');
  onboardingAfirmarV18_(!!preparadaSinHistorial.nombre_completo && tareasSinHistorial.length === 2,
  'se puede preparar una persona y generar tareas desde una base operativa vacía');

  const existingData = onboardingFixtureTablasV18_({
    Personas: [{ persona_id: 'P-OLD', nombre_completo: 'Persona anterior', correo_corporativo: 'old@example.test', estado_laboral: 'INACTIVO' }],
    Accesos: [{ acceso_id: 'A-OLD', persona_id: 'P-OLD', sistema_id: 'S-1', usuario_sistema: '', estado: 'REVOCADO', movimiento_alta_id: 'M-OLD', fecha_alta: new Date('2024-01-01T12:00:00Z'), movimiento_baja_id: 'M-OLD', fecha_revocacion: new Date('2024-02-01T12:00:00Z'), confirmado_por: 'it@example.test' }],
    Activos: [{ asignacion_id: 'AS-OLD', persona_id: 'P-OLD', tipo_activo: 'LAPTOP', identificador: 'L-1', descripcion: '', fecha_asignacion: new Date('2024-01-01T12:00:00Z'), movimiento_alta_id: 'M-OLD', estado: 'DEVUELTO', fecha_devolucion: new Date('2024-02-01T12:00:00Z'), devolucion_confirmada_por: 'it@example.test' }]
  });
  const existingCtx = webTestContextoV18_(existingData, true);
  const existingProfile = authConstruirPerfilContextoV18_(existingCtx, email);
  ctxLeerTablaV18_(existingCtx, 'Movimientos');
  const existingInput = { ...entrada, persona_id: 'P-OLD' };
  const existingPrepared = movPrepararOnboarding_(existingInput, existingCtx, existingProfile);
  onboardingAfirmarV18_(existingPrepared.persona_id === 'P-OLD', 'persona existente se reutiliza');
  const existingTasks = movGenerarTareas_(existingPrepared, existingCtx);
  const existingPerson = ctxPorIndiceV18_(existingCtx, 'Personas', 'persona_id', 'P-OLD');
  const existingMovement = onboardingMovimientoFixtureV18_(existingPrepared, 'P-OLD', 'ONB-2026-0008');
  const existingResult = movConstruirDetalleYDashboardCreacionV18_(
    existingCtx, existingMovement, existingPerson,
    onboardingMaterializarTareasV18_(existingTasks, existingMovement, email),
    ctxPorIndiceV18_(existingCtx, 'Operaciones', 'operacion_id', 'OP-1'), existingProfile, false
  );
  const detalleExistentePosterior = webDetalleRespuestaDesdeDatosV18_(
    existingMovement, existingPerson, 'America/El_Salvador',
    onboardingMaterializarTareasV18_(existingTasks, existingMovement, email),
    existingData.Accesos.slice(1).map(row => Object.fromEntries(DB.Accesos.map((key, i) => [key, row[i]]))),
    existingData.Activos.slice(1).map(row => Object.fromEntries(DB.Activos.map((key, i) => [key, row[i]]))),
    'ONBOARDING'
  );
  onboardingAfirmarV18_(JSON.stringify(existingResult.detalle) === JSON.stringify(detalleExistentePosterior), 'respuesta de persona existente conserva detalle legacy');
  onboardingAfirmarV18_(existingResult.detalle.persona.nombre_completo === 'Persona anterior', 'detalle conserva los datos de la persona existente');
  onboardingAfirmarV18_(existingResult.detalle.accesos.length === 1 && existingResult.detalle.activos.length === 1, 'detalle de persona existente conserva historiales');
  onboardingAfirmarV18_(existingCtx.metrics.tables.Accesos.loads === 1 && existingCtx.metrics.tables.Activos.loads === 1, 'historiales se cargan una vez solo para persona existente');

  onboardingEsperarErrorV18_(() => {
    const c = webTestContextoV18_(onboardingFixtureTablasV18_({ Personas: [{ persona_id: 'P-ACT', nombre_completo: 'Activa', estado_laboral: 'ACTIVO' }] }), true);
    movPrepararOnboarding_({ ...entrada, persona_id: 'P-ACT' }, c, authConstruirPerfilContextoV18_(c, email));
  }, 'persona ya figura como empleada activa');
  onboardingEsperarErrorV18_(() => {
    const c = webTestContextoV18_(onboardingFixtureTablasV18_({ Personas: [{ persona_id: 'P-OPEN', nombre_completo: 'En curso', estado_laboral: 'PREINGRESO' }], Movimientos: [{ movimiento_id: 'M-OPEN', persona_id: 'P-OPEN', estado: 'NUEVO' }] }), true);
    ctxLeerTablaV18_(c, 'Movimientos');
    movPrepararOnboarding_({ ...entrada, persona_id: 'P-OPEN' }, c, authConstruirPerfilContextoV18_(c, email));
  }, 'persona ya tiene un movimiento abierto');
  onboardingEsperarErrorV18_(() => {
    const c = webTestContextoV18_(onboardingFixtureTablasV18_({ Operaciones: [{ operacion_id: 'OP-1', activa: false }] }), true);
    movPrepararOnboarding_(entrada, c, perfil);
  }, 'Operación inexistente o inactiva');
  onboardingEsperarErrorV18_(() => {
    const c = webTestContextoV18_(onboardingFixtureTablasV18_({ Catalogos: [{ tipo: 'DEPARTAMENTO', codigo: 'OTRO', activo: true }] }), true);
    movPrepararOnboarding_(entrada, c, authConstruirPerfilContextoV18_(c, email));
  }, 'Catálogo inválido o inactivo');
  onboardingEsperarErrorV18_(() => {
    const c = webTestContextoV18_(onboardingFixtureTablasV18_({
      Usuarios: [
        { email: 'rrhh@example.test', nombre: 'RRHH', activo: true },
        { email: 'it@example.test', nombre: 'IT', activo: false },
        { email: 'gerencia@example.test', nombre: 'Gerencia', activo: true }
      ]
    }), true);
    movPrepararOnboarding_(entrada, c, authConstruirPerfilContextoV18_(c, email));
  }, 'no es un usuario activo');
  onboardingEsperarErrorV18_(() => {
    const c = webTestContextoV18_(onboardingFixtureTablasV18_({ Permisos: [
      { email: 'rrhh@example.test', rol: 'RRHH', operacion_id: 'OP-1' },
      { email: 'gerencia@example.test', rol: 'GERENCIA', operacion_id: 'OP-1' }
    ] }), true);
    movPrepararOnboarding_(entrada, c, authConstruirPerfilContextoV18_(c, email));
  }, 'no tiene el rol IT');
  onboardingEsperarErrorV18_(() => {
    const c = webTestContextoV18_(onboardingFixtureTablasV18_({ Plantillas: [{ ...onboardingPlantillaV18_('ON-001', 'RRHH'), dependencia_codigo: 'NO-EXISTE' }] }), true);
    const p = authConstruirPerfilContextoV18_(c, email);
    movGenerarTareas_(movPrepararOnboarding_(entrada, c, p), c);
  }, 'Dependencia inexistente');
  onboardingEsperarErrorV18_(() => {
    const c = webTestContextoV18_(onboardingFixtureTablasV18_(), true);
    movPrepararOnboarding_(entrada, c, { email, permisos: [{ rol: 'IT', operacion_id: 'OP-1' }] });
  }, 'No tenés permisos suficientes');
  const adminGlobalCtx = webTestContextoV18_(onboardingFixtureTablasV18_({ Permisos: [
    { email, rol: 'RRHH', operacion_id: 'OP-1' },
    { email: 'it@example.test', rol: 'IT', operacion_id: 'OP-1' },
    { email: 'gerencia@example.test', rol: 'GERENCIA', operacion_id: 'OP-1' },
    { email, rol: 'ADMIN', operacion_id: '*' }
  ] }), true);
  const adminGlobal = authConstruirPerfilContextoV18_(adminGlobalCtx, email);
  onboardingAfirmarV18_(movPrepararOnboarding_(entrada, adminGlobalCtx, adminGlobal).creado_por === email, 'ADMIN global autorizado');

  return { ok: true, pruebas: [
    'persona nueva y existente, historiales y detalle semántico',
    'operación, catálogo, responsables y permisos locales/globales',
    'plantillas condicionales, reglas de responsable y dependencias',
    'correlativo anual sobre snapshot',
    'dashboard patch y tareas propias',
    'Accesos/Activos omitidos para persona nueva y cargados para existente'
  ] };
}


function onboardingFixtureTablasV18_(overrides) {
  const rows = Object.assign({
    Operaciones: [{ operacion_id: 'OP-1', pais: 'SV', nombre: 'El Salvador', zona_horaria: 'America/El_Salvador', activa: true }],
    Usuarios: [
      { email: 'rrhh@example.test', nombre: 'RRHH', activo: true },
      { email: 'it@example.test', nombre: 'IT', activo: true },
      { email: 'gerencia@example.test', nombre: 'Gerencia', activo: true }
    ],
    Permisos: [
      { email: 'rrhh@example.test', rol: 'RRHH', operacion_id: 'OP-1' },
      { email: 'it@example.test', rol: 'IT', operacion_id: 'OP-1' },
      { email: 'gerencia@example.test', rol: 'GERENCIA', operacion_id: 'OP-1' }
    ],
    Catalogos: [
      { tipo: 'DEPARTAMENTO', codigo: 'TECNICOS', nombre: 'Técnicos', codigo_padre: '', activo: true },
      { tipo: 'PUESTO', codigo: 'SOPORTE', nombre: 'Soporte', codigo_padre: 'TECNICOS', activo: true }
    ],
    Personas: [],
    Movimientos: [{ movimiento_id: 'M-PREV', codigo: 'ONB-2026-0007', tipo: 'ONBOARDING', estado: 'COMPLETADO' }],
    Tareas: [],
    PerfilesProceso: [],
    AjustesPlantillas: [],
    ReglasHitos: [],
    Sistemas: [],
    Plantillas: [
      onboardingPlantillaV18_('ON-001', 'RRHH'),
      { ...onboardingPlantillaV18_('ON-002', 'ASIGNAR_EQUIPO'), condicion: 'EQUIPO_ASIGNADO', dependencia_codigo: 'ON-001' }
    ],
    ReglasResponsables: [{ operacion_id: 'OP-1', accion: 'ASIGNAR_EQUIPO', rol_responsable: 'IT', seleccion_manual: false }],
    Accesos: [],
    Activos: [],
    Auditoria: [],
    Configuracion: [{ clave: 'PROCEDIMIENTOS_V19_ACTIVO', valor: 'NO', descripcion: 'Feature flag' }]
  }, overrides || {});
  return Object.keys(rows).reduce((tables, tabla) => {
    tables[tabla] = [DB[tabla], ...rows[tabla].map(obj => DB[tabla].map(col => obj[col] == null ? '' : obj[col]))];
    return tables;
  }, {});
}


function onboardingPlantillaV18_(codigo, responsable) {
  return {
    plantilla_id: 'TPL-' + codigo, codigo, version: 1, tipo_movimiento: 'ONBOARDING',
    descripcion: 'Tarea ' + codigo, categoria: 'GENERAL', pais: 'TODOS', operacion_id: 'TODOS',
    departamento_id: 'TODOS', puesto_id: 'TODOS', perfil: 'TODOS', regla_responsable: responsable,
    momento: 'ANTES_INGRESO', obligatoria: true, critica_preingreso: false, desfase_dias: 0,
    dependencia_codigo: '', sistema_id: '', condicion: 'SIEMPRE', activa: true
  };
}


function onboardingEntradaCreacionV18_() {
  return {
    nombre_completo: 'Persona de Prueba', operacion_id: 'OP-1', departamento_id: 'TECNICOS',
    puesto_id: 'SOPORTE', fecha_ingreso: '2026-11-02', rrhh_email: 'rrhh@example.test',
    it_email: 'it@example.test', jefatura_email: 'gerencia@example.test', observaciones: '',
    condiciones: { EQUIPO_ASIGNADO: true }
  };
}


function onboardingPerfilCreacionV18_(email) {
  return { email, permisos: [{ rol: 'RRHH', operacion_id: 'OP-1' }] };
}


function onboardingMovimientoFixtureV18_(datos, personaId, codigo) {
  return {
    movimiento_id: 'M-CREATED', codigo, persona_id: personaId, tipo: 'ONBOARDING',
    operacion_id: datos.operacion_id, departamento_id: datos.departamento_id,
    puesto_id: datos.puesto_id, perfil: datos.perfil, jefatura_email: datos.jefatura_email,
    rrhh_email: datos.rrhh_email, it_email: datos.it_email, fecha_efectiva: datos.fecha_ingreso,
    registrado_at: new Date('2026-10-01T12:00:00Z'), creado_por: datos.creado_por,
    estado: 'NUEVO', ticket_referencia: '', cerrado_at: '', observaciones: datos.observaciones
  };
}


function onboardingMaterializarTareasV18_(plantillas, movimiento, usuario) {
  return plantillas.map((t, i) => ({
    tarea_id: 'T-CREATED-' + (i + 1), movimiento_id: movimiento.movimiento_id,
    plantilla_id: t.plantilla_id, origen: 'PLANTILLA', codigo_catalogo: t.codigo_catalogo,
    descripcion: t.descripcion, categoria: t.categoria, sistema_id: t.sistema_id,
    responsable_rol: t.responsable_rol, responsable_email: t.responsable_email,
    obligatoria: t.obligatoria, critica_preingreso: t.critica_preingreso,
    fecha_limite: t.fecha_limite, estado: 'PENDIENTE', motivo_bloqueo: '', observaciones: '',
    creado_at: movimiento.registrado_at, creado_por: usuario, completado_at: '', completado_por: ''
  }));
}


function onboardingEsperarErrorV18_(fn, esperado) {
  let mensaje = '';
  try { fn(); } catch (error) { mensaje = error.message || ''; }
  if (!mensaje.includes(esperado)) throw new Error('Prueba creación V1.8: esperado ' + esperado + ', recibido ' + mensaje);
}


function onboardingAfirmarV18_(condicion, nombre) {
  if (!condicion) throw new Error('Prueba creación V1.8: ' + nombre);
}
