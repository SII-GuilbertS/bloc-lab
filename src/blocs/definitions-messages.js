  /* Messages : liste déroulante des noms déjà utilisés + « Nouveau message… ». */
  function ajouterMessages(liste) {
    liste.forEach((m) => { if (m && !state.messages.includes(m)) state.messages.push(m); });
  }
  function champMessage() {
    return new Blockly.FieldDropdown(
      () => state.messages.map((m) => [m, m]).concat([['Nouveau message…', '__NEW__']]),
      (v) => {
        if (v !== '__NEW__') return v;
        const n = (window.prompt('Nom du nouveau message :', '') || '').trim();
        if (!n) return null;
        ajouterMessages([n]);
        return n;
      });
  }
  Blockly.Blocks['evt_message'] = {
    init: function () {
      this.appendDummyInput().appendField('quand je reçois').appendField(champMessage(), 'MSG');
      this.setNextStatement(true);
      this.setStyle('ev_blocks');
      this.setTooltip("Les blocs placés dessous sont exécutés chaque fois que le message est envoyé (par le bloc « envoyer le message »).");
    }
  };
  Blockly.Blocks['evt_quand'] = {
    init: function () {
      this.appendValueInput('COND').setCheck('Boolean').appendField('quand');
      this.setInputsInline(true);
      this.setNextStatement(true);
      this.setStyle('ev_blocks');
      this.setTooltip("Surveille la condition : les blocs dessous sont exécutés chaque fois qu'elle passe de « faux » à « vrai ».");
    }
  };
  Blockly.Blocks['evt_broche'] = {
    init: function () {
      this.appendDummyInput()
        .appendField('quand la broche')
        .appendField(new Blockly.FieldDropdown(BROCHES), 'PIN')
        .appendField('passe à')
        .appendField(new Blockly.FieldDropdown([['haut', '1'], ['bas', '0']]), 'ETAT');
      this.setNextStatement(true);
      this.setStyle('ev_blocks');
      this.setTooltip("Surveille la broche (un bouton, par exemple) : les blocs dessous sont exécutés chaque fois qu'elle change pour l'état choisi.");
    }
  };
  Blockly.Blocks['evt_envoyer'] = {
    init: function () {
      this.appendDummyInput().appendField('envoyer le message').appendField(champMessage(), 'MSG');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('ev_blocks');
      this.setTooltip("Déclenche tous les blocs « quand je reçois » de ce message, puis continue sans attendre.");
    }
  };
  Blockly.Blocks['evt_envoyer_attendre'] = {
    init: function () {
      this.appendDummyInput().appendField('envoyer le message').appendField(champMessage(), 'MSG').appendField('et attendre');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('ev_blocks');
      this.setTooltip("Déclenche les blocs « quand je reçois » de ce message et attend qu'ils aient fini avant de continuer.");
    }
  };
