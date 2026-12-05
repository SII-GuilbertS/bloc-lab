/*
 * BlockLab sur la plateforme des profs : « Enregistrer sur mon espace », « Mes exercices », « Publier (iframe) »
 * et « Exporter en HTML ».
 * Ce script ne fait RIEN si window.SGINFO (sginfo-adapter.js) est absent : hors plateforme (fichier ouvert hors ligne,
 * autre site, api.php, page élève du lecteur), l'outil se comporte comme avant. Il ne crée ses boutons et ses fenêtres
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
    + "Colle le lien du modèle (https://…), ou coche « Enregistrer sans modèle ».";

  const app = window.iaArduino;
  const { state, ws } = app;
  const $ = (id) => document.getElementById(id);

  // L'exercice de la plateforme en cours : id et modifie (date de la plateforme) sont vides tant qu'il n'est pas enregistré.
  const courant = { id: null, modifie: null, titre: '', consigne: '', modeleUrl: '', dossier: false, repere: null };
  let occupe = false;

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
  // Le modèle à enregistrer : le dernier chargé par un lien depuis l'ouverture, sinon celui de l'exercice.
  const modeleActuel = () => (!state.modeleFichiers && state.modeleUrl) || courant.modeleUrl;
  const signature = () => JSON.stringify([blocsActuels(), modeleActuel(), state.mode]);
  const modifieDepuis = () => !!courant.id && courant.repere !== signature();
  function noterRepere() {
    state.modeleUrl = '';
    courant.repere = signature();
  }
  function adresseExercice(id) {
    const u = new URL(location.href);
    if (id) u.searchParams.set('exercice', id); else u.searchParams.delete('exercice');
    history.replaceState(null, '', u);
    state.cleSauvegarde = id ? 'ia-arduino-plateforme-' + id : 'ia-arduino-programme';
  }
  function detacher() {
    Object.assign(courant, { id: null, modifie: null, titre: '', consigne: '', modeleUrl: '', dossier: false, repere: null });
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
  // Une seule action à la fois (un double clic ne doit pas créer deux exercices).
  async function seul(action) {
    if (occupe) return false;
    occupe = true;
    try { return await action(); }
    catch (e) { return echec(e); }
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
  function fabriquerDonnees(infos) {
    const sans = app.sansIa();
    return Object.assign(sans ? { mode: 'arduino' } : {}, {
      format: 'bloc-lab-exercice', version: 1, titre: infos.titre, consigne: infos.consigne,
      modele: !sans && infos.modeleUrl ? { url: infos.modeleUrl } : null, classes: sans ? [] : state.connues.slice(),
      blocs: blocsActuels(),
      // La plateforme publie ces données sans rien ajouter : une date neuve à chaque enregistrement
      // fait recharger le programme de départ chez les élèves.
      modifie: new Date().toISOString()
    });
  }
  const profondeur = (v) => (v && typeof v === 'object' ? 1 + Object.values(v).reduce((m, x) => Math.max(m, profondeur(x)), 0) : 0);

  async function envoyer(infos, ecraser) {
    const donnees = fabriquerDonnees(infos);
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
    Object.assign(courant, { id: r.id, modifie: r.modifie, titre: infos.titre, consigne: infos.consigne, modeleUrl: infos.modeleUrl, dossier: false });
    noterRepere();
    adresseExercice(r.id);
    majEtat();
    dire('Enregistré sur ton espace : « ' + infos.titre + ' ».' + (r.publie ? '' : " Attention : il n'est pas encore publié pour les élèves, réessaie dans un moment."), r.publie ? 'info' : 'erreur');
    return true;
  }

  // La fenêtre « titre, consigne, modèle » ; « apres » est lancé une fois l'exercice enregistré.
  function ouvrirEnregistrement(apres) {
    dire('');
    const d = fenetre('pfDlgEnregistrer', 'Enregistrer sur mon espace');
    const f = el('form', { id: 'pfForm', novalidate: '' });
    const champ = (texte, e) => { const l = el('label', {}, texte); l.appendChild(e); f.appendChild(l); return e; };
    const titre = champ('Titre', el('input', { type: 'text', id: 'pfTitre', maxlength: String(TITRE_MAX) }));
    const consigne = champ('Consigne pour les élèves', el('textarea', { id: 'pfConsigne', rows: '4', maxlength: '1500' }));
    const modele = champ('Lien du modèle Teachable Machine (facultatif)', el('input', { type: 'text', id: 'pfModele', placeholder: 'https://teachablemachine.withgoogle.com/models/XXXXXXX/' }));
    modele.parentNode.className = 'champ-ia';
    titre.value = courant.titre;
    consigne.value = courant.consigne;
    modele.value = modeleActuel();
    const sansIa = app.sansIa();
    if (!sansIa && state.modeleFichiers) f.appendChild(el('p', { class: 'aide', id: 'pfAvisFichiers' }, "Le modèle que tu as chargé depuis des fichiers ne sera pas enregistré. Pour que les élèves l'aient, colle son lien."));
    let sans = null;
    if (!sansIa && courant.dossier) {
      f.appendChild(el('p', { class: 'aide' }, MESSAGE_DOSSIER));
      const l = el('label', { class: 'pfCase' });
      sans = el('input', { type: 'checkbox', id: 'pfSansModele' });
      l.append(sans, document.createTextNode(' Enregistrer sans modèle'));
      f.appendChild(l);
    }
    const erreur = el('p', { class: 'aide pfErreur', id: 'pfErreur' });
    const bas = el('div', { class: 'ligne', style: 'margin-top:10px' });
    bas.append(el('button', { type: 'submit', class: 'principal' }, 'Enregistrer'), bouton('Annuler', () => fermer('pfDlgEnregistrer')));
    f.append(erreur, bas);
    f.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const t = titre.value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
      let url = sansIa ? '' : modele.value.trim();
      if (!t) { erreur.textContent = 'Donne un titre à ton exercice.'; titre.focus(); return; }
      if (url && !/^https:\/\/[^\s"<>]+$/.test(url)) { erreur.textContent = 'Le lien du modèle doit commencer par https://'; modele.focus(); return; }
      if (url && !url.endsWith('/')) url += '/';
      if (sans && !sans.checked && !url) { erreur.textContent = MESSAGE_DOSSIER; return; }
      if (sans && sans.checked) url = '';
      fermer('pfDlgEnregistrer');
      seul(async () => { const ok = await envoyer({ titre: t, consigne: consigne.value.trim(), modeleUrl: url }); if (ok && apres) await apres(); return ok; });
    });
    d.appendChild(f);
    montrer(d);
    titre.focus();
  }

  // Publier et exporter portent sur la version enregistrée : on enregistre d'abord si besoin.
  function surVersionEnregistree(action) {
    if (!courant.id) { ouvrirEnregistrement(action); return; }
    seul(async () => {
      if (modifieDepuis()) {
        if (!confirm("Ton exercice a changé depuis le dernier enregistrement.\n\nL'enregistrer maintenant (les élèves verront la nouvelle version), puis continuer ?")) return false;
        if (!(await envoyer({ titre: courant.titre, consigne: courant.consigne, modeleUrl: modeleActuel() }))) return false;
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
    Object.assign(courant, { id: p.id, modifie: p.modifie, titre: p.titre, consigne: ex.consigne || '', modeleUrl: url, dossier: !!(ex.modele && ex.modele.dossier) });
    state.modeleFichiers = false;
    $('modelUrl').value = url;
    noterRepere();
    adresseExercice(p.id);
    majEtat();
    dire('Ouvert depuis ton espace : « ' + p.titre + ' ».' + (url ? ' Pour tester avec la webcam, clique sur « Charger le modèle » (étape 2).' : '') + (courant.dossier ? ' ' + MESSAGE_DOSSIER : ''), courant.dossier ? 'erreur' : 'info');
    return true;
  }
  function peutRemplacer() {
    const aPerdre = courant.id ? modifieDepuis() : ws.getAllBlocks(false).length > 0;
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
    if (!projets.length) d.appendChild(el('p', { class: 'aide' }, "Aucun exercice enregistré pour l'instant. Utilise « Enregistrer sur mon espace »."));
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
    if (state.running) app.arreter();
    detacher();
    ws.clear();
    $('modelUrl').value = '';
    state.modeleUrl = '';
    state.modeleFichiers = false;
    dire('Nouvel exercice : assemble tes blocs, puis « Enregistrer sur mon espace ».', 'info');
  }

  /* ---------- Boutons de la barre d'outils ---------- */
  document.body.classList.add('plateforme');
  const barre = document.querySelector('.barre-outils');
  const repere = $('btnRecommencer');
  const nomCourant = el('span', { id: 'pfNom' });
  [
    bouton('Enregistrer sur mon espace', () => ouvrirEnregistrement(), { id: 'pfEnregistrer', class: 'principal' }),
    bouton('Mes exercices', () => { dire(''); seul(afficherListe); }, { id: 'pfListeBouton' }),
    bouton('Publier (iframe)', () => surVersionEnregistree(publier), { id: 'pfPublier' }),
    bouton('Exporter en HTML', () => surVersionEnregistree(exporterHtml), { id: 'pfExporter' }),
    bouton('Nouveau', nouveau, { id: 'pfNouveau' }),
    nomCourant
  ].forEach((e) => barre.insertBefore(e, repere));
  barre.parentNode.insertBefore(zone, barre);
  // « Enregistrer » garde son rôle (fichier .json sur l'ordinateur) mais son nom doit se distinguer.
  $('btnEnregistrer').textContent = 'Télécharger le programme';
  function majEtat() {
    nomCourant.textContent = courant.id ? '« ' + courant.titre + ' »' : '';
  }

  // « Ouvrir… » un fichier d'exercice : c'est un nouvel exercice, il ne doit pas écraser celui qui était ouvert.
  state.surOuvertureFichier = (ex) => {
    detacher();
    Object.assign(courant, { titre: String(ex.titre).slice(0, TITRE_MAX), consigne: ex.consigne || '', modeleUrl: (ex.modele && ex.modele.url) || '', dossier: !!(ex.modele && ex.modele.dossier) });
    state.modeleUrl = '';
    state.modeleFichiers = false;
    dire('Exercice ouvert depuis un fichier : « ' + ex.titre + ' ». Clique sur « Enregistrer sur mon espace » pour le garder.' + (courant.dossier ? ' ' + MESSAGE_DOSSIER : ''), courant.dossier ? 'erreur' : 'info');
  };

  window.addEventListener('beforeunload', (e) => { if (modifieDepuis()) { e.preventDefault(); e.returnValue = ''; } });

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
