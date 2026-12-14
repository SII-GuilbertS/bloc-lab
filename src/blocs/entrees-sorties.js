  /* ---------- Arduino : broches, LED, capteurs, servomoteur, journal ---------- */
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

  // --- Code produit par ces blocs ---
  G.forBlock['ard_mode'] = function (b) {
    return 'out.mode(' + Number(b.getFieldValue('PIN')) + ', ' + Number(b.getFieldValue('MODE')) + ');\n';
  };
  G.forBlock['ard_analog'] = function (b) {
    return ['await out.readAnalog(' + Number(b.getFieldValue('PIN')) + ')', O.AWAIT !== undefined ? O.AWAIT : O.FUNCTION_CALL];
  };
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

