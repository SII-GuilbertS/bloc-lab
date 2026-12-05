import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { PAGE, accueil } from './helpers.mjs';

const HTML = readFileSync(new URL('../dist/ia-arduino.html', import.meta.url));
const blocs = (pin) => ({ blocks: { languageVersion: 0, blocks: [{ type: 'evt_start', x: 20, y: 20,
  next: { block: { type: 'ard_led', fields: { PIN: pin, ETAT: '1' } } } }] } });
const exercice = (extra) => Object.assign({ format: 'bloc-lab-exercice', version: 1, id: 'demo', titre: 'Allumer la LED',
  consigne: 'Allume la LED 13\nquand tu fais un geste.', modele: { url: 'https://tm.exemple/models/abc/' }, classes: ['classe A'],
  blocs: blocs('13'), modifie: '2026-11-20T10:00:00Z' }, extra);

const fichiers = {};   // exercices servis par le faux site
const serveur = http.createServer((req, rep) => {
  const u = new URL(req.url, 'http://x');
  const m = /^\/atelier-blocs\/exercices\/([^/]+)\.json$/.exec(u.pathname);
  if (u.pathname === '/atelier-blocs/' || u.pathname === '/atelier-blocs/index.html') { rep.setHeader('Content-Type', 'text/html; charset=utf-8'); rep.end(HTML); }
  else if (m && fichiers[m[1]]) { rep.setHeader('Content-Type', 'application/json'); rep.end(JSON.stringify(fichiers[m[1]])); }
  else { rep.statusCode = 404; rep.end('introuvable'); }
});
let port, navigateur;
test.before(async () => {
  await new Promise((r) => serveur.listen(0, '127.0.0.1', r));
  port = serveur.address().port;
  navigateur = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    channel: process.env.CHROME_PATH ? undefined : 'chrome',
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'].concat(process.env.NO_SANDBOX ? ['--no-sandbox'] : [])
  });
});
test.after(async () => { await navigateur.close(); serveur.close(); });

async function ouvrir(requete) {
  const ctx = await navigateur.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(String(e)));
  page.on('dialog', (d) => d.accept());
  await ctx.addInitScript(() => {
    window.__tests = { chargerModele: async (u) => { window.__urlModele = u; return { getClassLabels: () => ['classe A', 'classe B'],
      predict: async () => [{ className: 'classe A', probability: 1 }, { className: 'classe B', probability: 0 }] }; } };
  });
  await page.goto('http://127.0.0.1:' + port + '/atelier-blocs/' + requete);
  await page.waitForFunction(() => window.iaArduino);
  await accueil(page);
  return { ctx, page, erreurs };
}
const types = (page) => page.evaluate(() => window.iaArduino.ws.getAllBlocks(false).map((b) => b.type));
const broche = (page) => page.evaluate(() => window.iaArduino.ws.getAllBlocks(false).find((b) => b.type === 'ard_led').getFieldValue('PIN'));
const changerBroche = (page, v) => page.evaluate((x) => window.iaArduino.ws.getAllBlocks(false).find((b) => b.type === 'ard_led').setFieldValue(x, 'PIN'), v);

// Les autres actions du projet sont dans le menu « ⋯ ».
const plus = async (page, bouton) => { await page.click('#btnPlus'); await page.click(bouton); };
const exporterHtml = async (page) => {
  await plus(page, '#btnExporter');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btnExportHtml')]);
  assert.equal(await page.isVisible('#dlgExport'), true, 'la fenêtre reste ouverte');
  await page.click('#btnExportFermer');
  return dl;
};

test("mode élève : consigne, modèle et programme de départ chargés", async () => {
  fichiers.demo = exercice();
  const { ctx, page, erreurs } = await ouvrir('?exercice=demo');
  try {
    await page.waitForFunction(() => window.iaArduino.state.model);
    assert.match(await page.innerText('#exTitreAff'), /Allumer la LED/);
    assert.match(await page.innerText('#exConsigneAff'), /Allume la LED 13\s+quand/);
    assert.equal(await page.evaluate(() => window.__urlModele), 'https://tm.exemple/models/abc/');
    assert.deepEqual((await types(page)).sort(), ['ard_led', 'evt_start']);
    assert.equal(await page.isVisible('#carteModele'), false);
    for (const b of ['#btnEnregistrer', '#btnOuvrir', '#btnPlus', '#carteEleves']) assert.equal(await page.isVisible(b), false, b);
    assert.equal(await page.isVisible('#btnRecommencer'), true);
    assert.equal(await page.evaluate(() => document.title), 'Allumer la LED');
    await page.waitForFunction(() => window.iaArduino.state.analyse, null, { timeout: 5000 });
    assert.deepEqual(erreurs, []);
  } finally { await ctx.close(); }
});

