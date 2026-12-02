// Blocs de priorité 2 : messages, « quand… », mes blocs (fonctions), texte, listes, son.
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
const charger = (page, piles, variables = [], messages = []) => page.evaluate(([p, v, m]) => {
  window.iaArduino.state.messages.push(...m);
  Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks: p }, variables: v.map((x) => ({ name: x.name || x, id: 'id-' + (x.name || x), type: x.type })) }, window.iaArduino.ws);
}, [piles, variables, messages]);
const bloc = (b) => ({ block: b });
const texte = (t) => ({ shadow: { type: 'text', fields: { TEXT: t } } });
const led = (pin, etat, next) => ({ type: 'ard_led', fields: { PIN: String(pin), ETAT: String(etat) }, next });
const attente = (s, next) => ({ type: 'ia_wait', inputs: { SEC: nombre(s) }, next });
const get = (n) => ({ block: { type: 'variables_get', fields: { VAR: { id: 'id-' + n } } } });
const fixer = (n, valeur, next) => ({ type: 'variables_set', fields: { VAR: { id: 'id-' + n } }, inputs: { VALUE: valeur }, next });
const ajouter = (n, delta, next) => ({ type: 'math_change', fields: { VAR: { id: 'id-' + n } }, inputs: { DELTA: delta }, next });
const attendreFin = async (page) => {
  for (let i = 0; i < 60; i++) {
    if ((await page.innerText('#puceProgramme')) === 'Programme : terminé') return true;
    await attendre(100);
  }
  return false;
};
const lignes = async (page, re) => (await journal(page)).split('\n').filter((l) => re.test(l));
// Fausse carte : note les commandes envoyées dans window.__tx ; « repondre » peut répondre à une lecture.
const fauxPort = (page) => page.evaluate(() => {
  window.__tx = []; window.__v = 0;
  const s = window.iaArduino.state;
  s.writer = { write: async (b) => {
    const c = new TextDecoder().decode(b).trim(); window.__tx.push(c);
    const m = /^R,(\d+),0$/.exec(c);
    if (m) setTimeout(() => { const a = s.lectures[m[1]] || []; s.lectures[m[1]] = []; a.forEach((f) => f(window.__v)); }, 5);
  } };
});

test("la boîte à outils contient les blocs de la priorité 2", async () => {
  const { page } = ctx;
  await nouveau(page);
  const types = await page.evaluate(() => {
    const t = []; const p = (l) => l.forEach((e) => { if (e.type) t.push(e.type); if (e.contents) p(e.contents); });
    p(window.iaArduino.boite.contents); return t;
  });
  for (const x of ['evt_message', 'evt_envoyer', 'evt_envoyer_attendre', 'evt_quand', 'evt_broche', 'txt_assembler', 'txt_lettre', 'txt_longueur', 'txt_contient',
    'son_note', 'son_freq', 'son_stop']) assert.ok(types.includes(x), x);
  assert.deepEqual(ctx.erreurs, []);
});

test("messages : « envoyer » déclenche « quand je reçois » et le programme se termine ensuite", async () => {
  const { page } = ctx;
  await nouveau(page);
  const recoit = { type: 'evt_message', fields: { MSG: 'go' }, x: 20, y: 200, next: bloc(led(13, 1)) };
  const depart = { type: 'evt_start', x: 20, y: 20, next: bloc({ type: 'evt_envoyer', fields: { MSG: 'go' } }) };
  await charger(page, [depart, recoit], [], ['go']);
  const code = await compiler(page);
  assert.match(code, /out\.envoyer\("go"\)/);
  assert.match(code, /quand je reçois « go »/);
  await page.click('#btnDemarrer');
  assert.ok(await attendreFin(page));
  assert.match(await journal(page), /L,13,1/);
});

test("messages : « envoyer et attendre » attend la fin des blocs qui reçoivent", async () => {
  const { page } = ctx;
  await nouveau(page);
  const recoit = { type: 'evt_message', fields: { MSG: 'go' }, x: 20, y: 200, next: bloc(led(5, 1, bloc(attente(0.4, bloc(led(5, 0)))))) };
  const depart = { type: 'evt_start', x: 20, y: 20, next: bloc({ type: 'evt_envoyer_attendre', fields: { MSG: 'go' }, next: bloc(led(6, 1)) }) };
  await charger(page, [depart, recoit], [], ['go']);
  await page.click('#btnDemarrer');
  assert.ok(await attendreFin(page));
  const l = (await journal(page)).split('\n').filter((x) => /L,[56],/.test(x)).map((x) => x.match(/L,\d,\d/)[0]);
  assert.deepEqual(l, ['L,5,1', 'L,5,0', 'L,6,1']);
});

