import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { journal, charger, accueil } from './helpers.mjs';

// Mode « Arduino seul » : page légère dist/arduino.html et choix « Mode » de la page complète.
// Sans carte réelle : les commandes sont lues dans le journal (simulation).
const lire = (f) => readFileSync(new URL('../' + f, import.meta.url));
const COMPLETE = lire('dist/ia-arduino.html');
const LEGERE = lire('dist/arduino.html');

const led = { type: 'evt_start', x: 20, y: 20, next: { block: { type: 'ard_led', fields: { PIN: '13', ETAT: '1' } } } };
const avecIa = { type: 'evt_start', x: 20, y: 20, next: { block: { type: 'ctrl_si', inputs: {
  COND: { block: { type: 'ia_reconnait', fields: { CLASSE: 'chat', SEUIL: 80 } } },
  DO: { block: { type: 'ard_led', fields: { PIN: '13', ETAT: '1' } } } } } } };
const exercice = (plus) => Object.assign({ format: 'bloc-lab-exercice', version: 1, titre: 'Allumer', consigne: 'Allume la LED.',
  modele: null, classes: [], blocs: { blocks: { languageVersion: 0, blocks: [led] } }, modifie: 'a' }, plus);
const exercices = {
  seul: exercice({ mode: 'arduino' }),
  ancien: exercice({}),
  ia: exercice({ modele: { url: 'https://exemple.invalid/m/' }, classes: ['chat'], blocs: { blocks: { languageVersion: 0, blocks: [avecIa] } } })
};

let serveur, adresse, navigateur;
test.before(async () => {
  serveur = http.createServer((req, rep) => {
    const chemin = new URL(req.url, 'http://x').pathname;
    const m = /^\/exercices\/([a-z]+)\.json$/.exec(chemin);
    const corps = chemin === '/' ? COMPLETE : chemin === '/arduino.html' ? LEGERE : m && exercices[m[1]] ? JSON.stringify(exercices[m[1]]) : null;
    rep.writeHead(corps ? 200 : 404, { 'Content-Type': m ? 'application/json' : 'text/html; charset=utf-8' });
    rep.end(corps || 'introuvable');
  });
  await new Promise((r) => serveur.listen(0, '127.0.0.1', r));
  adresse = 'http://127.0.0.1:' + serveur.address().port;
  navigateur = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    channel: process.env.CHROME_PATH ? undefined : 'chrome',
    args: process.env.NO_SANDBOX ? ['--no-sandbox'] : []
  });
});
test.after(async () => { await navigateur.close(); serveur.close(); });

async function ouvrir(chemin, neuve = false) {
  const ctx = await navigateur.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(String(e)));
  await page.goto(adresse + chemin);
  await page.waitForFunction(() => window.iaArduino);
  if (!neuve) await accueil(page);
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
  return { ctx, page, erreurs };
}
const categories = (page) => page.$$eval('.blocklyToolboxCategory, .blocklyTreeRow', (l) => l.map((e) => e.textContent.trim()).filter(Boolean));
const visibles = async (page, ids) => Promise.all(ids.map((id) => page.isVisible(id)));
const ZONES_IA = ['#carteModele', '#carteCamera', '#puceModele'];

// « Télécharger le projet » : le fichier produit.
async function exporter(page) {
  await page.evaluate(() => { document.getElementById('carteEleves').open = true; });
  const champModele = await page.isVisible('#modeleEleves');
  const attente = page.waitForEvent('download');
  await page.click('#btnEnregistrer');
  const fichier = await (await attente).path();
  return { champModele, ex: JSON.parse(readFileSync(fichier, 'utf8')) };
}

test('page légère : aucune bibliothèque d\'IA, et elle pèse moins des deux tiers de la page complète', () => {
  assert.ok(LEGERE.length < COMPLETE.length * 0.66, LEGERE.length + ' / ' + COMPLETE.length);
  assert.ok(!LEGERE.includes('sginfo'.toUpperCase() + '.enregistrer'));
  assert.ok(lire('site/arduino.html').equals(LEGERE));
});