test("mode élève : progression gardée par exercice, « Recommencer » remet le départ", async () => {
  fichiers.demo = exercice();
  fichiers.autre = exercice({ id: 'autre', titre: 'Autre', blocs: blocs('7') });
  const { ctx, page } = await ouvrir('?exercice=demo');
  try {
    await page.waitForFunction(() => window.iaArduino.state.model);
    await changerBroche(page, '9');
    await page.waitForTimeout(700);
    await page.reload(); await page.waitForFunction(() => window.iaArduino.state.model);
    assert.equal(await broche(page), '9', 'la progression est gardée');
    const autre = await ctx.newPage();
    await autre.goto('http://127.0.0.1:' + port + '/atelier-blocs/?exercice=autre');
    await autre.waitForFunction(() => window.iaArduino && window.iaArduino.ws.getAllBlocks(false).length === 2);
    assert.equal(await broche(autre), '7', "l'autre exercice a sa propre sauvegarde");
    await autre.close();
    await page.click('#btnRecommencer');
    assert.equal(await broche(page), '13');
  } finally { await ctx.close(); }
});

test("mode élève : si l'exercice est mis à jour, le départ est rechargé", async () => {
  fichiers.demo = exercice();
  const { ctx, page } = await ouvrir('?exercice=demo');
  try {
    await page.waitForFunction(() => window.iaArduino.state.model);
    await changerBroche(page, '9');
    await page.waitForTimeout(700);
    fichiers.demo = exercice({ modifie: '2026-12-01T10:00:00Z', blocs: blocs('5') });
    await page.reload(); await page.waitForFunction(() => window.iaArduino.state.model);
    assert.equal(await broche(page), '5');
    assert.match(await page.textContent('#journal'), /mis à jour/);
  } finally { await ctx.close(); }
});

test("modèle fourni dans le dossier de l'exercice", async () => {
  fichiers.demo = exercice({ modele: { dossier: true } });
  const { ctx, page } = await ouvrir('?exercice=demo');
  try {
    await page.waitForFunction(() => window.iaArduino.state.model);
    assert.equal(await page.evaluate(() => window.__urlModele), 'http://127.0.0.1:' + port + '/atelier-blocs/exercices/demo/');
  } finally { await ctx.close(); }
});

test("exercice introuvable, nom invalide ou fichier invalide : message clair, pas d'erreur", async () => {
  fichiers.casse = { format: 'autre' };
  for (const [nom, attendu] of [['inconnu', /introuvable/], ['..%2Fsecret', /pas valide/], ['casse', /pas un exercice valide/]]) {
    const { ctx, page, erreurs } = await ouvrir('?exercice=' + nom);
    try {
      await page.waitForFunction(() => document.getElementById('alerte').style.display === 'block');
      assert.match(await page.innerText('#alerte'), attendu, nom);
      assert.deepEqual(erreurs, [], nom);
    } finally { await ctx.close(); }
  }
});

test("ouvert comme simple fichier : explication au lieu d'un échec", async () => {
  const ctx = await navigateur.newContext();
  const page = await ctx.newPage();
  await page.goto(PAGE + '?exercice=demo');
  await page.waitForFunction(() => document.getElementById('alerte').style.display === 'block');
  assert.match(await page.innerText('#alerte'), /depuis un site/);
  await ctx.close();
});

