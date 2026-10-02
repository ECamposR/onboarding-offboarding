/**
 * ============================================================
 * ONBOARDING / OFFBOARDING
 * WebBatchV173.gs
 * Versión: 1.7.3
 * ============================================================
 *
 * OPTIMIZACIÓN DE RENDIMIENTO
 * ---------------------------
 *
 * V1.7.2:
 *
 * Navegador
 *    ↓
 * operación
 *    ↓
 * backend negocio
 *    ↓
 * apiDetalleOnboarding()
 *    ↓
 * releer movimiento, persona, tareas,
 * accesos, activos...
 *
 *
 * V1.7.3:
 *
 * Navegador
 *    ↓
 * operación
 *    ↓
 * backend negocio
 *    ↓
 * devolver únicamente DELTA
 *
 *
 * El navegador mantiene el detalle abierto en memoria
 * y aplica los cambios localmente.
 *
 *
 * PRINCIPIO DE SEGURIDAD
 * ----------------------
 *
 * Esta aplicación:
 *
 * - NO almacena contraseñas.
 * - NO almacena credenciales.
 * - NO almacena usuarios de sistemas externos.
 * - NO sustituye Bitwarden.
 *
 * usuario_sistema permanece vacío en los flujos Web.
 */


const WEB_BATCH_VERSION = '1.7.3';


/**
 * ============================================================
 * UTILIDADES
 * ============================================================
 */

function webBatchTexto_(
  valor,
  max = 150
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
      'Uno de los valores excede la longitud permitida.'
    );

  }


  return texto;
}


/**
 * ============================================================
 * VALIDACIÓN COMÚN
 * ============================================================
 */

function webBatchPreparar_(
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
    webBatchTexto_(
      entrada.movimiento_id,
      100
    );


  if (!movimientoId) {

    throw new Error(
      'Movimiento requerido.'
    );

  }


  /**
   * Una única lectura/validación de movimiento
   * para toda la operación por lote.
   */
  const movimiento =
    tareaMovimiento_(
      movimientoId
    );


  if (
    movimiento.tipo !==
    'ONBOARDING'
  ) {

    throw new Error(
      'Esta operación solamente aplica al onboarding.'
    );

  }


  tareaExigirAccesoMovimiento_(
    movimiento
  );


  const sistemasEntrada =
    Array.isArray(
      entrada.sistemas
    )
      ? entrada.sistemas
      : [];


  if (
    sistemasEntrada.length === 0
  ) {

    throw new Error(
      'Seleccioná al menos un sistema.'
    );

  }


  if (
    sistemasEntrada.length > 20
  ) {

    throw new Error(
      'Demasiados sistemas en una sola operación.'
    );

  }


  const sistemas =
    sistemasEntrada.map(
      valor => {

        const sistemaId =
          webBatchTexto_(
            typeof valor === 'object'
              ? valor.sistema_id
              : valor,
            50
          );


        if (!sistemaId) {

          throw new Error(
            'Sistema requerido.'
          );

        }


        return sistemaId;

      }
    );


  if (
    new Set(sistemas).size !==
    sistemas.length
  ) {

    throw new Error(
      'Existen sistemas duplicados en la selección.'
    );

  }


  return {

    movimiento:
      movimiento,

    movimiento_id:
      movimientoId,

    sistemas:
      sistemas

  };
}


/**
 * ============================================================
 * RECEPCIÓN DE CREDENCIALES
 * ============================================================
 *
 * IMPORTANTE:
 *
 * Seguimos utilizando el backend V1.5 ya probado.
 *
 * La optimización consiste en NO ejecutar después:
 *
 * apiDetalleOnboarding()
 *
 * que era una segunda ronda importante de lecturas.
 */

function apiWebConfirmarRecepcionAccesosLote(
  entrada
) {
  return perfV18Ejecutar_('apiWebConfirmarRecepcionAccesosLote', medicion =>
    webBatchEjecutarContextoV18_(entrada, 'RECEPCION', medicion)
  );
}


/**
 * ============================================================
 * HABILITACIÓN DE ACCESOS
 * ============================================================
 *
 * Igual que en recepción:
 *
 * - utilizamos las reglas existentes;
 * - NO reconstruimos después todo el detalle.
 */

