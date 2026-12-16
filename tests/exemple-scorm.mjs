// Fabrique exemples/lampe-a-bouton-scorm.zip : un exercice noté, prêt à déposer dans Moodle.
// Usage : npm run build puis node tests/exemple-scorm.mjs
import { copyFileSync, mkdirSync } from 'node:fs';
import { ouvrirPage, charger, attendre, nombre } from './helpers.mjs';

const prog = (suite) => ({ type: 'evt_start', x: 20, y: 20, next: { block: suite } });
const led = (pin, etat) => ({ type: 'ard_led', fields: { PIN: pin, ETAT: etat } });
const toujours = (dedans) => ({ type: 'ia_forever', inputs: { DO: { block: dedans } } });
const bouton = { type: 'logic_compare', fields: { OP: 'EQ' }, inputs: { A: { block: { type: 'ard_lire', fields: { PIN: '2' } } }, B: { block: { type: 'math_number', fields: { NUM: 1 } } } } };
const corrige = prog(toujours({ type: 'ctrl_si_sinon', inputs: { COND: { block: bouton }, DO: { block: led('13', '1') }, ELSE: { block: led('13', '0') } } }));

const { navigateur, page, erreurs } = await ouvrirPage();
try {
  await charger(page, corrige);
  await attendre(200);
  await page.evaluate(async () => {
    const app = window.iaArduino;
    const entrees = [{ t: 1, sorte: 'num', cible: '2', val: 1 }, { t: 2, sorte: 'num', cible: '2', val: 0 }, { t: 3, sorte: 'num', cible: '2', val: 1 }];
    const r = await app.simulerProgramme(entrees, 4);
    if (r.erreur) throw new Error(r.erreur);
    app.definirCriteres([
      { id: 'c1', type: 'execution', libelle: 'La LED 13 suit le bouton de la broche 2', points: 6, duree: 4, entrees, attendu: r.traces },
      { id: 'c2', type: 'blocs', libelle: 'Utiliser un bloc « si… sinon »', points: 2,
        motif: { type: 'ctrl_si_sinon' } },
      { id: 'c3', type: 'max', libelle: 'Programme court (10 blocs au plus)', points: 2, max: 10 }
    ]);
    app.definirTitre('La lampe à bouton');
  });
  await page.fill('#consigne', 'Branche un bouton sur la broche 2 et une LED sur la broche 13. Programme la carte pour que la LED soit allumée seulement tant que le bouton est appuyé. Clique sur « Vérifier » pour voir ta note.');
  await page.dispatchEvent('#consigne', 'input');
  // Programme de départ : seulement « quand le programme démarre ».
  await charger(page, { type: 'evt_start', x: 20, y: 20 });
  await attendre(200);
  await page.click('#btnPlus');
  await page.click('#btnExporter');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#btnExportScorm')]);
  mkdirSync(new URL('../exemples/', import.meta.url), { recursive: true });
  const dest = new URL('../exemples/lampe-a-bouton-scorm.zip', import.meta.url);
  copyFileSync(await dl.path(), dest);
  console.log('Fichier :', dl.suggestedFilename(), '->', decodeURIComponent(dest.pathname));
  if (erreurs.length) console.log('Erreurs de page :', erreurs);
} finally { await navigateur.close(); }
