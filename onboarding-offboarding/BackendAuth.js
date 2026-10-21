
/**
 * ============================================================
 * ONBOARDING / OFFBOARDING
 * BackendAuth.gs
 * Versión: 1.2.0
 * ============================================================
 *
 * Autenticación mediante Google Workspace.
 *
 * Autorización mediante:
 * - Usuarios
 * - Permisos
 * - Operaciones
 *
 * No utiliza contraseñas propias.
 */

const AUTH_ROLES = Object.freeze([
  'RRHH',
  'IT',
  'GERENCIA',
  'ADMIN'
]);


/**
 * Normaliza una dirección de correo.
 */
function authNormalizarEmail_(email) {

  if (typeof email !== 'string') {
    return '';
  }

  return email.trim().toLowerCase();

}


/**
 * Obtiene el correo de la sesión activa.
 *
 * IMPORTANTE:
 * No se utiliza Session.getEffectiveUser() para
 * identificar al usuario final.
 *
 * En despliegues ejecutados como propietario,
 * getEffectiveUser() puede identificar al propietario
 * en lugar del visitante.
 */
function authEmailActual_() {

  const email = authNormalizarEmail_(
    Session.getActiveUser().getEmail()
  );

  if (!email) {

    throw new Error(
      'No fue posible identificar tu cuenta de Google. ' +
      'El acceso ha sido denegado.'
    );

  }

  return email;

}


/**
 * Comprueba que una operación esté registrada y activa.
 */
function authOperacionExiste_(operacionId) {

  const operacion = dbPorId_(
    'Operaciones',
    'operacion_id',
    operacionId
  );

  return !!(
    operacion &&
    operacion.activa === true
  );

}


/**
 * Obtiene el perfil del usuario autenticado.
 *
 * Solamente devuelve datos de su propia identidad
 * y sus permisos.
 */
function authPerfil_() {

  const marca = perfV18FaseInicio_('auth');
  try {
    return authPerfilInternoV18_();
  } finally {
    perfV18FaseFin_(marca);
  }

}


function authPerfilInternoV18_() {

  const email = authEmailActual_();

  const usuario = dbPorId_(
    'Usuarios',
    'email',
    email
  );

  if (!usuario || usuario.activo !== true) {

    throw new Error(
      'Tu cuenta no está habilitada para utilizar ' +
      'esta aplicación.'
    );

  }

  const permisos = dbBuscar_(
    'Permisos',
    { email: email }
  ).filter(permiso =>
    AUTH_ROLES.includes(permiso.rol)
  );

  if (!permisos.length) {

    throw new Error(
      'Tu cuenta no tiene permisos asignados.'
    );

  }

  // Evitar permisos globales sobre operaciones inexistentes
  // y descartar asignaciones locales inactivas.

  const permisosValidos = permisos.filter(permiso => {

    if (permiso.operacion_id === '*') {
      return true;
    }

    return authOperacionExiste_(
      permiso.operacion_id
    );

  });

  if (!permisosValidos.length) {

    throw new Error(
      'No tenés operaciones activas autorizadas.'
    );

  }

  return {

    email: email,

    usuario_id: String(usuario.usuario_id || ''),

    nombre: String(usuario.nombre || ''),

    roles: [
      ...new Set(
        permisosValidos.map(p => p.rol)
      )
    ],

    permisos: permisosValidos.map(p => ({
      rol: p.rol,
      operacion_id: p.operacion_id
    }))

  };

}


/**
 * Variante interna V1.8: reconstruye el mismo perfil desde una
 * identidad obtenida por el servidor y snapshots de una ejecución.
 * No acepta identidad desde argumentos públicos del navegador.
 */
function authPerfilContextoV18_(ctx) {

  const marca = perfV18FaseInicio_('auth');
  try {
    return authPerfilContextoInternoV18_(ctx);
  } finally {
    perfV18FaseFin_(marca);
  }

}


