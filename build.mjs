// Assemble la page unique dist/ia-arduino.html :
//   src/index.html + src/style.css + programme (morceaux de src/) + bibliothèques (node_modules) + firmware (.hex).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), 'utf8');
const echapperScript = (s) => s.replace(/<\/script/gi, '<\\/script');
const remplacer = (texte, marque, contenu) => {
  if (!texte.includes(marque)) throw new Error('Marque absente : ' + marque);
  return texte.split(marque).join(contenu); // split/join : pas d'interprétation des « $ »
};

const nm = './node_modules/';
const bibliotheques = {
  '/*__TF__*/': nm + '@tensorflow/tfjs/dist/tf.min.js',
  '/*__ZIP__*/': nm + 'jszip/dist/jszip.min.js',
  '/*__TM__*/': nm + '@teachablemachine/image/dist/teachablemachine-image.min.js',
  '/*__BLOCKLY__*/': nm + 'blockly/blockly_compressed.js',
  '/*__BLOCKS__*/': nm + 'blockly/blocks_compressed.js',
  '/*__JSGEN__*/': nm + 'blockly/javascript_compressed.js',
  '/*__FR__*/': nm + 'blockly/msg/fr.js'
};

const hex = lire('./firmware/ia_arduino_recepteur.hex').replace(/`/g, '');

// Bibliothèques de l'IA : absentes de la page légère « Arduino seul ».
const MARQUES_IA = ['/*__TF__*/', '/*__ZIP__*/', '/*__TM__*/'];
const { version } = JSON.parse(lire('./plateforme.json'));

// Le programme de la page, découpé par rôle. Les morceaux sont recollés DANS CET ORDRE à l'intérieur d'une
// seule fonction : ils partagent les mêmes variables, et certains doivent être définis avant d'autres.
// « etat.js » reste en tête (il photographie la page avant toute modification), « demarrage.js » en dernier.
const MORCEAUX = [
  'etat.js',
  'page/journal.js',
  'blocs/base.js',
  'cartes/arduino-uno/broches.js',
  'blocs/evenements.js',
  'blocs/controle.js',
  'blocs/operateurs.js',
  'blocs/variables.js',
  'blocs/entrees-sorties.js',
  'blocs/son.js',
  'blocs/ia.js',
  'blocs/boite-a-outils.js',
  'blocs/apparence.js',
  'blocs/espace.js',
  'blocs/listes-deroulantes.js',
  'programme/sorties.js',
  'communication/usb.js',
  'cartes/arduino-uno/televersement.js',
  'communication/usb-deconnexion.js',
  'ia/classes.js',
  'ia/webcam.js',
  'ia/modele.js',
  'programme/compilation.js',
  'programme/execution.js',
  'projet/exemples.js',
  'projet/export.js',
  'projet/etat-projet.js',
  'projet/nom.js',
  'projet/nouveau.js',
  'page/menus.js',
  'projet/brouillon.js',
  'page/boutons.js',
  'page/panneau.js',
  'page/mode.js',
  'projet/exercice.js',
  'cartes/virtuelle/simulateur.js',
  'evaluation/criteres-blocs.js',
  'evaluation/verification.js',
  'evaluation/bilan.js',
  'evaluation/editeur-criteres.js',
  'integration/paquet-scorm.js',
  'integration/scorm.js',
  'demarrage.js'
];
function programme() {
  const morceaux = MORCEAUX.map((f) => lire('./src/' + f));
  const nl = morceaux[0].includes('\r\n') ? '\r\n' : '\n';
  return '(function () {' + nl + "  'use strict';" + nl + nl + morceaux.join('') + '})();' + nl;
}

// « plateforme » : la barre commune et son branchement, seulement dans l'éditeur de la plateforme des profs.
// La page élève et les pages hors ligne n'en contiennent rien.
function scriptsPlateforme() {
  const branchement = remplacer(lire('./src/plateforme.js'), '__VERSION__', version);
  return [lire('./src/barre.js'), branchement].map(echapperScript).join('</script>\n<script>');
}

function assembler(sansIa, plateforme) {
  let p = lire('./src/index.html');
  if (sansIa) {
    p = remplacer(p, '<body>', '<body data-sans-ia>');
    p = remplacer(p, '<title>IA + Arduino — pilotage par webcam</title>', '<title>Arduino par blocs</title>');
  }
  p = remplacer(p, '/*__STYLE__*/', lire('./src/style.css'));
  for (const [marque, fichier] of Object.entries(bibliotheques)) {
    p = remplacer(p, marque, sansIa && MARQUES_IA.includes(marque) ? '' : echapperScript(lire(fichier)));
  }
  p = remplacer(p, '/*__APP__*/', echapperScript(remplacer(programme(), '__HEX__', hex)));
  return remplacer(p, '/*__PLATEFORME__*/', plateforme ? scriptsPlateforme() : '');
}

const page = assembler(false);
const legere = assembler(true);

mkdirSync(new URL('./dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('./dist/ia-arduino.html', import.meta.url), page);
console.log('dist/ia-arduino.html écrit (' + Math.round(page.length / 1024) + ' Ko)');

writeFileSync(new URL('./dist/arduino.html', import.meta.url), legere);
console.log('dist/arduino.html écrit (Arduino seul, sans IA : ' + Math.round(legere.length / 1024) + ' Ko)');

// Éditeur pour la plateforme des profs : la même page, avec la barre commune et l'adaptateur de la plateforme.
// dist/ia-arduino.html reste sans adaptateur : usage hors ligne, site personnel et page élève du lecteur.
const complete = assembler(false, true);
const iTete = complete.indexOf('<head>') + '<head>'.length;
if (iTete < '<head>'.length) throw new Error('<head> introuvable');
const editeur = complete.slice(0, iTete) + String.fromCharCode(10) + '<script src="/sginfo-adapter.js"></script>' + complete.slice(iTete);
writeFileSync(new URL('./dist/plateforme.html', import.meta.url), editeur);
console.log('dist/plateforme.html écrit (éditeur pour la plateforme des profs, version ' + version + ')');

// Dossier « site » : copie prête à déposer sur l'hébergement (OVH…), nommée index.html.
mkdirSync(new URL('./site/', import.meta.url), { recursive: true });
writeFileSync(new URL('./site/index.html', import.meta.url), page);
console.log('site/index.html écrit (copie à envoyer sur l\'hébergement)');

writeFileSync(new URL('./site/arduino.html', import.meta.url), legere);
console.log('site/arduino.html écrit (page « Arduino seul », à envoyer à côté de index.html)');