test("enseignant : la copie HTML s'ouvre seule, comme simple fichier, en mode élève", async () => {
  const dossier = mkdtempSync(join(tmpdir(), 'blocklab-'));
  const { ctx, page, erreurs } = await ouvrir('');
  try {
    await page.evaluate(() => { window.iaArduino.ws.clear(); });
    await page.evaluate((b) => window.iaArduino.chargerDonnees({ classes: [], blocs: b }), blocs('13'));
    await page.fill('#nomProjet', 'Le clignotant d’Émilie'); await page.press('#nomProjet', 'Enter');
    await page.click('#carteEleves summary');
    await page.fill('#consigne', 'Fais clignoter </script> la LED.');
    await page.fill('#modelUrl', 'https://tm.exemple/models/xyz');
    await page.click('#btnChargerUrl');
    await page.waitForFunction(() => window.iaArduino.state.model);
    await page.waitForFunction(() => /tm\.exemple\/models\/xyz/.test(document.getElementById('modeleEleves').textContent), null, { timeout: 5000 });

    const un = await exporterHtml(page);
    assert.equal(un.suggestedFilename(), 'le-clignotant-d-emilie.html');
    const chemin = join(dossier, 'copie.html');
    await un.saveAs(chemin);
    const lireEx = (c) => JSON.parse(/<script type="application\/json" id="exerciceIntegre" data-id="[^"]+">(.*?)<\/script>/.exec(readFileSync(c, 'utf8'))[1]);
    const ex = lireEx(chemin);
    assert.match(ex.id, /^p-[a-z0-9]+$/);

    const eleve = await ctx.newPage();
    const pannes = [];
    eleve.on('pageerror', (x) => pannes.push(String(x))); eleve.on('dialog', (d) => d.accept());
    await eleve.goto(pathToFileURL(chemin).href);
    await eleve.waitForFunction(() => window.iaArduino && window.iaArduino.state.model);
    assert.equal(await nom(eleve), 'Le clignotant d’Émilie');
    assert.equal(await eleve.innerText('#exConsigneAff'), 'Fais clignoter </script> la LED.');
    assert.deepEqual((await types(eleve)).sort(), ['ard_led', 'evt_start']);
    assert.equal(await eleve.evaluate(() => window.__urlModele), 'https://tm.exemple/models/xyz/');
    for (const b of ['#btnEnregistrer', '#btnPlus', '#carteEleves']) assert.equal(await eleve.isVisible(b), false, b);
    assert.equal(await eleve.locator('.blocklyToolboxDiv').count(), 1, 'la page copiée ne contient pas deux espaces de blocs');
    await changerBroche(eleve, '9');
    await eleve.waitForTimeout(700);
    await eleve.reload(); await eleve.waitForFunction(() => window.iaArduino && window.iaArduino.state.model);
    assert.equal(await broche(eleve), '9', "l'avancement de l'élève est gardé");

    // Nouvel export sans changer le programme : même identifiant et même date, l'élève garde son avancement.
    const deux = await exporterHtml(page);
    await deux.saveAs(chemin);
    assert.deepEqual([lireEx(chemin).id, lireEx(chemin).modifie], [ex.id, ex.modifie]);
    await eleve.reload(); await eleve.waitForFunction(() => window.iaArduino && window.iaArduino.state.model);
    assert.equal(await broche(eleve), '9');
    await eleve.click('#btnRecommencer');
    assert.equal(await broche(eleve), '13');
    assert.deepEqual(pannes.concat(erreurs), []);
  } finally { await ctx.close(); rmSync(dossier, { recursive: true, force: true }); }
});

const nom = (page) => page.inputValue('#nomProjet');
async function renommer(page, texte, touche = 'Enter') {
  await page.fill('#nomProjet', texte);
  await page.press('#nomProjet', touche);
}
const telecharger = async (page) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btnEnregistrer')]);
  return { fichier: dl.suggestedFilename(), ex: JSON.parse(readFileSync(await dl.path(), 'utf8')) };
};
const ouvrirFichier = (page, name, contenu) => page.setInputFiles('#fichierProgramme', { name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(contenu)) });

test('nom du projet : nom par défaut, modification au clic, gardé après rechargement, « Nouveau »', async () => {
  const { ctx, page, erreurs } = await ouvrir('');
  try {
    const defaut = await nom(page);
    assert.match(defaut, /^Projet du (1er|\d{1,2}) \S+$/);
    assert.equal(await page.evaluate(() => window.iaArduino.nomParDefaut(new Date(2026, 11, 1))), 'Projet du 1er décembre');
    await renommer(page, '  Mon clignotant  ');
    assert.equal(await nom(page), 'Mon clignotant');
    await page.fill('#nomProjet', 'abandonné');
    await page.press('#nomProjet', 'Escape');
    assert.equal(await nom(page), 'Mon clignotant', 'Échap annule');
    await renommer(page, '   ');
    assert.equal(await nom(page), 'Mon clignotant', 'un nom vide est ignoré');
    await page.reload(); await page.waitForFunction(() => window.iaArduino);
    assert.equal(await nom(page), 'Mon clignotant');
    await plus(page, '#btnNouveau');
    await accueil(page);
    assert.equal(await nom(page), defaut);
    assert.equal((await types(page)).length, 0);
    assert.deepEqual(erreurs, []);
  } finally { await ctx.close(); }
});

