  /* ---------- Modes : « IA + Arduino » ou « Arduino seul » ---------- */
  function appliquerMode(mode) {
    mode = PAGE_SANS_IA || mode === 'arduino' ? 'arduino' : 'ia';
    if (mode === state.mode) return;
    if (state.running) arreter();
    state.mode = mode;
    const sans = sansIa();
    document.body.classList.toggle('sans-ia', sans);
    $('choixMode').value = mode;
    if (!state.exercice) document.title = sans ? 'Arduino par blocs' : 'IA + Arduino — pilotage par webcam';
    ws.updateToolbox(sans ? boiteSansIa : boite);
    if (sans) {   // la webcam s'éteint
      clearTimeout(state.minuterieCamera);
      state.cameraPerdue = false;
      arreterCamera();
    } else if (state.model) relancerCamera(false);
    majBoutons();
    Blockly.svgResize(ws);
  }
  // Choix fait à la main dans la liste « Mode » (mémorisé dans le navigateur).
  function choisirMode(mode) {
    if (mode === 'arduino' && utiliseIa(Blockly.serialization.workspaces.save(ws))) {
      $('choixMode').value = state.mode;
      alerte("Ton programme contient des blocs « IA » : retire-les (ou commence un nouveau projet) avant de passer en « Arduino seul ».");
      return;
    }
    alerte('');
    appliquerMode(mode);
    memoriserMode();
  }
  // Le choix reste avec le brouillon, et sert de proposition au prochain nouveau projet.
  function memoriserMode() {
    try { localStorage.setItem('ia-arduino-mode', state.mode); } catch (e) { /* sans importance */ }
    sauvegardeAuto();
  }
  $('choixMode').addEventListener('change', (e) => choisirMode(e.target.value));

