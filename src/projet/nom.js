  /* ---------- Nom du projet : un seul nom, affiché en haut à gauche ---------- */
  const TITRE_MAX = 120;
  function nomParDefaut(date) {
    const d = date || new Date();
    return 'Projet du ' + (d.getDate() === 1 ? '1er' : d.getDate()) + ' ' + d.toLocaleDateString('fr-FR', { month: 'long' });
  }
  const nettoyerTitre = (t) => String(t || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, TITRE_MAX).trim();
  function definirTitre(titre) {
    state.titre = nettoyerTitre(titre) || nomParDefaut();
    $('nomProjet').value = state.titre;
  }
  // Petit texte à côté du nom : « Enregistré », « Nom non enregistré »…
  function etatNom(texte, genre) {
    $('etatNom').textContent = texte || '';
    $('etatNom').className = genre || '';
  }
  function nomEnLecture() {
    $('nomProjet').readOnly = true;
    $('nomProjet').removeAttribute('title');
  }
  // L'utilisateur quitte le champ du nom (Entrée, Échap ou clic ailleurs).
  function validerNom() {
    if ($('nomProjet').readOnly) return;
    definirTitre(nettoyerTitre($('nomProjet').value) || state.titre);   // un nom vide est ignoré
    sauvegardeAuto();
    majEtatProjet();
  }
  $('nomProjet').addEventListener('blur', validerNom);
  $('nomProjet').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') $('nomProjet').value = state.titre;
    if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); $('nomProjet').blur(); }
  });
  $('crayonNom').addEventListener('click', () => { $('nomProjet').focus(); $('nomProjet').select(); });

