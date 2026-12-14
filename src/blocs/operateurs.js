  /* ---------- Opérateurs : texte, hasard, changement d'échelle ---------- */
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

  // --- Code produit par ces blocs ---
  G.forBlock['txt_assembler'] = function (b, g) { return ['(String(' + deux(b, g, 'A', "''") + ') + String(' + deux(b, g, 'B', "''") + '))', O.ATOMIC]; };
  G.forBlock['txt_longueur'] = function (b, g) { return ['String(' + deux(b, g, 'T', "''") + ').length', O.MEMBER]; };
  G.forBlock['txt_lettre'] = function (b, g) { return ['out.lettre(' + deux(b, g, 'N', '1') + ', ' + deux(b, g, 'T', "''") + ')', O.FUNCTION_CALL]; };
  G.forBlock['txt_contient'] = function (b, g) { return ['String(' + deux(b, g, 'T', "''") + ').includes(String(' + deux(b, g, 'U', "''") + '))', O.FUNCTION_CALL]; };
  G.forBlock['math_random_int'] = function (b, g) {
    return ['out.alea(' + (g.valueToCode(b, 'FROM', O.NONE) || '0') + ', ' + (g.valueToCode(b, 'TO', O.NONE) || '0') + ')', O.FUNCTION_CALL];
  };
  G.forBlock['op_map'] = function (b, g) {
    const c = (n, d) => g.valueToCode(b, n, O.NONE) || d;
    return ['out.map(' + c('X', '0') + ', ' + c('A', '0') + ', ' + c('B', '1023') + ', ' + c('C', '0') + ', ' + c('D', '255') + ')', O.FUNCTION_CALL];
  };