function apiWebConfirmarAccesosHabilitadosLote(
  entrada
) {
  return perfV18Ejecutar_('apiWebConfirmarAccesosHabilitadosLote', medicion =>
    webBatchEjecutarContextoV18_(entrada, 'HABILITACION', medicion)
  );
}


/**
 * Batch V1.8: un perfil, un lock, snapshot fresco de las tablas mutables,
 * validación completa, planificación sin escrituras y delta autoritativo.
 * Sheets no ofrece commit ACID entre pestañas: un fallo de servicio durante
 * los range writes puede dejar aplicados bloques previos. El reintento vuelve
 * a leer el estado vigente y hace upsert; una auditoría puede repetirse si el
 * write de negocio llegó a Sheets y falló uno posterior.
 */
function webBatchEjecutarContextoV18_(entrada, tipo, medicion) {
  const inicio = Date.now();
  const seleccion = webBatchNormalizarSeleccionV18_(entrada);
  const ctx = ctxCrearV18_({ metricas: !!medicion });
  let lock = null;
  let lockHeld = false;
  try {
    const perfil = authPerfilContextoV18_(ctx);
    if (medicion) medicion.detailMs = 0;
    lock = LockService.getScriptLock();
    const espera = Date.now();
    if (!lock.tryLock(30000)) {
      if (medicion) medicion.lockWaitMs += Date.now() - espera;
      throw new Error('El sistema está procesando otra operación.');
    }
    lockHeld = true;
    if (medicion) medicion.lockWaitMs += Date.now() - espera;

    // Estas tablas son el snapshot autoritativo y se cargan después del lock.
    const movimiento = ctxPorIndiceV18_(ctx, 'Movimientos', 'movimiento_id', seleccion.movimiento_id);
    const sistemas = ctxLeerTablaV18_(ctx, 'Sistemas');
    const tareas = ctxLeerTablaV18_(ctx, 'Tareas');
    const accesos = ctxLeerTablaV18_(ctx, 'Accesos');

    webBatchValidarMovimientoV18_(ctx, movimiento, perfil, tipo);
    const plan = webBatchPlanificarV18_(ctx, {
      movimiento, sistemas, tareas, accesos, seleccion, perfil, tipo
    });

    // El recálculo puede exigir Personas solo al llegar la fecha efectiva.
    let recalc = null;
    if (tipo === 'RECEPCION') {
      const tareasFinales = tareas
        .filter(t => t.movimiento_id === movimiento.movimiento_id)
        .map(t => plan.tareasPorId[t.tarea_id] || t);
      recalc = perfV18Fase_('recalculo', () => tareaPrepararRecalculoContextoV18_(
        ctx, movimiento, tareasFinales, perfil.email,
        'Recepción de accesos'
      ), 'recalcMs');
      plan.eventos.push(...recalc.eventos);
    }

    const delta = webBatchConstruirDeltaV18_(ctx, movimiento, plan, recalc);

    const eventos = plan.eventos;
    const headersAuditoria = ctxCabecerasV18_(ctx, 'Auditoria');
    const hojaAuditoria = ctxHojaV18_(ctx, 'Auditoria');
    const ultimaAuditoria = hojaAuditoria.getLastRow();
    const primeraAuditoria = Math.max(2, ultimaAuditoria + 1);
    ctxAsegurarFilasV18_(ctx, 'Auditoria', primeraAuditoria + eventos.length - 1);
    const filasAccesoInsertadas = plan.accesoFilas.filter(f => f.insert);
    if (filasAccesoInsertadas.length) {
      ctxAsegurarFilasV18_(ctx, 'Accesos', Math.max(...filasAccesoInsertadas.map(f => f.rowNumber)));
    }
    const filasAuditoria = eventos.map(evento => headersAuditoria.map(c => evento[c] ?? ''));

    if (medicion) {
      medicion.batchSystems = seleccion.sistemas.length;
      medicion.batchTasksUpdated = plan.tareaFilas.length;
      medicion.batchAccessInserted = plan.accessInserted;
      medicion.batchAccessUpdated = plan.accessUpdated;
      medicion.batchAuditEvents = eventos.length;
    }

    perfV18Fase_('escritura', () => {
      webBatchEscribirFilasV18_(ctx, 'Tareas', plan.tareaFilas);
      webBatchEscribirFilasV18_(ctx, 'Accesos', plan.accesoFilas);
      if (recalc && recalc.personaActualizada) {
        tareaEscribirFilaContextoV18_(ctx, 'Personas', recalc.personaFila.rowNumber, recalc.personaActualizada);
      }
      if (recalc && recalc.movimientoActualizado) {
        tareaEscribirFilaContextoV18_(ctx, 'Movimientos', recalc.movimientoFila.rowNumber, recalc.movimientoActualizado);
      }
      if (filasAuditoria.length) ctxEscribirRangoV18_(ctx, 'Auditoria', primeraAuditoria, 1, filasAuditoria);
    }, 'writesMs');

    return {
      ok: true,
      version: WEB_BATCH_VERSION,
      tipo,
      movimiento_id: movimiento.movimiento_id,
      procesados: seleccion.sistemas.length,
      cambios: plan.accesosFinales.map(a => ({ sistema_id: a.sistema_id, estado_acceso: a.estado })),
      delta,
      elapsed_ms: Date.now() - inicio
    };
  } finally {
    if (medicion) perfV18AdjuntarMetricasDB_(ctx);
    if (lockHeld) lock.releaseLock();
  }
}


