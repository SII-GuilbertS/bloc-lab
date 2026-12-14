  function telechargerFichier(contenu, nom, type) {
    const lien = document.createElement('a');
    lien.href = URL.createObjectURL(new Blob([contenu], { type: type }));
    lien.download = nom;
    document.body.appendChild(lien); lien.click(); lien.remove();
    setTimeout(() => URL.revokeObjectURL(lien.href), 5000);
  }
  // Le lien du modèle donné avec le projet : le dernier chargé par un lien, sinon celui du fichier ouvert.
  const modeleDuProjet = () => (!state.modeleFichiers && state.modeleUrl) || (state.exerciceEnEdition && state.exerciceEnEdition.modeleUrl) || '';
  // Hors plateforme : chaque projet garde un identifiant, pour que l'élève retrouve son avancement après un nouvel export.
  function projetAExporter() {
    if (state.infosProjet) {   // sur la plateforme des profs
      const infos = state.infosProjet();
      return construireExercice({ titre: state.titre, consigne: state.consigne, modeleUrl: modeleDuProjet(), depart: infos.depart });
    }
    const e = state.exerciceEnEdition || (state.exerciceEnEdition = {});
    if (!ID_EXERCICE.test(e.id || '')) e.id = 'p-' + Math.random().toString(36).slice(2, 12);
    const ex = construireExercice({ id: e.id, titre: state.titre, consigne: state.consigne, modeleUrl: modeleDuProjet(), depart: e.depart });
    e.depart = { sig: signatureDepart(), date: ex.modifie };
    return ex;
  }
  // « Télécharger le projet » : le fichier modifiable (nom, consigne, modèle, blocs), qui porte le nom du projet.
  function telecharger() {
    const ex = projetAExporter();
    const nom = (fabriquerId(state.titre) || 'projet') + '.json';
    telechargerFichier(JSON.stringify(ex, null, 1), nom, 'application/json');
    noterTelechargement();
    journal('Projet téléchargé : ' + nom, 'info');
  }

  /* ---------- Exporter pour les élèves : une page HTML autonome avec l'exercice dedans ---------- */
  function ouvrirExport() {
    const e = state.exerciceEnEdition || {};
    let avis = "La copie s'ouvre en mode élève : consigne, programme de départ et bouton « Recommencer ».";
    if (!sansIa()) {
      if (modeleDuProjet()) avis += ' Le modèle sera chargé depuis son lien (Internet nécessaire).';
      else if (state.modeleFichiers || e.dossier) avis += " Attention : un modèle chargé depuis des fichiers n'est pas mis dans la copie. Pour le donner aux élèves, charge-le par son lien (étape 2).";
    }
    $('expInfo').textContent = avis;
    $('expMessage').textContent = '';
    $('dlgExport').showModal();
  }
  // La page telle qu'elle a été chargée, avec l'exercice écrit dedans.
  function pageEleve(ex, attributs) {
    const corps = /<body[^>]*>/.exec(SOURCE);
    const bloc = '\n<script type="application/json" id="exerciceIntegre" data-id="' + ex.id + '"' + (attributs || '') + '>' + JSON.stringify(ex).replace(/</g, '\\u003c') + '</scr' + 'ipt>';
    const fin = corps.index + corps[0].length;
    return SOURCE.slice(0, fin) + bloc + SOURCE.slice(fin);
  }
  function exporterHtml() {
    const ex = projetAExporter();
    const nom = (fabriquerId(state.titre) || 'exercice') + '.html';
    telechargerFichier(pageEleve(ex), nom, 'text/html');
    sauvegardeAuto();
    $('expMessage').textContent = 'Copie téléchargée : ' + nom + '. Elle ne changera plus : après une modification, refais l\'export.';
    journal('Page élève exportée : ' + nom, 'info');
  }

