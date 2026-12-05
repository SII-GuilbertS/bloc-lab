import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync, statSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

// Intégration à la plateforme des profs, avec une FAUSSE plateforme locale et un faux adaptateur SGINFO.
// Rien n'est envoyé sur Internet ; la vraie plateforme, la caméra et la carte ne sont pas testées ici.
const lire = (f) => readFileSync(new URL('../' + f, import.meta.url));
const json = (f) => JSON.parse(lire(f).toString());
const MANIFESTE = json('plateforme.json');
const EDITEUR = lire(MANIFESTE.entree);
const ELEVE = lire(MANIFESTE.lecteur);

/* Même interface que public/sginfo-adapter.js ; la « base » est gardée dans localStorage pour survivre au rechargement. */
const FAUX_ADAPTATEUR = `(function () {
  const lire = () => JSON.parse(localStorage.getItem('__BD') || '{"projets":{},"exports":[],"n":0}');
  const ecrire = (bd) => localStorage.setItem('__BD', JSON.stringify(bd));
  const panne = () => {
    const p = localStorage.getItem('__panne');
    if (!p) return null;
    const e = new Error({ connexion: 'Tu n\\'es plus connecté.', reseau: 'Injoignable.', profond: 'Données invalides.' }[p]);
    e.connexion = p === 'connexion'; e.reseau = p === 'reseau'; e.statut = { connexion: 401, reseau: 0, profond: 400 }[p];
    return e;
  };
  const appel = (f) => new Promise((ok, non) => { const e = panne(); if (e) return non(e); try { ok(f()); } catch (x) { non(x); } });
  const date = (n) => '2026-12-04T10:00:00.' + String(n).padStart(3, '0') + 'Z';
  window.SGINFO = {
    estConnecte: () => Promise.resolve(localStorage.getItem('__panne') !== 'connexion'),
    utilisateur: () => Promise.resolve({ email: 'prof@exemple.fr', nom: 'Prof' }),
    urlConnexion: () => location.origin + '/connexion.php',
    liste: (outil) => appel(() => Object.values(lire().projets).filter((p) => p.outil === outil).map((p) => ({ id: p.id, outil: p.outil, titre: p.titre, modifie: p.modifie }))),
    ouvrir: (id) => appel(() => { const p = lire().projets[id]; if (!p) throw new Error('Exercice introuvable.'); return p; }),
    enregistrer: (projet, options) => appel(() => {
      const bd = lire(); const n = ++bd.n;
      const id = projet.id || n.toString(16).padStart(32, 'a');
      const ancien = bd.projets[id];
      if (ancien && ancien.modifie !== projet.modifie && !(options && options.ecraser)) { const e = new Error('Modifié ailleurs.'); e.conflit = true; e.statut = 409; throw e; }
      bd.projets[id] = { id, outil: projet.outil, titre: projet.titre, version_schema: projet.version_schema, outil_version: projet.outil_version, modifie: date(n), donnees: projet.donnees };
      ecrire(bd);
      return { id, modifie: date(n), publie: true };
    }),
    supprimer: (id) => appel(() => { const bd = lire(); delete bd.projets[id]; ecrire(bd); return {}; }),
    publier: (id) => appel(() => ({ lien: location.origin + '/blocs/?exercice=' + id, iframe: '<iframe></iframe>', publie: true })),
    exportFait: (id, type, modifie, outilVersion) => appel(() => { const bd = lire(); bd.exports.push({ id, type, modifie, outilVersion }); ecrire(bd); return { le: 'x', en_retard: false }; })
  };
})();`;

const publies = {};   // exercices publiés sur le faux lecteur
const demandes = [];
function serveur(avecAdaptateur) {
  return http.createServer((req, rep) => {
    const u = new URL(req.url, 'http://x');
    demandes.push(u.pathname);
    const envoyer = (corps, type) => { rep.writeHead(200, { 'Content-Type': type }); rep.end(corps); };
    const m = /^\/blocs\/exercices\/([^/]+)\.json$/.exec(u.pathname);
    if (u.pathname === '/outils/blocs/plateforme.html') return envoyer(EDITEUR, 'text/html; charset=utf-8');
    if (u.pathname === '/outils/blocs/ia-arduino.html' || u.pathname === '/blocs/') return envoyer(ELEVE, 'text/html; charset=utf-8');
    if (u.pathname === '/sginfo-adapter.js' && avecAdaptateur) return envoyer(FAUX_ADAPTATEUR, 'text/javascript; charset=utf-8');
    if (m && publies[m[1]]) return envoyer(JSON.stringify(publies[m[1]]), 'application/json');
    rep.writeHead(404); rep.end('introuvable');
  });
}