test("messages : un message envoyé pendant qu'une pile tourne la relance du début", async () => {
  const { page } = ctx;
  await nouveau(page);
  const recoit = { type: 'evt_message', fields: { MSG: 'go' }, x: 20, y: 200, next: bloc(ajouter('n', nombre(1), bloc(attente(0.4, bloc(
    { type: 'ard_servo', fields: { PIN: '9' }, inputs: { ANGLE: get('n') } }))))) };
  const depart = { type: 'evt_start', x: 20, y: 20, next: bloc({ type: 'evt_envoyer', fields: { MSG: 'go' }, next: bloc(attente(0.1, bloc({ type: 'evt_envoyer', fields: { MSG: 'go' } }))) }) };
  await charger(page, [depart, recoit], ['n'], ['go']);
  await page.click('#btnDemarrer');
  assert.ok(await attendreFin(page));
  const servo = await lignes(page, /S,9,/);
  assert.equal(servo.length, 1, 'la première pile est annulée : une seule fin de pile');
  assert.match(servo[0], /S,9,2/);
});

test("« quand <condition> » : se déclenche à chaque passage de faux à vrai, une seule fois", async () => {
  const { page } = ctx;
  await nouveau(page);
  const surveille = { type: 'evt_quand', x: 20, y: 200, inputs: { COND: bloc({ type: 'logic_compare', fields: { OP: 'EQ' }, inputs: { A: get('go'), B: nombre(1) } }) },
    next: bloc(ajouter('c', nombre(1), bloc({ type: 'ard_servo', fields: { PIN: '9' }, inputs: { ANGLE: get('c') } }))) };
  const depart = { type: 'evt_start', x: 20, y: 20, next: bloc(attente(0.3, bloc(fixer('go', nombre(1), bloc(attente(0.5,
    bloc(fixer('go', nombre(0), bloc(attente(0.3, bloc(fixer('go', nombre(1))))))))))))) };
  await charger(page, [depart, surveille], ['go', 'c']);
  assert.match(await compiler(page), /quand \(v\["go"\] \?\? 0\) == 1/);
  await page.click('#btnDemarrer');
  await attendre(1700);
  assert.equal(await page.innerText('#puceProgramme'), 'Programme : en cours', 'un programme qui surveille ne se termine pas seul');
  await page.click('#btnArreter');
  const servo = (await lignes(page, /S,9,/)).map((l) => l.match(/S,9,\d+/)[0]);
  assert.deepEqual(servo, ['S,9,1', 'S,9,2'], 'deux fronts montants, pas plus');
});

test("« quand la broche passe à haut » : réagit à un appui, une seule fois", async () => {
  const { page } = ctx;
  await nouveau(page);
  await fauxPort(page);
  await charger(page, [{ type: 'evt_broche', fields: { PIN: '5', ETAT: '1' }, next: bloc(led(13, 1)) }]);
  await page.click('#btnDemarrer');
  await attendre(400);
  assert.ok(!(await page.evaluate(() => window.__tx)).includes('L,13,1'), 'pas encore appuyé');
  await page.evaluate(() => { window.__v = 1; });
  await attendre(400);
  await page.click('#btnArreter');
  const tx = await page.evaluate(() => window.__tx);
  assert.equal(tx.filter((c) => c === 'L,13,1').length, 1);
  assert.ok(tx.includes('R,5,0'));
  await page.evaluate(() => { window.iaArduino.state.writer = null; });
});

test("« mes blocs » : fonction avec paramètre et fonction qui renvoie une valeur", async () => {
  const { page } = ctx;
  await nouveau(page);
  await page.evaluate(() => {
    const xml = `<xml>
      <variables><variable id="id-x">x</variable><variable id="id-n">n</variable></variables>
      <block type="procedures_defnoreturn" x="20" y="200"><mutation><arg name="x" varid="id-x"></arg></mutation><field name="NAME">orienter</field>
        <statement name="STACK"><block type="ard_servo"><field name="PIN">9</field><value name="ANGLE"><block type="variables_get"><field name="VAR" id="id-x">x</field></block></value></block></statement></block>
      <block type="procedures_defreturn" x="20" y="400"><mutation><arg name="n" varid="id-n"></arg></mutation><field name="NAME">doubler</field>
        <value name="RETURN"><block type="math_arithmetic"><field name="OP">MULTIPLY</field>
          <value name="A"><block type="variables_get"><field name="VAR" id="id-n">n</field></block></value>
          <value name="B"><shadow type="math_number"><field name="NUM">2</field></shadow></value></block></value></block>
      <block type="evt_start" x="20" y="20"><next><block type="procedures_callnoreturn"><mutation name="orienter"><arg name="x"></arg></mutation>
        <value name="ARG0"><block type="procedures_callreturn"><mutation name="doubler"><arg name="n"></arg></mutation>
          <value name="ARG0"><block type="math_number"><field name="NUM">20</field></block></value></block></value></block></next></block>
    </xml>`;
    Blockly.Xml.domToWorkspace(Blockly.utils.xml.textToDom(xml), window.iaArduino.ws);
  });
  const code = await compiler(page);
  assert.match(code, /P\["orienter"\] = async function \(_p0\)/);
  assert.match(code, /out\.servo\(9, \(_p0 \?\? 0\)\)/);
  assert.match(code, /return/);
  await page.click('#btnDemarrer');
  assert.ok(await attendreFin(page));
  assert.match(await journal(page), /S,9,40/);
  assert.deepEqual(ctx.erreurs, []);
});

