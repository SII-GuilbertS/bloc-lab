  /* ---------- Exercices : fichier .json, mode élève (?exercice=nom) ---------- */
  const EXERCICE_FORMAT = 'bloc-lab-exercice';
  const ID_EXERCICE = /^[a-z0-9-]{1,60}$/;
  const exerciceValide = (ex) => !!ex && ex.format === EXERCICE_FORMAT && ex.version === 1
    && typeof ex.titre === 'string' && !!ex.blocs && typeof ex.blocs === 'object';
  function fabriquerId(titre) {
    return String(titre).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  }
  // Le « programme de départ » vu par les élèves : blocs, classes et mode. Déplacer un bloc ne compte pas.
  function signatureDepart() {
    const blocs = Blockly.serialization.workspaces.save(ws);
    ((blocs.blocks && blocs.blocks.blocks) || []).forEach((b) => { delete b.x; delete b.y; });
    return JSON.stringify([blocs, sansIa() ? [] : state.connues, state.mode]);
  }
  // « modifie » : quand cette date change, les élèves repartent du programme de départ. Elle n'est donc
  // renouvelée que si ce programme a changé depuis « depart » = { sig, date }.
  function construireExercice(infos) {
    const sans = sansIa();
    const ex = Object.assign({ format: EXERCICE_FORMAT, version: 1 }, infos.id ? { id: infos.id } : {}, {
      titre: infos.titre, consigne: infos.consigne,
      modele: !sans && infos.modeleUrl ? { url: infos.modeleUrl } : null, classes: sans ? [] : state.connues.slice(),
      blocs: Blockly.serialization.workspaces.save(ws),
      modifie: infos.depart && infos.depart.sig === signatureDepart() ? infos.depart.date : new Date().toISOString()
    });
    if (sans) ex.mode = 'arduino';   // absent = « IA + Arduino » (anciens exercices)
    if (state.criteres.length) ex.criteres = lireCriteres(state.criteres);
    return ex;
  }
  // Côté enseignant : rouvrir un exercice (ou un projet téléchargé) pour le modifier.
  function ouvrirExerciceFichier(ex) {
    if (!exerciceValide(ex)) { journal("Ce fichier n'est pas un exercice valide.", 'err'); return; }
    appliquerMode(ex.mode);
    chargerDonnees({ classes: ex.classes || [], blocs: ex.blocs });
    definirTitre(ex.titre);
    definirConsigne(ex.consigne);
    state.criteres = lireCriteres(ex.criteres);
    majBoutonCriteres();
    state.modeleUrl = '';
    state.exerciceEnEdition = { id: ex.id || '', modeleUrl: (ex.modele && ex.modele.url) || '', dossier: !!(ex.modele && ex.modele.dossier),
      depart: ex.modifie ? { sig: signatureDepart(), date: ex.modifie } : undefined };
    if (ex.modele && ex.modele.url) $('modelUrl').value = ex.modele.url;
    sauvegardeAuto();
    if (state.surOuvertureFichier) { state.surOuvertureFichier(ex); return; }   // sur la plateforme des profs
    noterTelechargement();
    journal('Projet ouvert : « ' + ex.titre + ' ».', 'info');
  }
  // Côté élève : la page est ouverte avec ?exercice=nom.
  async function demarrerModeExercice(id) {
    document.body.classList.add('mode-exercice');
    nomEnLecture();
    if (!ID_EXERCICE.test(id)) { alerte("Le nom de l'exercice n'est pas valide."); return; }
    if (location.protocol === 'file:') { alerte("Les exercices fonctionnent depuis un site (adresse https), pas depuis un fichier ouvert sur l'ordinateur."); return; }
    let ex;
    try {
      const r = await fetch(new URL('exercices/' + id + '.json', location.href), { cache: 'no-store' });
      if (!r.ok) throw new Error('erreur ' + r.status);
      ex = await r.json();
    } catch (e) { alerte('Cet exercice est introuvable. Vérifie le lien.'); journal('Exercice introuvable : ' + e.message, 'err'); return; }
    await afficherExercice(ex, id);
  }
  // Côté élève, copie HTML autonome : l'exercice est écrit dans la page (export depuis la plateforme des profs).
  async function demarrerExerciceIntegre(balise) {
    document.body.classList.add('mode-exercice');
    nomEnLecture();
    let ex = null;
    try { ex = JSON.parse(balise.textContent); } catch (e) { /* signalé juste après */ }
    await afficherExercice(ex, balise.dataset.id || 'integre');
  }
  async function afficherExercice(ex, id) {
    if (!exerciceValide(ex)) { alerte("Ce fichier n'est pas un exercice valide."); return; }
    state.exercice = ex;
    state.criteres = lireCriteres(ex.criteres);
    majBoutonCriteres();
    appliquerMode(ex.mode);
    state.cleSauvegarde = state.cleExercice || 'ia-arduino-exercice-' + id;   // « cleExercice » : une par élève (SCORM)
    document.title = ex.titre;
    definirTitre(ex.titre);
    $('exTitreAff').textContent = ex.titre;
    $('exConsigneAff').textContent = ex.consigne || '';
    $('bandeauExercice').style.display = ex.consigne ? 'block' : 'none';
    let depart = { classes: ex.classes || [], blocs: ex.blocs };
    try {
      const sauve = state.brouillonImpose || JSON.parse(localStorage.getItem(state.cleSauvegarde) || 'null');   // Moodle d'abord
      if (sauve && sauve.blocs) {
        if (sauve.modifie === ex.modifie) depart = sauve;
        else journal("L'exercice a été mis à jour : le programme de départ est rechargé.", 'info');
      }
    } catch (e) { /* rien à restaurer */ }
    chargerDonnees(depart);
    if (PAGE_SANS_IA && ex.modele) { alerte(AVIS_PAGE_SANS_IA); return; }
    if (sansIa()) return;
    let u = '';
    if (ex.modele && ex.modele.dossier) u = new URL('exercices/' + id + '/', location.href).href;
    else if (ex.modele && /^https?:\/\//.test(ex.modele.url || '')) u = ex.modele.url.endsWith('/') ? ex.modele.url : ex.modele.url + '/';
    if (u) {
      document.body.classList.add('modele-fourni');
      if (!(await chargerModeleDepuis(u))) {
        document.body.classList.remove('modele-fourni');
        alerte("Le modèle n'a pas pu être chargé. Vérifie la connexion Internet ou charge-le toi-même dans l'étape 2.");
      }
    }
  }
  function recommencerExercice() {
    if (!state.exercice) return;
    if (ws.getAllBlocks(false).length && !confirm('Recommencer avec le programme de départ ? Tes changements seront perdus.')) return;
    if (state.running) arreter();
    try { localStorage.removeItem(state.cleSauvegarde); } catch (e) { /* sans importance */ }
    chargerDonnees({ classes: state.exercice.classes || [], blocs: state.exercice.blocs });
    journal('Programme de départ rechargé.', 'info');
  }