let navigateur, plateforme, ailleurs, adresse, adresseSans, dossier;
test.before(async () => {
  plateforme = serveur(true); ailleurs = serveur(false);
  await Promise.all([plateforme, ailleurs].map((s) => new Promise((r) => s.listen(0, '127.0.0.1', r))));
  adresse = 'http://127.0.0.1:' + plateforme.address().port;
  adresseSans = 'http://127.0.0.1:' + ailleurs.address().port;
  dossier = mkdtempSync(join(tmpdir(), 'blocklab-'));
  navigateur = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    channel: process.env.CHROME_PATH ? undefined : 'chrome',
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'].concat(process.env.NO_SANDBOX ? ['--no-sandbox'] : [])
  });
});
test.after(async () => { await navigateur.close(); plateforme.close(); ailleurs.close(); rmSync(dossier, { recursive: true, force: true }); });

async function nouvellePage(ctx, url) {
  const page = await ctx.newPage();
  page.erreurs = []; page.questions = []; page.reponse = 'accept';
  page.on('pageerror', (e) => page.erreurs.push(String(e)));
  page.on('dialog', (d) => { page.questions.push(d.message()); return page.reponse === 'accept' || d.type() === 'beforeunload' ? d.accept() : d.dismiss(); });
  await page.addInitScript(() => {
    window.__tests = { chargerModele: async () => ({ getClassLabels: () => ['classe A', 'classe B'], predict: async () => [] }) };
  });
  await page.goto(url);
  await page.waitForFunction(() => window.iaArduino);
  return page;
}
async function ouvrir(url) {
  const ctx = await navigateur.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
  return { ctx, page: await nouvellePage(ctx, url) };
}
const editeur = (requete = '') => ouvrir(adresse + '/outils/blocs/plateforme.html' + requete);

const pile = (n, broche = '13') => {
  let bloc = null;
  for (let i = 0; i < n; i++) bloc = { type: 'ard_led', fields: { PIN: broche, ETAT: '1' }, ...(bloc ? { next: { block: bloc } } : {}) };
  return { blocks: { languageVersion: 0, blocks: [{ type: 'evt_start', x: 20, y: 20, next: { block: bloc } }] } };
};
// En texte : Playwright fait planter l'onglet quand on lui passe un objet aussi imbriqué qu'une longue pile de blocs.
const poser = (page, blocs) => page.evaluate((b) => Blockly.serialization.workspaces.load(JSON.parse(b), window.iaArduino.ws), JSON.stringify(blocs));
const changerBroche = (page, v) => page.evaluate((x) => window.iaArduino.ws.getAllBlocks(false).find((b) => b.type === 'ard_led').setFieldValue(x, 'PIN'), v);
const broche = (page) => page.evaluate(() => window.iaArduino.ws.getAllBlocks(false).find((b) => b.type === 'ard_led').getFieldValue('PIN'));
const base = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('__BD') || '{"projets":{},"exports":[]}'));
const projets = async (page) => Object.values((await base(page)).projets);
const message = (page, motif) => page.waitForFunction((m) => new RegExp(m).test(document.getElementById('pfMessage').textContent), motif.source, { timeout: 5000 });

async function enregistrer(page, { titre, consigne, modele } = {}) {
  await page.click('#pfEnregistrer');
  if (titre !== undefined) await page.fill('#pfTitre', titre);
  if (consigne !== undefined) await page.fill('#pfConsigne', consigne);
  if (modele !== undefined) await page.fill('#pfModele', modele);
  await page.click('#pfForm button[type=submit]');
}
const partager = async (page, bouton) => { await page.click('#pfPartager'); await page.click(bouton); };
const etat = (page, motif) => page.waitForFunction((m) => new RegExp(m).test(document.getElementById('etatNom').textContent), motif.source, { timeout: 5000 });
async function renommer(page, titre) {
  await page.fill('#nomProjet', titre);
  await page.press('#nomProjet', 'Enter');
}
async function exerciceEnregistre(titre = 'Clignotant') {
  const { ctx, page } = await editeur();
  await poser(page, pile(1));
  await enregistrer(page, { titre });
  await message(page, /Enregistré sur ton espace/);
  return { ctx, page, id: (await projets(page))[0].id };
}