test("texte : assembler, longueur, lettre, contient", async () => {
  const { page } = ctx;
  await nouveau(page);
  const res = await page.evaluate(() => {
    const o = window.iaArduino.out;
    const evalue = (type, entrees) => {
      const ws = window.iaArduino.ws; ws.clear();
      const b = ws.newBlock(type); b.initSvg();
      Object.entries(entrees).forEach(([k, v]) => {
        const n = ws.newBlock(typeof v === 'number' ? 'math_number' : 'text'); n.setFieldValue(String(v), typeof v === 'number' ? 'NUM' : 'TEXT'); n.initSvg();
        b.getInput(k).connection.connect(n.outputConnection);
      });
      const G = window.javascript.javascriptGenerator; G.init(ws);
      return new Function('out', 'return ' + G.blockToCode(b)[0])(o);
    };
    return {
      assembler: evalue('txt_assembler', { A: 'bon', B: 'jour' }),
      assemblerNombre: evalue('txt_assembler', { A: 'score ', B: 5 }),
      longueur: evalue('txt_longueur', { T: 'monde' }),
      lettre: evalue('txt_lettre', { N: 2, T: 'monde' }),
      lettreHors: evalue('txt_lettre', { N: 9, T: 'monde' }),
      contient: evalue('txt_contient', { T: 'bonjour', U: 'jou' }),
      neContientPas: evalue('txt_contient', { T: 'bonjour', U: 'soir' })
    };
  });
  assert.deepEqual(res, { assembler: 'bonjour', assemblerNombre: 'score 5', longueur: 5, lettre: 'o', lettreHors: '', contient: true, neContientPas: false });
});

test("listes : ajouter, insérer, remplacer, supprimer, élément, longueur, contient, vider", async () => {
  const { page } = ctx;
  await nouveau(page);
  const L = { name: 'l', type: 'Liste' };
  const f = { VAR: { id: 'id-l' } };
  const suite = (...blocs) => blocs.reduceRight((next, b) => ({ ...b, next: next ? bloc(next) : undefined }), undefined);
  const pile = { type: 'evt_start', next: bloc(suite(
    { type: 'lst_ajouter', fields: f, inputs: { X: texte('a') } },
    { type: 'lst_ajouter', fields: f, inputs: { X: texte('b') } },
    { type: 'lst_inserer', fields: f, inputs: { X: texte('z'), N: nombre(1) } },          // z a b
    { type: 'lst_remplacer', fields: f, inputs: { N: nombre(2), X: texte('y') } },        // z y b
    { type: 'lst_supprimer', fields: f, inputs: { N: nombre(3) } },                       // z y
    { type: 'ard_servo', fields: { PIN: '9' }, inputs: { ANGLE: bloc({ type: 'lst_longueur', fields: f }) } },
    { type: 'ia_journal', inputs: { TEXT: bloc({ type: 'lst_element', fields: f, inputs: { N: nombre(1) } }) } },
    { type: 'ctrl_si', inputs: { COND: bloc({ type: 'lst_contient', fields: f, inputs: { X: texte('y') } }), DO: bloc(led(13, 1)) } },
    { type: 'lst_vider', fields: f },
    { type: 'ard_servo', fields: { PIN: '10' }, inputs: { ANGLE: bloc({ type: 'lst_longueur', fields: f }) } },
    { type: 'ia_journal', inputs: { TEXT: bloc({ type: 'lst_element', fields: f, inputs: { N: nombre(5) } }) } }
  )) };
  await charger(page, [pile], [L]);
  await page.click('#btnDemarrer');
  assert.ok(await attendreFin(page));
  const j = await journal(page);
  assert.match(j, /S,9,2/);
  assert.match(j, /Programme : z/);
  assert.match(j, /L,13,1/);
  assert.match(j, /S,10,0/);
  assert.deepEqual(ctx.erreurs, []);
});