function authPerfilContextoInternoV18_(ctx) {

  return authConstruirPerfilContextoV18_(
    ctx,
    authEmailActual_()
  );

}


function authConstruirPerfilContextoV18_(ctx, email) {

  const usuario = ctxPorIndiceV18_(
    ctx,
    'Usuarios',
    'email',
    email
  );

  if (!usuario || usuario.activo !== true) {

    throw new Error(
      'Tu cuenta no está habilitada para utilizar ' +
      'esta aplicación.'
    );

  }

  const permisos = ctxFilasPorIndiceV18_(
    ctx,
    'Permisos',
    'email',
    email
  )
    .map(registro => registro.data)
    .filter(permiso => AUTH_ROLES.includes(permiso.rol));

  if (!permisos.length) {

    throw new Error(
      'Tu cuenta no tiene permisos asignados.'
    );

  }

  const permisosValidos = permisos.filter(permiso => {

    if (permiso.operacion_id === '*') {
      return true;
    }

    return authOperacionExisteContextoV18_(
      ctx,
      permiso.operacion_id
    );

  });

  if (!permisosValidos.length) {

    throw new Error(
      'No tenés operaciones activas autorizadas.'
    );

  }

  return {

    email: email,

    usuario_id: String(usuario.usuario_id || ''),

    nombre: String(usuario.nombre || ''),

    roles: [
      ...new Set(
        permisosValidos.map(p => p.rol)
      )
    ],

    permisos: permisosValidos.map(p => ({
      rol: p.rol,
      operacion_id: p.operacion_id
    }))

  };

}


function authOperacionExisteContextoV18_(ctx, operacionId) {

  const operacion = ctxPorIndiceV18_(
    ctx,
    'Operaciones',
    'operacion_id',
    operacionId
  );

  return !!(
    operacion &&
    operacion.activa === true
  );

}


function authTienePermisoContextoV18_(
  perfil,
  rol,
  operacionId,
  ctx
) {

  if (!AUTH_ROLES.includes(rol)) {
    return false;
  }

  if (!operacionId) {
    return false;
  }

  if (!authOperacionExisteContextoV18_(ctx, operacionId)) {
    return false;
  }

  const adminGlobal = perfil.permisos.some(p =>
    p.rol === 'ADMIN' &&
    p.operacion_id === '*'
  );

  if (adminGlobal) {
    return true;
  }

  return perfil.permisos.some(p =>

    p.rol === rol &&

    (
      p.operacion_id === '*' ||
      p.operacion_id === operacionId
    )

  );

}


function authOperacionesVisiblesContextoV18_(perfil, ctx) {

  const operaciones = ctxLeerTablaV18_(ctx, 'Operaciones')
    .filter(op => op.activa === true);

  const accesoGlobal = perfil.permisos.some(p =>
    p.operacion_id === '*'
  );

  if (accesoGlobal) {

    return operaciones.map(op => ({
      operacion_id: op.operacion_id,
      nombre: op.nombre,
      pais: op.pais
    }));

  }

  const autorizadas = new Set(
    perfil.permisos.map(p => p.operacion_id)
  );

  return operaciones
    .filter(op => autorizadas.has(op.operacion_id))
    .map(op => ({
      operacion_id: op.operacion_id,
      nombre: op.nombre,
      pais: op.pais
    }));

}


/**
 * Comprueba si un perfil dispone de un rol
 * en una operación determinada.
 *
 * El rol ADMIN no concede automáticamente permiso
 * global salvo que exista ADMIN + '*'.
 */
function authTienePermiso_(
  perfil,
  rol,
  operacionId
) {

  if (!AUTH_ROLES.includes(rol)) {
    return false;
  }

  if (!operacionId) {
    return false;
  }

  if (!authOperacionExiste_(operacionId)) {
    return false;
  }

  // Administrador global.
  const adminGlobal = perfil.permisos.some(p =>
    p.rol === 'ADMIN' &&
    p.operacion_id === '*'
  );

  if (adminGlobal) {
    return true;
  }

  return perfil.permisos.some(p =>

    p.rol === rol &&

    (
      p.operacion_id === '*' ||
      p.operacion_id === operacionId
    )

  );

}