test('contrat : plateforme.json, même version dans package.json, page élève de moins de 5 Mo', () => {
  assert.equal(MANIFESTE.id, 'blocs');
  assert.equal(MANIFESTE.nom, 'BlockLab');
  assert.equal(MANIFESTE.type_projet, 'bloc-lab-exercice');
  assert.equal(MANIFESTE.version_schema, 1);
  assert.deepEqual(MANIFESTE.exports, ['iframe', 'html']);
  assert.match(MANIFESTE.version, /^\d+\.\d+\.\d+$/);
  assert.equal(json('package.json').version, MANIFESTE.version);
  assert.equal(json('package-lock.json').version, MANIFESTE.version);
  assert.equal(json('package-lock.json').packages[''].version, MANIFESTE.version);
  assert.ok(MANIFESTE.nouveautes.length <= 200);
  assert.deepEqual([...MANIFESTE.fichiers].sort(), [MANIFESTE.entree, MANIFESTE.lecteur].sort());
  for (const f of MANIFESTE.fichiers) assert.ok(f.startsWith('dist/'), f);
  assert.ok(statSync(new URL('../' + MANIFESTE.lecteur, import.meta.url)).size < 5 * 1024 * 1024);
  assert.equal(json('package.json').scripts['deploy:plateforme'], 'npm test && node ../plateforme-profs/scripts/deployer-outil.mjs deployer .');
  const balise = '<script src="/sginfo-adapter.js"></script>';
  assert.ok(EDITEUR.toString().includes(balise));
  assert.ok(!ELEVE.toString().includes(balise), "la page élève et la page hors ligne ne demandent pas l'adaptateur");
  assert.ok(EDITEUR.toString().includes("const VERSION_OUTIL = '" + MANIFESTE.version + "'"));
});

test("sans adaptateur (fichier, autre site, page élève) : BlockLab se comporte comme avant", async () => {
  const cas = [
    new URL('../dist/ia-arduino.html', import.meta.url).href,
    new URL('../dist/plateforme.html', import.meta.url).href,
    adresseSans + '/blocs/',
    adresseSans + '/outils/blocs/plateforme.html'
  ];
  for (const url of cas) {
    demandes.length = 0;
    const { ctx, page } = await ouvrir(url);
    try {
      const vu = await page.evaluate(() => ({
        sgi: typeof window.SGINFO, classe: document.body.classList.contains('plateforme'),
        ajouts: document.querySelectorAll('[id^=pf]').length,
        boutons: [...document.querySelectorAll('.barre-outils button')].filter((b) => b.offsetParent).map((b) => b.textContent.trim()),
        cle: window.iaArduino.state.cleSauvegarde
      }));
      assert.deepEqual(vu, { sgi: 'undefined', classe: false, ajouts: 0, cle: 'ia-arduino-programme',
        boutons: ['▶ Démarrer', '■ Arrêter', 'Nouveau', 'Ouvrir…', 'Télécharger', 'Partager ▾', 'Tout effacer', '◀', '⛶'] }, url);
      // Le brouillon est toujours gardé et restauré.
      await poser(page, pile(1, '7'));
      await page.waitForTimeout(700);
      await page.reload(); await page.waitForFunction(() => window.iaArduino);
      assert.equal(await broche(page), '7', url);
      assert.deepEqual(page.erreurs, [], url);
      if (url.endsWith('/blocs/')) assert.ok(!demandes.includes('/sginfo-adapter.js'), 'la page élève ne cherche pas la plateforme');
    } finally { await ctx.close(); }
  }
});

