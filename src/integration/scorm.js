  /* ---------- Suivi dans Moodle (SCORM 1.2) : seulement dans la page d'un paquet SCORM ---------- */
  // La note (la meilleure obtenue), l'état et le programme de l'élève sont confiés à Moodle : il retrouve son travail
  // sur un autre poste, et un autre élève sur le même poste ne tombe pas dessus.
  const SEUIL_REUSSITE = 50;          // note sur 100 à partir de laquelle l'exercice est « réussi »
  const PLACE_SUSPENDUE = 4096;       // caractères garantis par la norme pour « cmi.suspend_data »

  function chercherApi(fenetre) {
    let f = fenetre;
    for (let i = 0; f && i < 10; i++) {
      try {
        if (f.API) return f.API;
        if (f.parent === f) break;
        f = f.parent;
      } catch (e) { break; }   // page d'un autre site : inaccessible
    }
    return null;
  }

  async function comprimer(texte) {
    const flux = new Blob([texte]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const octets = new Uint8Array(await new Response(flux).arrayBuffer());
    let binaire = '';
    octets.forEach((o) => { binaire += String.fromCharCode(o); });
    return btoa(binaire);
  }
  async function decomprimer(base64) {
    const octets = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    return new Response(new Blob([octets]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  }
  // Les identifiants des blocs prennent de la place et Blockly en redonne : on les retire (pas ceux des variables).
  const sansIdentifiants = (v) => {
    if (Array.isArray(v)) return v.map(sansIdentifiants);
    if (!v || typeof v !== 'object') return v;
    const r = {};
    Object.keys(v).forEach((k) => { if (!(k === 'id' && typeof v.type === 'string' && v.name === undefined)) r[k] = sansIdentifiants(v[k]); });
    return r;
  };

  async function demarrerScorm(balise) {
    const api = chercherApi(window.parent) || (window.opener && chercherApi(window.opener));
    if (!api || String(api.LMSInitialize('')) !== 'true') {
      alerte("Le suivi de Moodle est introuvable : ta note ne sera pas enregistrée. Ouvre l'activité depuis Moodle.");
      await demarrerExerciceIntegre(balise);
      return;
    }
    const lire = (cle) => String(api.LMSGetValue(cle) || '');
    const ecrire = (cle, val) => api.LMSSetValue(cle, String(val));
    const debut = Date.now();
    let memoire = {};
    try { memoire = JSON.parse(lire('cmi.suspend_data') || '{}') || {}; } catch (e) { /* première fois */ }
    let ex = null;
    try { ex = JSON.parse(balise.textContent); } catch (e) { /* signalé par demarrerExerciceIntegre */ }

    state.cleExercice = 'ia-arduino-scorm-' + (balise.dataset.id || 'integre') + '-' + lire('cmi.core.student_id');
    if (memoire.p && ex && memoire.m === ex.modifie) {
      try { state.brouillonImpose = Object.assign(JSON.parse(await decomprimer(memoire.p)), { modifie: memoire.m }); }
      catch (e) { journal("Ton travail enregistré dans Moodle n'a pas pu être relu.", 'err'); }
    }
    const statut = lire('cmi.core.lesson_status');
    if (statut === 'not attempted' || statut === '') { ecrire('cmi.core.lesson_status', 'incomplete'); api.LMSCommit(''); }

    await demarrerExerciceIntegre(balise);

    let attente = null, dernier = '', tropGros = false;
    const envoyer = () => { ecrire('cmi.suspend_data', JSON.stringify(memoire)); api.LMSCommit(''); };
    const garder = async () => {
      if (!state.exercice) return;
      const programme = JSON.stringify({ classes: state.connues, blocs: sansIdentifiants(Blockly.serialization.workspaces.save(ws)) });
      if (programme === dernier) return;
      dernier = programme;
      const suite = Object.assign({}, memoire, { m: state.exercice.modifie, p: await comprimer(programme) });
      if (JSON.stringify(suite).length > PLACE_SUSPENDUE) {
        delete memoire.p;
        if (!tropGros) journal("Ton programme est trop long pour être gardé par Moodle : il reste seulement sur cet ordinateur.", 'err');
        tropGros = true;
      } else memoire = suite;
      envoyer();
    };
    state.apresSauvegarde = () => { clearTimeout(attente); attente = setTimeout(garder, 800); };
    state.apresVerification = (bilan) => {
      memoire.n = Math.max(Number(memoire.n) || 0, bilan.note);
      ecrire('cmi.core.score.min', 0);
      ecrire('cmi.core.score.max', 100);
      ecrire('cmi.core.score.raw', memoire.n);
      ecrire('cmi.core.lesson_status', memoire.n >= SEUIL_REUSSITE ? 'passed' : 'failed');
      let i = Number(lire('cmi.interactions._count')) || 0;
      bilan.resultats.forEach((r) => {
        ecrire('cmi.interactions.' + i + '.id', r.id);
        ecrire('cmi.interactions.' + i + '.type', 'performance');
        ecrire('cmi.interactions.' + i + '.weighting', r.points);
        ecrire('cmi.interactions.' + i + '.result', r.reussi ? 'correct' : 'wrong');
        i++;
      });
      envoyer();
    };

    let termine = false;
    window.addEventListener('pagehide', () => {
      if (termine) return;
      termine = true;
      const s = Math.round((Date.now() - debut) / 1000);
      const deux = (n) => String(n).padStart(2, '0');
      ecrire('cmi.core.session_time', String(Math.floor(s / 3600)).padStart(4, '0') + ':' + deux(Math.floor(s / 60) % 60) + ':' + deux(s % 60));
      if (state.exercice && !state.criteres.length) ecrire('cmi.core.lesson_status', 'completed');
      ecrire('cmi.core.exit', 'suspend');
      api.LMSCommit('');
      api.LMSFinish('');
    });
  }

