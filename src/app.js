(function () {
  'use strict';

  /* ---------- Utilitaires ---------- */
  const $ = (id) => document.getElementById(id);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const encodeur = new TextEncoder();

  const state = {
    classes: [],        // classes du modèle (ou du mode test)
    connues: [],        // classes connues = modèle + classes déjà utilisées dans les blocs
    preds: {},          // probabilités 0..1 par classe
    top: '',
    model: null,
    testMode: false,
    analyse: false,
    occupe: false,
    derniere: 0,
    stream: null,
    port: null, writer: null, reader: null, lecture: null, deconnexionVoulue: false,
    lectures: {}, alerteLecture: false, running: false, frameFn: null, execution: 0, codeCourant: { starts: [], frame: '' }, idBoucle: 0, cleSauvegarde: 'ia-arduino-programme', exercice: null, exerciceEnEdition: null, titre: '', api: { disponible: false, connecte: false }, modeleUrl: '', cameraPerdue: false, enRelance: false, derniereCamera: null, minuterieCamera: null, codeDemarrage: '', codeImage: '',
    cache: {},
    vars: {}, chrono0: Date.now(), messages: ['message1'], ex: null, numPile: 100,
    mode: 'ia'          // 'ia' (IA + Arduino) ou 'arduino' (Arduino seul)
  };

  /* ---------- Journal et puces ---------- */
  function journal(msg, type) {
    const zone = $('journal');
    const ligne = document.createElement('div');
    ligne.className = type || 'info';
    const h = new Date();
    const hh = String(h.getHours()).padStart(2, '0') + ':' + String(h.getMinutes()).padStart(2, '0') + ':' + String(h.getSeconds()).padStart(2, '0');
    ligne.textContent = hh + '  ' + msg;
    zone.appendChild(ligne);
    while (zone.children.length > 120) zone.removeChild(zone.firstChild);
    zone.scrollTop = zone.scrollHeight;
    if (type === 'err') $('journalDetails').open = true;   // une erreur ouvre le journal
  }
  function puce(id, texte, classe) {
    const e = $(id);
    e.textContent = texte;
    e.className = 'puce' + (classe ? ' ' + classe : '');
  }
  function alerte(texte) {
    const a = $('alerte');
    if (texte) { a.textContent = texte; a.style.display = 'block'; } else { a.style.display = 'none'; }
  }

  /* ---------- Blocs : définitions ---------- */
  const Blockly = window.Blockly;
  const JSNS = window.javascript || { javascriptGenerator: Blockly.JavaScript, Order: Blockly.JavaScript };
  const G = JSNS.javascriptGenerator;
  const O = JSNS.Order;

  function optionsClasses() {
    return state.connues.length ? state.connues.map((c) => [c, c]) : [['(charger un modèle)', '']];
  }
  const BROCHES = [];
  for (let n = 2; n <= 13; n++) BROCHES.push(['D' + n, String(n)]);
  // A0 à A5 = broches 14 à 19 : elles servent aussi d'entrées/sorties numériques.
  const BROCHES_ANA = [];
  for (let n = 0; n <= 5; n++) BROCHES_ANA.push(['A' + n, String(14 + n)]);
  BROCHES_ANA.forEach((b) => BROCHES.push(b));
  const BROCHES_PWM = [3, 5, 6, 9, 10, 11].map((n) => ['D' + n, String(n)]);

  Blockly.Blocks['evt_start'] = {
    init: function () {
      this.appendDummyInput().appendField('quand le programme démarre');
      this.setNextStatement(true);
      this.setStyle('ev_blocks');
      this.setTooltip("Les blocs placés dessous sont exécutés une seule fois quand tu cliques sur Démarrer. Tu peux y mettre un bloc « répéter indéfiniment ».");
    }
  };
  // Ancien bloc « à chaque image de la webcam » : plus proposé, mais les anciens programmes l'utilisent encore.
  Blockly.Blocks['ia_hat'] = {
    init: function () {
      this.appendDummyInput().appendField('à chaque image de la webcam');
      this.appendStatementInput('DO');
      this.setStyle('ev_blocks');
      this.setTooltip("Tout ce qui est dans ce bloc est exécuté à chaque fois que l'IA analyse une image.");
    }
  };
  Blockly.Blocks['ia_start'] = {
    init: function () {
      this.appendDummyInput().appendField('au démarrage');
      this.appendStatementInput('DO');
      this.setStyle('ev_blocks');
      this.setTooltip("Ce qui est dans ce bloc est exécuté une seule fois quand tu cliques sur Démarrer. Tu peux y mettre un bloc « répéter pour toujours ».");
    }
  };
  /* Blocs de contrôle à nous : l'étiquette est toujours AVANT le trou (jamais dans le bras du « C »),
     ce qui garde le retrait des blocs intérieurs petit. */
  Blockly.Blocks['ctrl_si'] = {
    init: function () {
      this.appendValueInput('COND').setCheck('Boolean').appendField('si');
      this.appendDummyInput().appendField('alors');
      this.setInputsInline(true);
      this.appendStatementInput('DO');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('ct_blocks');
      this.setTooltip('Exécute les blocs à l\'intérieur seulement si la condition est vraie.');
    }
  };
  Blockly.Blocks['ctrl_si_sinon'] = {
    init: function () {
      this.appendValueInput('COND').setCheck('Boolean').appendField('si');
      this.appendDummyInput().appendField('alors');
      this.setInputsInline(true);
      this.appendStatementInput('DO');
      this.appendDummyInput('SINON').appendField('sinon');
      this.appendStatementInput('ELSE');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('ct_blocks');
      this.setTooltip('Si la condition est vraie, exécute les premiers blocs ; sinon, exécute les blocs de « sinon ».');
    }
  };
  Blockly.Blocks['ctrl_repeter'] = {
    init: function () {
      this.appendValueInput('TIMES').setCheck('Number').appendField('répéter');
      this.appendDummyInput().appendField('fois');
      this.setInputsInline(true);
      this.appendStatementInput('DO');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('ct_blocks');
      this.setTooltip('Répète les blocs à l\'intérieur le nombre de fois indiqué.');
    }
  };
  Blockly.Blocks['ctrl_tant_que'] = {
    init: function () {
      this.appendValueInput('COND').setCheck('Boolean').appendField('répéter tant que');
      this.setInputsInline(true);
      this.appendStatementInput('DO');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('ct_blocks');
      this.setTooltip('Répète les blocs à l\'intérieur tant que la condition est vraie.');
    }
  };
  Blockly.Blocks['ia_forever'] = {
    init: function () {
      this.appendDummyInput().appendField('répéter indéfiniment');
      this.appendStatementInput('DO');
      this.setPreviousStatement(true);
      this.setStyle('ct_blocks');
      this.setTooltip("Répète les blocs à l'intérieur sans jamais s'arrêter (jusqu'à ce que tu cliques sur Arrêter).");
    }
  };
  Blockly.Blocks['ctrl_attendre_jusqua'] = {
    init: function () {
      this.appendValueInput('COND').setCheck('Boolean').appendField('attendre jusqu\'à ce que');
      this.setInputsInline(true);
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('ct_blocks');
      this.setTooltip('Fait une pause tant que la condition est fausse, puis passe au bloc suivant.');
    }
  };
  Blockly.Blocks['ctrl_repeter_jusqua'] = {
    init: function () {
      this.appendValueInput('COND').setCheck('Boolean').appendField('répéter jusqu\'à ce que');
      this.setInputsInline(true);
      this.appendStatementInput('DO');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('ct_blocks');
      this.setTooltip('Répète les blocs à l\'intérieur jusqu\'à ce que la condition devienne vraie.');
    }
  };
  Blockly.Blocks['ctrl_stop'] = {
    init: function () {
      this.appendDummyInput()
        .appendField('arrêter')
        .appendField(new Blockly.FieldDropdown([['tout', 'TOUT'], ['ce script', 'CE'], ['les autres scripts', 'AUTRES']]), 'QUOI');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('ct_blocks');
      this.setTooltip("« tout » arrête le programme ; « ce script » arrête seulement la pile de blocs où se trouve ce bloc ; « les autres scripts » arrête toutes les autres piles (par exemple l'autre « quand le programme démarre »).");
    }
  };
  /* Messages : liste déroulante des noms déjà utilisés + « Nouveau message… ». */
  function ajouterMessages(liste) {
    liste.forEach((m) => { if (m && !state.messages.includes(m)) state.messages.push(m); });
  }
  function champMessage() {
    return new Blockly.FieldDropdown(
      () => state.messages.map((m) => [m, m]).concat([['Nouveau message…', '__NEW__']]),
      (v) => {
        if (v !== '__NEW__') return v;
        const n = (window.prompt('Nom du nouveau message :', '') || '').trim();
        if (!n) return null;
        ajouterMessages([n]);
        return n;
      });
  }
  Blockly.Blocks['evt_message'] = {
    init: function () {
      this.appendDummyInput().appendField('quand je reçois').appendField(champMessage(), 'MSG');
      this.setNextStatement(true);
      this.setStyle('ev_blocks');
      this.setTooltip("Les blocs placés dessous sont exécutés chaque fois que le message est envoyé (par le bloc « envoyer le message »).");
    }
  };
  Blockly.Blocks['evt_quand'] = {
    init: function () {
      this.appendValueInput('COND').setCheck('Boolean').appendField('quand');
      this.setInputsInline(true);
      this.setNextStatement(true);
      this.setStyle('ev_blocks');
      this.setTooltip("Surveille la condition : les blocs dessous sont exécutés chaque fois qu'elle passe de « faux » à « vrai ».");
    }
  };
  Blockly.Blocks['evt_broche'] = {
    init: function () {
      this.appendDummyInput()
        .appendField('quand la broche')
        .appendField(new Blockly.FieldDropdown(BROCHES), 'PIN')
        .appendField('passe à')
        .appendField(new Blockly.FieldDropdown([['haut', '1'], ['bas', '0']]), 'ETAT');
      this.setNextStatement(true);
      this.setStyle('ev_blocks');
      this.setTooltip("Surveille la broche (un bouton, par exemple) : les blocs dessous sont exécutés chaque fois qu'elle change pour l'état choisi.");
    }
  };
  Blockly.Blocks['evt_envoyer'] = {
    init: function () {
      this.appendDummyInput().appendField('envoyer le message').appendField(champMessage(), 'MSG');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('ev_blocks');
      this.setTooltip("Déclenche tous les blocs « quand je reçois » de ce message, puis continue sans attendre.");
    }
  };
  Blockly.Blocks['evt_envoyer_attendre'] = {
    init: function () {
      this.appendDummyInput().appendField('envoyer le message').appendField(champMessage(), 'MSG').appendField('et attendre');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('ev_blocks');
      this.setTooltip("Déclenche les blocs « quand je reçois » de ce message et attend qu'ils aient fini avant de continuer.");
    }
  };
  /* Texte */
  Blockly.Blocks['txt_assembler'] = {
    init: function () {
      this.appendValueInput('A').appendField('assembler');
      this.appendValueInput('B').appendField('et');
      this.setInputsInline(true);
      this.setOutput(true, 'String');
      this.setStyle('op_blocks');
      this.setTooltip('Colle deux textes (ou nombres) l\'un derrière l\'autre.');
    }
  };
  Blockly.Blocks['txt_longueur'] = {
    init: function () {
      this.appendValueInput('T').appendField('longueur de');
      this.setInputsInline(true);
      this.setOutput(true, 'Number');
      this.setStyle('op_blocks');
      this.setTooltip('Le nombre de caractères du texte.');
    }
  };
  Blockly.Blocks['txt_lettre'] = {
    init: function () {
      this.appendValueInput('N').setCheck('Number').appendField('lettre');
      this.appendValueInput('T').appendField('de');
      this.setInputsInline(true);
      this.setOutput(true, 'String');
      this.setStyle('op_blocks');
      this.setTooltip('La lettre numéro n du texte (la première est la numéro 1). Vide si elle n\'existe pas.');
    }
  };
  Blockly.Blocks['txt_contient'] = {
    init: function () {
      this.appendValueInput('T');
      this.appendValueInput('U').appendField('contient');
      this.setInputsInline(true);
      this.setOutput(true, 'Boolean');
      this.setStyle('op_blocks');
      this.setTooltip('Vrai si le premier texte contient le second.');
    }
  };
  /* Listes : une liste est une variable de type « Liste » (créée par le bouton « Créer une liste ») ; les positions commencent à 1. */
  const champListe = () => new Blockly.FieldVariable(null, null, ['Liste'], 'Liste');
  Blockly.Blocks['lst_ajouter'] = {
    init: function () {
      this.appendValueInput('X').appendField('ajouter');
      this.appendDummyInput().appendField('à').appendField(champListe(), 'VAR');
      this.setInputsInline(true);
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('li_blocks');
      this.setTooltip('Ajoute un élément à la fin de la liste.');
    }
  };
  Blockly.Blocks['lst_supprimer'] = {
    init: function () {
      this.appendValueInput('N').setCheck('Number').appendField('supprimer l\'élément');
      this.appendDummyInput().appendField('de').appendField(champListe(), 'VAR');
      this.setInputsInline(true);
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('li_blocks');
      this.setTooltip('Retire l\'élément à cette position (la première est la numéro 1).');
    }
  };
  Blockly.Blocks['lst_vider'] = {
    init: function () {
      this.appendDummyInput().appendField('supprimer tous les éléments de').appendField(champListe(), 'VAR');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('li_blocks');
      this.setTooltip('Vide la liste.');
    }
  };
  Blockly.Blocks['lst_inserer'] = {
    init: function () {
      this.appendValueInput('X').appendField('insérer');
      this.appendValueInput('N').setCheck('Number').appendField('en position');
      this.appendDummyInput().appendField('de').appendField(champListe(), 'VAR');
      this.setInputsInline(true);
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('li_blocks');
      this.setTooltip('Glisse un élément à cette position ; les suivants sont décalés.');
    }
  };
  Blockly.Blocks['lst_remplacer'] = {
    init: function () {
      this.appendValueInput('N').setCheck('Number').appendField('remplacer l\'élément');
      this.appendDummyInput().appendField('de').appendField(champListe(), 'VAR');
      this.appendValueInput('X').appendField('par');
      this.setInputsInline(true);
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('li_blocks');
      this.setTooltip('Change la valeur de l\'élément à cette position.');
    }
  };
  Blockly.Blocks['lst_element'] = {
    init: function () {
      this.appendValueInput('N').setCheck('Number').appendField('élément');
      this.appendDummyInput().appendField('de').appendField(champListe(), 'VAR');
      this.setInputsInline(true);
      this.setOutput(true, null);
      this.setStyle('li_blocks');
      this.setTooltip('La valeur de l\'élément à cette position (vide s\'il n\'existe pas).');
    }
  };
  Blockly.Blocks['lst_longueur'] = {
    init: function () {
      this.appendDummyInput().appendField('longueur de').appendField(champListe(), 'VAR');
      this.setOutput(true, 'Number');
      this.setStyle('li_blocks');
      this.setTooltip('Le nombre d\'éléments de la liste.');
    }
  };
  Blockly.Blocks['lst_contient'] = {
    init: function () {
      this.appendDummyInput().appendField(champListe(), 'VAR');
      this.appendValueInput('X').appendField('contient');
      this.setInputsInline(true);
      this.setOutput(true, 'Boolean');
      this.setStyle('li_blocks');
      this.setTooltip('Vrai si la liste contient cet élément.');
    }
  };
  /* Son : un buzzer branché sur une broche (le bloc « jouer la note » attend la fin de la note). */
  const NOTES = [['Do4', 262], ['Ré4', 294], ['Mi4', 330], ['Fa4', 349], ['Sol4', 392], ['La4', 440], ['Si4', 494],
    ['Do5', 523], ['Ré5', 587], ['Mi5', 659], ['Fa5', 698], ['Sol5', 784], ['La5', 880], ['Si5', 988], ['Do6', 1047]]
    .map(([n, f]) => [n, String(f)]);
  Blockly.Blocks['son_note'] = {
    init: function () {
      this.appendDummyInput()
        .appendField('jouer la note')
        .appendField(new Blockly.FieldDropdown(NOTES), 'NOTE')
        .appendField('sur la broche')
        .appendField(new Blockly.FieldDropdown(BROCHES), 'PIN');
      this.appendValueInput('DUREE').setCheck('Number').appendField('pendant');
      this.appendDummyInput().appendField('secondes');
      this.setInputsInline(true);
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('so_blocks');
      this.setTooltip("Joue la note sur un buzzer, attend la fin de la note, puis coupe le son. Attention : le son empêche la sortie PWM sur les broches 3 et 11.");
    }
  };
  Blockly.Blocks['son_freq'] = {
    init: function () {
      this.appendDummyInput().appendField('jouer sur la broche').appendField(new Blockly.FieldDropdown(BROCHES), 'PIN');
      this.appendValueInput('FREQ').setCheck('Number').appendField('la fréquence');
      this.appendDummyInput().appendField('Hz');
      this.setInputsInline(true);
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('so_blocks');
      this.setTooltip("Joue un son de cette fréquence (en hertz, de 31 à 20000) jusqu'au bloc « arrêter le son » ou jusqu'à un autre son.");
    }
  };
  Blockly.Blocks['son_stop'] = {
    init: function () {
      this.appendDummyInput().appendField('arrêter le son de la broche').appendField(new Blockly.FieldDropdown(BROCHES), 'PIN');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('so_blocks');
      this.setTooltip('Coupe le buzzer.');
    }
  };
  Blockly.Blocks['ia_wait'] = {
    init: function () {
      this.appendValueInput('SEC').setCheck('Number').appendField('attendre');
      this.appendDummyInput().appendField('secondes');
      this.setInputsInline(true);
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('ct_blocks');
      this.setTooltip('Fait une pause avant de passer au bloc suivant.');
    }
  };
  Blockly.Blocks['ia_reconnait'] = {
    init: function () {
      this.appendDummyInput()
        .appendField("l'IA reconnaît")
        .appendField(new Blockly.FieldDropdown(optionsClasses), 'CLASSE')
        .appendField('à plus de')
        .appendField(new Blockly.FieldNumber(80, 1, 100, 1), 'SEUIL')
        .appendField('%');
      this.setOutput(true, 'Boolean');
      this.setStyle('ia_blocks');
      this.setTooltip("Vrai si la confiance de l'IA pour cette classe dépasse le seuil.");
    }
  };
  Blockly.Blocks['ia_confiance'] = {
    init: function () {
      this.appendDummyInput()
        .appendField('confiance de')
        .appendField(new Blockly.FieldDropdown(optionsClasses), 'CLASSE')
        .appendField('(en %)');
      this.setOutput(true, 'Number');
      this.setStyle('ia_blocks');
      this.setTooltip("Nombre entre 0 et 100 : la confiance de l'IA pour cette classe.");
    }
  };
  Blockly.Blocks['ia_top'] = {
    init: function () {
      this.appendDummyInput().appendField('classe la plus probable');
      this.setOutput(true, 'String');
      this.setStyle('ia_blocks');
      this.setTooltip("Le nom de la classe que l'IA juge la plus probable.");
    }
  };
  Blockly.Blocks['ard_led'] = {
    init: function () {
      this.appendDummyInput()
        .appendField('mettre la broche')
        .appendField(new Blockly.FieldDropdown(BROCHES), 'PIN')
        .appendField('à')
        .appendField(new Blockly.FieldDropdown([['haut', '1'], ['bas', '0']]), 'ETAT');
      this.setInputsInline(true);
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('ar_blocks');
      this.setTooltip("Met la broche à l'état haut (1 = 5 V, LED allumée) ou à l'état bas (0 = 0 V, LED éteinte).");
    }
  };
  Blockly.Blocks['ard_lire'] = {
    init: function () {
      this.appendDummyInput()
        .appendField("lire l'état de la broche")
        .appendField(new Blockly.FieldDropdown(BROCHES), 'PIN');
      this.setOutput(true, null);
      this.setStyle('ar_blocks');
      this.setTooltip("Lit la broche : 1 si elle est à l'état haut (5 V), 0 si elle est à l'état bas (0 V). Utile pour un bouton ou un capteur.");
    }
  };
  Blockly.Blocks['ard_mode'] = {
    init: function () {
      this.appendDummyInput()
        .appendField('régler la broche')
        .appendField(new Blockly.FieldDropdown(BROCHES), 'PIN')
        .appendField('en')
        .appendField(new Blockly.FieldDropdown([['entrée', '0'], ['entrée avec pull-up', '1'], ['sortie', '2']]), 'MODE');
      this.setInputsInline(true);
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('ar_blocks');
      this.setTooltip("Choisit le rôle de la broche : « entrée » pour lire un capteur, « entrée avec pull-up » pour un bouton relié à la masse (GND) : la lecture vaut alors 1 bouton relâché et 0 bouton appuyé, « sortie » pour piloter une LED.");
    }
  };
  Blockly.Blocks['ard_analog'] = {
    init: function () {
      this.appendDummyInput()
        .appendField('lire la broche analogique')
        .appendField(new Blockly.FieldDropdown(BROCHES_ANA), 'PIN');
      this.setOutput(true, 'Number');
      this.setStyle('ar_blocks');
      this.setTooltip('Lit une tension entre 0 V et 5 V : renvoie un nombre de 0 à 1023. Utile pour un capteur de lumière, un potentiomètre...');
    }
  };
  Blockly.Blocks['cap_chrono'] = {
    init: function () {
      this.appendDummyInput().appendField('chronomètre (s)');
      this.setOutput(true, 'Number');
      this.setStyle('cp_blocks');
      this.setTooltip('Le nombre de secondes écoulées depuis le démarrage du programme (ou depuis la dernière remise à zéro).');
    }
  };
  Blockly.Blocks['cap_raz_chrono'] = {
    init: function () {
      this.appendDummyInput().appendField('remettre le chronomètre à zéro');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('cp_blocks');
      this.setTooltip('Le chronomètre repart de 0.');
    }
  };
  Blockly.Blocks['op_map'] = {
    init: function () {
      this.appendValueInput('X').setCheck('Number').appendField('convertir');
      this.appendValueInput('A').setCheck('Number').appendField('de');
      this.appendValueInput('B').setCheck('Number').appendField('à');
      this.appendValueInput('C').setCheck('Number').appendField('vers');
      this.appendValueInput('D').setCheck('Number').appendField('à');
      this.setInputsInline(true);
      this.setOutput(true, 'Number');
      this.setStyle('op_blocks');
      this.setTooltip("Change d'échelle : par exemple, un capteur qui donne de 0 à 1023 devient un angle de servomoteur de 0 à 180.");
    }
  };
  Blockly.Blocks['ard_servo'] = {
    init: function () {
      this.appendValueInput('ANGLE').setCheck('Number')
        .appendField('servomoteur broche')
        .appendField(new Blockly.FieldDropdown(BROCHES), 'PIN')
        .appendField(': angle');
      this.appendDummyInput().appendField('°');
      this.setInputsInline(true);
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('ar_blocks');
      this.setTooltip("Place le servomoteur à l'angle voulu (de 0 à 180 degrés).");
    }
  };
  Blockly.Blocks['ard_pwm'] = {
    init: function () {
      this.appendValueInput('VAL').setCheck('Number')
        .appendField('sortie PWM broche')
        .appendField(new Blockly.FieldDropdown(BROCHES_PWM), 'PIN')
        .appendField(': valeur');
      this.appendDummyInput().appendField('(0 à 255)');
      this.setInputsInline(true);
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('ar_blocks');
      this.setTooltip("Règle une luminosité ou une vitesse de moteur : 0 = arrêt, 255 = maximum. Broches PWM : 3, 5, 6, 9, 10, 11.");
    }
  };
  Blockly.Blocks['ia_journal'] = {
    init: function () {
      this.appendValueInput('TEXT').appendField('écrire dans le journal');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('ar_blocks');
      this.setTooltip('Affiche un message dans le journal, utile pour comprendre ce que fait le programme.');
    }
  };

  /* ---------- Blocs : génération du code ---------- */
  G.INFINITE_LOOP_TRAP = 'await out.tick();\n';
  G.forBlock['evt_start'] = function () { return ''; };
  G.forBlock['ia_hat'] = function () { return ''; };
  G.forBlock['ia_start'] = function () { return ''; };
  G.forBlock['ctrl_si'] = function (b, g) {
    return 'if (' + (g.valueToCode(b, 'COND', O.NONE) || 'false') + ') {\n' + g.statementToCode(b, 'DO') + '}\n';
  };
  G.forBlock['ctrl_si_sinon'] = function (b, g) {
    return 'if (' + (g.valueToCode(b, 'COND', O.NONE) || 'false') + ') {\n' + g.statementToCode(b, 'DO') + '} else {\n' + g.statementToCode(b, 'ELSE') + '}\n';
  };
  G.forBlock['ctrl_repeter'] = function (b, g) {
    return 'for (let _i = 0, _n = Number(' + (g.valueToCode(b, 'TIMES', O.NONE) || '0') + ') || 0; _i < _n; _i++) {\n' + g.addLoopTrap(g.statementToCode(b, 'DO'), b) + '}\n';
  };
  G.forBlock['ctrl_tant_que'] = function (b, g) {
    return 'while (' + (g.valueToCode(b, 'COND', O.NONE) || 'false') + ') {\n' + g.addLoopTrap(g.statementToCode(b, 'DO'), b) + '}\n';
  };
  G.forBlock['ia_forever'] = function (b, g) {
    return 'while (true) {\n' + g.addLoopTrap(g.statementToCode(b, 'DO'), b) + '}\n';
  };
  G.forBlock['ctrl_attendre_jusqua'] = function (b, g) {
    return 'while (!(' + (g.valueToCode(b, 'COND', O.NONE) || 'false') + ')) {\n' + G.INFINITE_LOOP_TRAP + '}\n';
  };
  G.forBlock['ctrl_repeter_jusqua'] = function (b, g) {
    return 'while (!(' + (g.valueToCode(b, 'COND', O.NONE) || 'false') + ')) {\n' + g.addLoopTrap(g.statementToCode(b, 'DO'), b) + '}\n';
  };
  G.forBlock['ctrl_stop'] = function (b) {
    const q = b.getFieldValue('QUOI');
    if (q === 'CE') return 'return;\n';
    if (q === 'AUTRES') return 'out.autres();\n';
    return 'await out.arretTout();\n';
  };
  // Variables : stockées dans l'objet « v » partagé par toutes les piles de blocs (valeur 0 tant qu'on n'a rien rangé dedans).
  const nomVariable = (b) => {
    const v = b.workspace.getVariableById(b.getFieldValue('VAR'));
    return JSON.stringify(v ? v.name : '');
  };
  // Dans un « mes blocs », les paramètres sont des variables locales (_p0, _p1...) ; les autres variables sont globales.
  const refVariable = (b) => {
    const v = b.workspace.getVariableById(b.getFieldValue('VAR'));
    const racine = b.getRootBlock();
    if (v && racine && /^procedures_def/.test(racine.type)) {
      const i = racine.getVars().indexOf(v.name);
      if (i >= 0) return '_p' + i;
    }
    return 'v[' + nomVariable(b) + ']';
  };
  G.forBlock['variables_get'] = function (b) { return ['(' + refVariable(b) + ' ?? 0)', O.ATOMIC]; };
  G.forBlock['variables_set'] = function (b, g) {
    return refVariable(b) + ' = ' + (g.valueToCode(b, 'VALUE', O.NONE) || '0') + ';\n';
  };
  G.forBlock['math_change'] = function (b, g) {
    const n = refVariable(b);
    return n + ' = (Number(' + n + ') || 0) + (Number(' + (g.valueToCode(b, 'DELTA', O.NONE) || '0') + ') || 0);\n';
  };
  // « Mes blocs » : fonctions asynchrones rangées dans l'objet P, définies au début de chaque pile (elles voient donc « out » et « v »).
  const defProcedure = (b, g, retour) => {
    const params = b.getVars().map((_, i) => '_p' + i).join(', ');
    let corps = g.statementToCode(b, 'STACK');
    if (retour) corps += '  return ' + (g.valueToCode(b, 'RETURN', O.NONE) || 'null') + ';\n';
    return 'P[' + JSON.stringify(b.getFieldValue('NAME')) + '] = async function (' + params + ') {\n' + corps + '};\n';
  };
  G.forBlock['procedures_defnoreturn'] = function (b, g) { return defProcedure(b, g, false); };
  G.forBlock['procedures_defreturn'] = function (b, g) { return defProcedure(b, g, true); };
  const appelProcedure = (b, g) => {
    const nom = JSON.stringify(b.getFieldValue('NAME'));
    const args = (b.arguments_ || []).map((_, i) => g.valueToCode(b, 'ARG' + i, O.NONE) || 'null').join(', ');
    return '(await (P[' + nom + '] || out.procManquante(' + nom + '))(' + args + '))';
  };
  G.forBlock['procedures_callnoreturn'] = function (b, g) { return appelProcedure(b, g) + ';\n'; };
  G.forBlock['procedures_callreturn'] = function (b, g) { return [appelProcedure(b, g), O.ATOMIC]; };
  G.forBlock['procedures_ifreturn'] = function (b, g) {
    const valeur = b.hasReturnValue_ ? (g.valueToCode(b, 'VALUE', O.NONE) || 'null') : '';
    return 'if (' + (g.valueToCode(b, 'CONDITION', O.NONE) || 'false') + ') {\n  return ' + valeur + ';\n}\n';
  };
  // Messages et événements : les « chapeaux » sont rassemblés par compiler().
  G.forBlock['evt_message'] = function () { return ''; };
  G.forBlock['evt_quand'] = function () { return ''; };
  G.forBlock['evt_broche'] = function () { return ''; };
  G.forBlock['evt_envoyer'] = function (b) { return 'out.envoyer(' + JSON.stringify(b.getFieldValue('MSG')) + ');\n'; };
  G.forBlock['evt_envoyer_attendre'] = function (b) { return 'await out.envoyerEtAttendre(' + JSON.stringify(b.getFieldValue('MSG')) + ');\n'; };
  // Texte
  const deux = (b, g, n, d) => g.valueToCode(b, n, O.NONE) || d;
  G.forBlock['txt_assembler'] = function (b, g) { return ['(String(' + deux(b, g, 'A', "''") + ') + String(' + deux(b, g, 'B', "''") + '))', O.ATOMIC]; };
  G.forBlock['txt_longueur'] = function (b, g) { return ['String(' + deux(b, g, 'T', "''") + ').length', O.MEMBER]; };
  G.forBlock['txt_lettre'] = function (b, g) { return ['out.lettre(' + deux(b, g, 'N', '1') + ', ' + deux(b, g, 'T', "''") + ')', O.FUNCTION_CALL]; };
  G.forBlock['txt_contient'] = function (b, g) { return ['String(' + deux(b, g, 'T', "''") + ').includes(String(' + deux(b, g, 'U', "''") + '))', O.FUNCTION_CALL]; };
  // Listes : tableaux rangés dans « v », à partir de la position 1.
  G.forBlock['lst_ajouter'] = function (b, g) { return 'out.liste(v, ' + nomVariable(b) + ').push(' + deux(b, g, 'X', "''") + ');\n'; };
  G.forBlock['lst_supprimer'] = function (b, g) { return 'out.lSupprimer(v, ' + nomVariable(b) + ', ' + deux(b, g, 'N', '1') + ');\n'; };
  G.forBlock['lst_vider'] = function (b) { return 'out.liste(v, ' + nomVariable(b) + ').length = 0;\n'; };
  G.forBlock['lst_inserer'] = function (b, g) { return 'out.lInserer(v, ' + nomVariable(b) + ', ' + deux(b, g, 'N', '1') + ', ' + deux(b, g, 'X', "''") + ');\n'; };
  G.forBlock['lst_remplacer'] = function (b, g) { return 'out.lRemplacer(v, ' + nomVariable(b) + ', ' + deux(b, g, 'N', '1') + ', ' + deux(b, g, 'X', "''") + ');\n'; };
  G.forBlock['lst_element'] = function (b, g) { return ['out.lElement(v, ' + nomVariable(b) + ', ' + deux(b, g, 'N', '1') + ')', O.FUNCTION_CALL]; };
  G.forBlock['lst_longueur'] = function (b) { return ['out.liste(v, ' + nomVariable(b) + ').length', O.MEMBER]; };
  G.forBlock['lst_contient'] = function (b, g) { return ['out.liste(v, ' + nomVariable(b) + ').some((e) => String(e) === String(' + deux(b, g, 'X', "''") + '))', O.FUNCTION_CALL]; };
  // Son
  G.forBlock['son_note'] = function (b, g) {
    return 'await out.note(' + Number(b.getFieldValue('PIN')) + ', ' + Number(b.getFieldValue('NOTE')) + ', ' + deux(b, g, 'DUREE', '0.5') + ');\n';
  };
  G.forBlock['son_freq'] = function (b, g) { return 'out.son(' + Number(b.getFieldValue('PIN')) + ', ' + deux(b, g, 'FREQ', '440') + ');\n'; };
  G.forBlock['son_stop'] = function (b) { return 'out.son(' + Number(b.getFieldValue('PIN')) + ', 0);\n'; };
  G.forBlock['math_random_int'] = function (b, g) {
    return ['out.alea(' + (g.valueToCode(b, 'FROM', O.NONE) || '0') + ', ' + (g.valueToCode(b, 'TO', O.NONE) || '0') + ')', O.FUNCTION_CALL];
  };
  G.forBlock['op_map'] = function (b, g) {
    const c = (n, d) => g.valueToCode(b, n, O.NONE) || d;
    return ['out.map(' + c('X', '0') + ', ' + c('A', '0') + ', ' + c('B', '1023') + ', ' + c('C', '0') + ', ' + c('D', '255') + ')', O.FUNCTION_CALL];
  };
  G.forBlock['ard_mode'] = function (b) {
    return 'out.mode(' + Number(b.getFieldValue('PIN')) + ', ' + Number(b.getFieldValue('MODE')) + ');\n';
  };
  G.forBlock['ard_analog'] = function (b) {
    return ['await out.readAnalog(' + Number(b.getFieldValue('PIN')) + ')', O.AWAIT !== undefined ? O.AWAIT : O.FUNCTION_CALL];
  };
  G.forBlock['cap_chrono'] = function () { return ['out.chrono()', O.FUNCTION_CALL]; };
  G.forBlock['cap_raz_chrono'] = function () { return 'out.razChrono();\n'; };
  G.forBlock['ia_wait'] = function (b, g) {
    return 'await out.wait(' + (g.valueToCode(b, 'SEC', O.NONE) || '1') + ');\n';
  };
  G.forBlock['ia_reconnait'] = function (b) {
    return ['ai.is(' + JSON.stringify(b.getFieldValue('CLASSE')) + ', ' + Number(b.getFieldValue('SEUIL')) + ')', O.FUNCTION_CALL];
  };
  G.forBlock['ia_confiance'] = function (b) {
    return ['ai.conf(' + JSON.stringify(b.getFieldValue('CLASSE')) + ')', O.FUNCTION_CALL];
  };
  G.forBlock['ia_top'] = function () { return ['ai.top()', O.FUNCTION_CALL]; };
  G.forBlock['ard_led'] = function (b) {
    return 'out.led(' + Number(b.getFieldValue('PIN')) + ', ' + Number(b.getFieldValue('ETAT')) + ');\n';
  };
  G.forBlock['ard_lire'] = function (b) {
    return ['await out.read(' + Number(b.getFieldValue('PIN')) + ')', O.AWAIT !== undefined ? O.AWAIT : O.FUNCTION_CALL];
  };
  G.forBlock['ard_servo'] = function (b, g) {
    return 'out.servo(' + Number(b.getFieldValue('PIN')) + ', ' + (g.valueToCode(b, 'ANGLE', O.NONE) || '90') + ');\n';
  };
  G.forBlock['ard_pwm'] = function (b, g) {
    return 'out.pwm(' + Number(b.getFieldValue('PIN')) + ', ' + (g.valueToCode(b, 'VAL', O.NONE) || '0') + ');\n';
  };
  G.forBlock['ia_journal'] = function (b, g) {
    return 'out.log(String(' + (g.valueToCode(b, 'TEXT', O.NONE) || "''") + '));\n';
  };

  /* ---------- Blocs : espace de travail ---------- */
  const nombreAvecDefaut = (type, valeur) => ({ shadow: { type: 'math_number', fields: { NUM: valeur } } });
  const texteAvecDefaut = (t) => ({ shadow: { type: 'text', fields: { TEXT: t } } });
  const boite = {
    kind: 'categoryToolbox',
    contents: [
      { kind: 'category', name: 'Événements', colour: '#F5B800', contents: [
        { kind: 'block', type: 'evt_start' },
        { kind: 'block', type: 'evt_message' },
        { kind: 'block', type: 'evt_envoyer' },
        { kind: 'block', type: 'evt_envoyer_attendre' },
        { kind: 'block', type: 'evt_quand' },
        { kind: 'block', type: 'evt_broche' }] },
      { kind: 'category', name: 'Contrôle', colour: '#F28C28', contents: [
        { kind: 'block', type: 'ia_forever' },
        { kind: 'block', type: 'ctrl_repeter', inputs: { TIMES: nombreAvecDefaut('math_number', 10) } },
        { kind: 'block', type: 'ctrl_repeter_jusqua' },
        { kind: 'block', type: 'ctrl_tant_que' },
        { kind: 'block', type: 'controls_flow_statements' },
        { kind: 'block', type: 'ia_wait', inputs: { SEC: nombreAvecDefaut('math_number', 1) } },
        { kind: 'block', type: 'ctrl_attendre_jusqua' },
        { kind: 'block', type: 'ctrl_si' },
        { kind: 'block', type: 'ctrl_si_sinon' },
        { kind: 'block', type: 'ctrl_stop' }] },
      { kind: 'category', name: 'IA', colour: '#8F5BD0', contents: [
        { kind: 'block', type: 'ia_reconnait' }, { kind: 'block', type: 'ia_confiance' }, { kind: 'block', type: 'ia_top' }] },
      { kind: 'category', name: 'Arduino', colour: '#1FA3C4', contents: [
        { kind: 'block', type: 'ard_mode' },
        { kind: 'block', type: 'ard_led' },
        { kind: 'block', type: 'ard_lire' },
        { kind: 'block', type: 'ard_analog' },
        { kind: 'block', type: 'ard_servo', inputs: { ANGLE: nombreAvecDefaut('math_number', 90) } },
        { kind: 'block', type: 'ard_pwm', inputs: { VAL: nombreAvecDefaut('math_number', 128) } },
        { kind: 'block', type: 'ia_journal', inputs: { TEXT: { shadow: { type: 'text', fields: { TEXT: 'bonjour' } } } } }] },
      { kind: 'category', name: 'Son', colour: '#BB5ADB', contents: [
        { kind: 'block', type: 'son_note', inputs: { DUREE: nombreAvecDefaut('math_number', 0.5) } },
        { kind: 'block', type: 'son_freq', inputs: { FREQ: nombreAvecDefaut('math_number', 440) } },
        { kind: 'block', type: 'son_stop' }] },
      { kind: 'category', name: 'Capteurs', colour: '#2F8FEB', contents: [
        { kind: 'block', type: 'cap_chrono' }, { kind: 'block', type: 'cap_raz_chrono' }] },
      { kind: 'category', name: 'Opérateurs', colour: '#52B84F', contents: [
        { kind: 'block', type: 'math_arithmetic', inputs: { A: nombreAvecDefaut('math_number', 0), B: nombreAvecDefaut('math_number', 0) } },
        { kind: 'block', type: 'math_random_int', inputs: { FROM: nombreAvecDefaut('math_number', 1), TO: nombreAvecDefaut('math_number', 10) } },
        { kind: 'block', type: 'logic_compare' }, { kind: 'block', type: 'logic_operation' },
        { kind: 'block', type: 'logic_negate' }, { kind: 'block', type: 'logic_boolean' },
        { kind: 'block', type: 'math_modulo', inputs: { DIVIDEND: nombreAvecDefaut('math_number', 10), DIVISOR: nombreAvecDefaut('math_number', 3) } },
        { kind: 'block', type: 'math_round', inputs: { NUM: nombreAvecDefaut('math_number', 3.14) } },
        { kind: 'block', type: 'math_single', inputs: { NUM: nombreAvecDefaut('math_number', 9) } },
        { kind: 'block', type: 'math_constrain', inputs: { VALUE: nombreAvecDefaut('math_number', 50), LOW: nombreAvecDefaut('math_number', 1), HIGH: nombreAvecDefaut('math_number', 100) } },
        { kind: 'block', type: 'op_map', inputs: { A: nombreAvecDefaut('math_number', 0), B: nombreAvecDefaut('math_number', 1023), C: nombreAvecDefaut('math_number', 0), D: nombreAvecDefaut('math_number', 180) } },
        { kind: 'block', type: 'math_number' },
        { kind: 'block', type: 'text' },
        { kind: 'block', type: 'txt_assembler', inputs: { A: texteAvecDefaut('bonjour '), B: texteAvecDefaut('monde') } },
        { kind: 'block', type: 'txt_lettre', inputs: { N: nombreAvecDefaut('math_number', 1), T: texteAvecDefaut('monde') } },
        { kind: 'block', type: 'txt_longueur', inputs: { T: texteAvecDefaut('monde') } },
        { kind: 'block', type: 'txt_contient', inputs: { T: texteAvecDefaut('monde'), U: texteAvecDefaut('on') } }] },
      { kind: 'category', name: 'Variables', colour: '#E8591A', custom: 'VARIABLE' },
      { kind: 'category', name: 'Listes', colour: '#C93A3A', custom: 'LISTES' },
      { kind: 'category', name: 'Mes blocs', colour: '#E0467C', custom: 'PROCEDURE' }
    ]
  };

  // Mode « Arduino seul » : les mêmes catégories, sans « IA ».
  const boiteSansIa = { kind: 'categoryToolbox', contents: boite.contents.filter((c) => c.name !== 'IA') };
  const BLOCS_IA = ['ia_reconnait', 'ia_confiance', 'ia_top', 'ia_hat'];
  const utiliseIa = (obj) => !!obj && typeof obj === 'object' && (BLOCS_IA.includes(obj.type) || Object.values(obj).some(utiliseIa));
  const sansIa = () => state.mode === 'arduino';
  // Page légère « arduino.html » : construite sans les bibliothèques d'IA, elle reste toujours en « Arduino seul ».
  const PAGE_SANS_IA = document.body.hasAttribute('data-sans-ia');
  const AVIS_PAGE_SANS_IA = "Ce programme utilise l'IA : cette page ne la contient pas. Ouvre-le avec la page « IA + Arduino ».";

  /* ---------- Apparence « mBlock » : couleurs vives, retrait réduit des boucles ---------- */
  const COULEURS = {
    ev_blocks: ['#F5B800', '#C99700'], ct_blocks: ['#F28C28', '#C4701B'], ia_blocks: ['#8F5BD0', '#7140AE'],
    ar_blocks: ['#1FA3C4', '#14809B'], op_blocks: ['#52B84F', '#3E943C'],
    cp_blocks: ['#2F8FEB', '#1F6DBB'], va_blocks: ['#E8591A', '#B84511'],
    li_blocks: ['#C93A3A', '#A02828'], so_blocks: ['#BB5ADB', '#9A3CB9'], pr_blocks: ['#E0467C', '#B8325F']
  };
  const stylesBlocs = {};
  Object.keys(COULEURS).forEach((k) => { stylesBlocs[k] = { colourPrimary: COULEURS[k][0], colourSecondary: COULEURS[k][0], colourTertiary: COULEURS[k][1] }; });
  stylesBlocs.ev_blocks.hat = 'cap';
  stylesBlocs.pr_blocks.hat = 'cap';
  function recolorer(type, style) {
    const def = Blockly.Blocks[type]; const init = def.init;
    def.init = function () { init.call(this); this.setStyle(style); };
  }
  // Blocs de Blockly rangés dans nos catégories.
  ['controls_flow_statements'].forEach((t) => recolorer(t, 'ct_blocks'));
  ['logic_compare', 'logic_operation', 'logic_negate', 'logic_boolean', 'math_number', 'math_arithmetic', 'text',
    'math_random_int', 'math_modulo', 'math_round', 'math_single', 'math_constrain'].forEach((t) => recolorer(t, 'op_blocks'));
  ['variables_get', 'variables_set', 'math_change'].forEach((t) => recolorer(t, 'va_blocks'));
  ['procedures_defnoreturn', 'procedures_defreturn', 'procedures_ifreturn', 'procedures_callnoreturn', 'procedures_callreturn'].forEach((t) => recolorer(t, 'pr_blocks'));
  // Textes en français plus proches de mBlock.
  Blockly.Msg['VARIABLES_SET'] = 'mettre %1 à %2';
  Blockly.Msg['MATH_CHANGE_TITLE'] = 'ajouter à %1 : %2';
  Blockly.Msg['MATH_RANDOM_INT_TITLE'] = 'nombre aléatoire entre %1 et %2';
  Blockly.Msg['PROCEDURES_DEFNORETURN_TITLE'] = 'définir';
  Blockly.Msg['PROCEDURES_DEFRETURN_TITLE'] = 'définir';
  const THEME = Blockly.Theme.defineTheme('mblock', { name: 'mblock', base: Blockly.Themes.Zelos, blockStyles: stylesBlocs });
  const RETRAIT = 14;   // retrait des blocs dans une boucle (px) ; 32 par défaut
  class ConstantesMblock extends Blockly.zelos.ConstantProvider {
    constructor() { super(); this.STATEMENT_INPUT_PADDING_LEFT = RETRAIT; }
  }
  class RenduMblock extends Blockly.zelos.Renderer {
    makeConstants_() { return new ConstantesMblock(); }
  }
  Blockly.blockRendering.register('mblock', RenduMblock);

  const ws = Blockly.inject('blocklyDiv', {
    toolbox: boite,
    renderer: 'mblock',
    theme: THEME,
    media: 'media/',
    trashcan: false,
    zoom: { controls: false, wheel: true, startScale: 0.95, maxScale: 1.8, minScale: 0.5, scaleSpeed: 1.1 },
    grid: { spacing: 24, length: 2, colour: '#e2e8f0', snap: true },
    move: { scrollbars: true, drag: true, wheel: false }
  });
  ws.addChangeListener(Blockly.Events.disableOrphans);
  // Catégorie « Listes » : bouton de création + un jeu de blocs pour les listes existantes.
  ws.registerButtonCallback('creerListe', () => {
    const n = (window.prompt('Nom de la nouvelle liste :', '') || '').trim();
    if (!n) return;
    if (ws.getAllVariables().some((x) => x.name === n)) { journal('Une variable ou une liste s\'appelle déjà « ' + n + ' ».', 'err'); return; }
    ws.createVariable(n, 'Liste');
    ws.refreshToolboxSelection();
  });
  ws.registerToolboxCategoryCallback('LISTES', () => {
    const contenu = [{ kind: 'button', text: 'Créer une liste…', callbackKey: 'creerListe' }];
    const liste = ws.getVariablesOfType('Liste');
    if (!liste.length) return contenu;
    const f = { VAR: { id: liste[liste.length - 1].getId() } };
    const nb = (n) => ({ shadow: { type: 'math_number', fields: { NUM: n } } });
    const tx = (t) => ({ shadow: { type: 'text', fields: { TEXT: t } } });
    return contenu.concat([
      { kind: 'block', type: 'lst_ajouter', fields: f, inputs: { X: tx('chose') } },
      { kind: 'block', type: 'lst_supprimer', fields: f, inputs: { N: nb(1) } },
      { kind: 'block', type: 'lst_vider', fields: f },
      { kind: 'block', type: 'lst_inserer', fields: f, inputs: { X: tx('chose'), N: nb(1) } },
      { kind: 'block', type: 'lst_remplacer', fields: f, inputs: { N: nb(1), X: tx('chose') } },
      { kind: 'block', type: 'lst_element', fields: f, inputs: { N: nb(1) } },
      { kind: 'block', type: 'lst_longueur', fields: f },
      { kind: 'block', type: 'lst_contient', fields: f, inputs: { X: tx('chose') } }]);
  });
  window.addEventListener('resize', () => Blockly.svgResize(ws));

  /* ---------- Classes connues ---------- */
  function ajouterConnues(liste) {
    liste.forEach((c) => { if (c && !state.connues.includes(c)) state.connues.push(c); });
  }
  function messagesDansJson(obj, acc) {
    if (obj && typeof obj === 'object') {
      if (obj.fields && typeof obj.fields.MSG === 'string') acc.push(obj.fields.MSG);
      Object.keys(obj).forEach((k) => messagesDansJson(obj[k], acc));
    }
    return acc;
  }
  function classesDansJson(obj, acc) {
    if (obj && typeof obj === 'object') {
      if (obj.fields && typeof obj.fields.CLASSE === 'string') acc.push(obj.fields.CLASSE);
      Object.keys(obj).forEach((k) => classesDansJson(obj[k], acc));
    }
    return acc;
  }
  function classesUtilisees() {
    return classesDansJson(Blockly.serialization.workspaces.save(ws), []);
  }
  function actualiserListes() {
    // Redessine les listes déroulantes des blocs IA.
    ws.getAllBlocks(false).forEach((b) => {
      const champ = b.getField('CLASSE');
      if (champ && champ.forceRerender) champ.forceRerender();
    });
  }

  /* ---------- Sorties vers la carte ---------- */
  async function envoyer(cmd) {
    if (state.writer) {
      journal('→ ' + cmd, 'tx');
      try {
        await state.writer.write(encodeur.encode(cmd + '\n'));
      } catch (e) {
        journal("Erreur d'envoi : " + e.message, 'err');
        perdreLaCarte();
      }
    } else {
      journal(cmd + '   (simulation, carte non connectée)', 'sim');
    }
  }
  function sortie(vivant, cle, cmd) {
    if (!vivant()) return;   // ancienne version du programme : n'envoie plus rien
    if (state.cache[cle] === cmd) return;   // n'envoie que les changements
    state.cache[cle] = cmd;
    envoyer(cmd);
  }
  const STOP = { arret: true };
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  // Une « sortie » par lancement du programme : quand on modifie les blocs pendant l'exécution,
  // l'ancienne version s'arrête toute seule (son numéro n'est plus le bon) et la nouvelle prend le relais.
  const creerOut = (id) => {
  const vivant = () => state.running && state.execution === id;
  // Interroge la carte (« R » numérique, « A » analogique) ; renvoie la valeur, ou null si elle ne répond pas.
  const interroger = async (self, cle, cmd) => {
    verifier(self);
    if (!state.writer) return 0;   // simulation : aucune carte, la broche est lue à 0
    const valeur = await new Promise((resolve) => {
      (state.lectures[cle] = state.lectures[cle] || []).push(resolve);
      state.writer.write(encodeur.encode(cmd + '\n')).catch(() => resolve(null));
      setTimeout(() => resolve(null), 700);
    });
    verifier(self);
    if (valeur === null && !state.alerteLecture) {
      state.alerteLecture = true;
      journal("La carte ne répond pas à la lecture de la broche " + String(cle).replace('A', '') + ". Si tu as téléversé le programme avant l'ajout de ce bloc, clique de nouveau sur « Téléverser le programme dans la carte ».", 'err');
    }
    return valeur === null ? 0 : valeur;
  };
  // Une pile de blocs s'arrête si ce lancement est périmé ou si « arrêter les autres scripts » l'a exclue.
  const verifier = (self) => {
    if (!vivant()) throw STOP;
    if (self && self.annule) throw STOP;   // pile relancée par un nouveau message
    if (o.exclu !== null && self && o.exclu !== self.num) throw STOP;
  };
  const o = {
    exclu: null,   // numéro de la seule pile autorisée à continuer (« arrêter les autres scripts »)
    num: -1,
    led: (pin, on) => { delete state.cache['M' + pin]; sortie(vivant, 'L' + pin, 'L,' + pin + ',' + (on ? 1 : 0)); },
    servo: (pin, a) => { delete state.cache['M' + pin]; sortie(vivant, 'S' + pin, 'S,' + pin + ',' + clamp(Math.round(Number(a) || 0), 0, 180)); },
    pwm: (pin, v) => { delete state.cache['M' + pin]; sortie(vivant, 'P' + pin, 'P,' + pin + ',' + clamp(Math.round(Number(v) || 0), 0, 255)); },
    son: (pin, hz) => { delete state.cache['M' + pin]; sortie(vivant, 'T' + pin, 'T,' + pin + ',' + (Number(hz) > 0 ? clamp(Math.round(Number(hz)), 31, 20000) : 0)); },
    note: async function (pin, hz, s) { o.son(pin, hz); await this.wait(s); o.son(pin, 0); },
    envoyer: (nom) => { envoyerMessage(id, nom); },
    envoyerEtAttendre: async function (nom) { await envoyerMessage(id, nom); verifier(this); },
    procManquante: (nom) => { throw new Error('Le bloc « ' + nom + ' » n\'est pas défini : place son bloc « définir » dans l\'espace de travail.'); },
    lettre: (n, t) => { t = String(t); n = Math.round(Number(n) || 0); return n >= 1 && n <= t.length ? t[n - 1] : ''; },
    liste: (v, nom) => (Array.isArray(v[nom]) ? v[nom] : (v[nom] = [])),
    lSupprimer: (v, nom, n) => { n = Math.round(Number(n) || 0); const l = o.liste(v, nom); if (n >= 1 && n <= l.length) l.splice(n - 1, 1); },
    lInserer: (v, nom, n, x) => { n = Math.round(Number(n) || 0); const l = o.liste(v, nom); l.splice(clamp(n - 1, 0, l.length), 0, x); },
    lRemplacer: (v, nom, n, x) => { n = Math.round(Number(n) || 0); const l = o.liste(v, nom); if (n >= 1 && n <= l.length) l[n - 1] = x; },
    lElement: (v, nom, n) => { n = Math.round(Number(n) || 0); const l = o.liste(v, nom); return n >= 1 && n <= l.length ? l[n - 1] : ''; },
    mode: (pin, m) => sortie(vivant, 'M' + pin, 'M,' + pin + ',' + clamp(Math.round(Number(m) || 0), 0, 2)),
    read: async function (pin) { return interroger(this, pin, 'R,' + pin + ',0'); },
    readAnalog: async function (pin) { return interroger(this, 'A' + pin, 'A,' + pin + ',0'); },
    tick: async function () { await sleep(50); verifier(this); },
    wait: async function (s) {
      const fin = Date.now() + Math.max(0, Number(s) || 0) * 1000;
      while (Date.now() < fin) { await sleep(Math.min(50, Math.max(1, fin - Date.now()))); verifier(this); }
      verifier(this);
    },
    autres: function () { if (vivant()) o.exclu = this.num; },
    arretTout: async function () { if (vivant()) setTimeout(arreter, 0); throw STOP; },
    alea: (a, b) => {
      const x = Math.round(Number(a) || 0), y = Math.round(Number(b) || 0);
      return Math.min(x, y) + Math.floor(Math.random() * (Math.abs(y - x) + 1));
    },
    map: (x, a, b, c, d) => {
      x = Number(x) || 0; a = Number(a) || 0; b = Number(b) || 0; c = Number(c) || 0; d = Number(d) || 0;
      return b === a ? c : (x - a) * (d - c) / (b - a) + c;
    },
    chrono: () => Math.round(Date.now() - state.chrono0) / 1000,
    razChrono: () => { if (vivant()) state.chrono0 = Date.now(); },
    log: (t) => { if (vivant() && state.cache['T'] !== t) { state.cache['T'] = t; journal('Programme : ' + t, 'prog'); } }
  };
  return o;
  };
  // Une copie de « out » par pile de blocs (chacune a son numéro).
  const sortiePile = (o, num) => Object.assign(Object.create(o), { num });
  let out = creerOut(0);

  const ai = {
    is: (c, seuil) => (state.preds[c] || 0) * 100 >= seuil,
    conf: (c) => Math.round((state.preds[c] || 0) * 100),
    top: () => state.top
  };

  /* ---------- Port série ---------- */
  function majPuceCarte() {
    if (state.writer) puce('puceCarte', 'Carte : connectée', 'ok');
    else puce('puceCarte', 'Carte : non connectée (simulation)', '');
    $('btnConnecter').disabled = !!state.port;
    $('btnDeconnecter').disabled = !state.port;
  }
  async function boucleLecture(lecteur) {
    const dec = new TextDecoder();
    let tampon = '';
    try {
      while (true) {
        const { value, done } = await lecteur.read();
        if (done) break;
        tampon += dec.decode(value, { stream: true });
        let i;
        while ((i = tampon.indexOf('\n')) >= 0) {
          const l = tampon.slice(0, i).trim();
          tampon = tampon.slice(i + 1);
          const m = /^R,(\d+),([01])$/.exec(l);
          const ma = /^A,(\d+),(\d+)$/.exec(l);
          if (m) { const att = state.lectures[m[1]] || []; state.lectures[m[1]] = []; att.forEach((f) => f(Number(m[2]))); }
          else if (ma) { const att = state.lectures['A' + ma[1]] || []; state.lectures['A' + ma[1]] = []; att.forEach((f) => f(Number(ma[2]))); }
          else if (l) journal('Carte : ' + l, 'rx');
        }
      }
    } catch (e) { /* port fermé ou débranché */ }
    try { lecteur.releaseLock(); } catch (e) { /* déjà libéré */ }
    if (state.port && !state.deconnexionVoulue) perdreLaCarte();
  }
  async function attacherPort(port) {
    state.deconnexionVoulue = false;
    state.port = port;
    state.writer = port.writable.getWriter();
    state.reader = port.readable.getReader();
    state.lecture = boucleLecture(state.reader);
    state.cache = {};
    majPuceCarte();
    puce('puceCarte', 'Carte : démarrage…', 'attente');
    await sleep(2000);
    if (state.writer) {
      majPuceCarte();
      journal('Carte prête. Elle doit répondre « PRET » ; sinon, clique sur « Téléverser le programme dans la carte ».', 'info');
      try { await state.writer.write(encodeur.encode('?\n')); } catch (e) { /* ignoré */ }
    }
  }
  /* Page intégrée dans un autre site (iframe) : le site doit autoriser la carte et la caméra. */
  const dansIframe = () => { try { return window.self !== window.top; } catch (e) { return true; } };
  const CONSEIL_IFRAME = " Cette page est intégrée dans un autre site qui ne l'autorise pas : le professeur doit ajouter allow=\"serial; camera\" à l'iframe (et utiliser une adresse https).";
  function conseilIframe(e) {
    return (dansIframe() && e && (e.name === 'SecurityError' || e.name === 'NotAllowedError')) ? CONSEIL_IFRAME : '';
  }
  async function connecter() {
    if (!('serial' in navigator)) {
      alerte("Le port série n'est pas disponible dans ce navigateur : utilise Chrome ou Edge sur ordinateur. Le programme reste utilisable en simulation.");
      return;
    }
    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: 115200 });
      journal('Port ouvert. La carte redémarre, patiente 2 secondes…', 'info');
      await attacherPort(port);
    } catch (e) {
      journal('Connexion impossible : ' + e.message + conseilIframe(e), 'err');
      state.port = null; state.writer = null; state.reader = null;
      majPuceCarte();
    }
  }

  /* ---------- Téléversement du programme (protocole STK500, bootloader Optiboot) ---------- */
  const HEX_RECEPTEUR = `__HEX__`;
  function lireHex(texte) {
    const mem = [];
    texte.split(/\r?\n/).forEach((l) => {
      l = l.trim();
      if (l[0] !== ':') return;
      const n = parseInt(l.substr(1, 2), 16), adr = parseInt(l.substr(3, 4), 16), type = parseInt(l.substr(7, 2), 16);
      if (type !== 0) return;
      for (let i = 0; i < n; i++) mem[adr + i] = parseInt(l.substr(9 + 2 * i, 2), 16);
    });
    for (let i = 0; i < mem.length; i++) if (mem[i] === undefined) mem[i] = 0xFF;
    return Uint8Array.from(mem);
  }
  function majProgression(p, texte) {
    $('progTeleversement').style.display = 'block';
    $('progTeleversement').value = p;
    $('texteTeleversement').textContent = texte || '';
  }
  function creerLiaison(port) {
    const L = { buf: [], pend: null, err: null, writer: port.writable.getWriter(), reader: port.readable.getReader() };
    L.lire = async (n, ms) => {
      const fin = Date.now() + ms;
      while (L.buf.length < n) {
        const reste = fin - Date.now();
        if (reste <= 0) throw new Error('la carte ne répond pas');
        if (!L.pend) L.pend = L.reader.read().then((r) => { L.pend = null; if (r.done) L.err = new Error('port fermé'); else L.buf.push(...r.value); }, (e) => { L.pend = null; L.err = e; });
        await Promise.race([L.pend, sleep(reste)]);
        if (L.err) throw L.err;
      }
      return L.buf.splice(0, n);
    };
    L.ecrire = (octets) => L.writer.write(Uint8Array.from(octets));
    L.attendreOk = async (ms, etape) => {
      let r;
      try { r = await L.lire(2, ms || 1500); }
      catch (e) {
        if (e.message === 'la carte ne répond pas') throw new Error("pas de réponse à l'étape « " + (etape || 'synchronisation') + ' »');
        throw e;
      }
      if (r[0] !== 0x14 || r[1] !== 0x10) throw new Error("réponse inattendue à l'étape « " + (etape || 'synchronisation') + ' » : ' + r.map((x) => x.toString(16)).join(' '));
    };
    L.fermer = async () => {
      try { await L.reader.cancel(); } catch (e) { /* ignoré */ }
      try { L.reader.releaseLock(); } catch (e) { /* ignoré */ }
      try { L.writer.releaseLock(); } catch (e) { /* ignoré */ }
    };
    return L;
  }
  async function synchroniser(L, port, strategie) {
    const sig = (d) => port.setSignals({ dataTerminalReady: d, requestToSend: d }).catch(() => {});
    if (strategie === 'A') { await sig(false); await sleep(250); await sig(true); await sleep(80); }
    else if (strategie === 'B') { await sig(true); await sleep(250); await sig(false); await sleep(80); }
    for (let essai = 0; essai < 12; essai++) {
      L.buf.length = 0;
      await L.ecrire([0x30, 0x20]);
      try {
        await L.attendreOk(150);
        // La carte doit répondre une seconde fois : sinon c'était un faux départ (redémarrage mal synchronisé).
        await sleep(100);
        L.buf.length = 0;
        await L.ecrire([0x30, 0x20]);
        await L.attendreOk(600, 'seconde synchronisation');
        return true;
      } catch (e) { if (L.err) throw e; if (/seconde/.test(e.message)) { journal('La carte a répondu une fois puis plus rien : on essaie une autre méthode de redémarrage.', 'info'); return false; } }
    }
    return false;
  }
  async function televerser() {
    if (!('serial' in navigator)) {
      alerte("Le port série n'est pas disponible dans ce navigateur : utilise Chrome ou Edge sur ordinateur.");
      return;
    }
    if (state.running) arreter();
    $('btnTeleverser').disabled = true; $('btnConnecter').disabled = true;
    let port = null, L = null;
    try {
      const baud = Number($('vitesseCarte').value) || 115200;
      const prog = lireHex(HEX_RECEPTEUR);
      if (state.port) await deconnecter();
      port = await navigator.serial.requestPort();
      const essais = [];
      [baud, baud === 115200 ? 57600 : 115200].forEach((b) => ['B', 'A', 'N'].forEach((s) => essais.push([b, s])));
      let trouve = false;
      for (let i = 0; i < essais.length && !trouve; i++) {
        const [b, s] = essais[i];
        majProgression(0, 'Recherche de la carte (essai ' + (i + 1) + '/' + essais.length + ', ' + b + ' bauds)…');
        journal('Téléversement : essai ' + (i + 1) + '/' + essais.length + ' (' + b + ' bauds, méthode ' + s + ')', 'info');
        try { await port.open({ baudRate: b }); }
        catch (e) { throw new Error("le port est occupé ou inaccessible. Ferme les autres onglets et logiciels qui utilisent la carte (Vittascience, Arduino IDE, moniteur série), débranche puis rebranche l'USB, recharge cette page et réessaie"); }
        L = creerLiaison(port);
        trouve = await synchroniser(L, port, s);
        if (!trouve) { await L.fermer(); L = null; await port.close(); }
      }
      if (!trouve) throw new Error("la carte ne répond pas. Vérifie le câble USB (il doit transmettre les données), le choix du port, et que la carte est bien une Uno ou une Nano");
      const { ecrire, attendreOk, lire } = L;
      journal('Carte trouvée (synchronisation réussie), envoi du programme…', 'info');
      majProgression(0.05, 'Carte trouvée, envoi du programme…');
      L.buf.length = 0;
      try { await ecrire([0x50, 0x20]); await attendreOk(600, 'entrée en mode programmation'); journal('Mode programmation : OK.', 'info'); }
      catch (e) { journal('Mode programmation : ' + e.message + ' (on continue quand même)', 'err'); L.buf.length = 0; }

      const PAGE = 128;
      for (let adr = 0; adr < prog.length; adr += PAGE) {
        const bloc = Array.from(prog.subarray(adr, Math.min(adr + PAGE, prog.length)));
        while (bloc.length < PAGE) bloc.push(0xFF);
        const mot = adr >> 1;
        await ecrire([0x55, mot & 0xFF, (mot >> 8) & 0xFF, 0x20]); await attendreOk(1500, 'adresse ' + adr);
        await ecrire([0x64, 0x00, PAGE, 0x46].concat(bloc, [0x20])); await attendreOk(1500, 'écriture à l\'adresse ' + adr);
        majProgression(0.05 + 0.5 * Math.min(1, (adr + PAGE) / prog.length), 'Écriture…');
      }
      for (let adr = 0; adr < prog.length; adr += PAGE) {
        const mot = adr >> 1;
        await ecrire([0x55, mot & 0xFF, (mot >> 8) & 0xFF, 0x20]); await attendreOk(1500, 'adresse ' + adr);
        await ecrire([0x74, 0x00, PAGE, 0x46, 0x20]);
        let rep;
        try { rep = await lire(PAGE + 2, 1500); } catch (e) { throw new Error("pas de réponse à l'étape « relecture à l'adresse " + adr + ' »'); }
        if (rep[0] !== 0x14 || rep[PAGE + 1] !== 0x10) throw new Error('vérification impossible');
        for (let i = 0; i < Math.min(PAGE, prog.length - adr); i++) {
          if (rep[1 + i] !== prog[adr + i]) throw new Error('la vérification a échoué (octet ' + (adr + i) + ')');
        }
        majProgression(0.55 + 0.45 * Math.min(1, (adr + PAGE) / prog.length), 'Vérification…');
      }
      await ecrire([0x51, 0x20]); await attendreOk(1500, 'fin de programmation');
      majProgression(1, 'Programme téléversé et vérifié ✔');
      journal('Programme téléversé et vérifié (' + prog.length + ' octets).', 'info');

      await L.fermer(); L = null;
      await port.close();
      await port.open({ baudRate: 115200 });
      journal('Connexion à la carte…', 'info');
      const p = port; port = null;
      await attacherPort(p);
    } catch (e) {
      majProgression(0, 'Échec : ' + e.message);
      journal('Échec du téléversement : ' + e.message + conseilIframe(e), 'err');
      try { if (L) await L.fermer(); } catch (x) { /* ignoré */ }
      try { if (port) await port.close(); } catch (x) { /* ignoré */ }
    }
    $('btnTeleverser').disabled = false;
    majPuceCarte();
  }

  function perdreLaCarte() {
    if (!state.port) return;
    journal('La carte a été déconnectée.', 'err');
    state.port = null; state.writer = null; state.reader = null; state.lecture = null;
    majPuceCarte();
  }
  async function deconnecter() {
    if (!state.port) return;
    state.deconnexionVoulue = true;
    try { if (state.reader) await state.reader.cancel(); } catch (e) { /* ignoré */ }
    try { if (state.lecture) await state.lecture; } catch (e) { /* ignoré */ }
    try { if (state.writer) state.writer.releaseLock(); } catch (e) { /* ignoré */ }
    try { await state.port.close(); } catch (e) { /* ignoré */ }
    state.port = null; state.writer = null; state.reader = null; state.lecture = null;
    majPuceCarte();
    journal('Carte déconnectée.', 'info');
  }
  if ('serial' in navigator && navigator.serial.addEventListener) {
    navigator.serial.addEventListener('disconnect', () => { if (state.port) perdreLaCarte(); });
  } else {
    alerte("Le port série n'est pas disponible dans ce navigateur : utilise Chrome ou Edge sur ordinateur. Tu peux tout de même tester ton programme en simulation.");
  }

  /* ---------- Classes, barres et reconnaissance ---------- */
  function afficherClasses() {
    const boiteBarres = $('barres');
    boiteBarres.innerHTML = '';
    state.classes.forEach((c) => {
      const ligne = document.createElement('div');
      ligne.className = 'barre';
      ligne.dataset.classe = c;
      const nom = document.createElement('span'); nom.className = 'nom'; nom.textContent = c; nom.title = c;
      const piste = document.createElement('span'); piste.className = 'piste';
      const rempli = document.createElement('span'); rempli.className = 'rempli';
      piste.appendChild(rempli);
      const pct = document.createElement('span'); pct.className = 'pct'; pct.textContent = '0 %';
      ligne.append(nom, piste, pct);
      if (state.testMode) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'mini'; b.textContent = 'Simuler';
        b.addEventListener('click', () => simuler(c));
        ligne.appendChild(b);
      } else {
        ligne.style.gridTemplateColumns = '110px 1fr 48px';
      }
      boiteBarres.appendChild(ligne);
    });
  }
  function majBarres() {
    document.querySelectorAll('.barre').forEach((ligne) => {
      const c = ligne.dataset.classe;
      const p = Math.round((state.preds[c] || 0) * 100);
      ligne.querySelector('.rempli').style.width = p + '%';
      ligne.querySelector('.pct').textContent = p + ' %';
      ligne.classList.toggle('top', c === state.top && p > 0);
    });
    const r = $('reconnu');
    r.textContent = '';
    if (state.top) {
      const b = document.createElement('b'); b.textContent = state.top;
      r.append('Classe la plus probable : ', b);
    }
  }
  function simuler(c) {
    state.classes.forEach((k) => { state.preds[k] = k === c ? 1 : 0; });
    state.top = c;
    majBarres();
  }
  function nouvellesClasses(liste) {
    state.classes = liste.slice();
    ajouterConnues(liste);
    state.preds = {}; state.top = '';
    liste.forEach((c) => { state.preds[c] = 0; });
    afficherClasses();
    majBarres();
    actualiserListes();
    majBoutons();
  }

  /* ---------- Webcam et modèle ---------- */
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true;
  const canvas = $('canvasCam');
  const ctx = canvas.getContext('2d');

  function dessinerImage() {
    if (!video.videoWidth) return;
    const cw = canvas.width, ch = canvas.height;
    const rc = cw / ch, rv = video.videoWidth / video.videoHeight;
    let sx = 0, sy = 0, sw = video.videoWidth, sh = video.videoHeight;
    if (rv > rc) { sw = video.videoHeight * rc; sx = (video.videoWidth - sw) / 2; }
    else { sh = video.videoWidth / rc; sy = (video.videoHeight - sh) / 2; }
    ctx.save();
    ctx.translate(cw, 0); ctx.scale(-1, 1);          // miroir, comme dans Teachable Machine
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, cw, ch);
    ctx.restore();
  }
  async function demarrerCamera(deviceId) {
    arreterCamera();
    const contraintes = { audio: false, video: deviceId ? { deviceId: { exact: deviceId } } : { width: { ideal: 640 }, height: { ideal: 480 } } };
    const flux = await navigator.mediaDevices.getUserMedia(contraintes);
    state.stream = flux;
    state.derniereCamera = flux.getVideoTracks()[0].getSettings().deviceId || deviceId || null;
    flux.getVideoTracks().forEach((t) => t.addEventListener('ended', () => cameraPerdue(flux)));
    video.srcObject = flux;
    await video.play();
    try {
      const periph = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
      const sel = $('choixCamera');
      const courant = state.stream.getVideoTracks()[0].getSettings().deviceId;
      sel.innerHTML = '';
      periph.forEach((d, i) => {
        const o = document.createElement('option');
        o.value = d.deviceId; o.textContent = d.label || ('Caméra ' + (i + 1));
        if (d.deviceId === courant) o.selected = true;
        sel.appendChild(o);
      });
      $('ligneCamera').style.display = periph.length > 1 ? 'flex' : 'none';
    } catch (e) { /* la liste des caméras est facultative */ }
  }
  // Caméra débranchée : on le dit, puis on réessaie toute seule (et le bouton ↻ permet de réessayer à la main).
  function cameraPerdue(flux) {
    if (flux !== state.stream || state.cameraPerdue) return;
    state.cameraPerdue = true;
    state.analyse = false;
    state.preds = {}; state.top = '';
    majBarres();
    $('apercu').classList.remove('actif');
    $('apercuVide').textContent = 'La webcam est débranchée. Rebranche-la : elle redémarre toute seule (ou clique sur ↻).';
    $('btnRelancerCamera').style.display = '';
    $('btnRelancerCamera').classList.add('alerte-cam');
    journal('La webcam a été débranchée. Rebranche-la : elle redémarrera toute seule.', 'err');
    planifierRelance(2500);
  }
  function planifierRelance(delai) {
    clearTimeout(state.minuterieCamera);
    if (state.cameraPerdue && state.model) state.minuterieCamera = setTimeout(() => relancerCamera(false), delai);
  }
  async function relancerCamera(manuel) {
    if (!state.model || state.enRelance) return;
    state.enRelance = true;
    clearTimeout(state.minuterieCamera);
    try {
      try { await demarrerCamera(state.derniereCamera || undefined); }
      catch (e) { await demarrerCamera(); }   // l'ancienne caméra n'existe plus : on prend celle par défaut
      state.cameraPerdue = false;
      $('apercu').classList.add('actif');
      $('btnRelancerCamera').classList.remove('alerte-cam');
      journal('Webcam relancée.', 'info');
      lancerAnalyse();
    } catch (e) {
      if (manuel) journal("La webcam n'est pas encore disponible : " + e.message, 'err');
      planifierRelance(3000);
    }
    state.enRelance = false;
  }
  function arreterCamera() {
    state.analyse = false;
    if (state.stream) { state.stream.getTracks().forEach((t) => t.stop()); state.stream = null; }
    video.srcObject = null;
  }
  function lancerAnalyse() {
    if (sansIa()) { arreterCamera(); return; }
    state.analyse = true;
    state.idBoucle += 1;
    boucleAnalyse(state.idBoucle);
  }
  async function boucleAnalyse(id) {
    if (!state.analyse || id !== state.idBoucle) return;
    dessinerImage();
    const t = performance.now();
    if (state.model && !state.occupe && t - state.derniere >= 100) {
      state.occupe = true; state.derniere = t;
      try {
        const res = await state.model.predict(canvas);
        let meilleure = '', pm = -1;
        res.forEach((r) => {
          state.preds[r.className] = r.probability;
          if (r.probability > pm) { pm = r.probability; meilleure = r.className; }
        });
        state.top = meilleure;
        majBarres();
      } catch (e) { journal('Erreur de reconnaissance : ' + e.message, 'err'); }
      state.occupe = false;
    }
    requestAnimationFrame(() => boucleAnalyse(id));
  }
  async function activerModele(modele, nom) {
    state.model = modele;
    state.testMode = false;
    const labels = modele.getClassLabels();
    nouvellesClasses(labels);
    puce('puceModele', 'Modèle : ' + labels.length + ' classes', 'ok');
    journal('Modèle chargé (' + nom + ') : ' + labels.join(', '), 'info');
    if (sansIa()) { majBoutons(); return; }   // on est passé en « Arduino seul » pendant le chargement
    try {
      await demarrerCamera();
      $('apercu').classList.add('actif');
      $('aideGuide').style.display = 'block';
      lancerAnalyse();
      $('btnRelancerCamera').style.display = '';
    } catch (e) {
      $('btnRelancerCamera').style.display = '';
      journal("Webcam inaccessible : " + e.message + ". Autorise la caméra dans le navigateur." + conseilIframe(e), 'err');
      alerte("La webcam n'a pas pu être activée. Autorise l'accès à la caméra, puis recharge le modèle.");
    }
    majBoutons();
  }
  // Chargement d'un modèle Teachable Machine par son adresse (finie par « / »).
  // « window.__tests » : crochet réservé aux tests automatiques (faux modèle, sans Internet).
  const chargeurModele = (u) => (window.__tests && window.__tests.chargerModele)
    ? window.__tests.chargerModele(u)
    : window.tmImage.load(u + 'model.json', u + 'metadata.json');
  async function chargerModeleDepuis(u) {
    journal('Chargement du modèle…', 'info');
    puce('puceModele', 'Modèle : chargement…', 'attente');
    try {
      const m = await chargeurModele(u);
      state.modeleUrl = u;
      state.modeleFichiers = false;
      await activerModele(m, u);
      return true;
    } catch (e) {
      puce('puceModele', 'Modèle : erreur', 'erreur');
      journal('Impossible de charger le modèle : ' + e.message + '. Vérifie le lien (il doit finir par /) et la connexion Internet, ou utilise les fichiers exportés.', 'err');
      return false;
    }
  }
  async function chargerUrl() {
    let u = $('modelUrl').value.trim();
    if (!u) { journal('Colle d\'abord le lien du modèle.', 'err'); return; }
    if (!u.endsWith('/')) u += '/';
    await chargerModeleDepuis(u);
  }
  async function chargerFichiers(liste) {
    let f = Array.from(liste);
    const z = f.find((x) => /\.zip$/i.test(x.name));
    if (z) {
      try {
        const arch = await window.JSZip.loadAsync(await z.arrayBuffer());
        f = [];
        for (const nom of Object.keys(arch.files)) {
          if (arch.files[nom].dir) continue;
          const court = nom.split('/').pop();
          if (/^(model\.json|metadata\.json)$/i.test(court) || /\.bin$/i.test(court)) {
            f.push(new File([await arch.files[nom].async('blob')], court));
          }
        }
      } catch (e) { journal('Impossible de lire le fichier zip : ' + e.message, 'err'); return; }
    }
    const m = f.find((x) => /model\.json$/i.test(x.name));
    const md = f.find((x) => /metadata\.json$/i.test(x.name));
    const w = f.find((x) => /\.bin$/i.test(x.name));
    if (!m || !md || !w) {
      journal('Choisis le fichier .zip exporté, ou les 3 fichiers à la fois : model.json, metadata.json et weights.bin.', 'err');
      return;
    }
    puce('puceModele', 'Modèle : chargement…', 'attente');
    try {
      const modele = await window.tmImage.loadFromFiles(m, w, md);
      state.modeleFichiers = true;
      await activerModele(modele, 'fichiers');
    } catch (e) {
      puce('puceModele', 'Modèle : erreur', 'erreur');
      journal('Impossible de lire les fichiers : ' + e.message, 'err');
    }
  }
  function activerTest() {
    const liste = $('classesTest').value.split(',').map((s) => s.trim()).filter(Boolean);
    if (liste.length < 2) { journal('Saisis au moins deux classes séparées par des virgules.', 'err'); return; }
    arreterCamera();
    clearTimeout(state.minuterieCamera);
    state.cameraPerdue = false;
    $('btnRelancerCamera').style.display = 'none';
    state.model = null;
    state.testMode = true;
    $('apercu').classList.remove('actif');
    $('apercuVide').textContent = 'Mode test : utilise les boutons « Simuler ».';
    $('aideGuide').style.display = 'none';
    nouvellesClasses(liste);
    puce('puceModele', 'Mode test : ' + liste.length + ' classes', 'ok');
    journal('Mode test activé : ' + liste.join(', '), 'info');
    majBoutons();
  }

  /* ---------- Exécution du programme ---------- */
  function compiler() {
    G.init(ws);
    const starts = [], messages = [], surveillants = [];
    let frame = '', defs = '';
    ws.getTopBlocks(true).forEach((b) => {
      const actif = b.isEnabled ? b.isEnabled() : !b.disabled;
      if (!actif) return;
      if (b.type === 'evt_start') starts.push(G.blockToCode(b));
      if (b.type === 'ia_start') starts.push(G.statementToCode(b, 'DO'));
      if (b.type === 'ia_hat') frame += G.statementToCode(b, 'DO');
      if (b.type === 'evt_message') messages.push({ nom: b.getFieldValue('MSG'), code: G.blockToCode(b) });
      if (b.type === 'evt_quand') surveillants.push({ cond: G.valueToCode(b, 'COND', O.NONE) || 'false', code: G.blockToCode(b) });
      if (b.type === 'evt_broche') surveillants.push({ cond: '(await out.read(' + Number(b.getFieldValue('PIN')) + ') == ' + Number(b.getFieldValue('ETAT')) + ')', code: G.blockToCode(b) });
      if (b.type === 'procedures_defnoreturn' || b.type === 'procedures_defreturn') defs += G.blockToCode(b);
    });
    return { starts, frame, messages, surveillants, defs, prelude: 'const P = {};\n' + defs };
  }
  function texteCode(c) {
    let s = '';
    if (c.defs) s += '// mes blocs\n' + c.defs + '\n';
    c.starts.forEach((x) => { s += '// quand le programme démarre\n' + x + '\n'; });
    (c.messages || []).forEach((m) => { s += '// quand je reçois « ' + m.nom + ' »\n' + m.code + '\n'; });
    (c.surveillants || []).forEach((w) => { s += '// quand ' + w.cond + '\n' + w.code + '\n'; });
    if (c.frame.trim()) s += '// à chaque image de la webcam\n' + c.frame;
    return s.trim() ? s : "(place un bloc « quand le programme démarre » pour commencer)";
  }
  function recompiler() {
    const c = compiler();
    $('codeAffiche').textContent = texteCode(c);
    return c;
  }
  // Ce qui, quand ça change, impose de relancer le programme (tout sauf la boucle « à chaque image »).
  const signature = (c) => JSON.stringify([c.prelude, c.starts, c.messages, c.surveillants]);
  const rienAExecuter = (c) => !c.starts.some((x) => x.trim()) && !c.frame.trim() && !c.surveillants.length;
  const fabriquer = (c, code) => new AsyncFunction('ai', 'out', 'v', c.prelude + code);
  function erreurProgramme(e) {
    if (e === STOP) return;
    arreter();
    journal('Erreur dans le programme : ' + (e && e.message ? e.message : e), 'err');
  }
  async function boucleImage(id) {
    while (state.running && state.execution === id && state.frameFn) {
      try { await state.frameFn(ai, state.outImage, state.vars); } catch (e) { erreurProgramme(e); return; }
      await sleep(100);
    }
  }
  function terminer() {
    if (!state.running) return;
    state.running = false;
    puce('puceProgramme', 'Programme : terminé', '');
    journal('Programme terminé (les sorties restent dans leur état).', 'info');
    majBoutons();
  }
  // Le programme se termine tout seul quand plus aucune pile ne tourne et que rien ne surveille (image, condition).
  function verifierFin(ex) {
    if (state.ex === ex && state.running && ex.actives === 0 && !state.frameFn && !ex.surveillants.length) terminer();
  }
  // Lance une pile de blocs ; renvoie { pile, p } (p se résout à la fin de la pile, même interrompue).
  function demarrerPile(ex, fn, num) {
    const pile = sortiePile(ex.base, num);
    ex.actives += 1;
    const p = fn(ai, pile, state.vars).then(() => {}, (e) => { if (e !== STOP) erreurProgramme(e); });
    p.then(() => { ex.actives -= 1; verifierFin(ex); });
    return { pile, p };
  }
  // « envoyer le message » : relance (en annulant la précédente) chaque pile « quand je reçois ».
  function envoyerMessage(id, nom) {
    const ex = state.ex;
    if (!ex || ex.id !== id || !state.running) return Promise.resolve();
    return Promise.all(ex.gestionnaires.filter((h) => h.nom === nom).map((h) => {
      if (h.pile) h.pile.annule = true;
      const r = demarrerPile(ex, h.fn, ++state.numPile);
      h.pile = r.pile;
      return r.p;
    }));
  }
  // « quand <condition> » : surveille toutes les 100 ms et lance la pile à chaque passage de faux à vrai.
  async function boucleSurveillant(ex, w) {
    const pile = sortiePile(ex.base, ++state.numPile);
    let avant = false;
    while (state.running && state.ex === ex) {
      let vrai;
      try { vrai = !!(await w.cond(ai, pile, state.vars)); } catch (e) { erreurProgramme(e); return; }
      if (vrai && !avant) {
        if (w.pile) w.pile.annule = true;
        w.pile = demarrerPile(ex, w.fn, ++state.numPile).pile;
      }
      avant = vrai;
      await sleep(100);
    }
  }
  function demarrer() {
    const c = recompiler();
    if (rienAExecuter(c)) {
      journal("Rien à exécuter : place des blocs sous « quand le programme démarre ».", 'err');
      return;
    }
    let fonctions;
    try {
      fonctions = c.starts.map((x) => fabriquer(c, x));
      state.frameFn = c.frame.trim() ? fabriquer(c, c.frame) : null;
      c.messages.forEach((m) => { m.fn = fabriquer(c, m.code); });
      c.surveillants.forEach((w) => { w.fn = fabriquer(c, w.code); w.cond = fabriquer(c, 'return (' + w.cond + ');'); });
    } catch (e) { journal('Le programme est invalide : ' + e.message, 'err'); return; }
    state.codeCourant = c;
    state.cache = {};
    state.vars = {};
    state.chrono0 = Date.now();
    state.numPile = 100;
    state.alerteLecture = false;
    state.running = true;
    lancer(fonctions);
    puce('puceProgramme', 'Programme : en cours', 'ok');
    journal('Programme démarré' + (state.writer ? '.' : ' (simulation : aucune carte connectée).'), 'info');
    majBoutons();
  }
  // Lance les blocs « au démarrage », les piles « quand… » et la boucle « à chaque image » (nouveau numéro d'exécution).
  function lancer(fonctions) {
    state.execution += 1;
    const id = state.execution;
    out = creerOut(id);
    state.outImage = sortiePile(out, -1);
    const c = state.codeCourant;
    state.codeDemarrage = signature(c);
    state.codeImage = c.frame;
    const ex = { id, base: out, actives: 0, gestionnaires: c.messages.map((m) => ({ nom: m.nom, fn: m.fn, pile: null })),
      surveillants: c.surveillants.map((w) => ({ cond: w.cond, fn: w.fn, pile: null })) };
    state.ex = ex;
    fonctions.forEach((f, i) => demarrerPile(ex, f, i));
    ex.surveillants.forEach((w) => boucleSurveillant(ex, w));
    if (state.frameFn) boucleImage(id);
    if (!fonctions.length) verifierFin(ex);
  }
  // Modification des blocs pendant que le programme tourne : prise en compte tout de suite.
  function appliquerModification() {
    if (!state.running) return;
    const c = recompiler();
    const demarrageChange = signature(c) !== state.codeDemarrage;
    const imageChange = c.frame !== state.codeImage;
    if (!demarrageChange && !imageChange) { state.codeCourant = c; return; }
    let fonctions, frameFn;
    try {
      fonctions = c.starts.map((x) => fabriquer(c, x));
      frameFn = c.frame.trim() ? fabriquer(c, c.frame) : null;
      c.messages.forEach((m) => { m.fn = fabriquer(c, m.code); });
      c.surveillants.forEach((w) => { w.fn = fabriquer(c, w.code); w.cond = fabriquer(c, 'return (' + w.cond + ');'); });
    } catch (e) { return; }   // programme incomplet : on garde l'ancienne version jusqu'à la prochaine modification
    state.codeCourant = c;
    const debutImage = !!frameFn && !state.frameFn;
    state.frameFn = frameFn;
    if (!demarrageChange && !debutImage) { state.codeImage = c.frame; return; }   // seule la boucle d'image change : échange à chaud
    if (rienAExecuter(c)) return;
    lancer(fonctions);
    journal('Programme modifié : nouvelle version lancée.', 'info');
  }
  function arreter() {
    if (!state.running) return;
    state.running = false;
    // Éteint les LED et coupe les sorties PWM utilisées.
    Object.keys(state.cache).forEach((cle) => {
      const dernier = state.cache[cle];
      if (/^[LPT]\d+$/.test(cle) && /,[1-9]\d*$/.test(dernier)) envoyer(cle[0] + ',' + cle.slice(1) + ',0');
    });
    state.cache = {};
    puce('puceProgramme', 'Programme : arrêté', '');
    journal('Programme arrêté.', 'info');
    majBoutons();
  }
  function majBoutons() {
    const pret = sansIa() || !!state.model || state.testMode;
    $('btnDemarrer').disabled = !pret || state.running;
    $('btnArreter').disabled = !state.running;
  }

  /* ---------- Exemples, enregistrement ---------- */
  function insererExemple() {
    const c0 = state.classes[0] || 'classe A';
    ajouterConnues([c0]);
    const etat = {
      blocks: { languageVersion: 0, blocks: [{
        type: 'evt_start', x: 40, y: 30,
        next: { block: { type: 'ia_forever', inputs: { DO: { block: {
          type: 'ctrl_si_sinon',
          inputs: {
            COND: { block: { type: 'ia_reconnait', fields: { CLASSE: c0, SEUIL: 80 } } },
            DO: { block: { type: 'ard_led', fields: { PIN: '13', ETAT: '1' } } },
            ELSE: { block: { type: 'ard_led', fields: { PIN: '13', ETAT: '0' } } }
          }
        } } } } }
      }] }
    };
    Blockly.serialization.workspaces.load(etat, ws);
    journal('Exemple inséré : la LED de la broche 13 s\'allume quand « ' + c0 + ' » est reconnue.', 'info');
  }
  function insererExemple2() {
    Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks: [{
      type: 'evt_start', x: 40, y: 30,
      next: { block: { type: 'ia_forever', inputs: { DO: { block: {
        type: 'ard_led', fields: { PIN: '13', ETAT: '1' },
        next: { block: { type: 'ia_wait', inputs: { SEC: { shadow: { type: 'math_number', fields: { NUM: 0.5 } } } },
          next: { block: { type: 'ard_led', fields: { PIN: '13', ETAT: '0' },
            next: { block: { type: 'ia_wait', inputs: { SEC: { shadow: { type: 'math_number', fields: { NUM: 0.5 } } } } } } } } } }
      } } } } }
    }] } }, ws);
    journal('Exemple inséré : la LED de la broche 13 clignote pour toujours.', 'info');
  }
  function telechargerJson(donnees, nom) {
    const lien = document.createElement('a');
    lien.href = URL.createObjectURL(new Blob([JSON.stringify(donnees, null, 1)], { type: 'application/json' }));
    lien.download = nom;
    document.body.appendChild(lien); lien.click(); lien.remove();
    setTimeout(() => URL.revokeObjectURL(lien.href), 2000);
  }
  // « Télécharger » : le projet entier (nom, consigne, modèle, blocs) dans un fichier qui porte son nom.
  function telecharger() {
    const infos = state.infosProjet ? state.infosProjet() : (state.exerciceEnEdition || {});
    const modeleUrl = (!state.modeleFichiers && state.modeleUrl) || infos.modeleUrl || '';
    const ex = construireExercice({ id: infos.id, titre: state.titre, consigne: infos.consigne || '', modeleUrl: modeleUrl, depart: infos.depart });
    const nom = (fabriquerId(state.titre) || 'projet') + '.json';
    telechargerJson(ex, nom);
    journal('Projet téléchargé : ' + nom, 'info');
  }

  /* ---------- Nom du projet : un seul nom, affiché en haut à gauche ---------- */
  const TITRE_MAX = 120;
  function nomParDefaut(date) {
    const d = date || new Date();
    return 'Projet du ' + (d.getDate() === 1 ? '1er' : d.getDate()) + ' ' + d.toLocaleDateString('fr-FR', { month: 'long' });
  }
  const nettoyerTitre = (t) => String(t || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, TITRE_MAX).trim();
  function definirTitre(titre) {
    state.titre = nettoyerTitre(titre) || nomParDefaut();
    $('nomProjet').value = state.titre;
  }
  // Petit texte à côté du nom : « Enregistré », « Nom non enregistré »…
  function etatNom(texte, genre) {
    $('etatNom').textContent = texte || '';
    $('etatNom').className = genre || '';
  }
  function nomEnLecture() {
    $('nomProjet').readOnly = true;
    $('nomProjet').removeAttribute('title');
  }
  // L'utilisateur quitte le champ du nom (Entrée, Échap ou clic ailleurs).
  function validerNom() {
    if ($('nomProjet').readOnly) return;
    definirTitre(nettoyerTitre($('nomProjet').value) || state.titre);   // un nom vide est ignoré
    sauvegardeAuto();
    if (state.surRenommage) state.surRenommage();   // sur la plateforme des profs
    else renommerSurSite();
  }
  $('nomProjet').addEventListener('blur', validerNom);
  $('nomProjet').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') $('nomProjet').value = state.titre;
    if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); $('nomProjet').blur(); }
  });
  $('crayonNom').addEventListener('click', () => { $('nomProjet').focus(); $('nomProjet').select(); });

  // Repartir d'un projet vide.
  function viderProjet() {
    if (state.running) arreter();
    ws.clear();
    state.exerciceEnEdition = null;
    state.modeleUrl = '';
    state.modeleFichiers = false;
    $('modelUrl').value = '';
    definirTitre(nomParDefaut());
    etatNom('');
    majBoutonBalise();
    sauvegardeAuto();
  }
  function nouveauProjet() {
    if (ws.getAllBlocks(false).length && !confirm("Commencer un nouveau projet ? Le programme à l'écran sera effacé (pense à le télécharger si tu veux le garder).")) return;
    viderProjet();
    journal('Nouveau projet : assemble tes blocs.', 'info');
  }

  /* ---------- Menus déroulants de la barre d'outils ---------- */
  function majMenus(ouvreur) {
    document.querySelectorAll('.menu').forEach((m) => {
      const b = m.querySelector('.menu-ouvrir'), liste = m.querySelector('.menu-liste');
      const ouvrir = b === ouvreur && liste.hidden;
      liste.hidden = !ouvrir;
      b.setAttribute('aria-expanded', String(ouvrir));
    });
  }
  document.addEventListener('click', (e) => majMenus(e.target.closest('.menu-ouvrir')));
  // Blockly retient certains clics : on ferme aussi dès l'appui en dehors d'un menu.
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.menu')) majMenus(null); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') majMenus(null); });

  // Anciens programmes : « au démarrage » (avec un trou) devient « quand le programme démarre » (blocs dessous).
  function migrer(v) {
    if (Array.isArray(v)) return v.map(migrer);
    if (v && typeof v === 'object') {
      if (v.type === 'ia_start') {
        const fait = v.inputs && v.inputs.DO && v.inputs.DO.block;
        const n = { type: 'evt_start', x: v.x, y: v.y };
        if (fait) n.next = { block: migrer(fait) };
        return n;
      }
      const r = {}; Object.keys(v).forEach((k) => { r[k] = migrer(v[k]); });
      const ent = r.inputs || {};
      if (v.type === 'controls_if') {
        const n = { type: (ent.ELSE ? 'ctrl_si_sinon' : 'ctrl_si'), inputs: {} };
        if (ent.IF0) n.inputs.COND = ent.IF0;
        if (ent.DO0) n.inputs.DO = ent.DO0;
        if (ent.ELSE) n.inputs.ELSE = ent.ELSE;
        ['next', 'x', 'y'].forEach((k) => { if (r[k] !== undefined) n[k] = r[k]; });
        return n;
      }
      if (v.type === 'controls_repeat_ext') return Object.assign(r, { type: 'ctrl_repeter' });
      if (v.type === 'controls_whileUntil') {
        const n = { type: 'ctrl_tant_que', inputs: {} };
        if (ent.BOOL) n.inputs.COND = (r.fields && r.fields.MODE === 'UNTIL') ? { block: { type: 'logic_negate', inputs: { BOOL: ent.BOOL } } } : ent.BOOL;
        if (ent.DO) n.inputs.DO = ent.DO;
        ['next', 'x', 'y'].forEach((k) => { if (r[k] !== undefined) n[k] = r[k]; });
        return n;
      }
      return r;
    }
    return v;
  }
  function chargerDonnees(donnees) {
    ajouterConnues(donnees.classes || []);
    ajouterConnues(classesDansJson(donnees.blocs, []));
    ajouterMessages(messagesDansJson(donnees.blocs, []));
    Blockly.serialization.workspaces.load(migrer(donnees.blocs), ws);
    // Un programme avec des blocs IA ne peut pas rester en « Arduino seul ».
    if (sansIa() && utiliseIa(donnees.blocs)) {
      if (PAGE_SANS_IA) { alerte(AVIS_PAGE_SANS_IA); journal(AVIS_PAGE_SANS_IA, 'err'); }
      else appliquerMode('ia');
    }
  }
  function sauvegardeAuto() {
    try { localStorage.setItem(state.cleSauvegarde, JSON.stringify({ version: 1, classes: state.connues, blocs: Blockly.serialization.workspaces.save(ws), modifie: state.exercice ? state.exercice.modifie : undefined, titre: state.titre, edition: state.exerciceEnEdition || undefined })); }
    catch (e) { /* stockage indisponible : sans importance */ }
  }
  let minuterieSauvegarde = null, minuterieModification = null;
  ws.addChangeListener((e) => {
    if (e.isUiEvent) return;
    clearTimeout(minuterieSauvegarde);
    minuterieSauvegarde = setTimeout(sauvegardeAuto, 400);
    recompiler();
    clearTimeout(minuterieModification);
    minuterieModification = setTimeout(appliquerModification, 300);
  });

  /* ---------- Liaison des boutons ---------- */
  $('btnConnecter').addEventListener('click', connecter);
  $('btnTeleverser').addEventListener('click', televerser);
  $('btnDeconnecter').addEventListener('click', deconnecter);
  $('btnChargerUrl').addEventListener('click', chargerUrl);
  $('modelUrl').addEventListener('keydown', (e) => { if (e.key === 'Enter') chargerUrl(); });
  $('fichiersModele').addEventListener('change', (e) => { if (e.target.files.length) chargerFichiers(e.target.files); e.target.value = ''; });
  $('btnTest').addEventListener('click', activerTest);
  $('choixCamera').addEventListener('change', async (e) => {
    try { await demarrerCamera(e.target.value); lancerAnalyse(); }
    catch (err) { journal('Changement de caméra impossible : ' + err.message, 'err'); }
  });
  $('btnPanneau').addEventListener('click', () => majPanneau(!document.body.classList.contains('panneau-replie')));
  $('btnPleinEcran').addEventListener('click', basculerPleinEcran);
  document.addEventListener('fullscreenchange', () => {
    nommerBouton('btnPleinEcran', '⛶', document.fullscreenElement ? 'Quitter le plein écran' : 'Plein écran');
    Blockly.svgResize(ws);
  });
  $('btnRelancerCamera').addEventListener('click', () => relancerCamera(true));
  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
    navigator.mediaDevices.addEventListener('devicechange', () => { if (state.cameraPerdue) planifierRelance(800); });
  }
  $('btnDemarrer').addEventListener('click', demarrer);
  $('btnArreter').addEventListener('click', arreter);
  $('btnEnregistrer').addEventListener('click', telecharger);
  $('btnNouveau').addEventListener('click', nouveauProjet);
  $('btnEnregistrerMenu').addEventListener('click', async () => {
    if ((await verifierApi()).connecte) ouvrirDialogueExercice(); else ouvrirMesExercices();
  });
  $('btnExporterExercice').addEventListener('click', ouvrirDialogueExercice);
  $('btnMesExercices').addEventListener('click', ouvrirMesExercices);
  $('btnBalise').addEventListener('click', () => { const e = state.exerciceEnEdition; if (e && e.id) ouvrirBalise({ id: e.id, titre: state.titre }); });
  $('balFermer').addEventListener('click', () => $('dlgBalise').close());
  $('balCopier').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('balTexte').value); $('balMessage').textContent = 'Balise copiée : colle-la dans ta page.'; }
    catch (e) { $('balTexte').select(); $('balMessage').textContent = 'Copie automatique impossible : la balise est sélectionnée, fais Ctrl+C.'; }
  });
  $('mxFermer').addEventListener('click', () => $('dlgMesExercices').close());
  $('mxConnexion').addEventListener('submit', (e) => { e.preventDefault(); connexionSite(); });
  $('mxNouveau').addEventListener('click', () => { $('dlgMesExercices').close(); ouvrirDialogueExercice(); });
  $('mxDeconnexion').addEventListener('click', async () => {
    try { await appelApi('deconnexion', {}); } catch (e) { /* sans importance */ }
    state.api.connecte = false; majBoutonsApi();
    $('mxContenu').style.display = 'none'; $('mxConnexion').style.display = 'block';
    $('mxMessage').textContent = 'Tu es déconnecté.';
  });
  $('btnEnregistrerSite').addEventListener('click', () => enregistrerSurSite(false));
  $('btnFermerExercice').addEventListener('click', () => $('dlgExercice').close());
  $('exTitre').addEventListener('input', () => { if (!$('exId').dataset.modifie) $('exId').value = fabriquerId($('exTitre').value); });
  $('exId').addEventListener('input', () => { $('exId').dataset.modifie = '1'; });
  $('formExercice').addEventListener('submit', (e) => { e.preventDefault(); creerFichierExercice(); });
  $('btnRecommencer').addEventListener('click', recommencerExercice);
  $('btnOuvrir').addEventListener('click', () => $('fichierProgramme').click());
  $('fichierProgramme').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      const donnees = JSON.parse(await f.text());
      if (donnees && donnees.format === EXERCICE_FORMAT) { ouvrirExerciceFichier(donnees); return; }
      chargerDonnees(donnees);
      const nom = f.name.replace(/\.json$/i, '');
      state.exerciceEnEdition = null;
      state.modeleUrl = '';
      definirTitre(/^programme-ia-arduino/.test(nom) ? '' : nom);
      etatNom(''); majBoutonBalise(); sauvegardeAuto();
      if (state.surOuvertureFichier) state.surOuvertureFichier({ titre: state.titre });
      journal('Programme ouvert : ' + f.name, 'info');
    }
    catch (err) { journal("Ce fichier n'est pas un programme valide : " + err.message, 'err'); }
  });
  $('btnTout').addEventListener('click', () => {
    if (ws.getAllBlocks(false).length && !confirm('Effacer tous les blocs ?')) return;
    ws.clear();
  });
  $('btnEffacerJournal').addEventListener('click', () => { $('journal').innerHTML = ''; });
  window.addEventListener('beforeunload', () => { if (state.running) arreter(); });

  /* ---------- Panneau de gauche repliable, plein écran ---------- */
  function nommerBouton(id, icone, nom) {
    const b = $(id);
    b.textContent = icone; b.title = nom; b.setAttribute('aria-label', nom);
  }
  function majPanneau(replie) {
    document.body.classList.toggle('panneau-replie', replie);
    nommerBouton('btnPanneau', replie ? '▶' : '◀', replie ? 'Afficher le panneau' : 'Masquer le panneau');
    try { localStorage.setItem('ia-arduino-panneau', replie ? '1' : '0'); } catch (e) { /* sans importance */ }
    Blockly.svgResize(ws);
  }
  async function basculerPleinEcran() {
    if (document.fullscreenElement) { try { await document.exitFullscreen(); } catch (e) { /* déjà sorti */ } return; }
    if (!document.fullscreenEnabled) {
      alerte(dansIframe()
        ? "Le plein écran n'est pas autorisé ici : le site qui contient cette page doit ajouter « fullscreen » dans l'attribut allow de l'iframe."
        : "Ton navigateur n'autorise pas le plein écran sur cette page.");
      return;
    }
    try { await document.documentElement.requestFullscreen(); }
    catch (e) { journal('Plein écran impossible : ' + e.message, 'err'); }
  }
  try { if (localStorage.getItem('ia-arduino-panneau') === '1') majPanneau(true); } catch (e) { /* rien à restaurer */ }

  /* ---------- Modes : « IA + Arduino » ou « Arduino seul » ---------- */
  function appliquerMode(mode) {
    mode = PAGE_SANS_IA || mode === 'arduino' ? 'arduino' : 'ia';
    if (mode === state.mode) return;
    if (state.running) arreter();
    state.mode = mode;
    const sans = sansIa();
    document.body.classList.toggle('sans-ia', sans);
    $('choixMode').value = mode;
    $('titreOutil').textContent = sans ? 'Arduino par blocs' : 'IA + Arduino';
    if (!state.exercice) document.title = sans ? 'Arduino par blocs' : 'IA + Arduino — pilotage par webcam';
    ws.updateToolbox(sans ? boiteSansIa : boite);
    if (sans) {   // la webcam s'éteint
      clearTimeout(state.minuterieCamera);
      state.cameraPerdue = false;
      arreterCamera();
    } else if (state.model) relancerCamera(false);
    majBoutons();
    Blockly.svgResize(ws);
  }
  // Choix fait à la main dans la liste « Mode » (mémorisé dans le navigateur).
  function choisirMode(mode) {
    if (mode === 'arduino' && utiliseIa(Blockly.serialization.workspaces.save(ws))) {
      $('choixMode').value = state.mode;
      alerte("Ton programme contient des blocs « IA » : retire-les (ou « Tout effacer ») avant de passer en « Arduino seul ».");
      return;
    }
    alerte('');
    appliquerMode(mode);
    try { localStorage.setItem('ia-arduino-mode', state.mode); } catch (e) { /* sans importance */ }
  }
  $('choixMode').addEventListener('change', (e) => choisirMode(e.target.value));

  /* ---------- Exercices : fichier .json, mode élève (?exercice=nom) ---------- */
  const EXERCICE_FORMAT = 'bloc-lab-exercice';
  const ID_EXERCICE = /^[a-z0-9-]{1,60}$/;
  const exerciceValide = (ex) => !!ex && ex.format === EXERCICE_FORMAT && ex.version === 1
    && typeof ex.titre === 'string' && !!ex.blocs && typeof ex.blocs === 'object';
  function fabriquerId(titre) {
    return String(titre).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  }
  // Côté enseignant : fabriquer le fichier de l'exercice à partir de l'espace de travail.
  function ouvrirDialogueExercice() {
    const e = state.exerciceEnEdition || {};
    $('exTitre').value = state.titre;
    $('exId').value = e.id || fabriquerId(state.titre);
    $('exId').dataset.modifie = e.id ? '1' : '';
    $('exConsigne').value = e.consigne || '';
    $('exModele').value = e.modeleUrl || state.modeleUrl || '';
    $('exResultat').style.display = 'none';
    $('exResultatSite').style.display = 'none';
    $('exMessageSite').textContent = '';
    majBoutonsApi();
    $('dlgExercice').showModal();
  }
  // Lit le formulaire et fabrique l'exercice (ou null si un champ est invalide).
  function lireFormulaireExercice() {
    const id = $('exId').value.trim();
    if (!ID_EXERCICE.test(id)) { $('exId').setCustomValidity('Lettres minuscules, chiffres et tirets seulement.'); $('exId').reportValidity(); return null; }
    $('exId').setCustomValidity('');
    let url = sansIa() ? '' : $('exModele').value.trim();
    if (url && !/^https?:\/\//.test(url)) { journal('Le lien du modèle doit commencer par https://', 'err'); $('exModele').focus(); return null; }
    if (url && !url.endsWith('/')) url += '/';
    definirTitre($('exTitre').value);
    sauvegardeAuto();
    return construireExercice({ id: id, titre: state.titre, consigne: $('exConsigne').value.trim(), modeleUrl: url,
      depart: state.exerciceEnEdition && state.exerciceEnEdition.depart });
  }
  // Le « programme de départ » vu par les élèves : blocs, classes et mode. Déplacer un bloc ne compte pas.
  function signatureDepart() {
    const blocs = Blockly.serialization.workspaces.save(ws);
    ((blocs.blocks && blocs.blocks.blocks) || []).forEach((b) => { delete b.x; delete b.y; });
    return JSON.stringify([blocs, sansIa() ? [] : state.connues, state.mode]);
  }
  // « modifie » : quand cette date change, les élèves repartent du programme de départ. Elle n'est donc
  // renouvelée que si ce programme a changé depuis « depart » = { sig, date }.
  function construireExercice(infos) {
    const sans = sansIa();
    const ex = Object.assign({ format: EXERCICE_FORMAT, version: 1 }, infos.id ? { id: infos.id } : {}, {
      titre: infos.titre, consigne: infos.consigne,
      modele: !sans && infos.modeleUrl ? { url: infos.modeleUrl } : null, classes: sans ? [] : state.connues.slice(),
      blocs: Blockly.serialization.workspaces.save(ws),
      modifie: infos.depart && infos.depart.sig === signatureDepart() ? infos.depart.date : new Date().toISOString()
    });
    if (sans) ex.mode = 'arduino';   // absent = « IA + Arduino » (anciens exercices)
    return ex;
  }
  function baliseIframe(id, titre, base) {
    const titreHtml = String(titre).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    return '<iframe src="' + base + '?exercice=' + id + '" title="' + titreHtml + '" allow="serial; camera; fullscreen" style="width:100%; height:90vh; border:0"></iframe>';
  }
  // Fenêtre « Balise iframe » : le code à coller dans la page du site, pour l'exercice ouvert.
  function ouvrirBalise(e) {
    const surSite = location.protocol !== 'file:';
    $('balTexte').value = baliseIframe(e.id, e.titre, surSite ? adresseOutil() : ADRESSE_EXEMPLE);
    $('balMessage').textContent = 'Exercice « ' + e.titre + ' ». ' + (surSite ? '' : "Remplace VOTRE-SITE par l'adresse de ton site. ") + 'Colle cette balise dans la page où les élèves doivent le voir :';
    $('dlgBalise').showModal();
  }
  function majBoutonBalise() {
    const e = state.exerciceEnEdition;
    $('btnBalise').style.display = e && e.id ? '' : 'none';
  }
  const ADRESSE_EXEMPLE = 'https://VOTRE-SITE/atelier-blocs/' + (PAGE_SANS_IA ? 'arduino.html' : '');
  // Adresse de l'outil sans ce qui suit le « ? » ni « index.html ».
  const adresseOutil = () => location.href.split(/[?#]/)[0].replace(/index\.html$/, '');
  function creerFichierExercice() {
    const ex = lireFormulaireExercice();
    if (!ex) return;
    telechargerJson(ex, ex.id + '.json');
    const avant = state.exerciceEnEdition || {};
    const surSite = !!avant.surSite && avant.id === ex.id;   // la version du site, elle, ne change pas
    state.exerciceEnEdition = { id: ex.id, consigne: ex.consigne, modeleUrl: ex.modele ? ex.modele.url : '',
      depart: { sig: signatureDepart(), date: ex.modifie },
      surSite: surSite, titreSite: surSite ? avant.titreSite : undefined, modifie: surSite ? avant.modifie : undefined };
    sauvegardeAuto();
    $('exBalise').value = baliseIframe(ex.id, ex.titre, ADRESSE_EXEMPLE);
    $('exFichier').textContent = 'exercices/' + ex.id + '.json';
    $('exResultatSite').style.display = 'none';
    $('exResultat').style.display = 'block';
    majBoutonBalise();
    journal('Exercice exporté : ' + ex.id + '.json', 'info');
  }

  /* ---------- Enregistrement sur le site (api.php) ---------- */
  async function appelApi(action, corps) {
    if (location.protocol === 'file:') throw new Error('hors site');
    const opt = { credentials: 'same-origin', cache: 'no-store', headers: { 'X-Requested-With': 'bloc-lab' } };
    if (corps !== undefined) { opt.method = 'POST'; opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(corps); }
    const r = await fetch(new URL('api.php?action=' + action, location.href), opt);
    let d = null;
    try { d = await r.json(); } catch (e) { /* pas de réponse JSON */ }
    if (!d || typeof d.ok !== 'boolean') throw new Error('api indisponible');
    return Object.assign({ statut: r.status }, d);
  }
  function majBoutonsApi() {
    $('btnEnregistrerSite').style.display = state.api.connecte ? '' : 'none';
  }
  async function verifierApi() {
    try {
      const d = await appelApi('etat');
      state.api.disponible = !!d.configure;
      state.api.connecte = !!d.connecte;
    } catch (e) { state.api.disponible = false; state.api.connecte = false; }
    majBoutonsApi();
    return state.api;
  }
  async function ouvrirMesExercices() {
    $('mxMessage').textContent = '';
    $('mxConnexion').style.display = 'none';
    $('mxContenu').style.display = 'none';
    $('dlgMesExercices').showModal();
    await verifierApi();
    let etat = null;
    try { etat = await appelApi('etat'); } catch (e) { /* api absente */ }
    if (!etat) {
      $('mxMessage').textContent = "Cette fonction marche seulement sur ton site, avec le fichier api.php à côté de index.html (voir le README). Tu peux toujours utiliser « Exporter comme exercice » pour télécharger un fichier.";
    } else if (!etat.configure) {
      $('mxMessage').textContent = "api.php est bien là, mais il manque le fichier config.php (ton mot de passe). Lance « npm run mot-de-passe » sur ton PC, puis envoie site/config.php à côté de index.html.";
    } else if (!etat.connecte) {
      $('mxMessage').textContent = 'Entre ton mot de passe enseignant.';
      $('mxConnexion').style.display = 'block';
      $('mxMdp').focus();
    } else {
      await afficherListeExercices();
    }
  }
  async function connexionSite() {
    $('mxMessage').textContent = 'Connexion…';
    try {
      const d = await appelApi('connexion', { motdepasse: $('mxMdp').value });
      $('mxMdp').value = '';
      if (!d.ok) { $('mxMessage').textContent = d.erreur || 'Connexion impossible.'; return; }
      state.api.connecte = true; majBoutonsApi();
      $('mxConnexion').style.display = 'none';
      await afficherListeExercices();
    } catch (e) { $('mxMessage').textContent = "Impossible de joindre api.php : " + e.message; }
  }
  async function afficherListeExercices() {
    $('mxContenu').style.display = 'block';
    $('mxMessage').textContent = '';
    const ul = $('mxListe');
    ul.textContent = '';
    let d;
    try { d = await appelApi('liste'); } catch (e) { $('mxMessage').textContent = 'Liste impossible : ' + e.message; return; }
    if (!d.ok) {
      if (d.statut === 401) { state.api.connecte = false; majBoutonsApi(); $('mxContenu').style.display = 'none'; $('mxConnexion').style.display = 'block'; }
      $('mxMessage').textContent = d.erreur || 'Liste impossible.'; return;
    }
    if (!d.exercices.length) { $('mxMessage').textContent = "Aucun exercice enregistré pour l'instant."; return; }
    d.exercices.forEach((e) => {
      const li = document.createElement('li');
      const nom = document.createElement('span');
      const t = document.createElement('b'); t.textContent = e.titre;
      const i = document.createElement('small'); i.textContent = ' ' + e.id + (e.modifie ? ' — ' + e.modifie.slice(0, 10) : '');
      nom.append(t, i);
      li.appendChild(nom);
      const actions = document.createElement('span');
      [['Ouvrir', () => ouvrirDepuisSite(e.id)], ['Dupliquer', () => dupliquerSurSite(e.id)], ['Balise iframe', () => { $('dlgMesExercices').close(); ouvrirBalise(e); }], ['Supprimer', () => supprimerSurSite(e)]].forEach(([texte, f]) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'mini'; b.textContent = texte;
        b.addEventListener('click', f); actions.appendChild(b);
      });
      li.appendChild(actions);
      ul.appendChild(li);
    });
  }
  async function lireExerciceSite(id) {
    const r = await fetch(new URL('exercices/' + id + '.json', location.href), { cache: 'no-store' });
    if (!r.ok) throw new Error('erreur ' + r.status);
    const ex = await r.json();
    if (!exerciceValide(ex)) throw new Error('fichier invalide');
    return ex;
  }
  async function ouvrirDepuisSite(id) {
    try {
      const ex = await lireExerciceSite(id);
      ouvrirExerciceFichier(ex);
      Object.assign(state.exerciceEnEdition, { surSite: true, titreSite: ex.titre });
      sauvegardeAuto();
      $('dlgMesExercices').close();
    } catch (e) { $('mxMessage').textContent = "Impossible d'ouvrir l'exercice : " + e.message; }
  }
  async function dupliquerSurSite(id) {
    try {
      const ex = await lireExerciceSite(id);
      const existants = (await appelApi('liste')).exercices.map((x) => x.id);
      let nouveau = (id + '-copie').slice(0, 60), n = 2;
      while (existants.includes(nouveau)) nouveau = (id.slice(0, 54) + '-copie-' + n++);
      ex.id = nouveau; ex.titre = ('Copie de ' + ex.titre).slice(0, 120);
      const d = await appelApi('enregistrer', { exercice: ex, modifieAttendu: null });
      if (!d.ok) { $('mxMessage').textContent = d.erreur || 'Duplication impossible.'; return; }
      journal('Exercice dupliqué : ' + nouveau, 'info');
      await afficherListeExercices();
    } catch (e) { $('mxMessage').textContent = 'Duplication impossible : ' + e.message; }
  }
  async function supprimerSurSite(e) {
    if (!confirm('Supprimer l\'exercice « ' + e.titre + ' » ? Les élèves ne pourront plus l\'ouvrir. (Une copie reste dans la corbeille du site.)')) return;
    try {
      const d = await appelApi('supprimer', { id: e.id });
      if (!d.ok) { $('mxMessage').textContent = d.erreur || 'Suppression impossible.'; return; }
      if (state.exerciceEnEdition && state.exerciceEnEdition.id === e.id) { state.exerciceEnEdition.surSite = false; delete state.exerciceEnEdition.modifie; sauvegardeAuto(); }
      journal('Exercice supprimé : ' + e.id, 'info');
      await afficherListeExercices();
    } catch (err) { $('mxMessage').textContent = 'Suppression impossible : ' + err.message; }
  }
  async function enregistrerSurSite(ecraser) {
    await fileSite;   // un renommage en cours passe d'abord
    const ex = lireFormulaireExercice();
    if (!ex) return;
    const sig = signatureDepart();
    const enEdition = state.exerciceEnEdition || {};
    const attendu = enEdition.id === ex.id && enEdition.modifie ? enEdition.modifie : null;
    $('exMessageSite').textContent = 'Enregistrement…';
    let d;
    try { d = await appelApi('enregistrer', { exercice: ex, modifieAttendu: attendu, ecraser: !!ecraser }); }
    catch (e) { $('exMessageSite').textContent = "Impossible de joindre le site : " + e.message; return; }
    if (d.statut === 409 && d.conflit) {
      if (confirm('Cet exercice a été modifié ailleurs depuis que tu l\'as ouvert. Remplacer quand même la version du site ? (L\'ancienne version est gardée.)')) return enregistrerSurSite(true);
      $('exMessageSite').textContent = 'Enregistrement annulé.'; return;
    }
    if (d.statut === 401) { state.api.connecte = false; majBoutonsApi(); $('exMessageSite').textContent = 'Tu n\'es plus connecté : ouvre « Mes exercices » et reconnecte-toi.'; return; }
    if (!d.ok) { $('exMessageSite').textContent = d.erreur || 'Enregistrement impossible.'; return; }
    state.exerciceEnEdition = { id: ex.id, consigne: ex.consigne, modeleUrl: ex.modele ? ex.modele.url : '', modifie: d.modifie,
      surSite: true, titreSite: ex.titre, depart: { sig: sig, date: d.depart || ex.modifie } };
    etatNom('');
    sauvegardeAuto();
    $('exMessageSite').textContent = 'Enregistré sur ton site : exercices/' + ex.id + '.json';
    $('exBaliseSite').value = baliseIframe(ex.id, ex.titre, adresseOutil());
    $('exResultat').style.display = 'none';
    $('exResultatSite').style.display = 'block';
    majBoutonBalise();
    journal('Exercice enregistré sur le site : ' + ex.id, 'info');
  }
  // Changer seulement le nom d'un exercice du site : ni le programme ni la date vue par les élèves ne bougent.
  let fileSite = Promise.resolve();
  function renommerSurSite() {
    fileSite = fileSite.then(async () => {
      const e = state.exerciceEnEdition;
      if (!e || !e.surSite || e.titreSite === state.titre) return;
      const titre = state.titre;
      const echec = (pourquoi) => { etatNom('● Nom non enregistré sur le site', 'attente'); alerte('Le nom n\'a pas été enregistré sur ton site. ' + pourquoi); journal(pourquoi, 'err'); };
      etatNom('Enregistrement du nom…');
      let d;
      try { d = await appelApi('renommer', { id: e.id, titre: titre }); }
      catch (x) { return echec('Le site est injoignable.'); }
      if (d.statut === 401) { state.api.connecte = false; majBoutonsApi(); return echec('Tu n\'es plus connecté : ouvre « Mes exercices », reconnecte-toi, puis valide de nouveau le nom.'); }
      if (!d.ok) return echec(d.erreur === 'Action inconnue.' ? 'Envoie la nouvelle version de api.php sur ton site.' : (d.erreur || ''));
      e.titreSite = titre;
      if (e.modifie === d.precedent) e.modifie = d.modifie;   // sinon : modifié ailleurs, le prochain enregistrement le signalera
      alerte('');
      etatNom('✓ Nom enregistré sur ton site', 'ok');
      journal('Exercice renommé sur le site : « ' + titre + ' »', 'info');
      sauvegardeAuto();
    }).catch((x) => journal('Renommage impossible : ' + x.message, 'err'));
    return fileSite;
  }
  // Côté enseignant : rouvrir un exercice pour le modifier.
  function ouvrirExerciceFichier(ex) {
    if (!exerciceValide(ex)) { journal("Ce fichier n'est pas un exercice valide.", 'err'); return; }
    appliquerMode(ex.mode);
    chargerDonnees({ classes: ex.classes || [], blocs: ex.blocs });
    definirTitre(ex.titre);
    etatNom('');
    state.modeleUrl = '';
    // « revision » (api.php) sert à détecter les conflits ; « modifie » est la date vue par les élèves.
    state.exerciceEnEdition = { id: ex.id || '', consigne: ex.consigne || '', modeleUrl: (ex.modele && ex.modele.url) || '', modifie: ex.revision || ex.modifie || '',
      depart: ex.modifie ? { sig: signatureDepart(), date: ex.modifie } : undefined };
    if (ex.modele && ex.modele.url) $('modelUrl').value = ex.modele.url;
    majBoutonBalise();
    sauvegardeAuto();
    if (state.surOuvertureFichier) { state.surOuvertureFichier(ex); return; }   // sur la plateforme des profs
    journal('Exercice ouvert : « ' + ex.titre + ' ».', 'info');
  }
  // Côté élève : la page est ouverte avec ?exercice=nom.
  async function demarrerModeExercice(id) {
    document.body.classList.add('mode-exercice');
    nomEnLecture();
    if (!ID_EXERCICE.test(id)) { alerte("Le nom de l'exercice n'est pas valide."); return; }
    if (location.protocol === 'file:') { alerte("Les exercices fonctionnent depuis un site (adresse https), pas depuis un fichier ouvert sur l'ordinateur."); return; }
    let ex;
    try {
      const r = await fetch(new URL('exercices/' + id + '.json', location.href), { cache: 'no-store' });
      if (!r.ok) throw new Error('erreur ' + r.status);
      ex = await r.json();
    } catch (e) { alerte('Cet exercice est introuvable. Vérifie le lien.'); journal('Exercice introuvable : ' + e.message, 'err'); return; }
    await afficherExercice(ex, id);
  }
  // Côté élève, copie HTML autonome : l'exercice est écrit dans la page (export depuis la plateforme des profs).
  async function demarrerExerciceIntegre(balise) {
    document.body.classList.add('mode-exercice');
    nomEnLecture();
    let ex = null;
    try { ex = JSON.parse(balise.textContent); } catch (e) { /* signalé juste après */ }
    await afficherExercice(ex, balise.dataset.id || 'integre');
  }
  async function afficherExercice(ex, id) {
    if (!exerciceValide(ex)) { alerte("Ce fichier n'est pas un exercice valide."); return; }
    state.exercice = ex;
    appliquerMode(ex.mode);
    state.cleSauvegarde = 'ia-arduino-exercice-' + id;
    document.title = ex.titre;
    definirTitre(ex.titre);
    $('exTitreAff').textContent = ex.titre;
    $('exConsigneAff').textContent = ex.consigne || '';
    $('bandeauExercice').style.display = ex.consigne ? 'block' : 'none';
    let depart = { classes: ex.classes || [], blocs: ex.blocs };
    try {
      const sauve = JSON.parse(localStorage.getItem(state.cleSauvegarde) || 'null');
      if (sauve && sauve.blocs) {
        if (sauve.modifie === ex.modifie) depart = sauve;
        else journal("L'exercice a été mis à jour : le programme de départ est rechargé.", 'info');
      }
    } catch (e) { /* rien à restaurer */ }
    chargerDonnees(depart);
    if (PAGE_SANS_IA && ex.modele) { alerte(AVIS_PAGE_SANS_IA); return; }
    if (sansIa()) return;
    let u = '';
    if (ex.modele && ex.modele.dossier) u = new URL('exercices/' + id + '/', location.href).href;
    else if (ex.modele && /^https?:\/\//.test(ex.modele.url || '')) u = ex.modele.url.endsWith('/') ? ex.modele.url : ex.modele.url + '/';
    if (u) {
      document.body.classList.add('modele-fourni');
      if (!(await chargerModeleDepuis(u))) {
        document.body.classList.remove('modele-fourni');
        alerte("Le modèle n'a pas pu être chargé. Vérifie la connexion Internet ou charge-le toi-même dans l'étape 2.");
      }
    }
  }
  function recommencerExercice() {
    if (!state.exercice) return;
    if (ws.getAllBlocks(false).length && !confirm('Recommencer avec le programme de départ ? Tes changements seront perdus.')) return;
    if (state.running) arreter();
    try { localStorage.removeItem(state.cleSauvegarde); } catch (e) { /* sans importance */ }
    chargerDonnees({ classes: state.exercice.classes || [], blocs: state.exercice.blocs });
    journal('Programme de départ rechargé.', 'info');
  }

  /* ---------- Démarrage : restauration du dernier programme ---------- */
  const idExercice = new URLSearchParams(location.search).get('exercice');
  const exerciceIntegre = document.getElementById('exerciceIntegre');
  definirTitre(nomParDefaut());
  if (PAGE_SANS_IA) {
    state.cleSauvegarde = 'bloc-lab-arduino-programme';   // brouillon séparé de celui de la page avec IA
    appliquerMode('arduino');
  } else if (idExercice === null && !exerciceIntegre) {
    try { appliquerMode(localStorage.getItem('ia-arduino-mode')); } catch (e) { /* mode IA */ }
  }
  if (window.SGINFO && idExercice !== null) {
    // Éditeur sur la plateforme : plateforme.js ouvre l'exercice. Le brouillon habituel n'est pas écrasé.
    state.cleSauvegarde = 'ia-arduino-plateforme-' + idExercice;
  } else if (exerciceIntegre) {
    demarrerExerciceIntegre(exerciceIntegre);
  } else if (idExercice !== null) {
    demarrerModeExercice(idExercice);
  } else {
    if (location.protocol !== 'file:' && !window.SGINFO) verifierApi();
    try {
      const sauve = JSON.parse(localStorage.getItem(state.cleSauvegarde) || 'null');
      if (sauve && sauve.blocs) {
        chargerDonnees(sauve);
        if (sauve.titre) definirTitre(sauve.titre);
        state.exerciceEnEdition = sauve.edition || null;
        majBoutonBalise();
      }
    } catch (e) { /* rien à restaurer */ }
  }
  recompiler();
  majPuceCarte();
  journal(sansIa() ? 'Bienvenue ! Connecte la carte, assemble les blocs, puis clique sur Démarrer.'
    : 'Bienvenue ! Étape 1 : connecte la carte. Étape 2 : charge le modèle. Étape 3 : assemble les blocs, puis clique sur Démarrer.', 'info');

  // Accès pour les tests automatiques
  window.iaArduino = {
    journal, appliquerMode, sansIa, exerciceValide, conseilIframe, dansIframe, migrer, activerModele, fabriquerId, verifierApi, state, ws, boite, chargerDonnees, compiler, texteCode, ai, out, demarrer, arreter, simuler, activerTest, insererExemple, insererExemple2,
    definirTitre, nomParDefaut, etatNom, viderProjet, signatureDepart };
})();
