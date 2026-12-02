// Blocs « de base » façon mBlock : variables, contrôle (attendre jusqu'à, répéter jusqu'à, arrêter),
// opérateurs (aléatoire, modulo, arrondi, map...), broche analogique, mode de broche, chronomètre.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ouvrirPage, journal, attendre, nombre } from './helpers.mjs';

let ctx;
test.before(async () => { ctx = await ouvrirPage(); });
test.after(async () => { await ctx.navigateur.close(); });

const compiler = (page) => page.evaluate(() => window.iaArduino.texteCode(window.iaArduino.compiler()));
const nouveau = async (page) => {
  await page.evaluate(() => { window.iaArduino.ws.clear(); window.iaArduino.arreter(); window.iaArduino.state.writer = null; });
  await page.click('#btnEffacerJournal');
  await page.evaluate(() => window.iaArduino.activerTest());
};
// Charge des piles de blocs ; « variables » = noms des variables utilisées.
const charger = (page, piles, variables = []) => page.evaluate(([p, v]) =>
  Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks: p }, variables: v.map((n) => ({ name: n, id: 'id-' + n })) }, window.iaArduino.ws), [piles, variables]);
const get = (n) => ({ block: { type: 'variables_get', fields: { VAR: { id: 'id-' + n } } } });
const fixer = (n, valeur, next) => ({ type: 'variables_set', fields: { VAR: { id: 'id-' + n } }, inputs: { VALUE: valeur }, next });
const ajouter = (n, delta, next) => ({ type: 'math_change', fields: { VAR: { id: 'id-' + n } }, inputs: { DELTA: delta }, next });
const led = (pin, etat, next) => ({ type: 'ard_led', fields: { PIN: String(pin), ETAT: String(etat) }, next });
const bloc = (b) => ({ block: b });
const attendreFin = async (page) => {
  for (let i = 0; i < 60; i++) {
    if ((await page.innerText('#puceProgramme')) === 'Programme : terminé') return true;
    await attendre(100);
  }
  return false;
};

test("la boîte à outils contient les nouveaux blocs et les blocs se génèrent sans erreur", async () => {
  const { page } = ctx;
  await nouveau(page);
  const types = await page.evaluate(() => {
    const trouves = [];
    const parcourir = (l) => l.forEach((e) => { if (e.type) trouves.push(e.type); if (e.contents) parcourir(e.contents); });
    parcourir(window.iaArduino.boite.contents);
    return trouves;
  });
  for (const t of ['ctrl_attendre_jusqua', 'ctrl_repeter_jusqua', 'ctrl_stop', 'ard_mode', 'ard_analog', 'cap_chrono', 'cap_raz_chrono',
    'math_random_int', 'math_modulo', 'math_round', 'math_single', 'math_constrain', 'op_map']) assert.ok(types.includes(t), t);
  assert.deepEqual(ctx.erreurs, []);
});

test("variables : mettre à, ajouter à, lire, partagées entre deux piles", async () => {
  const { page } = ctx;
  await nouveau(page);
  const pile1 = { type: 'evt_start', x: 20, y: 20, next: bloc(
    fixer('score', nombre(5), bloc(ajouter('score', nombre(3), bloc(
      { type: 'ctrl_si', inputs: {
        COND: bloc({ type: 'logic_compare', fields: { OP: 'EQ' }, inputs: { A: get('score'), B: nombre(8) } }),
        DO: bloc(led(13, 1)) } }))))) };
  await charger(page, [pile1], ['score']);
  const code = await compiler(page);
  assert.match(code, /v\["score"\] = 5;/);
  assert.match(code, /\(v\["score"\] \?\? 0\) == 8/);
  await page.click('#btnDemarrer');
  assert.ok(await attendreFin(page));
  assert.match(await journal(page), /L,13,1/);
  // Une variable jamais remplie vaut 0.
  await nouveau(page);
  await charger(page, [{ type: 'evt_start', next: bloc({ type: 'ctrl_si', inputs: {
    COND: bloc({ type: 'logic_compare', fields: { OP: 'EQ' }, inputs: { A: get('rien'), B: nombre(0) } }), DO: bloc(led(12, 1)) } }) }], ['rien']);
  await page.click('#btnDemarrer');
  assert.ok(await attendreFin(page));
  assert.match(await journal(page), /L,12,1/);
});

