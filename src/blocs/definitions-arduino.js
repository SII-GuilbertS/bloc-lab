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

