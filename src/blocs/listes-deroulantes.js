  /* ---------- Classes connues ---------- */
  function ajouterConnues(liste) {
    liste.forEach((c) => { if (c && !state.connues.includes(c)) state.connues.push(c); });
  }
  function messagesDansJson(obj, acc) {
    if (obj && typeof obj === 'object') {
      if (obj.fields && typeof obj.fields.MSG === 'string') acc.push(obj.fields.MSG);
      Object.keys(obj).forEach((k) => messagesDansJson(obj[k], acc));
    }
    return acc;
  }
  function classesDansJson(obj, acc) {
    if (obj && typeof obj === 'object') {
      if (obj.fields && typeof obj.fields.CLASSE === 'string') acc.push(obj.fields.CLASSE);
      Object.keys(obj).forEach((k) => classesDansJson(obj[k], acc));
    }
    return acc;
  }
  function classesUtilisees() {
    return classesDansJson(Blockly.serialization.workspaces.save(ws), []);
  }
  function actualiserListes() {
    // Redessine les listes déroulantes des blocs IA.
    ws.getAllBlocks(false).forEach((b) => {
      const champ = b.getField('CLASSE');
      if (champ && champ.forceRerender) champ.forceRerender();
    });
  }

