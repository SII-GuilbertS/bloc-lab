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
