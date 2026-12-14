  /* ---------- IA : reconnaissance d'images ---------- */
  function optionsClasses() {
    return state.connues.length ? state.connues.map((c) => [c, c]) : [['(charger un modèle)', '']];
  }
  const BLOCS_IA = ['ia_reconnait', 'ia_confiance', 'ia_top', 'ia_hat'];
  const utiliseIa = (obj) => !!obj && typeof obj === 'object' && (BLOCS_IA.includes(obj.type) || Object.values(obj).some(utiliseIa));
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

  // --- Code produit par ces blocs ---
  G.forBlock['ia_reconnait'] = function (b) {
    return ['ai.is(' + JSON.stringify(b.getFieldValue('CLASSE')) + ', ' + Number(b.getFieldValue('SEUIL')) + ')', O.FUNCTION_CALL];
  };
  G.forBlock['ia_confiance'] = function (b) {
    return ['ai.conf(' + JSON.stringify(b.getFieldValue('CLASSE')) + ')', O.FUNCTION_CALL];
  };
  G.forBlock['ia_top'] = function () { return ['ai.top()', O.FUNCTION_CALL]; };

