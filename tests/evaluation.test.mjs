import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import JSZip from 'jszip';
import { ouvrirPage, charger, nombre, attendre, accueil } from './helpers.mjs';

const prog = (suite) => ({ type: 'evt_start', x: 20, y: 20, next: { block: suite } });
const led = (pin, etat, next) => ({ type: 'ard_led', fields: { PIN: pin, ETAT: etat }, ...(next ? { next: { block: next } } : {}) });
const pause = (s, next) => ({ type: 'ia_wait', inputs: { SEC: nombre(s) }, ...(next ? { next: { block: next } } : {}) });
const toujours = (dedans) => ({ type: 'ia_forever', inputs: { DO: { block: dedans } } });
const siSinon = (cond, alors, sinon) => ({ type: 'ctrl_si_sinon', inputs: { COND: { block: cond }, DO: { block: alors }, ELSE: { block: sinon } } });
const bouton = { type: 'logic_compare', fields: { OP: 'EQ' }, inputs: { A: { block: { type: 'ard_lire', fields: { PIN: '2' } } }, B: { block: { type: 'math_number', fields: { NUM: 1 } } } } };
const lampe = prog(toujours(siSinon(bouton, led('13', '1'), led('13', '0'))));
const clignote = (s, fois) => prog({ type: 'ctrl_repeter', inputs: { TIMES: nombre(fois), DO: { block: led('13', '1', pause(s, led('13', '0', pause(s)))) } } });

const simuler = (page, entrees, duree) => page.evaluate(([e, d]) => window.iaArduino.simulerProgramme(e, d), [entrees, duree]);

test('carte virtuelle : clignotement, bouton, caméra et messages, sans attendre le temps réel', async () => {
  const { navigateur, page, erreurs } = await ouvrirPage();
  try {
    await charger(page, clignote(0.5, 3));
    const debut = Date.now();
    let r = await simuler(page, [], 60);
    assert.ok(Date.now() - debut < 5000, 'une minute simulée en quelques secondes');
    assert.equal(r.erreur, null);
    assert.equal(r.traces.N13.length, 6);
    assert.deepEqual(r.traces.N13.map((x) => x[1]), [255, 0, 255, 0, 255, 0]);
    assert.ok(Math.abs(r.traces.N13[1][0] - r.traces.N13[0][0] - 0.5) < 0.01);

    await charger(page, lampe);
    await page.evaluate(() => window.iaArduino.ws.getTopBlocks(false).length);
    r = await simuler(page, [{ t: 1, sorte: 'num', cible: '2', val: 1 }, { t: 2, sorte: 'num', cible: '2', val: 0 }], 4);
    assert.equal(r.traces.N13.length, 2);

    await page.evaluate(() => { document.getElementById('classesTest').value = 'carton, rien'; document.getElementById('btnTest').click(); });
    await charger(page, prog(toujours({ type: 'ctrl_si', inputs: { COND: { block: { type: 'ia_reconnait', fields: { CLASSE: 'carton', SEUIL: 80 } } },
      DO: { block: { type: 'evt_envoyer', fields: { MSG: 'message1' } } } } })));
    await page.evaluate(() => Blockly.serialization.blocks.append({ type: 'evt_message', x: 400, y: 20, fields: { MSG: 'message1' },
      next: { block: { type: 'ard_servo', fields: { PIN: '9' }, inputs: { ANGLE: { block: { type: 'math_number', fields: { NUM: 45 } } } } } } }, window.iaArduino.ws));
    r = await simuler(page, [{ t: 1, sorte: 'ia', cible: 'carton', val: 50 }, { t: 2, sorte: 'ia', cible: 'carton', val: 90 }], 4);
    assert.deepEqual(r.traces.S9.map((x) => x[1]), [45]);
    assert.ok(r.traces.S9[0][0] >= 2, 'rien à 50 % de confiance');
    assert.deepEqual(erreurs, []);
  } finally { await navigateur.close(); }
});

