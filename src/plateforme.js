/*
 * BlockLab sur la plateforme des profs : branchement de la barre commune (src/barre.js) sur l'outil.
 * Ces deux fichiers ne sont QUE dans dist/plateforme.html (voir build.mjs) : ni la page élève ni les pages hors ligne
 * ne les contiennent. Sans window.SGINFO (sginfo-adapter.js), ou si la barre ne peut pas se monter, l'outil est celui
 * du mode autonome.
 *
 * Le projet enregistré est { outil: 'blocs', version_schema: 1, titre, outil_version, donnees } ; « donnees » est
 * l'exercice habituel (format 'bloc-lab-exercice', sans « id »). La plateforme le publie tel quel pour les élèves.
 * Ce qui est propre à BlockLab dans les échanges (refus avant envoi, date des élèves, code iframe) est ajouté autour
 * de SGINFO, pour que barre.js reste la même que dans les autres outils.
 * Aucune donnée élève : seulement le travail du prof.
 */
(function () {
  'use strict';
  const sgi = window.SGINFO;
  if (!sgi) return;

  const OUTIL = 'blocs';
  const VERSION_SCHEMA = 1;
  const VERSION_OUTIL = '__VERSION__';       // posée par build.mjs à partir de plateforme.json
  const PAGE_ELEVE = 'ia-arduino.html';      // à côté de l'éditeur : sert de modèle à l'export HTML
  const TAILLE_MAX = 600000;                 // octets, limite de la plateforme
  const MESSAGE_DOSSIER = "Le modèle de cet exercice est rangé dans un dossier : la plateforme ne garde aucun fichier. "
    + "Pour que les élèves l'aient, charge-le par son lien (étape 2).";
  const MESSAGE_FICHIERS = "Le modèle chargé depuis des fichiers n'est pas enregistré : pour que les élèves l'aient, charge-le par son lien (étape 2).";
  const CLE_BROUILLON = 'ia-arduino-programme';

  const app = window.iaArduino;
  const { state, ws } = app;
  const $ = (id) => document.getElementById(id);

  let montee = null;
  // La date « modifie » des données : quand elle change, les élèves repartent du programme de départ.
  let depart = null;             // { sig, date } du programme de départ enregistré (ou ouvert)
  let essai = null;              // { sig, date } du dernier relevé fait avec un programme de départ différent
  const releves = new Map();     // date → programme de départ des données relevées à l'écran
  const titres = new Map();      // id → nom enregistré (pour le titre de l'iframe)
  let avisEnAttente = '';        // avertissement à joindre au message de l'enregistrement en cours

  /* ---------- Messages (ils restent à l'écran, sous la barre) ---------- */
  const zone = document.createElement('div');
  zone.id = 'pfMessage'; zone.setAttribute('role', 'status'); zone.style.display = 'none';
  function dire(texte, genre) {
    zone.textContent = '';
    zone.style.display = texte ? 'block' : 'none';
    zone.className = genre === 'err' ? 'erreur' : 'info';
    if (texte) {
      const span = document.createElement('span');
      span.textContent = texte;
      const fermer = document.createElement('button');
      fermer.type = 'button'; fermer.className = 'mini'; fermer.textContent = '✕';
      fermer.setAttribute('aria-label', 'Fermer le message');
      fermer.addEventListener('click', () => dire(''));
      zone.append(span, fermer);
      app.journal(texte, genre === 'err' ? 'err' : 'info');
    }
    Blockly.svgResize(ws);
  }

  /* ---------- L'exercice à l'écran ---------- */
  const lienModele = () => {
    const url = app.sansIa() ? '' : app.modeleDuProjet().trim();
    return url && !url.endsWith('/') ? url + '/' : url;
  };
  const modeleDansUnDossier = () => !lienModele() && !!(state.exerciceEnEdition && state.exerciceEnEdition.dossier);
  function avisModele() {
    if (app.sansIa()) return '';
    if (state.modeleFichiers) return MESSAGE_FICHIERS;
    return modeleDansUnDossier() ? MESSAGE_DOSSIER : '';
  }
  function donner() {
    const sans = app.sansIa(), sig = app.signatureDepart(), url = lienModele();
    let date;
    if (depart && depart.sig === sig) date = depart.date;
    else {
      if (!essai || essai.sig !== sig) essai = { sig: sig, date: new Date().toISOString() };
      date = essai.date;
    }
    releves.set(date, sig);
    return Object.assign(sans ? { mode: 'arduino' } : {}, state.criteres.length ? { criteres: JSON.parse(JSON.stringify(state.criteres)) } : {}, {
      format: 'bloc-lab-exercice', version: 1, titre: state.titre, consigne: state.consigne.trim(),
      modele: url ? { url: url } : null, classes: sans ? [] : state.connues.slice(),
      blocs: Blockly.serialization.workspaces.save(ws), modifie: date
    });
  }
  function charger(ex) {
    if (state.running) app.arreter();
    const avant = { classes: state.connues.slice(), blocs: Blockly.serialization.workspaces.save(ws) };
    const modeAvant = state.mode;
    try { app.appliquerMode(ex.mode); app.chargerDonnees({ classes: ex.classes || [], blocs: ex.blocs }); }
    catch (e) {
      app.appliquerMode(modeAvant); app.chargerDonnees(avant);
      app.journal("Cet exercice n'a pas pu être ouvert : " + e.message, 'err');
      return false;
    }
    const url = (ex.modele && ex.modele.url) || '';
    const dossier = !!(ex.modele && ex.modele.dossier);
    app.definirTitre(ex.titre);
    app.definirConsigne(ex.consigne);
    app.definirCriteres(ex.criteres);
    state.modeleFichiers = false;
    state.modeleUrl = '';
    state.exerciceEnEdition = { modeleUrl: url, dossier: dossier };
    $('modelUrl').value = url;
    depart = ex.modifie ? { sig: app.signatureDepart(), date: ex.modifie } : null;
    essai = null;
    dire('Ouvert depuis ton espace : « ' + ex.titre + ' ».' + (url ? ' Pour tester avec la webcam, clique sur « Charger le modèle » (étape 2).' : '')
      + (dossier ? ' ' + MESSAGE_DOSSIER : ''), dossier ? 'err' : 'ok');
    return true;
  }
  // Le travail devient un autre projet : plus de date des élèves ni de brouillon d'exercice.
  function oublier() {
    depart = null; essai = null;
    state.cleSauvegarde = CLE_BROUILLON;
  }

  /* ---------- SGINFO vu par la barre : les particularités de BlockLab ---------- */
  const profondeur = (v) => (v && typeof v === 'object' ? 1 + Object.values(v).reduce((m, x) => Math.max(m, profondeur(x)), 0) : 0);
  const echapper = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const plateforme = {
    estConnecte: () => sgi.estConnecte(),
    liste: (o) => sgi.liste(o),
    urlConnexion: () => sgi.urlConnexion(),
    exportFait: (id, type, modifie, version) => sgi.exportFait(id, type, modifie, version),
    ouvrir: (id) => sgi.ouvrir(id).then((p) => { titres.set(p.id, p.titre); return p; }),
    enregistrer(projet, options) {
      avisEnAttente = '';
      const d = projet.donnees;
      if (d.modele && d.modele.url && !/^https:\/\/[^\s"<>]+$/.test(d.modele.url)) {
        return Promise.reject(new Error("Rien n'a été enregistré : le lien du modèle doit commencer par https://. Charge-le avec un lien https, ou clique sur « Ne pas donner ce modèle » (colonne de gauche)."));
      }
      if (new TextEncoder().encode(JSON.stringify(d)).length > TAILLE_MAX) {
        return Promise.reject(new Error('Cet exercice est trop gros pour la plateforme (600 Ko au maximum).'));
      }
      const avis = avisModele();
      return sgi.enregistrer(projet, options).then((r) => {
        titres.set(r.id, projet.titre);
        const sig = releves.get(d.modifie);   // inconnu pour un renommage, qui renvoie la version enregistrée
        if (sig !== undefined) depart = { sig: sig, date: d.modifie };
        // Le modèle enregistré reste celui du projet (un modèle « dossier » ne l'est plus).
        if (d.modele && d.modele.url === lienModele()) {
          state.exerciceEnEdition = Object.assign({}, state.exerciceEnEdition, { modeleUrl: d.modele.url, dossier: false });
          state.modeleUrl = '';
        }
        avisEnAttente = avis;
        return r;
      }, (e) => {
        if (e && e.statut === 400 && profondeur(d) > 80) {
          throw new Error("La plateforme refuse ce programme : ses piles de blocs sont trop longues pour elle. Raccourcis-les (par exemple avec « Mes blocs »). Détail : " + e.message);
        }
        throw e;
      });
    },
    // Notre balise : « allow » est indispensable pour que la carte et la webcam soient autorisées dans l'iframe.
    publier: (id) => sgi.publier(id).then((p) => Object.assign({}, p, {
      iframe: '<iframe src="' + echapper(p.lien) + '" title="' + echapper(titres.get(id) || state.titre) + '" allow="serial; camera; fullscreen" style="width:100%; height:90vh; border:0"></iframe>'
    }))
  };

  /* ---------- Exporter en HTML : une page autonome avec ce qui est à l'écran ---------- */
  async function exporterHtml() {
    let page;
    try {
      const r = await fetch(new URL(PAGE_ELEVE, location.href), { cache: 'no-store' });
      if (!r.ok) throw new Error('erreur ' + r.status);
      page = await r.text();
      if (page.indexOf('<body>') < 0 || !page.includes('id="blocklyDiv"')) throw new Error('la page modèle est illisible');
    } catch (e) {
      const texte = "L'export n'a pas pu être préparé (" + e.message + '). Réessaie dans un moment.';
      dire(texte, 'err'); montee.annonce(texte);
      return;
    }
    // L'identifiant sert à retrouver l'avancement de l'élève après un nouvel export.
    let id = montee.controleur.etat.id;
    if (!id) {
      const e = state.exerciceEnEdition || (state.exerciceEnEdition = {});
      if (!/^[a-z0-9-]{1,60}$/.test(e.id || '')) e.id = 'p-' + Math.random().toString(36).slice(2, 12);
      id = e.id;
    }
    const donnees = donner();
    const corps = page.indexOf('<body>') + '<body>'.length;
    const bloc = '\n<script type="application/json" id="exerciceIntegre" data-id="' + echapper(id) + '">' + JSON.stringify(donnees).replace(/</g, '\\u003c') + '</scr' + 'ipt>';
    const nom = (app.fabriquerId(state.titre) || 'exercice') + '.html';
    const lien = document.createElement('a');
    lien.download = nom;
    lien.href = URL.createObjectURL(new Blob([page.slice(0, corps) + bloc + page.slice(corps)], { type: 'text/html' }));
    document.body.appendChild(lien); lien.click(); lien.remove();
    setTimeout(() => URL.revokeObjectURL(lien.href), 5000);
    const avis = avisModele();
    dire('Copie HTML téléchargée : ' + nom + '. Elle ne changera plus : après une modification, refais l\'export.' + (avis ? ' ' + avis : ''), avis ? 'err' : 'ok');
    await montee.exportFait('html');
  }

  /* ---------- BlockLab vu par la barre (voir l'interface « outil » en tête de barre.js) ---------- */
  const outil = {
    id: OUTIL, nom: 'BlockLab', couleur: '#6b3fa8', version: VERSION_OUTIL, versionSchema: VERSION_SCHEMA,
    nomDefaut: app.nomParDefaut(),
    lireNom: () => state.titre,
    ecrireNom: (n) => { app.definirTitre(n); app.sauvegardeAuto(); },
    donner: donner,
    nommer: (donnees, nom) => Object.assign({}, donnees, { titre: nom }),
    lisible: (donnees) => app.exerciceValide(donnees),
    charger: charger,
    empreinte: () => JSON.stringify([Blockly.serialization.workspaces.save(ws), lienModele(), state.mode, state.consigne.trim()].concat(state.criteres.length ? [state.criteres] : [])),
    vierge: () => ws.getAllBlocks(false).length === 0 && !state.consigne.trim(),
    nouveau() {
      oublier();
      app.viderProjet();
      dire('Nouveau projet : donne-lui un nom (en haut), assemble tes blocs, puis « Enregistrer ».', 'ok');
      app.demanderNouveau(true);   // carte et IA image
      return true;   // vidé sur place, sans recharger la page
    },
    ouvrirFichier: () => $('fichierProgramme').click(),
    telecharger: () => app.telecharger(),
    exporter: (type) => { if (type === 'html') exporterHtml(); },
    exports: { html: true, scorm: false },
    menu: []
  };

  // Le brouillon d'un exercice enregistré ne remplace pas le brouillon habituel.
  function suivreBrouillon() {
    const id = montee && montee.controleur.etat.id;
    if (id) state.cleSauvegarde = 'ia-arduino-plateforme-' + id;
  }

  /* ---------- Montage ---------- */
  try {
    montee = window.SGBarre.monter(plateforme, outil, {
      notifier(texte, genre) {
        const avis = avisEnAttente;
        avisEnAttente = '';
        suivreBrouillon();
        dire(avis ? texte + ' ' + avis : texte, avis ? 'err' : genre);
      }
    });
  } catch (e) {
    state.barreEnEchec = true;
    app.journal("La barre de la plateforme n'a pas pu s'afficher (" + e.message + "). Garde ton travail avec « Télécharger le projet ».", 'err');
    if (window.console) console.warn(e);
    return;
  }
  document.body.classList.add('plateforme');
  $('carteEleves').open = true;
  const travail = document.querySelector('.barre-outils');
  travail.parentNode.insertBefore(zone, travail);
  Blockly.svgResize(ws);

  state.infosProjet = () => ({ depart: depart });   // « Télécharger une copie » : même date des élèves
  // « Ouvrir un fichier » : c'est un nouveau projet, il ne doit pas écraser l'exercice ouvert.
  state.surOuvertureFichier = (ex) => {
    montee.controleur.projetRemplace();
    oublier();
    state.modeleFichiers = false;
    app.sauvegardeAuto();
    const dossier = !!(ex.modele && ex.modele.dossier);
    dire('Ouvert depuis un fichier : « ' + ex.titre + ' ». Clique sur « Enregistrer » pour le garder.' + (dossier ? ' ' + MESSAGE_DOSSIER : ''), dossier ? 'err' : 'ok');
  };
  setInterval(suivreBrouillon, 500);
  window.addEventListener('beforeunload', (e) => { if (montee.alerter()) { e.preventDefault(); e.returnValue = ''; } });

  montee.demarrer();
})();
