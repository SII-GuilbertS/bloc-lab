  async function activerModele(modele, nom) {
    state.model = modele;
    state.testMode = false;
    const labels = modele.getClassLabels();
    nouvellesClasses(labels);
    puce('puceModele', 'Modèle : ' + labels.length + ' classes', 'ok');
    journal('Modèle chargé (' + nom + ') : ' + labels.join(', '), 'info');
    if (sansIa()) { majBoutons(); return; }   // on est passé en « Arduino seul » pendant le chargement
    try {
      await demarrerCamera();
      $('apercu').classList.add('actif');
      $('aideGuide').style.display = 'block';
      lancerAnalyse();
      $('btnRelancerCamera').style.display = '';
    } catch (e) {
      $('btnRelancerCamera').style.display = '';
      journal("Webcam inaccessible : " + e.message + ". Autorise la caméra dans le navigateur." + conseilIframe(e), 'err');
      alerte("La webcam n'a pas pu être activée. Autorise l'accès à la caméra, puis recharge le modèle.");
    }
    majBoutons();
  }
  // Chargement d'un modèle Teachable Machine par son adresse (finie par « / »).
  // « window.__tests » : crochet réservé aux tests automatiques (faux modèle, sans Internet).
  const chargeurModele = (u) => (window.__tests && window.__tests.chargerModele)
    ? window.__tests.chargerModele(u)
    : window.tmImage.load(u + 'model.json', u + 'metadata.json');
  async function chargerModeleDepuis(u) {
    journal('Chargement du modèle…', 'info');
    puce('puceModele', 'Modèle : chargement…', 'attente');
    try {
      const m = await chargeurModele(u);
      state.modeleUrl = u;
      state.modeleFichiers = false;
      await activerModele(m, u);
      return true;
    } catch (e) {
      puce('puceModele', 'Modèle : erreur', 'erreur');
      journal('Impossible de charger le modèle : ' + e.message + '. Vérifie le lien (il doit finir par /) et la connexion Internet, ou utilise les fichiers exportés.', 'err');
      return false;
    }
  }
  async function chargerUrl() {
    let u = $('modelUrl').value.trim();
    if (!u) { journal('Colle d\'abord le lien du modèle.', 'err'); return; }
    if (!u.endsWith('/')) u += '/';
    await chargerModeleDepuis(u);
  }
  async function chargerFichiers(liste) {
    let f = Array.from(liste);
    const z = f.find((x) => /\.zip$/i.test(x.name));
    if (z) {
      try {
        const arch = await window.JSZip.loadAsync(await z.arrayBuffer());
        f = [];
        for (const nom of Object.keys(arch.files)) {
          if (arch.files[nom].dir) continue;
          const court = nom.split('/').pop();
          if (/^(model\.json|metadata\.json)$/i.test(court) || /\.bin$/i.test(court)) {
            f.push(new File([await arch.files[nom].async('blob')], court));
          }
        }
      } catch (e) { journal('Impossible de lire le fichier zip : ' + e.message, 'err'); return; }
    }
    const m = f.find((x) => /model\.json$/i.test(x.name));
    const md = f.find((x) => /metadata\.json$/i.test(x.name));
    const w = f.find((x) => /\.bin$/i.test(x.name));
    if (!m || !md || !w) {
      journal('Choisis le fichier .zip exporté, ou les 3 fichiers à la fois : model.json, metadata.json et weights.bin.', 'err');
      return;
    }
    puce('puceModele', 'Modèle : chargement…', 'attente');
    try {
      const modele = await window.tmImage.loadFromFiles(m, w, md);
      state.modeleFichiers = true;
      await activerModele(modele, 'fichiers');
    } catch (e) {
      puce('puceModele', 'Modèle : erreur', 'erreur');
      journal('Impossible de lire les fichiers : ' + e.message, 'err');
    }
  }
  function activerTest() {
    const liste = $('classesTest').value.split(',').map((s) => s.trim()).filter(Boolean);
    if (liste.length < 2) { journal('Saisis au moins deux classes séparées par des virgules.', 'err'); return; }
    arreterCamera();
    clearTimeout(state.minuterieCamera);
    state.cameraPerdue = false;
    $('btnRelancerCamera').style.display = 'none';
    state.model = null;
    state.testMode = true;
    $('apercu').classList.remove('actif');
    $('apercuVide').textContent = 'Mode test : utilise les boutons « Simuler ».';
    $('aideGuide').style.display = 'none';
    nouvellesClasses(liste);
    puce('puceModele', 'Mode test : ' + liste.length + ' classes', 'ok');
    journal('Mode test activé : ' + liste.join(', '), 'info');
    majBoutons();
  }

