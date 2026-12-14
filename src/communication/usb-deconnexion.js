  function perdreLaCarte() {
    if (!state.port) return;
    journal('La carte a été déconnectée.', 'err');
    state.port = null; state.writer = null; state.reader = null; state.lecture = null;
    majPuceCarte();
  }
  async function deconnecter() {
    if (!state.port) return;
    state.deconnexionVoulue = true;
    try { if (state.reader) await state.reader.cancel(); } catch (e) { /* ignoré */ }
    try { if (state.lecture) await state.lecture; } catch (e) { /* ignoré */ }
    try { if (state.writer) state.writer.releaseLock(); } catch (e) { /* ignoré */ }
    try { await state.port.close(); } catch (e) { /* ignoré */ }
    state.port = null; state.writer = null; state.reader = null; state.lecture = null;
    majPuceCarte();
    journal('Carte déconnectée.', 'info');
  }
  if ('serial' in navigator && navigator.serial.addEventListener) {
    navigator.serial.addEventListener('disconnect', () => { if (state.port) perdreLaCarte(); });
  } else {
    alerte("Le port série n'est pas disponible dans ce navigateur : utilise Chrome ou Edge sur ordinateur. Tu peux tout de même tester ton programme en simulation.");
  }

