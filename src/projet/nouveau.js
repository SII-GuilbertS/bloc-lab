  // Repartir d'un projet vide.
  function viderProjet() {
    if (state.running) arreter();
    ws.clear();
    state.exerciceEnEdition = null;
    state.modeleUrl = '';
    state.modeleFichiers = false;
    $('modelUrl').value = '';
    definirTitre(nomParDefaut());
    definirConsigne('');
    state.criteres = [];
    majBoutonCriteres();
    state.telecharge = null;
    sauvegardeAuto();
    majEtatProjet();
  }
  function nouveauProjet() {
    if (!PAGE_SANS_IA) { demanderNouveau(false); return; }
    if (ws.getAllBlocks(false).length && state.telecharge !== empreinte() && !confirm("Commencer un nouveau projet ? Le programme à l'écran sera effacé (pense à le télécharger si tu veux le garder).")) return;
    viderProjet();
    journal('Nouveau projet : assemble tes blocs.', 'info');
  }
  // Fenêtre « Nouveau projet » : la carte, et l'IA image si on la coche. « dejaVide » : il n'y a plus rien à
  // annuler (première visite, ou projet déjà vidé par la barre de la plateforme) : la fermer crée le projet.
  let nouveauDejaVide = false, nouveauEnAttente = false;
  function demanderNouveau(dejaVide) {
    if (PAGE_SANS_IA) return;
    nouveauDejaVide = dejaVide;
    let ia = false;
    try { ia = localStorage.getItem('ia-arduino-mode') === 'ia'; } catch (e) { /* case décochée */ }
    $('nvIa').checked = ia;
    $('nvAvis').style.display = !dejaVide && ws.getAllBlocks(false).length && state.telecharge !== empreinte() ? '' : 'none';
    $('btnAnnulerNouveau').style.display = dejaVide ? 'none' : '';
    nouveauEnAttente = true;
    $('dlgNouveau').showModal();
  }
  function repondreNouveau(creer) {
    if (!nouveauEnAttente) return;
    nouveauEnAttente = false;
    if ($('dlgNouveau').open) $('dlgNouveau').close();
    if (creer || nouveauDejaVide) creerProjet();
  }
  function creerProjet() {
    const ia = $('nvIa').checked;
    viderProjet();
    alerte('');
    appliquerMode(ia ? 'ia' : 'arduino');
    memoriserMode();
    journal(ia ? 'Nouveau projet Arduino avec IA image : connecte la carte, charge le modèle, puis assemble tes blocs.'
      : 'Nouveau projet Arduino : connecte la carte, puis assemble tes blocs.', 'info');
  }
  // Les boutons agissent tout de suite : l'événement « close » arrive plus tard, il ne sert que pour Échap.
  $('btnCreer').addEventListener('click', (e) => { e.preventDefault(); repondreNouveau(true); });
  $('btnAnnulerNouveau').addEventListener('click', (e) => { e.preventDefault(); repondreNouveau(false); });
  $('dlgNouveau').addEventListener('close', () => { if (!$('dlgNouveau').open) repondreNouveau(false); });

