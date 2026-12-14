  const ws = Blockly.inject('blocklyDiv', {
    toolbox: boite,
    renderer: 'mblock',
    theme: THEME,
    media: 'media/',
    trashcan: false,
    zoom: { controls: false, wheel: true, startScale: 0.95, maxScale: 1.8, minScale: 0.5, scaleSpeed: 1.1 },
    grid: { spacing: 24, length: 2, colour: '#e2e8f0', snap: true },
    move: { scrollbars: true, drag: true, wheel: false }
  });
  ws.addChangeListener(Blockly.Events.disableOrphans);
  // Catégorie « Listes » : bouton de création + un jeu de blocs pour les listes existantes.
  ws.registerButtonCallback('creerListe', () => {
    const n = (window.prompt('Nom de la nouvelle liste :', '') || '').trim();
    if (!n) return;
    if (ws.getAllVariables().some((x) => x.name === n)) { journal('Une variable ou une liste s\'appelle déjà « ' + n + ' ».', 'err'); return; }
    ws.createVariable(n, 'Liste');
    ws.refreshToolboxSelection();
  });
  ws.registerToolboxCategoryCallback('LISTES', () => {
    const contenu = [{ kind: 'button', text: 'Créer une liste…', callbackKey: 'creerListe' }];
    const liste = ws.getVariablesOfType('Liste');
    if (!liste.length) return contenu;
    const f = { VAR: { id: liste[liste.length - 1].getId() } };
    const nb = (n) => ({ shadow: { type: 'math_number', fields: { NUM: n } } });
    const tx = (t) => ({ shadow: { type: 'text', fields: { TEXT: t } } });
    return contenu.concat([
      { kind: 'block', type: 'lst_ajouter', fields: f, inputs: { X: tx('chose') } },
      { kind: 'block', type: 'lst_supprimer', fields: f, inputs: { N: nb(1) } },
      { kind: 'block', type: 'lst_vider', fields: f },
      { kind: 'block', type: 'lst_inserer', fields: f, inputs: { X: tx('chose'), N: nb(1) } },
      { kind: 'block', type: 'lst_remplacer', fields: f, inputs: { N: nb(1), X: tx('chose') } },
      { kind: 'block', type: 'lst_element', fields: f, inputs: { N: nb(1) } },
      { kind: 'block', type: 'lst_longueur', fields: f },
      { kind: 'block', type: 'lst_contient', fields: f, inputs: { X: tx('chose') } }]);
  });
  window.addEventListener('resize', () => Blockly.svgResize(ws));