test("variables : une pile en boucle voit ce que l'autre pile écrit", async () => {
  const { page } = ctx;
  await nouveau(page);
  const lecteur = { type: 'evt_start', x: 20, y: 20, next: bloc({ type: 'ia_forever', inputs: { DO: bloc(
    { type: 'ctrl_si', inputs: {
      COND: bloc({ type: 'logic_compare', fields: { OP: 'GT' }, inputs: { A: get('n'), B: nombre(1) } }),
      DO: bloc(led(11, 1)) } }) } }) };
  const ecrivain = { type: 'evt_start', x: 20, y: 200, next: bloc(fixer('n', nombre(0), bloc(
    { type: 'ctrl_repeter', inputs: { TIMES: nombre(3), DO: bloc(ajouter('n', nombre(1), bloc({ type: 'ia_wait', inputs: { SEC: nombre(0.1) } }))) } }))) };
  await charger(page, [lecteur, ecrivain], ['n']);
  await page.click('#btnDemarrer');
  await attendre(900);
  await page.click('#btnArreter');
  assert.match(await journal(page), /L,11,1/);
});

test("opérateurs : modulo, arrondi, racine, borner, convertir (map), aléatoire", async () => {
  const { page } = ctx;
  await nouveau(page);
  const res = await page.evaluate(() => {
    const o = window.iaArduino.out;
    const code = (type, entrees, champs) => {
      const ws = window.iaArduino.ws; ws.clear();
      const b = ws.newBlock(type); b.initSvg();
      Object.entries(champs || {}).forEach(([k, v]) => b.setFieldValue(v, k));
      Object.entries(entrees).forEach(([k, v]) => { const n = ws.newBlock('math_number'); n.setFieldValue(v, 'NUM'); n.initSvg(); b.getInput(k).connection.connect(n.outputConnection); });
      const G = window.javascript.javascriptGenerator; G.init(ws);
      const c = G.blockToCode(b); return Array.isArray(c) ? c[0] : c;
    };
    const val = (src) => new Function('out', 'return ' + src)(o);
    return {
      modulo: val(code('math_modulo', { DIVIDEND: 10, DIVISOR: 3 })),
      arrondi: val(code('math_round', { NUM: 3.6 }, { OP: 'ROUND' })),
      racine: val(code('math_single', { NUM: 9 }, { OP: 'ROOT' })),
      borne: val(code('math_constrain', { VALUE: 500, LOW: 1, HIGH: 100 })),
      map: val(code('op_map', { X: 512, A: 0, B: 1024, C: 0, D: 180 })),
      mapPlat: val(code('op_map', { X: 5, A: 3, B: 3, C: 7, D: 9 })),
      alea: Array.from({ length: 300 }, () => val(code('math_random_int', { FROM: 3, TO: 5 }))),
      aleaInverse: Array.from({ length: 100 }, () => val(code('math_random_int', { FROM: 9, TO: 7 })))
    };
  });
  assert.equal(res.modulo, 1);
  assert.equal(res.arrondi, 4);
  assert.equal(res.racine, 3);
  assert.equal(res.borne, 100);
  assert.equal(res.map, 90);
  assert.equal(res.mapPlat, 7);
  assert.deepEqual([...new Set(res.alea)].sort(), [3, 4, 5]);
  assert.ok(res.aleaInverse.every((x) => x >= 7 && x <= 9 && Number.isInteger(x)));
});

test("attendre jusqu'à ce que : la pile attend la variable, puis continue", async () => {
  const { page } = ctx;
  await nouveau(page);
  const attente = { type: 'evt_start', x: 20, y: 20, next: bloc({ type: 'ctrl_attendre_jusqua', inputs: {
    COND: bloc({ type: 'logic_compare', fields: { OP: 'EQ' }, inputs: { A: get('go'), B: nombre(1) } }) },
    next: bloc(led(10, 1)) }) };
  const feu = { type: 'evt_start', x: 20, y: 200, next: bloc({ type: 'ia_wait', inputs: { SEC: nombre(0.5) }, next: bloc(fixer('go', nombre(1))) }) };
  await charger(page, [attente, feu], ['go']);
  assert.match(await compiler(page), /while \(!\(\(v\["go"\] \?\? 0\) == 1\)\)/);
  await page.click('#btnDemarrer');
  await attendre(250);
  assert.doesNotMatch(await journal(page), /L,10,1/, 'la LED ne doit pas encore être allumée');
  assert.ok(await attendreFin(page));
  assert.match(await journal(page), /L,10,1/);
});

