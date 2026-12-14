  /* ---------- Démarrage : restauration du dernier programme ---------- */
  const idExercice = new URLSearchParams(location.search).get('exercice');
  const exerciceIntegre = document.getElementById('exerciceIntegre');
  definirTitre(nomParDefaut());
  if (PAGE_SANS_IA) {
    state.cleSauvegarde = 'bloc-lab-arduino-programme';   // brouillon séparé de celui de la page avec IA
    appliquerMode('arduino');
  } else if (idExercice === null && !exerciceIntegre) {
    try { appliquerMode(localStorage.getItem('ia-arduino-mode')); } catch (e) { /* mode IA */ }
  }
  if (window.SGINFO && idExercice !== null) {
    // Éditeur sur la plateforme : plateforme.js ouvre l'exercice. Le brouillon habituel n'est pas écrasé.
    state.cleSauvegarde = 'ia-arduino-plateforme-' + idExercice;
  } else if (exerciceIntegre) {
    if (exerciceIntegre.dataset.scorm) demarrerScorm(exerciceIntegre);
    else demarrerExerciceIntegre(exerciceIntegre);
  } else if (idExercice !== null) {
    demarrerModeExercice(idExercice);
  } else {
    let premiereVisite = !PAGE_SANS_IA;
    try {
      const sauve = JSON.parse(localStorage.getItem(state.cleSauvegarde) || 'null');
      if (sauve && sauve.blocs) {
        premiereVisite = false;
        if (sauve.mode) appliquerMode(sauve.mode);
        chargerDonnees(sauve);
        if (sauve.titre) definirTitre(sauve.titre);
        definirConsigne(sauve.consigne);
        state.telecharge = sauve.telecharge || null;
        state.exerciceEnEdition = sauve.edition || null;
        state.criteres = lireCriteres(sauve.criteres);
        majBoutonCriteres();
      }
    } catch (e) { /* rien à restaurer */ }
    if (premiereVisite) demanderNouveau(true);
  }
  recompiler();
  majPuceCarte();
  majEtatProjet(); setInterval(majEtatProjet, 700);
  if (!$('dlgNouveau').open) journal(sansIa() ? 'Bienvenue ! Connecte la carte, assemble les blocs, puis clique sur Démarrer.'
    : 'Bienvenue ! Étape 1 : connecte la carte. Étape 2 : charge le modèle. Étape 3 : assemble les blocs, puis clique sur Démarrer.', 'info');

  // Accès pour les tests automatiques
  window.iaArduino = {
    journal, appliquerMode, sansIa, exerciceValide, conseilIframe, dansIframe, migrer, activerModele, fabriquerId, definirConsigne, modeleDuProjet, sauvegardeAuto, state, ws, boite, chargerDonnees, compiler, texteCode, ai, out, demarrer, arreter, simuler, activerTest, insererExemple, insererExemple2,
    simulerProgramme, noterProgramme, definirCriteres,
    definirTitre, nomParDefaut, etatNom, viderProjet, demanderNouveau, signatureDepart, telecharger };