test('éditeur : les boutons de la plateforme remplacent le mot de passe unique', async () => {
  demandes.length = 0;
  const { ctx, page } = await editeur();
  try {
    for (const b of ['#pfNouveau', '#pfListeBouton', '#pfEnregistrer', '#pfPartager', '#pfPlus']) assert.equal(await page.isVisible(b), true, b);
    for (const b of ['#btnNouveau', '#btnPartager', '#btnEnregistrer']) assert.equal(await page.isVisible(b), false, b);
    await page.click('#pfPlus');
    for (const b of ['#btnOuvrir', '#btnEnregistrer', '#btnTout']) assert.equal(await page.isVisible(b), true, b);
    assert.ok(!demandes.some((d) => d.includes('api.php')), 'api.php n’est pas interrogé');
    assert.deepEqual(page.erreurs, []);
  } finally { await ctx.close(); }
});

test('enregistrer : format attendu, « modifie » renouvelé à chaque fois', async () => {
  const { ctx, page } = await editeur();
  try {
    await poser(page, pile(1));
    await enregistrer(page, { titre: 'Allumer la LED', consigne: 'Allume la LED 13.', modele: 'https://tm.exemple/models/abc' });
    await message(page, /Enregistré sur ton espace/);
    const [p] = await projets(page);
    assert.match(p.id, /^[0-9a-f]{32}$/);
    assert.deepEqual([p.outil, p.version_schema, p.titre, p.outil_version], ['blocs', 1, 'Allumer la LED', MANIFESTE.version]);
    assert.deepEqual(Object.keys(p.donnees).sort(), ['blocs', 'classes', 'consigne', 'format', 'modele', 'modifie', 'titre', 'version']);
    assert.deepEqual([p.donnees.format, p.donnees.version, p.donnees.consigne], ['bloc-lab-exercice', 1, 'Allume la LED 13.']);
    assert.deepEqual(p.donnees.modele, { url: 'https://tm.exemple/models/abc/' });
    assert.match(page.url(), new RegExp('exercice=' + p.id));
    await page.waitForTimeout(20);
    await changerBroche(page, '9');
    await enregistrer(page);
    await page.waitForFunction((m) => Object.values(JSON.parse(localStorage.getItem('__BD')).projets)[0].modifie !== m, p.modifie);
    const apres = await projets(page);
    assert.equal(apres.length, 1, 'le même exercice est mis à jour');
    assert.ok(apres[0].donnees.modifie > p.donnees.modifie, 'date neuve dans les données');
    assert.deepEqual(page.erreurs, []);
  } finally { await ctx.close(); }
});