test("répéter jusqu'à ce que : s'arrête quand la condition devient vraie", async () => {
  const { page } = ctx;
  await nouveau(page);
  const pile = { type: 'evt_start', next: bloc(fixer('i', nombre(0), bloc({ type: 'ctrl_repeter_jusqua', inputs: {
    COND: bloc({ type: 'logic_compare', fields: { OP: 'GTE' }, inputs: { A: get('i'), B: nombre(4) } }),
    DO: bloc(ajouter('i', nombre(1))) },
    next: bloc({ type: 'ard_servo', fields: { PIN: '9' }, inputs: { ANGLE: { block: { type: 'variables_get', fields: { VAR: { id: 'id-i' } } } } } }) }))) };
  await charger(page, [pile], ['i']);
  await page.click('#btnDemarrer');
  assert.ok(await attendreFin(page));
  assert.match(await journal(page), /S,9,4/);
});

test("arrêter : « ce script », « tout » et « les autres scripts »", async () => {
  const { page } = ctx;
  const stop = (quoi, next) => ({ type: 'ctrl_stop', fields: { QUOI: quoi }, next });
  // Ce script : le bloc LED placé après n'est jamais atteint.
  await nouveau(page);
  await charger(page, [{ type: 'evt_start', next: bloc(led(2, 1, bloc(stop('CE', bloc(led(3, 1)))))) }]);
  assert.match(await compiler(page), /return;/);
  await page.click('#btnDemarrer');
  assert.ok(await attendreFin(page));
  let j = await journal(page);
  assert.match(j, /L,2,1/); assert.doesNotMatch(j, /L,3,1/);
  // Tout : arrête aussi la boucle de l'autre pile.
  await nouveau(page);
  const boucle = { type: 'evt_start', x: 20, y: 20, next: bloc({ type: 'ia_forever', inputs: { DO: bloc(led(4, 1, bloc({ type: 'ia_wait', inputs: { SEC: nombre(0.05) }, next: bloc(led(4, 0, bloc({ type: 'ia_wait', inputs: { SEC: nombre(0.05) } }))) }))) } }) };
  const arret = { type: 'evt_start', x: 20, y: 300, next: bloc({ type: 'ia_wait', inputs: { SEC: nombre(0.3) }, next: bloc(stop('TOUT')) }) };
  await charger(page, [boucle, arret]);
  await page.click('#btnDemarrer');
  await attendre(900);
  assert.equal(await page.innerText('#puceProgramme'), 'Programme : arrêté');
  j = await journal(page);
  const n = j.split('\n').filter((l) => /L,4,/.test(l)).length;
  await attendre(400);
  assert.equal((await journal(page)).split('\n').filter((l) => /L,4,/.test(l)).length, n, 'plus aucune commande après « arrêter tout »');
  // Les autres scripts : la boucle s'arrête, la pile qui a donné l'ordre continue, puis le programme se termine.
  await nouveau(page);
  const arretAutres = { type: 'evt_start', x: 20, y: 300, next: bloc({ type: 'ia_wait', inputs: { SEC: nombre(0.3) }, next: bloc(stop('AUTRES', bloc({ type: 'ia_wait', inputs: { SEC: nombre(0.2) }, next: bloc(led(6, 1)) }))) }) };
  await charger(page, [boucle, arretAutres]);
  await page.click('#btnDemarrer');
  assert.ok(await attendreFin(page));
  j = await journal(page);
  assert.match(j, /L,6,1/);
  const m = j.split('\n').filter((l) => /L,4,/.test(l)).length;
  await attendre(300);
  assert.equal((await journal(page)).split('\n').filter((l) => /L,4,/.test(l)).length, m, 'la boucle est arrêtée');
});

test("bloc « mode de la broche » : envoyé une fois, et la lecture avec pull-up passe par la carte", async () => {
  const { page } = ctx;
  await nouveau(page);
  await page.evaluate(() => {
    window.__tx = [];
    const s = window.iaArduino.state;
    s.writer = { write: async (b) => {
      const c = new TextDecoder().decode(b).trim(); window.__tx.push(c);
      const m = /^R,(\d+),0$/.exec(c);
      if (m) setTimeout(() => { const a = s.lectures[m[1]] || []; s.lectures[m[1]] = []; a.forEach((f) => f(1)); }, 5);
    } };
  });
  const lire = { type: 'ctrl_si', inputs: { COND: bloc({ type: 'logic_compare', fields: { OP: 'EQ' }, inputs: {
    A: bloc({ type: 'ard_lire', fields: { PIN: '2' } }), B: nombre(1) } }), DO: bloc(led(13, 1)) } };
  await charger(page, [{ type: 'evt_start', next: bloc({ type: 'ard_mode', fields: { PIN: '2', MODE: '1' }, next: bloc({ type: 'ia_forever', inputs: { DO: bloc(lire) } }) }) }]);
  assert.match(await compiler(page), /out\.mode\(2, 1\)/);
  await page.click('#btnDemarrer');
  await attendre(500);
  await page.click('#btnArreter');
  const tx = await page.evaluate(() => window.__tx);
  assert.equal(tx.filter((c) => c === 'M,2,1').length, 1, 'le mode n\'est envoyé qu\'une fois');
  assert.ok(tx.indexOf('M,2,1') < tx.indexOf('R,2,0'), 'le mode est réglé avant la lecture');
  assert.ok(tx.includes('L,13,1'));
  await page.evaluate(() => { window.iaArduino.state.writer = null; });
});

