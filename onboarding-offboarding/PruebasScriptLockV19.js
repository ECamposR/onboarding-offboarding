function pruebaScriptLockV19TemporalPura_() {
  const assert = (condition, message) => { if (!condition) throw new Error('Prueba ScriptLock V1.9: ' + message); };
  const originals = { auth: authExigirAdminGlobal_, lock: LockService.getScriptLock,
    sleep: Utilities.sleep, log: Logger.log, mail: MailApp.sendEmail };
  const logs = [];
  let releases = 0;
  let lockBehavior = 'available';
  try {
    authExigirAdminGlobal_ = () => ({ usuario_id: 'ADMIN-FIXTURE' });
    LockService.getScriptLock = () => ({
      tryLock: wait => { assert(wait === 1000 || wait === 2000, 'timeouts documentados'); return lockBehavior !== 'contended'; },
      releaseLock: () => { releases++; }
    });
    Utilities.sleep = ms => assert(ms === 15000, 'holder conserva el lock 15 segundos');
    Logger.log = value => logs.push(JSON.parse(value));
    MailApp.sendEmail = () => { throw new Error('el diagnóstico no debe llamar MailApp'); };

    const held = pruebaMantenerScriptLockV19();
    assert(held.resultado === 'LOCK_ADQUIRIDO_Y_LIBERADO' && held.lock_liberado && releases === 1,
      'la función holder registra y libera el lock');

    Utilities.sleep = () => { throw new Error('interrupción fixture'); };
    const interrupted = pruebaMantenerScriptLockV19();
    assert(interrupted.resultado === 'ERROR' && interrupted.lock_liberado && releases === 2,
      'el finally libera incluso si falla la espera');

    lockBehavior = 'contended';
    const contention = pruebaConsultarContencionScriptLockV19();
    assert(contention.resultado === 'CONTENCION_CONFIRMADA' && !contention.trabajo_iniciado && releases === 2,
      'timeout de adquisición confirma contención y no libera lock ajeno');

    lockBehavior = 'available';
    const free = pruebaConsultarContencionScriptLockV19();
    assert(free.resultado === 'INCONCLUSO_LOCK_LIBRE_AL_ADQUIRIR' && free.lock_liberado && releases === 3,
      'adquirir el lock significa inconcluso y se libera');
    assert(logs.length === 4 && logs.every(row => row.escrituras_sheets === 0 && row.llamadas_mailapp === 0),
      'cada ejecución registra JSON compacto y sin efectos externos');

    authExigirAdminGlobal_ = () => { throw new Error('ADMIN global requerido'); };
    const priorReleases = releases;
    let denied = false;
    try { pruebaConsultarContencionScriptLockV19(); } catch (_) { denied = true; }
    assert(denied && releases === priorReleases, 'el rechazo ADMIN ocurre antes de adquirir lock');
  } finally {
    authExigirAdminGlobal_ = originals.auth;
    LockService.getScriptLock = originals.lock;
    Utilities.sleep = originals.sleep;
    Logger.log = originals.log;
    MailApp.sendEmail = originals.mail;
  }
  return { ok: true, casos: 5, llamadas_mailapp: 0, escrituras_sheets: 0 };
}