test('page légère : pas d\'IA à l\'écran, « Démarrer » marche tout de suite', async () => {
  const { ctx, page, erreurs } = await ouvrir('/arduino.html');
  try {
    assert.deepEqual(await visibles(page, ZONES_IA.concat('#zoneMode')), [false, false, false, false]);
    assert.equal(await page.evaluate(() => typeof window.tmImage + typeof window.tf), 'undefinedundefined');
    const c = await categories(page);
    assert.ok(c.includes('Arduino') && !c.includes('IA'), c.join(','));
    assert.equal(await page.isEnabled('#btnDemarrer'), true);
    await charger(page, led);
    await page.click('#btnDemarrer');
    await page.waitForFunction(() => /L,13,1/.test(document.getElementById('journal').textContent));
    const { champModele, ex } = await exporter(page);
    assert.equal(champModele, false);
    assert.equal(ex.mode, 'arduino');
    assert.equal(ex.modele, null);
    // La copie HTML pour les élèves reste une page légère.
    await page.click('#btnPlus'); await page.click('#btnExporter');
    const [copie] = await Promise.all([page.waitForEvent('download'), page.click('#btnExportHtml')]);
    const html = readFileSync(await copie.path(), 'utf8');
    assert.ok(html.length < COMPLETE.length * 0.66);
    const eleve = await ctx.newPage();
    eleve.on('pageerror', (e) => erreurs.push(String(e)));
    await eleve.route(adresse + '/copie.html', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
    await eleve.goto(adresse + '/copie.html');
    await eleve.waitForFunction(() => window.iaArduino && window.iaArduino.ws.getAllBlocks(false).length === 2);
    assert.deepEqual(await visibles(eleve, ['#btnPlus', '#zoneMode', '#carteCamera', '#btnRecommencer']), [false, false, false, true]);
    assert.deepEqual(erreurs, []);
  } finally { await ctx.close(); }
});

test('page légère : un programme avec des blocs IA est signalé', async () => {
  const { ctx, page, erreurs } = await ouvrir('/arduino.html?exercice=ia');
  try {
    await page.waitForFunction(() => /utilise l'IA/.test(document.getElementById('alerte').textContent));
    assert.equal(await page.evaluate(() => window.iaArduino.sansIa()), true);
    assert.deepEqual(erreurs, []);
  } finally { await ctx.close(); }
});

test('page complète : la liste « Mode » bascule, le choix est mémorisé', async () => {
  const { ctx, page, erreurs } = await ouvrir('/');
  try {
    assert.equal(await page.isEnabled('#btnDemarrer'), false, 'sans modèle, rien ne change en mode IA');
    await page.selectOption('#choixMode', 'arduino');
    assert.deepEqual(await visibles(page, ZONES_IA), [false, false, false]);
    assert.ok(!(await categories(page)).includes('IA'));
    assert.equal(await page.isEnabled('#btnDemarrer'), true);
    await page.reload();
    await page.waitForFunction(() => window.iaArduino);
    assert.equal(await page.inputValue('#choixMode'), 'arduino');
    await page.selectOption('#choixMode', 'ia');
    assert.deepEqual(await visibles(page, ZONES_IA), [true, true, true]);
    assert.ok((await categories(page)).includes('IA'));
    assert.equal(await page.isEnabled('#btnDemarrer'), false);
    const { champModele, ex } = await exporter(page);
    assert.equal(champModele, true);
    assert.equal('mode' in ex, false);
    assert.deepEqual(erreurs, []);
  } finally { await ctx.close(); }
});

test('page complète : des blocs IA empêchent de passer en « Arduino seul »', async () => {
  const { ctx, page, erreurs } = await ouvrir('/');
  try {
    await charger(page, avecIa);
    await page.selectOption('#choixMode', 'arduino');
    assert.equal(await page.inputValue('#choixMode'), 'ia');
    assert.match(await page.innerText('#alerte'), /blocs « IA »/);
    assert.equal(await page.evaluate(() => window.iaArduino.ws.getAllBlocks(false).some((b) => b.type === 'ia_reconnait')), true);
    // Ouvrir un programme avec IA alors qu'on est en « Arduino seul » : retour au mode IA.
    await page.evaluate(() => window.iaArduino.ws.clear());
    await page.selectOption('#choixMode', 'arduino');
    await page.evaluate((p) => window.iaArduino.chargerDonnees({ classes: ['chat'], blocs: { blocks: { languageVersion: 0, blocks: [p] } } }), avecIa);
    assert.equal(await page.inputValue('#choixMode'), 'ia');
    assert.deepEqual(erreurs, []);
  } finally { await ctx.close(); }
});

test('exercice élève : le mode vient de l\'exercice, l\'élève ne peut pas le changer', async () => {
  for (const [chemin, sans] of [['/?exercice=seul', true], ['/arduino.html?exercice=seul', true], ['/?exercice=ancien', false]]) {
    const { ctx, page, erreurs } = await ouvrir(chemin);
    try {
      await page.waitForFunction(() => window.iaArduino.ws.getAllBlocks(false).length > 0);
      assert.equal(await page.evaluate(() => window.iaArduino.sansIa()), sans, chemin);
      assert.equal(await page.isVisible('#zoneMode'), false);
      assert.equal(await page.isVisible('#carteCamera'), !sans, chemin);
      assert.equal(await page.isEnabled('#btnDemarrer'), sans, chemin);
      assert.deepEqual(erreurs, []);
    } finally { await ctx.close(); }
  }
});

test('le journal de la page légère ne parle pas de modèle', async () => {
  const { ctx, page } = await ouvrir('/arduino.html');
  try { assert.doesNotMatch(await journal(page), /modèle/); }
  finally { await ctx.close(); }
});

const recharger = async (page) => { await page.reload(); await page.waitForFunction(() => window.iaArduino); };
const ouverte = (page) => page.isVisible('#dlgNouveau');

test('première visite : on choisit sa carte ; sans cocher « IA image », la carte seule', async () => {
  const { ctx, page, erreurs } = await ouvrir('/', true);
  try {
    assert.equal(await ouverte(page), true);
    assert.deepEqual(await page.locator('#nvCarte option').allInnerTexts(), ['Arduino']);
    assert.equal(await page.isChecked('#nvIa'), false);
    assert.deepEqual(await visibles(page, ['#btnAnnulerNouveau', '#nvAvis']), [false, false]);
    await page.click('#btnCreer');
    assert.deepEqual(await visibles(page, ZONES_IA), [false, false, false]);
    assert.ok(!(await categories(page)).includes('IA'));
    assert.equal(await page.isEnabled('#btnDemarrer'), true);
    await recharger(page);
    assert.equal(await ouverte(page), false, 'la fenêtre ne revient pas');
    assert.equal(await page.evaluate(() => window.iaArduino.sansIa()), true);
    assert.deepEqual(erreurs, []);
  } finally { await ctx.close(); }
});

test('première visite : Échap crée le projet avec la case telle qu’elle est', async () => {
  const { ctx, page } = await ouvrir('/', true);
  try {
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.iaArduino.sansIa());
    assert.equal(await ouverte(page), false);
  } finally { await ctx.close(); }
});

test('« Nouveau projet » : annuler ne change rien, cocher « IA image » ajoute l’IA', async () => {
  const { ctx, page, erreurs } = await ouvrir('/', true);
  const nouveau = async () => { await page.click('#btnPlus'); await page.click('#btnNouveau'); };
  try {
    await page.click('#btnCreer');
    await charger(page, led);
    for (const fermer of [() => page.click('#btnAnnulerNouveau'), () => page.keyboard.press('Escape')]) {
      await nouveau();
      assert.deepEqual(await visibles(page, ['#btnAnnulerNouveau', '#nvAvis']), [true, true]);
      await page.check('#nvIa');
      await fermer();
      assert.equal(await ouverte(page), false);
      assert.equal(await page.evaluate(() => window.iaArduino.ws.getAllBlocks(false).length), 2, 'le programme reste');
      assert.equal(await page.evaluate(() => window.iaArduino.sansIa()), true);
    }
    await nouveau();
    assert.equal(await page.isChecked('#nvIa'), false, 'le dernier choix est proposé');
    await page.check('#nvIa');
    await page.click('#btnCreer');
    assert.equal(await page.evaluate(() => window.iaArduino.ws.getAllBlocks(false).length), 0);
    assert.deepEqual(await visibles(page, ZONES_IA), [true, true, true]);
    assert.ok((await categories(page)).includes('IA'));
    await recharger(page);
    assert.equal(await page.evaluate(() => window.iaArduino.sansIa()), false);
    await nouveau();
    assert.equal(await page.isChecked('#nvIa'), true);
    assert.deepEqual(erreurs, []);
  } finally { await ctx.close(); }
});

test('le brouillon garde son choix, même si le dernier choix mémorisé est différent', async () => {
  const { ctx, page } = await ouvrir('/');
  try {
    await page.evaluate(() => localStorage.setItem('ia-arduino-mode', 'arduino'));
    await recharger(page);
    assert.equal(await page.evaluate(() => window.iaArduino.sansIa()), false);
  } finally { await ctx.close(); }
});

test('ni la page légère ni un exercice élève ne demandent la carte', async () => {
  for (const chemin of ['/arduino.html', '/?exercice=seul', '/?exercice=ancien']) {
    const { ctx, page } = await ouvrir(chemin, true);
    try { assert.equal(await ouverte(page), false, chemin); }
    finally { await ctx.close(); }
  }
});