test('écran des critères : le corrigé devient le résultat attendu, puis « Vérifier » note le programme', async () => {
  const { navigateur, page, erreurs } = await ouvrirPage();
  try {
    assert.equal(await page.isVisible('#btnVerifier'), false, 'pas de critère : pas de bouton');
    await charger(page, lampe);
    await attendre(100);
    await page.click('#btnCriteres');
    await page.fill('#crNom', 'La LED suit le bouton');
    await page.fill('#crDuree', '4');
    for (const [t, val] of [[1, 1], [2.5, 0]]) {
      await page.click('#btnCrAction');
      const ligne = page.locator('#crActions .ligne-action').last();
      await ligne.locator('.ac-t').fill(String(t));
      await ligne.locator('.ac-val').fill(String(val));
    }
    await page.click('#btnCrSituation');
    await page.waitForFunction(() => window.iaArduino.state.criteres.length === 1);
    assert.match(await page.innerText('#crListe'), /D13 allumée à 1/);
    await page.click('#btnCrFermer');

    // Critère de blocs, par le clic droit (le menu de Blockly).
    await page.evaluate(() => {
      const bloc = window.iaArduino.ws.getAllBlocks(false).find((b) => b.type === 'ctrl_si_sinon');
      const option = Blockly.ContextMenuRegistry.registry.getContextMenuOptions(Blockly.ContextMenuRegistry.ScopeType.BLOCK, { block: bloc })
        .find((o) => String(o.text).startsWith('Critère'));
      option.callback(option.scope);
    });
    assert.equal(await page.locator('#crListe li').count(), 2);
    await page.click('#btnCrFermer');

    const noter = async () => {
      await page.click('#btnVerifier');
      await page.waitForSelector('#dlgBilan[open]');
      const texte = await page.innerText('#dlgBilan');
      await page.click('#btnBilanFermer');
      return texte;
    };
    assert.match(await noter(), /7 \/ 7 points \(100 %\)/);

    await charger(page, prog(toujours(led('13', '1'))));
    await attendre(100);
    const rate = await noter();
    assert.match(rate, /0 \/ 7 points/);
    assert.match(rate, /❌ La LED suit le bouton/);
    assert.deepEqual(erreurs, []);
  } finally { await navigateur.close(); }
});

test('critères : ordre des blocs, blocs interdits, limite et durées', async () => {
  const { navigateur, page, erreurs } = await ouvrirPage();
  try {
    const motif = { type: 'ard_led', fields: { PIN: '13', ETAT: '1' }, next: { block: { type: 'ard_led', fields: { PIN: '13', ETAT: '0' } } } };
    const noter = (criteres) => page.evaluate((c) => window.iaArduino.noterProgramme(c), criteres);
    const criteres = [{ type: 'blocs', points: 1, motif }, { type: 'blocs', points: 1, motif: { type: 'ia_forever' }, interdit: true }, { type: 'max', points: 1, max: 5 }];
    await charger(page, clignote(0.5, 3));
    await attendre(100);
    assert.deepEqual((await noter(criteres)).resultats.map((r) => r.reussi), [true, true, false], 'six blocs : au-dessus de la limite');
    await charger(page, prog(toujours(led('13', '0', led('13', '1')))));
    await attendre(100);
    assert.deepEqual((await noter(criteres)).resultats.map((r) => r.reussi), [false, false, true]);

    await charger(page, clignote(0.5, 3));
    const attendu = (await simuler(page, [], 6)).traces;
    const execution = [{ type: 'execution', points: 1, duree: 6, entrees: [], attendu }];
    assert.equal((await noter(execution)).note, 100);
    await charger(page, clignote(1, 3));
    assert.equal((await noter(execution)).note, 0);
    await charger(page, clignote(0.5, 2));
    assert.match((await noter(execution)).resultats[0].aide, /manque/);
    await charger(page, clignote(0.5, 4));
    assert.match((await noter(execution)).resultats[0].aide, /En trop/);
    await page.evaluate(() => window.iaArduino.ws.clear());
    assert.equal((await noter([{ type: 'execution', points: 1, duree: 2, entrees: [], attendu: {} }])).note, 0, 'un programme vide ne gagne rien');
    assert.deepEqual(erreurs, []);
  } finally { await navigateur.close(); }
});

