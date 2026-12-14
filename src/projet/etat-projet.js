  /* ---------- Hors plateforme : consigne, modèle donné aux élèves et état du projet ---------- */
  // « barreEnEchec » : sur la plateforme, mais sa barre n'a pas pu s'afficher : la page se comporte comme seule.
  const autonome = () => (!window.SGINFO || state.barreEnEchec) && !document.body.classList.contains('mode-exercice');
  // Empreinte courte de tout ce que contient le fichier du projet.
  function empreinte() {
    const contenu = [state.titre, state.consigne, sansIa() ? '' : modeleDuProjet(), signatureDepart()];
    if (state.criteres.length) contenu.push(state.criteres);
    const texte = JSON.stringify(contenu);
    let h = 5381;
    for (let i = 0; i < texte.length; i++) h = ((h * 33) ^ texte.charCodeAt(i)) >>> 0;
    return texte.length + '-' + h;
  }
  function majEtatProjet() {
    if (document.body.classList.contains('mode-exercice')) return;
    const url = modeleDuProjet();
    $('modeleEleves').textContent = url ? 'Modèle donné aux élèves : ' + url : "Aucun modèle donné aux élèves. Pour en donner un, charge-le par son lien (étape 2).";
    $('btnRetirerModele').style.display = url ? '' : 'none';
    if (!autonome()) return;   // sur la plateforme, l'état affiché est celui de plateforme.js
    if (!state.telecharge) etatNom('Brouillon gardé dans ce navigateur');
    else if (state.telecharge === empreinte()) etatNom('✓ Téléchargé', 'ok');
    else etatNom('● Modifié depuis le dernier téléchargement', 'attente');
  }
  function definirConsigne(texte) {
    state.consigne = String(texte || '');
    $('consigne').value = state.consigne;
  }
  function noterTelechargement() {
    if (!autonome()) return;
    state.telecharge = empreinte();
    sauvegardeAuto();
    majEtatProjet();
  }

