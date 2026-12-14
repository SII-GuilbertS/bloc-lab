  /* ---------- Son : buzzer ---------- */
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

  // --- Code produit par ces blocs ---
  // Son
  G.forBlock['son_note'] = function (b, g) {
    return 'await out.note(' + Number(b.getFieldValue('PIN')) + ', ' + Number(b.getFieldValue('NOTE')) + ', ' + deux(b, g, 'DUREE', '0.5') + ');\n';
  };
  G.forBlock['son_freq'] = function (b, g) { return 'out.son(' + Number(b.getFieldValue('PIN')) + ', ' + deux(b, g, 'FREQ', '440') + ');\n'; };
  G.forBlock['son_stop'] = function (b) { return 'out.son(' + Number(b.getFieldValue('PIN')) + ', 0);\n'; };