function webBatchConstruirDeltaV18_(ctx, movimiento, plan, recalc) {
  const zona = recalc ? recalc.zona : webBatchZonaV18_(ctx, movimiento);
  const movimientoFinal = recalc ? recalc.movimiento : movimiento;
  return {
    accesos: plan.accesosFinales.map(a => onbSerializarAcceso_(a, zona)),
    tareas: plan.tareaFilas.map(f => tareaSerializarTarea_(f.data, zona)),
    resumen: recalc ? recalc.resumen : tareaResumenEstados_(
      ctxFilasPorIndiceV18_(ctx, 'Tareas', 'movimiento_id', movimiento.movimiento_id).map(r => r.data)
    ),
    movimiento: {
      movimiento_id: movimientoFinal.movimiento_id,
      estado: movimientoFinal.estado,
      estado_etiqueta: tareaEtiquetaMovimiento_(movimientoFinal.estado),
      cerrado_at: movimientoFinal.cerrado_at instanceof Date
        ? Utilities.formatDate(movimientoFinal.cerrado_at, zona, 'yyyy-MM-dd HH:mm:ss')
        : ''
    },
    persona: recalc && recalc.personaActualizada ? recalc.personaActualizada : null
  };
}


function webBatchNormalizarSeleccionV18_(entrada) {
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) throw new Error('Datos inválidos.');
  const movimiento_id = webBatchTexto_(entrada.movimiento_id, 100);
  if (!movimiento_id) throw new Error('Movimiento requerido.');
  const fuente = Array.isArray(entrada.sistemas) ? entrada.sistemas : [];
  if (!fuente.length) throw new Error('Seleccioná al menos un sistema.');
  if (fuente.length > 20) throw new Error('Demasiados sistemas en una sola operación.');
  const sistemas = fuente.map(valor => {
    const id = webBatchTexto_(valor && typeof valor === 'object' ? valor.sistema_id : valor, 50);
    if (!id) throw new Error('Sistema requerido.');
    return id;
  });
  if (new Set(sistemas).size !== sistemas.length) throw new Error('Existen sistemas duplicados en la selección.');
  return { movimiento_id, sistemas };
}


function webBatchValidarMovimientoV18_(ctx, movimiento, perfil, tipo) {
  if (!movimiento) throw new Error('Movimiento inexistente.');
  if (movimiento.tipo !== 'ONBOARDING') throw new Error('Esta operación solamente aplica al onboarding.');
  onbExigirAbierto_(movimiento);
  const rolesAcceso = ['RRHH', 'IT', 'GERENCIA', 'ADMIN'];
  if (!rolesAcceso.some(rol => authTienePermisoContextoV18_(perfil, rol, movimiento.operacion_id, ctx))) {
    throw new Error('No tenés acceso a este movimiento.');
  }
  if (tipo === 'HABILITACION' &&
      !['IT', 'ADMIN'].some(rol => authTienePermisoContextoV18_(perfil, rol, movimiento.operacion_id, ctx))) {
    throw new Error('No tenés permisos suficientes para esta operación.');
  }
}


