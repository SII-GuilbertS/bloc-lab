  /* ---------- Exemples, enregistrement ---------- */
  function insererExemple() {
    const c0 = state.classes[0] || 'classe A';
    ajouterConnues([c0]);
    const etat = {
      blocks: { languageVersion: 0, blocks: [{
        type: 'evt_start', x: 40, y: 30,
        next: { block: { type: 'ia_forever', inputs: { DO: { block: {
          type: 'ctrl_si_sinon',
          inputs: {
            COND: { block: { type: 'ia_reconnait', fields: { CLASSE: c0, SEUIL: 80 } } },
            DO: { block: { type: 'ard_led', fields: { PIN: '13', ETAT: '1' } } },
            ELSE: { block: { type: 'ard_led', fields: { PIN: '13', ETAT: '0' } } }
          }
        } } } } }
      }] }
    };
    Blockly.serialization.workspaces.load(etat, ws);
    journal('Exemple inséré : la LED de la broche 13 s\'allume quand « ' + c0 + ' » est reconnue.', 'info');
  }
  function insererExemple2() {
    Blockly.serialization.workspaces.load({ blocks: { languageVersion: 0, blocks: [{
      type: 'evt_start', x: 40, y: 30,
      next: { block: { type: 'ia_forever', inputs: { DO: { block: {
        type: 'ard_led', fields: { PIN: '13', ETAT: '1' },
        next: { block: { type: 'ia_wait', inputs: { SEC: { shadow: { type: 'math_number', fields: { NUM: 0.5 } } } },
          next: { block: { type: 'ard_led', fields: { PIN: '13', ETAT: '0' },
            next: { block: { type: 'ia_wait', inputs: { SEC: { shadow: { type: 'math_number', fields: { NUM: 0.5 } } } } } } } } } }
      } } } } }
    }] } }, ws);
    journal('Exemple inséré : la LED de la broche 13 clignote pour toujours.', 'info');
  }