test("bloc « lire la broche analogique » : commande A, valeur utilisée, A0 = broche 14", async () => {
  const { page } = ctx;
  await nouveau(page);
  await page.evaluate(() => {
    window.__tx = []; window.__a = 1023;
    const s = window.iaArduino.state;
    s.writer = { write: async (b) => {
      const c = new TextDecoder().decode(b).trim(); window.__tx.push(c);
      const m = /^A,(\d+),0$/.exec(c);
      if (m) setTimeout(() => { const a = s.lectures['A' + m[1]] || []; s.lectures['A' + m[1]] = []; a.forEach((f) => f(window.__a)); }, 5);
    } };
  });
  const convertir = bloc({ type: 'op_map', inputs: { X: bloc({ type: 'ard_analog', fields: { PIN: '14' } }),
    A: nombre(0), B: nombre(1023), C: nombre(0), D: nombre(180) } });
  await charger(page, [{ type: 'evt_start', next: bloc({ type: 'ia_forever', inputs: { DO: bloc(
    { type: 'ard_servo', fields: { PIN: '9' }, inputs: { ANGLE: convertir } }) } }) }]);
  assert.match(await compiler(page), /await out\.readAnalog\(14\)/);
  await page.click('#btnDemarrer');
  await attendre(400);
  await page.evaluate(() => { window.__a = 0; });
  await attendre(400);
  await page.click('#btnArreter');
  const tx = await page.evaluate(() => window.__tx);
  assert.ok(tx.includes('A,14,0'));
  const servo = tx.filter((c) => c[0] === 'S');
  assert.deepEqual(servo.slice(0, 2), ['S,9,180', 'S,9,0']);
  await page.evaluate(() => { window.iaArduino.state.writer = null; });
});

test("la carte ne répond pas à une lecture analogique : message d'aide et valeur 0", async () => {
  const { page } = ctx;
  await nouveau(page);
  await page.evaluate(() => { window.iaArduino.state.writer = { write: async () => {} }; });
  await charger(page, [{ type: 'evt_start', next: bloc({ type: 'ard_servo', fields: { PIN: '9' }, inputs: { ANGLE: bloc({ type: 'ard_analog', fields: { PIN: '15' } }) } }) }]);
  await page.click('#btnDemarrer');
  await attendre(1200);
  const j = await journal(page);
  assert.match(j, /ne répond pas à la lecture de la broche 15/);
  assert.match(j, /S,9,0/);
  await page.evaluate(() => { window.iaArduino.state.writer = null; });
});

test("chronomètre : compte les secondes et se remet à zéro", async () => {
  const { page } = ctx;
  await nouveau(page);
  const pile = { type: 'evt_start', next: bloc({ type: 'ia_wait', inputs: { SEC: nombre(0.4) }, next: bloc({ type: 'cap_raz_chrono', next: bloc({ type: 'ia_wait', inputs: { SEC: nombre(0.1) },
    next: bloc({ type: 'ia_journal', inputs: { TEXT: bloc({ type: 'cap_chrono' }) } }) }) }) }) };
  await charger(page, [pile]);
  await page.click('#btnDemarrer');
  assert.ok(await attendreFin(page));
  const m = /Programme : ([\d.]+)/.exec(await journal(page));
  assert.ok(m, 'valeur du chronomètre dans le journal');
  assert.ok(Number(m[1]) >= 0.09 && Number(m[1]) < 0.35, 'après la remise à zéro : ' + m[1]);
});

test("l'onglet « Variables » propose le bouton de création et les blocs variables", async () => {
  const { page } = ctx;
  await nouveau(page);
  await page.evaluate(() => window.iaArduino.ws.createVariable('score'));
  await page.click('.blocklyToolboxCategory >> nth=6');
  await attendre(500);
  const types = await page.evaluate(() => window.iaArduino.ws.getFlyout().getWorkspace().getTopBlocks().map((b) => b.type));
  assert.ok(types.includes('variables_set') && types.includes('math_change') && types.includes('variables_get'), types.join());
  assert.match(await page.evaluate(() => document.querySelector('.blocklyFlyout').textContent), /variable/i);
  assert.deepEqual(ctx.erreurs, []);
});