// Faux Moodle : une page qui offre « window.API » (SCORM 1.2) et charge le contenu du paquet dans un cadre.
test('paquet SCORM : exporté, noté dans Moodle, retrouvé sur un autre poste', async () => {
  const fichiers = {};
  const serveur = http.createServer((req, rep) => {
    rep.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (req.url === '/index.html') rep.end(fichiers.page);
    else rep.end(`<!doctype html><meta charset="utf-8"><script>
      window.donnees = JSON.parse(localStorage.getItem('moodle') || '{"cmi.core.lesson_status":"not attempted","cmi.core.student_id":"eleve1","cmi.interactions._count":"0"}');
      window.API = { LMSInitialize: () => 'true', LMSFinish: () => 'true', LMSGetValue: (c) => donnees[c] || '',
        LMSSetValue: (c, v) => { donnees[c] = v; const m = /^cmi\\.interactions\\.(\\d+)\\./.exec(c); if (m) donnees['cmi.interactions._count'] = String(Math.max(Number(donnees['cmi.interactions._count']), Number(m[1]) + 1)); return 'true'; }, LMSCommit: () => { localStorage.setItem('moodle', JSON.stringify(donnees)); return 'true'; } };
      </script><iframe src="/index.html" style="width:1300px;height:800px"></iframe>`);
  });
  await new Promise((r) => serveur.listen(0, '127.0.0.1', r));
  const prof = await ouvrirPage();
  try {
    const { page } = prof;
    // Le corrigé donne les critères, puis le programme de départ (incomplet) le remplace.
    await charger(page, lampe);
    await page.evaluate(async () => {
      const app = window.iaArduino;
      const entrees = [{ t: 1, sorte: 'num', cible: '2', val: 1 }];
      const r = await app.simulerProgramme(entrees, 3);
      app.definirCriteres([{ id: 'c1', type: 'execution', libelle: 'La LED suit le bouton', points: 5, duree: 3, entrees, attendu: r.traces }]);
      app.definirTitre('La lampe');
    });
    await charger(page, prog(led('13', '0')));
    await attendre(100);
    await page.click('#btnPlus');
    await page.click('#btnExporter');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btnExportScorm')]);
    assert.equal(dl.suggestedFilename(), 'la-lampe-scorm.zip');
    const zip = await JSZip.loadAsync(readFileSync(await dl.path()), { checkCRC32: true });
    assert.deepEqual(Object.keys(zip.files).sort(), ['imsmanifest.xml', 'index.html']);
    assert.match(await zip.file('imsmanifest.xml').async('string'), /<title>La lampe<\/title>/);
    fichiers.page = await zip.file('index.html').async('string');

    const url = 'http://127.0.0.1:' + serveur.address().port + '/';
    const contexte = await prof.navigateur.newContext({ viewport: { width: 1400, height: 900 } });
    const moodle = await contexte.newPage();
    const erreurs = [];
    moodle.on('pageerror', (e) => erreurs.push(String(e)));
    const ouvrirEleve = async () => {
      await moodle.goto(url);
      const cadre = moodle.frames()[1] || (await moodle.waitForEvent('frameattached'));
      await cadre.waitForSelector('#btnVerifier', { state: 'visible' });
      return cadre;
    };
    let cadre = await ouvrirEleve();
    assert.equal(await cadre.isVisible('#btnCriteres'), false, 'l\'élève ne modifie pas les critères');
    await accueil(cadre);
    await cadre.click('#btnVerifier');
    await cadre.waitForSelector('#dlgBilan[open]');
    assert.equal(await moodle.evaluate(() => donnees['cmi.core.score.raw']), '0');
    assert.equal(await moodle.evaluate(() => donnees['cmi.core.lesson_status']), 'failed');
    await cadre.click('#btnBilanFermer');

    await cadre.evaluate((p) => Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks: [p] } }, window.iaArduino.ws), lampe);
    await attendre(1800);
    await cadre.click('#btnVerifier');
    await cadre.waitForSelector('#dlgBilan[open]');
    assert.equal(await moodle.evaluate(() => donnees['cmi.core.score.raw']), '100');
    assert.equal(await moodle.evaluate(() => donnees['cmi.core.lesson_status']), 'passed');
    assert.equal(await moodle.evaluate(() => donnees['cmi.interactions.1.result']), 'correct');
    assert.ok((await moodle.evaluate(() => donnees['cmi.suspend_data'].length)) <= 4096);

    // Autre poste : le brouillon du navigateur est effacé, il ne reste que ce que Moodle a gardé.
    await moodle.evaluate(() => Object.keys(localStorage).filter((k) => k !== 'moodle').forEach((k) => localStorage.removeItem(k)));
    cadre = await ouvrirEleve();
    await cadre.waitForFunction(() => window.iaArduino.ws.getAllBlocks(false).some((b) => b.type === 'ctrl_si_sinon'));
    assert.deepEqual(erreurs, []);
  } finally { await prof.navigateur.close(); serveur.close(); }
});