function webBatchPlanificarV18_(ctx, args) {
  const { movimiento, sistemas, tareas, accesos, seleccion, perfil, tipo } = args;
  const esRecepcion = tipo === 'RECEPCION';
  const admin = tareaEsAdminGlobal_(perfil);
  const tareasPorSistema = Object.create(null);
  const accesosPorSistema = Object.create(null);
  tareas.filter(t => t.movimiento_id === movimiento.movimiento_id).forEach(t => {
    if (t.categoria === 'CREDENCIALES' && (/^ON-005-/.test(String(t.codigo_catalogo || '')) || /^ON-030-/.test(String(t.codigo_catalogo || '')))) {
      (tareasPorSistema[t.sistema_id] || (tareasPorSistema[t.sistema_id] = [])).push(t);
    }
  });
  accesos.filter(a => a.persona_id === movimiento.persona_id).forEach(a => {
    (accesosPorSistema[a.sistema_id] || (accesosPorSistema[a.sistema_id] = [])).push(a);
  });
  const sistemasPorId = Object.create(null);
  sistemas.forEach(s => { sistemasPorId[s.sistema_id] = s; });
  const tareasPorId = Object.create(null);
  const tareaFilas = [];
  const accesoFilas = [];
  const accesosFinales = [];
  const eventos = [];
  let accessInserted = 0;
  let accessUpdated = 0;
  let insertarDesde = null;

  // Validación y cálculo puros para TODA la selección antes de emitir writes.
  seleccion.sistemas.forEach(sistemaId => {
    const sistema = sistemasPorId[sistemaId];
    if (!sistema || sistema.activo !== true) throw new Error('Sistema inexistente o inactivo.');
    let tarea = null;
    if (esRecepcion) {
      const candidatas = tareasPorSistema[sistemaId] || [];
      if (candidatas.length !== 1) throw new Error('No se encontró una tarea única de recepción para ese sistema.');
      tarea = candidatas[0];
      if (!admin && authNormalizarEmail_(tarea.responsable_email) !== perfil.email) {
        throw new Error('No sos responsable de confirmar este acceso.');
      }
      if (!['PENDIENTE', 'EN_PROGRESO', 'COMPLETADA', 'NO_APLICA', 'BLOQUEADA'].includes(tarea.estado)) {
        throw new Error('El estado de la tarea de recepción no es válido.');
      }
    }
    const existentes = accesosPorSistema[sistemaId] || [];
    if (existentes.length > 1) throw new Error('Existen accesos duplicados para el mismo sistema.');
    const existente = existentes[0] || null;
    if (existente && !['REPORTADO', 'HABILITADO', 'REVOCADO'].includes(existente.estado)) {
      throw new Error('El estado del acceso no es válido.');
    }
    const ahora = new Date();
    const estadoFinal = esRecepcion && existente && existente.estado === 'HABILITADO'
      ? 'HABILITADO'
      : (esRecepcion ? 'REPORTADO' : 'HABILITADO');
    let acceso;
    let eventoAcceso = null;
    if (!existente) {
      acceso = {
        acceso_id: dbNuevoId_(), persona_id: movimiento.persona_id, sistema_id: sistemaId,
        usuario_sistema: '', estado: estadoFinal, movimiento_alta_id: movimiento.movimiento_id,
        fecha_alta: estadoFinal === 'HABILITADO' ? ahora : '', movimiento_baja_id: '',
        fecha_revocacion: '', confirmado_por: perfil.email
      };
      accessInserted++;
      if (insertarDesde === null) insertarDesde = ctxLimitesFilasV18_(ctx, 'Accesos').firstAvailableRow;
      accesoFilas.push({ rowNumber: insertarDesde++, data: acceso, insert: true });
      eventoAcceso = tareaCrearEventoAuditoriaV18_(perfil.email, 'ACCESO', acceso.acceso_id, 'CREAR_ACCESO', '', {
        persona_id: movimiento.persona_id, sistema_id: sistemaId, estado: estadoFinal
      }, 'Acceso registrado desde onboarding');
    } else {
      // Conserva la semántica de V1.7.3: incluso una habilitación repetida
      // registra ACTUALIZAR_ACCESO; la auditoría repetida queda como deuda.
      acceso = { ...existente, estado: estadoFinal, confirmado_por: perfil.email };
      if (existente.estado === 'REVOCADO' && estadoFinal !== 'REVOCADO') {
        acceso.movimiento_alta_id = movimiento.movimiento_id;
        acceso.movimiento_baja_id = '';
        acceso.fecha_revocacion = '';
      }
      if (estadoFinal === 'HABILITADO' && !existente.fecha_alta) acceso.fecha_alta = ahora;
      accessUpdated++;
      const filasAcceso = ctxFilasPorIndiceV18_(ctx, 'Accesos', 'acceso_id', existente.acceso_id);
      if (filasAcceso.length !== 1) throw new Error('Existen identificadores duplicados en Accesos.');
      accesoFilas.push({ rowNumber: filasAcceso[0].rowNumber, data: acceso });
      eventoAcceso = tareaCrearEventoAuditoriaV18_(perfil.email, 'ACCESO', existente.acceso_id, 'ACTUALIZAR_ACCESO', {
        estado: existente.estado, usuario_sistema: existente.usuario_sistema
      }, { estado: acceso.estado, usuario_sistema: acceso.usuario_sistema }, 'Actualización desde onboarding');
    }
    accesosFinales.push(acceso);
    if (tarea && !tareaEsResuelta_(tarea.estado)) {
      const observaciones = 'Usuarios/credenciales recibidos';
      const tareaActualizada = {
        ...tarea, estado: 'COMPLETADA', motivo_bloqueo: '',
        observaciones: tareaAgregarNota_(tarea.observaciones, observaciones),
        completado_at: ahora, completado_por: perfil.email
      };
      tareasPorId[tarea.tarea_id] = tareaActualizada;
      const filasTarea = ctxFilasPorIndiceV18_(ctx, 'Tareas', 'tarea_id', tarea.tarea_id);
      if (filasTarea.length !== 1) throw new Error('Existen identificadores duplicados en Tareas.');
      const fila = filasTarea[0];
      tareaFilas.push({ rowNumber: fila.rowNumber, data: tareaActualizada });
      eventos.push(tareaCrearEventoAuditoriaV18_(perfil.email, 'TAREA', tarea.tarea_id,
        'COMPLETAR_TAREA_AUTOMATICA', { estado: tarea.estado }, { estado: 'COMPLETADA' }, observaciones));
    }
    if (eventoAcceso) eventos.push(eventoAcceso);
  });

  // Validación de columnas/eventos durante planning: no descubrir errores de negocio/schema tras iniciar writes.
  const cols = ctxColumnasV18_(ctx, 'Auditoria');
  eventos.forEach(evento => Object.keys(evento).forEach(campo => {
    if (!cols.includes(campo)) throw new Error('Campo desconocido en Auditoria: ' + campo);
  }));
  return { tareasPorId, tareaFilas, accesoFilas, accesosFinales, eventos, accessInserted, accessUpdated };
}


function webBatchEscribirFilasV18_(ctx, tabla, cambios) {
  if (!cambios.length) return;
  const columnas = ctxCabecerasV18_(ctx, tabla);
  const ordenados = cambios.slice().sort((a, b) => a.rowNumber - b.rowNumber);
  let inicio = 0;
  while (inicio < ordenados.length) {
    let fin = inicio + 1;
    while (fin < ordenados.length &&
           ordenados[fin].rowNumber === ordenados[fin - 1].rowNumber + 1 &&
           !!ordenados[fin].insert === !!ordenados[fin - 1].insert) fin++;
    const grupo = ordenados.slice(inicio, fin);
    const valores = grupo.map(c => columnas.map(col => c.data[col] ?? ''));
    ctxEscribirRangoV18_(ctx, tabla, grupo[0].rowNumber, 1, valores);
    inicio = fin;
  }
}


function webBatchZonaV18_(ctx, movimiento) {
  const operacion = ctxPorIndiceV18_(ctx, 'Operaciones', 'operacion_id', movimiento.operacion_id);
  return operacion && operacion.zona_horaria || Session.getScriptTimeZone();
}
