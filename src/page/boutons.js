  /* ---------- Liaison des boutons ---------- */
  $('btnConnecter').addEventListener('click', connecter);
  $('btnTeleverser').addEventListener('click', televerser);
  $('btnDeconnecter').addEventListener('click', deconnecter);
  $('btnChargerUrl').addEventListener('click', chargerUrl);
  $('modelUrl').addEventListener('keydown', (e) => { if (e.key === 'Enter') chargerUrl(); });
  $('fichiersModele').addEventListener('change', (e) => { if (e.target.files.length) chargerFichiers(e.target.files); e.target.value = ''; });
  $('btnTest').addEventListener('click', activerTest);
  $('choixCamera').addEventListener('change', async (e) => {
    try { await demarrerCamera(e.target.value); lancerAnalyse(); }
    catch (err) { journal('Changement de caméra impossible : ' + err.message, 'err'); }
  });
  $('btnPanneau').addEventListener('click', () => majPanneau(!document.body.classList.contains('panneau-replie')));
  $('btnPleinEcran').addEventListener('click', basculerPleinEcran);
  document.addEventListener('fullscreenchange', () => {
    nommerBouton('btnPleinEcran', '⛶', document.fullscreenElement ? 'Quitter le plein écran' : 'Plein écran');
    Blockly.svgResize(ws);
  });
  $('btnRelancerCamera').addEventListener('click', () => relancerCamera(true));
  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
    navigator.mediaDevices.addEventListener('devicechange', () => { if (state.cameraPerdue) planifierRelance(800); });
  }
  $('btnDemarrer').addEventListener('click', demarrer);
  $('btnArreter').addEventListener('click', arreter);
  $('btnEnregistrer').addEventListener('click', telecharger);
  $('btnNouveau').addEventListener('click', nouveauProjet);
  $('btnExporter').addEventListener('click', ouvrirExport);
  $('btnExportHtml').addEventListener('click', exporterHtml);
  $('btnExportFermer').addEventListener('click', () => $('dlgExport').close());
  $('consigne').addEventListener('input', () => { state.consigne = $('consigne').value; sauvegardeAuto(); majEtatProjet(); });
  $('btnRetirerModele').addEventListener('click', () => {
    state.modeleUrl = '';
    if (state.exerciceEnEdition) state.exerciceEnEdition.modeleUrl = '';
    sauvegardeAuto();
    majEtatProjet();
  });
  $('btnRecommencer').addEventListener('click', recommencerExercice);
  $('btnOuvrir').addEventListener('click', () => $('fichierProgramme').click());
  $('fichierProgramme').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      const donnees = JSON.parse(await f.text());
      if (donnees && donnees.format === EXERCICE_FORMAT) { ouvrirExerciceFichier(donnees); return; }
      chargerDonnees(donnees);
      const nom = f.name.replace(/\.json$/i, '');
      state.exerciceEnEdition = null;
      state.modeleUrl = '';
      definirTitre(/^programme-ia-arduino/.test(nom) ? '' : nom);
      definirConsigne('');
      state.criteres = [];
      majBoutonCriteres();
      sauvegardeAuto();
      if (state.surOuvertureFichier) state.surOuvertureFichier({ titre: state.titre });
      noterTelechargement();
      journal('Programme ouvert : ' + f.name, 'info');
    }
    catch (err) { journal("Ce fichier n'est pas un programme valide : " + err.message, 'err'); }
  });
  $('btnEffacerJournal').addEventListener('click', () => { $('journal').innerHTML = ''; });
  window.addEventListener('beforeunload', () => { if (state.running) arreter(); });

