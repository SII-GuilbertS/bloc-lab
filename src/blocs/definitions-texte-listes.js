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
