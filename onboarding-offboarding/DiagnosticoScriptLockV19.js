/** Diagnóstico temporal, sin efectos sobre datos ni sobre el worker. */
const PRUEBA_SCRIPTLOCK_V19_RETENCION_MS_ = 15000;
const PRUEBA_SCRIPTLOCK_V19_ESPERA_CONSULTA_MS_ = 2000;
const PRUEBA_SCRIPTLOCK_V19_ESPERA_ADQUISICION_MS_ = 1000;

/**
 * Adquiere el ScriptLock compartido con el worker y lo mantiene hasta 15 s
 * para permitir iniciar manualmente la función de consulta en otra sesión.
 */
function pruebaMantenerScriptLockV19() {
  authExigirAdminGlobal_();
  const started = new Date();
  const startedMs = Date.now();
  const lock = LockService.getScriptLock();
  let acquired = false;
  let released = false;
  let failure = '';
  try {
    acquired = lock.tryLock(PRUEBA_SCRIPTLOCK_V19_ESPERA_ADQUISICION_MS_);
    if (acquired) {
      try {
        Utilities.sleep(PRUEBA_SCRIPTLOCK_V19_RETENCION_MS_);
      } catch (error) {
        failure = 'fallo durante la retención: ' + pruebaScriptLockV19Error_(error);
      } finally {
        try {
          lock.releaseLock();
          released = true;
        } catch (error) {
          failure = 'fallo al liberar el lock: ' + pruebaScriptLockV19Error_(error);
        }
        if (released) acquired = false;
      }
    }
  } catch (error) {
    failure = pruebaScriptLockV19Error_(error);
    if (acquired) {
      try { lock.releaseLock(); released = true; }
      catch (releaseError) { failure += '; fallo al liberar: ' + pruebaScriptLockV19Error_(releaseError); }
      acquired = false;
    }
  } finally {
    if (acquired) {
      try { lock.releaseLock(); released = true; }
      catch (releaseError) { failure = 'fallo al liberar el lock: ' + pruebaScriptLockV19Error_(releaseError); }
    }
  }
  const result = {
    prueba: 'MANTENER_SCRIPTLOCK_V19',
    resultado: failure ? 'ERROR' : (released ? 'LOCK_ADQUIRIDO_Y_LIBERADO' : 'LOCK_NO_ADQUIRIDO'),
    inicio_utc: started.toISOString(), fin_utc: new Date().toISOString(),
    espera_adquisicion_ms: PRUEBA_SCRIPTLOCK_V19_ESPERA_ADQUISICION_MS_,
    retencion_solicitada_ms: acquired || released ? PRUEBA_SCRIPTLOCK_V19_RETENCION_MS_ : 0,
    duracion_ms: Date.now() - startedMs,
    lock_liberado: released,
    escrituras_sheets: 0, llamadas_mailapp: 0
  };
  if (failure) result.error = failure;
  Logger.log(JSON.stringify(result));
  return result;
}

/** Intenta adquirir durante 2 s el mismo ScriptLock, sin iniciar trabajo. */
function pruebaConsultarContencionScriptLockV19() {
  authExigirAdminGlobal_();
  const started = new Date();
  const startedMs = Date.now();
  const lock = LockService.getScriptLock();
  let acquired = false;
  let released = false;
  let failure = '';
  try {
    acquired = lock.tryLock(PRUEBA_SCRIPTLOCK_V19_ESPERA_CONSULTA_MS_);
  } catch (error) {
    failure = pruebaScriptLockV19Error_(error);
  } finally {
    if (acquired) {
      try { lock.releaseLock(); released = true; }
      catch (error) { failure = 'fallo al liberar el lock: ' + pruebaScriptLockV19Error_(error); }
    }
  }
  const result = {
    prueba: 'CONSULTAR_CONTENCION_SCRIPTLOCK_V19',
    resultado: failure ? 'ERROR' : (acquired ? 'INCONCLUSO_LOCK_LIBRE_AL_ADQUIRIR' : 'CONTENCION_CONFIRMADA'),
    inicio_utc: started.toISOString(), fin_utc: new Date().toISOString(),
    espera_adquisicion_ms: PRUEBA_SCRIPTLOCK_V19_ESPERA_CONSULTA_MS_,
    lock_adquirido: acquired, lock_liberado: released,
    trabajo_iniciado: false, escrituras_sheets: 0, llamadas_mailapp: 0,
    duracion_ms: Date.now() - startedMs
  };
  if (failure) result.error = failure;
  Logger.log(JSON.stringify(result));
  return result;
}

function pruebaScriptLockV19Error_(error) {
  return String(error && error.message || error || 'error desconocido').replace(/[\r\n\t]+/g, ' ').slice(0, 160);
}