test('téléchargement : le fichier porte le nom du projet et se rouvre avec ce nom ; la date élève suit le programme', async () => {
  const { ctx, page, erreurs } = await ouvrir('');
  try {
    await page.evaluate(() => { window.iaArduino.ws.clear(); window.iaArduino.insererExemple2(); });
    await renommer(page, 'Éclairage n°2');
    const un = await telecharger(page);
    assert.equal(un.fichier, 'eclairage-n-2.json');
    assert.deepEqual([un.ex.format, un.ex.titre], ['bloc-lab-exercice', 'Éclairage n°2']);
    assert.match(un.ex.id, /^p-[a-z0-9]+$/);
    await plus(page, '#btnNouveau');
    await accueil(page);
    await ouvrirFichier(page, un.fichier, un.ex);
    await page.waitForFunction(() => window.iaArduino.ws.getAllBlocks(false).length > 0);
    assert.equal(await nom(page), 'Éclairage n°2');
    // Renommer et déplacer un bloc : même date. Changer le programme : nouvelle date.
    await renommer(page, 'Autre nom');
    await page.evaluate(() => window.iaArduino.ws.getTopBlocks()[0].moveBy(40, 40));
    const deux = await telecharger(page);
    assert.deepEqual([deux.fichier, deux.ex.modifie], ['autre-nom.json', un.ex.modifie]);
    await changerBroche(page, '9');
    assert.notEqual((await telecharger(page)).ex.modifie, un.ex.modifie);
    // Ancien fichier « programme » (sans nom) : le nom du fichier sert de nom.
    await ouvrirFichier(page, 'mon-robot.json', { version: 1, classes: [], blocs: blocs('4') });
    await page.waitForFunction(() => document.getElementById('nomProjet').value === 'mon-robot');
    assert.deepEqual(erreurs, []);
  } finally { await ctx.close(); }
});

test("mode élève : le nom de l'exercice est affiché, sans pouvoir être modifié", async () => {
  fichiers.demo = exercice();
  const { ctx, page } = await ouvrir('?exercice=demo');
  try {
    await page.waitForFunction(() => window.iaArduino.state.model);
    assert.equal(await nom(page), 'Allumer la LED');
    assert.equal(await page.getAttribute('#nomProjet', 'readonly'), '');
    for (const b of ['#btnPlus', '#btnEnregistrer', '#crayonNom']) assert.equal(await page.isVisible(b), false, b);
  } finally { await ctx.close(); }
});

test("état du projet et consigne : brouillon, téléchargé, modifié ; gardés après rechargement et rouverts depuis le fichier", async () => {
  const { ctx, page, erreurs } = await ouvrir('');
  const etat = () => page.innerText('#etatNom');
  const attendre = (motif) => page.waitForFunction((m) => new RegExp(m).test(document.getElementById('etatNom').textContent), motif, { timeout: 5000 });
  try {
    assert.equal(await etat(), 'Brouillon gardé dans ce navigateur');
    await page.click('#carteEleves summary');
    await page.fill('#consigne', 'Allume la LED.');
    const un = await telecharger(page);
    assert.equal(un.ex.consigne, 'Allume la LED.');
    await attendre('^✓ Téléchargé$');
    await page.fill('#consigne', 'Autre consigne.');
    await attendre('Modifié depuis');
    await page.reload(); await page.waitForFunction(() => window.iaArduino);
    assert.equal(await page.inputValue('#consigne'), 'Autre consigne.');
    await attendre('Modifié depuis');
    await plus(page, '#btnNouveau');
    await accueil(page);
    assert.equal(await page.inputValue('#consigne'), '');
    assert.equal(await etat(), 'Brouillon gardé dans ce navigateur');
    await ouvrirFichier(page, un.fichier, un.ex);
    await page.waitForFunction(() => document.getElementById('consigne').value === 'Allume la LED.');
    await attendre('^✓ Téléchargé$');
    await plus(page, '#btnExporter');
    assert.equal(await page.isEnabled('#dlgExport button:has-text("SCORM")'), false);
    assert.deepEqual(erreurs, []);
  } finally { await ctx.close(); }
});