test("son : jouer une note attend la fin puis coupe ; fréquence continue jusqu'à l'arrêt", async () => {
  const { page } = ctx;
  await nouveau(page);
  await fauxPort(page);
  await charger(page, [{ type: 'evt_start', next: bloc({ type: 'son_note', fields: { PIN: '8', NOTE: '262' }, inputs: { DUREE: nombre(0.3) },
    next: bloc({ type: 'son_freq', fields: { PIN: '8' }, inputs: { FREQ: nombre(5) }, next: bloc({ type: 'ia_forever', inputs: { DO: bloc(attente(0.1)) } }) }) }) }]);
  await page.click('#btnDemarrer');
  await attendre(150);
  assert.deepEqual((await page.evaluate(() => window.__tx)).filter((c) => c[0] === 'T'), ['T,8,262']);
  await attendre(500);
  assert.deepEqual((await page.evaluate(() => window.__tx)).filter((c) => c[0] === 'T'), ['T,8,262', 'T,8,0', 'T,8,31'], 'fréquence minimum 31 Hz');
  await page.click('#btnArreter');
  assert.equal((await page.evaluate(() => window.__tx)).filter((c) => c[0] === 'T').at(-1), 'T,8,0', 'le son est coupé à l\'arrêt');
  await page.evaluate(() => { window.iaArduino.state.writer = null; });
});

test("« arrêter le son » coupe la broche", async () => {
  const { page } = ctx;
  await nouveau(page);
  await charger(page, [{ type: 'evt_start', next: bloc({ type: 'son_freq', fields: { PIN: '8' }, inputs: { FREQ: nombre(440) }, next: bloc({ type: 'son_stop', fields: { PIN: '8' } }) }) }]);
  assert.match(await compiler(page), /out\.son\(8, 0\)/);
  await page.click('#btnDemarrer');
  assert.ok(await attendreFin(page));
  const l = (await lignes(page, /T,8,/)).map((x) => x.match(/T,8,\d+/)[0]);
  assert.deepEqual(l, ['T,8,440', 'T,8,0']);
});

test("les noms de messages sont retrouvés à l'ouverture d'un programme et proposés dans la liste", async () => {
  const { page } = ctx;
  await nouveau(page);
  await page.evaluate(() => window.iaArduino.chargerDonnees({ classes: [], blocs: { blocks: { languageVersion: 0, blocks: [
    { type: 'evt_message', fields: { MSG: 'bravo' }, x: 10, y: 10 }] } } }));
  const r = await page.evaluate(() => {
    const b = window.iaArduino.ws.getAllBlocks(false)[0];
    return { valeur: b.getFieldValue('MSG'), options: b.getField('MSG').getOptions().map((o) => o[0]) };
  });
  assert.equal(r.valeur, 'bravo');
  assert.ok(r.options.includes('message1') && r.options.includes('bravo') && r.options.includes('Nouveau message…'), r.options.join());
});

test("onglets « Listes » et « Mes blocs » : boutons et blocs proposés", async () => {
  const { page } = ctx;
  await nouveau(page);
  await page.click('.blocklyToolboxCategory >> nth=8');
  await attendre(500);
  assert.match(await page.evaluate(() => document.querySelector('.blocklyFlyout').textContent), /Créer une liste/);
  await page.evaluate(() => window.iaArduino.ws.createVariable('ma liste', 'Liste'));
  await page.click('.blocklyToolboxCategory >> nth=7');
  await page.click('.blocklyToolboxCategory >> nth=8');
  await attendre(500);
  const types = await page.evaluate(() => window.iaArduino.ws.getFlyout().getWorkspace().getTopBlocks().map((b) => b.type));
  for (const t of ['lst_ajouter', 'lst_supprimer', 'lst_vider', 'lst_inserer', 'lst_remplacer', 'lst_element', 'lst_longueur', 'lst_contient']) assert.ok(types.includes(t), t);
  await page.click('.blocklyToolboxCategory >> nth=9');
  await attendre(500);
  const proc = await page.evaluate(() => window.iaArduino.ws.getFlyout().getWorkspace().getTopBlocks().map((b) => b.type));
  assert.ok(proc.includes('procedures_defnoreturn') && proc.includes('procedures_defreturn'), proc.join());
  assert.deepEqual(ctx.erreurs, []);
});
