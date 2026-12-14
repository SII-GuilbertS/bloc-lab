  /* ---------- Variables, listes et « mes blocs » ---------- */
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
  // « Mes blocs » : fonctions asynchrones rangées dans l'objet P, définies au début de chaque pile (elles voient donc « out » et « v »).
  const defProcedure = (b, g, retour) => {
    const params = b.getVars().map((_, i) => '_p' + i).join(', ');
    let corps = g.statementToCode(b, 'STACK');
    if (retour) corps += '  return ' + (g.valueToCode(b, 'RETURN', O.NONE) || 'null') + ';\n';
    return 'P[' + JSON.stringify(b.getFieldValue('NAME')) + '] = async function (' + params + ') {\n' + corps + '};\n';
  };
  const appelProcedure = (b, g) => {
    const nom = JSON.stringify(b.getFieldValue('NAME'));
    const args = (b.arguments_ || []).map((_, i) => g.valueToCode(b, 'ARG' + i, O.NONE) || 'null').join(', ');
    return '(await (P[' + nom + '] || out.procManquante(' + nom + '))(' + args + '))';
  };

  // --- Code produit par ces blocs ---
  G.forBlock['variables_get'] = function (b) { return ['(' + refVariable(b) + ' ?? 0)', O.ATOMIC]; };
  G.forBlock['variables_set'] = function (b, g) {
    return refVariable(b) + ' = ' + (g.valueToCode(b, 'VALUE', O.NONE) || '0') + ';\n';
  };
  G.forBlock['math_change'] = function (b, g) {
    const n = refVariable(b);
    return n + ' = (Number(' + n + ') || 0) + (Number(' + (g.valueToCode(b, 'DELTA', O.NONE) || '0') + ') || 0);\n';
  };
  G.forBlock['procedures_defnoreturn'] = function (b, g) { return defProcedure(b, g, false); };
  G.forBlock['procedures_defreturn'] = function (b, g) { return defProcedure(b, g, true); };
  G.forBlock['procedures_callnoreturn'] = function (b, g) { return appelProcedure(b, g) + ';\n'; };
  G.forBlock['procedures_callreturn'] = function (b, g) { return [appelProcedure(b, g), O.ATOMIC]; };
  G.forBlock['procedures_ifreturn'] = function (b, g) {
    const valeur = b.hasReturnValue_ ? (g.valueToCode(b, 'VALUE', O.NONE) || 'null') : '';
    return 'if (' + (g.valueToCode(b, 'CONDITION', O.NONE) || 'false') + ') {\n  return ' + valeur + ';\n}\n';
  };
  // Listes : tableaux rangés dans « v », à partir de la position 1.
  G.forBlock['lst_ajouter'] = function (b, g) { return 'out.liste(v, ' + nomVariable(b) + ').push(' + deux(b, g, 'X', "''") + ');\n'; };
  G.forBlock['lst_supprimer'] = function (b, g) { return 'out.lSupprimer(v, ' + nomVariable(b) + ', ' + deux(b, g, 'N', '1') + ');\n'; };
  G.forBlock['lst_vider'] = function (b) { return 'out.liste(v, ' + nomVariable(b) + ').length = 0;\n'; };
  G.forBlock['lst_inserer'] = function (b, g) { return 'out.lInserer(v, ' + nomVariable(b) + ', ' + deux(b, g, 'N', '1') + ', ' + deux(b, g, 'X', "''") + ');\n'; };
  G.forBlock['lst_remplacer'] = function (b, g) { return 'out.lRemplacer(v, ' + nomVariable(b) + ', ' + deux(b, g, 'N', '1') + ', ' + deux(b, g, 'X', "''") + ');\n'; };
  G.forBlock['lst_element'] = function (b, g) { return ['out.lElement(v, ' + nomVariable(b) + ', ' + deux(b, g, 'N', '1') + ')', O.FUNCTION_CALL]; };
  G.forBlock['lst_longueur'] = function (b) { return ['out.liste(v, ' + nomVariable(b) + ').length', O.MEMBER]; };
  G.forBlock['lst_contient'] = function (b, g) { return ['out.liste(v, ' + nomVariable(b) + ').some((e) => String(e) === String(' + deux(b, g, 'X', "''") + '))', O.FUNCTION_CALL]; };