/**
 * Exige un rol concreto para una operación.
 *
 * Lanza un error si el usuario no está autorizado.
 */
function authExigir_(
  rol,
  operacionId
) {

  const perfil = authPerfil_();

  if (!authTienePermiso_(perfil, rol, operacionId)) {

    throw new Error(
      'No tenés autorización para realizar esta acción ' +
      'en la operación solicitada.'
    );

  }

  return perfil;

}


/**
 * Exige alguno de los roles indicados.
 *
 * Ejemplo:
 *
 * authExigirAlguno_(
 *   ['RRHH', 'ADMIN'],
 *   'SV-SS'
 * );
 */
function authExigirAlguno_(
  roles,
  operacionId
) {

  const perfil = authPerfil_();

  const autorizado = roles.some(rol =>
    authTienePermiso_(
      perfil,
      rol,
      operacionId
    )
  );

  if (!autorizado) {

    throw new Error(
      'No tenés permisos suficientes para esta operación.'
    );

  }

  return perfil;

}


/**
 * Exige administración global.
 *
 * Se utiliza para funciones de mantenimiento
 * que afectan a toda la base de datos.
 */
function authExigirAdminGlobal_() {

  const perfil = authPerfil_();

  const autorizado = perfil.permisos.some(p =>
    p.rol === 'ADMIN' &&
    p.operacion_id === '*'
  );

  if (!autorizado) {

    throw new Error(
      'Esta operación requiere permisos ' +
      'de administrador global.'
    );

  }

  return perfil;

}


/**
 * Devuelve operaciones visibles para el usuario.
 *
 * El administrador global y los permisos con '*'
 * pueden abarcar todas las operaciones activas.
 */
function authOperacionesVisibles_(perfil) {

  const operaciones = dbBuscar_(
    'Operaciones',
    { activa: true }
  );

  const accesoGlobal = perfil.permisos.some(p =>
    p.operacion_id === '*'
  );

  if (accesoGlobal) {

    return operaciones.map(op => ({
      operacion_id: op.operacion_id,
      nombre: op.nombre,
      pais: op.pais
    }));

  }

  const autorizadas = new Set(
    perfil.permisos.map(p => p.operacion_id)
  );

  return operaciones
    .filter(op =>
      autorizadas.has(op.operacion_id)
    )
    .map(op => ({
      operacion_id: op.operacion_id,
      nombre: op.nombre,
      pais: op.pais
    }));

}


/**
 * ENDPOINT PÚBLICO CONTROLADO.
 *
 * Será utilizado por la interfaz para conocer
 * la identidad y las opciones disponibles.
 *
 * No devuelve registros de empleados ni secretos.
 */
function apiMiPerfil() {

  const perfil = authPerfil_();

  return {

    ok: true,

    usuario: {

      email: perfil.email,

      nombre: perfil.nombre,

      roles: perfil.roles

    },

    operaciones: authOperacionesVisibles_(perfil)

  };

}


/**
 * DIAGNÓSTICO DE IDENTIDAD.
 *
 * Ejecutar manualmente desde Apps Script.
 *
 * No registra correos completos en los logs.
 * No concede permisos.
 */
function diagnosticarIdentidad() {

  const identificada = !!authNormalizarEmail_(
    Session.getActiveUser().getEmail()
  );

  Logger.log(
    'Identidad disponible: ' +
    (identificada ? 'SI' : 'NO')
  );

  return {
    identidadDisponible: identificada
  };

}


/**
 * PRUEBA DE AUTENTICACIÓN Y AUTORIZACIÓN.
 *
 * Ejecutar manualmente después de registrar
 * al administrador en Usuarios y Permisos.
 */
function pruebaAutenticacion() {

  const resultado = apiMiPerfil();

  Logger.log(
    JSON.stringify(resultado, null, 2)
  );

  return resultado;

}
