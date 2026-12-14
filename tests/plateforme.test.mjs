import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync, statSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { accueil } from './helpers.mjs';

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
    liste: (outil) => appel(() => { const bd = lire(); return Object.values(bd.projets).filter((p) => p.outil === outil).map((p) => ({ id: p.id, outil: p.outil, titre: p.titre, modifie: p.modifie,
      exports: { html: bd.exports.some((e) => e.id === p.id) ? { le: '2026-12-05 09:30:00', en_retard: false } : null, scorm: null } })); }),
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
    if (u.pathname === '/mes-travaux.php') return envoyer('<!DOCTYPE html><title>Mes travaux</title><p>Mes travaux</p>', 'text/html; charset=utf-8');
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
  await accueil(page);
  return page;
}
async function ouvrir(url) {
  const ctx = await navigateur.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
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

async function chargerLien(page, lien) {
  await page.fill('#modelUrl', lien);
  await page.click('#btnChargerUrl');
  await page.waitForFunction(() => window.iaArduino.state.model && window.iaArduino.state.modeleUrl);
}
// « Enregistrer » ne demande rien : le nom, la consigne et le modèle sont déjà à l'écran.
async function enregistrer(page, { titre, consigne, modele } = {}) {
  if (titre !== undefined) await renommer(page, titre);
  if (consigne !== undefined) await page.fill('#consigne', consigne);
  if (modele !== undefined) await chargerLien(page, modele);
  await page.click('#sgb-enregistrer');
}
const etat = (page, motif) => page.waitForFunction((m) => new RegExp(m).test(document.getElementById('sgb-etat').textContent), motif.source, { timeout: 5000 });
async function renommer(page, titre) {
  await page.fill('#sgb-nom', titre);
  await page.press('#sgb-nom', 'Enter');
}
async function menu(page, entree) {
  await page.click('#sgb-plus');
  await page.click(entree);
}
const etat0 = (page, motif) => page.waitForFunction((m) => new RegExp(m).test(document.getElementById('etatNom').textContent), motif.source, { timeout: 5000 });
const choisir = (page, choix) => page.click('dialog.sgb-dlg[open] [data-choix="' + choix + '"]');
const ouvrirFichier = (page, ex, nom = 'ex.json') => page.setInputFiles('#fichierProgramme', { name: nom, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(ex)) });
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
  for (const f of ['dist/ia-arduino.html', 'dist/arduino.html', 'site/index.html']) assert.ok(!lire(f).toString().includes('SGBarre'), f + ' ne contient pas la barre');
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
        ajouts: document.querySelectorAll('[id^=pf], [id^=sgb], .sgb').length,
        boutons: [...document.querySelectorAll('header button, .barre-outils button')].filter((b) => b.offsetParent).map((b) => b.textContent.trim()),
        cle: window.iaArduino.state.cleSauvegarde
      }));
      assert.deepEqual(vu, { sgi: 'undefined', classe: false, ajouts: 0, cle: 'ia-arduino-programme',
        boutons: ['⬇ Télécharger le projet', 'Ouvrir…', '⋯', '▶ Démarrer', '■ Arrêter', '★ Critères', '◀', '⛶'] }, url);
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

test('éditeur : la barre commune remplace l’en-tête, sans doublon', async () => {
  const { ctx, page } = await editeur();
  try {
    await etat(page, /Pas encore enregistré/);
    assert.equal(await page.locator('header.sgb').count(), 1);
    assert.equal(await page.isVisible('body > header:not(.sgb)'), false);
    assert.deepEqual(await page.locator('header.sgb > *:visible').allInnerTexts().then((t) => t.map((x) => x.trim()).filter(Boolean)),
      ['← Mes travaux', 'BlockLab', 'Pas encore enregistré', 'Enregistrer', 'Partager', '⋯']);
    assert.deepEqual(await page.locator('.barre-outils button:visible').allInnerTexts(), ['▶ Démarrer', '■ Arrêter', '★ Critères', '◀', '⛶']);
    await page.click('#sgb-plus');
    assert.deepEqual((await page.locator('#sgb-menu').innerText()).split('\n').map((x) => x.trim()).filter(Boolean),
      ['Nouveau projet', 'Dupliquer', 'Ouvrir un fichier…', 'Télécharger une copie (.json)']);
    await page.keyboard.press('Escape');
    // Les règles générales des boutons de la page n'effacent pas le texte clair de la barre au survol.
    await page.hover('#sgb-partager');
    assert.equal(await page.locator('#sgb-partager').evaluate((b) => getComputedStyle(b).backgroundColor), 'rgb(42, 70, 111)');
    await page.click('#sgb-partager');
    assert.equal(await page.isDisabled('#sgb-p-scorm'), true);
    assert.match(await page.innerText('dialog.sgb-dlg'), /Pas encore disponible/);
    assert.equal(await page.isVisible('#sgb-p-avant'), true);
    assert.equal(await page.isVisible('#sgb-p-iframe'), false);
    assert.deepEqual(page.erreurs, []);
  } finally { await ctx.close(); }
});

