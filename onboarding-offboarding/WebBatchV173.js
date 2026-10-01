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

  const inicio =
    Date.now();


  const datos =
    webBatchPreparar_(
      entrada
    );


  const cambios =
    [];


  datos.sistemas.forEach(
    sistemaId => {

      /**
       * Fuente de verdad:
       * backend existente y ya probado.
       */
      apiConfirmarRecepcionAcceso({

        movimiento_id:
          datos.movimiento_id,

        sistema_id:
          sistemaId,

        usuario_sistema:
          '',

        observaciones:
          ''

      });


      cambios.push({

        sistema_id:
          sistemaId,

        estado_acceso:
          'REPORTADO',

        tarea_recepcion:
          'COMPLETADA'

      });

    }
  );


  return {

    ok: true,

    version:
      WEB_BATCH_VERSION,

    tipo:
      'RECEPCION',

    movimiento_id:
      datos.movimiento_id,

    procesados:
      cambios.length,

    cambios:
      cambios,

    elapsed_ms:
      Date.now() -
      inicio

  };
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

  const inicio =
    Date.now();


  const datos =
    webBatchPreparar_(
      entrada
    );


  const cambios =
    [];


  datos.sistemas.forEach(
    sistemaId => {

      apiConfirmarAccesoHabilitado({

        movimiento_id:
          datos.movimiento_id,

        sistema_id:
          sistemaId,

        usuario_sistema:
          ''

      });


      cambios.push({

        sistema_id:
          sistemaId,

        estado_acceso:
          'HABILITADO'

      });

    }
  );


  return {

    ok: true,

    version:
      WEB_BATCH_VERSION,

    tipo:
      'HABILITACION',

    movimiento_id:
      datos.movimiento_id,

    procesados:
      cambios.length,

    cambios:
      cambios,

    elapsed_ms:
      Date.now() -
      inicio

  };
}