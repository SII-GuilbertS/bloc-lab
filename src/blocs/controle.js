  /* ---------- Contrôle : conditions, boucles, attentes, arrêt, chronomètre ---------- */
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

  // --- Code produit par ces blocs ---
  G.INFINITE_LOOP_TRAP = 'await out.tick();\n';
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
  G.forBlock['cap_chrono'] = function () { return ['out.chrono()', O.FUNCTION_CALL]; };
  G.forBlock['cap_raz_chrono'] = function () { return 'out.razChrono();\n'; };
  G.forBlock['ia_wait'] = function (b, g) {
    return 'await out.wait(' + (g.valueToCode(b, 'SEC', O.NONE) || '1') + ');\n';
  };

