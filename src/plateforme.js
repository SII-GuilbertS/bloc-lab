/*
 * BlockLab sur la plateforme des profs : « Enregistrer », « Mes exercices », « Publier (iframe) »,
 * « Exporter en HTML » et le renommage depuis le nom affiché en haut à gauche.
 * Ce script ne fait RIEN si window.SGINFO (sginfo-adapter.js) est absent : hors plateforme (fichier ouvert hors ligne,
 * autre site, page élève du lecteur), l'outil se comporte comme avant. Il ne crée ses boutons et ses fenêtres
 * que sur la plateforme.
 * Le projet enregistré est { outil: 'blocs', version_schema: 1, titre, outil_version, donnees } ; « donnees » est
 * l'exercice habituel (format 'bloc-lab-exercice'). La plateforme le publie tel quel pour les élèves.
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
  const TITRE_MAX = 120;
  const MESSAGE_DOSSIER = "Le modèle de cet exercice est rangé dans un dossier : la plateforme ne garde aucun fichier. "
    + "Pour que les élèves l'aient, charge-le par son lien (étape 2).";
  const MESSAGE_FICHIERS = "Le modèle chargé depuis des fichiers n'est pas enregistré : pour que les élèves l'aient, charge-le par son lien (étape 2).";

  const app = window.iaArduino;
  const { state, ws } = app;
  const $ = (id) => document.getElementById(id);

  // L'exercice de la plateforme en cours : id et modifie (date de la plateforme) sont vides tant qu'il n'est pas enregistré.
  // « titre » est le nom enregistré (celui affiché à l'écran est state.titre) ; « depart » = { sig, date } du
  // programme de départ enregistré.
  // La consigne et le modèle donné aux élèves sont ceux de la colonne de gauche (« Pour les élèves »).
  const courant = { id: null, modifie: null, titre: '', repere: null, depart: null };
  let occupe = false;
  let etatEnCours = '';   // texte affiché pendant un échange avec la plateforme
  let file = Promise.resolve();   // les échanges avec la plateforme passent l'un après l'autre

  /* ---------- Petits outils ---------- */
  function el(nom, attributs, texte) {
    const e = document.createElement(nom);
    Object.keys(attributs || {}).forEach((k) => e.setAttribute(k, attributs[k]));
    if (texte !== undefined) e.textContent = texte;
    return e;
  }
  function bouton(texte, action, attributs) {
    const b = el('button', Object.assign({ type: 'button' }, attributs), texte);
    b.addEventListener('click', action);
    return b;
  }
  const echapper = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const blocsActuels = () => Blockly.serialization.workspaces.save(ws);
  const signature = (modele = app.modeleDuProjet()) => JSON.stringify([blocsActuels(), modele, state.mode, state.consigne.trim()]);
  const modifieDepuis = () => !!courant.id && courant.repere !== signature();
  // Le modèle de l'exercice enregistré ou ouvert : il reste celui du projet tant qu'aucun autre lien n'est chargé.
  function noterModele(url, dossier) {
    state.exerciceEnEdition = Object.assign({}, state.exerciceEnEdition, { modeleUrl: url, dossier: dossier });
    state.modeleUrl = '';
  }
  function adresseExercice(id) {
    const u = new URL(location.href);
    if (id) u.searchParams.set('exercice', id); else u.searchParams.delete('exercice');
    history.replaceState(null, '', u);
    state.cleSauvegarde = id ? 'ia-arduino-plateforme-' + id : 'ia-arduino-programme';
  }
  function detacher() {
    Object.assign(courant, { id: null, modifie: null, titre: '', repere: null, depart: null });
    adresseExercice(null);
    majEtat();
  }

  /* ---------- Messages ---------- */
  const zone = el('div', { id: 'pfMessage', role: 'status', style: 'display:none' });
  function dire(texte, genre) {
    zone.textContent = '';
    zone.style.display = texte ? 'block' : 'none';
    zone.className = genre || 'info';
    if (!texte) return;
    zone.appendChild(el('span', {}, texte + ' '));
    if (genre === 'connexion') zone.appendChild(el('a', { href: sgi.urlConnexion(), target: '_blank', rel: 'noopener' }, 'Se reconnecter (nouvel onglet)'));
    zone.appendChild(bouton('✕', () => dire(''), { class: 'mini', 'aria-label': 'Fermer le message' }));
    app.journal(texte, genre && genre !== 'info' ? 'err' : 'info');
  }
  // Une erreur de SGINFO en phrase simple.
  function echec(e) {
    if (e && e.connexion) dire("Tu n'es plus connecté à la plateforme. Ton travail est toujours ici : reconnecte-toi, puis réessaie.", 'connexion');
    else if (e && e.reseau) dire('La plateforme est injoignable pour le moment. Ton travail est toujours ici : réessaie dans un moment.', 'reseau');
    else dire((e && e.message) || 'Une erreur est survenue.', 'erreur');
    return false;
  }
  function enFile(action) {
    const suite = file.then(action).catch(echec);
    file = suite;
    return suite;
  }
  // Une seule action à la fois (un double clic ne doit pas créer deux exercices).
  async function seul(action) {
    if (occupe) return false;
    occupe = true;
    try { return await enFile(action); }
    finally { occupe = false; }
  }

  /* ---------- Fenêtres ---------- */
  function fenetre(id, titre) {
    let d = $(id);
    if (!d) { d = el('dialog', { id: id }); document.body.appendChild(d); }
    d.textContent = '';
    d.appendChild(el('h2', {}, titre));
    return d;
  }
  const montrer = (d) => { if (!d.open) d.showModal(); };
  const fermer = (id) => { const d = $(id); if (d && d.open) d.close(); };

  /* ---------- Enregistrer ---------- */
  function fabriquerDonnees(infos, sig) {
    const sans = app.sansIa();
    return Object.assign(sans ? { mode: 'arduino' } : {}, {
      format: 'bloc-lab-exercice', version: 1, titre: infos.titre, consigne: infos.consigne,
      modele: !sans && infos.modeleUrl ? { url: infos.modeleUrl } : null, classes: sans ? [] : state.connues.slice(),
      blocs: blocsActuels(),
      // La plateforme publie ces données sans rien ajouter. Une date neuve fait recharger le programme de départ
      // chez les élèves : elle n'est renouvelée que si ce programme a changé.
      modifie: courant.depart && courant.depart.sig === sig ? courant.depart.date : new Date().toISOString()
    });
  }
  const profondeur = (v) => (v && typeof v === 'object' ? 1 + Object.values(v).reduce((m, x) => Math.max(m, profondeur(x)), 0) : 0);

  async function envoyer(infos, ecraser) {
    const sig = app.signatureDepart();
    const repere = signature(infos.modeleUrl);   // l'état envoyé, même si l'on continue à travailler pendant l'envoi
    const premier = !courant.id;
    let avis = '';
    if (!app.sansIa()) {
      if (state.modeleFichiers) avis = MESSAGE_FICHIERS;
      else if (!infos.modeleUrl && state.exerciceEnEdition && state.exerciceEnEdition.dossier) avis = MESSAGE_DOSSIER;
    }
    const donnees = fabriquerDonnees(infos, sig);
    if (new TextEncoder().encode(JSON.stringify(donnees)).length > TAILLE_MAX) {
      dire('Cet exercice est trop gros pour la plateforme (600 Ko au maximum).', 'erreur');
      return false;
    }
    const projet = { outil: OUTIL, titre: infos.titre, version_schema: VERSION_SCHEMA, outil_version: VERSION_OUTIL, donnees: donnees };
    if (courant.id) { projet.id = courant.id; projet.modifie = courant.modifie; }
    let r;
    try { r = await sgi.enregistrer(projet, ecraser ? { ecraser: true } : undefined); }
    catch (e) {
      if (e && e.conflit && !ecraser) {
        if (confirm("Cet exercice a été modifié ailleurs (un autre onglet ou un autre ordinateur) depuis que tu l'as ouvert.\n\nEnregistrer quand même ? La version de la plateforme sera remplacée (les 5 dernières versions sont gardées).")) return envoyer(infos, true);
        dire('Enregistrement annulé. Pour voir la version de la plateforme, rouvre l\'exercice depuis « Mes exercices ».', 'conflit');
        return false;
      }
      if (e && e.statut === 400 && profondeur(donnees) > 80) {
        dire("La plateforme refuse ce programme : ses piles de blocs sont trop longues pour elle. Raccourcis-les (par exemple avec « Mes blocs »). Détail : " + e.message, 'erreur');
        return false;
      }
      return echec(e);
    }
    Object.assign(courant, { id: r.id, modifie: r.modifie, titre: infos.titre, repere: repere, depart: { sig: sig, date: donnees.modifie } });
    noterModele(infos.modeleUrl, false);
    adresseExercice(r.id);
    app.sauvegardeAuto();
    majEtat();
    let texte = 'Enregistré sur ton espace : « ' + infos.titre + ' ».';
    if (!r.publie) texte += " Attention : il n'est pas encore publié pour les élèves, réessaie dans un moment.";
    if (avis) texte += ' ' + avis;
    else if (premier && !infos.consigne) texte += ' La consigne des élèves s\'écrit à gauche, dans « Pour les élèves (professeur) ».';
    dire(texte, r.publie && !avis ? 'info' : 'erreur');
    return true;
  }

  // « Enregistrer » : tout de suite, tel quel (nom affiché en haut, consigne et modèle de la colonne de gauche).
  async function enregistrer() {
    let url = app.sansIa() ? '' : app.modeleDuProjet().trim();
    if (url && !/^https:\/\/[^\s"<>]+$/.test(url)) {
      dire("Rien n'a été enregistré : le lien du modèle doit commencer par https://. Charge-le avec un lien https, ou clique sur « Ne pas donner ce modèle » (colonne de gauche).", 'erreur');
      return false;
    }
    if (url && !url.endsWith('/')) url += '/';
    etatEnCours = 'Enregistrement…'; majEtat();
    try { return await envoyer({ titre: state.titre, consigne: state.consigne.trim(), modeleUrl: url }); }
    finally { etatEnCours = ''; majEtat(); }
  }

  /* ---------- Renommer ---------- */
  // Seul le nom est enregistré : on reprend la version de la plateforme et on n'y change que le titre.
  // Le programme à l'écran n'est pas envoyé et la date vue par les élèves ne bouge pas.
  async function renommer(id, titre) {
    if (courant.id !== id || courant.titre === titre) return true;
    etatEnCours = 'Enregistrement du nom…'; majEtat();
    try {
      const p = await sgi.ouvrir(id);
      const donnees = Object.assign({}, p.donnees, { titre: titre });
      const r = await sgi.enregistrer({ outil: OUTIL, id: id, modifie: p.modifie, titre: titre, version_schema: VERSION_SCHEMA,
        outil_version: VERSION_OUTIL, donnees: donnees });
      if (courant.id !== id) return true;
      courant.titre = titre;
      // Modifié ailleurs entre-temps : on garde l'ancienne date, le prochain enregistrement complet le signalera.
      if (courant.modifie === p.modifie) courant.modifie = r.modifie;
      dire('Nom enregistré : « ' + titre + ' ».' + (r.publie ? '' : " Attention : il n'est pas encore publié pour les élèves."), r.publie ? 'info' : 'erreur');
      return true;
    } finally { etatEnCours = ''; majEtat(); }
  }
  state.surRenommage = () => {
    const id = courant.id, titre = state.titre;
    majEtat();
    if (id && courant.titre !== titre) enFile(() => renommer(id, titre)).then(majEtat);
  };
  state.infosProjet = () => ({ depart: courant.depart });

  // Publier et exporter portent sur la version enregistrée : on enregistre d'abord si besoin.
  function surVersionEnregistree(action) {
    dire('');
    seul(async () => {
      if (!courant.id) { if (!(await enregistrer())) return false; }
      else if (modifieDepuis() || courant.titre !== state.titre) {
        if (!confirm("Ton exercice a changé depuis le dernier enregistrement.\n\nL'enregistrer maintenant (les élèves verront la nouvelle version), puis continuer ?")) return false;
        if (!(await enregistrer())) return false;
      }
      return action();
    });
  }

  /* ---------- Publier (iframe) ---------- */
  async function publier() {
    const p = await sgi.publier(courant.id);
    if (!p.publie) { dire("L'exercice est enregistré mais pas encore publié. Réessaie dans un moment.", 'erreur'); return false; }
    // Notre balise : « allow » est indispensable pour que la carte et la webcam soient autorisées dans l'iframe.
    const balise = '<iframe src="' + echapper(p.lien) + '" title="' + echapper(courant.titre) + '" allow="serial; camera; fullscreen" style="width:100%; height:90vh; border:0"></iframe>';
    const d = fenetre('pfDlgPublier', 'Publier « ' + courant.titre + ' »');
    d.appendChild(el('p', { class: 'aide' }, "Le lien reste le même quand tu modifies l'exercice : là où il est déjà intégré (Élea, ENT…), la nouvelle version s'affiche toute seule."));
    const message = el('p', { class: 'aide' });
    [['Lien à donner aux élèves', 'pfLien', p.lien, '2'], ['Code iframe à coller dans ta page', 'pfIframe', balise, '5']].forEach(([texte, id, valeur, lignes]) => {
      const l = el('label', {}, texte);
      const t = el('textarea', { id: id, rows: lignes, readonly: '' });
      t.value = valeur;
      t.addEventListener('focus', () => t.select());
      l.appendChild(t);
      d.append(l, bouton('Copier', async () => {
        try { await navigator.clipboard.writeText(valeur); message.textContent = 'Copié.'; }
        catch (e) { t.focus(); t.select(); message.textContent = 'Copie automatique impossible : le texte est sélectionné, fais Ctrl+C.'; }
      }, { class: 'mini' }));
    });
    d.appendChild(message);
    d.appendChild(bouton('Fermer', () => fermer('pfDlgPublier')));
    montrer(d);
    return true;
  }

  /* ---------- Exporter en HTML (page autonome avec l'exercice dedans) ---------- */
  async function exporterHtml() {
    const { id, modifie } = courant;
    const projet = await sgi.ouvrir(id);   // la version enregistrée, exactement celle qu'on note comme exportée
    if (projet.modifie !== modifie) { dire("Cet exercice a été modifié ailleurs : rouvre-le depuis « Mes exercices » avant de l'exporter.", 'conflit'); return false; }
    let page;
    try {
      const r = await fetch(new URL(PAGE_ELEVE, location.href), { cache: 'no-store' });
      if (!r.ok) throw new Error('erreur ' + r.status);
      page = await r.text();
    } catch (e) { dire("L'export n'a pas pu être préparé (" + e.message + '). Réessaie dans un moment.', 'erreur'); return false; }
    const corps = page.indexOf('<body>');
    if (corps < 0 || !page.includes('id="blocklyDiv"')) { dire("L'export n'a pas pu être préparé : la page modèle est illisible.", 'erreur'); return false; }
    const json = JSON.stringify(projet.donnees).replace(/</g, '\\u003c');
    const bloc = '\n<script type="application/json" id="exerciceIntegre" data-id="' + echapper(id) + '">' + json + '</scr' + 'ipt>';
    const complet = page.slice(0, corps + 6) + bloc + page.slice(corps + 6);
    const nom = (app.fabriquerId(projet.titre) || 'exercice') + '.html';
    const lien = el('a', { download: nom });
    lien.href = URL.createObjectURL(new Blob([complet], { type: 'text/html' }));
    document.body.appendChild(lien); lien.click(); lien.remove();
    setTimeout(() => URL.revokeObjectURL(lien.href), 5000);
    const avis = 'Copie HTML téléchargée : ' + nom + '. Elle ne changera plus : après une modification, refais l\'export.';
    try { await sgi.exportFait(id, 'html', modifie, VERSION_OUTIL); }
    catch (e) { dire(avis + " La date de cette copie n'a pas pu être notée dans « Mes travaux ».", e && e.connexion ? 'connexion' : 'erreur'); return true; }
    dire(avis, 'info');
    return true;
  }

  /* ---------- Mes exercices ---------- */
  function appliquer(p) {
    const ex = p.donnees;
    if (!app.exerciceValide(ex)) { dire("Cet exercice n'est pas lisible par BlockLab.", 'erreur'); return false; }
    if (state.running) app.arreter();
    const avant = { classes: state.connues.slice(), blocs: blocsActuels() };
    const modeAvant = state.mode;
    try { app.appliquerMode(ex.mode); app.chargerDonnees({ classes: ex.classes || [], blocs: ex.blocs }); }
    catch (e) { app.appliquerMode(modeAvant); app.chargerDonnees(avant); dire("Cet exercice n'a pas pu être ouvert : " + e.message, 'erreur'); return false; }
    const url = (ex.modele && ex.modele.url) || '';
    app.definirTitre(p.titre);
    app.definirConsigne(ex.consigne);
    state.modeleFichiers = false;
    $('modelUrl').value = url;
    const dossier = !!(ex.modele && ex.modele.dossier);
    noterModele(url, dossier);
    Object.assign(courant, { id: p.id, modifie: p.modifie, titre: p.titre,
      depart: ex.modifie ? { sig: app.signatureDepart(), date: ex.modifie } : null });
    courant.repere = signature();
    adresseExercice(p.id);
    app.sauvegardeAuto();
    majEtat();
    dire('Ouvert depuis ton espace : « ' + p.titre + ' ».' + (url ? ' Pour tester avec la webcam, clique sur « Charger le modèle » (étape 2).' : '') + (dossier ? ' ' + MESSAGE_DOSSIER : ''), dossier ? 'erreur' : 'info');
    return true;
  }
  function peutRemplacer() {
    const aPerdre = courant.id ? modifieDepuis() || courant.titre !== state.titre : ws.getAllBlocks(false).length > 0 || !!state.consigne.trim();
    return !aPerdre || confirm("Le programme à l'écran n'est pas enregistré sur ton espace : il sera remplacé. Continuer ?");
  }
  async function ouvrirExercice(id) {
    return appliquer(await sgi.ouvrir(id));
  }
  async function dupliquer(id) {
    const p = await sgi.ouvrir(id);
    const titre = ('Copie de ' + p.titre).slice(0, TITRE_MAX);
    if (!app.exerciceValide(p.donnees)) { dire("Cet exercice n'est pas lisible par BlockLab.", 'erreur'); return false; }
    if (p.donnees.modele && p.donnees.modele.dossier) { dire("Impossible de dupliquer : ouvre cet exercice et remplace d'abord son modèle rangé dans un dossier.", 'erreur'); return false; }
    await sgi.enregistrer({ outil: OUTIL, titre: titre, version_schema: VERSION_SCHEMA, outil_version: VERSION_OUTIL,
      donnees: Object.assign({}, p.donnees, { titre: titre, modifie: new Date().toISOString() }) });
    dire('Exercice dupliqué : « ' + titre + ' ».', 'info');
    return true;
  }
  async function supprimer(p) {
    if (!confirm('Supprimer « ' + p.titre + ' » ?\n\nS\'il est diffusé en iframe, son lien cessera de fonctionner. Il reste récupérable pendant 30 jours (corbeille de « Mes travaux »).')) return false;
    await sgi.supprimer(p.id);
    if (courant.id === p.id) detacher();
    dire('« ' + p.titre + ' » est à la corbeille.', 'info');
    return true;
  }
  async function afficherListe() {
    const projets = await sgi.liste(OUTIL);
    const d = fenetre('pfDlgListe', 'Mes exercices');
    if (!projets.length) d.appendChild(el('p', { class: 'aide' }, "Aucun exercice enregistré pour l'instant. Utilise « Enregistrer »."));
    const ul = el('ul', { id: 'pfListe' });
    projets.forEach((p) => {
      const li = el('li', { 'data-id': p.id });
      const nom = el('span');
      const date = new Date(p.modifie);
      nom.append(el('b', {}, p.titre), el('small', {}, isNaN(date) ? '' : ' — ' + date.toLocaleDateString('fr-FR')));
      const actions = el('span');
      // Après une action, la liste est refaite ; en cas d'échec, la fenêtre se ferme pour laisser voir le message.
      const lancer = (action, rouvrir) => () => seul(async () => {
        let ok = false;
        try { ok = await action(); } catch (e) { fermer('pfDlgListe'); throw e; }
        if (ok && rouvrir) await afficherListe(); else fermer('pfDlgListe');
        return ok;
      });
      actions.append(
        bouton('Ouvrir', () => { if (peutRemplacer()) lancer(() => ouvrirExercice(p.id))(); }, { class: 'mini' }),
        bouton('Dupliquer', lancer(() => dupliquer(p.id), true), { class: 'mini' }),
        bouton('Supprimer', lancer(() => supprimer(p), true), { class: 'mini' }));
      li.append(nom, actions);
      ul.appendChild(li);
    });
    d.append(ul, bouton('Fermer', () => fermer('pfDlgListe')));
    montrer(d);
    return true;
  }
  function nouveau() {
    if (!peutRemplacer()) return;
    detacher();
    app.viderProjet();
    dire('Nouvel exercice : donne-lui un nom (en haut à gauche), assemble tes blocs, puis « Enregistrer ».', 'info');
  }

  /* ---------- Boutons de la barre d'outils ---------- */
  document.body.classList.add('plateforme');
  $('carteEleves').open = true;
  const barre = document.querySelector('.barre-outils');
  const actions = $('actionsProjet');
  function menu(id, texte, nom, boutons) {
    const m = el('div', { class: 'menu', id: id + 'Menu' });
    const liste = el('div', { class: 'menu-liste' });
    liste.hidden = true;
    liste.append(...boutons);
    m.append(el('button', { type: 'button', class: 'menu-ouvrir', id: id, 'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-label': nom, title: nom }, texte), liste);
    return m;
  }
  // « Télécharger » reste un fichier sur l'ordinateur : son nom doit se distinguer d'« Enregistrer ».
  $('btnEnregistrer').textContent = 'Télécharger une copie';
  $('btnEnregistrer').className = '';
  $('btnEnregistrer').removeAttribute('title');
  $('btnOuvrir').textContent = 'Ouvrir un fichier…';
  [
    bouton('Nouveau', nouveau, { id: 'pfNouveau' }),
    bouton('Mes exercices', () => { dire(''); seul(afficherListe); }, { id: 'pfListeBouton' }),
    bouton('Enregistrer', () => { dire(''); seul(enregistrer); }, { id: 'pfEnregistrer', class: 'principal' }),
    menu('pfPartager', 'Partager ▾', 'Partager', [
      bouton('Publier (iframe)', () => surVersionEnregistree(publier), { id: 'pfPublier' }),
      bouton('Exporter en HTML', () => surVersionEnregistree(exporterHtml), { id: 'pfExporter' })
    ]),
    menu('pfPlus', '⋯', "Plus d'actions", [$('btnOuvrir').parentNode, $('btnEnregistrer')])
  ].forEach((e) => actions.appendChild(e));
  barre.parentNode.insertBefore(zone, barre);

  // L'état affiché à côté du nom.
  function majEtat() {
    if (etatEnCours) app.etatNom(etatEnCours);
    else if (!courant.id) app.etatNom('● Pas encore enregistré', 'attente');
    else if (courant.titre !== state.titre) app.etatNom('● Nom non enregistré', 'attente');
    else if (modifieDepuis()) app.etatNom('● Modifications non enregistrées', 'attente');
    else app.etatNom('✓ Enregistré', 'ok');
  }
  setInterval(majEtat, 700);
  majEtat();

  // « Ouvrir… » un fichier d'exercice : c'est un nouvel exercice, il ne doit pas écraser celui qui était ouvert.
  state.surOuvertureFichier = (ex) => {
    detacher();
    state.modeleFichiers = false;
    const dossier = !!(ex.modele && ex.modele.dossier);
    dire('Exercice ouvert depuis un fichier : « ' + ex.titre + ' ». Clique sur « Enregistrer » pour le garder.' + (dossier ? ' ' + MESSAGE_DOSSIER : ''), dossier ? 'erreur' : 'info');
  };

  window.addEventListener('beforeunload', (e) => { if (modifieDepuis() || (courant.id && courant.titre !== state.titre)) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- Arrivée depuis « Mes travaux » : ?exercice=<id> ---------- */
  const demande = new URLSearchParams(location.search).get('exercice');
  seul(async () => {
    if (!(await sgi.estConnecte())) {
      dire("Tu n'es pas connecté à la plateforme.", 'connexion');
      return false;
    }
    return demande ? ouvrirExercice(demande) : true;
  });
})();
