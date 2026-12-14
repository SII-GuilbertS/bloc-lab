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