test('modèle : lien https ou rien ; fichiers et dossier signalés', async () => {
  const { ctx, page } = await editeur();
  try {
    await page.click('#pfEnregistrer');
    await page.fill('#pfTitre', 'T');
    await page.fill('#pfModele', 'http://tm.exemple/abc/');
    await page.click('#pfForm button[type=submit]');
    assert.match(await page.innerText('#pfErreur'), /https/);
    await page.click('#pfForm button[type=button]');
    await page.evaluate(() => { window.iaArduino.state.modeleFichiers = true; });
    await page.click('#pfEnregistrer');
    assert.match(await page.innerText('#pfAvisFichiers'), /ne sera pas enregistré/);
    await page.click('#pfForm button[type=button]');
    // Un fichier d'exercice avec un modèle rangé dans un dossier
    const ex = { format: 'bloc-lab-exercice', version: 1, id: 'demo', titre: 'Avec dossier', consigne: '', modele: { dossier: true }, classes: [], blocs: pile(1), modifie: 'x' };
    await page.setInputFiles('#fichierProgramme', { name: 'demo.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(ex)) });
    await message(page, /rangé dans un dossier/);
    await page.click('#pfEnregistrer');
    await page.click('#pfForm button[type=submit]');
    assert.match(await page.innerText('#pfErreur'), /ne garde aucun fichier/);
    assert.equal((await projets(page)).length, 0);
    await page.check('#pfSansModele');
    await page.click('#pfForm button[type=submit]');
    await message(page, /Enregistré sur ton espace/);
    assert.equal((await projets(page))[0].donnees.modele, null);
    assert.deepEqual(page.erreurs, []);
  } finally { await ctx.close(); }
});

test('« Ouvrir… » un fichier crée un nouvel exercice sans écraser celui qui était ouvert', async () => {
  const { ctx, page } = await exerciceEnregistre('Premier');
  try {
    const ex = { format: 'bloc-lab-exercice', version: 1, id: 'ancien', titre: 'Venu d’un fichier', consigne: 'c', modele: null, classes: [], blocs: pile(1, '5'), modifie: 'x' };
    await page.setInputFiles('#fichierProgramme', { name: 'ancien.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(ex)) });
    await message(page, /depuis un fichier/);
    await enregistrer(page);
    await message(page, /Enregistré sur ton espace : « Venu/);
    assert.deepEqual((await projets(page)).map((p) => p.titre).sort(), ['Premier', 'Venu d’un fichier']);
  } finally { await ctx.close(); }
});

test('Mes exercices : ouvrir, dupliquer, supprimer ; ?exercice=<id> depuis « Mes travaux »', async () => {
  const { ctx, page, id } = await exerciceEnregistre('Mon exercice');
  try {
    // Un brouillon sans rapport ne doit pas être écrasé par l'ouverture d'un exercice.
    await page.evaluate(() => localStorage.setItem('ia-arduino-programme', 'brouillon'));
    const autre = await nouvellePage(ctx, adresse + '/outils/blocs/plateforme.html?exercice=' + id);
    await message(autre, /Ouvert depuis ton espace/);
    assert.equal(await broche(autre), '13');
    assert.equal(await autre.inputValue('#nomProjet'), 'Mon exercice');
    assert.equal(await autre.evaluate(() => document.body.classList.contains('mode-exercice')), false, "c'est l'éditeur, pas la page élève");
    await autre.waitForTimeout(600);
    assert.equal(await autre.evaluate(() => localStorage.getItem('ia-arduino-programme')), 'brouillon');

    await autre.click('#pfListeBouton');
    await autre.waitForSelector('#pfListe li');
    await autre.click('#pfListe li button:has-text("Dupliquer")');
    await autre.waitForFunction(() => document.querySelectorAll('#pfListe li').length === 2);
    const liste = await projets(autre);
    const copie = liste.find((p) => p.id !== id);
    assert.equal(copie.titre, 'Copie de Mon exercice');
    assert.equal(copie.donnees.titre, 'Copie de Mon exercice');
    assert.notEqual(copie.donnees.modifie, liste.find((p) => p.id === id).donnees.modifie);

    await autre.click('#pfListe li[data-id="' + copie.id + '"] button:has-text("Ouvrir")');
    await message(autre, /Copie de Mon exercice/);
    assert.match(autre.url(), new RegExp('exercice=' + copie.id));

    await autre.click('#pfListeBouton');
    await autre.click('#pfListe li[data-id="' + copie.id + '"] button:has-text("Supprimer")');
    await autre.waitForFunction(() => document.querySelectorAll('#pfListe li').length === 1);
    assert.ok(autre.questions.some((q) => /iframe/.test(q) && /30 jours/.test(q)));
    assert.match(await autre.innerText('#etatNom'), /Pas encore enregistré/);
    assert.doesNotMatch(autre.url(), /exercice=/);
    assert.deepEqual(autre.erreurs, []);
  } finally { await ctx.close(); }
});

test('publier : lien et iframe avec carte et webcam autorisées ; confirmation si le programme a changé', async () => {
  const { ctx, page, id } = await exerciceEnregistre('Titre "avec" <chevrons>');
  try {
    await partager(page, '#pfPublier');
    await page.waitForSelector('#pfDlgPublier[open]');
    assert.equal(await page.inputValue('#pfLien'), adresse + '/blocs/?exercice=' + id);
    const iframe = await page.inputValue('#pfIframe');
    assert.match(iframe, /allow="serial; camera; fullscreen"/);
    assert.match(iframe, /title="Titre &quot;avec&quot; &lt;chevrons&gt;"/);
    assert.equal(page.questions.length, 0);
    await page.click('#pfDlgPublier button:has-text("Fermer")');
    await changerBroche(page, '9');
    page.reponse = 'dismiss';
    await partager(page, '#pfPublier');
    await page.waitForTimeout(300);
    assert.equal(await page.isVisible('#pfDlgPublier'), false);
    assert.equal((await projets(page))[0].donnees.blocs.blocks.blocks[0].next.block.fields.PIN, '13');
    page.reponse = 'accept';
    await partager(page, '#pfPublier');
    await page.waitForSelector('#pfDlgPublier[open]');
    assert.equal((await projets(page))[0].donnees.blocs.blocks.blocks[0].next.block.fields.PIN, '9');
  } finally { await ctx.close(); }
});

test('erreurs : déconnexion, plateforme injoignable, conflit ; le programme reste à l’écran', async () => {
  const { ctx, page } = await exerciceEnregistre();
  try {
    await changerBroche(page, '9');
    await page.evaluate(() => localStorage.setItem('__panne', 'connexion'));
    await enregistrer(page);
    await message(page, /plus connecté/);
    assert.equal(await page.getAttribute('#pfMessage a', 'href'), adresse + '/connexion.php');
    assert.equal(await page.getAttribute('#pfMessage a', 'target'), '_blank');
    await page.evaluate(() => localStorage.setItem('__panne', 'reseau'));
    await enregistrer(page);
    await message(page, /injoignable/);
    await page.click('#pfListeBouton');
    await page.waitForTimeout(200);
    assert.equal(await page.isVisible('#pfDlgListe'), false);
    assert.equal(await broche(page), '9');
    await page.evaluate(() => localStorage.removeItem('__panne'));

    // Un autre onglet a enregistré entre-temps
    const bouger = () => page.evaluate(() => { const bd = JSON.parse(localStorage.getItem('__BD')); Object.values(bd.projets)[0].modifie = '2027-01-01T00:00:00.000Z'; localStorage.setItem('__BD', JSON.stringify(bd)); });
    await bouger();
    page.reponse = 'dismiss';
    await enregistrer(page);
    await message(page, /Enregistrement annulé/);
    assert.equal((await projets(page))[0].modifie, '2027-01-01T00:00:00.000Z');
    page.reponse = 'accept';
    await enregistrer(page);
    await message(page, /Enregistré sur ton espace/);
    assert.equal((await projets(page))[0].donnees.blocs.blocks.blocks[0].next.block.fields.PIN, '9');
    assert.ok(page.questions.some((q) => /modifié ailleurs/.test(q)));
    assert.deepEqual(page.erreurs, []);
  } finally { await ctx.close(); }
});

test('longs programmes : gardés en entier ; si la plateforme les refuse, le message l’explique', async () => {
  const { ctx, page } = await editeur();
  try {
    await poser(page, pile(60));
    await enregistrer(page, { titre: 'Long' });
    await message(page, /Enregistré sur ton espace/);
    const autre = await nouvellePage(ctx, page.url());
    await message(autre, /Ouvert depuis ton espace/);
    assert.equal(await autre.evaluate(() => window.iaArduino.ws.getAllBlocks(false).length), 61);
    await autre.evaluate(() => localStorage.setItem('__panne', 'profond'));
    await enregistrer(autre);
    await message(autre, /piles de blocs sont trop longues/);
  } finally { await ctx.close(); }
});

test('export HTML : page autonome avec l’exercice, qui s’ouvre en fichier ; la plateforme est prévenue', async () => {
  const { ctx, page } = await editeur();
  try {
    await poser(page, pile(1, '8'));
    const consigne = 'Piège </script><b>gras</b> $& $1';
    await partager(page, '#pfExporter');   // pas encore enregistré : on demande d'abord le titre
    await page.fill('#pfTitre', 'Ma copie été');
    await page.fill('#pfConsigne', consigne);
    await page.fill('#pfModele', 'https://tm.exemple/models/abc/');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#pfForm button[type=submit]')]);
    assert.equal(dl.suggestedFilename(), 'ma-copie-ete.html');
    await message(page, /Copie HTML téléchargée/);
    const [p] = await projets(page);
    assert.deepEqual((await base(page)).exports, [{ id: p.id, type: 'html', modifie: p.modifie, outilVersion: MANIFESTE.version }]);

    const fichier = join(dossier, 'copie.html');
    writeFileSync(fichier, readFileSync(await dl.path()));
    assert.ok(!readFileSync(fichier, 'utf8').includes('<script src="/sginfo-adapter.js">'));
    const { ctx: eleveCtx, page: eleve } = await ouvrir(pathToFileURL(fichier).href);
    try {
      await eleve.waitForFunction(() => window.iaArduino.state.model);
      assert.equal(await eleve.innerText('#exTitreAff'), 'Ma copie été');
      assert.equal(await eleve.innerText('#exConsigneAff'), consigne);
      assert.equal(await broche(eleve), '8');
      assert.equal(await eleve.isVisible('#btnRecommencer'), true);
      assert.equal(await eleve.isVisible('#btnExporterExercice'), false);
      await changerBroche(eleve, '4');
      await eleve.waitForTimeout(700);
      await eleve.reload(); await eleve.waitForFunction(() => window.iaArduino.state.model);
      assert.equal(await broche(eleve), '4', 'la progression de l’élève est gardée');
      assert.deepEqual(eleve.erreurs, []);
    } finally { await eleveCtx.close(); }
    assert.deepEqual(page.erreurs, []);
  } finally { await ctx.close(); }
});

test('page élève du lecteur : identifiant de la plateforme (32 caractères hexadécimaux)', async () => {
  const id = '0123456789abcdef0123456789abcdef';
  const donnees = (broches, modifie) => ({ format: 'bloc-lab-exercice', version: 1, titre: 'Publié', consigne: 'Consigne', modele: null, classes: [], blocs: pile(1, broches), modifie });
  publies[id] = donnees('6', '2026-12-04T10:00:00.000Z');
  const { ctx, page } = await ouvrir(adresseSans + '/blocs/?exercice=' + id);
  try {
    await page.waitForFunction(() => window.iaArduino.ws.getAllBlocks(false).length === 2);
    assert.equal(await page.innerText('#exTitreAff'), 'Publié');
    assert.equal(await broche(page), '6');
    await changerBroche(page, '9');
    await page.waitForTimeout(700);
    publies[id] = donnees('3', '2026-12-05T10:00:00.000Z');
    await page.reload(); await page.waitForFunction(() => window.iaArduino.ws.getAllBlocks(false).length === 2);
    assert.equal(await broche(page), '3', 'exercice modifié : le nouveau départ est chargé');
    assert.deepEqual(page.erreurs, []);
  } finally { await ctx.close(); }
});

test("mode « Arduino seul » : enregistré avec l'exercice, rétabli à l'ouverture et chez l'élève", async () => {
  const { ctx, page } = await editeur();
  try {
    await page.selectOption('#choixMode', 'arduino');
    await poser(page, pile(1));
    await page.click('#pfEnregistrer');
    assert.equal(await page.isVisible('#pfModele'), false);
    await page.fill('#pfTitre', 'Sans IA');
    await page.click('#pfForm button[type=submit]');
    await message(page, /Enregistré sur ton espace/);
    const p = (await projets(page))[0];
    assert.equal(p.donnees.mode, 'arduino');
    assert.equal(p.donnees.modele, null);
    publies[p.id] = Object.assign({ id: p.id }, p.donnees);
    await page.evaluate(() => localStorage.setItem('ia-arduino-mode', 'ia'));
    const autre = await nouvellePage(ctx, adresse + '/outils/blocs/plateforme.html?exercice=' + p.id);
    await autre.waitForFunction(() => window.iaArduino.sansIa());
    assert.equal(await autre.isVisible('#carteCamera'), false);
    const eleve = await nouvellePage(ctx, adresse + '/blocs/?exercice=' + p.id);
    await eleve.waitForFunction(() => window.iaArduino.sansIa() && window.iaArduino.ws.getAllBlocks(false).length > 0);
    assert.deepEqual(page.erreurs.concat(autre.erreurs, eleve.erreurs), []);
  } finally { await ctx.close(); }
});

test("renommer : seul le nom est enregistré, même exercice, et l'élève garde son avancement", async () => {
  const { ctx, page, id } = await exerciceEnregistre('Ancien nom');
  try {
    const [avant] = await projets(page);
    publies[id] = avant.donnees;
    const { ctx: eleveCtx, page: eleve } = await ouvrir(adresseSans + '/blocs/?exercice=' + id);
    try {
      await eleve.waitForFunction(() => window.iaArduino.ws.getAllBlocks(false).length === 2);
      await changerBroche(eleve, '4');
      await eleve.waitForTimeout(700);
      await changerBroche(page, '9');   // travail en cours chez le prof, non enregistré
      await renommer(page, 'Nouveau nom');
      await message(page, /Nom enregistré : « Nouveau nom »/);
      const liste = await projets(page);
      assert.equal(liste.length, 1);
      assert.deepEqual([liste[0].id, liste[0].titre, liste[0].donnees.titre, liste[0].donnees.modifie], [id, 'Nouveau nom', 'Nouveau nom', avant.donnees.modifie]);
      assert.deepEqual(liste[0].donnees.blocs, avant.donnees.blocs, 'les blocs à l’écran ne sont pas partis');
      await etat(page, /Modifications non enregistrées/);
      publies[id] = liste[0].donnees;
      await eleve.reload(); await eleve.waitForFunction(() => window.iaArduino.ws.getAllBlocks(false).length === 2);
      assert.equal(await eleve.inputValue('#nomProjet'), 'Nouveau nom');
      assert.equal(await broche(eleve), '4', 'avancement gardé');
    } finally { await eleveCtx.close(); }
    await enregistrer(page);
    await etat(page, /✓ Enregistré/);
    assert.equal(page.questions.length, 0, 'pas de faux conflit après un renommage');
    assert.notEqual((await projets(page))[0].donnees.modifie, avant.donnees.modifie);
    assert.deepEqual(page.erreurs, []);
  } finally { await ctx.close(); }
});

test('renommer : échec signalé puis nouvel essai ; jamais enregistré = rien n’est envoyé', async () => {
  const { ctx, page } = await editeur();
  try {
    await renommer(page, 'Brouillon');
    await etat(page, /Pas encore enregistré/);
    assert.equal((await projets(page)).length, 0);
    await page.click('#pfEnregistrer');
    assert.equal(await page.inputValue('#pfTitre'), 'Brouillon');
    await page.click('#pfForm button[type=submit]');
    await etat(page, /✓ Enregistré/);
    await page.evaluate(() => localStorage.setItem('__panne', 'reseau'));
    await renommer(page, 'Hors ligne');
    await message(page, /injoignable/);
    await etat(page, /Nom non enregistré/);
    await page.evaluate(() => localStorage.removeItem('__panne'));
    await page.focus('#nomProjet');
    await page.press('#nomProjet', 'Enter');
    await etat(page, /✓ Enregistré/);
    assert.deepEqual((await projets(page)).map((p) => p.titre), ['Hors ligne']);
    assert.deepEqual(page.erreurs, []);
  } finally { await ctx.close(); }
});

test('renommer un exercice modifié ailleurs : l’enregistrement complet suivant prévient toujours', async () => {
  const { ctx, page } = await exerciceEnregistre('Partagé');
  try {
    await page.evaluate(() => { const bd = JSON.parse(localStorage.getItem('__BD')); Object.values(bd.projets)[0].modifie = '2027-01-01T00:00:00.000Z'; localStorage.setItem('__BD', JSON.stringify(bd)); });
    await renommer(page, 'Renommé');
    await message(page, /Nom enregistré/);
    page.reponse = 'dismiss';
    await enregistrer(page);
    await message(page, /Enregistrement annulé/);
    assert.ok(page.questions.some((q) => /modifié ailleurs/.test(q)));
  } finally { await ctx.close(); }
});

test('enregistrer sans changer le programme (consigne corrigée) : la date des élèves reste', async () => {
  const { ctx, page } = await exerciceEnregistre();
  try {
    const date = (await projets(page))[0].donnees.modifie;
    const autre = await nouvellePage(ctx, page.url());
    await message(autre, /Ouvert depuis ton espace/);
    await enregistrer(autre, { consigne: 'Consigne corrigée.' });
    await message(autre, /Enregistré sur ton espace/);
    const [p] = await projets(autre);
    assert.deepEqual([p.donnees.consigne, p.donnees.modifie], ['Consigne corrigée.', date]);
  } finally { await ctx.close(); }
});
