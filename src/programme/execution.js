  function erreurProgramme(e) {
    if (e === STOP) return;
    arreter();
    journal('Erreur dans le programme : ' + (e && e.message ? e.message : e), 'err');
  }
  async function boucleImage(id) {
    while (state.running && state.execution === id && state.frameFn) {
      try { await state.frameFn(ai, state.outImage, state.vars); } catch (e) { erreurProgramme(e); return; }
      await sleep(100);
    }
  }
  function terminer() {
    if (!state.running) return;
    state.running = false;
    puce('puceProgramme', 'Programme : terminé', '');
    journal('Programme terminé (les sorties restent dans leur état).', 'info');
    majBoutons();
  }
  // Le programme se termine tout seul quand plus aucune pile ne tourne et que rien ne surveille (image, condition).
  function verifierFin(ex) {
    if (state.ex === ex && state.running && ex.actives === 0 && !state.frameFn && !ex.surveillants.length) terminer();
  }
  // Lance une pile de blocs ; renvoie { pile, p } (p se résout à la fin de la pile, même interrompue).
  function demarrerPile(ex, fn, num) {
    const pile = sortiePile(ex.base, num);
    ex.actives += 1;
    const p = fn(ai, pile, state.vars).then(() => {}, (e) => { if (e !== STOP) erreurProgramme(e); });
    p.then(() => { ex.actives -= 1; verifierFin(ex); });
    return { pile, p };
  }
  // « envoyer le message » : relance (en annulant la précédente) chaque pile « quand je reçois ».
  function envoyerMessage(id, nom) {
    const ex = state.ex;
    if (!ex || ex.id !== id || !state.running) return Promise.resolve();
    return Promise.all(ex.gestionnaires.filter((h) => h.nom === nom).map((h) => {
      if (h.pile) h.pile.annule = true;
      const r = demarrerPile(ex, h.fn, ++state.numPile);
      h.pile = r.pile;
      return r.p;
    }));
  }
  // « quand <condition> » : surveille toutes les 100 ms et lance la pile à chaque passage de faux à vrai.
  async function boucleSurveillant(ex, w) {
    const pile = sortiePile(ex.base, ++state.numPile);
    let avant = false;
    while (state.running && state.ex === ex) {
      let vrai;
      try { vrai = !!(await w.cond(ai, pile, state.vars)); } catch (e) { erreurProgramme(e); return; }
      if (vrai && !avant) {
        if (w.pile) w.pile.annule = true;
        w.pile = demarrerPile(ex, w.fn, ++state.numPile).pile;
      }
      avant = vrai;
      await sleep(100);
    }
  }
  function demarrer() {
    const c = recompiler();
    if (rienAExecuter(c)) {
      journal("Rien à exécuter : place des blocs sous « quand le programme démarre ».", 'err');
      return;
    }
    let fonctions;
    try {
      fonctions = c.starts.map((x) => fabriquer(c, x));
      state.frameFn = c.frame.trim() ? fabriquer(c, c.frame) : null;
      c.messages.forEach((m) => { m.fn = fabriquer(c, m.code); });
      c.surveillants.forEach((w) => { w.fn = fabriquer(c, w.code); w.cond = fabriquer(c, 'return (' + w.cond + ');'); });
    } catch (e) { journal('Le programme est invalide : ' + e.message, 'err'); return; }
    state.codeCourant = c;
    state.cache = {};
    state.vars = {};
    state.chrono0 = Date.now();
    state.numPile = 100;
    state.alerteLecture = false;
    state.running = true;
    lancer(fonctions);
    puce('puceProgramme', 'Programme : en cours', 'ok');
    journal('Programme démarré' + (state.writer ? '.' : ' (simulation : aucune carte connectée).'), 'info');
    majBoutons();
  }
  // Lance les blocs « au démarrage », les piles « quand… » et la boucle « à chaque image » (nouveau numéro d'exécution).
  function lancer(fonctions) {
    state.execution += 1;
    const id = state.execution;
    out = creerOut(id);
    state.outImage = sortiePile(out, -1);
    const c = state.codeCourant;
    state.codeDemarrage = signature(c);
    state.codeImage = c.frame;
    const ex = { id, base: out, actives: 0, gestionnaires: c.messages.map((m) => ({ nom: m.nom, fn: m.fn, pile: null })),
      surveillants: c.surveillants.map((w) => ({ cond: w.cond, fn: w.fn, pile: null })) };
    state.ex = ex;
    fonctions.forEach((f, i) => demarrerPile(ex, f, i));
    ex.surveillants.forEach((w) => boucleSurveillant(ex, w));
    if (state.frameFn) boucleImage(id);
    if (!fonctions.length) verifierFin(ex);
  }
  // Modification des blocs pendant que le programme tourne : prise en compte tout de suite.
  function appliquerModification() {
    if (!state.running) return;
    const c = recompiler();
    const demarrageChange = signature(c) !== state.codeDemarrage;
    const imageChange = c.frame !== state.codeImage;
    if (!demarrageChange && !imageChange) { state.codeCourant = c; return; }
    let fonctions, frameFn;
    try {
      fonctions = c.starts.map((x) => fabriquer(c, x));
      frameFn = c.frame.trim() ? fabriquer(c, c.frame) : null;
      c.messages.forEach((m) => { m.fn = fabriquer(c, m.code); });
      c.surveillants.forEach((w) => { w.fn = fabriquer(c, w.code); w.cond = fabriquer(c, 'return (' + w.cond + ');'); });
    } catch (e) { return; }   // programme incomplet : on garde l'ancienne version jusqu'à la prochaine modification
    state.codeCourant = c;
    const debutImage = !!frameFn && !state.frameFn;
    state.frameFn = frameFn;
    if (!demarrageChange && !debutImage) { state.codeImage = c.frame; return; }   // seule la boucle d'image change : échange à chaud
    if (rienAExecuter(c)) return;
    lancer(fonctions);
    journal('Programme modifié : nouvelle version lancée.', 'info');
  }
  function arreter() {
    if (!state.running) return;
    state.running = false;
    // Éteint les LED et coupe les sorties PWM utilisées.
    Object.keys(state.cache).forEach((cle) => {
      const dernier = state.cache[cle];
      if (/^[LPT]\d+$/.test(cle) && /,[1-9]\d*$/.test(dernier)) envoyer(cle[0] + ',' + cle.slice(1) + ',0');
    });
    state.cache = {};
    puce('puceProgramme', 'Programme : arrêté', '');
    journal('Programme arrêté.', 'info');
    majBoutons();
  }
  function majBoutons() {
    const pret = sansIa() || !!state.model || state.testMode;
    $('btnDemarrer').disabled = !pret || state.running;
    $('btnArreter').disabled = !state.running;
  }