test('barre indisponible : l’outil reste celui du mode autonome, avec un message', async () => {
  const ctx = await navigateur.newContext({ acceptDownloads: true });
  try {
    await ctx.addInitScript(() => { window.SGINFO = {}; });
    const page = await nouvellePage(ctx, adresseSans + '/outils/blocs/plateforme.html');
    assert.equal(await page.locator('.sgb').count(), 0);
    assert.equal(await page.isVisible('#btnEnregistrer'), true);
    assert.match(await page.innerText('#journal').catch(() => page.textContent('#journal')), /barre de la plateforme/);
    await etat0(page, /Brouillon gardé/);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btnEnregistrer')]);
    assert.match(dl.suggestedFilename(), /\.json$/);
    assert.deepEqual(page.erreurs, []);
  } finally { await ctx.close(); }
});

test('enregistrer : format attendu, « modifie » renouvelé à chaque fois', async () => {
  const { ctx, page } = await editeur();
  try {
    await poser(page, pile(1));
    await enregistrer(page, { titre: 'Allumer la LED', consigne: 'Allume la LED 13.', modele: 'https://tm.exemple/models/abc' });
    await message(page, /Enregistré sur ton espace/);
    assert.equal(await page.locator('dialog[open]').count(), 0, 'aucune fenêtre');
    await etat(page, /✓ Enregistré/);
    await page.fill('#consigne', 'Autre');
    await etat(page, /Modifications non enregistrées/);
    await page.fill('#consigne', 'Allume la LED 13.');
    await etat(page, /✓ Enregistré/);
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
    await poser(page, pile(1));
    await enregistrer(page, { titre: 'T', modele: 'http://tm.exemple/abc/' });
    await message(page, /doit commencer par https/);
    assert.equal((await projets(page)).length, 0);
    await page.click('#btnRetirerModele');
    await page.evaluate(() => { window.iaArduino.state.modeleFichiers = true; });
    await enregistrer(page);
    await message(page, /Enregistré sur ton espace.*depuis des fichiers n'est pas enregistré/);
    assert.equal((await projets(page))[0].donnees.modele, null);
    // Un fichier d'exercice avec un modèle rangé dans un dossier
    const ex = { format: 'bloc-lab-exercice', version: 1, id: 'demo', titre: 'Avec dossier', consigne: '', modele: { dossier: true }, classes: [], blocs: pile(1), modifie: 'x' };
    await page.setInputFiles('#fichierProgramme', { name: 'demo.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(ex)) });
    await message(page, /rangé dans un dossier/);
    await enregistrer(page);
    await message(page, /Enregistré sur ton espace : « Avec dossier ».*rangé dans un dossier/);
    assert.equal((await projets(page)).find((p) => p.titre === 'Avec dossier').donnees.modele, null);
    assert.deepEqual(page.erreurs, []);
  } finally { await ctx.close(); }
});

test('« Ouvrir un fichier » crée un nouvel exercice sans écraser celui qui était ouvert', async () => {
  const { ctx, page } = await exerciceEnregistre('Premier');
  try {
    const ex = { format: 'bloc-lab-exercice', version: 1, id: 'ancien', titre: 'Venu d’un fichier', consigne: 'c', modele: null, classes: [], blocs: pile(1, '5'), modifie: 'x' };
    await ouvrirFichier(page, ex);
    await message(page, /depuis un fichier/);
    await etat(page, /Pas encore enregistré/);
    assert.doesNotMatch(page.url(), /exercice=/);
    await enregistrer(page);
    await message(page, /Enregistré sur ton espace : « Venu/);
    const liste = await projets(page);
    assert.deepEqual(liste.map((p) => p.titre).sort(), ['Premier', 'Venu d’un fichier']);
    assert.deepEqual(page.erreurs, []);
  } finally { await ctx.close(); }
});

test('?exercice=<id> depuis « Mes travaux », puis « Dupliquer » et « Nouveau »', async () => {
  const { ctx, page, id } = await exerciceEnregistre('Mon exercice');
  try {
    // Un brouillon sans rapport ne doit pas être écrasé par l'ouverture d'un exercice.
    await page.evaluate(() => localStorage.setItem('ia-arduino-programme', 'brouillon'));
    const autre = await nouvellePage(ctx, adresse + '/outils/blocs/plateforme.html?exercice=' + id);
    await message(autre, /Ouvert depuis ton espace/);
    assert.equal(await broche(autre), '13');
    assert.equal(await autre.inputValue('#sgb-nom'), 'Mon exercice');
    await etat(autre, /✓ Enregistré/);
    assert.equal(await autre.evaluate(() => document.body.classList.contains('mode-exercice')), false, "c'est l'éditeur, pas la page élève");
    await autre.waitForTimeout(1500);
    await etat(autre, /✓ Enregistré/);
    assert.equal(await autre.evaluate(() => localStorage.getItem('ia-arduino-programme')), 'brouillon');

    await changerBroche(autre, '9');
    await etat(autre, /Modifications non enregistrées/);
    await menu(autre, '#sgb-dupliquer');
    await message(autre, /Copie créée : « Copie de Mon exercice »/);
    const liste = await projets(autre);
    const copie = liste.find((p) => p.id !== id), original = liste.find((p) => p.id === id);
    assert.deepEqual([copie.titre, copie.donnees.titre, copie.donnees.blocs.blocks.blocks[0].next.block.fields.PIN], ['Copie de Mon exercice', 'Copie de Mon exercice', '9']);
    assert.equal(original.donnees.blocs.blocks.blocks[0].next.block.fields.PIN, '13', "l'original garde sa version");
    assert.match(autre.url(), new RegExp('exercice=' + copie.id));
    await etat(autre, /✓ Enregistré/);

    await menu(autre, '#sgb-nouveau');
    await accueil(autre);
    await etat(autre, /Pas encore enregistré/);
    assert.doesNotMatch(autre.url(), /exercice=/);
    assert.equal(await autre.evaluate(() => window.iaArduino.ws.getAllBlocks(false).length), 0);
    // Après « Nouveau » (sans rechargement), fermer avec du travail non enregistré alerte toujours.
    await poser(autre, pile(1));
    const alerte = await autre.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
    assert.equal(alerte, true);
    assert.equal((await projets(autre)).length, 2);
    assert.deepEqual(autre.erreurs, []);
  } finally { await ctx.close(); }
});

test('quitter : « ← Mes travaux » propose les trois choix ; rien à perdre = aucune question', async () => {
  const { ctx, page } = await exerciceEnregistre();
  try {
    await changerBroche(page, '9');
    await page.click('#sgb-retour');
    await choisir(page, 'annuler');
    assert.equal(await broche(page), '9');
    await page.click('#sgb-retour');
    await choisir(page, 'enregistrer');
    await page.waitForURL(/mes-travaux\.php/);
    assert.equal((await projets(page))[0].donnees.blocs.blocks.blocks[0].next.block.fields.PIN, '9');
    const vide = await nouvellePage(ctx, adresse + '/outils/blocs/plateforme.html?exercice=' + (await projets(page))[0].id);
    await message(vide, /Ouvert depuis ton espace/);
    await vide.click('#sgb-retour');
    await vide.waitForURL(/mes-travaux\.php/);
  } finally { await ctx.close(); }
});

test('clavier : dans la barre, les touches n’atteignent pas les blocs', async () => {
  const { ctx, page } = await editeur();
  try {
    await poser(page, pile(1));
    await page.evaluate(() => window.iaArduino.ws.getTopBlocks(false)[0].select());
    await page.focus('#sgb-partager');
    await page.keyboard.press('Delete');
    await page.keyboard.press('Control+z');
    assert.equal(await page.evaluate(() => window.iaArduino.ws.getAllBlocks(false).length), 2);
    await page.keyboard.press('Enter');
    await page.waitForSelector('dialog.sgb-dlg[open]');
    await page.keyboard.press('Escape');
    await page.waitForSelector('dialog.sgb-dlg', { state: 'detached' });
    assert.equal(await page.evaluate(() => document.activeElement.id), 'sgb-partager');
    assert.deepEqual(page.erreurs, []);
  } finally { await ctx.close(); }
});

test('« Ouvrir un fichier » et « Télécharger une copie » passent par le menu ⋯', async () => {
  const { ctx, page } = await exerciceEnregistre('Copie locale');
  try {
    const [dl] = await Promise.all([page.waitForEvent('download'), menu(page, '#sgb-telecharger')]);
    assert.equal(dl.suggestedFilename(), 'copie-locale.json');
    const fichier = JSON.parse(readFileSync(await dl.path(), 'utf8'));
    assert.equal(fichier.modifie, (await projets(page))[0].donnees.modifie, 'même date que l’exercice enregistré');
    const [choix] = await Promise.all([page.waitForEvent('filechooser'), menu(page, '#sgb-ouvrir')]);
    await choix.setFiles({ name: 'copie.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(fichier)) });
    await message(page, /depuis un fichier/);
    await etat(page, /Pas encore enregistré/);
    assert.deepEqual(page.erreurs, []);
  } finally { await ctx.close(); }
});

test('Partager : lien et iframe avec carte et webcam autorisées ; la version enregistrée n’est pas touchée', async () => {
  const { ctx, page, id } = await exerciceEnregistre('Titre "avec" <chevrons>');
  try {
    await changerBroche(page, '9');
    await page.click('#sgb-partager');
    assert.match(await page.innerText('dialog.sgb-dlg'), /modifications ne sont pas enregistrées/);
    await page.waitForSelector('#sgb-p-lien:not([disabled])');
    await page.click('#sgb-p-lien');
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), adresse + '/blocs/?exercice=' + id);
    await page.click('#sgb-p-iframe');
    const iframe = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(iframe, /allow="serial; camera; fullscreen"/);
    assert.match(iframe, /title="Titre &quot;avec&quot; &lt;chevrons&gt;"/);
    assert.equal(await page.isVisible('dialog.sgb-dlg'), true, 'la fenêtre reste ouverte');
    assert.equal((await projets(page))[0].donnees.blocs.blocks.blocks[0].next.block.fields.PIN, '13');
    assert.deepEqual(page.erreurs, []);
  } finally { await ctx.close(); }
});

test('erreurs : déconnexion, plateforme injoignable, conflit ; le programme reste à l’écran', async () => {
  const { ctx, page } = await exerciceEnregistre();
  try {
    await changerBroche(page, '9');
    await page.evaluate(() => localStorage.setItem('__panne', 'connexion'));
    await enregistrer(page);
    await etat(page, /Déconnecté/);
    await message(page, /plus connecté/);
    assert.equal(await page.getAttribute('#sgb-connexion', 'href'), adresse + '/connexion.php');
    assert.equal(await page.getAttribute('#sgb-connexion', 'target'), '_blank');
    await page.evaluate(() => localStorage.setItem('__panne', 'reseau'));
    await enregistrer(page);
    await message(page, /injoignable/);
    assert.equal(await broche(page), '9');
    await page.evaluate(() => localStorage.removeItem('__panne'));

    // Un autre onglet a enregistré entre-temps
    await page.evaluate(() => { const bd = JSON.parse(localStorage.getItem('__BD')); Object.values(bd.projets)[0].modifie = '2027-01-01T00:00:00.000Z'; localStorage.setItem('__BD', JSON.stringify(bd)); });
    await enregistrer(page);
    await choisir(page, 'annuler');
    await message(page, /Rien n'a été enregistré/);
    assert.equal((await projets(page))[0].modifie, '2027-01-01T00:00:00.000Z');
    await enregistrer(page);
    await choisir(page, 'ecraser');
    await message(page, /Enregistré sur ton espace/);
    assert.equal((await projets(page))[0].donnees.blocs.blocks.blocks[0].next.block.fields.PIN, '9');
    assert.deepEqual(page.erreurs, []);
  } finally { await ctx.close(); }
});

test('trop gros (600 Ko) : refusé avant l’envoi, avec un message', async () => {
  const { ctx, page } = await editeur();
  try {
    await poser(page, pile(1));
    await page.evaluate(() => { window.iaArduino.state.consigne = 'x'.repeat(700000); });
    await enregistrer(page);
    await message(page, /trop gros/);
    assert.equal((await projets(page)).length, 0);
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
    await autre.waitForTimeout(1000);   // la référence de l'exercice ouvert est reprise 0,9 s après (changement sans geste du prof)
    await changerBroche(autre, '9');
    await autre.evaluate(() => localStorage.setItem('__panne', 'profond'));
    await enregistrer(autre);
    await message(autre, /piles de blocs sont trop longues/);
  } finally { await ctx.close(); }
});

test('export HTML : ce qui est à l’écran, sans enregistrer ; page autonome qui s’ouvre en fichier', async () => {
  const { ctx, page } = await editeur();
  try {
    await poser(page, pile(1, '8'));
    const consigne = 'Piège </script><b>gras</b> $& $1';
    await renommer(page, 'Ma copie été');
    await page.fill('#consigne', consigne);
    await chargerLien(page, 'https://tm.exemple/models/abc/');
    await page.click('#sgb-partager');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#sgb-p-html')]);
    assert.equal(dl.suggestedFilename(), 'ma-copie-ete.html');
    await message(page, /Copie HTML téléchargée/);
    assert.equal((await projets(page)).length, 0, 'rien n’est enregistré');
    assert.equal((await base(page)).exports.length, 0, 'jamais enregistré : rien à noter');

    const fichier = join(dossier, 'copie.html');
    writeFileSync(fichier, readFileSync(await dl.path()));
    const contenu = readFileSync(fichier, 'utf8');
    assert.ok(!contenu.includes('<script src="/sginfo-adapter.js">'));
    const date = JSON.parse(/id="exerciceIntegre" data-id="[^"]+">(.*?)<\/script>/.exec(contenu)[1]).modifie;
    const { ctx: eleveCtx, page: eleve } = await ouvrir(pathToFileURL(fichier).href);
    try {
      await eleve.waitForFunction(() => window.iaArduino.state.model);
      assert.equal(await eleve.innerText('#exTitreAff'), 'Ma copie été');
      assert.equal(await eleve.innerText('#exConsigneAff'), consigne);
      assert.equal(await broche(eleve), '8');
      assert.equal(await eleve.locator('.sgb').count(), 0);
      assert.equal(await eleve.isVisible('#btnRecommencer'), true);
      await changerBroche(eleve, '4');
      await eleve.waitForTimeout(700);
      await eleve.reload(); await eleve.waitForFunction(() => window.iaArduino.state.model);
      assert.equal(await broche(eleve), '4', 'la progression de l’élève est gardée');
      assert.deepEqual(eleve.erreurs, []);
    } finally { await eleveCtx.close(); }

    // Enregistré ensuite sans changer le programme : même date que la copie ; l'export suivant est noté.
    await page.click('#sgb-p-fermer');
    await enregistrer(page);
    await etat(page, /✓ Enregistré/);
    const [p] = await projets(page);
    assert.equal(p.donnees.modifie, date);
    await page.click('#sgb-partager');
    await Promise.all([page.waitForEvent('download'), page.click('#sgb-p-html')]);
    await page.waitForFunction(() => /Dernier export le/.test(document.querySelector('dialog.sgb-dlg').textContent));
    assert.deepEqual((await base(page)).exports, [{ id: p.id, type: 'html', modifie: p.modifie, outilVersion: MANIFESTE.version }]);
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
    assert.equal(await page.isVisible('#modeleEleves'), false);
    await enregistrer(page, { titre: 'Sans IA' });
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
      await message(page, /Nom enregistré\. Le lien élèves ne change pas/);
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

test('renommer : échec signalé puis enregistré avec le reste ; jamais enregistré = rien n’est envoyé', async () => {
  const { ctx, page } = await editeur();
  try {
    await renommer(page, 'Brouillon');
    await etat(page, /Pas encore enregistré/);
    assert.equal((await projets(page)).length, 0);
    await enregistrer(page);
    await etat(page, /✓ Enregistré/);
    await page.evaluate(() => localStorage.setItem('__panne', 'reseau'));
    await renommer(page, 'Hors ligne');
    await message(page, /injoignable/);
    await etat(page, /Modifications non enregistrées/);
    await page.evaluate(() => localStorage.removeItem('__panne'));
    await enregistrer(page);
    await etat(page, /✓ Enregistré/);
    assert.deepEqual((await projets(page)).map((p) => p.titre), ['Hors ligne']);
    assert.deepEqual(page.erreurs, []);
  } finally { await ctx.close(); }
});

test('renommer un exercice modifié ailleurs : « Enregistrer » demande quoi garder', async () => {
  const { ctx, page } = await exerciceEnregistre('Partagé');
  try {
    await page.evaluate(() => { const bd = JSON.parse(localStorage.getItem('__BD')); Object.values(bd.projets)[0].modifie = '2027-01-01T00:00:00.000Z'; localStorage.setItem('__BD', JSON.stringify(bd)); });
    await renommer(page, 'Renommé');
    await message(page, /Nom enregistré/);
    await etat(page, /Modifications non enregistrées/);
    await enregistrer(page);
    await choisir(page, 'annuler');
    await message(page, /Rien n'a été enregistré/);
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
